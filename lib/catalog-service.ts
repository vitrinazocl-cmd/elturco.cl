import fsSync from "node:fs";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { prisma, ensureSqliteWal } from "./prisma";
import { normalizeSearchText } from "./format";

export function getCommercialVideoMeta() {
  const campaignHeroAbs = path.resolve(process.cwd(), "assets", "video", "el-turco-comercial-hero.mp4");
  if (fsSync.existsSync(campaignHeroAbs)) {
    const posterAbs = path.resolve(process.cwd(), "assets", "video", "el-turco-comercial-poster.jpg");
    const masterAbs = path.resolve(process.cwd(), "assets", "video", "el-turco-comercial-4k.mp4");
    return {
      src: "/assets/video/el-turco-comercial-hero.mp4",
      poster: fsSync.existsSync(posterAbs) ? "/assets/video/el-turco-comercial-poster.jpg" : undefined,
      master4k: fsSync.existsSync(masterAbs) ? "/assets/video/el-turco-comercial-4k.mp4" : undefined,
    };
  }

  const omoHeroAbs = path.resolve(process.cwd(), "assets", "video", "omo-diluir-3-pasos.mp4");
  if (fsSync.existsSync(omoHeroAbs)) {
    const omoPosterAbs = path.resolve(process.cwd(), "assets", "video", "omo-diluir-3-pasos-poster.webp");
    return {
      src: "/assets/video/omo-diluir-3-pasos.mp4",
      poster: fsSync.existsSync(omoPosterAbs) ? "/assets/video/omo-diluir-3-pasos-poster.webp" : undefined,
    };
  }

  return null;
}

export interface CatalogQueryParams {
  q?: string;
  category?: string;
  brand?: string;
  inStockOnly?: boolean;
  onlyPromos?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort?: "featured" | "price_asc" | "price_desc" | "name_asc" | "newest" | "bestseller";
  page?: number;
  pageSize?: number;
  includeReviewItems?: boolean;
}

export async function getStorefrontConfig() {
  await ensureSqliteWal();
  const cfg = await prisma.wholesaleConfig.findUnique({ where: { id: "default" } });
  return (
    cfg ?? {
      id: "default",
      storeName: "Distribuidora El Turco",
      tagline: "Todo lo que necesitas para tu negocio, en un solo lugar.",
      address: "Nueva Central 4431, Conchalí, Región Metropolitana, Chile",
      phone: "+56 9 4857 7913",
      whatsappNumber: "56948577913",
      email: "ventas@elturco.cl",
      topAnnouncement: "Lleva 6+ del mismo producto o supera $60.000 y accede a precio mayorista",
      defaultMinQty: 6,
      defaultCartThreshold: 60000,
      retailMarkupPct: 13,
      freeShippingThreshold: 150000,
      minDispatchAmount: 25000,
      pickupEnabled: true,
      guestCheckoutEnabled: true,
    }
  );
}

export function buildSearchWhere(rawQuery: string): Prisma.ProductWhereInput[] {
  const tokens = rawQuery
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  return tokens.map((token) => ({
    OR: [
      { name: { contains: token } },
      { sku: { contains: token } },
      { presentation: { contains: token } },
      { brand: { name: { contains: token } } },
      { categories: { some: { category: { name: { contains: token } } } } },
    ],
  }));
}

