"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { EditionHero, ProductEdition } from "@/components/store/EditionShop";
import {
  FIGHTERS, GAMES, SAGAS, SOURCES, STAGES, TEAMS, LAST_REVIEWED, type Fighter,
} from "@/lib/data";
import {
  Activity, ArrowUpRight, BookOpen, Braces, Check, ChevronRight, Cloud, Code2,
  Container, Crown, Database, FileCode2, GitBranch, Globe, HardDrive, Layers,
  MapPin, Plus, Radio, Search, ShieldAlert, Swords, Target, Terminal, Trophy,
  X, Zap, Crosshair, Hourglass,
} from "lucide-react";

type Build = { id: number; name: string; fighter1: string; fighter2: string; fighter3: string; totalPower: number };

/* ------------------------------- primitives ------------------------------- */

function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); } }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} data-reveal className={className} style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  );
}

function Meter({ value, color, segments = 10 }: { value: number; color: string; segments?: number }) {
  const on = Math.round((value / 100) * segments);
  return (
    <span className="meter" style={{ "--meter-color": color } as CSSProperties} aria-hidden>
      {Array.from({ length: segments }, (_, i) => <i key={i} data-on={i < on} />)}
    </span>
  );
}

function SectionHead({ index, title, lede, accent = "#e01f2d" }: { index: string; title: string; lede?: string; accent?: string }) {
  return (
    <Reveal className="mb-10">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-line pb-6">
        <div className="max-w-3xl">
          <p className="eyebrow flex items-center gap-3" style={{ color: accent }}>
            <span className="inline-block h-px w-8" style={{ background: accent }} />
            {index}
          </p>
          <h2 className="font-display display mt-3 text-[clamp(2rem,5vw,3.6rem)] font-normal uppercase leading-[0.92]">{title}</h2>
          {lede && <p className="mt-4 max-w-2xl text-[0.95rem] leading-relaxed text-mute">{lede}</p>}
        </div>
        <span aria-hidden className="hidden select-none font-display text-[5.5rem] leading-none text-bone/[0.055] sm:block">{index.split(" ")[0]}</span>
      </div>
    </Reveal>
  );
}

/* --------------------------------- the app --------------------------------- */

