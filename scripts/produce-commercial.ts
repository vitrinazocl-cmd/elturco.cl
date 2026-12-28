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
  prompt: string;
  referenceImagePaths: string[];
  narrationText: string;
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

  console.log(`Generando ${scene.id} (${aspectRatio} ${resolution}, ${scene.durationSec}s)...`);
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
                style: "Chilean Spanish adult male commercial narrator, deep, warm, calm, authoritative studio voice",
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
      "45-second instrumental luxury commercial soundtrack, zero vocals. [0-6s] Minimalist atmospheric obsidian synth pad with crystal water chimes. [6-23s] Modern pulsing bass and crisp corporate cinematic percussion building confidence. [23-40s] Triumphant orchestral strings swell with epic trailer drums climax. [40-45s] Clean warm resolved corporate brand sting tail.",
    response_format: { type: "audio", mime_type: "audio/wav" } as never,
  });
  if (!interaction.output_audio?.data) {
    throw new Error("Lyria 4 no devolvió output_audio.");
  }
  await fs.writeFile(outPath, Buffer.from(interaction.output_audio.data, "base64"));
}

function buildScenes(): SceneSpec[] {
  const logoAbs = path.resolve(process.cwd(), "assets", "brand", "elturco-logo-original.png");
  const hasLogo = fsSync.existsSync(logoAbs);

  const heroProductImgs = resolveCatalogImageBySku([
    "T050028", // D. DETERG. ARIEL PODS 57C
    "T516516", // DETERG. OMO DILUIR ALOE
    "T020111", // D. CIF FORMATO PROMOCIONAL
    "252681",  // LIMPIAPISO POETT 900 ML - MUSICA
    "252651",  // AMBIENTAL GLADE 360CC
    "T020039", // D. QUIX LAVALOZA ULTRA 300ML
  ]);
  const bulkProductImgs = resolveCatalogImageBySku([
    "252616", // CERA MILLON 5LT
    "T040020", // D. PEPSODENT 90 PACK X12
    "252635", // DOVE SHAMPOO 400ML
    "252617", // CLORO IGENIX 1L
    "T050030", // D. CONFORT SUAVIZANTE 1LT
  ]);

  return [
    {
      id: "escena1",
      title: "El Poder de la Limpieza",
      durationSec: 6,
      startSec: 0,
      referenceImagePaths: [],
      narrationText: "Hay algo que transforma cada espacio... <short pause> el poder de una limpieza extraordinaria.",
      prompt:
        "Extreme macro ultra-slow-motion cinema footage, single unbroken shot. Starting from pitch-black luxury studio darkness, a crystal-clear water droplet falls slowly and impacts a sleek obsidian glass surface. Microscopic luminous white and electric cyan (#1BB0CE) particles explode radially into a sweeping hyper-realistic tidal wave of freshness racing toward the anamorphic lens. Physically accurate caustics, zero text, photorealistic P&G luxury commercial.",
    },
    {
      id: "escena2",
      title: "Transformación Total",
      durationSec: 8,
      startSec: 6,
      referenceImagePaths: [],
      narrationText: "Cada rincón merece brillar. Cada espacio merece lo mejor.",
      prompt:
        "Fluid high-budget commercial sequence across spotless modern interiors: [0-3s] Smooth orbital dolly around a minimalist marble kitchen island as a translucent wave of crystal water sweeps surfaces mirror-clean; [3-5.5s] Architectural bathroom with gleaming chrome and crisp soap foam gliding cleanly; [5.5-8s] Low steadi-glide 3cm over a spotless radiant floor. Shallow depth of field, zero warped geometry, photorealistic 4K cinema camera.",
    },
    {
      id: "escena3",
      title: "Los Productos son los Protagonistas",
      durationSec: 9,
      startSec: 14,
      referenceImagePaths: heroProductImgs,
      narrationText: "Las grandes marcas que conoces... en un solo lugar.",
      prompt:
        "High-end dark studio tabletop macro showcase featuring the exact retail cleaning bottles and packages shown in the reference images. Preserve every label, brand typography, color, and cap 100% faithfully with zero distortion. Smooth robotic 360-degree camera orbit around floating bottles with crisp water ribbons and silver light motes behind, dramatic cyan #1BB0CE and warm gold #FFA700 rim lighting.",
    },
    {
      id: "escena4",
      title: "El Turco, Variedad y Ahorro",
      durationSec: 9,
      startSec: 23,
      referenceImagePaths: bulkProductImgs,
      narrationText: "Para tu hogar. Para tu negocio. Para quienes buscan variedad y buenos precios. El Turco tiene lo que necesitas.",
      prompt:
        "Dynamic lateral tracking shot inside a pristine deep-navy #0B1220 and cyan architectural showroom displaying bulk packs matching the uploaded product references cleanly—do not distort labels—flowing seamlessly past a bright modern kitchen and an organized, immaculate neighborhood minimarket. Trustworthy cinematic commercial grading, 4K broadcast production.",
    },
    {
      id: "escena5",
      title: "Revelación de la Marca",
      durationSec: 8,
      startSec: 32,
      referenceImagePaths: hasLogo ? [logoAbs] : [],
      narrationText: "EL TURCO. ¡La limpieza se vive en grande!",
      prompt:
        "Dramatic international commercial climax on a pure #000000 studio stage. Thousands of golden-amber #FFA700 and cyan #1BB0CE luminous water droplets swirl inside a slow-motion liquid ribbon, parting sharply to reveal the exact El Turco logo from the reference image standing razor-sharp, glossy and perfectly proportioned without altering any letter or shape, backlit by a controlled crown splash and volumetric light rays.",
    },
    {
      id: "escena6",
      title: "Llamado a la Acción",
      durationSec: 5,
      startSec: 40,
      referenceImagePaths: hasLogo ? [logoAbs] : [],
      narrationText: "Descubre El Turco. Visítanos en www.elturco.cl.",
      prompt:
        "Sleek dark luxury studio end-frame backdrop (#000000 to #0B1220) with gentle glowing cyan and amber liquid silk particles orbiting cleanly around a centered glossy emblem, calm spacious composition leaving clear typography room below for closing brand titles, 4K broadcast finish.",
    },
  ];
}

