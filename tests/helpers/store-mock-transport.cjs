// Loaded ONLY by tests/store-flow.mjs in its isolated child process. The app
// has no environment switch to change Stripe's API host or trust fake payments.
const http = require("node:http");
const https = require("node:https");
const port = Number(process.env.KOF_TEST_STRIPE_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Missing isolated Stripe test transport");
const request = https.request;
https.request = function (options, ...args) {
  if (options.host === "api.stripe.com" || options.hostname === "api.stripe.com") {
    return http.request({ ...options, host: "127.0.0.1", hostname: "127.0.0.1", port, protocol: "http:", agent: false }, ...args);
  }
  return request.call(this, options, ...args);
};
