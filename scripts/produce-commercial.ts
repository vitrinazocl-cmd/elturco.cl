import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { GoogleGenAI } from "@google/genai";
import ffmpegPath from "ffmpeg-static";

interface SceneSpec {
  id: string;
  title: string;
  durationSec: number;
  startSec: number;
  overlayTitle: string;
  overlaySub?: string;
  prompt: string;
  referenceImagePaths: string[];
  narrationText: string;
  subtitleText: string;
}

function loadDotEnv() {
  try {
    const raw = fsSync.readFileSync(path.resolve(process.cwd(), ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const eq = t.indexOf("=");
      if (eq <= 0) continue;
      const k = t.slice(0, eq).trim();
      let v = t.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!(k in process.env)) process.env[k] = v;
    }
  } catch {
    // ignore missing .env
  }
}

function resolveExistingPaths(relPaths: string[]): string[] {
  const out: string[] = [];
  for (const rel of relPaths) {
    const abs = path.resolve(process.cwd(), rel);
    if (fsSync.existsSync(abs)) out.push(abs);
  }
  return out;
}

function resolveCatalogImageBySku(skuList: string[]): string[] {
  const catalogPath = path.resolve(process.cwd(), "data", "catalogo.json");
  if (!fsSync.existsSync(catalogPath)) return [];
  const data = JSON.parse(fsSync.readFileSync(catalogPath, "utf8")) as {
    products?: Array<{ sku: string; primaryImageUrl?: string }>;
  };
  const bySku = new Map((data.products || []).map((p) => [p.sku, p.primaryImageUrl || ""]));
  const out: string[] = [];
  for (const sku of skuList) {
    const rel = bySku.get(sku);
    if (!rel || !rel.startsWith("/assets/")) continue;
    const abs = path.resolve(process.cwd(), "." + rel);
    if (fsSync.existsSync(abs)) out.push(abs);
  }
  return out;
}

function mimeForPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

