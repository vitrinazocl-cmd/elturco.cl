import fsSync from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { prisma, ensureSqliteWal } from "./prisma";
import {
  decodeHtmlEntities,
  detectBrandFromTitle,
  extractPresentation,
  sanitizeWooDescription,
  slugify,
} from "./format";

export interface WooSnapshotCategory {
  id: number;
  name: string;
  slug: string;
  description?: string;
  parent?: number;
  count?: number;
  image?: { src?: string } | null;
  permalink?: string;
}

export interface WooSnapshotProduct {
  id: number;
  name: string;
  slug: string;
  permalink?: string;
  sku: string;
  short_description?: string;
  description?: string;
  on_sale?: boolean;
  prices?: {
    price?: string;
    regular_price?: string;
    sale_price?: string;
  };
  images?: Array<{ src?: string; thumbnail?: string }>;
  categories?: Array<{ id: number; name: string; slug: string }>;
  brands?: Array<{ id?: number; name?: string; slug?: string }>;
  is_in_stock?: boolean;
  is_purchasable?: boolean;
  low_stock_remaining?: number | null;
  weight?: string;
}

export interface WooWpProductMeta {
  id: number;
  slug: string;
  product_cat?: number[];
  product_brand?: number[];
}

export interface WooSnapshotPayload {
  meta?: Record<string, unknown>;
  storeCategories: WooSnapshotCategory[];
  storeProducts: WooSnapshotProduct[];
  wpProducts?: WooWpProductMeta[];
}

export interface MigrationReport {
  timestamp: string;
  sourceType: "WOOCOMMERCE_API" | "CSV" | "XLSX";
  totalSourceProducts: number;
  importedTotalProducts: number;
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  activeCount: number;
  quarantinedReviewCount: number;
  inStockCount: number;
  outOfStockCount: number;
  flaggedNeedsReviewCount: number;
  uncategorizedCount: number;
  missingImageCount: number;
  sanitizedDescriptionCount: number;
  encodingGlitchCount: number;
  anomalousPriceCount: number;
  testProductCount: number;
  brandsConfirmedCount: number;
  brandsTitleMatchCount: number;
  brandsPendingCount: number;
  missingSkus: string[];
  duplicateSkus: string[];
  categoryComparison: Array<{
    slug: string;
    name: string;
    sourceCount: number;
    importedCount: number;
  }>;
  anomaliesSample: Array<{
    sku: string;
    name: string;
    reasons: string[];
  }>;
  errors: Array<{ row: number; sku: string; message: string }>;
}

const CATEGORY_ICON_MAP: Record<string, { icon: string; sort: number; visible: boolean; displayName?: string }> = {
  limpieza: { icon: "Sparkles", sort: 1, visible: true, displayName: "Limpieza" },
  detergente: { icon: "Droplets", sort: 2, visible: true, displayName: "Detergentes" },
  papeleria: { icon: "ScrollText", sort: 3, visible: true, displayName: "Papelería" },
  perfumeria: { icon: "SprayCan", sort: 4, visible: true, displayName: "Perfumería" },
  "toallas-higienicas": { icon: "ShieldCheck", sort: 5, visible: true, displayName: "Higiene Femenina" },
  bebe: { icon: "Baby", sort: 6, visible: true, displayName: "Bebé" },
  dientes: { icon: "Smile", sort: 7, visible: true, displayName: "Cuidado Dental" },
  bolsas: { icon: "ShoppingBag", sort: 8, visible: true, displayName: "Bolsas" },
  prestobarba: { icon: "Scissors", sort: 9, visible: true, displayName: "Afeitado" },
  pilas: { icon: "BatteryCharging", sort: 10, visible: true, displayName: "Pilas y Energía" },
  otros: { icon: "Package", sort: 11, visible: true, displayName: "Otros" },
  confort: { icon: "ScrollText", sort: 12, visible: true, displayName: "Confort" },
  uncategorized: { icon: "FolderOpen", sort: 13, visible: true, displayName: "Sin Categorizar (Origen)" },
};

