import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export async function probe(origin, site, request = fetch) {
  const url = new URL(origin);
  if (
    !/^[\w-]{1,40}$/.test(site) ||
    url.username ||
    url.password ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  )
    throw Error("Invalid probe configuration");
  const minute = Math.floor(Date.now() / 60000);
  async function check(path, validate) {
    try {
      const response = await request(new URL(path, url), {
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
      return response.ok && Boolean(await validate(response));
    } catch {
      return false;
    }
  }
  const [home, catalog] = await Promise.all([
    check("/", async (r) => /<title[^>]*>[^<]*enab/i.test(await r.text())),
    check("/api/products?limit=1", async (r) => {
      const body = await r.json();
      return (
        body.success === true &&
        Array.isArray(body.data) &&
        Boolean(body.data[0]?.id)
      );
    }),
  ]);
  return { site, minute, home, catalog };
}

export function report(samples, start, end, sites) {
  if (
    new Set(sites).size !== 2 ||
    sites.length !== 2 ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    end <= start ||
    end - start > 44640
  )
    throw Error("Specify two sites and a window of up to 31 days");
  const observed = new Map();
  for (const { site, minute, home, catalog } of samples) {
    if (
      !sites.includes(site) ||
      !Number.isInteger(minute) ||
      typeof home !== "boolean" ||
      typeof catalog !== "boolean"
    )
      continue;
    const key = site + ":" + minute;
    observed.set(key, observed.get(key) !== false && home && catalog);
  }
  let good = 0,
    failed = 0,
    missing = 0;
  for (let i = start; i < end; i++) {
    const values = sites.map((s) => observed.get(s + ":" + i));
    if (values.includes(false)) failed++;
    else if (values.includes(undefined)) missing++;
    else good++;
  }
  const measured = good + failed;
  return {
    good,
    failed,
    missing,
    measured,
    percent: measured ? (good * 100) / measured : null,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [mode, a, b, c, d, e] = process.argv.slice(2);
  if (mode === "probe") console.log(JSON.stringify(await probe(a, b)));
  else if (mode === "report") {
    const samples = (await readFile(a, "utf8"))
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    console.log(
      JSON.stringify(
        report(samples, Date.parse(b) / 60000, Date.parse(c) / 60000, [d, e]),
      ),
    );
  } else throw Error("Expected probe or report");
}
