import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3099";
const prisma = new PrismaClient();

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }
  absorb(res) {
    const setCookies = typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie")]
        : [];
    for (const raw of setCookies) {
      if (!raw) continue;
      const [pair] = raw.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) {
        const name = pair.slice(0, eq).trim();
        const val = pair.slice(eq + 1).trim();
        if (val === "" || raw.toLowerCase().includes("max-age=0")) {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, val);
        }
      }
    }
  }
  header() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function req(jar, path, init = {}) {
  const headers = { ...(init.headers || {}) };
  const cookieHeader = jar.header();
  if (cookieHeader) headers.cookie = cookieHeader;
  const res = await fetch(`${BASE}${path}`, {
    redirect: "manual",
    ...init,
    headers,
  });
  jar.absorb(res);
  return res;
}

export async function runE2E() {
  console.log(`Running E2E verification against ${BASE}...`);
  const jar = new CookieJar();

  const staticPages = [
    "/",
    "/index.html",
    "/catalogo.html",
    "/catalogo",
    "/producto.html?slug=ariel-capsulas-pods",
    "/producto",
    "/checkout.html",
    "/checkout",
    "/para-tu-negocio.html",
    "/para-tu-negocio",
    "/cotizacion.html",
    "/cotizacion",
    "/cliente.html",
    "/cliente",
    "/seguimiento.html",
    "/seguimiento",
    "/comparar.html",
    "/admin.html",
    "/nosotros.html",
    "/contacto.html",
    "/terminos.html",
    "/privacidad.html",
    "/styles.css",
    "/app.js",
    "/js/store-core.js",
    "/assets/banners/turco-omo-diluir.jpeg",
    "/assets/banners/turco-confort.jpeg",
    "/assets/video/omo-diluir-3-pasos.mp4",
    "/assets/video/omo-diluir-3-pasos-poster.webp",
    "/assets/brand/elturco-logo-original.png",
    "/assets/products/ariel-capsulas-pods-152-45f851.jpg",
    "/api/catalog/export?format=xlsx",
    "/data/catalogo.json",
    "/sitemap.xml",
    "/robots.txt",
  ];
  for (const p of staticPages) {
    const r = await req(jar, p);
    assert.equal(r.status, 200, `Expected HTTP 200 for ${p}, got ${r.status}`);
  }
  console.log(`✓ ${staticPages.length} HTML pages, assets, JSON catalog & SEO files returned HTTP 200`);

  const redirects = [
    ["/shop", "/catalogo.html"],
    ["/about-us", "/nosotros.html"],
    ["/cart", "/checkout.html"],
    ["/product/ariel-capsulas-pods", "/producto.html?slug=ariel-capsulas-pods"],
    ["/product-category/detergente", "/catalogo.html?category=detergente"],
  ];
  for (const [from, to] of redirects) {
    const r = await req(jar, from);
    assert.equal(r.status, 301, `Expected 301 for ${from}, got ${r.status}`);
    assert.equal(r.headers.get("location"), to);
  }
  console.log("✓ Legacy WooCommerce 301 redirects verified");

  // Payment capabilities & Netlify payments function check
  const payCapRes = await req(jar, "/api/payments/capabilities");
  assert.equal(payCapRes.status, 200);
  const payCap = await payCapRes.json();
  assert.ok(payCap.methods.some((m) => m.id === "WEBPAY_SANDBOX"));
  assert.ok(payCap.methods.some((m) => m.id === "GETNET_SANDBOX"));

  const fnPayRes = await req(jar, "/.netlify/functions/payments");
  assert.equal(fnPayRes.status, 200);
  console.log("✓ Payment gateway capabilities & Netlify Payments endpoint verified");

  // Unauthenticated admin security gates
  for (const ep of ["/api/admin/dashboard", "/api/admin/export", "/api/admin/backup", "/api/admin/orders"]) {
    const r = await req(jar, ep);
    assert.equal(r.status, 403, `Expected 403 on ${ep}, got ${r.status}`);
  }
  console.log("✓ Unauthenticated Admin API endpoints locked down (HTTP 403)");

  // Accent-insensitive & live search check
  const suggestRes = await req(jar, "/api/products/suggest?q=panal");
  assert.equal(suggestRes.status, 200);
  const suggestJson = await suggestRes.json();
  assert.ok(suggestJson.products.length > 0, "Accent-insensitive search should match products");

  const arielRes = await req(jar, "/api/products/suggest?q=ariel");
  const arielJson = await arielRes.json();
  const ariel = arielJson.products.find((p) => p.sku === "T010026");
  assert.ok(ariel, "Found Ariel SKU T010026");
  console.log("✓ Live & accent-insensitive search verified");

  // Cart + wholesale rule + coupon + shipping quote
  const add2 = await (
    await req(jar, "/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", productId: ariel.id, quantity: 2 }),
    })
  ).json();
  assert.equal(add2.summary.subtotal, 16487 * 2);

  const upd6 = await (
    await req(jar, "/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "updateQty", productId: ariel.id, quantity: 6 }),
    })
  ).json();
  assert.equal(upd6.summary.subtotal, 14590 * 6);
  assert.equal(upd6.summary.wholesaleSavings, (16487 - 14590) * 6);

  const coup = await (
    await req(jar, "/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "applyCoupon", code: "ALMACEN5" }),
    })
  ).json();
  assert.ok(coup.summary.couponDiscount > 0);

  const ship = await (
    await req(jar, "/api/shipping/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deliveryMethod: "DISPATCH", regionCode: "RM", comuna: "Conchalí" }),
    })
  ).json();
  assert.equal(ship.quote.eligible, true);
  assert.equal(ship.quote.cost, 2500);
  console.log("✓ Cart, wholesale calculation, coupon & Conchalí shipping verified");

  // Register + Factura Checkout + Tracking + Reorder
  const testEmail = `e2e_${Date.now()}@elturco-test.cl`;
  const regRes = await req(jar, "/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: testEmail,
      password: "PasswordSegura2027",
      firstName: "Prueba",
      lastName: "Integracion",
      phone: "+56 9 5555 4444",
      rut: "16.458.921-8",
      requestWholesale: false,
    }),
  });
  assert.equal(regRes.status, 201);

  const chkRes = await req(jar, "/api/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerFirstName: "Prueba",
      customerLastName: "Integracion",
      customerEmail: testEmail,
      customerPhone: "+56 9 5555 4444",
      customerRut: "16.458.921-8",
      documentType: "FACTURA",
      businessName: "Minimarket Prueba SpA",
      businessGiro: "Comercio al por menor",
      deliveryMethod: "DISPATCH",
      regionCode: "RM",
      comuna: "Conchalí",
      streetAddress: "Nueva Central 100",
      deliveryReference: "Portón verde",
      paymentMethod: "WEBPAY_SANDBOX",
      notes: "Test E2E",
    }),
  });
  assert.equal(chkRes.status, 201);
  const chkJson = await chkRes.json();
  const orderNumber = chkJson.order.orderNumber;
  assert.equal(chkJson.order.documentType, "FACTURA");
  assert.equal(chkJson.payment.paymentStatus, "SANDBOX_AUTHORIZED");

  const trackRes = await req(jar, `/api/orders/${encodeURIComponent(orderNumber)}`);
  assert.equal(trackRes.status, 200);

  const reorderRes = await req(jar, `/api/orders/${encodeURIComponent(orderNumber)}/reorder`, { method: "POST" });
  assert.equal(reorderRes.status, 200);
  console.log(`✓ Registration, Factura Checkout (${orderNumber}), Tracking & Reorder verified`);

  // Admin lifecycle + Excel + Backup
  const adminJar = new CookieJar();
  const adminLogin = await req(adminJar, "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin@elturco.cl", password: "ElTurcoAdmin2027!" }),
  });
  assert.equal(adminLogin.status, 200);

  const dash = await (await req(adminJar, "/api/admin/dashboard")).json();
  assert.equal(dash.kpis.totalProducts, 730);

  const updOrd = await req(adminJar, `/api/admin/orders/${chkJson.order.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderStatus: "PREPARING", note: "Preparando en bodega E2E" }),
  });
  assert.equal(updOrd.status, 200);

  const exp = await req(adminJar, "/api/admin/export?format=xlsx");
  assert.equal(exp.status, 200);

  const bkp = await req(adminJar, "/api/admin/backup");
  assert.equal(bkp.status, 200);
  console.log("✓ Admin RBAC Dashboard, Order Lifecycle, Excel Export & Backup verified");

  // Clean synthetic test data
  await prisma.order.deleteMany({ where: { orderNumber } });
  await prisma.user.deleteMany({ where: { email: testEmail } });
  await prisma.product.update({ where: { sku: "T010026" }, data: { stockQty: 118, isInStock: true, salesCount: 0 } });
  await prisma.coupon.updateMany({ where: { code: "ALMACEN5" }, data: { usedCount: 0 } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ entityId: chkJson.order.id }, { summary: { contains: testEmail } }] } });
  await prisma.$disconnect();
  console.log("✓ Test state cleaned up; real catalog inventory restored\nALL E2E CHECKS PASSED!");
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  runE2E().catch((err) => {
    console.error("E2E FAILURE:", err);
    process.exit(1);
  });
}