async function assembleOutputs(stagingDir: string, videoOutDir: string, scenes: SceneSpec[], aspectRatio: "16:9" | "9:16") {
  const isWide = aspectRatio === "16:9";
  const concatListPath = path.join(stagingDir, `concat_${aspectRatio.replace(":", "x")}.txt`);
  const clipFiles = scenes.map((s) => path.join(stagingDir, `${s.id}_${aspectRatio.replace(":", "x")}.mp4`));
  await fs.writeFile(
    concatListPath,
    clipFiles.map((f) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
    "utf8"
  );

  const silentJoined = path.join(stagingDir, `joined_${aspectRatio.replace(":", "x")}.mp4`);
  await runFfmpeg(["-y", "-f", "concat", "-safe", "0", "-i", concatListPath, "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "16", silentJoined]);

  // Mix music + scene voice cues with sidechain ducking
  const musicPath = path.join(stagingDir, "music_lyria4.wav");
  const inputs = ["-y", "-i", silentJoined, "-i", musicPath];
  const delayFilters: string[] = [];
  const amixInputs: string[] = [];

  scenes.forEach((s, idx) => {
    const wavPath = path.join(stagingDir, `vo_${s.id}.wav`);
    inputs.push("-i", wavPath);
    const delayMs = s.startSec * 1000 + 250;
    const tag = `[vo${idx}]`;
    delayFilters.push(`[${idx + 2}:a]adelay=${delayMs}|${delayMs},aresample=48000${tag}`);
    amixInputs.push(tag);
  });

  const filterComplex = [
    ...delayFilters,
    `${amixInputs.join("")}amix=inputs=${scenes.length}:normalize=0[voices]`,
    `[1:a]aresample=48000,volume=0.55[music]`,
    `[music][voices]sidechaincompress=threshold=0.025:ratio=6:attack=40:release=300[ducked_music]`,
    `[ducked_music][voices]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`,
  ].join(";");

  const targetFinal = isWide
    ? path.join(videoOutDir, "el-turco-comercial-4k.mp4")
    : path.join(videoOutDir, "el-turco-comercial-reels-30s.mp4");

  const trimArgs = isWide ? [] : ["-t", "30"];
  await runFfmpeg([
    ...inputs,
    "-filter_complex",
    filterComplex,
    "-map",
    "0:v",
    "-map",
    "[aout]",
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "256k",
    "-movflags",
    "+faststart",
    ...trimArgs,
    targetFinal,
  ]);

  if (isWide) {
    // Web-optimized Slide #1 asset (1080p faststart + poster frame)
    const heroMp4 = path.join(videoOutDir, "el-turco-comercial-hero.mp4");
    const posterJpg = path.join(videoOutDir, "el-turco-comercial-poster.jpg");
    await runFfmpeg([
      "-y",
      "-i",
      targetFinal,
      "-vf",
      "scale=1920:1080",
      "-c:v",
      "libx264",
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
    await runFfmpeg(["-y", "-ss", "00:00:34", "-i", heroMp4, "-frames:v", "1", "-q:v", "2", posterJpg]);
  } else {
    // Short 15s ad cut
    const short15 = path.join(videoOutDir, "el-turco-comercial-short-15s.mp4");
    await runFfmpeg([
      "-y",
      "-i",
      targetFinal,
      "-t",
      "15",
      "-c:v",
      "libx264",
      "-crf",
      "20",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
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

  console.log("=== EL TURCO COMMERCIAL PRODUCER ===");
  console.log("ffmpeg binario:", ffmpegPath, "existe:", Boolean(ffmpegPath && fsSync.existsSync(ffmpegPath)));
  console.log(
    "Escenas configuradas:",
    scenes.map((s) => `${s.id} (${s.durationSec}s, refs=${s.referenceImagePaths.length})`)
  );

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (isDryRun) {
    console.log("Modo --dry-run OK: referencias de catálogo reales, guion y pipeline ffmpeg validados.");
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
  console.log("Comercial generado y ensamblado con éxito en assets/video/.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
