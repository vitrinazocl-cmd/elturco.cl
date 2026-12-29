import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const scratchTailwind =
  "C:\\Users\\pc\\.gemini\\antigravity\\brain\\2f0c4fdd-6de7-4205-b5bb-e1da5e1e2577\\scratch\\lh-tool\\node_modules\\.bin\\tailwindcss.cmd";
const localTailwind = path.join(rootDir, "node_modules", ".bin", process.platform === "win32" ? "tailwindcss.cmd" : "tailwindcss");
const tailwindBin = fs.existsSync(localTailwind) ? localTailwind : scratchTailwind;

const esbuildBin = path.join(rootDir, "node_modules", ".bin", process.platform === "win32" ? "esbuild.cmd" : "esbuild");

if (!fs.existsSync(tailwindBin)) {
  throw new Error(`No se encontró @tailwindcss/cli en ${tailwindBin}`);
}
if (!fs.existsSync(esbuildBin)) {
  throw new Error(`No se encontró esbuild en ${esbuildBin}`);
}

const scratchNodeModules =
  "C:\\Users\\pc\\.gemini\\antigravity\\brain\\2f0c4fdd-6de7-4205-b5bb-e1da5e1e2577\\scratch\\lh-tool\\node_modules";

const runOpts = {
  cwd: rootDir,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    NODE_PATH: [process.env.NODE_PATH, scratchNodeModules].filter(Boolean).join(path.delimiter),
  },
};

console.log("[1/2] Compilando CSS de producción (Tailwind v4 + Ultra-HD theme)...");
execFileSync(tailwindBin, ["-i", "src/client/styles.css", "-o", "styles.css", "--minify"], runOpts);

const jsEntries = [
  { inFile: "src/client/store-core.js", outFile: "js/store-core.js" },
  { inFile: "src/client/app.js", outFile: "app.js" },
  { inFile: "src/client/pages/storefront.js", outFile: "js/pages/storefront.js" },
  { inFile: "src/client/pages/trade.js", outFile: "js/pages/trade.js" },
  { inFile: "src/client/pages/admin.js", outFile: "js/pages/admin.js" },
];

console.log("[2/2] Minificando bundles JS divididos por ruta...");
fs.mkdirSync(path.join(rootDir, "js", "pages"), { recursive: true });

for (const { inFile, outFile } of jsEntries) {
  execFileSync(
    esbuildBin,
    [inFile, `--outfile=${outFile}`, "--minify", "--target=es2020", "--charset=utf8"],
    runOpts
  );
}

console.log("\n=== Resumen de Assets Compilados ===");
for (const target of ["styles.css", ...jsEntries.map((e) => e.outFile)]) {
  const bytes = fs.statSync(path.join(rootDir, target)).size;
  console.log(`- ${target.padEnd(28)} ${(bytes / 1024).toFixed(2)} KB (${bytes} B)`);
}
