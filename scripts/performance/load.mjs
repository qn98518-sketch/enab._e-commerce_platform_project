import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { localUrl, positiveInt } from "./measure.mjs";

const smoke = process.argv.includes("--smoke");
const manifest = process.env.ENAB_LOAD_SCENARIO;
const app = localUrl(process.env.APP_URL || "http://127.0.0.1:3340");
const ms = (key, fallback, max) =>
  1000 * positiveInt(process.env[key] ?? fallback, key, max);
const duration = ms("ENAB_LOAD_SECONDS", smoke ? 3 : 1800, 3600);
const warmUp = ms("ENAB_WARMUP_SECONDS", smoke ? 1 : 300, 1800);
const users = positiveInt(
  process.env.ENAB_LOAD_USERS ?? (smoke ? 2 : 50),
  "ENAB_LOAD_USERS",
  50,
);
const operations = {
  search: 1000,
  readOrder: 1000,
  readProduct: null,
  cart: null,
  saveDraft: 2000,
  createOrder: 2000,
};
const groups = {
  browse: ["search", "readProduct", "readOrder"],
  cart: ["cart", "createOrder"],
  seller: ["saveDraft"],
};
const expectedGroup = new Map(
  Object.entries(groups).flatMap(([group, names]) =>
    names.map((name) => [name, group]),
  ),
);
const scenario = smoke
  ? {
      requests: [
        { operation: "search", url: "/api/products?q=tui+xach&limit=12" },
        { operation: "readProduct", url: "/api/products?id=1" },
      ],
    }
  : manifest && JSON.parse(await readFile(manifest, "utf8"));

if (
  !smoke &&
  (!scenario ||
    !Number.isInteger(scenario.skuCount) ||
    scenario.skuCount < 10000 ||
    !Number.isInteger(scenario.orderCount) ||
    scenario.orderCount < 1000 ||
    scenario.synthetic !== true ||
    !Array.isArray(scenario.sessions) ||
    scenario.sessions.length < users)
)
  throw new Error(
    "Provide a scenario with 10,000 synthetic SKUs, 1,000 synthetic orders and one session per worker",
  );
if (!Array.isArray(scenario.requests) || !scenario.requests.length)
  throw new Error("The scenario must define its request list");

const prepared = scenario.requests.map((input) => {
  if (!expectedGroup.has(input.operation)) throw new Error("Unknown operation");
  const method = input.method ?? "GET";
  if (!["GET", "POST", "PATCH", "PUT"].includes(method))
    throw new Error("Unsupported method");
  if (typeof input.url !== "string") throw new Error("Missing request URL");
  if (method === "GET" && input.body !== undefined)
    throw new Error("GET cannot send a request body");
  if (
    input.operation !== "readProduct" &&
    input.operation !== "search" &&
    !input.tokenRole
  )
    throw new Error("Private operations require tokenRole");
  return { ...input, method };
});
const plan = Object.fromEntries(
  Object.keys(groups).map((group) => [
    group,
    prepared.filter((input) => expectedGroup.get(input.operation) === group),
  ]),
);
if (
  !smoke &&
  Object.keys(operations).some(
    (operation) => !prepared.some((input) => input.operation === operation),
  )
)
  throw new Error("Include all six required operations");

function substitute(value, variables) {
  if (typeof value === "string") {
    return value.replace(/\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}/g, (_, key) => {
      if (!Object.hasOwn(variables, key) || typeof variables[key] !== "string")
        throw new Error("Missing request template value: " + key);
      return variables[key];
    });
  }
  if (Array.isArray(value))
    return value.map((item) => substitute(item, variables));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        substitute(item, variables),
      ]),
    );
  return value;
}

