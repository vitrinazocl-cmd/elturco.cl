import fs from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import { z } from "zod";
import { prisma, ensureSqliteWal } from "./prisma";
import {
  createSessionRecord,
  destroySessionFromRequest,
  getUserFromRequest,
  hashPassword,
  isAdminRole,
  isRateLimited,
  logAudit,
  recordAuthAttempt,
  requireAdminFromRequest,
  verifyPassword,
} from "./auth";
import {
  getCatalogFacets,
  getCommercialVideoMeta,
  getHomeStorefrontData,
  getProductDetailBySlug,
  getStorefrontConfig,
  queryCatalogProducts,
  toProductCardSummary,
} from "./catalog-service";
import { getOrCreateActiveCart, loadHydratedCart } from "./cart-service";
import { calculateShippingCost } from "./shipping";
import { createPaymentIntent, getPaymentCapabilities } from "./payments";
import { CHILE_REGIONS, formatRut, validateRut } from "./chile";
import { extractPresentation, formatUnitComparison, normalizeSearchText, slugify } from "./format";
import {
  importTabularProducts,
  importWooSnapshot,
  parseSpreadsheetBuffer,
  type WooSnapshotPayload,
} from "./importer";

function jsonRes(data: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(extraHeaders || {}),
    },
  });
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto") || "";
  return proto === "https" || req.url.startsWith("https://");
}

