import fs from "node:fs";
import path from "node:path";

const apiRoot = process.cwd();
const repoRoot = path.resolve(apiRoot, "../..");
const sharedDir = path.join(repoRoot, "packages", "shared");
const sharedPkg = path.join(sharedDir, "package.json");
const sharedDist = path.join(sharedDir, "dist");

function stageTarget(targetDir) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });
  fs.copyFileSync(sharedPkg, path.join(targetDir, "package.json"));
  fs.cpSync(sharedDist, path.join(targetDir, "dist"), { recursive: true });
  for (const name of fs.readdirSync(sharedDir)) {
    if (name.endsWith(".ts")) {
      fs.copyFileSync(path.join(sharedDir, name), path.join(targetDir, name));
    }
  }
}

stageTarget(
  path.join(apiRoot, "dist", "src", "node_modules", "@enab", "shared"),
);

if (process.env.VERCEL === "1" || repoRoot.startsWith("/vercel/")) {
  fs.rmSync(path.join(apiRoot, "node_modules", "@enab", "shared"), {
    recursive: true,
    force: true,
  });
  stageTarget(path.join(repoRoot, "node_modules", "@enab", "shared"));
}