export async function queryCatalogProducts(params: CatalogQueryParams) {
  await ensureSqliteWal();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(60, Math.max(1, params.pageSize ?? 24));

  const andConditions: Prisma.ProductWhereInput[] = [];
  if (!params.includeReviewItems) andConditions.push({ status: "ACTIVE", isPurchasable: true });
  if (params.q && params.q.trim()) andConditions.push(...buildSearchWhere(params.q));
  if (params.category && params.category !== "all") {
    andConditions.push({ categories: { some: { category: { slug: params.category } } } });
  }
  if (params.brand && params.brand !== "all") {
    andConditions.push({ brand: { slug: params.brand } });
  }
  if (params.inStockOnly) andConditions.push({ isInStock: true, stockQty: { gt: 0 } });
  if (params.onlyPromos) {
    andConditions.push({
      OR: [
        { saleActive: true },
        { priceTiers: { some: { isActive: true } } },
        { categories: { some: { category: { promoDiscountPct: { gt: 0 } } } } },
      ],
    });
  }
  if (typeof params.minPrice === "number" && params.minPrice > 0) {
    andConditions.push({ wholesalePrice: { gte: params.minPrice } });
  }
  if (typeof params.maxPrice === "number" && params.maxPrice > 0) {
    andConditions.push({ wholesalePrice: { lte: params.maxPrice } });
  }

  const where: Prisma.ProductWhereInput = andConditions.length > 0 ? { AND: andConditions } : {};

  let orderBy: Prisma.ProductOrderByWithRelationInput[] = [
    { isInStock: "desc" },
    { isFeatured: "desc" },
    { name: "asc" },
  ];
  switch (params.sort) {
    case "price_asc":
      orderBy = [{ isInStock: "desc" }, { wholesalePrice: "asc" }];
      break;
    case "price_desc":
      orderBy = [{ isInStock: "desc" }, { wholesalePrice: "desc" }];
      break;
    case "name_asc":
      orderBy = [{ name: "asc" }];
      break;
    case "newest":
      orderBy = [{ isInStock: "desc" }, { isNewArrival: "desc" }, { createdAt: "desc" }];
      break;
    case "bestseller":
      orderBy = [{ isInStock: "desc" }, { isBestSeller: "desc" }, { salesCount: "desc" }];
      break;
  }

  const includeRel = {
    brand: true,
    categories: { include: { category: true } },
    priceTiers: { where: { isActive: true }, orderBy: { minQty: "asc" as const } },
  };

  const [totalCount, items] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: includeRel,
    }),
  ]);

  let finalItems = items;
  let finalTotal = totalCount;
  let usedFuzzyFallback = false;

  // Accent-insensitive & typo-tolerant fallback across active products when SQL returns 0
  if (totalCount === 0 && params.q && params.q.trim().length >= 2) {
    const normQueryTokens = normalizeSearchText(params.q)
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const allActive = await prisma.product.findMany({
      where: {
        ...(!params.includeReviewItems ? { status: "ACTIVE", isPurchasable: true } : {}),
        ...(params.inStockOnly ? { isInStock: true, stockQty: { gt: 0 } } : {}),
        ...(params.category && params.category !== "all"
          ? { categories: { some: { category: { slug: params.category } } } }
          : {}),
        ...(params.brand && params.brand !== "all" ? { brand: { slug: params.brand } } : {}),
      },
      orderBy,
      include: includeRel,
    });

    const accentMatched = allActive.filter((p) => {
      const hay = normalizeSearchText(
        `${p.name} ${p.sku} ${p.presentation} ${p.brand?.name || ""} ${p.categories.map((c) => c.category.name).join(" ")}`
      );
      return normQueryTokens.every((t) => hay.includes(t) || (t.length >= 4 && hay.includes(t.slice(0, -1))));
    });

    if (accentMatched.length > 0) {
      finalTotal = accentMatched.length;
      finalItems = accentMatched.slice((page - 1) * pageSize, page * pageSize);
      usedFuzzyFallback = true;
    }
  }

  return {
    items: finalItems.map(toProductCardSummary),
    totalCount: finalTotal,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(finalTotal / pageSize)),
    usedFuzzyFallback,
  };
}

export interface ProductCardSource {
  id: string;
  sku: string;
  slug: string;
  name: string;
  presentation: string;
  unitMeasure?: string | null;
  unitAmount?: number | null;
  shortDescription?: string | null;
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
  primaryImageUrl?: string | null;
  brand?: { name: string; slug: string } | null;
  categories?: Array<{ category: { name: string; slug: string; promoDiscountPct?: number } }>;
  priceTiers?: Array<{ minQty: number; unitPrice: number }>;
}

export function toProductCardSummary(p: ProductCardSource) {
  return {
    id: p.id,
    sku: p.sku,
    slug: p.slug,
    name: p.name,
    presentation: p.presentation,
    unitMeasure: p.unitMeasure ?? undefined,
    unitAmount: p.unitAmount ?? undefined,
    shortDescription: p.shortDescription ?? undefined,
    retailPrice: p.retailPrice,
    wholesalePrice: p.wholesalePrice,
    wholesaleMinQty: p.wholesaleMinQty,
    salePrice: p.salePrice ?? undefined,
    saleActive: Boolean(p.saleActive),
    stockQty: p.stockQty,
    isInStock: p.isInStock,
    isFeatured: Boolean(p.isFeatured),
    isNewArrival: Boolean(p.isNewArrival),
    isBestSeller: Boolean(p.isBestSeller),
    primaryImageUrl: p.primaryImageUrl ?? undefined,
    brand: p.brand ? { name: p.brand.name, slug: p.brand.slug } : null,
    categories: (p.categories || []).map((c) => ({
      category: {
        name: c.category.name,
        slug: c.category.slug,
        promoDiscountPct: c.category.promoDiscountPct ?? 0,
      },
    })),
    priceTiers: (p.priceTiers || []).map((t) => ({
      minQty: t.minQty,
      unitPrice: t.unitPrice,
    })),
  };
}

