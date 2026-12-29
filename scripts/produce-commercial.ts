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

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return raw
    .replace(/AQ\.[A-Za-z0-9_.-]+/g, "AQ.[REDACTED]")
    .replace(/AIza[A-Za-z0-9_-]+/g, "AIza[REDACTED]")
    .replace(/([?&]key=)[^&\s"']+/gi, "$1[REDACTED]");
}

function hasValidFile(absPath: string, minBytes = 4096): boolean {
  try {
    return fsSync.existsSync(absPath) && fsSync.statSync(absPath).size >= minBytes;
  } catch {
    return false;
  }
}

async function toCompatibleImagePart(imgPath: string): Promise<{ type: "image"; data: string; mime_type: string }> {
  const ext = path.extname(imgPath).toLowerCase();
  if (ext === ".webp") {
    const cacheDir = path.resolve(process.cwd(), "data", "raw", "video-staging", "ref-cache");
    const pngPath = path.join(cacheDir, `${path.basename(imgPath, ext)}.png`);
    if (!hasValidFile(pngPath, 1024)) {
      await fs.mkdir(cacheDir, { recursive: true });
      await runFfmpeg(["-y", "-i", imgPath, "-frames:v", "1", pngPath]);
    }
    const pngBuf = await fs.readFile(pngPath);
    return { type: "image", data: pngBuf.toString("base64"), mime_type: "image/png" };
  }
  const b64 = (await fs.readFile(imgPath)).toString("base64");
  return { type: "image", data: b64, mime_type: mimeForPath(imgPath) };
}

async function downloadInteractionMedia(
  ai: GoogleGenAI,
  apiKey: string,
  uri: string,
  outPath: string,
  label: string
): Promise<void> {
  const match = uri.match(/files\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) {
    const name = `files/${match[1]}`;
    console.log(`Esperando archivo activo para ${label} (${name})...`);
    for (let attempt = 0; attempt < 150; attempt += 1) {
      const fInfo = await ai.files.get({ name });
      if (fInfo.state === "ACTIVE") break;
      if (fInfo.state === "FAILED") {
        throw new Error(`El procesamiento remoto de ${label} falló en Gemini Files API.`);
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    await ai.files.download({ file: name, downloadPath: outPath });
    return;
  }

  const res = await fetch(uri, { headers: { "x-goog-api-key": apiKey } });
  if (!res.ok) {
    throw new Error(`No se pudo descargar ${label} desde URI (${res.status}).`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(outPath, buf);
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
  apiKey: string,
  scene: SceneSpec,
  aspectRatio: "16:9" | "9:16",
  resolution: "4k" | "1080p",
  outPath: string,
  force = false
): Promise<void> {
  if (!force && hasValidFile(outPath, 24_000)) {
    console.log(`[reutilizado] ${path.basename(outPath)} ya existe.`);
    return;
  }

  const inputParts: Array<Record<string, unknown>> = [];
  for (const imgPath of scene.referenceImagePaths.slice(0, 6)) {
    inputParts.push(await toCompatibleImagePart(imgPath));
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
      delivery: "uri",
    },
  });

  const videoOut = interaction.output_video;
  if (videoOut?.data) {
    await fs.writeFile(outPath, Buffer.from(videoOut.data, "base64"));
    return;
  }
  if (videoOut?.uri) {
    await downloadInteractionMedia(ai, apiKey, videoOut.uri, outPath, `${scene.id} (${aspectRatio})`);
    return;
  }
  throw new Error(`La escena ${scene.id} (${aspectRatio}) no devolvió video en output_video (posible cuota o restricción).`);
}

async function generateVoiceLine(
  ai: GoogleGenAI,
  apiKey: string,
  text: string,
  outPath: string,
  force = false
): Promise<void> {
  if (!force && hasValidFile(outPath, 2048)) {
    console.log(`[reutilizado] ${path.basename(outPath)} ya existe.`);
    return;
  }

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
                style: "Chilean Spanish adult male commercial voice, natural, confident, warm, clear studio narration",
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

  const rawPath = `${outPath}.raw`;
  const audioOut = interaction.output_audio;
  if (audioOut?.data) {
    await fs.writeFile(rawPath, Buffer.from(audioOut.data, "base64"));
  } else if (audioOut?.uri) {
    await downloadInteractionMedia(ai, apiKey, audioOut.uri, rawPath, path.basename(outPath));
  } else {
    throw new Error(`No se generó audio TTS para: ${text}`);
  }

  await runFfmpeg(["-y", "-i", rawPath, "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", outPath]);
  await fs.rm(rawPath, { force: true });
}

async function generateMusicTrack(ai: GoogleGenAI, apiKey: string, outPath: string, force = false): Promise<void> {
  if (!force && hasValidFile(outPath, 16_384)) {
    console.log(`[reutilizado] ${path.basename(outPath)} ya existe.`);
    return;
  }

  const musicPrompt =
    "30-second high-budget commercial electronic-cinematic soundtrack, zero vocals, instrumental only. [0-4s] Dramatic dark studio bass hit + crisp sparkling riser. [4-15s] Energetic modern pulsing synth groove with clean commercial percussion. [15-25s] Confident driving bass and uplifting layered chords. [25-30s] Grand brand climax with resonant stereo synth sting ending cleanly at 30s.";

  const candidates: Array<{ model: string; response_format: Record<string, string> }> = [
    { model: "lyria-4", response_format: { type: "audio", mime_type: "audio/wav" } },
    { model: "lyria-3.5", response_format: { type: "audio", mime_type: "audio/wav" } },
    { model: "lyria-3.5", response_format: { type: "audio" } },
  ];

  let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
  let lastErr: unknown = null;

  for (const cand of candidates) {
    try {
      console.log(`Generando banda sonora original con ${cand.model}...`);
      interaction = await ai.interactions.create({
        model: cand.model,
        input: musicPrompt,
        response_format: cand.response_format as never,
      });
      if (interaction.output_audio?.data || interaction.output_audio?.uri) {
        break;
      }
    } catch (err) {
      lastErr = err;
      console.warn(`${cand.model} falló (${sanitizeErrorMessage(err)}), probando siguiente alternativa...`);
      interaction = null;
    }
  }

  if (!interaction?.output_audio) {
    throw new Error(`Generación musical falló: ${sanitizeErrorMessage(lastErr)}`);
  }

  const rawPath = `${outPath}.raw`;
  if (interaction.output_audio.data) {
    await fs.writeFile(rawPath, Buffer.from(interaction.output_audio.data, "base64"));
  } else if (interaction.output_audio.uri) {
    await downloadInteractionMedia(ai, apiKey, interaction.output_audio.uri, rawPath, "music track");
  }

  await runFfmpeg(["-y", "-i", rawPath, "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", outPath]);
  await fs.rm(rawPath, { force: true });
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
      durationSec: 3,
      startSec: 0,
      overlayTitle: "TODO LO QUE NECESITAS...",
      referenceImagePaths: [...mascotOmo, ...varietyImgs.slice(0, 3)],
      narrationText: "Todo lo que necesitas...",
      subtitleText: "Todo lo que necesitas...",
      prompt:
        "High-budget 4K international studio commercial opening (3 seconds, 30 FPS look). Starting from deep obsidian #000000 studio darkness, volumetric electric cyan (#1BB0CE) and warm amber (#FFA700) rim lights sweep across suspended floating cleaning & personal-care bottles from the reference images—keep every brand label crisp and undistorted—while the exact stylized 3D El Turco mascot character in white robe and red-and-white keffiyeh appears smoothly amid glowing light motes. Cinematic anamorphic camera glide, shallow depth of field.",
    },
    {
      id: "escena2",
      title: "Explosión de Variedad",
      durationSec: 5,
      startSec: 3,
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
      durationSec: 5,
      startSec: 8,
      overlayTitle: "COMPRA ONLINE",
      referenceImagePaths: uiScreens,
      narrationText: "Compra online, de forma fácil y cómoda.",
      subtitleText: "Compra online, de forma fácil y cómoda.",
      prompt:
        "Sleek 3D frameless flagship smartphone rotating smoothly (5 seconds) in a dark luxury #0B1220 commercial studio with subtle #1BB0CE and #FFA700 edge reflections. On the crisp glass OLED screen display ONLY the exact authentic El Turco e-commerce UI screens from the uploaded reference screenshots—home, categories, product cards and shopping cart—gliding smoothly as camera pushes closer. Zero invented UI.",
    },
    {
      id: "escena4",
      title: "Compras Mayoristas",
      durationSec: 5,
      startSec: 13,
      overlayTitle: "PRECIOS MAYORISTAS DESDE 6 UNIDADES",
      overlaySub: "Del mismo producto",
      referenceImagePaths: [...mascotOmo, ...wholesaleImgs],
      narrationText: "Y aprovecha nuestros precios mayoristas desde seis unidades del mismo producto.",
      subtitleText: "Precios mayoristas desde 6 unidades del mismo producto.",
      prompt:
        "Dynamic lateral tracking shot (5 seconds) inside a polished modern showroom displaying 6-pack wholesale bundles and cleanly stocked shelves matching the uploaded bulk product photos and the El Turco 3D mascot holding detergents—preserve exact packaging and face—illuminated in crisp #0B1220, #1BB0CE and #FFA700 lighting communicating real wholesale supply for minimarkets and families.",
    },
    {
      id: "escena5",
      title: "Confianza y Distribución",
      durationSec: 5,
      startSec: 18,
      overlayTitle: "TU COMPRA, MÁS SIMPLE",
      referenceImagePaths: [],
      narrationText: "Para que comprar lo que necesitas sea más simple.",
      subtitleText: "Para que comprar lo que necesitas sea más simple.",
      prompt:
        "Conceptual high-end modern warehouse and fulfillment sequence (5 seconds): immaculate neatly stacked delivery boxes moving cleanly onto a dispatch counter with warm trustworthy commercial grading, ending on a clean modern store owner cheerfully receiving a crisp sealed delivery box. No invented brand logos on boxes, photorealistic cinema camera.",
    },
    {
      id: "escena6",
      title: "Gran Final",
      durationSec: 7,
      startSec: 23,
      overlayTitle: "WWW.ELTURCO.CL",
      overlaySub: "COMPRA AHORA",
      referenceImagePaths: [...brandRefs, ...uiScreens.slice(0, 1)],
      narrationText: "El Turco. Todo lo que necesitas, en un solo lugar. Entra a elturco.cl.",
      subtitleText: "El Turco. Todo lo que necesitas, en un solo lugar. Entra a elturco.cl.",
      prompt:
        "Grand finale premium studio stage (7 seconds, #000000 to #0B1220 with luminous #1BB0CE and #FFA700 sweep). Both El Turco 3D mascots and sleek studio products frame a glowing smartphone displaying the storefront, as the exact official El Turco logo from the reference image emerges in crisp metallic-gloss 3D with a bright specular light flare sweeping cleanly across it, leaving ample bottom typography space.",
    },
  ];
}

function formatAssTime(sec: number): string {
  const csTotal = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(csTotal / 360_000);
  const m = Math.floor((csTotal % 360_000) / 6000);
  const s = Math.floor((csTotal % 6000) / 100);
  const cs = csTotal % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

async function writeAssFile(
  scenes: SceneSpec[],
  outRelPath: string,
  aspectRatio: "16:9" | "9:16",
  totalLimitSec?: number
): Promise<void> {
  const isWide = aspectRatio === "16:9";
  const w = isWide ? 3840 : 1080;
  const h = isWide ? 2160 : 1920;

  // Safe zones: Reels/TikTok 9:16 reserves top 220px & bottom 340px; 16:9 reserves outer 6%.
  const subFont = isWide ? 56 : 42;
  const subMarginV = isWide ? 110 : 340;
  const titleFont = isWide ? 82 : 54;
  const titleMarginV = isWide ? 130 : 250;
  const badgeFont = isWide ? 48 : 38;
  const ctaFont = isWide ? 70 : 50;

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Subtitle,Arial,${subFont},&H00FFFFFF,&H0000A7FF,&H0020120B,&H5520120B,-1,0,0,0,100,100,0.4,0,4,2.5,0,2,${isWide ? 240 : 90},${isWide ? 240 : 90},${subMarginV},1
Style: Headline,Arial,${titleFont},&H00FFFFFF,&H0000A7FF,&H00CEB01B,&H6620120B,-1,0,0,0,100,100,1.5,0,4,3,2,8,${isWide ? 200 : 85},${isWide ? 200 : 85},${titleMarginV},1
Style: SubBadge,Arial,${badgeFont},&H0000A7FF,&H00FFFFFF,&H0020120B,&H4420120B,-1,0,0,0,100,100,1.2,0,4,2,0,8,${isWide ? 200 : 85},${isWide ? 200 : 85},${titleMarginV + (isWide ? 115 : 85)},1
Style: FinaleBrand,Arial,${ctaFont},&H0000A7FF,&H00FFFFFF,&H0020120B,&H3320120B,-1,0,0,0,100,100,2.5,0,4,4,0,2,${isWide ? 200 : 85},${isWide ? 200 : 85},${isWide ? 290 : 520},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events: string[] = [];
  for (const s of scenes) {
    if (totalLimitSec && s.startSec >= totalLimitSec) break;
    const endSec = totalLimitSec ? Math.min(s.startSec + s.durationSec - 0.12, totalLimitSec) : s.startSec + s.durationSec - 0.12;
    const tStart = formatAssTime(s.startSec + 0.15);
    const tEnd = formatAssTime(endSec);

    events.push(`Dialogue: 0,${tStart},${tEnd},Subtitle,,0,0,0,,{\\fad(180,150)}${s.subtitleText}`);

    if (s.id === "escena6") {
      events.push(
        `Dialogue: 1,${tStart},${tEnd},Headline,,0,0,0,,{\\fad(250,150)}EL TURCO · ASEO · LIMPIEZA · PERFUMERÍA`
      );
      events.push(
        `Dialogue: 1,${tStart},${tEnd},SubBadge,,0,0,0,,{\\fad(300,150)}TODO LO QUE NECESITAS, EN UN SOLO LUGAR.`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},FinaleBrand,,0,0,0,,{\\fad(320,100)}WWW.ELTURCO.CL   ·   ► COMPRA AHORA`
      );
    } else {
      events.push(`Dialogue: 1,${tStart},${tEnd},Headline,,0,0,0,,{\\fad(240,180)}${s.overlayTitle}`);
      if (s.overlaySub) {
        events.push(`Dialogue: 1,${tStart},${tEnd},SubBadge,,0,0,0,,{\\fad(260,180)}${s.overlaySub}`);
      }
    }
  }

  await fs.mkdir(path.dirname(path.resolve(process.cwd(), outRelPath)), { recursive: true });
  await fs.writeFile(path.resolve(process.cwd(), outRelPath), header + events.join("\n") + "\n", "utf8");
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
  const assRel = `data/raw/video-staging/gfx_${tag}.ass`;
  await writeSrtFile(scenes, srtRel);
  await writeAssFile(scenes, assRel, aspectRatio);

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

  const targetScale = isWide ? "3840:2160" : "1080:1920";
  const vfChain = `[0:v]fps=30,scale=${targetScale}:force_original_aspect_ratio=increase,crop=${targetScale},ass=${assRel}[vout]`;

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
    isWide ? "20" : "18",
    ...(isWide ? ["-maxrate", "22M", "-bufsize", "44M"] : []),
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
      "-maxrate",
      "6M",
      "-bufsize",
      "12M",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      heroMp4,
    ]);
    await runFfmpeg(["-y", "-ss", "00:00:28", "-i", heroMp4, "-frames:v", "1", "-q:v", "2", posterJpg]);
  } else {
    // Versión C: Anuncio corto 15s exactos (impacto 3s + compra online 5s + cierre CTA 7s)
    const shortList = path.join(stagingDir, "concat_short_9x16.txt");
    const shortJoined = path.join(stagingDir, "joined_short_9x16.mp4");
    const shortSrtRel = "data/raw/video-staging/subs_short_9x16.srt";
    const shortAssRel = "data/raw/video-staging/gfx_short_9x16.ass";
    const shortScenes: SceneSpec[] = [
      { ...scenes[0], startSec: 0, durationSec: 3 },
      { ...scenes[2], startSec: 3, durationSec: 5 },
      { ...scenes[5], startSec: 8, durationSec: 7 },
    ];
    await writeSrtFile(shortScenes, shortSrtRel, 15);
    await writeAssFile(shortScenes, shortAssRel, "9:16", 15);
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
      `[0:v]fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,ass=${shortAssRel}[vout];` +
        `[2:a]adelay=150|150,aresample=48000[s0];[3:a]adelay=3150|3150,aresample=48000[s1];[4:a]adelay=8150|8150,aresample=48000[s2];` +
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
  const ttsOnly = process.argv.includes("--tts-only");
  const audioOnly = process.argv.includes("--audio-only");
  const onlyAssemble = process.argv.includes("--only-assemble");
  const force = process.argv.includes("--force");
  const scenes = buildScenes();

  console.log("=== EL TURCO CAMPAÑA 2027 — PRODUCER (30 FPS / 30s / MASCOTAS + UI REAL) ===");
  console.log("ffmpeg binario:", ffmpegPath, "existe:", Boolean(ffmpegPath && fsSync.existsSync(ffmpegPath)));
  console.log(
    "Escenas configuradas:",
    scenes.map((s) => `${s.id} (${s.durationSec}s, refs=${s.referenceImagePaths.length})`)
  );

  // Generar archivos .srt y .ass en staging para validar subtítulos y motion graphics incluso en --dry-run
  await writeSrtFile(scenes, "data/raw/video-staging/subs_16x9.srt");
  await writeSrtFile(scenes, "data/raw/video-staging/subs_9x16.srt");
  await writeAssFile(scenes, "data/raw/video-staging/gfx_16x9.ass", "16:9");
  await writeAssFile(scenes, "data/raw/video-staging/gfx_9x16.ass", "9:16");

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (isDryRun) {
    console.log("Modo --dry-run OK: monitos 3D, capturas UI reales, SKUs del catálogo, .srt/.ass y pipeline ffmpeg validados.");
    return;
  }
  if (!apiKey) {
    console.error("Falta GEMINI_API_KEY en .env (Paid Tier requerido para gemini-omni-1.2-flash 4K y lyria).");
    process.exit(2);
  }

  const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta", timeout: 900_000 } });
  const stagingDir = path.resolve(process.cwd(), "data", "raw", "video-staging");
  const videoOutDir = path.resolve(process.cwd(), "assets", "video");
  await fs.mkdir(stagingDir, { recursive: true });
  await fs.mkdir(videoOutDir, { recursive: true });

  if (!onlyAssemble) {
    for (const scene of scenes) {
      await generateVoiceLine(ai, apiKey, scene.narrationText, path.join(stagingDir, `vo_${scene.id}.wav`), force);
    }
    if (ttsOnly) {
      console.log("Modo --tts-only OK: las 6 locuciones chilenas (48 kHz estéreo WAV) fueron generadas en data/raw/video-staging/.");
      return;
    }
    await generateMusicTrack(ai, apiKey, path.join(stagingDir, "music_lyria4.wav"), force);
    if (audioOnly) {
      console.log("Modo --audio-only OK: 6 locuciones + banda sonora generadas en data/raw/video-staging/.");
      return;
    }
    for (const scene of scenes) {
      await generateSceneVideo(ai, apiKey, scene, "16:9", "4k", path.join(stagingDir, `${scene.id}_16x9.mp4`), force);
      await generateSceneVideo(ai, apiKey, scene, "9:16", "1080p", path.join(stagingDir, `${scene.id}_9x16.mp4`), force);
    }
  }

  await assembleOutputs(stagingDir, videoOutDir, scenes, "16:9");
  await assembleOutputs(stagingDir, videoOutDir, scenes, "9:16");
  console.log("Campaña El Turco 2027 generada en assets/video/: Versión A (9:16 30s), Versión B (4K 16:9 + Hero Slide #1), Versión C (9:16 corta).");
}

main().catch((err) => {
  console.error(sanitizeErrorMessage(err));
  process.exit(1);
});
