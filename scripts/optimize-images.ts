import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";

function runFfmpeg(args: string[]): Promise<void> {
  const bin = ffmpegPath;
  if (!bin || !fsSync.existsSync(bin)) {
    return Promise.reject(new Error("ffmpeg-static binary missing"));
  }
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    proc.stderr.on("data", (d) => (err += String(d)));
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${err.slice(-500)}`));
    });
  });
}

async function mapPool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>) {
  let idx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const i = idx++;
      await fn(items[i]);
    }
  });
  await Promise.all(workers);
}

async function main() {
  const thumbsDir = path.resolve(process.cwd(), "assets", "thumbs");
  const productsDir = path.resolve(process.cwd(), "assets", "products");
  await fs.mkdir(thumbsDir, { recursive: true });

  const forceRegen = process.argv.includes("--force");

  // 1. Optimize hero banners (desktop WebP + responsive 540w mobile WebP with crisp edge acutance)
  const banners = [
    { src: "assets/banners/turco-omo-diluir.jpeg", desktop: "assets/banners/turco-omo-diluir.webp", mobile: "assets/banners/turco-omo-diluir-540w.webp" },
    { src: "assets/banners/turco-confort.jpeg", desktop: "assets/banners/turco-confort.webp", mobile: "assets/banners/turco-confort-540w.webp" },
  ];
  for (const b of banners) {
    await runFfmpeg([
      "-y",
      "-i",
      b.src,
      "-vf",
      "unsharp=5:5:0.35:3:3:0.0",
      "-c:v",
      "libwebp",
      "-q:v",
      "86",
      "-compression_level",
      "6",
      b.desktop,
    ]);
    await runFfmpeg([
      "-y",
      "-i",
      b.src,
      "-vf",
      "scale=540:-2:flags=lanczos+accurate_rnd,unsharp=5:5:0.35:3:3:0.0",
      "-c:v",
      "libwebp",
      "-q:v",
      "85",
      "-compression_level",
      "6",
      b.mobile,
    ]);
  }

  // 2. Optimize original brand logo (lossless-grade WebP)
  if (fsSync.existsSync("assets/brand/elturco-logo-original.png")) {
    await runFfmpeg([
      "-y",
      "-i",
      "assets/brand/elturco-logo-original.png",
      "-c:v",
      "libwebp",
      "-lossless",
      "1",
      "-compression_level",
      "6",
      "assets/brand/elturco-logo-original.webp",
    ]);
  }

  // 3. Optimize all catalog product images to 440px-bounded Retina WebP thumbnails
  const files = (await fs.readdir(productsDir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
  const stems = new Set<string>();
  let duplicates = 0;
  for (const f of files) {
    const stem = path.basename(f, path.extname(f));
    if (stems.has(stem)) duplicates++;
    stems.add(stem);
  }
  console.log(`Catalog product files=${files.length}, unique stems=${stems.size}, stem collisions=${duplicates}`);

  let converted = 0;
  let failed = 0;
  let totalOrig = 0;
  let totalWebp = 0;

  await mapPool(files, 8, async (file) => {
    const inPath = path.join(productsDir, file);
    const stem = path.basename(file, path.extname(file));
    const outPath = path.join(thumbsDir, `${stem}.webp`);
    const origStat = await fs.stat(inPath);
    totalOrig += origStat.size;

    if (forceRegen || !fsSync.existsSync(outPath)) {
      const tmpOut = `${outPath}.tmp.webp`;
      try {
        await runFfmpeg([
          "-y",
          "-i",
          inPath,
          "-vf",
          "scale='min(480,iw)':'min(480,ih)':force_original_aspect_ratio=decrease:flags=lanczos+accurate_rnd,unsharp=5:5:0.42:3:3:0.0",
          "-c:v",
          "libwebp",
          "-q:v",
          "85",
          "-compression_level",
          "6",
          tmpOut,
        ]);
        await fs.rename(tmpOut, outPath);
        converted++;
      } catch (err) {
        failed++;
        await fs.rm(tmpOut, { force: true }).catch(() => {});
        console.warn(`Skipped ${file} (${origStat.size}B): ${String(err).split("\n")[0]}`);
        return;
      }
    }
    const outStat = await fs.stat(outPath);
    totalWebp += outStat.size;
  });

  console.log(
    `Converted=${converted}, Failed/Skipped=${failed}, Total originals=${(totalOrig / 1024 / 1024).toFixed(2)} MB -> WebP thumbs=${(totalWebp / 1024 / 1024).toFixed(2)} MB`
  );
  for (const b of banners) {
    const o = fsSync.statSync(b.src).size;
    const d = fsSync.statSync(b.desktop).size;
    const m = fsSync.statSync(b.mobile).size;
    console.log(`${b.src}: orig=${(o / 1024).toFixed(1)}KB -> desktop=${(d / 1024).toFixed(1)}KB, mobile=${(m / 1024).toFixed(1)}KB`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
