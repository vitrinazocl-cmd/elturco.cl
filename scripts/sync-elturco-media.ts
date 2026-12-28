import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

interface SnapshotImage {
  src?: string;
  thumbnail?: string;
  srcset?: string;
}

interface SnapshotProduct {
  id: number;
  sku?: string;
  permalink?: string;
  images?: SnapshotImage[];
}

interface SnapshotPayload {
  storeProducts?: SnapshotProduct[];
}

const HEADERS = {
  "User-Agent": "ElTurco-Media-Sync/1.0 (+https://elturco.cl)",
  Accept: "image/*,*/*;q=0.8",
};

function sanitizeLocalFilename(urlStr: string): string {
  try {
    const u = new URL(urlStr);
    const base = path.basename(u.pathname).replace(/[^a-zA-Z0-9._-]/g, "-");
    if (base && /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(base)) {
      const hash = crypto.createHash("sha1").update(urlStr).digest("hex").slice(0, 6);
      const ext = path.extname(base);
      const stem = path.basename(base, ext).slice(0, 64);
      return `${stem}-${hash}${ext.toLowerCase()}`;
    }
  } catch {
    // fallback
  }
  const hash = crypto.createHash("sha1").update(urlStr).digest("hex").slice(0, 12);
  return `img-${hash}.jpg`;
}

function buildCandidateUrls(img: SnapshotImage): string[] {
  const candidates: string[] = [];
  if (img.src) candidates.push(img.src);
  if (img.srcset) {
    const parts = img.srcset
      .split(",")
      .map((s) => s.trim().split(/\s+/)[0])
      .filter((u) => u && u.startsWith("http"));
    // Prefer medium-large candidates first if primary 404s
    for (const u of parts) {
      if (!candidates.includes(u)) candidates.push(u);
    }
  }
  if (img.thumbnail && !candidates.includes(img.thumbnail)) {
    candidates.push(img.thumbnail);
  }
  if (img.src) {
    const ext = path.extname(img.src);
    const baseNoExt = ext ? img.src.slice(0, -ext.length) : img.src;
    for (const suffix of ["-scaled", "-470x461", "-300x294", "-768x753", "-600x600", "-300x300"]) {
      const guess = `${baseNoExt}${suffix}${ext}`;
      if (!candidates.includes(guess)) candidates.push(guess);
    }
  }
  return candidates;
}

async function downloadFile(url: string, destPath: string, retries = 1): Promise<{ ok: boolean; bytes: number; error?: string }> {
  try {
    const st = await fs.stat(destPath);
    if (st.size > 100) return { ok: true, bytes: st.size };
  } catch {
    // continue
  }

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) {
        if (attempt === retries) return { ok: false, bytes: 0, error: `HTTP ${res.status}` };
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 50) return { ok: false, bytes: buf.length, error: "Empty image body" };
      await fs.writeFile(destPath, buf);
      return { ok: true, bytes: buf.length };
    } catch (err) {
      if (attempt === retries) return { ok: false, bytes: 0, error: err instanceof Error ? err.message : String(err) };
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  return { ok: false, bytes: 0, error: "Unknown error" };
}

async function main() {
  const snapPath = path.resolve(process.cwd(), "data", "raw", "elturco-snapshot.json");
  const snap = JSON.parse(await fs.readFile(snapPath, "utf8")) as SnapshotPayload;

  const productsDir = path.resolve(process.cwd(), "assets", "products");
  const brandDir = path.resolve(process.cwd(), "assets", "brand");
  await fs.mkdir(productsDir, { recursive: true });
  await fs.mkdir(brandDir, { recursive: true });

  const officialLogoUrl = "https://elturco.cl/wp-content/uploads/2026/07/imagen_2026-07-29_182945044.png";
  const logoRes = await downloadFile(officialLogoUrl, path.join(brandDir, "elturco-logo-original.png"));
  console.log("Logo oficial:", logoRes.ok ? `/assets/brand/elturco-logo-original.png (${logoRes.bytes} bytes)` : logoRes.error);

  const uniqueImgBySrc = new Map<string, SnapshotImage>();
  for (const p of snap.storeProducts || []) {
    for (const img of p.images || []) {
      if (img?.src && img.src.startsWith("http") && !uniqueImgBySrc.has(img.src)) {
        uniqueImgBySrc.set(img.src, img);
      }
    }
  }

  const entries = [...uniqueImgBySrc.entries()];
  console.log(`Sincronizando ${entries.length} imágenes reales (con respaldo thumbnail/srcset para 404)...`);

  const urlMap: Record<string, string> = {};
  const failed: Array<{ url: string; error: string }> = [];
  let completed = 0;
  let totalBytes = 0;
  let idx = 0;
  const concurrency = 8;

  async function worker() {
    while (idx < entries.length) {
      const i = idx++;
      const [primarySrc, imgObj] = entries[i];
      const candidates = buildCandidateUrls(imgObj);
      let savedRel = "";
      let lastError = "HTTP 404";

      for (const candidate of candidates) {
        const fileName = sanitizeLocalFilename(candidate);
        const localAbs = path.join(productsDir, fileName);
        const res = await downloadFile(candidate, localAbs);
        if (res.ok) {
          savedRel = `/assets/products/${fileName}`;
          totalBytes += res.bytes;
          break;
        }
        lastError = res.error || "failed";
      }

      completed++;
      if (savedRel) {
        urlMap[primarySrc] = savedRel;
      } else {
        failed.push({ url: primarySrc, error: lastError });
      }

      if (completed % 150 === 0 || completed === entries.length) {
        console.log(`  Progreso: ${completed}/${entries.length} (ok: ${Object.keys(urlMap).length}, fallos: ${failed.length})`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));

  const mapOut = path.resolve(process.cwd(), "data", "raw", "media-map.json");
  await fs.writeFile(
    mapOut,
    JSON.stringify(
      {
        syncedAt: new Date().toISOString(),
        logo: logoRes.ok ? "/assets/brand/elturco-logo-original.png" : officialLogoUrl,
        totalUniqueUrls: entries.length,
        downloadedCount: Object.keys(urlMap).length,
        totalMegabytes: Number((totalBytes / (1024 * 1024)).toFixed(2)),
        failed,
        urlMap,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Media sync listo: ${Object.keys(urlMap).length}/${entries.length} descargadas (${failed.length} 404 reales en origen)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