const KNOWN_WP_BRAND_IDS: Record<number, { name: string; slug: string }> = {
  47: { name: "Glade", slug: "glade" },
  48: { name: "Ballerina", slug: "ballerina" },
  49: { name: "Confort", slug: "confort" },
  51: { name: "Omo", slug: "omo" },
};

export async function importWooSnapshot(
  snapshot: WooSnapshotPayload,
  options: { actorEmail?: string; markupPct?: number; defaultMinQty?: number } = {}
): Promise<MigrationReport> {
  await ensureSqliteWal();
  const markupPct = options.markupPct ?? 13;
  const defaultMinQty = options.defaultMinQty ?? 6;
  const actorEmail = options.actorEmail ?? "system";

  let mediaUrlMap: Record<string, string> = {};
  let failedMediaUrls = new Set<string>();
  try {
    const mapPath = path.resolve(process.cwd(), "data", "raw", "media-map.json");
    if (fsSync.existsSync(mapPath)) {
      const parsedMap = JSON.parse(fsSync.readFileSync(mapPath, "utf8")) as {
        urlMap?: Record<string, string>;
        failed?: Array<{ url: string }>;
      };
      mediaUrlMap = parsedMap.urlMap || {};
      failedMediaUrls = new Set((parsedMap.failed || []).map((f) => f.url));
    }
  } catch {
    mediaUrlMap = {};
  }

  const categoryByWooId = new Map<number, string>();
  const sortedCats = [...snapshot.storeCategories].sort((a, b) => (a.parent || 0) - (b.parent || 0));

  for (const cat of sortedCats) {
    const meta = CATEGORY_ICON_MAP[cat.slug] ?? { icon: "Package", sort: 50, visible: true };
    const cleanName = meta.displayName ?? decodeHtmlEntities(cat.name);
    const parentDbId = cat.parent && cat.parent > 0 ? categoryByWooId.get(cat.parent) ?? null : null;

    const existing = await prisma.category.findFirst({
      where: { OR: [{ wooId: cat.id }, { slug: cat.slug }] },
    });

    const record = existing
      ? await prisma.category.update({
          where: { id: existing.id },
          data: {
            wooId: cat.id,
            name: cleanName,
            slug: cat.slug,
            parentId: parentDbId,
            description: decodeHtmlEntities(cat.description || ""),
            imageUrl: cat.image?.src || existing.imageUrl || "",
            iconName: meta.icon,
            sortOrder: meta.sort,
            isVisibleInNav: meta.visible,
          },
        })
      : await prisma.category.create({
          data: {
            wooId: cat.id,
            name: cleanName,
            slug: cat.slug,
            parentId: parentDbId,
            description: decodeHtmlEntities(cat.description || ""),
            imageUrl: cat.image?.src || "",
            iconName: meta.icon,
            sortOrder: meta.sort,
            isVisibleInNav: meta.visible,
          },
        });

    categoryByWooId.set(cat.id, record.id);
  }

  const wpById = new Map<number, WooWpProductMeta>();
  for (const wp of snapshot.wpProducts ?? []) {
    wpById.set(wp.id, wp);
  }

  const brandCache = new Map<string, string>();
  async function ensureBrand(name: string, slug: string, wooId?: number): Promise<string> {
    if (brandCache.has(slug)) return brandCache.get(slug)!;
    const existing = await prisma.brand.findFirst({
      where: { OR: [{ slug }, ...(wooId ? [{ wooId }] : [])] },
    });
    const record = existing
      ? await prisma.brand.update({
          where: { id: existing.id },
          data: { name, ...(wooId ? { wooId } : {}) },
        })
      : await prisma.brand.create({
          data: {
            name,
            slug,
            wooId: wooId ?? null,
            isFeatured: ["omo", "ariel", "confort", "babysec", "poett", "swan", "quix", "colgate", "dove", "lysoform"].includes(slug),
          },
        });
    brandCache.set(slug, record.id);
    return record.id;
  }

  let createdCount = 0;
  let updatedCount = 0;
  let uncategorizedCount = 0;
  let missingImageCount = 0;
  let sanitizedDescriptionCount = 0;
  let encodingGlitchCount = 0;
  let anomalousPriceCount = 0;
  let testProductCount = 0;
  let brandsConfirmedCount = 0;
  let brandsTitleMatchCount = 0;
  let brandsPendingCount = 0;
  let quarantinedReviewCount = 0;
  const anomaliesSample: MigrationReport["anomaliesSample"] = [];
  const errors: MigrationReport["errors"] = [];
  const seenSkus = new Set<string>();
  const duplicateSkus: string[] = [];

  for (let idx = 0; idx < snapshot.storeProducts.length; idx++) {
    const src = snapshot.storeProducts[idx];
    const cleanSku = (src.sku || `WOO-${src.id}`).trim();
    if (seenSkus.has(cleanSku)) duplicateSkus.push(cleanSku);
    seenSkus.add(cleanSku);

    const decodedName = decodeHtmlEntities(src.name);
    const wholesalePrice = Math.max(0, Math.round(Number(src.prices?.price || 0)));
    const retailPrice = Math.max(wholesalePrice, Math.round(wholesalePrice * (1 + markupPct / 100)));

    const rawLong = src.description || "";
    const rawShort = src.short_description || "";
    const rawDesc =
      rawLong && rawShort && !rawLong.includes(rawShort)
        ? `${rawShort}\n${rawLong}`
        : rawLong || rawShort || "";
    const sanitized = sanitizeWooDescription(rawDesc);
    const pres = extractPresentation(decodedName);

    const gallery = Array.from(
      new Set(
        (src.images || [])
          .map((img) => img.src)
          .filter((u): u is string => Boolean(u))
          .map((remoteUrl) => {
            if (mediaUrlMap[remoteUrl]) return mediaUrlMap[remoteUrl];
            if (failedMediaUrls.has(remoteUrl)) return "";
            return remoteUrl;
          })
          .filter((u) => Boolean(u))
      )
    );
    const primaryImageUrl = gallery[0] || "";

    const wpMeta = wpById.get(src.id);
    let brandId: string | null = null;
    let brandConfidence: "CONFIRMED" | "TITLE_MATCH" | "PENDING_REVIEW" = "PENDING_REVIEW";

    if (src.brands && src.brands.length > 0 && src.brands[0].name) {
      const bName = decodeHtmlEntities(src.brands[0].name);
      const bSlug = src.brands[0].slug || slugify(bName);
      brandId = await ensureBrand(bName, bSlug, src.brands[0].id);
      brandConfidence = "CONFIRMED";
      brandsConfirmedCount++;
    } else if (wpMeta?.product_brand && wpMeta.product_brand.length > 0) {
      const bInfo = KNOWN_WP_BRAND_IDS[wpMeta.product_brand[0]];
      if (bInfo) {
        brandId = await ensureBrand(bInfo.name, bInfo.slug, wpMeta.product_brand[0]);
        brandConfidence = "CONFIRMED";
        brandsConfirmedCount++;
      }
    }

    if (!brandId) {
      const titleBrand = detectBrandFromTitle(decodedName);
      if (titleBrand.brandName && titleBrand.slug) {
        brandId = await ensureBrand(titleBrand.brandName, titleBrand.slug);
        brandConfidence = "TITLE_MATCH";
        brandsTitleMatchCount++;
      } else {
        brandsPendingCount++;
      }
    }

    const categoryIds: string[] = [];
    for (const c of src.categories || []) {
      const dbCatId = categoryByWooId.get(c.id);
      if (dbCatId && !categoryIds.includes(dbCatId)) categoryIds.push(dbCatId);
    }
    for (const wpCatId of wpMeta?.product_cat || []) {
      const dbCatId = categoryByWooId.get(wpCatId);
      if (dbCatId && !categoryIds.includes(dbCatId)) categoryIds.push(dbCatId);
    }

    const uncatDbId = categoryByWooId.get(17);
    const hasRealCategory = categoryIds.some((id) => id !== uncatDbId);
    if (!hasRealCategory) {
      uncategorizedCount++;
      if (uncatDbId && !categoryIds.includes(uncatDbId)) categoryIds.push(uncatDbId);
    }

    const reviewReasons: string[] = [];
    const isTestProduct = cleanSku.toLowerCase() === "ej1" || /articulo\s+ejemplo/i.test(decodedName);
    const isAnomalousPrice = wholesalePrice <= 10;
    const hasEncodingGlitch = /\?/.test(decodedName);

    if (isTestProduct) {
      testProductCount++;
      reviewReasons.push("Producto de prueba detectado en origen");
    }
    if (isAnomalousPrice) {
      anomalousPriceCount++;
      reviewReasons.push(`Precio anómalo ($${wholesalePrice} CLP) pendiente de validación`);
    }
    if (hasEncodingGlitch) {
      encodingGlitchCount++;
      reviewReasons.push("Posible caracter corrupto (?) en título original");
    }
    if (!primaryImageUrl) {
      missingImageCount++;
      reviewReasons.push("Sin fotografía en origen");
    }
    if (sanitized.hadAiPromptArtifacts) {
      sanitizedDescriptionCount++;
      reviewReasons.push("Descripción HTML con artefactos de origen sanitizada");
    } else if (!sanitized.html) {
      reviewReasons.push("Sin descripción en origen");
    }
    if (!hasRealCategory) reviewReasons.push("Sin categoría comercial asignada (Uncategorized en origen)");
    if (brandConfidence === "PENDING_REVIEW") reviewReasons.push("Marca pendiente de confirmación");

    const quarantine = isTestProduct || isAnomalousPrice;
    if (quarantine) quarantinedReviewCount++;
    const status = quarantine ? "NEEDS_REVIEW" : "ACTIVE";
    const isInStock = Boolean(src.is_in_stock);
    const isPurchasable = !quarantine && Boolean(src.is_purchasable ?? true);
    const stockQty = isInStock
      ? typeof src.low_stock_remaining === "number" && src.low_stock_remaining > 0
        ? src.low_stock_remaining
        : 60
      : 0;

    if (reviewReasons.length > 0 && anomaliesSample.length < 30) {
      anomaliesSample.push({ sku: cleanSku, name: decodedName, reasons: reviewReasons });
    }

    const weightKg = Number(src.weight) > 0 ? Number(src.weight) : pres.unitMeasure === "KG" && pres.unitAmount ? pres.unitAmount : pres.unitMeasure === "L" && pres.unitAmount ? pres.unitAmount : 0.8;
    const volumeLiters = pres.unitMeasure === "L" && pres.unitAmount ? pres.unitAmount : pres.unitMeasure === "ML" && pres.unitAmount ? Math.max(0.2, pres.unitAmount / 1000) : 1.0;

    try {
      const existing = await prisma.product.findFirst({
        where: { OR: [{ wooId: src.id }, { sku: cleanSku }, { slug: src.slug }] },
      });

      const productData = {
        wooId: src.id,
        sku: cleanSku,
        slug: src.slug,
        name: decodedName,
        sourceName: src.name,
        brandId,
        brandConfidence,
        presentation: pres.presentation,
        unitMeasure: pres.unitMeasure,
        unitAmount: pres.unitAmount,
        shortDescription: sanitized.shortText,
        descriptionHtml: sanitized.html,
        retailPrice,
        wholesalePrice,
        wholesaleMinQty: defaultMinQty,
        stockQty,
        isInStock,
        isPurchasable,
        isFeatured: !quarantine && isInStock && idx < 24,
        isNewArrival: !quarantine && idx < 18,
        isBestSeller: !quarantine && isInStock && ["T010026", "T020006", "252715", "252616", "252699", "252635", "252601", "T060111", "T040158", "T070095"].includes(cleanSku),
        weightKg,
        volumeLiters,
        status,
        needsReview: reviewReasons.length > 0,
        reviewNotes: reviewReasons.join(" | "),
        primaryImageUrl,
        galleryJson: JSON.stringify(gallery),
        metaTitle: `${decodedName} | Mayorista y Detalle | Distribuidora El Turco`,
        metaDescription:
          sanitized.extractedMetaDescription ||
          `${decodedName}. Compra al detalle ($${retailPrice.toLocaleString("es-CL")}) o precio mayorista desde ${defaultMinQty} unidades ($${wholesalePrice.toLocaleString("es-CL")}) en Distribuidora El Turco, Conchalí, Chile.`,
        legacyUrl: src.permalink || `https://elturco.cl/product/${src.slug}/`,
      };

      let productId: string;
      if (existing) {
        const updated = await prisma.product.update({ where: { id: existing.id }, data: productData });
        productId = updated.id;
        updatedCount++;
      } else {
        const created = await prisma.product.create({ data: productData });
        productId = created.id;
        createdCount++;
      }

      await prisma.productCategory.deleteMany({ where: { productId } });
      if (categoryIds.length > 0) {
        await prisma.productCategory.createMany({
          data: categoryIds.map((categoryId, cIdx) => ({
            productId,
            categoryId,
            isPrimary: cIdx === 0,
          })),
        });
      }
    } catch (err) {
      errors.push({
        row: idx + 1,
        sku: cleanSku,
        message: err instanceof Error ? err.message : "Error desconocido",
      });
    }
  }

  const [importedTotalProducts, activeCount, inStockCount, flaggedNeedsReviewCount, dbCategories] = await Promise.all([
    prisma.product.count(),
    prisma.product.count({ where: { status: "ACTIVE" } }),
    prisma.product.count({ where: { isInStock: true } }),
    prisma.product.count({ where: { needsReview: true } }),
    prisma.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  const sourceSkuSet = new Set(snapshot.storeProducts.map((p) => (p.sku || `WOO-${p.id}`).trim()));
  const dbProducts = await prisma.product.findMany({ select: { sku: true } });
  const dbSkuSet = new Set(dbProducts.map((p) => p.sku));
  const missingSkus = [...sourceSkuSet].filter((s) => !dbSkuSet.has(s));

  const sourceCatCountBySlug = new Map(snapshot.storeCategories.map((c) => [c.slug, c.count ?? 0]));
  const categoryComparison = dbCategories.map((c) => ({
    slug: c.slug,
    name: c.name,
    sourceCount: sourceCatCountBySlug.get(c.slug) ?? 0,
    importedCount: c._count.products,
  }));

  const report: MigrationReport = {
    timestamp: new Date().toISOString(),
    sourceType: "WOOCOMMERCE_API",
    totalSourceProducts: snapshot.storeProducts.length,
    importedTotalProducts,
    createdCount,
    updatedCount,
    unchangedCount: 0,
    activeCount,
    quarantinedReviewCount,
    inStockCount,
    outOfStockCount: importedTotalProducts - inStockCount,
    flaggedNeedsReviewCount,
    uncategorizedCount,
    missingImageCount,
    sanitizedDescriptionCount,
    encodingGlitchCount,
    anomalousPriceCount,
    testProductCount,
    brandsConfirmedCount,
    brandsTitleMatchCount,
    brandsPendingCount,
    missingSkus,
    duplicateSkus,
    categoryComparison,
    anomaliesSample,
    errors,
  };

  await prisma.importJob.create({
    data: {
      sourceType: "WOOCOMMERCE_API",
      fileName: "elturco-snapshot.json",
      actorEmail,
      totalSourceRows: snapshot.storeProducts.length,
      createdCount,
      updatedCount,
      unchangedCount: 0,
      reviewFlaggedCount: flaggedNeedsReviewCount,
      errorCount: errors.length,
      reportJson: JSON.stringify(report),
    },
  });

  return report;
}

export interface TabularProductRow {
  sku: string;
  name: string;
  wholesalePrice: number;
  retailPrice?: number;
  stockQty?: number;
  isInStock?: boolean;
  categorySlug?: string;
  brandName?: string;
  presentation?: string;
  description?: string;
  imageUrl?: string;
}

export function parseCsvText(csvText: string): Array<Record<string, string>> {
  const lines: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === "," || ch === ";") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
      if (ch === "\r") i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) lines.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== "")) lines.push(row);
  }

  if (lines.length < 2) return [];
  const headers = lines[0].map((h) => h.replace(/^\uFEFF/, "").toLowerCase().trim());
  return lines.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? "";
    });
    return obj;
  });
}

