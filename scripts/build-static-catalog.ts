import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { prisma, ensureSqliteWal } from "../lib/prisma";
import { getCommercialVideoMeta } from "../lib/catalog-service";
import { CHILE_REGIONS } from "../lib/chile";

async function main() {
  const dbUrl = process.env.DATABASE_URL || "";
  const sqliteFile = path.resolve(process.cwd(), "prisma", "data", "elturco.db");
  const staticOutFile = path.resolve(process.cwd(), "data", "catalogo.json");
  if (!dbUrl.startsWith("postgres") && !fsSync.existsSync(sqliteFile) && fsSync.existsSync(staticOutFile)) {
    console.log("Sin SQLite local en entorno CI: conservando data/catalogo.json, sitemap.xml y robots.txt precompilados.");
    return;
  }
  await ensureSqliteWal();
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://elturco.cl";

  const [config, banners, categories, brands, products, promotions, shippingZones] = await Promise.all([
    prisma.wholesaleConfig.findUnique({ where: { id: "default" } }),
    prisma.banner.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { products: { where: { product: { status: "ACTIVE", isPurchasable: true } } } } } },
    }),
    prisma.brand.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { products: { where: { status: "ACTIVE", isPurchasable: true } } } } },
    }),
    prisma.product.findMany({
      where: { status: "ACTIVE", isPurchasable: true },
      orderBy: [{ isInStock: "desc" }, { isFeatured: "desc" }, { name: "asc" }],
      include: {
        brand: true,
        categories: { include: { category: true } },
        priceTiers: { where: { isActive: true }, orderBy: { minQty: "asc" } },
      },
    }),
    prisma.promotion.findMany({ where: { isActive: true }, include: { category: true, brand: true } }),
    prisma.shippingZone.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
  ]);

  const staticCatalog = {
    generatedAt: new Date().toISOString(),
    config,
    banners,
    commercialVideo: getCommercialVideoMeta(),
    promotions,
    shippingZones,
    regions: CHILE_REGIONS,
    categories: categories
      .filter((c) => c._count.products > 0)
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        iconName: c.iconName,
        count: c._count.products,
        promoDiscountPct: c.promoDiscountPct,
      })),
    brands: brands
      .filter((b) => b._count.products > 0)
      .map((b) => ({
        id: b.id,
        name: b.name,
        slug: b.slug,
        logoUrl: b.logoUrl || "",
        isFeatured: b.isFeatured,
        count: b._count.products,
      })),
    products: products.map((p) => ({
      id: p.id,
      sku: p.sku,
      slug: p.slug,
      name: p.name,
      brand: p.brand ? { name: p.brand.name, slug: p.brand.slug } : null,
      categories: p.categories.map((c) => ({
        category: { name: c.category.name, slug: c.category.slug, promoDiscountPct: c.category.promoDiscountPct },
      })),
      presentation: p.presentation,
      unitMeasure: p.unitMeasure,
      unitAmount: p.unitAmount,
      shortDescription: p.shortDescription,
      descriptionHtml: p.descriptionHtml,
      retailPrice: p.retailPrice,
      wholesalePrice: p.wholesalePrice,
      wholesaleMinQty: p.wholesaleMinQty,
      salePrice: p.salePrice,
      saleActive: p.saleActive,
      stockQty: p.stockQty,
      isInStock: p.isInStock,
      isFeatured: p.isFeatured,
      isNewArrival: p.isNewArrival,
      isBestSeller: p.isBestSeller,
      primaryImageUrl: p.primaryImageUrl,
      galleryJson: p.galleryJson,
      priceTiers: p.priceTiers,
    })),
  };

  await fs.writeFile(
    path.resolve(process.cwd(), "data", "catalogo.json"),
    JSON.stringify(staticCatalog),
    "utf8"
  );

  // Generate static sitemap.xml & robots.txt for CDN & search engines
  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/catalogo.html`,
    `${baseUrl}/para-tu-negocio.html`,
    `${baseUrl}/cotizacion.html`,
    `${baseUrl}/nosotros.html`,
    `${baseUrl}/contacto.html`,
    `${baseUrl}/terminos.html`,
    `${baseUrl}/privacidad.html`,
    ...staticCatalog.categories.map((c) => `${baseUrl}/catalogo.html?category=${encodeURIComponent(c.slug)}`),
    ...staticCatalog.products.map((p) => `${baseUrl}/producto.html?slug=${encodeURIComponent(p.slug)}`),
  ];

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.replace(/&/g, "&amp;")}</loc>
    <changefreq>daily</changefreq>
  </url>`
  )
  .join("\n")}
</urlset>
`;
  await fs.writeFile(path.resolve(process.cwd(), "sitemap.xml"), sitemapXml, "utf8");

  const robotsTxt = `User-agent: *
Allow: /
Disallow: /admin.html
Disallow: /admin
Disallow: /api/
Disallow: /.netlify/functions/
Sitemap: ${baseUrl}/sitemap.xml
`;
  await fs.writeFile(path.resolve(process.cwd(), "robots.txt"), robotsTxt, "utf8");

  console.log(`Catálogo estático generado: ${staticCatalog.products.length} productos activos en data/catalogo.json + sitemap.xml + robots.txt`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
