import fs from "node:fs/promises";
import path from "node:path";

const BASE_URL = "https://elturco.cl";
const OUTPUT_DIR = path.resolve(process.cwd(), "data", "raw");
const OUTPUT_FILE = path.join(OUTPUT_DIR, "elturco-snapshot.json");

const HEADERS = {
  "User-Agent": "ElTurco-Catalog-Audit/1.0 (+https://elturco.cl)",
  Accept: "application/json, text/html, application/xml;q=0.9",
};

async function fetchText(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      const text = await res.text();
      return { ok: res.ok, status: res.status, headers: res.headers, text };
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
}

async function fetchJson(url, retries = 2) {
  const res = await fetchText(url, retries);
  let json = null;
  try {
    json = JSON.parse(res.text);
  } catch {
    json = null;
  }
  return { ...res, json };
}

function extractXmlLocs(xml) {
  const locs = [];
  const regex = /<loc>([^<]+)<\/loc>/gi;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    locs.push(match[1].trim());
  }
  return locs;
}

function decodeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtml(String(html || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function parseJsonLd(html) {
  const blocks = [];
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    try {
      blocks.push(JSON.parse(match[1].trim()));
    } catch {
      // ignore malformed block
    }
  }
  return blocks;
}

function findProductSchema(blocks) {
  for (const block of blocks) {
    if (!block) continue;
    if (block["@type"] === "Product") return block;
    if (Array.isArray(block["@graph"])) {
      const found = block["@graph"].find(
        (node) => node && (node["@type"] === "Product" || (Array.isArray(node["@type"]) && node["@type"].includes("Product")))
      );
      if (found) return found;
    }
  }
  return null;
}

function parseProductHtml(url, html) {
  const h1Match = html.match(/<h1[^>]*class=["'][^"']*product_title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i);
  const skuMatch = html.match(/class=["']sku["'][^>]*>([\s\S]*?)<\/span>/i);
  const stockMatch = html.match(/<p[^>]*class=["'][^"']*stock[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  const ogImageMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i);
  const postedInMatch = html.match(/<span[^>]*class=["']posted_in["'][^>]*>([\s\S]*?)<\/span>/i);
  const shortDescMatch = html.match(/<div[^>]*class=["'][^"']*woocommerce-product-details__short-description[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const priceNoticeMatch = html.match(/Lleva\s+6[\s\S]{0,400}?(?:<\/div>|<\/p>)/i);
  const detalleMatch = html.match(/Detalle:\s*\$?([\d.]+)/i);
  const mayorMatch = html.match(/(?:Por\s+Mayor|Lleva\s+6\s+y\s+queda\s+a)[^$]*\$?([\d.]+)/i);
  const ahorroMatch = html.match(/ahorrar\s+\$?([\d.]+)/i);

  const jsonLd = findProductSchema(parseJsonLd(html));
  const slug = url.replace(/\/+$/, "").split("/").pop() || "";

  let rawCategories = [];
  if (postedInMatch) {
    const catRegex = /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = catRegex.exec(postedInMatch[1])) !== null) {
      rawCategories.push({ url: m[1], name: stripTags(m[2]) });
    }
  }

  return {
    url,
    slug,
    name: stripTags(h1Match?.[1]) || jsonLd?.name || "",
    sku: stripTags(skuMatch?.[1]) || jsonLd?.sku || "",
    stockText: stripTags(stockMatch?.[1]) || "",
    ogImage: ogImageMatch?.[1] || (Array.isArray(jsonLd?.image) ? jsonLd.image[0] : jsonLd?.image) || "",
    categories: rawCategories,
    shortDescriptionHtml: shortDescMatch?.[1]?.trim() || "",
    detalleTextPrice: detalleMatch ? Number(detalleMatch[1].replace(/\./g, "")) : null,
    mayorTextPrice: mayorMatch ? Number(mayorMatch[1].replace(/\./g, "")) : null,
    ahorroText: ahorroMatch ? Number(ahorroMatch[1].replace(/\./g, "")) : null,
    wholesaleNotice: stripTags(priceNoticeMatch?.[0] || ""),
    schemaOfferPrice: jsonLd?.offers?.[0]?.price ?? jsonLd?.offers?.price ?? null,
    schemaAvailability: jsonLd?.offers?.[0]?.availability ?? jsonLd?.offers?.availability ?? null,
  };
}

async function fetchPaginatedJson(endpointPath) {
  const all = [];
  let page = 1;
  let total = null;
  let totalPages = null;

  while (true) {
    const sep = endpointPath.includes("?") ? "&" : "?";
    const url = `${BASE_URL}${endpointPath}${sep}per_page=100&page=${page}`;
    const res = await fetchJson(url);
    if (!res.ok) {
      console.log(`  [${endpointPath}] page=${page} HTTP ${res.status}`);
      break;
    }
    if (total === null) {
      total = Number(res.headers.get("x-wp-total") || 0) || null;
      totalPages = Number(res.headers.get("x-wp-totalpages") || 0) || null;
    }
    if (!Array.isArray(res.json) || res.json.length === 0) break;
    all.push(...res.json);
    console.log(`  [${endpointPath}] page=${page}/${totalPages ?? "?"} fetched ${res.json.length} (accumulated ${all.length})`);
    if (totalPages && page >= totalPages) break;
    if (res.json.length < 100 && !totalPages) break;
    page += 1;
  }

  return { items: all, totalHeader: total, totalPagesHeader: totalPages };
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current], current);
      await new Promise((r) => setTimeout(r, 80));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

async function main() {
  console.log("1. Fetching wp-sitemap.xml...");
  const rootSitemap = await fetchText(`${BASE_URL}/wp-sitemap.xml`);
  const subSitemaps = rootSitemap.ok ? extractXmlLocs(rootSitemap.text) : [];
  const productSitemaps = subSitemaps.filter((u) => u.includes("posts-product"));
  const catSitemaps = subSitemaps.filter((u) => u.includes("product_cat"));
  const brandSitemaps = subSitemaps.filter((u) => u.includes("product_brand"));

  const sitemapProducts = [];
  for (const sm of productSitemaps) {
    const res = await fetchText(sm);
    if (res.ok) sitemapProducts.push(...extractXmlLocs(res.text));
  }
  const sitemapCategories = [];
  for (const sm of catSitemaps) {
    const res = await fetchText(sm);
    if (res.ok) sitemapCategories.push(...extractXmlLocs(res.text));
  }
  const sitemapBrands = [];
  for (const sm of brandSitemaps) {
    const res = await fetchText(sm);
    if (res.ok) sitemapBrands.push(...extractXmlLocs(res.text));
  }

  console.log(`Sitemap counts: products=${sitemapProducts.length}, categories=${sitemapCategories.length}, brands=${sitemapBrands.length}`);

  console.log("2. Fetching WooCommerce Store API categories...");
  const storeCategories = await fetchPaginatedJson("/wp-json/wc/store/v1/products/categories");

  console.log("3. Fetching WooCommerce Store API products...");
  const storeProducts = await fetchPaginatedJson("/wp-json/wc/store/v1/products");

  console.log("4. Checking WP v2 product endpoint (public metadata)...");
  const wpProducts = await fetchPaginatedJson("/wp-json/wp/v2/product");

  const storeBySlug = new Map();
  for (const p of storeProducts.items) {
    if (p.slug) storeBySlug.set(p.slug.toLowerCase(), p);
    if (p.permalink) {
      const s = p.permalink.replace(/\/+$/, "").split("/").pop()?.toLowerCase();
      if (s) storeBySlug.set(s, p);
    }
  }

  const missingSitemapUrls = sitemapProducts.filter((url) => {
    const slug = url.replace(/\/+$/, "").split("/").pop()?.toLowerCase();
    return slug && !storeBySlug.has(slug);
  });

  console.log(`Store API products: ${storeProducts.items.length}; Missing from Store API vs Sitemap: ${missingSitemapUrls.length}`);

  let missingProductDetails = [];
  if (missingSitemapUrls.length > 0) {
    console.log(`5. Fetching public HTML for ${missingSitemapUrls.length} sitemap products not in Store API...`);
    missingProductDetails = await runPool(missingSitemapUrls, 4, async (url) => {
      try {
        const res = await fetchText(url);
        if (!res.ok) return { url, status: res.status, error: `HTTP ${res.status}` };
        return { status: res.status, ...parseProductHtml(url, res.text) };
      } catch (err) {
        return { url, error: err.message };
      }
    });
  }

  console.log("6. Fetching calibration product pages & homepage metadata...");
  const calibrationUrls = [
    `${BASE_URL}/product/ariel-capsulas-pods/`,
    `${BASE_URL}/product/briks-detergente-matic/`,
    `${BASE_URL}/product/d-quix-lavaloza-200ml/`,
  ];
  const calibrationSamples = [];
  for (const url of calibrationUrls) {
    try {
      const res = await fetchText(url);
      if (res.ok) calibrationSamples.push(parseProductHtml(url, res.text));
    } catch (err) {
      calibrationSamples.push({ url, error: err.message });
    }
  }

  const homeRes = await fetchText(`${BASE_URL}/`);
  const homeImgs = [];
  if (homeRes.ok) {
    const imgRegex = /https:\/\/elturco\.cl\/wp-content\/uploads\/[^"'\s)>]+/gi;
    const seen = new Set();
    let m;
    while ((m = imgRegex.exec(homeRes.text)) !== null) {
      if (!seen.has(m[0])) {
        seen.add(m[0]);
        homeImgs.push(m[0]);
      }
    }
  }

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const snapshot = {
    meta: {
      fetchedAt: new Date().toISOString(),
      source: BASE_URL,
      sitemapProductCount: sitemapProducts.length,
      sitemapCategoryCount: sitemapCategories.length,
      sitemapBrandCount: sitemapBrands.length,
      storeApiCategoryCount: storeCategories.items.length,
      storeApiProductCount: storeProducts.items.length,
      storeApiTotalHeader: storeProducts.totalHeader,
      storeApiTotalPagesHeader: storeProducts.totalPagesHeader,
      wpV2ProductCount: wpProducts.items.length,
      missingFromStoreApiCount: missingSitemapUrls.length,
    },
    sitemap: {
      products: sitemapProducts,
      categories: sitemapCategories,
      brands: sitemapBrands,
    },
    storeCategories: storeCategories.items,
    storeProducts: storeProducts.items,
    wpProducts: wpProducts.items,
    missingProductDetails,
    calibrationSamples,
    homepageUploadUrls: homeImgs,
  };

  await fs.writeFile(OUTPUT_FILE, JSON.stringify(snapshot, null, 2), "utf8");
  console.log(`Saved snapshot to ${OUTPUT_FILE}`);
  console.log("Summary:", JSON.stringify(snapshot.meta, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