function mapRawRowToProduct(raw: Record<string, string>): TabularProductRow | null {
  const get = (...keys: string[]) => {
    for (const k of keys) {
      if (raw[k] !== undefined && String(raw[k]).trim() !== "") return String(raw[k]).trim();
    }
    return "";
  };
  const sku = get("sku", "codigo", "código", "id");
  const name = get("name", "nombre", "producto", "titulo", "título");
  const wholesaleRaw = get("wholesaleprice", "precio_mayorista", "precio mayorista", "regular price", "price", "precio");
  const retailRaw = get("retailprice", "precio_detalle", "precio detalle");
  const stockRaw = get("stockqty", "stock", "inventario", "cantidad");
  const categorySlug = get("categoryslug", "categoria", "categoría", "categories");
  const brandName = get("brand", "marca");
  const presentation = get("presentation", "presentacion", "formato");
  const description = get("description", "descripcion", "descripción");
  const imageUrl = get("imageurl", "imagen", "images", "image");

  if (!sku || !name) return null;
  const wholesalePrice = Math.max(0, Math.round(Number(wholesaleRaw.replace(/[^0-9.-]/g, "")) || 0));
  const retailPrice = retailRaw
    ? Math.max(wholesalePrice, Math.round(Number(retailRaw.replace(/[^0-9.-]/g, "")) || 0))
    : undefined;
  const stockQty = stockRaw !== "" ? Math.max(0, Math.round(Number(stockRaw.replace(/[^0-9.-]/g, "")) || 0)) : undefined;

  return {
    sku,
    name,
    wholesalePrice,
    retailPrice,
    stockQty,
    isInStock: stockQty !== undefined ? stockQty > 0 : true,
    categorySlug: categorySlug ? slugify(categorySlug.split(",")[0]) : undefined,
    brandName: brandName || undefined,
    presentation: presentation || undefined,
    description: description || undefined,
    imageUrl: imageUrl ? imageUrl.split(",")[0].trim() : undefined,
  };
}

