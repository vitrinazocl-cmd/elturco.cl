import fs from "node:fs/promises";
import path from "node:path";
import { prisma, ensureSqliteWal } from "../lib/prisma";
import { hashPassword } from "../lib/auth";
import { importWooSnapshot, type WooSnapshotPayload } from "../lib/importer";

async function main() {
  await ensureSqliteWal();

  // 1. Wholesale global configuration (matching real verified El Turco rules)
  await prisma.wholesaleConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      storeName: "Distribuidora El Turco",
      tagline: "Todo lo que necesitas para tu negocio, en un solo lugar.",
      address: "Nueva Central 4431, Conchalí, Región Metropolitana, Chile",
      phone: "+56 9 4857 7913",
      whatsappNumber: "56948577913",
      email: "ventas@elturco.cl",
      topAnnouncement: "Lleva 6+ del mismo producto o supera $60.000 y accede a precio mayorista en todo tu pedido",
      defaultMinQty: 6,
      defaultCartThreshold: 60000,
      retailMarkupPct: 13,
      freeShippingThreshold: 150000,
      minDispatchAmount: 25000,
      pickupEnabled: true,
      guestCheckoutEnabled: true,
    },
  });

  // 2. Import complete 730-product real catalog snapshot
  const snapshotPath = path.resolve(process.cwd(), "data", "raw", "elturco-snapshot.json");
  const raw = await fs.readFile(snapshotPath, "utf8");
  const snapshot = JSON.parse(raw) as WooSnapshotPayload;
  const report = await importWooSnapshot(snapshot, {
    actorEmail: "seed",
    markupPct: 13,
    defaultMinQty: 6,
  });
  console.log(`Catálogo sembrado: ${report.importedTotalProducts} productos (${report.activeCount} activos, ${report.quarantinedReviewCount} en revisión).`);

  // 3. Seed real Chile shipping zones (configurable in Admin)
  const zones = [
    { code: "RM_CONCHALI_NORTE", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "Conchalí", baseCost: 2500, perKgCost: 0, perLiterCost: 0, freeAbove: 100000, minOrderAmount: 20000, estimatedDays: "Mismo día / 24 hrs hábiles", sortOrder: 1 },
    { code: "RM_RECOLETA", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "Recoleta", baseCost: 2990, perKgCost: 0, perLiterCost: 0, freeAbove: 120000, minOrderAmount: 25000, estimatedDays: "24 hrs hábiles", sortOrder: 2 },
    { code: "RM_INDEPENDENCIA", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "Independencia", baseCost: 2990, perKgCost: 0, perLiterCost: 0, freeAbove: 120000, minOrderAmount: 25000, estimatedDays: "24 hrs hábiles", sortOrder: 3 },
    { code: "RM_QUILICURA", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "Quilicura", baseCost: 3490, perKgCost: 0, perLiterCost: 0, freeAbove: 130000, minOrderAmount: 25000, estimatedDays: "24 hrs hábiles", sortOrder: 4 },
    { code: "RM_HUECHURABA", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "Huechuraba", baseCost: 3490, perKgCost: 0, perLiterCost: 0, freeAbove: 130000, minOrderAmount: 25000, estimatedDays: "24 hrs hábiles", sortOrder: 5 },
    { code: "RM_SANTIAGO_CENTRO", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "Santiago", baseCost: 3990, perKgCost: 0, perLiterCost: 0, freeAbove: 150000, minOrderAmount: 25000, estimatedDays: "24 a 48 hrs hábiles", sortOrder: 6 },
    { code: "RM_MAIPU", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "Maipú", baseCost: 4490, perKgCost: 0, perLiterCost: 0, freeAbove: 150000, minOrderAmount: 30000, estimatedDays: "24 a 48 hrs hábiles", sortOrder: 7 },
    { code: "RM_PUENTE_ALTO", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "Puente Alto", baseCost: 4990, perKgCost: 0, perLiterCost: 0, freeAbove: 160000, minOrderAmount: 30000, estimatedDays: "24 a 48 hrs hábiles", sortOrder: 8 },
    { code: "RM_GENERAL", regionCode: "RM", regionName: "Región Metropolitana de Santiago", comuna: "", baseCost: 4490, perKgCost: 50, perLiterCost: 0, freeAbove: 150000, minOrderAmount: 25000, estimatedDays: "24 a 48 hrs hábiles", sortOrder: 20 },
    { code: "VS_GENERAL", regionCode: "VS", regionName: "Valparaíso", comuna: "", baseCost: 7990, perKgCost: 150, perLiterCost: 0, freeAbove: 280000, minOrderAmount: 45000, estimatedDays: "2 a 4 días hábiles", sortOrder: 30 },
    { code: "LI_GENERAL", regionCode: "LI", regionName: "O'Higgins", comuna: "", baseCost: 7990, perKgCost: 150, perLiterCost: 0, freeAbove: 280000, minOrderAmount: 45000, estimatedDays: "2 a 4 días hábiles", sortOrder: 31 },
    { code: "REGIONES_GENERAL", regionCode: "CL", regionName: "Otras Regiones de Chile (por encomienda/transporte)", comuna: "", baseCost: 9990, perKgCost: 220, perLiterCost: 0, freeAbove: 350000, minOrderAmount: 50000, estimatedDays: "3 a 6 días hábiles", sortOrder: 99 },
  ];
  for (const z of zones) {
    await prisma.shippingZone.upsert({
      where: { code: z.code },
      update: z,
      create: z,
    });
  }

  // 4. Seed configurable banners (using real verified copy & assets from elturco.cl)
  const bannersCount = await prisma.banner.count();
  if (bannersCount === 0) {
    await prisma.banner.createMany({
      data: [
        {
          title: "TODO LO QUE NECESITAS PARA TU NEGOCIO, EN UN SOLO LUGAR.",
          subtitle: "Abastece tu almacén, minimarket, empresa u hogar desde nuestra Mega Bodega en Conchalí. Precio mayorista automático desde 6 unidades o pedidos desde $60.000.",
          badgeText: "DISTRIBUIDORA MAYORISTA Y DETALLE · CONCHALÍ",
          ctaText: "Comprar ahora",
          ctaHref: "/catalogo",
          secondaryCtaText: "Comprar al por mayor",
          secondaryCtaHref: "/para-tu-negocio",
          imageUrl: "https://elturco.cl/wp-content/uploads/2026/10/Diseno-sin-titulo-60.png",
          placement: "HERO",
          themeColor: "navy",
          sortOrder: 1,
          isActive: true,
        },
        {
          title: "DETERGENTES Y ASEO DE ALTA ROTACIÓN PARA TU ALMACÉN",
          subtitle: "Omo, Ariel, Quix, Poett, Lysoform y Confort con disponibilidad verificada y despacho a todo Santiago y regiones.",
          badgeText: "ABASTECE TU NEGOCIO",
          ctaText: "Ver Detergentes",
          ctaHref: "/categoria/detergente",
          secondaryCtaText: "Compra rápida B2B",
          secondaryCtaHref: "/para-tu-negocio",
          imageUrl: "https://elturco.cl/wp-content/uploads/2026/10/imagen_2026-10-07_214822558.png",
          placement: "HERO",
          themeColor: "cyan",
          sortOrder: 2,
          isActive: true,
        },
      ],
    });
  }

  // 5. Seed example wholesale coupon & price tiers on top anchor SKU (Ariels / Omo / Quix)
  await prisma.coupon.upsert({
    where: { code: "ALMACEN5" },
    update: {},
    create: {
      code: "ALMACEN5",
      description: "5% de descuento adicional para pedidos mayoristas sobre $80.000",
      discountType: "PERCENT",
      discountValue: 5,
      minOrderAmount: 80000,
      onlyWholesale: true,
      isActive: true,
    },
  });

  // Add multi-tier wholesale scale on top featured products so volume scales are demonstrable
  const ariel = await prisma.product.findUnique({ where: { sku: "T010026" } });
  if (ariel) {
    await prisma.priceTier.upsert({
      where: { productId_minQty: { productId: ariel.id, minQty: 6 } },
      update: {},
      create: { productId: ariel.id, minQty: 6, unitPrice: ariel.wholesalePrice, label: "Mayorista 6+ un.", isActive: true },
    });
    await prisma.priceTier.upsert({
      where: { productId_minQty: { productId: ariel.id, minQty: 12 } },
      update: {},
      create: { productId: ariel.id, minQty: 12, unitPrice: Math.round(ariel.wholesalePrice * 0.96), label: "Caja 12+ un. (-4%)", isActive: true },
    });
  }

  // 6. Seed functional Admin, Merchant, and Retail accounts with real hashed passwords
  const adminHash = await hashPassword("ElTurcoAdmin2027!");
  const merchantHash = await hashPassword("Almacen2027!");
  const customerHash = await hashPassword("Cliente2027!");

  await prisma.user.upsert({
    where: { email: "admin@elturco.cl" },
    update: {},
    create: {
      email: "admin@elturco.cl",
      passwordHash: adminHash,
      firstName: "Administrador",
      lastName: "El Turco",
      phone: "+56 9 4857 7913",
      rut: "77.123.456-9",
      role: "SUPER_ADMIN",
      businessName: "Distribuidora El Turco",
      wholesaleStatus: "APPROVED",
    },
  });

  const merchant = await prisma.user.upsert({
    where: { email: "almacen@demo.cl" },
    update: {},
    create: {
      email: "almacen@demo.cl",
      passwordHash: merchantHash,
      firstName: "Carlos",
      lastName: "Muñoz",
      phone: "+56 9 8822 1100",
      rut: "16.458.921-8",
      role: "MERCHANT",
      businessName: "Minimarket Don Carlos",
      businessGiro: "Almacén y bazar de barrio",
      wholesaleStatus: "APPROVED",
      wholesaleDiscountPct: 2,
    },
  });

  await prisma.user.upsert({
    where: { email: "cliente@demo.cl" },
    update: {},
    create: {
      email: "cliente@demo.cl",
      passwordHash: customerHash,
      firstName: "Camila",
      lastName: "Rojas",
      phone: "+56 9 7744 3322",
      rut: "18.234.567-9",
      role: "CUSTOMER",
      wholesaleStatus: "NONE",
    },
  });

  // Seed default supply list for demo merchant using real SKUs
  const listExists = await prisma.supplyList.count({ where: { userId: merchant.id } });
  if (listExists === 0) {
    const sampleProducts = await prisma.product.findMany({
      where: { sku: { in: ["T010026", "T020006", "252601", "T060111", "T040158"] }, status: "ACTIVE" },
      select: { id: true },
    });
    if (sampleProducts.length > 0) {
      await prisma.supplyList.create({
        data: {
          userId: merchant.id,
          name: "Reposición Semanal Aseo & Detergentes",
          description: "Canasta base para almacén de barrio (precios mayoristas verificados).",
          items: {
            create: sampleProducts.map((p) => ({ productId: p.id, quantity: 6 })),
          },
        },
      });
    }
  }
}

main()
  .then(() => {
    console.log("Seed completo finalizado correctamente.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Error en seed:", err);
    process.exit(1);
  });