export async function getProductDetailBySlug(slug: string) {
  await ensureSqliteWal();
  const product = await prisma.product.findUnique({
    where: { slug },
    include: {
      brand: true,
      categories: { include: { category: true } },
      priceTiers: { where: { isActive: true }, orderBy: { minQty: "asc" } },
    },
  });

  if (!product) return null;

  const categoryIds = product.categories.map((c) => c.categoryId);
  const related = await prisma.product.findMany({
    where: {
      id: { not: product.id },
      status: "ACTIVE",
      isPurchasable: true,
      isInStock: true,
      OR: [
        ...(categoryIds.length > 0
          ? [{ categories: { some: { categoryId: { in: categoryIds } } } }]
          : []),
        ...(product.brandId ? [{ brandId: product.brandId }] : []),
      ],
    },
    take: 8,
    orderBy: [{ isFeatured: "desc" }, { salesCount: "desc" }],
    include: {
      brand: true,
      categories: { include: { category: true } },
      priceTiers: { where: { isActive: true }, orderBy: { minQty: "asc" } },
    },
  });

  return { product, related };
}

export async function getCatalogFacets() {
  await ensureSqliteWal();
  const [categories, brands] = await Promise.all([
    prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: {
          select: {
            products: { where: { product: { status: "ACTIVE", isPurchasable: true } } },
          },
        },
      },
    }),
    prisma.brand.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: {
            products: { where: { status: "ACTIVE", isPurchasable: true } },
          },
        },
      },
    }),
  ]);

  return {
    categories: categories.filter((c) => c._count.products > 0),
    brands: brands.filter((b) => b._count.products > 0),
  };
}

export async function getHomeStorefrontData() {
  await ensureSqliteWal();
  const includeRel = {
    brand: true,
    categories: { include: { category: true } },
    priceTiers: { where: { isActive: true }, orderBy: { minQty: "asc" as const } },
  };

  const [config, banners, facets, featured, newArrivals, bestSellers, wholesaleDeals, promotions] =
    await Promise.all([
      getStorefrontConfig(),
      prisma.banner.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
      getCatalogFacets(),
      prisma.product.findMany({
        where: { status: "ACTIVE", isPurchasable: true, isInStock: true, isFeatured: true },
        take: 8,
        orderBy: { updatedAt: "desc" },
        include: includeRel,
      }),
      prisma.product.findMany({
        where: { status: "ACTIVE", isPurchasable: true, isInStock: true, isNewArrival: true },
        take: 8,
        orderBy: { createdAt: "desc" },
        include: includeRel,
      }),
      prisma.product.findMany({
        where: { status: "ACTIVE", isPurchasable: true, isInStock: true },
        take: 8,
        orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }, { wholesalePrice: "desc" }],
        include: includeRel,
      }),
      prisma.product.findMany({
        where: { status: "ACTIVE", isPurchasable: true, isInStock: true },
        take: 8,
        orderBy: [{ priceTiers: { _count: "desc" } }, { retailPrice: "desc" }],
        include: includeRel,
      }),
      prisma.promotion.findMany({
        where: { isActive: true },
        include: { category: true, brand: true },
        take: 6,
      }),
    ]);

  return {
    config,
    banners,
    commercialVideo: getCommercialVideoMeta(),
    categories: facets.categories,
    allCategories: facets.categories,
    featuredBrands: facets.brands.filter((b) => b.isFeatured).slice(0, 12),
    allBrands: facets.brands,
    featured: featured.map(toProductCardSummary),
    newArrivals: newArrivals.map(toProductCardSummary),
    bestSellers: bestSellers.map(toProductCardSummary),
    wholesaleDeals: wholesaleDeals.map(toProductCardSummary),
    promotions,
  };
}