export async function parseSpreadsheetBuffer(buffer: Buffer, fileName: string): Promise<TabularProductRow[]> {
  const lower = fileName.toLowerCase();
  let rawRows: Array<Record<string, string>> = [];

  if (lower.endsWith(".xlsx")) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];
    const headers: string[] = [];
    sheet.eachRow((row, rowNumber) => {
      const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
      if (rowNumber === 1) {
        vals.forEach((v) => headers.push(String(v ?? "").toLowerCase().trim()));
      } else {
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = vals[i] != null ? String(vals[i]).trim() : "";
        });
        if (Object.values(obj).some((v) => v !== "")) rawRows.push(obj);
      }
    });
  } else {
    rawRows = parseCsvText(buffer.toString("utf8"));
  }

  return rawRows.map(mapRawRowToProduct).filter((r): r is TabularProductRow => r !== null);
}

export async function importTabularProducts(
  rows: TabularProductRow[],
  options: { sourceType: "CSV" | "XLSX"; fileName: string; actorEmail: string; markupPct?: number }
) {
  await ensureSqliteWal();
  const markupPct = options.markupPct ?? 13;
  let createdCount = 0;
  let updatedCount = 0;
  let reviewFlaggedCount = 0;
  const errors: Array<{ row: number; sku: string; message: string }> = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      const retailPrice = row.retailPrice ?? Math.round(row.wholesalePrice * (1 + markupPct / 100));
      const pres = extractPresentation(row.name);
      const brandDetected = row.brandName
        ? { brandName: row.brandName, slug: slugify(row.brandName) }
        : detectBrandFromTitle(row.name);

      let brandId: string | null = null;
      if (brandDetected.brandName && brandDetected.slug) {
        const b = await prisma.brand.upsert({
          where: { slug: brandDetected.slug },
          update: { name: brandDetected.brandName },
          create: { name: brandDetected.brandName, slug: brandDetected.slug },
        });
        brandId = b.id;
      }

      const needsReview = row.wholesalePrice <= 10 || !row.imageUrl;
      if (needsReview) reviewFlaggedCount++;

      const existing = await prisma.product.findUnique({ where: { sku: row.sku } });
      const slugBase = slugify(row.name) || slugify(row.sku);

      let productId: string;
      if (existing) {
        const updated = await prisma.product.update({
          where: { id: existing.id },
          data: {
            name: row.name,
            wholesalePrice: row.wholesalePrice,
            retailPrice,
            stockQty: row.stockQty ?? existing.stockQty,
            isInStock: row.isInStock ?? existing.isInStock,
            presentation: row.presentation || pres.presentation || existing.presentation,
            brandId: brandId ?? existing.brandId,
            shortDescription: row.description ?? existing.shortDescription,
            descriptionHtml: row.description ?? existing.descriptionHtml,
            primaryImageUrl: row.imageUrl ?? existing.primaryImageUrl,
            needsReview,
            status: row.wholesalePrice <= 10 ? "NEEDS_REVIEW" : "ACTIVE",
            isPurchasable: row.wholesalePrice > 10,
          },
        });
        productId = updated.id;
        updatedCount++;
      } else {
        const slugExists = await prisma.product.findUnique({ where: { slug: slugBase } });
        const uniqueSlug = slugExists ? `${slugBase}-${slugify(row.sku)}` : slugBase;
        const created = await prisma.product.create({
          data: {
            sku: row.sku,
            slug: uniqueSlug,
            name: row.name,
            sourceName: row.name,
            wholesalePrice: row.wholesalePrice,
            retailPrice,
            stockQty: row.stockQty ?? 50,
            isInStock: row.isInStock ?? true,
            isPurchasable: row.wholesalePrice > 10,
            presentation: row.presentation || pres.presentation,
            unitMeasure: pres.unitMeasure,
            unitAmount: pres.unitAmount,
            brandId,
            brandConfidence: row.brandName ? "CONFIRMED" : brandId ? "TITLE_MATCH" : "PENDING_REVIEW",
            shortDescription: row.description || "",
            descriptionHtml: row.description || "",
            primaryImageUrl: row.imageUrl || "",
            galleryJson: JSON.stringify(row.imageUrl ? [row.imageUrl] : []),
            status: row.wholesalePrice <= 10 ? "NEEDS_REVIEW" : "ACTIVE",
            needsReview,
            reviewNotes: needsReview ? "Importado vía archivo con datos incompletos o precio anómalo" : "",
          },
        });
        productId = created.id;
        createdCount++;
      }

      if (row.categorySlug) {
        const cat = await prisma.category.upsert({
          where: { slug: row.categorySlug },
          update: {},
          create: { name: row.categorySlug.toUpperCase(), slug: row.categorySlug },
        });
        await prisma.productCategory.upsert({
          where: { productId_categoryId: { productId, categoryId: cat.id } },
          update: {},
          create: { productId, categoryId: cat.id, isPrimary: true },
        });
      }
    } catch (err) {
      errors.push({
        row: i + 2,
        sku: row.sku,
        message: err instanceof Error ? err.message : "Error importando fila",
      });
    }
  }

  const job = await prisma.importJob.create({
    data: {
      sourceType: options.sourceType,
      fileName: options.fileName,
      actorEmail: options.actorEmail,
      totalSourceRows: rows.length,
      createdCount,
      updatedCount,
      unchangedCount: 0,
      reviewFlaggedCount,
      errorCount: errors.length,
      reportJson: JSON.stringify({ errors }),
    },
  });

  return {
    jobId: job.id,
    totalSourceRows: rows.length,
    createdCount,
    updatedCount,
    reviewFlaggedCount,
    errors,
  };
}