const timeout = 5000;
function stats() {
  return {
    samples: 0,
    ok: 0,
    serverErrors: 0,
    rejected: 0,
    connectionFailures: 0,
    counts: new Uint32Array(timeout + 1),
  };
}
const results = new Map(prepared.map(({ operation }) => [operation, stats()]));
const mix = { browse: 0, cart: 0, seller: 0 };
const first = performance.now();
const recordFrom = first + warmUp;
const until = recordFrom + duration;
let index = 0;
const schedule = [
  "browse",
  "browse",
  "cart",
  "browse",
  "seller",
  "browse",
  "browse",
  "cart",
  "browse",
  "browse",
];

await Promise.all(
  Array.from({ length: users }, async (_, worker) => {
    const session = scenario.sessions?.[worker] ?? {};
    const visits = new Map();
    while (performance.now() < until) {
      const group = smoke ? "browse" : schedule[index % schedule.length];
      index++;
      const selection = plan[group];
      const visit = visits.get(group) ?? 0;
      visits.set(group, visit + 1);
      const input = selection[visit % selection.length];
      const result = results.get(input.operation);
      const tokenKey = input.tokenRole && session[input.tokenRole];
      const token = tokenKey && process.env[tokenKey];
      if (input.tokenRole && !token)
        throw new Error("Missing session token for a configured request");
      const variables = { ...session.values, requestId: crypto.randomUUID() };
      const target = localUrl(new URL(substitute(input.url, variables), app));
      const payload = substitute(input.body, variables);
      let status = 0;
      const start = performance.now();
      try {
        const response = await fetch(target, {
          method: input.method,
          headers: {
            ...(token ? { Authorization: "Bearer " + token } : {}),
            ...(payload !== undefined
              ? { "Content-Type": "application/json" }
              : {}),
            ...(input.method !== "GET"
              ? { "Idempotency-Key": variables.requestId }
              : {}),
          },
          body: payload === undefined ? undefined : JSON.stringify(payload),
          redirect: "error",
          signal: AbortSignal.timeout(timeout),
        });
        await response.arrayBuffer();
        status = response.status;
      } catch {
        // Keep connection failures separate from HTTP 5xx responses.
      }
      if (start >= recordFrom) {
        mix[group]++;
        result.samples++;
        if (!status) result.connectionFailures++;
        else if (status >= 500) result.serverErrors++;
        else if (status < 200 || status >= 300) result.rejected++;
        else {
          result.ok++;
          result.counts[
            Math.min(timeout, Math.ceil(performance.now() - start))
          ]++;
        }
      }
      await delay(100);
    }
  }),
);

const report = Object.fromEntries(
  [...results.entries()].map(([operation, result]) => {
    const { counts, ...summary } = result;
    let cumulative = 0;
    let p95 = null;
    for (let elapsed = 0; elapsed <= timeout && result.ok; elapsed++) {
      cumulative += counts[elapsed];
      if (cumulative >= Math.ceil(result.ok * 0.95)) {
        p95 = elapsed;
        break;
      }
    }
    return [
      operation,
      { ...summary, p95Ms: p95, targetMs: operations[operation] },
    ];
  }),
);
const total = Object.values(report).reduce(
  (sum, item) => sum + item.samples,
  0,
);
const errors = Object.values(report).reduce(
  (sum, item) => sum + item.serverErrors,
  0,
);
const serverErrorRate = total ? errors / total : null;
const passes =
  serverErrorRate !== null &&
  serverErrorRate < 0.01 &&
  Object.values(report).every(
    ({ ok, rejected, connectionFailures, p95Ms, targetMs }) =>
      ok > 0 &&
      !rejected &&
      !connectionFailures &&
      (!targetMs || p95Ms <= targetMs),
  );
console.log(
  JSON.stringify(
    {
      mode: smoke ? "catalog-smoke" : "synthetic",
      users,
      durationMs: duration,
      warmUpMs: warmUp,
      fullSchedule:
        !smoke && users === 50 && duration >= 1800_000 && warmUp >= 300_000,
      mix,
      report,
      serverErrorRate,
      passes,
    },
    null,
    2,
  ),
);
if (!passes) process.exitCode = 1;
