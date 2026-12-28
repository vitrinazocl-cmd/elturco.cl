import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { parseCsvText } from "@/lib/importer";

describe("Integridad del Catálogo Migrado y Base de Datos", () => {
  it("conserva los 730 productos reales sin duplicados ni pérdidas", async () => {
    const snapPath = path.resolve(process.cwd(), "data", "raw", "elturco-snapshot.json");
    const snap = JSON.parse(fs.readFileSync(snapPath, "utf8")) as {
      storeProducts: Array<{ sku: string }>;
    };

    const dbProducts = await prisma.product.findMany({
      select: { sku: true, status: true, isPurchasable: true, wholesalePrice: true, retailPrice: true },
    });

    expect(dbProducts.length).toBe(snap.storeProducts.length);

    const sourceSkus = new Set(snap.storeProducts.map((p) => p.sku.trim()));
    const dbSkus = new Set(dbProducts.map((p) => p.sku));
    expect(dbSkus.size).toBe(sourceSkus.size);
    for (const s of sourceSkus) {
      expect(dbSkus.has(s)).toBe(true);
    }

    // Verifica que productos anómalos ($1 y Articulo ejemplo) estén marcados en revisión y no comprables
    const quarantined = dbProducts.filter((p) => p.status === "NEEDS_REVIEW");
    expect(quarantined.length).toBe(3);
    for (const q of quarantined) {
      expect(q.isPurchasable).toBe(false);
    }
  });

  it("conserva exactamente los precios reales de productos verificados", async () => {
    const ariel = await prisma.product.findUnique({ where: { sku: "T010026" } });
    expect(ariel).not.toBeNull();
    expect(ariel?.wholesalePrice).toBe(14590);
    expect(ariel?.retailPrice).toBe(16487);

    const quix = await prisma.product.findUnique({ where: { sku: "T020006" } });
    expect(quix).not.toBeNull();
    expect(quix?.wholesalePrice).toBe(590);
    expect(quix?.retailPrice).toBe(667);
  });

  it("parsea correctamente archivos CSV masivos con comillas y separadores", () => {
    const csv = `SKU,Nombre,Precio Mayorista,Stock\n"TEST-01","Detergente Prueba, 5L",4500,25`;
    const rows = parseCsvText(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].sku).toBe("TEST-01");
    expect(rows[0].nombre).toBe("Detergente Prueba, 5L");
    expect(rows[0]["precio mayorista"]).toBe("4500");
  });
});
