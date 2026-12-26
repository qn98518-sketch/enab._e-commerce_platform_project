import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const scripts = [
  "enab_GD1_PostgreSQL_v2",
  "01_integrity",
  "02_checkout",
  "03_lifecycle",
  "04_runtime",
  "05_assistance",
].map((name) =>
  readFileSync(`archive/cuog-api/shared/sql/${name}.sql`, "utf8"),
);

async function checkPort(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => server.close(resolve));
  });
}

export async function startDemo(database, withWeb) {
  await checkPort(4323);
  if (withWeb) await checkPort(4320);
  const password = randomBytes(32).toString("hex");
  const name = "enab-admin-demo-" + randomBytes(6).toString("hex");
  console.log("Starting disposable PostgreSQL:", name);
  const id = execFileSync(
    "docker",
    [
      "run",
      "--detach",
      "--rm",
      "--name",
      name,
      "--publish",
      "127.0.0.1::5432",
      "--tmpfs",
      "/var/lib/postgresql/data",
      "-e",
      "POSTGRES_USER=enab_owner",
      "-e",
      "POSTGRES_DB=" + database,
      "-e",
      "POSTGRES_PASSWORD",
      "postgres:17-alpine",
    ],
    { encoding: "utf8", env: { ...process.env, POSTGRES_PASSWORD: password } },
  ).trim();
  let web;
  function stop() {
    if (web?.exitCode === null && web.signalCode === null) web.kill("SIGTERM");
    execFileSync("docker", ["stop", "-t", "3", id], { stdio: "ignore" });
  }
  const docker = (args, options) =>
    execFileSync("docker", args, { encoding: "utf8", ...options }).trim();
  try {
    const port = docker(["port", id, "5432"]).split(":").at(-1);
    for (let attempt = 0; ; attempt++) {
      try {
        docker([
          "exec",
          id,
          "pg_isready",
          "-h",
          "127.0.0.1",
          "-U",
          "enab_owner",
          "-d",
          database,
        ]);
        break;
      } catch (error) {
        if (attempt >= 60) throw error;
        await delay(500);
      }
    }
    const [baseline, ...patches] = scripts;
    docker(
      [
        "exec",
        "-i",
        id,
        "psql",
        "-Xq",
        "-U",
        "enab_owner",
        "-d",
        database,
        "-v",
        "ON_ERROR_STOP=1",
      ],
      {
        input: [
          "CREATE ROLE enab_app NOLOGIN;",
          baseline,
          "BEGIN;",
          ...patches,
          readFileSync(new URL("./demo.sql", import.meta.url), "utf8"),
          "COMMIT;",
        ].join("\n"),
      },
    );
    if (withWeb) {
      web = spawn(
        process.execPath,
        [
          require.resolve("next/dist/bin/next"),
          "dev",
          "apps/web",
          "--webpack",
          "-H",
          "127.0.0.1",
          "-p",
          "4320",
        ],
        {
          env: { ...process.env, OPS_DEMO: "1" },
          stdio: ["ignore", "inherit", "inherit"],
        },
      );
      for (let attempt = 0; ; attempt++) {
        if (web.exitCode !== null || attempt >= 60)
          throw Error("Admin web failed to start");
        const page = await fetch("http://127.0.0.1:4320/admin/portal", {
          signal: AbortSignal.timeout(60000),
        }).catch(() => null);
        if (page) {
          await page.body?.cancel();
          if (!page.ok) throw Error("Admin portal HTTP " + page.status);
          break;
        }
        await delay(500);
      }
    }
    return {
      id,
      stop,
      web,
      env: { OPS_DEMO: "1", OPS_DEMO_PORT: port, OPS_DEMO_PASSWORD: password },
    };
  } catch (error) {
    stop();
    throw error;
  }
}
