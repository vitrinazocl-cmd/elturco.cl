export function formatCLP(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return "$" + safe.toLocaleString("es-CL");
}

export function normalizeSearchText(input: string): string {
  return decodeHtmlEntities(input)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return "";
  return input
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripHtml(html: string): string {
  return decodeHtmlEntities(String(html || "").replace(/<[^>]+>/g, " "));
}

export function slugify(text: string): string {
  return normalizeSearchText(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface SanitizedDescriptionResult {
  html: string;
  shortText: string;
  extractedMetaDescription: string;
  hadAiPromptArtifacts: boolean;
}

export function sanitizeWooDescription(rawHtml: string): SanitizedDescriptionResult {
  if (!rawHtml || !rawHtml.trim()) {
    return {
      html: "",
      shortText: "",
      extractedMetaDescription: "",
      hadAiPromptArtifacts: false,
    };
  }

  const hadAiPromptArtifacts = /Meta Descripción|«`html|```html|«`/i.test(rawHtml);
  let cleaned = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/on\w+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/<p>\s*[«`]{1,3}\s*html\s*<\/p>/gi, "")
    .replace(/[«`]{1,3}\s*html/gi, "")
    .replace(/[«`]{1,3}/g, "");

  let extractedMetaDescription = "";
  const metaMatch = cleaned.match(/Meta Descripci[oó]n Sugerida:\s*([^<\n]+)/i);
  if (metaMatch) {
    extractedMetaDescription = decodeHtmlEntities(metaMatch[1]).trim();
    cleaned = cleaned.replace(/<p[^>]*>\s*<strong>?\s*Meta Descripci[oó]n Sugerida:[\s\S]*?<\/p>/gi, "");
    cleaned = cleaned.replace(/Meta Descripci[oó]n Sugerida:[\s\S]*/gi, "");
  }

  cleaned = cleaned.trim();
  const plain = stripHtml(cleaned);
  const shortText = plain.length > 180 ? plain.slice(0, 177).trimEnd() + "..." : plain;

  return {
    html: cleaned,
    shortText,
    extractedMetaDescription,
    hadAiPromptArtifacts,
  };
}

export interface ExtractedPresentation {
  presentation: string;
  unitMeasure: "L" | "ML" | "KG" | "G" | "UN" | "";
  unitAmount: number | null;
}

export function extractPresentation(name: string): ExtractedPresentation {
  const normalized = decodeHtmlEntities(name).toUpperCase();

  const volMatch = normalized.match(/\b(\d+(?:[.,]\d+)?)\s*(L(?:TS?|ITROS?)?|ML|CC)\b/);
  if (volMatch) {
    const num = Number(volMatch[1].replace(",", "."));
    const unitRaw = volMatch[2];
    const isLiter = unitRaw.startsWith("L");
    return {
      presentation: `${volMatch[1].replace(",", ".")} ${isLiter ? "L" : unitRaw}`,
      unitMeasure: isLiter ? "L" : "ML",
      unitAmount: Number.isFinite(num) ? num : null,
    };
  }

  const weightMatch = normalized.match(/\b(\d+(?:[.,]\d+)?)\s*(KGS?|KILOS?|GRS?|G)\b/);
  if (weightMatch) {
    const num = Number(weightMatch[1].replace(",", "."));
    const unitRaw = weightMatch[2];
    const isKg = unitRaw.startsWith("K");
    return {
      presentation: `${weightMatch[1].replace(",", ".")} ${isKg ? "kg" : "g"}`,
      unitMeasure: isKg ? "KG" : "G",
      unitAmount: Number.isFinite(num) ? num : null,
    };
  }

  const packMatch = normalized.match(
    /\b(?:PACK\s*)?(?:X\s*)?(\d+)\s*(UNID(?:ADES)?|U|ROLLOS?|MT|MTS|CAPSULAS?|PACS|HOJAS|SOBRES|BOLSAS)\b|\b(?:PACK\s*)?X\s*(\d+)\b/
  );
  if (packMatch) {
    const qty = Number(packMatch[1] || packMatch[3]);
    return {
      presentation: packMatch[0].trim(),
      unitMeasure: "UN",
      unitAmount: Number.isFinite(qty) && qty > 0 ? qty : null,
    };
  }

  return { presentation: "", unitMeasure: "", unitAmount: null };
}

export function formatUnitComparison(price: number, unitAmount: number | null, unitMeasure: string): string {
  if (!unitAmount || unitAmount <= 0 || !unitMeasure || price <= 0) return "";
  if (unitMeasure === "L") return `${formatCLP(price / unitAmount)} / L`;
  if (unitMeasure === "ML") return `${formatCLP((price / unitAmount) * 1000)} / L`;
  if (unitMeasure === "KG") return `${formatCLP(price / unitAmount)} / kg`;
  if (unitMeasure === "G") return `${formatCLP((price / unitAmount) * 1000)} / kg`;
  if (unitMeasure === "UN" && unitAmount > 1) return `${formatCLP(price / unitAmount)} c/u`;
  return "";
}

const KNOWN_BRANDS: Array<{ name: string; aliases: string[] }> = [
  { name: "Omo", aliases: ["OMO"] },
  { name: "Ariel", aliases: ["ARIEL"] },
  { name: "Ace", aliases: ["ACE"] },
  { name: "Drive", aliases: ["DRIVE"] },
  { name: "Quix", aliases: ["QUIX"] },
  { name: "Poett", aliases: ["POETT"] },
  { name: "Confort", aliases: ["CONFORT"] },
  { name: "Noble", aliases: ["NOBLE"] },
  { name: "Elite", aliases: ["ELITE"] },
  { name: "Nova", aliases: ["NOVA"] },
  { name: "Scott", aliases: ["SCOTT"] },
  { name: "Favorita", aliases: ["FAVORITA"] },
  { name: "Colgate", aliases: ["COLGATE"] },
  { name: "Pepsodent", aliases: ["PEPSODENT"] },
  { name: "Oral-B", aliases: ["ORAL-B", "ORAL B"] },
  { name: "Sensodyne", aliases: ["SENSODYNE"] },
  { name: "Aquafresh", aliases: ["AQUAFRESH"] },
  { name: "Gillette", aliases: ["GILLETTE"] },
  { name: "Schick", aliases: ["SCHICK"] },
  { name: "Prestobarba", aliases: ["PRESTOBARBA", "PRESTO"] },
  { name: "Dove", aliases: ["DOVE"] },
  { name: "Familand", aliases: ["FAMILAND"] },
  { name: "Ballerina", aliases: ["BALLERINA"] },
  { name: "Sedal", aliases: ["SEDAL"] },
  { name: "Pantene", aliases: ["PANTENE"] },
  { name: "Head & Shoulders", aliases: ["HEAD & SHOULDERS", "H&S"] },
  { name: "Nivea", aliases: ["NIVEA"] },
  { name: "Garnier", aliases: ["GARNIER"] },
  { name: "Rexona", aliases: ["REXONA"] },
  { name: "Axe", aliases: ["AXE"] },
  { name: "Secret", aliases: ["SECRET"] },
  { name: "Protex", aliases: ["PROTEX"] },
  { name: "Palmolive", aliases: ["PALMOLIVE"] },
  { name: "Lux", aliases: ["LUX"] },
  { name: "Babysec", aliases: ["BABYSEC"] },
  { name: "Huggies", aliases: ["HUGGIES"] },
  { name: "Pampers", aliases: ["PAMPERS"] },
  { name: "Emubaby", aliases: ["EMUBABY"] },
  { name: "Simonds", aliases: ["SIMONDS"] },
  { name: "Swan", aliases: ["SWAN"] },
  { name: "Tersus", aliases: ["TERSUS"] },
  { name: "Like", aliases: ["TOALLA LIKE", "CONFORT LIKE", "LIKE"] },
  { name: "Glade", aliases: ["GLADE"] },
  { name: "Lysoform", aliases: ["LYSOFORM"] },
  { name: "Blem", aliases: ["BLEM"] },
  { name: "Pato Purific", aliases: ["PATO PURIFIC", "PATO"] },
  { name: "Clorox", aliases: ["CLOROX"] },
  { name: "Cif", aliases: ["CIF"] },
  { name: "Virginia", aliases: ["VIRGINIA"] },
  { name: "Igenix", aliases: ["IGENIX"] },
  { name: "Briks", aliases: ["BRIKS"] },
  { name: "Verito", aliases: ["VERITO"] },
  { name: "Genesis", aliases: ["GENESIS"] },
  { name: "Ero", aliases: ["ERO"] },
  { name: "Brillasol", aliases: ["BRILLASOL"] },
  { name: "Millón", aliases: ["MILLON", "MILLÓN"] },
  { name: "Killer", aliases: ["KILLER"] },
  { name: "Raid", aliases: ["RAID"] },
  { name: "Sapolio", aliases: ["SAPOLIO"] },
  { name: "Soft", aliases: ["SOFT"] },
  { name: "Suavitel", aliases: ["SUAVITEL"] },
  { name: "Downy", aliases: ["DOWNY"] },
  { name: "Nosotras", aliases: ["NOSOTRAS"] },
  { name: "Kotex", aliases: ["KOTEX"] },
  { name: "Always", aliases: ["ALWAYS"] },
  { name: "Swiss Beauty", aliases: ["SWISS BEAUTY"] },
  { name: "Duracell", aliases: ["DURACELL"] },
  { name: "Energizer", aliases: ["ENERGIZER"] },
  { name: "Philips", aliases: ["PHILIPS"] },
];

export function detectBrandFromTitle(title: string): { brandName: string | null; slug: string | null } {
  const upper = decodeHtmlEntities(title).toUpperCase();
  for (const brand of KNOWN_BRANDS) {
    for (const alias of brand.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(^|[^A-Z0-9])${escaped}([^A-Z0-9]|$)`, "i");
      if (regex.test(upper)) {
        return { brandName: brand.name, slug: slugify(brand.name) };
      }
    }
  }
  return { brandName: null, slug: null };
}
