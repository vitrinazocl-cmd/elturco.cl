import { spawn } from "node:child_process";
import path from "node:path";

const port = 3099;
const baseUrl = `http://127.0.0.1:${port}`;

const tsxCli = path.resolve(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
const server = spawn(process.execPath, [tsxCli, "server.mjs"], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
});

server.stdout.on("data", (d) => process.stdout.write(`[server] ${d}`));
server.stderr.on("data", (d) => process.stderr.write(`[server-err] ${d}`));

async function waitForReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.status === 200) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function main() {
  try {
    const ready = await waitForReady();
    if (!ready) {
      throw new Error(`El Turco server did not become reachable at ${baseUrl}`);
    }
    const { runE2E } = await import("./verify-e2e.mjs");
    await runE2E();
  } finally {
    server.kill("SIGTERM");
    setTimeout(() => {
      if (!server.killed) server.kill("SIGKILL");
    }, 1000);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
