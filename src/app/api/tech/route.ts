import { NextResponse } from "next/server";
import { createConnection } from "node:net";
import { URL } from "node:url";
import { dbTarget, getConnectionDiagnostics, getDbStatus } from "@/db";
import { ensureSchema, missingRequiredColumns, tableExists } from "@/db/ensure-schema";

export const dynamic = "force-dynamic";

const EXPECTED_TABLES = ["fighters", "teams", "games", "stages", "team_builds", "votes"];

/** Resolve a host and open a TCP socket, with a hard timeout. */
function tcpProbe(url: string, timeoutMs = 800): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  return new Promise((resolve) => {
    const started = Date.now();
    let settled = false;
    const done = (ok: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ ok, latencyMs: Date.now() - started, ...(error ? { error } : {}) });
    };

    let host = "localhost";
    let port = 6379;
    try {
      const parsed = new URL(url);
      host = parsed.hostname || host;
      port = Number(parsed.port) || port;
    } catch {
      return done(false, "malformed URL");
    }

    const socket = createConnection({ host, port }, () => {
      socket.setTimeout(timeoutMs);
      done(true);
    });
    socket.setTimeout(timeoutMs);
    socket.on("timeout", () => done(false, `timeout after ${timeoutMs}ms`));
    socket.on("error", (err) => done(false, (err as Error).message));
  });
}

function redact(url: string): string {
  return url.replace(/\/\/[^@/]*@/, "//***:***@");
}

/**
 * Real service status instead of a hardcoded "connected".
 *
 * This endpoint used to answer `postgresql.status = "connected"` unconditionally,
 * so the dashboard happily reported a healthy stack while every write failed
 * with `getaddrinfo ENOTFOUND base`.
 */
export async function GET() {
  const [status, redisUrl, mongoUrl, awsRegion, diag] = [
    await getDbStatus(),
    process.env.REDIS_URL,
    process.env.MONGODB_URI,
    process.env.AWS_REGION || "us-east-1",
    getConnectionDiagnostics(),
  ];

  let tables: string[] = [];
  let missing: string[] = [];
  let missingColumns: string[] = [];
  if (status.connected) {
    await ensureSchema();
    const results = await Promise.all(
      EXPECTED_TABLES.map(async (t) => [t, await tableExists(t)] as const),
    );
    tables = results.filter(([, ok]) => ok).map(([t]) => t);
    missing = results.filter(([, ok]) => !ok).map(([t]) => t);
    missingColumns = await missingRequiredColumns();
  }

  const [redis, mongo] = await Promise.all([
    redisUrl ? tcpProbe(redisUrl) : Promise.resolve(null),
    mongoUrl ? tcpProbe(mongoUrl) : Promise.resolve(null),
  ]);

  return NextResponse.json({
    postgresql: {
      status: status.connected
        ? missing.length === 0 && missingColumns.length === 0
          ? "connected"
          : "connected-schema-incomplete"
        : status.configured
          ? "unreachable"
          : "not-configured",
      configured: status.configured,
      target: status.configured ? redact(dbTarget.url ?? "") : null,
      host: status.target.host ?? null,
      port: status.target.port ?? null,
      database: status.target.database ?? null,
      from: status.target.source,
      connection: diag,
      tables,
      missingTables: missing,
      missingColumns,
      ...(status.error ? { error: status.error.split("\n")[0].slice(0, 200) } : {}),
      ...(dbTarget.problems.length ? { problems: dbTarget.problems } : {}),
      description: "Primary relational DB via Drizzle ORM. Fighters, teams, games, stages, votes.",
    },
    redis: {
      status: redis ? (redis.ok ? "connected" : "unreachable") : "simulated",
      mode: redis ? "tcp-probe" : "in-memory-simulation",
      url: redisUrl ? redact(redisUrl) : "redis://localhost:6379 (docker-compose)",
      ...(redis ? { latencyMs: redis.latencyMs, ...(redis.error ? { error: redis.error } : {}) } : {}),
      description: "Cache for fighter stats, leaderboards, session data. TTL 60s.",
    },
    mongodb: {
      status: mongo ? (mongo.ok ? "connected" : "unreachable") : "simulated",
      mode: mongo ? "tcp-probe" : "document-simulation",
      url: mongoUrl ? redact(mongoUrl) : "mongodb://localhost:27017/kof (docker-compose)",
      ...(mongo ? { latencyMs: mongo.latencyMs, ...(mongo.error ? { error: mongo.error } : {}) } : {}),
      collections: ["fighter_reviews", "tournament_brackets", "player_profiles"],
      description: "Flexible schema for reviews, brackets, user profiles.",
    },
    aws: {
      region: awsRegion,
      status: process.env.AWS_EXECUTION_ENV ? "running-on-aws" : "blueprint",
      services: ["ECS Fargate", "RDS PostgreSQL", "ElastiCache Redis", "DocumentDB", "S3", "CloudFront", "ALB"],
      description: "Production deployment target: ECS Fargate + RDS + ElastiCache + S3/CloudFront.",
    },
    docker: {
      status: "defined",
      note: "Compose stack ships postgres + redis + mongo with healthcheck-gated start order.",
      services: ["app", "postgres", "redis", "mongo"],
      description: "docker-compose.yml orchestrates all services locally and in AWS ECS.",
    },
    git: {
      status: "defined",
      branch: process.env.GITHUB_REF_NAME ?? "main",
      note: "CI builds, typechecks, and smoke-tests the Docker image on every push.",
      workflow: "GitHub Actions CI/CD → ECR → ECS Fargate",
    },
    timestamp: new Date().toISOString(),
  });
}