export default function Home() {
  const [fighters, setFighters] = useState<Fighter[]>(FIGHTERS);
  const [dataOrigin, setDataOrigin] = useState<"loading" | "postgresql" | "static-fallback">("loading");
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("All teams");
  const [sortBy, setSortBy] = useState("power");
  const [selected, setSelected] = useState<Fighter | null>(null);
  const [voted, setVoted] = useState<Set<number>>(new Set());
  const [voteCounts, setVoteCounts] = useState<Record<number, number>>({});
  const [teamPicks, setTeamPicks] = useState<string[]>(["Kyo Kusanagi", "Benimaru Nikaido", "Goro Daimon"]);
  const [buildName, setBuildName] = useState("Japan Team");
  const [builds, setBuilds] = useState<Build[]>([]);
  const [buildsNote, setBuildsNote] = useState<string | null>(null);
  const [tech, setTech] = useState<any>(null);
  const [seedMsg, setSeedMsg] = useState("");
  const [activeGame, setActiveGame] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saving">("idle");
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/fighters").then((r) => r.json()).then((d) => {
      if (d.fighters?.length) {
        setFighters(d.fighters);
        setDataOrigin(d.source === "postgresql" ? "postgresql" : "static-fallback");
        setVoteCounts(Object.fromEntries(d.fighters.map((x: Fighter) => [x.id, x.votes ?? 0])));
      }
    }).catch(() => setDataOrigin("static-fallback"));

    fetch("/api/team-builds").then((r) => r.json()).then((d) => {
      setBuilds(d.builds || []);
      if (d.degraded) { setBuildsNote(d.note || "Database unavailable."); console.warn("[team-builds]", d.note); }
    }).catch(() => {});

    fetch("/api/tech").then((r) => r.json()).then(setTech).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const flash = useCallback((msg: string, ms = 6500) => {
    setSeedMsg(msg);
    window.setTimeout(() => setSeedMsg(""), ms);
  }, []);

  const votesOf = useCallback((x: Fighter) => voteCounts[x.id] ?? x.votes ?? 0, [voteCounts]);
  const teamsList = useMemo(() => ["All teams", "Bosses only", ...Array.from(new Set(fighters.map((x) => x.team)))], [fighters]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = fighters.filter((x) =>
      (teamFilter === "All teams" ? true : teamFilter === "Bosses only" ? x.isBoss : x.team === teamFilter) &&
      (!q || x.name.toLowerCase().includes(q) || x.fightingStyle.toLowerCase().includes(q) || x.origin.toLowerCase().includes(q)),
    );
    if (sortBy === "votes") list = [...list].sort((a, b) => votesOf(b) - votesOf(a));
    else if (sortBy === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === "debut") list = [...list].sort((a, b) => a.id - b.id);
    else list = [...list].sort((a, b) => (b as any)[sortBy] - (a as any)[sortBy]);
    return list;
  }, [fighters, search, teamFilter, sortBy, votesOf]);

  const picked = teamPicks.map((n) => fighters.find((x) => x.name === n)).filter(Boolean) as Fighter[];
  const totalPower = picked.reduce((s, x) => s + x.power, 0);
  const avg = picked.length ? Math.round(totalPower / picked.length) : 0;
  const duplicatePicks = new Set(teamPicks).size !== teamPicks.length;
  const rank = totalPower > 275 ? "S+" : totalPower > 260 ? "S" : totalPower > 245 ? "A" : "B";

  const leaderboard = useMemo(() => [...fighters].sort((a, b) => votesOf(b) - votesOf(a)).slice(0, 10), [fighters, votesOf]);
  const totalVotes = fighters.reduce((s, x) => s + votesOf(x), 0);
  const topVotes = Math.max(1, ...leaderboard.map(votesOf));

  const game = GAMES[activeGame];
  const gamePos = ((game.year - GAMES[0].year) / (GAMES[GAMES.length - 1].year - GAMES[0].year)) * 100;

  const clearFilters = () => { setSearch(""); setTeamFilter("All teams"); };

  const vote = useCallback(async (x: Fighter) => {
    if (voted.has(x.id)) return;
    setVoted((prev) => new Set([...prev, x.id]));
    setVoteCounts((prev) => ({ ...prev, [x.id]: votesOf(x) + 1 }));
    try {
      const r = await fetch("/api/fighters", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fighterId: x.id, fighterName: x.name }) });
      const d = await r.json();
      if (!d.ok) flash("Vote not recorded: " + (d.banner || d.error || "database unavailable"));
      else if (typeof d.votes === "number") setVoteCounts((prev) => ({ ...prev, [d.fighterId ?? x.id]: d.votes }));
    } catch { flash("Vote counted locally only — the database is unavailable."); }
  }, [voted, votesOf, flash]);

  async function saveBuild() {
    const trimmed = buildName.trim();
    if (!trimmed) return flash("Give the team a name first.");
    const picks = teamPicks.slice(0, 3).filter(Boolean);
    if (picks.length !== 3) return flash("Select three fighters before saving.");
    const payload = {
      name: trimmed.slice(0, 80), fighter1: picks[0], fighter2: picks[1], fighter3: picks[2],
      totalPower: Math.max(0, Math.round(totalPower)),
    };
    setSaveState("saving");
    try {
      const r = await fetch("/api/team-builds", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await r.json();
      if (d.ok && d.build) { setBuilds([d.build, ...builds]); setBuildsNote(null); flash("Team written to PostgreSQL.", 4000); }
      else { flash(d.banner || d.error || "Could not save the team."); console.error("[team-builds]", d.error); }
    } catch {
      setBuilds([{ id: -Date.now(), ...payload }, ...builds]);
      flash("Database unreachable — the team was added locally only.");
    } finally { setSaveState("idle"); }
  }

  async function syncData() {
    flash("Re-syncing reference data…", 20000);
    try {
      const r = await fetch("/api/seed", { method: "POST" });
      const d = await r.json();
      if (d.ok) {
        const rr = await fetch("/api/fighters").then((x) => x.json()).catch(() => ({}));
        if (rr.fighters?.length) {
          setFighters(rr.fighters);
          setDataOrigin(rr.source === "postgresql" ? "postgresql" : "static-fallback");
          setVoteCounts(Object.fromEntries(rr.fighters.map((x: Fighter) => [x.id, x.votes ?? 0])));
        }
        flash(d.message || "Reference data synced.");
      } else flash(d.banner || d.error || "Sync failed.");
    } catch { flash("Database offline — the site is showing its bundled data."); }
  }

  const nav = [
    ["Roster", "#roster"], ["Sagas", "#sagas"], ["Timeline", "#games"],
    ["Venues", "#stages"], ["Team Edit", "#builder"], ["High Scores", "#leaderboard"],
    ["Cabinet", "#tech"], ["Sources", "#sources"], ["Store", "/store"],
  ] as const;

  return (
    <div id="top">
      <a href="#roster" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:bg-gold focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:uppercase focus:text-black">Skip to the roster</a>

      <div className="archive-flash" role="status" aria-live="polite">{seedMsg}</div>
      <main>
        <EditionHero archive />
        <ProductEdition />
        {/* ── legacy ──────────────────────────────────────────────────────── */}
        <section id="sagas" className="arch-store-separator mx-auto max-w-[1400px] px-4 py-20 sm:px-6">
          <div className="grid gap-14 lg:grid-cols-[1.15fr_0.85fr]">
            <Reveal>
              <p className="eyebrow text-blood">The premise</p>
              <h2 className="font-display display mt-4 text-[clamp(1.9rem,4.4vw,3.1rem)] uppercase leading-[0.95]">
                Eight national teams.<br /><span className="text-mute">One invitation from a man named</span> R.
              </h2>
              <p className="mt-6 max-w-2xl leading-relaxed text-bone/72">
                In 1994 SNK put the casts of <em>Fatal Fury</em>, <em>Art of Fighting</em>, <em>Ikari Warriors</em> and
                <em> Psycho Soldier</em> in one game and made it a team event: three fighters per side, winner stays on,
                first team to lose all three loses the match. Two of the eight teams were built from characters created for
                this game alone — one of them led by a flamethrowing schoolboy named Kyo Kusanagi.
              </p>
              <p className="mt-4 max-w-2xl leading-relaxed text-bone/72">
                What began as a crossover became a 32-year serial: the Orochi Saga, the NESTS Chronicle, the Tales of Ash and
                the New Age arc, each with its own systems — strikers, Dream Cancel, Climax Cancel, and finally rollback
                netcode in {GAMES[GAMES.length - 1].title}.
              </p>

              <div className="mt-10 divide-y divide-line border-y border-line">
                {[
                  { icon: Swords, t: "How a team battle resolves", d: "You set the running order. The winner of a round stays in to face the next opponent, so a single hot run can clear a whole team." },
                  { icon: Trophy, t: "The two Dream Match years", d: "'98 and 2002 set the story aside entirely to let any roster fight; both later got Unlimited Match reworks that are still played at tournaments." },
                  { icon: Crown, t: "Bosses worth naming", d: "Rugal ('94) and Omega Rugal ('95), Goenitz ('96), Orochi ('97), Krizalid ('99), Igniz (2001), Magaki (XI), Verse (XIV), Otoma=Raga (XV)." },
                  { icon: ShieldAlert, t: "What this archive refuses to claim", d: "No invented trophy counts, no fake nicknames, no unannounced sequels. Editorial ratings are labelled as editorial." },
                ].map((x) => (
                  <div key={x.t} className="flex gap-5 py-5">
                    <span className="mt-1 shrink-0 text-blood"><x.icon size={18} /></span>
                    <div>
                      <p className="font-display text-lg uppercase tracking-wide text-bone">{x.t}</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-mute">{x.d}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>

            <Reveal delay={140}>
              <div className="chamfer border border-line bg-panel p-6">
                <p className="eyebrow text-gold">Arc structure</p>
                <h3 className="font-display display mt-3 text-2xl uppercase">Five eras, one tournament</h3>
                <ol className="mt-6 space-y-1">
                  {SAGAS.map((s, i) => (
                    <li key={s.name}>
                      <div className="group flex items-start gap-4 border-l-2 py-3 pl-4 transition hover:bg-black/30" style={{ borderColor: s.color }}>
                        <span className="font-mono text-[10px] text-mute">0{i + 1}</span>
                        <div>
                          <p className="font-display text-lg uppercase leading-tight tracking-wide text-bone">{s.name}</p>
                          <p className="font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: s.color }}>{s.games}</p>
                          <p className="mt-2 text-sm leading-relaxed text-mute">{s.blurb}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── roster ────────────────────────────────────────────────────────── */}
        <section id="roster" className="border-y border-line bg-ink-2/70 py-20">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
            <SectionHead index="01 / select screen" title="Choose your fighter" accent="#e01f2d"
              lede={`Filter, sort and vote. The roster is read from the ${"fighters"} table; votes write straight back to PostgreSQL.`} />

            {/* control panel */}
            <Reveal>
              <div className="chamfer grid gap-px border border-line bg-line lg:grid-cols-[1.3fr_1fr_1fr_auto]">
                <label className="relative flex items-center bg-panel px-4">
                  <Search size={16} className="shrink-0 text-mute" />
                  <span className="sr-only">Search fighters by name, style or origin</span>
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search fighters…"
                    className="w-full bg-transparent px-3 py-3.5 font-mono text-xs uppercase tracking-[0.14em] text-bone placeholder:text-mute/60 focus:outline-none" />
                  {search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={14} className="text-mute hover:text-blood" /></button>}
                </label>
                <span className="flex items-center gap-2 bg-panel px-4">
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-mute">Team</span>
                  <label className="sr-only" htmlFor="team-filter">Filter by team</label>
                  <select id="team-filter" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="w-full bg-transparent py-3.5 font-mono text-[11px] uppercase tracking-[0.1em] text-bone focus:outline-none">
                    {teamsList.map((t) => <option key={t} className="bg-panel">{t}</option>)}
                  </select>
                </span>
                <span className="flex items-center gap-2 bg-panel px-4">
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-mute">Sort</span>
                  <label className="sr-only" htmlFor="sort-by">Sort fighters</label>
                  <select id="sort-by" value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="w-full bg-transparent py-3.5 font-mono text-[11px] uppercase tracking-[0.1em] text-bone focus:outline-none">
                    {["power", "speed", "technique", "stamina", "votes", "name", "debut"].map((k) => <option key={k} className="bg-panel">{k}</option>)}
                  </select>
                </span>
                <button onClick={clearFilters} className="flex items-center justify-center gap-2 bg-panel px-5 font-mono text-[10px] uppercase tracking-[0.2em] text-mute transition hover:bg-blood hover:text-white">
                  Reset
                </button>
              </div>
            </Reveal>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.18em]">
              <p className="text-mute">{filtered.length} / {fighters.length} entries{filtered.length !== fighters.length && <button onClick={clearFilters} className="ml-3 text-gold underline">clear filters</button>}</p>
              <p className="flex items-center gap-2 text-mute">
                <Radio size={12} className={dataOrigin === "postgresql" ? "text-good" : "text-gold"} />
                {dataOrigin === "postgresql" ? "live from postgresql" : dataOrigin === "loading" ? "connecting…" : "bundled data — database not connected"}
              </p>
            </div>

            {filtered.length === 0 ? (
              <div className="mt-8 border border-dashed border-line-2 p-16 text-center">
                <Hourglass className="mx-auto text-mute" size={26} />
                <p className="mt-4 font-display text-2xl uppercase text-bone">Nobody answers that name</p>
                <p className="mt-2 text-sm text-mute">No fighter matches “{search}”. <button onClick={clearFilters} className="text-gold underline">Reset the filters</button> to see all {fighters.length}.</p>
              </div>
            ) : (
              <ul className="mt-8 grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filtered.map((x, i) => (
                  <li key={x.id} className="group relative bg-ink transition-colors hover:bg-panel">
                    <article tabIndex={0} role="button" aria-label={`Open dossier for ${x.name}`}
                      onClick={() => setSelected(x)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(x); } }}
                      className="flex h-full cursor-pointer flex-col p-5">
                      <span className="absolute left-0 top-0 h-full w-[3px] origin-top scale-y-0 transition-transform duration-300 group-hover:scale-y-100" style={{ background: x.color }} aria-hidden />
                      <header className="flex items-start justify-between gap-3">
                        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-mute">{String(i + 1).padStart(2, "0")} / {x.debut.replace("KOF ", "")}</span>
                        {x.isBoss ? <span className="bg-blood px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-white">Boss</span>
                          : <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-mute/70 group-hover:text-gold">P1 ▸</span>}
                      </header>

                      <h3 className="font-display mt-4 text-[clamp(1.35rem,2.2vw,1.85rem)] uppercase leading-[0.94] text-bone transition group-hover:text-white">{x.name}</h3>
                      <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: x.color }}>{x.team}</p>
                      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-mute">{x.description}</p>

                      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-2">
                        {([["PWR", x.power], ["SPD", x.speed], ["TEC", x.technique], ["STA", x.stamina]] as const).map(([l, v]) => (
                          <div key={l} className="flex items-center gap-2">
                            <dt className="w-7 font-mono text-[9px] tracking-[0.14em] text-mute">{l}</dt>
                            <dd className="flex-1"><Meter value={v} color={x.color} segments={6} /></dd>
                            <dd className="w-6 text-right font-mono text-[10px] text-bone/75">{v}</dd>
                          </div>
                        ))}
                      </dl>

                      <footer className="mt-6 flex items-center justify-between border-t border-line pt-4">
                        <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-mute">
                          <Target size={12} className="text-blood" /> {votesOf(x)} vote{votesOf(x) === 1 ? "" : "s"}
                        </span>
                        <button onClick={(e) => { e.stopPropagation(); vote(x); }} disabled={voted.has(x.id)}
                          className={`slant-r px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] transition ${voted.has(x.id) ? "cursor-default bg-good/15 text-good" : "bg-bone text-ink hover:bg-gold"}`}>
                          {voted.has(x.id) ? "✓ voted" : "vote"}
                        </button>
                      </footer>
                    </article>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-5 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-mute/70">
              PWR / SPD / TEC / STA are this archive&rsquo;s own editorial index on a 0–100 scale — not SNK statistics.
            </p>
          </div>
        </section>

        {/* ── timeline ────────────────────────────────────────────────────── */}
        <section id="games" className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6">
          <SectionHead index="02 / the timeline" title={`${GAMES.length} mainline games, ${GAMES[0].year} to ${GAMES[GAMES.length - 1].year}`}
            lede="Pick an entry for its era, the systems SNK shipped with it and who was waiting at the end of the arcade ladder." accent="#f5b301" />

          {/* year scale */}
          <div className="relative mb-10 h-14">
            <div className="absolute inset-x-0 top-7 h-px bg-line-2" />
            <div className="absolute top-7 h-px bg-gold transition-all duration-500" style={{ left: 0, width: `${gamePos}%` }} />
            {GAMES.map((g, i) => {
              const pos = ((g.year - GAMES[0].year) / (GAMES[GAMES.length - 1].year - GAMES[0].year)) * 100;
              return (
                <button key={g.title} onClick={() => setActiveGame(i)} aria-label={`${g.title}, ${g.year}`}
                  className="group absolute top-0 -translate-x-1/2 text-center" style={{ left: `${pos}%` }}>
                  <span className={`block font-mono text-[9px] uppercase tracking-[0.1em] transition ${activeGame === i ? "text-gold" : "text-mute/60 group-hover:text-bone"}`}>{`'${String(g.year).slice(2)}`}</span>
                  <span className={`mx-auto mt-1.5 block h-3 w-3 rotate-45 border transition ${activeGame === i ? "border-gold bg-gold" : "border-line-2 bg-ink group-hover:border-bone"}`} />
                </button>
              );
            })}
          </div>

          <div className="grid gap-px border border-line bg-line lg:grid-cols-[0.9fr_1.6fr]">
            <ol className="max-h-[420px] overflow-auto bg-ink lg:max-h-none" role="tablist" aria-label="Games">
              {GAMES.map((g, i) => (
                <li key={g.title}>
                  <button role="tab" aria-selected={activeGame === i} onClick={() => setActiveGame(i)}
                    className={`flex w-full items-center justify-between gap-3 border-l-2 px-5 py-3 text-left transition ${activeGame === i ? "border-gold bg-panel" : "border-transparent hover:bg-panel/60"}`}>
                    <span className="font-display text-lg uppercase tracking-wide text-bone">{g.title}</span>
                    <span className={`font-mono text-[10px] ${activeGame === i ? "text-gold" : "text-mute"}`}>{g.year}</span>
                  </button>
                </li>
              ))}
            </ol>

            <article role="tabpanel" className="scanlines relative bg-panel p-7 sm:p-10">
              <div aria-hidden className="absolute inset-0 -z-10" style={{ background: `radial-gradient(70% 60% at 88% 8%, ${SAGAS.find((s) => game.saga.includes(s.name.split(" ")[0]) ?? SAGAS[0])?.color ?? "#f5b301"}1f, transparent 70%)` }} />
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div>
                  <p className="eyebrow text-gold">{game.saga}</p>
                  <p className="font-display mt-3 text-[clamp(3.4rem,9vw,7.5rem)] leading-[0.8] text-bone">{game.year}</p>
                  <h3 className="font-display mt-2 text-3xl uppercase tracking-wide text-bone sm:text-4xl">{game.title}</h3>
                </div>
                <p className="font-display text-[7rem] leading-none text-bone/[0.06] sm:text-[9rem]">{String(activeGame + 1).padStart(2, "0")}</p>
              </div>
              <p className="mt-6 max-w-2xl text-[1.02rem] leading-relaxed text-bone/75">{game.description}</p>
              <div className="mt-8 grid gap-px border border-line bg-line sm:grid-cols-3">
                <div className="bg-ink/70 p-4">
                  <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-mute">Systems of note</p>
                  <p className="mt-2 text-sm leading-relaxed text-bone/85">{game.system}</p>
                </div>
                <div className="bg-ink/70 p-4">
                  <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-mute">Final boss</p>
                  <p className="mt-2 font-display text-lg uppercase leading-tight tracking-wide text-blood">{game.boss}</p>
                </div>
                <div className="bg-ink/70 p-4">
                  <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-mute">Platforms</p>
                  <p className="mt-2 text-sm leading-relaxed text-bone/85">{game.platform}</p>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* ── stages ───────────────────────────────────────────────────────── */}
        <section id="stages" className="border-y border-line bg-ink-2/70 py-20">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
            <SectionHead index="03 / arena index" title="The eight venues of KOF ’94" accent="#8b5cf6"
              lede="The first tournament gave each national team a home stage, which is why '94 plays like a world tour. Later entries re-used, renamed and rebuilt them." />
            <ul className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {STAGES.map((s, i) => (
                <li key={s.name}>
                  <Reveal delay={i * 60} className="h-full">
                    <article className="ken-burns lift group relative flex h-full flex-col justify-end overflow-hidden bg-panel p-5">
                      <div aria-hidden className="absolute inset-0 -z-10 opacity-90" style={{ background: `linear-gradient(155deg, rgba(139,92,246,0.28), transparent 55%), repeating-linear-gradient(135deg, rgba(243,240,232,0.05) 0 1px, transparent 1px 7px), #12121b` }} />
                      <span className="absolute right-4 top-4 font-display text-6xl leading-none text-bone/[0.07] transition group-hover:text-bone/[0.13]">{String(i + 1).padStart(2, "0")}</span>
                      <p className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.22em] text-violet-flame"><MapPin size={11} /> {s.location}</p>
                      <h3 className="font-display mt-2 text-2xl uppercase leading-none text-bone">{s.name}</h3>
                      <p className="mt-3 text-sm leading-relaxed text-mute">{s.description}</p>
                      <p className="mt-4 border-t border-line pt-3 font-mono text-[9px] uppercase tracking-[0.2em] text-mute/80">Home of {s.team} · {s.year}</p>
                    </article>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── team builder ─────────────────────────────────────────────────── */}
        <section id="builder" className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6">
          <SectionHead index="04 / team edit" title="Build a lineup, write it to PostgreSQL" accent="#22d3ee"
            lede="Slot three fighters, read the aggregate rating this archive gives them, and save. Saved teams are shared by every visitor." />

          <div className="grid gap-px border border-line bg-line lg:grid-cols-[1.25fr_0.75fr]">
            <div className="bg-ink p-6 sm:p-8">
              <div className="grid gap-6 sm:grid-cols-3">
                {teamPicks.map((pick, i) => {
                  const x = fighters.find((y) => y.name === pick);
                  return (
                    <div key={i} className="chamfer-sm border border-line bg-panel p-4">
                      <p className="font-display text-sm uppercase tracking-[0.2em] text-gold">P{i + 1} · slot {i + 1}</p>
                      <label className="mt-3 block">
                        <span className="sr-only">{`Pick fighter ${i + 1}`}</span>
                        <select value={pick} onChange={(e) => { const n = [...teamPicks]; n[i] = e.target.value; setTeamPicks(n); }}
                          className="w-full border-b border-line-2 bg-transparent pb-2 font-display text-lg uppercase tracking-wide text-bone focus:border-gold focus:outline-none">
                          {fighters.map((o) => (
                            <option key={o.id} value={o.name} disabled={teamPicks.some((p, j) => j !== i && p === o.name)} className="bg-panel font-body normal-case">
                              {o.name}{x?.name === o.name ? " ✓" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      {x && (
                        <>
                          <div className="mt-4 flex items-center gap-3">
                            <span className="chamfer-sm flex h-11 w-11 items-center justify-center font-display text-lg text-white" style={{ background: x.color }}>{x.name[0]}</span>
                            <span className="min-w-0">
                              <span className="block truncate font-mono text-[10px] uppercase tracking-[0.16em] text-mute">{x.team}</span>
                              <span className="block font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: x.color }}>{x.power} pwr</span>
                            </span>
                          </div>
                          <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-mute">{x.fightingStyle}</p>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              <label className="mt-8 block">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-mute">Team name</span>
                <input id="team-name" value={buildName} onChange={(e) => setBuildName(e.target.value)} maxLength={80}
                  className="mt-2 w-full border border-line bg-panel px-4 py-3 font-display text-xl uppercase tracking-wide text-bone focus:border-gold focus:outline-none" />
              </label>

              <div className="mt-6 grid gap-px border border-line bg-line sm:grid-cols-3">
                {([[totalPower, "Total power"], [avg, "Average"], [rank, "Site rank"]] as const).map(([v, l]) => (
                  <div key={l} className="bg-panel px-4 py-5 text-center">
                    <p className="font-display text-[2.4rem] leading-none text-bone">{v as number | string}</p>
                    <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.22em] text-mute">{l}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.2em] text-mute">
                  <span>Lineup power · 0–300</span><span>{totalPower}/300</span>
                </div>
                <div className="meter mt-2" style={{ ["--meter-color" as string]: "#22d3ee" } as CSSProperties}>
                  {Array.from({ length: 30 }, (_, i) => <i key={i} data-on={i < Math.round((totalPower / 300) * 30)} />)}
                </div>
              </div>

              {duplicatePicks && (
                <p className="mt-4 flex items-center gap-2 border border-gold/40 bg-gold/10 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-gold">
                  <ShieldAlert size={13} /> Two slots hold the same fighter — pick three different ones for a legal team.
                </p>
              )}

              <button onClick={saveBuild} disabled={saveState === "saving" || duplicatePicks}
                className="slant-r mt-6 flex w-full items-center justify-center gap-2 bg-blood px-6 py-4 font-display text-lg uppercase tracking-wide text-white transition hover:bg-ember disabled:cursor-wait disabled:opacity-55">
                <Plus size={18} /> {saveState === "saving" ? "Writing to PostgreSQL…" : "Save this team"}
              </button>
              <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-mute/70">
                Ranks are arithmetic on this archive&rsquo;s own ratings — a way to compare lineups, not an official tier list.
              </p>
            </div>

            <div className="flex flex-col bg-ink p-6 sm:p-8">
              <h3 className="flex items-center gap-2 font-display text-xl uppercase tracking-wide text-bone"><Database size={16} className="text-cyan-flame" /> Saved teams</h3>
              {buildsNote && <p className="mt-4 border border-gold/40 bg-gold/10 p-3 font-mono text-[10px] leading-relaxed uppercase tracking-[0.1em] text-gold">{buildsNote}</p>}
              <ul className="mt-4 max-h-[360px] flex-1 space-y-2 overflow-auto pr-1">
                {builds.length === 0 && <li className="border border-dashed border-line-2 p-6 text-center text-sm text-mute">Nothing saved yet. Your lineup will appear here for every visitor.</li>}
                {builds.map((b) => (
                  <li key={b.id} className="chamfer-sm border border-line bg-panel p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate font-display text-base uppercase tracking-wide text-bone">{b.name}</p>
                      <span className="shrink-0 bg-cyan-flame/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-flame">{b.totalPower}</span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-mute">{b.fighter1} · {b.fighter2} · {b.fighter3}</p>
                    {b.id < 0 && <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-gold">local only — not saved</p>}
                  </li>
                ))}
              </ul>
              <div className="mt-6 border-t border-line pt-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-mute">Under the hood</p>
                <button className="archive-sync mt-3" onClick={syncData}>Sync archive data</button>
                <p className="mt-2 font-mono text-[11px] leading-relaxed text-bone/60">
                  POST /api/team-builds → validate → Drizzle → team_builds → 201 + row.<br />
                  On failure it reports the classified reason (DNS, auth, schema) instead of faking success.<br />
                  <span className="text-mute/70">Redis is defined in compose for caching; this build reads PostgreSQL directly.</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── high scores ──────────────────────────────────────────────────── */}
        <section id="leaderboard" className="border-y border-line bg-ink-2/70 py-20">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
            <SectionHead index="05 / high scores" title="Fan poll" accent="#f5b301"
              lede={totalVotes > 0 ? `${totalVotes} vote${totalVotes === 1 ? "" : "s"} recorded in this deployment. Every fighter started at zero — nothing here is seeded.` : "No votes yet. Everyone starts at zero, so this table is entirely yours to scramble."} />
            <div className="hud chamfer relative border border-line bg-panel">
              <span className="bracket tl" /><span className="bracket tr" /><span className="bracket bl" /><span className="bracket br" />
              <div className="flex items-center justify-between border-b border-line px-5 py-3 font-mono text-[10px] uppercase tracking-[0.22em] text-mute">
                <span className="flex items-center gap-2"><Activity size={12} className={dataOrigin === "postgresql" ? "text-good" : "text-gold"} /> {dataOrigin === "postgresql" ? "counted in postgresql" : "static tally — offline"}</span>
                <span className="blink text-gold">Top 10</span>
              </div>
              <ol>
                {leaderboard.map((x, i) => (
                  <li key={x.id} className={i !== leaderboard.length - 1 ? "border-b border-line" : ""}>
                    <button onClick={() => setSelected(x)} className="group flex w-full items-center gap-4 px-5 py-3.5 text-left transition hover:bg-black/40">
                      <span className={`w-7 shrink-0 font-display text-2xl leading-none ${i === 0 ? "text-gold" : i === 1 ? "text-bone/70" : i === 2 ? "text-ember" : "text-mute/50"} ${i === 0 ? "blink" : ""}`}>{String(i + 1).padStart(2, "0")}</span>
                      <span className="chamfer-sm flex h-9 w-9 shrink-0 items-center justify-center font-display text-base text-white" style={{ background: x.color }} aria-hidden>{x.name[0]}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-lg uppercase tracking-wide text-bone group-hover:text-gold">{x.name}</span>
                        <span className="block truncate font-mono text-[10px] uppercase tracking-[0.14em] text-mute">{x.team} · {x.debut}</span>
                      </span>
                      <span className="hidden w-28 shrink-0 lg:block"><Meter value={(votesOf(x) / topVotes) * 100} color={x.color} segments={8} /></span>
                      <span className="w-14 shrink-0 text-right font-display text-xl text-bone">{votesOf(x)}</span>
                      <span className="hidden w-16 shrink-0 text-right font-mono text-[10px] uppercase tracking-[0.14em] text-mute sm:block">{x.power} pwr</span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="border-t border-line px-5 py-3 font-mono text-[9px] uppercase tracking-[0.18em] text-mute/70">
                Bar = share of the leading score, so the table stays readable at one vote or ten thousand.
              </p>
            </div>
          </div>
        </section>

        {/* ── tech ─────────────────────────────────────────────────────────── */}
        <section id="tech" className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6">
          <SectionHead index="06 / cabinet internals" title="Ten technologies, honestly labelled" accent="#22d3ee"
            lede="The row below is polled from /api/tech, which probes the services instead of assuming they are up — a dashboard that always says connected is worse than no dashboard." />

          <div className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
            {[
              { icon: Database, label: "PostgreSQL", value: tech?.postgresql?.status ?? "checking…", tone: "text-good", hint: "live · six tables · runtime schema repair" },
              { icon: Zap, label: "Redis", value: tech?.redis?.status ?? "checking…", tone: "text-cyan-flame", hint: "compose service · not used by this build" },
              { icon: HardDrive, label: "MongoDB", value: tech?.mongodb?.status ?? "checking…", tone: "text-cyan-flame", hint: "compose service · document store" },
              { icon: Cloud, label: "AWS", value: tech?.aws?.status === "running-on-aws" ? "running on AWS" : (tech?.aws?.region ?? "—"), tone: "text-gold", hint: "deploy target wired in CI" },
              { icon: Container, label: "Docker", value: "standalone image", tone: "text-bone", hint: "multi-stage · compose · helper scripts" },
            ].map((x) => (
              <div key={x.label} className="bg-ink p-5">
                <div className="flex items-center justify-between">
                  <x.icon size={18} className={x.tone} />
                  <span className={`h-1.5 w-1.5 rounded-full ${String(x.value).includes("connected") ? "bg-good" : "bg-line-2"}`} aria-hidden />
                </div>
                <p className="mt-3 font-display text-lg uppercase tracking-wide text-bone">{x.label}</p>
                <p className={`font-mono text-[10px] uppercase tracking-[0.14em] ${x.tone}`}>{x.value}</p>
                <p className="mt-2 text-[11px] leading-relaxed text-mute">{x.hint}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 grid gap-px border border-line bg-line md:grid-cols-2 xl:grid-cols-5">
            {[
              { icon: FileCode2, name: "HTML", role: "Structure", desc: "Semantic landmarks, article per fighter, ordered lists for the poll and the timeline, labels on every control, a skip link and a dialog that closes on Escape.", code: "<section id=\"roster\"><article>" },
              { icon: Code2, name: "CSS", role: "Presentation", desc: "Tailwind CSS 4 plus a custom layer: chamfered clip-paths, segmented meters, CRT scanlines, a HUD bracket, a fixed grain overlay and a marquee.", code: "clip-path: polygon(14px 0, …)" },
              { icon: Braces, name: "JavaScript", role: "Interactivity", desc: "Client-side search, sort, filter, vote and team-edit logic over fetch(), with optimistic state that rolls back and explains itself on failure.", code: "await fetch(\"/api/team-builds\")" },
              { icon: Terminal, name: "TypeScript", role: "Type safety", desc: "Strict types shared by the UI, the route handlers and the Drizzle schema, so a renamed column fails the build instead of the match.", code: "type Fighter = { name: string }" },
              { icon: Database, name: "PostgreSQL", role: "Relational store", desc: "fighters, teams, games, stages, votes, team_builds, app_meta. Reference data re-syncs by fingerprint; user data is never truncated.", code: "db.select().from(fighters)" },
              { icon: GitBranch, name: "Git", role: "Version control", desc: "GitHub Actions runs the lockfile assertion, typecheck, lint, build, a standalone-server smoke test and the DB host-recovery test per push.", code: "git push origin main" },
              { icon: Container, name: "Docker", role: "Containers", desc: "Multi-stage standalone image plus a compose stack with healthchecked Postgres, Redis and MongoDB, and standalone helper scripts.", code: "docker compose up -d --build" },
              { icon: Cloud, name: "AWS", role: "Deploy target", desc: "CI pushes to ECR and updates an ECS Fargate service. Documented as the target — the site never claims it is deployed there.", code: "aws ecs update-service" },
              { icon: Zap, name: "Redis", role: "Cache (optional)", desc: "Started by compose with a ping healthcheck and wired through REDIS_URL. No cached result is claimed anywhere in this build.", code: "REDIS_URL=redis://redis:6379" },
              { icon: HardDrive, name: "MongoDB", role: "Documents (optional)", desc: "Started by compose for unstructured records such as reviews and brackets; PostgreSQL stays the source of truth.", code: "MONGODB_URI=mongodb://…" },
            ].map((t) => (
              <article key={t.name} className="lift group bg-ink p-5">
                <div className="flex items-start justify-between">
                  <t.icon size={20} className="text-bone/70 transition group-hover:text-gold" />
                  <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-mute">{t.role}</span>
                </div>
                <h3 className="font-display mt-4 text-2xl uppercase leading-none text-bone">{t.name}</h3>
                <p className="mt-2.5 text-[13px] leading-relaxed text-mute">{t.desc}</p>
                <code className="mt-4 block overflow-x-auto whitespace-pre border-l-2 border-line-2 bg-black/50 px-3 py-2 font-mono text-[10px] text-good">{t.code}</code>
              </article>
            ))}
          </div>

          <div className="mt-10 grid gap-px border border-line bg-line lg:grid-cols-3">
            <div className="bg-panel p-6">
              <h3 className="flex items-center gap-2 font-display text-xl uppercase tracking-wide text-bone"><Layers size={16} className="text-cyan-flame" /> Request path</h3>
              <ol className="mt-5 space-y-3">
                {["Browser: HTML + CSS", "React client component (TypeScript)", "fetch() → route handler, validated input", "Drizzle ORM → pooled PostgreSQL connection", "Row back as JSON → optimistic UI reconciles", "On error: classified reason, never a silent pass"].map((s, i) => (
                  <li key={s} className="flex gap-3 text-sm text-bone/80">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-blood font-mono text-[10px] text-white">{i + 1}</span>{s}
                  </li>
                ))}
              </ol>
            </div>
            <div className="bg-panel p-6">
              <h3 className="flex items-center gap-2 font-display text-xl uppercase tracking-wide text-bone"><Container size={16} className="text-gold" /> Compose stack</h3>
              <pre className="mt-5 overflow-x-auto border-l-2 border-line-2 bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-bone/80">{`app      → build . (standalone)
postgres → postgres:16  + healthcheck
redis    → redis:7      + ping
mongo    → mongo:7      + mongosh ping
# init.sql = schema only
# data syncs itself from src/lib/data.ts`}</pre>
            </div>
            <div className="bg-panel p-6">
              <h3 className="flex items-center gap-2 font-display text-xl uppercase tracking-wide text-bone"><Globe size={16} className="text-ember" /> Path to AWS</h3>
              <ol className="mt-5 space-y-2 text-sm text-bone/80">
                {["CI builds and smoke-tests the image", "Push to ECR", "ECS Fargate service update", "RDS PostgreSQL + ElastiCache Redis", "DocumentDB or Atlas for MongoDB", "S3 + CloudFront, ALB, ACM"].map((s, i) => (
                  <li key={s} className="flex items-baseline gap-3"><span className="font-mono text-[10px] text-mute">{String(i + 1).padStart(2, "0")}</span>{s}</li>
                ))}
              </ol>
              <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-mute/70">Steps 1–3 are automated here; 4–6 are provisioned once.</p>
            </div>
          </div>
        </section>

        {/* ── sources (printed appendix) ──────────────────────────────────── */}
        <section id="sources" className="border-t border-line bg-bone py-20 text-ink">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-ink/85 pb-5">
              <div>
                <p className="eyebrow text-blood">07 / verification</p>
                <h2 className="font-display display mt-3 text-[clamp(2rem,5vw,3.4rem)] uppercase leading-[0.9]">Sources &amp; corrections</h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-ink/70">
                {LAST_REVIEWED} Claims that could not be supported were deleted rather than softened —
                including a “sixteenth game” with an engine and roster size nobody had announced.
              </p>
            </div>

            <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_1.1fr]">
              <div>
                <h3 className="flex items-center gap-2 font-display text-xl uppercase tracking-wide"><BookOpen size={16} /> References used</h3>
                <ol className="mt-5 divide-y divide-ink/15 border-y border-ink/15">
                  {SOURCES.map((s, i) => (
                    <li key={s.url} className="flex gap-4 py-4">
                      <span className="font-mono text-[11px] text-blood">{String(i + 1).padStart(2, "0")}</span>
                      <div>
                        <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="font-bold underline decoration-blood/40 underline-offset-4 hover:decoration-blood">
                          {s.label} <ArrowUpRight size={13} className="inline" />
                        </a>
                        <p className="mt-1 text-[13px] leading-relaxed text-ink/65">{s.note}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="flex items-center gap-2 font-display text-xl uppercase tracking-wide"><Check size={16} /> Fixed in this edition</h3>
                <ul className="mt-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                  {[
                    "Iori debuts in '95 with the Rivals Team, not '96",
                    "'94 Art of Fighting Team is Ryo, Robert, Takuma",
                    "Yuri was in the Women Fighters Team, not AoF",
                    "'94 Korea Team is Kim with Chang and Choi",
                    "Gang-Il and Luong are KOF XIV additions",
                    "Strikers begin in '99, not '97",
                    "K' and Maxima debut in '99, not 2000",
                    "KOF XI: Quick/Saving Shift, Dream Cancel, Skill Gauge",
                    "Rollback netcode arrives in XV, not XIV",
                    "XV continues the Shun'ei arc; Ash's ends at XIII",
                    "Rugal restored — host and boss of '94 and '95",
                    "Per-team “tournament wins” tallies removed",
                    "Invented epithets replaced with sourced description",
                    "Vote counters no longer seeded with fake numbers",
                  ].map((x) => (
                    <li key={x} className="flex items-start gap-2 text-[13px] leading-snug text-ink/80">
                      <Check size={14} className="mt-0.5 shrink-0 text-blood" /> {x}
                    </li>
                  ))}
                </ul>

                <div className="mt-8 border-l-4 border-blood bg-ink/[0.04] p-5">
                  <p className="font-display text-lg uppercase tracking-wide">Still editorial</p>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink/70">
                    The four 0–100 numbers, the 0–300 lineup gauge and the letter rank are this site&rsquo;s own constructs,
                    used to make the interface interactive. They are labelled wherever they appear so nobody reads them as
                    numbers SNK published. Debuts, teams, eras, systems, venues and bosses are sourced.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── footer ─────────────────────────────────────────────────────────── */}
      <footer className="border-b-[6px] border-blood bg-black pt-16">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
          <p aria-hidden className="outline-text font-display select-none text-[clamp(3rem,15vw,13rem)] uppercase leading-[0.78]">King of Fighters</p>
          <div className="mt-10 flex flex-col justify-between gap-8 border-t border-line pt-8 pb-4 md:flex-row">
            <div className="max-w-xl">
              <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.16em] text-mute">
                Unofficial fan project. The King of Fighters, its characters and titles are © SNK CORPORATION.
                No affiliation, endorsement or sponsorship.
              </p>
              <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-mute/60">
                Next.js · TypeScript · Tailwind v4 · Drizzle + PostgreSQL · Docker · Git · AWS workflow · Redis/Mongo in compose
              </p>
            </div>
            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-2">
              {nav.map(([l, h]) => <a key={h} href={h} className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute transition hover:text-gold">{l}</a>)}
            </nav>
          </div>
        </div>
      </footer>

      {/* ── dossier dialog ─────────────────────────────────────────────────── */}
      {selected && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/85 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setSelected(null)}>
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="fighter-dialog-title" tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="scanlines chamfer relative max-h-[92vh] w-full max-w-2xl overflow-auto border border-line bg-ink outline-none">
            <div aria-hidden className="absolute inset-x-0 top-0 h-40 -z-10" style={{ background: `linear-gradient(150deg, ${selected.color}55, transparent 65%)` }} />
            <div className="hazard h-1.5 w-full" aria-hidden />
            <div className="p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <span className="chamfer-sm flex h-16 w-16 items-center justify-center font-display text-3xl text-white" style={{ background: selected.color }} aria-hidden>{selected.name[0]}</span>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-mute">{selected.team} · {selected.debut}{selected.isBoss ? " · boss" : ""}</p>
                    <h3 id="fighter-dialog-title" className="font-display mt-1 text-3xl uppercase leading-none text-bone sm:text-4xl">{selected.name}</h3>
                  </div>
                </div>
                <button onClick={() => setSelected(null)} aria-label="Close dossier" className="border border-line p-2 text-mute transition hover:border-blood hover:text-blood"><X size={16} /></button>
              </div>

              <p className="mt-6 leading-relaxed text-bone/80">{selected.description}</p>

              <dl className="mt-6 grid gap-px border border-line bg-line sm:grid-cols-2">
                <div className="bg-panel p-4"><dt className="font-mono text-[9px] uppercase tracking-[0.22em] text-mute">Origin</dt><dd className="mt-1 font-display text-lg uppercase text-bone">{selected.origin}</dd></div>
                <div className="bg-panel p-4"><dt className="font-mono text-[9px] uppercase tracking-[0.22em] text-mute">Fighting style</dt><dd className="mt-1 font-display text-lg uppercase text-bone">{selected.fightingStyle}</dd></div>
              </dl>

              <div className="mt-6 space-y-3">
                {([["Power", selected.power], ["Speed", selected.speed], ["Technique", selected.technique], ["Stamina", selected.stamina]] as const).map(([l, v]) => (
                  <div key={l} className="flex items-center gap-4">
                    <span className="w-24 font-mono text-[10px] uppercase tracking-[0.2em] text-mute">{l}</span>
                    <span className="flex-1"><Meter value={v} color={selected.color} /></span>
                    <span className="w-10 text-right font-display text-lg text-bone">{v}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-mute/70">
                Editorial rating by this archive — not SNK data.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <button onClick={() => vote(selected)} disabled={voted.has(selected.id)}
                  className={`slant-r flex-1 px-5 py-3 font-display uppercase tracking-wide transition sm:flex-none ${voted.has(selected.id) ? "cursor-default bg-good/15 text-good" : "bg-blood text-white hover:bg-ember"}`}>
                  {voted.has(selected.id) ? "✓ Vote counted" : "Vote for this fighter"}
                </button>
                <button onClick={() => { setTeamPicks((p) => [selected.name, p[1], p[2]]); setSelected(null); document.getElementById("builder")?.scrollIntoView({ behavior: "smooth" }); }}
                  className="chamfer-sm flex-1 border border-line-2 px-5 py-3 font-display uppercase tracking-wide text-bone transition hover:border-gold hover:text-gold sm:flex-none">
                  Move to slot P1
                </button>
                <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-mute">
                  <Target size={12} className="text-blood" /> {votesOf(selected)} votes
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