function appendSetCookie(res: Response, cookieHeader?: string): Response {
  if (!cookieHeader) return res;
  const headers = new Headers(res.headers);
  headers.append("Set-Cookie", cookieHeader);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

interface StaticCatalogPayload {
  config?: Record<string, unknown>;
  banners?: unknown[];
  promotions?: unknown[];
  shippingZones?: Array<Record<string, unknown>>;
  categories?: Array<{ id: string; name: string; slug: string; iconName?: string; count: number; promoDiscountPct?: number }>;
  brands?: Array<{ id: string; name: string; slug: string; isFeatured?: boolean; count: number }>;
  products?: Array<{
    id: string;
    sku: string;
    slug: string;
    name: string;
    brand?: { name: string; slug: string } | null;
    categories?: Array<{ category: { name: string; slug: string; promoDiscountPct?: number } }>;
    presentation: string;
    unitMeasure?: string;
    unitAmount?: number | null;
    shortDescription?: string;
    descriptionHtml?: string;
    retailPrice: number;
    wholesalePrice: number;
    wholesaleMinQty: number;
    salePrice?: number | null;
    saleActive?: boolean;
    stockQty: number;
    isInStock: boolean;
    isFeatured?: boolean;
    isNewArrival?: boolean;
    isBestSeller?: boolean;
    primaryImageUrl?: string;
    galleryJson?: string;
    priceTiers?: Array<{ id: string; minQty: number; unitPrice: number }>;
  }>;
}

let cachedStaticFallback: StaticCatalogPayload | null = null;
async function loadStaticFallback(): Promise<StaticCatalogPayload | null> {
  if (cachedStaticFallback) return cachedStaticFallback;
  try {
    const raw = await fs.readFile(path.resolve(process.cwd(), "data", "catalogo.json"), "utf8");
    cachedStaticFallback = JSON.parse(raw) as StaticCatalogPayload;
    return cachedStaticFallback;
  } catch {
    return null;
  }
}

async function isDatabaseReady(): Promise<boolean> {
  const dbUrl = (process.env.DATABASE_URL || "").trim();
  if (!dbUrl) return false;
  if (dbUrl.startsWith("file:")) {
    if (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || dbUrl.includes("nonexistent")) {
      return false;
    }
  }
  try {
    await ensureSqliteWal();
    const count = await prisma.product.count();
    return count > 0;
  } catch {
    return false;
  }
}

export async function handleApiRequest(req: Request, pathOverride?: string): Promise<Response> {
  const url = new URL(req.url);
  const pathname = (pathOverride || url.pathname)
    .replace(/^\/\.netlify\/functions\/api/, "/api")
    .replace(/\/+$/, "") || "/";
  const method = req.method.toUpperCase();
  const isHttps = isHttpsRequest(req);

  if (pathname === "/api/payments/capabilities" && method === "GET") {
    return jsonRes(getPaymentCapabilities());
  }

  const dbReady = await isDatabaseReady();
  if (!dbReady) {
    if (pathname.startsWith("/api/admin/")) {
      return jsonRes({ error: "No autenticado" }, 403);
    }
    const snap = await loadStaticFallback();
    if (!snap) {
      return jsonRes({ error: "Base de datos y catálogo estático no disponibles." }, 503);
    }
    const prods = snap.products || [];
    const cats = snap.categories || [];
    const brands = snap.brands || [];

    if (pathname === "/api/health" && method === "GET") {
      return jsonRes({ ok: true, service: "elturco-api", mode: "static-catalog", productCount: prods.length });
    }
    if (pathname === "/api/storefront/home" && method === "GET") {
      return jsonRes({
        config: snap.config,
        banners: snap.banners || [],
        commercialVideo: getCommercialVideoMeta(),
        categories: cats,
        allCategories: cats,
        featuredBrands: brands.filter((b) => b.isFeatured).slice(0, 12),
        allBrands: brands,
        featured: prods.filter((p) => p.isFeatured && p.isInStock).slice(0, 8).map(toProductCardSummary),
        newArrivals: prods.filter((p) => p.isNewArrival).slice(0, 8).map(toProductCardSummary),
        bestSellers: prods.filter((p) => p.isBestSeller && p.isInStock).slice(0, 8).map(toProductCardSummary),
        wholesaleDeals: prods.filter((p) => p.isInStock).slice(0, 8).map(toProductCardSummary),
        promotions: snap.promotions || [],
        paymentCapabilities: getPaymentCapabilities(),
        regions: CHILE_REGIONS,
      });
    }
    if (pathname === "/api/products/suggest" && method === "GET") {
      const q = (url.searchParams.get("q") || "").trim();
      if (q.length < 2) return jsonRes({ products: [], categories: [], brands: [], totalMatches: 0, usedFuzzyFallback: false });
      const tokens = normalizeSearchText(q).split(/\s+/).filter((t) => t.length >= 2);
      const matched = prods.filter((p) => {
        const hay = normalizeSearchText(`${p.name} ${p.sku} ${p.presentation} ${p.brand?.name || ""} ${(p.categories || []).map((c) => c.category.name).join(" ")}`);
        return tokens.every((t) => hay.includes(t));
      });
      return jsonRes({
        products: matched.slice(0, 8).map((p) => ({
          id: p.id,
          sku: p.sku,
          slug: p.slug,
          name: p.name,
          presentation: p.presentation,
          retailPrice: p.retailPrice,
          wholesalePrice: p.wholesalePrice,
          wholesaleMinQty: p.wholesaleMinQty,
          isInStock: p.isInStock,
          primaryImageUrl: p.primaryImageUrl,
          brandName: p.brand?.name || "",
          categoryName: p.categories?.[0]?.category.name || "",
        })),
        totalMatches: matched.length,
        usedFuzzyFallback: false,
        categories: cats.filter((c) => normalizeSearchText(c.name).includes(normalizeSearchText(q))).slice(0, 4),
        brands: brands.filter((b) => normalizeSearchText(b.name).includes(normalizeSearchText(q))).slice(0, 4),
      });
    }
    if (pathname === "/api/products" && method === "GET") {
      const sp = url.searchParams;
      const q = (sp.get("q") || "").trim();
      const cat = sp.get("category") || "all";
      const br = sp.get("brand") || "all";
      const inStockOnly = sp.get("inStock") === "1" || sp.get("inStock") === "true";
      const onlyPromos = sp.get("onlyPromos") === "1" || sp.get("onlyPromos") === "true";
      const minP = Number(sp.get("minPrice") || 0);
      const maxP = Number(sp.get("maxPrice") || 0);
      const sort = sp.get("sort") || "featured";
      const page = Math.max(1, Number(sp.get("page") || 1));
      const pageSize = Math.min(60, Math.max(1, Number(sp.get("pageSize") || 24)));
      const tokens = q ? normalizeSearchText(q).split(/\s+/).filter((t) => t.length >= 2) : [];

      const filtered = prods
        .filter((p) => {
          if (cat !== "all" && !(p.categories || []).some((c) => c.category.slug === cat)) return false;
          if (br !== "all" && p.brand?.slug !== br) return false;
          if (inStockOnly && (!p.isInStock || p.stockQty <= 0)) return false;
          if (onlyPromos && !p.saleActive && !(p.priceTiers && p.priceTiers.length > 0)) return false;
          if (minP > 0 && p.wholesalePrice < minP) return false;
          if (maxP > 0 && p.wholesalePrice > maxP) return false;
          if (tokens.length > 0) {
            const hay = normalizeSearchText(`${p.name} ${p.sku} ${p.presentation} ${p.brand?.name || ""} ${(p.categories || []).map((c) => c.category.name).join(" ")}`);
            if (!tokens.every((t) => hay.includes(t))) return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (sort === "price_asc") return a.wholesalePrice - b.wholesalePrice;
          if (sort === "price_desc") return b.wholesalePrice - a.wholesalePrice;
          if (sort === "name_asc") return a.name.localeCompare(b.name, "es");
          if (sort === "newest") return Number(b.isNewArrival) - Number(a.isNewArrival);
          if (sort === "bestseller") return Number(b.isBestSeller) - Number(a.isBestSeller);
          return Number(b.isInStock) - Number(a.isInStock) || Number(b.isFeatured) - Number(a.isFeatured) || a.name.localeCompare(b.name, "es");
        });

      return jsonRes({
        items: filtered.slice((page - 1) * pageSize, page * pageSize).map(toProductCardSummary),
        totalCount: filtered.length,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(filtered.length / pageSize)),
        usedFuzzyFallback: false,
        ...(sp.get("withFacets") === "1" ? { categories: cats, brands } : {}),
      });
    }
    if (pathname.startsWith("/api/products/") && method === "GET" && pathname !== "/api/products/compare") {
      const slug = decodeURIComponent(pathname.replace("/api/products/", ""));
      const p = prods.find((x) => x.slug === slug);
      if (!p) return jsonRes({ error: "Producto no encontrado" }, 404);
      const cSlug = p.categories?.[0]?.category.slug;
      const related = prods.filter((x) => x.id !== p.id && x.isInStock && (x.categories?.some((c) => c.category.slug === cSlug) || (p.brand && x.brand?.slug === p.brand.slug))).slice(0, 8);
      return jsonRes({ product: p, related });
    }
    if (pathname === "/api/catalog/export" && method === "GET") {
      const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
      if (format === "csv") {
        const header = "SKU,Nombre,Marca,Categoria,Presentacion,Precio Detalle CLP,Precio Mayorista 6+ CLP,Disponible";
        const esc = (v: string | number | boolean) => `"${String(v).replace(/"/g, '""')}"`;
        const lines = prods.map((p) =>
          [esc(p.sku), esc(p.name), esc(p.brand?.name || "El Turco"), esc(p.categories?.[0]?.category.name || "General"), esc(p.presentation), p.retailPrice, p.wholesalePrice, p.isInStock ? "SI" : "NO"].join(",")
        );
        return new Response("\uFEFF" + [header, ...lines].join("\r\n"), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="catalogo-oficial-elturco.csv"',
          },
        });
      }
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Catálogo El Turco");
      sheet.columns = [
        { header: "SKU", key: "sku", width: 14 },
        { header: "Nombre Producto", key: "name", width: 46 },
        { header: "Marca", key: "brand", width: 18 },
        { header: "Categoría", key: "category", width: 22 },
        { header: "Formato", key: "presentation", width: 16 },
        { header: "Precio Detalle CLP", key: "retailPrice", width: 18 },
        { header: "Precio Mayorista (6+)", key: "wholesalePrice", width: 20 },
        { header: "Disponibilidad", key: "stock", width: 15 },
      ];
      for (const p of prods) {
        sheet.addRow({
          sku: p.sku,
          name: p.name,
          brand: p.brand?.name || "El Turco",
          category: p.categories?.[0]?.category.name || "General",
          presentation: p.presentation || "Unidad",
          retailPrice: p.retailPrice,
          wholesalePrice: p.wholesalePrice,
          stock: p.isInStock ? "Disponible" : "Sin existencias",
        });
      }
      const buffer = await workbook.xlsx.writeBuffer();
      return new Response(buffer as ArrayBuffer, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="catalogo-oficial-elturco.xlsx"',
        },
      });
    }
    if (pathname === "/api/auth/me" && method === "GET") {
      return jsonRes({
        user: null,
        favoriteIds: [],
        mode: "static-catalog",
      });
    }
    if (pathname === "/api/cart" && method === "GET") {
      return jsonRes({
        cart: {
          id: "guest-static",
          couponCode: "",
          items: [],
          summary: {
            totalUnits: 0,
            totalDistinctItems: 0,
            retailSubtotal: 0,
            subtotal: 0,
            totalBeforeShipping: 0,
            wholesaleSavings: 0,
            couponDiscount: 0,
            total: 0,
            lines: [],
            wholesaleUnlockedByCart: false,
            cartThreshold: snap.config?.wholesaleMinOrderClp || 60000,
            amountToCartWholesale: snap.config?.wholesaleMinOrderClp || 60000,
          },
        },
        summary: {
          totalUnits: 0,
          totalDistinctItems: 0,
          retailSubtotal: 0,
          subtotal: 0,
          totalBeforeShipping: 0,
          wholesaleSavings: 0,
          couponDiscount: 0,
          total: 0,
          lines: [],
          wholesaleUnlockedByCart: false,
          cartThreshold: snap.config?.wholesaleMinOrderClp || 60000,
          amountToCartWholesale: snap.config?.wholesaleMinOrderClp || 60000,
        },
        mode: "static-catalog",
      });
    }
    return jsonRes({ error: "Para usar carrito persistente, cuentas y checkout en Netlify, configura DATABASE_URL (PostgreSQL) en las variables de entorno del proyecto." }, 503);
  }

  try {
    // --- HEALTH & STOREFRONT BOOTSTRAP ---
    if (pathname === "/api/health" && method === "GET") {
      const productCount = await prisma.product.count();
      return jsonRes({ ok: true, service: "elturco-api", productCount });
    }

    if (pathname === "/api/storefront/home" && method === "GET") {
      const data = await getHomeStorefrontData();
      return jsonRes({
        ...data,
        paymentCapabilities: getPaymentCapabilities(),
        regions: CHILE_REGIONS,
      });
    }

    // --- PRODUCTS & CATALOG ---
    if (pathname === "/api/products" && method === "GET") {
      const sp = url.searchParams;
      const page = Number(sp.get("page") || 1);
      const pageSize = Number(sp.get("pageSize") || 24);
      const minPrice = sp.get("minPrice") ? Number(sp.get("minPrice")) : undefined;
      const maxPrice = sp.get("maxPrice") ? Number(sp.get("maxPrice")) : undefined;
      const sortParam = sp.get("sort") || "featured";
      const allowedSort = ["featured", "price_asc", "price_desc", "name_asc", "newest", "bestseller"] as const;
      const sort = allowedSort.includes(sortParam as (typeof allowedSort)[number])
        ? (sortParam as (typeof allowedSort)[number])
        : "featured";

      const [result, facets] = await Promise.all([
        queryCatalogProducts({
          q: sp.get("q") || undefined,
          category: sp.get("category") || undefined,
          brand: sp.get("brand") || undefined,
          inStockOnly: sp.get("inStock") === "1" || sp.get("inStock") === "true",
          onlyPromos: sp.get("onlyPromos") === "1" || sp.get("onlyPromos") === "true",
          minPrice,
          maxPrice,
          sort,
          page: Number.isFinite(page) ? page : 1,
          pageSize: Number.isFinite(pageSize) ? pageSize : 24,
        }),
        sp.get("withFacets") === "1" ? getCatalogFacets() : Promise.resolve(null),
      ]);

      return jsonRes({
        ...result,
        ...(facets
          ? {
              categories: facets.categories.map((c) => ({
                id: c.id,
                name: c.name,
                slug: c.slug,
                count: c._count.products,
              })),
              brands: facets.brands.map((b) => ({
                id: b.id,
                name: b.name,
                slug: b.slug,
                count: b._count.products,
              })),
            }
          : {}),
      });
    }

    if (pathname === "/api/products/suggest" && method === "GET") {
      const q = (url.searchParams.get("q") || "").trim();
      if (q.length < 2) {
        return jsonRes({ products: [], categories: [], brands: [], totalMatches: 0, usedFuzzyFallback: false });
      }
      const [catalogRes, categories, brands] = await Promise.all([
        queryCatalogProducts({ q, page: 1, pageSize: 8, sort: "featured" }),
        prisma.category.findMany({ where: { slug: { not: "uncategorized" }, name: { contains: q } }, take: 4 }),
        prisma.brand.findMany({ where: { name: { contains: q } }, take: 4 }),
      ]);
      return jsonRes({
        products: catalogRes.items.map((p) => ({
          id: p.id,
          sku: p.sku,
          slug: p.slug,
          name: p.name,
          presentation: p.presentation,
          retailPrice: p.retailPrice,
          wholesalePrice: p.wholesalePrice,
          wholesaleMinQty: p.wholesaleMinQty,
          isInStock: p.isInStock,
          primaryImageUrl: p.primaryImageUrl,
          brandName: p.brand?.name || "",
          categoryName: p.categories[0]?.category.name || "",
        })),
        totalMatches: catalogRes.totalCount,
        usedFuzzyFallback: catalogRes.usedFuzzyFallback,
        categories: categories.map((c) => ({ slug: c.slug, name: c.name })),
        brands: brands.map((b) => ({ slug: b.slug, name: b.name })),
      });
    }

    if (pathname === "/api/catalog/export" && method === "GET") {
      const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
      const products = await prisma.product.findMany({
        where: { status: "ACTIVE", isPurchasable: true },
        orderBy: [{ isInStock: "desc" }, { name: "asc" }],
        include: { brand: true, categories: { include: { category: true } } },
      });
      if (format === "csv") {
        const header = "SKU,Nombre,Marca,Categoria,Presentacion,Precio Detalle CLP,Precio Mayorista 6+ CLP,Disponible";
        const esc = (v: string | number | boolean) => `"${String(v).replace(/"/g, '""')}"`;
        const lines = products.map((p) =>
          [esc(p.sku), esc(p.name), esc(p.brand?.name || "El Turco"), esc(p.categories[0]?.category.name || "General"), esc(p.presentation), p.retailPrice, p.wholesalePrice, p.isInStock ? "SI" : "NO"].join(",")
        );
        return new Response("\uFEFF" + [header, ...lines].join("\r\n"), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="catalogo-oficial-elturco.csv"',
          },
        });
      }
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Catálogo El Turco");
      sheet.columns = [
        { header: "SKU", key: "sku", width: 14 },
        { header: "Nombre Producto", key: "name", width: 46 },
        { header: "Marca", key: "brand", width: 18 },
        { header: "Categoría", key: "category", width: 22 },
        { header: "Formato", key: "presentation", width: 16 },
        { header: "Precio Detalle CLP", key: "retailPrice", width: 18 },
        { header: "Precio Mayorista (6+)", key: "wholesalePrice", width: 20 },
        { header: "Disponibilidad", key: "stock", width: 15 },
      ];
      for (const p of products) {
        sheet.addRow({
          sku: p.sku,
          name: p.name,
          brand: p.brand?.name || "El Turco",
          category: p.categories[0]?.category.name || "General",
          presentation: p.presentation || "Unidad",
          retailPrice: p.retailPrice,
          wholesalePrice: p.wholesalePrice,
          stock: p.isInStock ? "Disponible" : "Sin existencias",
        });
      }
      const buffer = await workbook.xlsx.writeBuffer();
      return new Response(buffer as ArrayBuffer, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="catalogo-oficial-elturco.xlsx"',
        },
      });
    }

    if (pathname === "/api/products/compare" && method === "GET") {
      const ids = (url.searchParams.get("ids") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);
      if (ids.length === 0) return jsonRes({ products: [] });
      const products = await prisma.product.findMany({
        where: { OR: [{ id: { in: ids } }, { slug: { in: ids } }, { sku: { in: ids } }], status: "ACTIVE" },
        include: {
          brand: true,
          categories: { include: { category: true } },
          priceTiers: { where: { isActive: true }, orderBy: { minQty: "asc" } },
        },
      });
      return jsonRes({
        products: products.map((p) => ({
          id: p.id,
          sku: p.sku,
          slug: p.slug,
          name: p.name,
          brandName: p.brand?.name || "Por confirmar",
          categoryName: p.categories[0]?.category.name || "General",
          presentation: p.presentation || "Unidad",
          retailPrice: p.retailPrice,
          wholesalePrice: p.wholesalePrice,
          wholesaleMinQty: p.wholesaleMinQty,
          savingsAtMinQty: Math.max(0, (p.retailPrice - p.wholesalePrice) * p.wholesaleMinQty),
          unitRetailFormatted: formatUnitComparison(p.retailPrice, p.unitAmount, p.unitMeasure),
          unitWholesaleFormatted: formatUnitComparison(p.wholesalePrice, p.unitAmount, p.unitMeasure),
          isInStock: p.isInStock,
          stockQty: p.stockQty,
          primaryImageUrl: p.primaryImageUrl,
          priceTiers: p.priceTiers,
        })),
      });
    }

    if (pathname.startsWith("/api/products/") && method === "GET") {
      const slug = decodeURIComponent(pathname.replace("/api/products/", ""));
      const detail = await getProductDetailBySlug(slug);
      if (!detail) return jsonRes({ error: "Producto no encontrado" }, 404);
      return jsonRes(detail);
    }

    // --- AUTH ---
    if (pathname === "/api/auth/register" && method === "POST") {
      const RegisterSchema = z.object({
        email: z.string().email("Correo electrónico inválido"),
        password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
        firstName: z.string().min(2, "Nombre requerido"),
        lastName: z.string().min(2, "Apellido requerido"),
        phone: z.string().min(8, "Teléfono requerido"),
        rut: z.string().optional().default(""),
        requestWholesale: z.boolean().optional().default(false),
        businessName: z.string().optional().default(""),
        businessGiro: z.string().optional().default(""),
      });
      const parsed = RegisterSchema.safeParse(await req.json());
      if (!parsed.success) return jsonRes({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, 400);

      const data = parsed.data;
      const email = data.email.trim().toLowerCase();
      let normalizedRut = "";
      if (data.rut.trim()) {
        if (!validateRut(data.rut)) return jsonRes({ error: "El RUT ingresado no es válido." }, 400);
        normalizedRut = formatRut(data.rut);
      } else if (data.requestWholesale) {
        return jsonRes({ error: "Para solicitar cuenta comerciante debes ingresar un RUT válido." }, 400);
      }

      if (await prisma.user.findUnique({ where: { email } })) {
        return jsonRes({ error: "Ya existe una cuenta registrada con ese correo." }, 409);
      }

      const passwordHash = await hashPassword(data.password);
      const user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          phone: data.phone.trim(),
          rut: normalizedRut,
          role: data.requestWholesale ? "MERCHANT" : "CUSTOMER",
          businessName: data.businessName.trim(),
          businessGiro: data.businessGiro.trim(),
          wholesaleStatus: data.requestWholesale ? "PENDING" : "NONE",
        },
      });

      const sess = await createSessionRecord(
        user.id,
        req.headers.get("x-forwarded-for") || "",
        req.headers.get("user-agent") || "",
        isHttps
      );

      await logAudit({
        actor: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          rut: user.rut,
          role: user.role,
          businessName: user.businessName,
          businessGiro: user.businessGiro,
          wholesaleStatus: user.wholesaleStatus,
          wholesaleDiscountPct: user.wholesaleDiscountPct,
        },
        action: "USER_REGISTER",
        entityType: "User",
        entityId: user.id,
        summary: `Nuevo usuario registrado: ${user.email}`,
      });

      return appendSetCookie(
        jsonRes(
          {
            user: {
              id: user.id,
              email: user.email,
              firstName: user.firstName,
              lastName: user.lastName,
              role: user.role,
              wholesaleStatus: user.wholesaleStatus,
              businessName: user.businessName,
            },
          },
          201
        ),
        sess.cookieHeader
      );
    }

    if (pathname === "/api/auth/login" && method === "POST") {
      const parsed = z
        .object({ email: z.string().email("Correo inválido"), password: z.string().min(1) })
        .safeParse(await req.json());
      if (!parsed.success) return jsonRes({ error: "Credenciales inválidas" }, 400);
      const email = parsed.data.email.trim().toLowerCase();
      if (await isRateLimited(email)) {
        return jsonRes({ error: "Demasiados intentos fallidos. Intenta en 15 minutos." }, 429);
      }
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user || !user.isActive || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
        await recordAuthAttempt(email, false);
        return jsonRes({ error: "Correo o contraseña incorrectos." }, 401);
      }
      await recordAuthAttempt(email, true);
      const sess = await createSessionRecord(
        user.id,
        req.headers.get("x-forwarded-for") || "",
        req.headers.get("user-agent") || "",
        isHttps
      );
      return appendSetCookie(
        jsonRes({
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            phone: user.phone,
            rut: user.rut,
            role: user.role,
            businessName: user.businessName,
            wholesaleStatus: user.wholesaleStatus,
            wholesaleDiscountPct: user.wholesaleDiscountPct,
          },
        }),
        sess.cookieHeader
      );
    }

    if (pathname === "/api/auth/logout" && method === "POST") {
      const clearHeader = await destroySessionFromRequest(req, isHttps);
      return appendSetCookie(jsonRes({ ok: true }), clearHeader);
    }

    if (pathname === "/api/auth/me" && method === "GET") {
      const user = await getUserFromRequest(req);
      if (!user) return jsonRes({ user: null, favoriteIds: [], addresses: [] });
      const [favorites, addresses] = await Promise.all([
        prisma.favorite.findMany({ where: { userId: user.id }, select: { productId: true } }),
        prisma.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }),
      ]);
      return jsonRes({ user, favoriteIds: favorites.map((f) => f.productId), addresses });
    }

    // --- ACCOUNT ADDRESSES ---
    if (pathname === "/api/account/addresses") {
      const user = await getUserFromRequest(req);
      if (!user) return jsonRes({ error: "No autenticado" }, 401);
      if (method === "GET") {
        const addresses = await prisma.address.findMany({
          where: { userId: user.id },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        });
        return jsonRes({ addresses });
      }
      if (method === "POST") {
        const parsed = z
          .object({
            label: z.string().min(1).default("Principal"),
            recipientName: z.string().min(2),
            phone: z.string().min(7),
            rut: z.string().optional().default(""),
            regionCode: z.string().min(2),
            regionName: z.string().min(2),
            comuna: z.string().min(2),
            streetAddress: z.string().min(5),
            reference: z.string().optional().default(""),
            isDefault: z.boolean().optional().default(false),
          })
          .safeParse(await req.json());
        if (!parsed.success) return jsonRes({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, 400);
        let rut = "";
        if (parsed.data.rut.trim()) {
          if (!validateRut(parsed.data.rut)) return jsonRes({ error: "RUT inválido" }, 400);
          rut = formatRut(parsed.data.rut);
        }
        if (parsed.data.isDefault) {
          await prisma.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
        }
        const address = await prisma.address.create({
          data: { userId: user.id, ...parsed.data, rut },
        });
        return jsonRes({ address }, 201);
      }
      if (method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonRes({ error: "ID requerido" }, 400);
        await prisma.address.deleteMany({ where: { id, userId: user.id } });
        return jsonRes({ ok: true });
      }
    }

    // --- CART ---
    if (pathname === "/api/cart" && method === "GET") {
      const user = await getUserFromRequest(req);
      const { payload, setCookieHeader } = await loadHydratedCart(req, user, isHttps);
      return appendSetCookie(jsonRes(payload), setCookieHeader);
    }

    if (pathname === "/api/cart" && method === "POST") {
      const CartActionSchema = z.discriminatedUnion("action", [
        z.object({ action: z.literal("add"), productId: z.string().min(1), quantity: z.number().int().min(1).max(9999).default(1) }),
        z.object({
          action: z.literal("bulkAdd"),
          items: z.array(z.object({ productId: z.string().optional(), sku: z.string().optional(), quantity: z.number().int().min(1).max(9999) })).min(1),
        }),
        z.object({ action: z.literal("updateQty"), productId: z.string().min(1), quantity: z.number().int().min(0).max(9999) }),
        z.object({ action: z.literal("remove"), productId: z.string().min(1) }),
        z.object({ action: z.literal("clear") }),
        z.object({ action: z.literal("applyCoupon"), code: z.string().min(1).max(40) }),
        z.object({ action: z.literal("removeCoupon") }),
      ]);
      const parsed = CartActionSchema.safeParse(await req.json());
      if (!parsed.success) return jsonRes({ error: parsed.error.issues[0]?.message || "Acción inválida" }, 400);

      const user = await getUserFromRequest(req);
      const { cart, setCookieHeader } = await getOrCreateActiveCart(req, user, isHttps);
      const payload = parsed.data;
      const warnings: string[] = [];

      if (payload.action === "add") {
        const product = await prisma.product.findUnique({ where: { id: payload.productId } });
        if (!product || product.status !== "ACTIVE" || !product.isPurchasable) {
          return appendSetCookie(jsonRes({ error: "Producto no disponible para compra." }, 400), setCookieHeader);
        }
        if (!product.isInStock || product.stockQty <= 0) {
          return appendSetCookie(jsonRes({ error: "Producto actualmente sin existencias." }, 400), setCookieHeader);
        }
        const existingItem = await prisma.cartItem.findUnique({
          where: { cartId_productId: { cartId: cart.id, productId: product.id } },
        });
        const desiredQty = (existingItem?.quantity ?? 0) + payload.quantity;
        const finalQty = Math.min(desiredQty, product.stockQty);
        if (finalQty < desiredQty) warnings.push(`Cantidad ajustada al stock disponible (${product.stockQty} un.).`);
        await prisma.cartItem.upsert({
          where: { cartId_productId: { cartId: cart.id, productId: product.id } },
          update: { quantity: finalQty },
          create: { cartId: cart.id, productId: product.id, quantity: finalQty },
        });
      } else if (payload.action === "bulkAdd") {
        for (const entry of payload.items) {
          const product = entry.productId
            ? await prisma.product.findUnique({ where: { id: entry.productId } })
            : entry.sku
              ? await prisma.product.findUnique({ where: { sku: entry.sku.trim() } })
              : null;
          if (!product || product.status !== "ACTIVE" || !product.isPurchasable || !product.isInStock || product.stockQty <= 0) {
            warnings.push(`${entry.sku || entry.productId || "Ítem"} no disponible.`);
            continue;
          }
          const existingItem = await prisma.cartItem.findUnique({
            where: { cartId_productId: { cartId: cart.id, productId: product.id } },
          });
          const finalQty = Math.min((existingItem?.quantity ?? 0) + entry.quantity, product.stockQty);
          await prisma.cartItem.upsert({
            where: { cartId_productId: { cartId: cart.id, productId: product.id } },
            update: { quantity: finalQty },
            create: { cartId: cart.id, productId: product.id, quantity: finalQty },
          });
        }
      } else if (payload.action === "updateQty") {
        if (payload.quantity <= 0) {
          await prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId: payload.productId } });
        } else {
          const product = await prisma.product.findUnique({ where: { id: payload.productId } });
          if (!product || !product.isInStock || product.stockQty <= 0) {
            await prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId: payload.productId } });
            warnings.push("Producto retirado por falta de stock.");
          } else {
            const finalQty = Math.min(payload.quantity, product.stockQty);
            if (finalQty < payload.quantity) warnings.push(`Stock máximo disponible: ${product.stockQty} un.`);
            await prisma.cartItem.upsert({
              where: { cartId_productId: { cartId: cart.id, productId: product.id } },
              update: { quantity: finalQty },
              create: { cartId: cart.id, productId: product.id, quantity: finalQty },
            });
          }
        }
      } else if (payload.action === "remove") {
        await prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId: payload.productId } });
      } else if (payload.action === "clear") {
        await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
        await prisma.cart.update({ where: { id: cart.id }, data: { couponCode: "" } });
      } else if (payload.action === "applyCoupon") {
        const code = payload.code.trim().toUpperCase();
        const coupon = await prisma.coupon.findUnique({ where: { code } });
        if (!coupon || !coupon.isActive) {
          return appendSetCookie(jsonRes({ error: "Cupón no encontrado o inactivo." }, 404), setCookieHeader);
        }
        await prisma.cart.update({ where: { id: cart.id }, data: { couponCode: code } });
      } else if (payload.action === "removeCoupon") {
        await prisma.cart.update({ where: { id: cart.id }, data: { couponCode: "" } });
      }

      const { payload: hydrated } = await loadHydratedCart(req, user, isHttps, cart);
      return appendSetCookie(jsonRes({ ...hydrated, warnings }), setCookieHeader);
    }

    // --- SHIPPING QUOTE ---
    if (pathname === "/api/shipping/quote" && method === "POST") {
      const parsed = z
        .object({
          deliveryMethod: z.enum(["DISPATCH", "PICKUP"]).default("DISPATCH"),
          regionCode: z.string().optional().default("RM"),
          comuna: z.string().optional().default(""),
          subtotalOverride: z.number().nonnegative().optional(),
        })
        .safeParse(await req.json());
      if (!parsed.success) return jsonRes({ error: "Parámetros de despacho inválidos." }, 400);

      const user = await getUserFromRequest(req);
      const [{ payload: cart, setCookieHeader }, zones, config] = await Promise.all([
        loadHydratedCart(req, user, isHttps),
        prisma.shippingZone.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
        getStorefrontConfig(),
      ]);

      const quote = calculateShippingCost({
        deliveryMethod: parsed.data.deliveryMethod,
        regionCode: parsed.data.regionCode,
        comuna: parsed.data.comuna,
        subtotal: parsed.data.subtotalOverride ?? cart.summary.totalBeforeShipping,
        totalWeightKg: cart.totalWeightKg,
        totalVolumeLiters: cart.totalVolumeLiters,
        zones,
        globalFreeShippingThreshold: config.freeShippingThreshold,
        globalMinDispatchAmount: config.minDispatchAmount,
        pickupEnabled: config.pickupEnabled,
      });

      return appendSetCookie(jsonRes({ quote }), setCookieHeader);
    }

    // --- PAYMENT CAPABILITIES ---
    if (pathname === "/api/payments/capabilities" && method === "GET") {
      return jsonRes(getPaymentCapabilities());
    }

    // --- CHECKOUT ---
    if (pathname === "/api/checkout" && method === "POST") {
      const CheckoutSchema = z.object({
        customerFirstName: z.string().min(2, "Nombre requerido"),
        customerLastName: z.string().min(2, "Apellido requerido"),
        customerEmail: z.string().email("Correo inválido"),
        customerPhone: z.string().min(8, "Teléfono requerido"),
        customerRut: z.string().optional().default(""),
        documentType: z.enum(["BOLETA", "FACTURA"]).optional().default("BOLETA"),
        businessName: z.string().optional().default(""),
        businessGiro: z.string().optional().default(""),
        deliveryMethod: z.enum(["DISPATCH", "PICKUP"]),
        regionCode: z.string().optional().default("RM"),
        comuna: z.string().optional().default(""),
        streetAddress: z.string().optional().default(""),
        deliveryReference: z.string().optional().default(""),
        paymentMethod: z.enum([
          "TRANSFERENCIA_RETIRO",
          "WEBPAY_SANDBOX",
          "GETNET_SANDBOX",
          "MERCADOPAGO_SANDBOX",
        ]),
        notes: z.string().optional().default(""),
        saveAddress: z.boolean().optional().default(false),
      });

      const parsed = CheckoutSchema.safeParse(await req.json());
      if (!parsed.success) return jsonRes({ error: parsed.error.issues[0]?.message || "Formulario incompleto" }, 400);

      const input = parsed.data;
      const user = await getUserFromRequest(req);
      const config = await getStorefrontConfig();

      if (!user && !config.guestCheckoutEnabled) {
        return jsonRes({ error: "Debes iniciar sesión para completar la compra." }, 401);
      }

      let formattedRut = "";
      if (input.customerRut.trim()) {
        if (!validateRut(input.customerRut)) return jsonRes({ error: "El RUT ingresado no es válido." }, 400);
        formattedRut = formatRut(input.customerRut);
      } else if (input.documentType === "FACTURA") {
        return jsonRes({ error: "Para Factura Electrónica debes ingresar un RUT válido." }, 400);
      }

      if (input.documentType === "FACTURA" && (!input.businessName.trim() || !input.businessGiro.trim())) {
        return jsonRes({ error: "Para Factura Electrónica debes indicar Razón Social y Giro." }, 400);
      }

      if (input.deliveryMethod === "DISPATCH") {
        if (!input.regionCode || !input.comuna.trim() || input.streetAddress.trim().length < 5) {
          return jsonRes({ error: "Para despacho debes indicar región, comuna y dirección completa." }, 400);
        }
      }

      const { payload: cart } = await loadHydratedCart(req, user, isHttps);
      if (cart.summary.lines.length === 0) return jsonRes({ error: "Tu carrito está vacío." }, 400);

      const zones = await prisma.shippingZone.findMany({ where: { isActive: true } });
      const shipping = calculateShippingCost({
        deliveryMethod: input.deliveryMethod,
        regionCode: input.regionCode,
        comuna: input.comuna,
        subtotal: cart.summary.totalBeforeShipping,
        totalWeightKg: cart.totalWeightKg,
        totalVolumeLiters: cart.totalVolumeLiters,
        zones,
        globalFreeShippingThreshold: config.freeShippingThreshold,
        globalMinDispatchAmount: config.minDispatchAmount,
        pickupEnabled: config.pickupEnabled,
      });

      if (!shipping.eligible) {
        return jsonRes({ error: shipping.reasonIfBlocked || "Despacho no disponible." }, 400);
      }

      const regionName = CHILE_REGIONS.find((r) => r.code === input.regionCode)?.name || input.regionCode;
      const orderNumber = `ET-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
      const total = cart.summary.totalBeforeShipping + shipping.cost;
      const paymentIntent = createPaymentIntent(input.paymentMethod, orderNumber, total);

      try {
        const createdOrder = await prisma.$transaction(async (tx) => {
          for (const line of cart.summary.lines) {
            const dbProd = await tx.product.findUnique({ where: { id: line.productId } });
            if (!dbProd || !dbProd.isPurchasable || !dbProd.isInStock || dbProd.stockQty < line.quantity) {
              throw new Error(`Stock insuficiente para ${line.name} (disponible: ${dbProd?.stockQty ?? 0} un.).`);
            }
            const nextStock = dbProd.stockQty - line.quantity;
            await tx.product.update({
              where: { id: dbProd.id },
              data: { stockQty: nextStock, isInStock: nextStock > 0, salesCount: { increment: line.quantity } },
            });
          }

          if (cart.summary.couponCode) {
            await tx.coupon.updateMany({
              where: { code: cart.summary.couponCode },
              data: { usedCount: { increment: 1 } },
            });
          }

          const order = await tx.order.create({
            data: {
              orderNumber,
              userId: user?.id ?? null,
              customerEmail: input.customerEmail.trim().toLowerCase(),
              customerFirstName: input.customerFirstName.trim(),
              customerLastName: input.customerLastName.trim(),
              customerPhone: input.customerPhone.trim(),
              customerRut: formattedRut,
              documentType: input.documentType,
              businessName: input.businessName.trim(),
              businessGiro: input.businessGiro.trim(),
              deliveryMethod: input.deliveryMethod,
              regionCode: input.deliveryMethod === "DISPATCH" ? input.regionCode : "RM",
              regionName: input.deliveryMethod === "DISPATCH" ? regionName : "Región Metropolitana de Santiago",
              comuna: input.deliveryMethod === "DISPATCH" ? input.comuna.trim() : "Conchalí (Retiro Bodega)",
              streetAddress:
                input.deliveryMethod === "DISPATCH" ? input.streetAddress.trim() : "Nueva Central 4431, Conchalí",
              deliveryReference: input.deliveryReference.trim(),
              shippingZoneCode: shipping.zoneCode,
              shippingCost: shipping.cost,
              paymentMethod: input.paymentMethod,
              paymentStatus: paymentIntent.paymentStatus,
              paymentReference: paymentIntent.paymentReference,
              orderStatus: "RECEIVED",
              subtotal: cart.summary.subtotal,
              retailTotal: cart.summary.retailSubtotal,
              wholesaleSavings: cart.summary.wholesaleSavings,
              couponCode: cart.summary.couponCode,
              couponDiscount: cart.summary.couponDiscount,
              total,
              notes: input.notes.trim(),
              isWholesaleOrder: cart.summary.wholesaleUnlockedByCart || cart.summary.wholesaleSavings > 0,
              items: {
                create: cart.summary.lines.map((line) => ({
                  productId: line.productId,
                  sku: line.sku,
                  productName: line.name,
                  presentation: line.presentation,
                  quantity: line.quantity,
                  retailUnitPrice: line.retailUnitPrice,
                  appliedUnitPrice: line.appliedUnitPrice,
                  pricingReason: line.pricingReason,
                  lineTotal: line.lineSubtotal,
                })),
              },
              statusHistory: {
                create: {
                  status: "RECEIVED",
                  note: paymentIntent.instructions,
                  actorEmail: user?.email ?? input.customerEmail.trim().toLowerCase(),
                },
              },
            },
            include: { items: true, statusHistory: true },
          });

          if (user && input.saveAddress && input.deliveryMethod === "DISPATCH") {
            await tx.address.create({
              data: {
                userId: user.id,
                label: input.comuna.trim(),
                recipientName: `${input.customerFirstName.trim()} ${input.customerLastName.trim()}`,
                phone: input.customerPhone.trim(),
                rut: formattedRut,
                regionCode: input.regionCode,
                regionName,
                comuna: input.comuna.trim(),
                streetAddress: input.streetAddress.trim(),
                reference: input.deliveryReference.trim(),
              },
            });
          }

          await tx.cartItem.deleteMany({ where: { cartId: cart.cartId } });
          await tx.cart.update({ where: { id: cart.cartId }, data: { couponCode: "" } });

          return order;
        });

        return jsonRes({ order: createdOrder, payment: paymentIntent }, 201);
      } catch (err) {
        return jsonRes({ error: err instanceof Error ? err.message : "Error al procesar pedido" }, 400);
      }
    }

    // --- ORDERS & TRACKING & REORDER ---
    if (pathname === "/api/orders" && method === "GET") {
      const user = await getUserFromRequest(req);
      if (!user) return jsonRes({ error: "Debes iniciar sesión para ver tus pedidos." }, 401);
      const orders = await prisma.order.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        include: { items: true, statusHistory: { orderBy: { createdAt: "asc" } } },
      });
      return jsonRes({ orders });
    }

    const reorderMatch = pathname.match(/^\/api\/orders\/([^/]+)\/reorder$/);
    if (reorderMatch && method === "POST") {
      const user = await getUserFromRequest(req);
      if (!user) return jsonRes({ error: "Inicia sesión para repetir un pedido anterior." }, 401);
      const orderNumber = decodeURIComponent(reorderMatch[1]);
      const order = await prisma.order.findUnique({ where: { orderNumber }, include: { items: true } });
      if (!order || order.userId !== user.id) return jsonRes({ error: "Pedido no encontrado en tu cuenta." }, 404);

      const { cart, setCookieHeader } = await getOrCreateActiveCart(req, user, isHttps);
      const added: Array<{ sku: string; name: string; quantity: number; currentWholesalePrice: number; previousUnitPrice: number }> = [];
      const unavailable: Array<{ sku: string; name: string; reason: string }> = [];

      for (const item of order.items) {
        const product = item.productId
          ? await prisma.product.findUnique({ where: { id: item.productId } })
          : await prisma.product.findUnique({ where: { sku: item.sku } });
        if (!product || product.status !== "ACTIVE" || !product.isPurchasable || !product.isInStock || product.stockQty <= 0) {
          unavailable.push({ sku: item.sku, name: item.productName, reason: "Sin stock o descontinuado actualmente" });
          continue;
        }
        const qtyToAdd = Math.min(item.quantity, product.stockQty);
        const existingCartItem = await prisma.cartItem.findUnique({
          where: { cartId_productId: { cartId: cart.id, productId: product.id } },
        });
        const finalQty = Math.min((existingCartItem?.quantity ?? 0) + qtyToAdd, product.stockQty);
        await prisma.cartItem.upsert({
          where: { cartId_productId: { cartId: cart.id, productId: product.id } },
          update: { quantity: finalQty },
          create: { cartId: cart.id, productId: product.id, quantity: finalQty },
        });
        added.push({
          sku: product.sku,
          name: product.name,
          quantity: qtyToAdd,
          currentWholesalePrice: product.wholesalePrice,
          previousUnitPrice: item.appliedUnitPrice,
        });
      }

      const { payload: hydrated } = await loadHydratedCart(req, user, isHttps, cart);
      return appendSetCookie(
        jsonRes({ cart: hydrated, reorderedSummary: { orderNumber: order.orderNumber, added, unavailable } }),
        setCookieHeader
      );
    }

    if (pathname.startsWith("/api/orders/") && method === "GET") {
      const orderNumber = decodeURIComponent(pathname.replace("/api/orders/", ""));
      const email = (url.searchParams.get("email") || "").trim().toLowerCase();
      const user = await getUserFromRequest(req);
      const order = await prisma.order.findUnique({
        where: { orderNumber },
        include: { items: true, statusHistory: { orderBy: { createdAt: "asc" } } },
      });
      if (!order) return jsonRes({ error: "Pedido no encontrado." }, 404);
      const authorized =
        (user && (isAdminRole(user.role) || order.userId === user.id || user.email === order.customerEmail)) ||
        (email && email === order.customerEmail);
      if (!authorized) {
        return jsonRes({ error: "Ingresa el correo asociado al pedido o inicia sesión para consultar." }, 403);
      }
      return jsonRes({ order });
    }

    // --- FAVORITES ---
    if (pathname === "/api/favorites") {
      const user = await getUserFromRequest(req);
      if (method === "GET") {
        if (!user) return jsonRes({ favorites: [] });
        const rows = await prisma.favorite.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          include: { product: { include: { brand: true, categories: { include: { category: true } } } } },
        });
        return jsonRes({ favorites: rows.map((r) => r.product) });
      }
      if (method === "POST") {
        if (!user) return jsonRes({ error: "Inicia sesión para guardar favoritos." }, 401);
        const body = await req.json();
        const productId = String(body.productId || "");
        if (!productId) return jsonRes({ error: "productId requerido" }, 400);
        const existing = await prisma.favorite.findUnique({
          where: { userId_productId: { userId: user.id, productId } },
        });
        if (existing) {
          await prisma.favorite.delete({ where: { id: existing.id } });
          return jsonRes({ favorited: false });
        }
        await prisma.favorite.create({ data: { userId: user.id, productId } });
        return jsonRes({ favorited: true });
      }
    }

    // --- SUPPLY LISTS ---
    if (pathname === "/api/supply-lists") {
      const user = await getUserFromRequest(req);
      if (!user) return jsonRes({ error: "Inicia sesión para administrar tus listas." }, 401);
      if (method === "GET") {
        const lists = await prisma.supplyList.findMany({
          where: { userId: user.id },
          orderBy: { updatedAt: "desc" },
          include: { items: { include: { product: { include: { brand: true } } } } },
        });
        return jsonRes({ lists });
      }
      if (method === "POST") {
        const parsed = z
          .object({
            name: z.string().min(2).max(80),
            description: z.string().optional().default(""),
            items: z.array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).default(6) })).optional().default([]),
          })
          .safeParse(await req.json());
        if (!parsed.success) return jsonRes({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, 400);
        const list = await prisma.supplyList.create({
          data: {
            userId: user.id,
            name: parsed.data.name.trim(),
            description: parsed.data.description.trim(),
            items: { create: parsed.data.items.map((it) => ({ productId: it.productId, quantity: it.quantity })) },
          },
          include: { items: { include: { product: true } } },
        });
        return jsonRes({ list }, 201);
      }
      if (method === "DELETE") {
        const id = url.searchParams.get("id");
        if (!id) return jsonRes({ error: "ID requerido" }, 400);
        await prisma.supplyList.deleteMany({ where: { id, userId: user.id } });
        return jsonRes({ ok: true });
      }
    }

    const listToCartMatch = pathname.match(/^\/api\/supply-lists\/([^/]+)\/to-cart$/);
    if (listToCartMatch && method === "POST") {
      const user = await getUserFromRequest(req);
      if (!user) return jsonRes({ error: "No autenticado" }, 401);
      const list = await prisma.supplyList.findUnique({
        where: { id: listToCartMatch[1] },
        include: { items: { include: { product: true } } },
      });
      if (!list || list.userId !== user.id) return jsonRes({ error: "Lista no encontrada." }, 404);
      const { cart, setCookieHeader } = await getOrCreateActiveCart(req, user, isHttps);
      const warnings: string[] = [];
      for (const item of list.items) {
        const p = item.product;
        if (!p.isPurchasable || !p.isInStock || p.stockQty <= 0) {
          warnings.push(`${p.name} sin stock disponible.`);
          continue;
        }
        const existing = await prisma.cartItem.findUnique({
          where: { cartId_productId: { cartId: cart.id, productId: p.id } },
        });
        const finalQty = Math.min((existing?.quantity ?? 0) + item.quantity, p.stockQty);
        await prisma.cartItem.upsert({
          where: { cartId_productId: { cartId: cart.id, productId: p.id } },
          update: { quantity: finalQty },
          create: { cartId: cart.id, productId: p.id, quantity: finalQty },
        });
      }
      const { payload: hydrated } = await loadHydratedCart(req, user, isHttps, cart);
      return appendSetCookie(jsonRes({ ...hydrated, warnings }), setCookieHeader);
    }

    // --- QUOTES ---
    if (pathname === "/api/quotes") {
      const user = await getUserFromRequest(req);
      if (method === "GET") {
        if (!user) return jsonRes({ quotes: [] });
        const quotes = await prisma.quoteRequest.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
        return jsonRes({ quotes });
      }
      if (method === "POST") {
        const parsed = z
          .object({
            contactName: z.string().min(2),
            businessName: z.string().optional().default(""),
            rut: z.string().optional().default(""),
            email: z.string().email(),
            phone: z.string().min(8),
            comuna: z.string().optional().default(""),
            message: z.string().optional().default(""),
            items: z
              .array(z.object({ sku: z.string(), name: z.string(), quantity: z.number().int().min(1), unitPrice: z.number().nonnegative() }))
              .optional()
              .default([]),
          })
          .safeParse(await req.json());
        if (!parsed.success) return jsonRes({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, 400);
        let formattedRut = "";
        if (parsed.data.rut.trim()) {
          if (!validateRut(parsed.data.rut)) return jsonRes({ error: "RUT inválido." }, 400);
          formattedRut = formatRut(parsed.data.rut);
        }
        const estimatedTotal = parsed.data.items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
        const quoteNumber = `COT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
        const quote = await prisma.quoteRequest.create({
          data: {
            quoteNumber,
            userId: user?.id ?? null,
            contactName: parsed.data.contactName.trim(),
            businessName: parsed.data.businessName.trim(),
            rut: formattedRut,
            email: parsed.data.email.trim().toLowerCase(),
            phone: parsed.data.phone.trim(),
            comuna: parsed.data.comuna.trim(),
            message: parsed.data.message.trim(),
            itemsJson: JSON.stringify(parsed.data.items),
            estimatedTotal,
            status: "NEW",
          },
        });
        return jsonRes({ quote }, 201);
      }
    }

    // --- ADMIN ROUTES (RBAC PROTECTED) ---
    if (pathname.startsWith("/api/admin/")) {
      const admin = await requireAdminFromRequest(req);
      if (!admin) return jsonRes({ error: "Acceso denegado. Se requiere rol administrativo." }, 403);

      if (pathname === "/api/admin/dashboard" && method === "GET") {
        const [
          totalProducts,
          activeProducts,
          inStockProducts,
          reviewQueueCount,
          totalCustomers,
          pendingMerchants,
          orders,
          orderItemsByProduct,
          recentOrders,
          recentLogs,
          recentImports,
          quotesCount,
        ] = await Promise.all([
          prisma.product.count(),
          prisma.product.count({ where: { status: "ACTIVE" } }),
          prisma.product.count({ where: { isInStock: true } }),
          prisma.product.count({ where: { needsReview: true } }),
          prisma.user.count({ where: { role: { in: ["CUSTOMER", "MERCHANT"] } } }),
          prisma.user.count({ where: { wholesaleStatus: "PENDING" } }),
          prisma.order.findMany({ select: { total: true, orderStatus: true, wholesaleSavings: true, createdAt: true } }),
          prisma.orderItem.groupBy({
            by: ["sku", "productName"],
            _sum: { quantity: true, lineTotal: true },
            orderBy: { _sum: { lineTotal: "desc" } },
            take: 8,
          }),
          prisma.order.findMany({ take: 10, orderBy: { createdAt: "desc" }, include: { _count: { select: { items: true } } } }),
          prisma.auditLog.findMany({ take: 15, orderBy: { createdAt: "desc" } }),
          prisma.importJob.findMany({ take: 5, orderBy: { createdAt: "desc" } }),
          prisma.quoteRequest.count({ where: { status: "NEW" } }),
        ]);

        const validOrders = orders.filter((o) => o.orderStatus !== "CANCELLED");
        const categories = await prisma.category.findMany({
          where: { slug: { not: "uncategorized" } },
          include: { _count: { select: { products: true } } },
          orderBy: { sortOrder: "asc" },
        });
        const allOrderItems = await prisma.orderItem.findMany({
          where: { order: { orderStatus: { not: "CANCELLED" } } },
          select: {
            lineTotal: true,
            quantity: true,
            product: { select: { categories: { select: { category: { select: { name: true, slug: true } } } } } },
          },
        });
        const salesMap = new Map<string, { name: string; total: number; units: number }>();
        for (const oi of allOrderItems) {
          const cat = oi.product?.categories[0]?.category;
          const key = cat?.slug || "sin-clasificar";
          const curr = salesMap.get(key) || { name: cat?.name || "Sin clasificar", total: 0, units: 0 };
          curr.total += oi.lineTotal;
          curr.units += oi.quantity;
          salesMap.set(key, curr);
        }

        return jsonRes({
          kpis: {
            totalRevenue: validOrders.reduce((s, o) => s + o.total, 0),
            totalWholesaleSavings: validOrders.reduce((s, o) => s + o.wholesaleSavings, 0),
            totalOrders: orders.length,
            pendingOrders: orders.filter((o) => o.orderStatus === "RECEIVED" || o.orderStatus === "PAID").length,
            totalCustomers,
            pendingMerchants,
            totalProducts,
            activeProducts,
            inStockProducts,
            outOfStockProducts: totalProducts - inStockProducts,
            reviewQueueCount,
            openQuotesCount: quotesCount,
          },
          topProducts: orderItemsByProduct.map((x) => ({
            sku: x.sku,
            name: x.productName,
            units: x._sum.quantity ?? 0,
            revenue: x._sum.lineTotal ?? 0,
          })),
          salesByCategory: [...salesMap.values()].sort((a, b) => b.total - a.total),
          categoryInventory: categories.map((c) => ({ slug: c.slug, name: c.name, count: c._count.products })),
          recentOrders,
          recentLogs,
          recentImports,
        });
      }

      if (pathname === "/api/admin/products") {
        if (method === "GET") {
          const sp = url.searchParams;
          const q = (sp.get("q") || "").trim();
          const reviewOnly = sp.get("review") === "1";
          const status = sp.get("status") || "";
          const category = sp.get("category") || "";
          const page = Math.max(1, Number(sp.get("page") || 1));
          const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize") || 25)));

          const where: Record<string, unknown> = {};
          if (reviewOnly) where.needsReview = true;
          if (status) where.status = status;
          if (category) where.categories = { some: { category: { slug: category } } };
          if (q) {
            where.OR = [{ name: { contains: q } }, { sku: { contains: q } }, { brand: { name: { contains: q } } }];
          }

          const [totalCount, items] = await Promise.all([
            prisma.product.count({ where }),
            prisma.product.findMany({
              where,
              skip: (page - 1) * pageSize,
              take: pageSize,
              orderBy: [{ needsReview: "desc" }, { updatedAt: "desc" }],
              include: { brand: true, categories: { include: { category: true } }, priceTiers: { orderBy: { minQty: "asc" } } },
            }),
          ]);
          return jsonRes({ items, totalCount, page, pageSize, totalPages: Math.max(1, Math.ceil(totalCount / pageSize)) });
        }

        if (method === "POST") {
          const parsed = z
            .object({
              sku: z.string().min(1),
              name: z.string().min(2),
              wholesalePrice: z.number().int().min(1),
              retailPrice: z.number().int().min(1).optional(),
              wholesaleMinQty: z.number().int().min(1).default(6),
              stockQty: z.number().int().min(0).default(50),
              categoryIds: z.array(z.string()).optional().default([]),
              brandName: z.string().optional().default(""),
              presentation: z.string().optional().default(""),
              shortDescription: z.string().optional().default(""),
              primaryImageUrl: z.string().optional().default(""),
              isFeatured: z.boolean().optional().default(false),
            })
            .safeParse(await req.json());
          if (!parsed.success) return jsonRes({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, 400);
          const d = parsed.data;
          if (await prisma.product.findUnique({ where: { sku: d.sku.trim() } })) {
            return jsonRes({ error: `Ya existe un producto con SKU ${d.sku}` }, 409);
          }
          let brandId: string | null = null;
          if (d.brandName.trim()) {
            const bSlug = slugify(d.brandName);
            const brand = await prisma.brand.upsert({
              where: { slug: bSlug },
              update: { name: d.brandName.trim() },
              create: { name: d.brandName.trim(), slug: bSlug },
            });
            brandId = brand.id;
          }
          const pres = extractPresentation(d.name);
          const slugBase = slugify(d.name) || slugify(d.sku);
          const slug = (await prisma.product.findUnique({ where: { slug: slugBase } })) ? `${slugBase}-${slugify(d.sku)}` : slugBase;
          const product = await prisma.product.create({
            data: {
              sku: d.sku.trim(),
              slug,
              name: d.name.trim(),
              sourceName: d.name.trim(),
              brandId,
              brandConfidence: brandId ? "CONFIRMED" : "PENDING_REVIEW",
              presentation: d.presentation || pres.presentation,
              unitMeasure: pres.unitMeasure,
              unitAmount: pres.unitAmount,
              shortDescription: d.shortDescription,
              descriptionHtml: d.shortDescription,
              wholesalePrice: d.wholesalePrice,
              retailPrice: d.retailPrice ?? Math.round(d.wholesalePrice * 1.13),
              wholesaleMinQty: d.wholesaleMinQty,
              stockQty: d.stockQty,
              isInStock: d.stockQty > 0,
              isPurchasable: true,
              isFeatured: d.isFeatured,
              status: "ACTIVE",
              needsReview: false,
              primaryImageUrl: d.primaryImageUrl,
              galleryJson: JSON.stringify(d.primaryImageUrl ? [d.primaryImageUrl] : []),
              categories: { create: d.categoryIds.map((categoryId, idx) => ({ categoryId, isPrimary: idx === 0 })) },
            },
          });
          await logAudit({
            actor: admin,
            action: "PRODUCT_CREATE",
            entityType: "Product",
            entityId: product.id,
            summary: `Creado producto ${product.sku} - ${product.name}`,
          });
          return jsonRes({ product }, 201);
        }
      }

      if (pathname.startsWith("/api/admin/products/")) {
        const id = decodeURIComponent(pathname.replace("/api/admin/products/", ""));
        if (method === "PATCH") {
          const existing = await prisma.product.findUnique({ where: { id } });
          if (!existing) return jsonRes({ error: "Producto no encontrado" }, 404);
          const body = await req.json();
          const nextStockQty = body.stockQty !== undefined ? Number(body.stockQty) : existing.stockQty;
          const nextIsInStock = body.isInStock !== undefined ? Boolean(body.isInStock) : nextStockQty > 0;
          const updated = await prisma.product.update({
            where: { id },
            data: {
              ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
              ...(body.wholesalePrice !== undefined ? { wholesalePrice: Number(body.wholesalePrice) } : {}),
              ...(body.retailPrice !== undefined ? { retailPrice: Number(body.retailPrice) } : {}),
              ...(body.wholesaleMinQty !== undefined ? { wholesaleMinQty: Number(body.wholesaleMinQty) } : {}),
              stockQty: nextStockQty,
              isInStock: nextIsInStock,
              ...(body.status !== undefined ? { status: String(body.status) } : {}),
              ...(body.isPurchasable !== undefined ? { isPurchasable: Boolean(body.isPurchasable) } : {}),
              ...(body.needsReview !== undefined ? { needsReview: Boolean(body.needsReview) } : {}),
              ...(body.reviewNotes !== undefined ? { reviewNotes: String(body.reviewNotes) } : {}),
              ...(body.presentation !== undefined ? { presentation: String(body.presentation) } : {}),
              ...(body.primaryImageUrl !== undefined
                ? {
                    primaryImageUrl: String(body.primaryImageUrl),
                    galleryJson: JSON.stringify(body.primaryImageUrl ? [String(body.primaryImageUrl)] : []),
                  }
                : {}),
            },
          });
          await logAudit({
            actor: admin,
            action: "PRODUCT_UPDATE",
            entityType: "Product",
            entityId: id,
            summary: `Actualizado producto ${updated.sku} - ${updated.name}`,
          });
          return jsonRes({ product: updated });
        }
        if (method === "DELETE") {
          const archived = await prisma.product.update({
            where: { id },
            data: { status: "ARCHIVED", isPurchasable: false },
          });
          await logAudit({
            actor: admin,
            action: "PRODUCT_ARCHIVE",
            entityType: "Product",
            entityId: id,
            summary: `Desactivado producto ${archived.sku}`,
          });
          return jsonRes({ ok: true, product: archived });
        }
      }

      if (pathname === "/api/admin/import" && method === "POST") {
        const contentType = req.headers.get("content-type") || "";
        if (contentType.includes("multipart/form-data")) {
          const formData = await req.formData();
          const file = formData.get("file") as File | null;
          if (!file) return jsonRes({ error: "Debes seleccionar un archivo CSV o XLSX." }, 400);
          const buffer = Buffer.from(await file.arrayBuffer());
          const rows = await parseSpreadsheetBuffer(buffer, file.name);
          if (rows.length === 0) return jsonRes({ error: "Sin filas válidas (requiere SKU y Nombre)." }, 400);
          const sourceType = file.name.toLowerCase().endsWith(".xlsx") ? "XLSX" : "CSV";
          const result = await importTabularProducts(rows, { sourceType, fileName: file.name, actorEmail: admin.email });
          await logAudit({
            actor: admin,
            action: "CATALOG_IMPORT_FILE",
            entityType: "ImportJob",
            entityId: result.jobId,
            summary: `Importación masiva (${sourceType}: ${file.name})`,
            diff: result,
          });
          return jsonRes({ ok: true, result });
        }
        const snapshotPath = path.resolve(process.cwd(), "data", "raw", "elturco-snapshot.json");
        const snapshot = JSON.parse(await fs.readFile(snapshotPath, "utf8")) as WooSnapshotPayload;
        const report = await importWooSnapshot(snapshot, { actorEmail: admin.email });
        await logAudit({
          actor: admin,
          action: "CATALOG_SYNC_WOOCOMMERCE",
          entityType: "ImportJob",
          entityId: "snapshot",
          summary: `Reconciliación catálogo (${report.importedTotalProducts} productos)`,
        });
        return jsonRes({ ok: true, report });
      }

      if (pathname === "/api/admin/export" && method === "GET") {
        const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
        const products = await prisma.product.findMany({
          orderBy: [{ sku: "asc" }],
          include: { brand: true, categories: { include: { category: true } } },
        });
        if (format === "csv") {
          const header = "SKU,Nombre,Marca,Categoria,Presentacion,Precio Detalle CLP,Precio Mayorista CLP,Minimo Mayorista,Stock,Disponible,Estado,Revision";
          const esc = (v: string | number | boolean) => `"${String(v).replace(/"/g, '""')}"`;
          const lines = products.map((p) =>
            [esc(p.sku), esc(p.name), esc(p.brand?.name || "Pendiente"), esc(p.categories[0]?.category.name || "Sin Categorizar"), esc(p.presentation), p.retailPrice, p.wholesalePrice, p.wholesaleMinQty, p.stockQty, p.isInStock ? "SI" : "NO", esc(p.status), esc(p.reviewNotes)].join(",")
          );
          return new Response("\uFEFF" + [header, ...lines].join("\r\n"), {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": 'attachment; filename="catalogo-elturco.csv"',
            },
          });
        }
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Catálogo El Turco");
        sheet.columns = [
          { header: "SKU", key: "sku", width: 14 },
          { header: "Nombre", key: "name", width: 44 },
          { header: "Marca", key: "brand", width: 18 },
          { header: "Categoría", key: "category", width: 22 },
          { header: "Presentación", key: "presentation", width: 16 },
          { header: "Precio Detalle", key: "retailPrice", width: 16 },
          { header: "Precio Mayorista", key: "wholesalePrice", width: 18 },
          { header: "Stock", key: "stockQty", width: 10 },
          { header: "Estado", key: "status", width: 15 },
        ];
        for (const p of products) {
          sheet.addRow({
            sku: p.sku,
            name: p.name,
            brand: p.brand?.name || "Pendiente",
            category: p.categories[0]?.category.name || "Sin Categorizar",
            presentation: p.presentation,
            retailPrice: p.retailPrice,
            wholesalePrice: p.wholesalePrice,
            stockQty: p.stockQty,
            status: p.status,
          });
        }
        const buffer = await workbook.xlsx.writeBuffer();
        return new Response(buffer as ArrayBuffer, {
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": 'attachment; filename="catalogo-elturco.xlsx"',
          },
        });
      }

      if (pathname === "/api/admin/orders" && method === "GET") {
        const status = url.searchParams.get("status") || "";
        const orders = await prisma.order.findMany({
          where: status ? { orderStatus: status } : {},
          orderBy: { createdAt: "desc" },
          take: 100,
          include: { items: true, statusHistory: { orderBy: { createdAt: "asc" } } },
        });
        return jsonRes({ orders });
      }

      if (pathname.startsWith("/api/admin/orders/") && method === "PATCH") {
        const id = decodeURIComponent(pathname.replace("/api/admin/orders/", ""));
        const existing = await prisma.order.findUnique({ where: { id } });
        if (!existing) return jsonRes({ error: "Pedido no encontrado" }, 404);
        const body = await req.json();
        const nextStatus = body.orderStatus || existing.orderStatus;
        const nextPaymentStatus = body.paymentStatus || existing.paymentStatus;
        const updated = await prisma.order.update({
          where: { id },
          data: {
            orderStatus: nextStatus,
            paymentStatus: nextPaymentStatus,
            statusHistory: {
              create: {
                status: nextStatus,
                note: body.note || `Estado actualizado a ${nextStatus}`,
                actorEmail: admin.email,
              },
            },
          },
          include: { items: true, statusHistory: { orderBy: { createdAt: "asc" } } },
        });
        await logAudit({
          actor: admin,
          action: "ORDER_UPDATE",
          entityType: "Order",
          entityId: id,
          summary: `Pedido ${existing.orderNumber}: ${existing.orderStatus} -> ${nextStatus}`,
        });
        return jsonRes({ order: updated });
      }

      if (pathname === "/api/admin/customers") {
        if (method === "GET") {
          const users = await prisma.user.findMany({
            orderBy: [{ wholesaleStatus: "asc" }, { createdAt: "desc" }],
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
              rut: true,
              role: true,
              businessName: true,
              businessGiro: true,
              wholesaleStatus: true,
              wholesaleDiscountPct: true,
              isActive: true,
              createdAt: true,
              _count: { select: { orders: true } },
            },
          });
          return jsonRes({ users });
        }
        if (method === "PATCH") {
          const body = await req.json();
          const updated = await prisma.user.update({
            where: { id: String(body.userId) },
            data: {
              ...(body.wholesaleStatus !== undefined ? { wholesaleStatus: String(body.wholesaleStatus) } : {}),
              ...(body.wholesaleDiscountPct !== undefined ? { wholesaleDiscountPct: Number(body.wholesaleDiscountPct) } : {}),
              ...(body.role !== undefined ? { role: String(body.role) } : {}),
              ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
            },
            select: { id: true, email: true, role: true, wholesaleStatus: true, wholesaleDiscountPct: true, isActive: true },
          });
          await logAudit({
            actor: admin,
            action: "USER_UPDATE",
            entityType: "User",
            entityId: updated.id,
            summary: `Actualizado usuario ${updated.email} (${updated.wholesaleStatus})`,
          });
          return jsonRes({ user: updated });
        }
      }

      if (pathname === "/api/admin/commercial") {
        if (method === "GET") {
          const [config, banners, coupons, promotions, shippingZones, quotes, categories] = await Promise.all([
            prisma.wholesaleConfig.findUnique({ where: { id: "default" } }),
            prisma.banner.findMany({ orderBy: { sortOrder: "asc" } }),
            prisma.coupon.findMany({ orderBy: { createdAt: "desc" } }),
            prisma.promotion.findMany({ include: { category: true, brand: true }, orderBy: { createdAt: "desc" } }),
            prisma.shippingZone.findMany({ orderBy: { sortOrder: "asc" } }),
            prisma.quoteRequest.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
            prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
          ]);
          return jsonRes({ config, banners, coupons, promotions, shippingZones, quotes, categories });
        }
        if (method === "POST") {
          const body = await req.json();
          if (body.entity === "config") {
            const updated = await prisma.wholesaleConfig.update({
              where: { id: "default" },
              data: {
                topAnnouncement: String(body.topAnnouncement || ""),
                defaultMinQty: Math.max(1, Number(body.defaultMinQty || 6)),
                defaultCartThreshold: Math.max(0, Number(body.defaultCartThreshold || 60000)),
                retailMarkupPct: Math.max(0, Number(body.retailMarkupPct || 13)),
                freeShippingThreshold: Math.max(0, Number(body.freeShippingThreshold || 150000)),
                minDispatchAmount: Math.max(0, Number(body.minDispatchAmount || 25000)),
                pickupEnabled: Boolean(body.pickupEnabled ?? true),
                guestCheckoutEnabled: Boolean(body.guestCheckoutEnabled ?? true),
              },
            });
            await logAudit({ actor: admin, action: "CONFIG_UPDATE", entityType: "WholesaleConfig", entityId: "default", summary: "Configuración global actualizada" });
            return jsonRes({ config: updated });
          }
          if (body.entity === "coupon") {
            const code = String(body.code || "").trim().toUpperCase();
            if (!code) return jsonRes({ error: "Código requerido" }, 400);
            const coupon = await prisma.coupon.upsert({
              where: { code },
              update: {
                description: String(body.description || ""),
                discountType: body.discountType === "FIXED" ? "FIXED" : "PERCENT",
                discountValue: Math.max(1, Number(body.discountValue || 5)),
                minOrderAmount: Math.max(0, Number(body.minOrderAmount || 0)),
                onlyWholesale: Boolean(body.onlyWholesale),
                isActive: Boolean(body.isActive ?? true),
              },
              create: {
                code,
                description: String(body.description || ""),
                discountType: body.discountType === "FIXED" ? "FIXED" : "PERCENT",
                discountValue: Math.max(1, Number(body.discountValue || 5)),
                minOrderAmount: Math.max(0, Number(body.minOrderAmount || 0)),
                onlyWholesale: Boolean(body.onlyWholesale),
                isActive: Boolean(body.isActive ?? true),
              },
            });
            return jsonRes({ coupon });
          }
          if (body.entity === "quoteStatus" && body.id) {
            const quote = await prisma.quoteRequest.update({
              where: { id: body.id },
              data: { status: String(body.status || "IN_REVIEW") },
            });
            return jsonRes({ quote });
          }
        }
        if (method === "DELETE") {
          const entity = url.searchParams.get("entity");
          const id = url.searchParams.get("id");
          if (entity === "coupon" && id) {
            await prisma.coupon.delete({ where: { id } });
            return jsonRes({ ok: true });
          }
        }
      }

      if (pathname === "/api/admin/backup" && method === "GET") {
        if (admin.role !== "SUPER_ADMIN" && admin.role !== "ADMIN") {
          return jsonRes({ error: "Solo ADMIN o SUPER_ADMIN puede descargar respaldos." }, 403);
        }
        const [config, categories, brands, products, priceTiers, shippingZones, coupons, banners, orders, auditLogs] =
          await Promise.all([
            prisma.wholesaleConfig.findMany(),
            prisma.category.findMany(),
            prisma.brand.findMany(),
            prisma.product.findMany({ include: { categories: true } }),
            prisma.priceTier.findMany(),
            prisma.shippingZone.findMany(),
            prisma.coupon.findMany(),
            prisma.banner.findMany(),
            prisma.order.findMany({ include: { items: true, statusHistory: true } }),
            prisma.auditLog.findMany({ take: 500, orderBy: { createdAt: "desc" } }),
          ]);
        await logAudit({
          actor: admin,
          action: "DATABASE_BACKUP_EXPORT",
          entityType: "System",
          entityId: "backup",
          summary: `Respaldo completo exportado por ${admin.email}`,
        });
        return new Response(
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              exportedBy: admin.email,
              counts: { products: products.length, categories: categories.length, brands: brands.length, orders: orders.length },
              data: { config, categories, brands, products, priceTiers, shippingZones, coupons, banners, orders, auditLogs },
            },
            null,
            2
          ),
          {
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Content-Disposition": `attachment; filename="elturco-backup-${new Date().toISOString().slice(0, 10)}.json"`,
            },
          }
        );
      }
    }

    return jsonRes({ error: "Ruta API no encontrada." }, 404);
  } catch (err) {
    console.error("API Router error:", err);
    return jsonRes({ error: "Error interno del servidor." }, 500);
  }
}
