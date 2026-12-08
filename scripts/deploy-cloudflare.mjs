// Publishes the built site to the store's own Cloudflare account.
// Usage: CLOUDFLARE_API_TOKEN=... node scripts/deploy-cloudflare.mjs [--migrate]
// Run `npm run build` first. IDs live in deploy/cloudflare.json (not secret).
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const target = JSON.parse(readFileSync(new URL("../deploy/cloudflare.json", import.meta.url), "utf8"));
const configPath = new URL("../dist/server/wrangler.json", import.meta.url);
const config = JSON.parse(readFileSync(configPath, "utf8"));

config.name = target.name;
config.topLevelName = target.name;
config.account_id = target.account_id;
config.workers_dev = true;
config.d1_databases = [{ ...target.d1, migrations_dir: "../../drizzle" }];
config.r2_buckets = [target.r2];
writeFileSync(configPath, JSON.stringify(config));

const env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: target.account_id, WRANGLER_SEND_METRICS: "false" };
const wrangler = (...args) => {
  const result = spawnSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", ...args, "--config", "dist/server/wrangler.json"], { stdio: "inherit", env });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

if (process.argv.includes("--migrate")) {
  wrangler("d1", "migrations", "apply", target.d1.database_name, "--remote");
}
wrangler("deploy");