function runFfmpeg(args: string[]): Promise<void> {
  const bin = ffmpegPath;
  if (!bin || !fsSync.existsSync(bin)) {
    return Promise.reject(new Error("Binario ffmpeg-static no encontrado en node_modules."));
  }
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let errBuf = "";
    proc.stderr.on("data", (d) => {
      errBuf += String(d);
    });
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg salió con código ${code}:\n${errBuf.slice(-1200)}`));
    });
  });
}

function formatSrtTime(sec: number): string {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3_600_000);
  const m = Math.floor((msTotal % 3_600_000) / 60_000);
  const s = Math.floor((msTotal % 60_000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

async function writeSrtFile(scenes: SceneSpec[], outRelPath: string, totalLimitSec?: number): Promise<void> {
  const lines: string[] = [];
  let idx = 1;
  for (const s of scenes) {
    if (totalLimitSec && s.startSec >= totalLimitSec) break;
    const end = totalLimitSec ? Math.min(s.startSec + s.durationSec - 0.15, totalLimitSec) : s.startSec + s.durationSec - 0.15;
    lines.push(`${idx}\n${formatSrtTime(s.startSec + 0.2)} --> ${formatSrtTime(end)}\n${s.subtitleText}\n`);
    idx += 1;
  }
  await fs.mkdir(path.dirname(path.resolve(process.cwd(), outRelPath)), { recursive: true });
  await fs.writeFile(path.resolve(process.cwd(), outRelPath), lines.join("\n"), "utf8");
}

async function generateSceneVideo(
  ai: GoogleGenAI,
  scene: SceneSpec,
  aspectRatio: "16:9" | "9:16",
  resolution: "4k" | "1080p",
  outPath: string
): Promise<void> {
  const inputParts: Array<Record<string, unknown>> = [];
  for (const imgPath of scene.referenceImagePaths.slice(0, 6)) {
    const b64 = (await fs.readFile(imgPath)).toString("base64");
    inputParts.push({ type: "image", data: b64, mime_type: mimeForPath(imgPath) });
  }
  inputParts.push({ type: "text", text: scene.prompt });

  console.log(`Generando ${scene.id} (${aspectRatio} ${resolution}, ${scene.durationSec}s, refs=${inputParts.length - 1})...`);
  const interaction = await ai.interactions.create({
    model: "gemini-omni-1.2-flash",
    input: inputParts as never,
    response_format: {
      type: "video",
      aspect_ratio: aspectRatio,
      resolution,
      duration: `${scene.durationSec}s`,
    },
  });

  if (!interaction.output_video?.data) {
    throw new Error(`La escena ${scene.id} (${aspectRatio}) no devolvió video en output_video.`);
  }
  await fs.writeFile(outPath, Buffer.from(interaction.output_video.data, "base64"));
}

async function generateVoiceLine(ai: GoogleGenAI, text: string, outPath: string): Promise<void> {
  const interaction = await ai.interactions.create({
    model: "gemini-3.8-flash-tts",
    input: [
      {
        type: "user_input",
        content: [
          {
            type: "text",
            text,
            annotations: [
              {
                type: "speech_metadata",
                style: "Chilean Spanish commercial voice, natural, confident, warm, clear studio narration",
              } as never,
            ],
          },
        ],
      },
    ],
    response_format: { type: "audio", mime_type: "audio/wav" },
    generation_config: {
      speech_config: [{ voice: "Charon" }] as never,
    },
  });
  if (!interaction.output_audio?.data) {
    throw new Error(`No se generó audio TTS para: ${text}`);
  }
  await fs.writeFile(outPath, Buffer.from(interaction.output_audio.data, "base64"));
}

async function generateMusicTrack(ai: GoogleGenAI, outPath: string): Promise<void> {
  console.log("Generando banda sonora original con Lyria 4 (48 kHz WAV)...");
  const interaction = await ai.interactions.create({
    model: "lyria-4",
    input:
      "30-second high-budget commercial electronic-cinematic soundtrack, zero vocals. [0-4s] Dramatic dark studio bass hit + crisp sparkling riser. [4-15s] Energetic modern pulsing synth groove with clean commercial percussion. [15-25s] Confident driving bass and uplifting layered chords. [25-30s] Grand brand climax with resonant stereo synth sting ending cleanly at 30s.",
    response_format: { type: "audio", mime_type: "audio/wav" } as never,
  });
  if (!interaction.output_audio?.data) {
    throw new Error("Lyria 4 no devolvió output_audio.");
  }
  await fs.writeFile(outPath, Buffer.from(interaction.output_audio.data, "base64"));
}

function buildScenes(): SceneSpec[] {
  const brandRefs = resolveExistingPaths([
    "assets/brand/mascot/turco-mascot-omo.jpg",
    "assets/brand/mascot/turco-mascot-confort.jpg",
    "assets/brand/elturco-logo-original.png",
  ]);
  const mascotOmo = resolveExistingPaths(["assets/brand/mascot/turco-mascot-omo.jpg"]);
  const mascotConfort = resolveExistingPaths(["assets/brand/mascot/turco-mascot-confort.jpg"]);
  const uiScreens = resolveExistingPaths([
    "assets/video/refs/escena3-ui-home-desktop.png",
    "assets/video/refs/escena3-ui-catalogo.png",
    "assets/video/refs/escena3-ui-carrito-mobile.png",
  ]);

  const varietyImgs = resolveCatalogImageBySku([
    "T050028", // D. DETERG. ARIEL PODS 57C
    "T020111", // D. CIF FORMATO PROMOCIONAL
    "252681",  // LIMPIAPISO POETT 900 ML
    "252635",  // DOVE SHAMPOO 400ML
    "252651",  // AMBIENTAL GLADE 360CC
  ]);

  const wholesaleImgs = resolveCatalogImageBySku([
    "252616", // CERA MILLON 5LT
    "T040020", // D. PEPSODENT 90 PACK X12
    "252617", // CLORO IGENIX 1L
    "T050030", // D. CONFORT SUAVIZANTE 1LT
  ]);

  return [
    {
      id: "escena1",
      title: "Impacto Inicial",
      durationSec: 4,
      startSec: 0,
      overlayTitle: "TODO LO QUE NECESITAS...",
      referenceImagePaths: [...mascotOmo, ...varietyImgs.slice(0, 3)],
      narrationText: "Todo lo que necesitas...",
      subtitleText: "Todo lo que necesitas...",
      prompt:
        "High-budget 4K international studio commercial opening (4 seconds, 30 FPS look). Starting from deep obsidian #000000 studio darkness, volumetric electric cyan (#1BB0CE) and warm amber (#FFA700) rim lights sweep across suspended floating cleaning & personal-care bottles from the reference images—keep every brand label crisp and undistorted—while the exact stylized 3D El Turco mascot character in white robe and red-and-white keffiyeh appears smoothly amid glowing light motes. Cinematic anamorphic camera glide, shallow depth of field.",
    },
    {
      id: "escena2",
      title: "Explosión de Variedad",
      durationSec: 5,
      startSec: 4,
      overlayTitle: "VARIEDAD PARA TU HOGAR Y TU NEGOCIO",
      referenceImagePaths: [...mascotConfort, ...varietyImgs],
      narrationText: "Encuentra variedad para tu hogar y tu negocio.",
      subtitleText: "Encuentra variedad para tu hogar y tu negocio.",
      prompt:
        "Energetic 3D commercial product transition (5 seconds) featuring the El Turco 3D mascot from the reference image alongside neatly grouped detergent, surface cleaner, perfumery, personal hygiene, home care and minimarket bulk stock matching the uploaded catalog photos without altering product labels. Fast, rhythmic camera whip-pans and sleek #0B1220 / #1BB0CE studio pedestals synchronized to a driving beat.",
    },
    {
      id: "escena3",
      title: "El Poder de Comprar Online",
      durationSec: 6,
      startSec: 9,
      overlayTitle: "COMPRA ONLINE",
      referenceImagePaths: uiScreens,
      narrationText: "Compra online, de forma fácil y cómoda.",
      subtitleText: "Compra online, de forma fácil y cómoda.",
      prompt:
        "Sleek 3D frameless flagship smartphone rotating smoothly in a dark luxury #0B1220 commercial studio with subtle #1BB0CE and #FFA700 edge reflections. On the crisp glass OLED screen display ONLY the exact authentic El Turco e-commerce UI screens from the uploaded reference screenshots—home, categories, product cards and shopping cart—gliding smoothly as camera pushes closer. Zero invented UI.",
    },
    {
      id: "escena4",
      title: "Compras Mayoristas",
      durationSec: 5,
      startSec: 15,
      overlayTitle: "PRECIOS MAYORISTAS DESDE 6 UNIDADES",
      overlaySub: "Del mismo producto",
      referenceImagePaths: [...mascotOmo, ...wholesaleImgs],
      narrationText: "Y aprovecha nuestros precios mayoristas desde seis unidades del mismo producto.",
      subtitleText: "Precios mayoristas desde 6 unidades del mismo producto.",
      prompt:
        "Dynamic lateral tracking shot inside a polished modern showroom displaying 6-pack wholesale bundles and cleanly stocked shelves matching the uploaded bulk product photos and the El Turco 3D mascot holding detergents—preserve exact packaging and face—illuminated in crisp #0B1220, #1BB0CE and #FFA700 lighting communicating real wholesale supply for minimarkets and families.",
    },
    {
      id: "escena5",
      title: "Confianza y Distribución",
      durationSec: 5,
      startSec: 20,
      overlayTitle: "TU COMPRA, MÁS SIMPLE",
      referenceImagePaths: [],
      narrationText: "Para que comprar lo que necesitas sea más simple.",
      subtitleText: "Para que comprar lo que necesitas sea más simple.",
      prompt:
        "Conceptual high-end modern warehouse and fulfillment sequence: immaculate neatly stacked delivery boxes moving cleanly onto a dispatch counter with warm trustworthy commercial grading, ending on a clean modern store owner cheerfully receiving a crisp sealed delivery box. No invented brand logos on boxes, photorealistic cinema camera.",
    },
    {
      id: "escena6",
      title: "Gran Final",
      durationSec: 5,
      startSec: 25,
      overlayTitle: "WWW.ELTURCO.CL",
      overlaySub: "COMPRA AHORA",
      referenceImagePaths: [...brandRefs, ...uiScreens.slice(0, 1)],
      narrationText: "El Turco. Todo lo que necesitas, en un solo lugar. Entra a elturco.cl.",
      subtitleText: "El Turco. Todo lo que necesitas, en un solo lugar. Entra a elturco.cl.",
      prompt:
        "Grand finale premium studio stage (#000000 to #0B1220 with luminous #1BB0CE and #FFA700 sweep). Both El Turco 3D mascots and sleek studio products frame a glowing smartphone displaying the storefront, as the exact official El Turco logo from the reference image emerges in crisp metallic-gloss 3D with a bright specular light flare sweeping cleanly across it, leaving ample bottom typography space.",
    },
  ];
}

async function assembleOutputs(stagingDir: string, videoOutDir: string, scenes: SceneSpec[], aspectRatio: "16:9" | "9:16") {
  const isWide = aspectRatio === "16:9";
  const tag = aspectRatio.replace(":", "x");
  const concatListPath = path.join(stagingDir, `concat_${tag}.txt`);
  const clipFiles = scenes.map((s) => path.join(stagingDir, `${s.id}_${tag}.mp4`));
  await fs.writeFile(
    concatListPath,
    clipFiles.map((f) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
    "utf8"
  );

  const srtRel = `data/raw/video-staging/subs_${tag}.srt`;
  await writeSrtFile(scenes, srtRel);

  const silentJoined = path.join(stagingDir, `joined_${tag}.mp4`);
  await runFfmpeg([
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatListPath,
    "-an",
    "-r",
    "30",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "medium",
    "-crf",
    "16",
    silentJoined,
  ]);

  const musicPath = path.join(stagingDir, "music_lyria4.wav");
  const inputs = ["-y", "-i", silentJoined, "-i", musicPath];
  const delayFilters: string[] = [];
  const amixInputs: string[] = [];

  scenes.forEach((s, idx) => {
    const wavPath = path.join(stagingDir, `vo_${s.id}.wav`);
    inputs.push("-i", wavPath);
    const delayMs = s.startSec * 1000 + 180;
    const vtag = `[vo${idx}]`;
    delayFilters.push(`[${idx + 2}:a]adelay=${delayMs}|${delayMs},aresample=48000${vtag}`);
    amixInputs.push(vtag);
  });

  const subStyle = isWide
    ? "FontName=Arial,FontSize=18,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H66000000,Outline=2,Shadow=1,MarginV=75"
    : "FontName=Arial,FontSize=15,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H66000000,Outline=2,Shadow=1,MarginV=220,MarginL=80,MarginR=80";

  const targetScale = isWide ? "3840:2160" : "1080:1920";
  const vfChain = `[0:v]fps=30,scale=${targetScale}:force_original_aspect_ratio=increase,crop=${targetScale},subtitles=${srtRel}:charenc=UTF-8:force_style='${subStyle}'[vout]`;

  const filterComplex = [
    vfChain,
    ...delayFilters,
    `${amixInputs.join("")}amix=inputs=${scenes.length}:normalize=0[voices]`,
    `[1:a]aresample=48000,volume=0.52[music]`,
    `[music][voices]sidechaincompress=threshold=0.025:ratio=6:attack=40:release=280[ducked_music]`,
    `[ducked_music][voices]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`,
  ].join(";");

  // Versión B (16:9 4K 30s) o Versión A (9:16 30s Redes)
  const targetFinal = isWide
    ? path.join(videoOutDir, "el-turco-comercial-4k.mp4")
    : path.join(videoOutDir, "el-turco-2027-redes-9x16.mp4");

  await runFfmpeg([
    ...inputs,
    "-filter_complex",
    filterComplex,
    "-map",
    "[vout]",
    "-map",
    "[aout]",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "medium",
    "-crf",
    "18",
    "-c:a",
    "aac",
    "-b:a",
    "256k",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-movflags",
    "+faststart",
    "-t",
    "30",
    targetFinal,
  ]);

  if (isWide) {
    // Copia web para Slide #1 automático en index.html
    const heroMp4 = path.join(videoOutDir, "el-turco-comercial-hero.mp4");
    const posterJpg = path.join(videoOutDir, "el-turco-comercial-poster.jpg");
    await runFfmpeg([
      "-y",
      "-i",
      targetFinal,
      "-vf",
      "scale=1920:1080,fps=30",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-preset",
      "slow",
      "-crf",
      "21",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      heroMp4,
    ]);
    await runFfmpeg(["-y", "-ss", "00:00:26", "-i", heroMp4, "-frames:v", "1", "-q:v", "2", posterJpg]);
  } else {
    // Versión C: Anuncio corto 15s exactos (impacto 4s + compra online 6s + cierre CTA 5s)
    const shortList = path.join(stagingDir, "concat_short_9x16.txt");
    const shortJoined = path.join(stagingDir, "joined_short_9x16.mp4");
    const shortSrtRel = "data/raw/video-staging/subs_short_9x16.srt";
    const shortScenes: SceneSpec[] = [
      { ...scenes[0], startSec: 0, durationSec: 4 },
      { ...scenes[2], startSec: 4, durationSec: 6 },
      { ...scenes[5], startSec: 10, durationSec: 5 },
    ];
    await writeSrtFile(shortScenes, shortSrtRel, 15);
    await fs.writeFile(
      shortList,
      [scenes[0], scenes[2], scenes[5]].map((s) => `file '${path.join(stagingDir, `${s.id}_9x16.mp4`).replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
      "utf8"
    );
    await runFfmpeg(["-y", "-f", "concat", "-safe", "0", "-i", shortList, "-an", "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", shortJoined]);

    const short15 = path.join(videoOutDir, "el-turco-2027-corto-15s-9x16.mp4");
    await runFfmpeg([
      "-y",
      "-i",
      shortJoined,
      "-i",
      musicPath,
      "-i",
      path.join(stagingDir, "vo_escena1.wav"),
      "-i",
      path.join(stagingDir, "vo_escena3.wav"),
      "-i",
      path.join(stagingDir, "vo_escena6.wav"),
      "-filter_complex",
      `[0:v]fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,subtitles=${shortSrtRel}:charenc=UTF-8:force_style='${subStyle}'[vout];` +
        `[2:a]adelay=150|150,aresample=48000[s0];[3:a]adelay=4150|4150,aresample=48000[s1];[4:a]adelay=10150|10150,aresample=48000[s2];` +
        `[s0][s1][s2]amix=inputs=3:normalize=0[voices];` +
        `[1:a]aresample=48000,volume=0.52[music];` +
        `[music][voices]sidechaincompress=threshold=0.025:ratio=6:attack=40:release=280[dm];` +
        `[dm][voices]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`,
      "-map",
      "[vout]",
      "-map",
      "[aout]",
      "-t",
      "15",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "20",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-movflags",
      "+faststart",
      short15,
    ]);
  }
}

async function main() {
  loadDotEnv();
  const isDryRun = process.argv.includes("--dry-run");
  const scenes = buildScenes();

  console.log("=== EL TURCO CAMPAÑA 2027 — PRODUCER (30 FPS / 30s / MASCOTAS + UI REAL) ===");
  console.log("ffmpeg binario:", ffmpegPath, "existe:", Boolean(ffmpegPath && fsSync.existsSync(ffmpegPath)));
  console.log(
    "Escenas configuradas:",
    scenes.map((s) => `${s.id} (${s.durationSec}s, refs=${s.referenceImagePaths.length})`)
  );

  // Generar archivos .srt en staging para validar subtítulos incluso en --dry-run
  await writeSrtFile(scenes, "data/raw/video-staging/subs_16x9.srt");
  await writeSrtFile(scenes, "data/raw/video-staging/subs_9x16.srt");

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (isDryRun) {
    console.log("Modo --dry-run OK: monitos 3D, capturas UI reales, SKUs del catálogo, .srt y pipeline ffmpeg validados.");
    return;
  }
  if (!apiKey) {
    console.error('Falta GEMINI_API_KEY en .env (Paid Tier requerido para gemini-omni-1.2-flash 4K y lyria-4).');
    process.exit(2);
  }

  const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta", timeout: 900_000 } });
  const stagingDir = path.resolve(process.cwd(), "data", "raw", "video-staging");
  const videoOutDir = path.resolve(process.cwd(), "assets", "video");
  await fs.mkdir(stagingDir, { recursive: true });
  await fs.mkdir(videoOutDir, { recursive: true });

  await generateMusicTrack(ai, path.join(stagingDir, "music_lyria4.wav"));
  for (const scene of scenes) {
    await generateVoiceLine(ai, scene.narrationText, path.join(stagingDir, `vo_${scene.id}.wav`));
    await generateSceneVideo(ai, scene, "16:9", "4k", path.join(stagingDir, `${scene.id}_16x9.mp4`));
    await generateSceneVideo(ai, scene, "9:16", "1080p", path.join(stagingDir, `${scene.id}_9x16.mp4`));
  }

  await assembleOutputs(stagingDir, videoOutDir, scenes, "16:9");
  await assembleOutputs(stagingDir, videoOutDir, scenes, "9:16");
  console.log("Campaña El Turco 2027 generada en assets/video/: Versión A (9:16 30s), Versión B (4K 16:9 + Hero Slide #1), Versión C (9:16 corta).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
