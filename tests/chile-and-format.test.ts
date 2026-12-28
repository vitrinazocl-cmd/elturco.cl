import { describe, expect, it } from "vitest";
import { formatRut, validateRut } from "@/lib/chile";
import {
  decodeHtmlEntities,
  detectBrandFromTitle,
  extractPresentation,
  formatCLP,
  formatUnitComparison,
  sanitizeWooDescription,
} from "@/lib/format";

describe("Chile RUT & Formato Comercial", () => {
  it("valida y formatea RUTs chilenos correctamente", () => {
    expect(validateRut("77123456-K")).toBe(false); // DV incorrecto
    expect(validateRut("77123456-9")).toBe(true);
    expect(validateRut("16458921-8")).toBe(true);
    expect(validateRut("12.345.678-5")).toBe(true);
    expect(validateRut("11111111-1")).toBe(true);
    expect(formatRut("164589218")).toBe("16.458.921-8");
  });

  it("formatea pesos chilenos sin decimales", () => {
    expect(formatCLP(14590)).toBe("$14.590");
    expect(formatCLP(590)).toBe("$590");
  });

  it("decodifica entidades HTML de WooCommerce y sanitiza prompts crudos de IA", () => {
    expect(decodeHtmlEntities("TOALLA LIKE 70X6 &#8211; NAVIDEÑA")).toBe("TOALLA LIKE 70X6 – NAVIDEÑA");

    const dirty = `<p>«\`html</p><div><h2>Producto</h2><p>Texto útil</p><script>alert(1)</script></div><p>Meta Descripción Sugerida: Texto meta seo</p>`;
    const clean = sanitizeWooDescription(dirty);
    expect(clean.hadAiPromptArtifacts).toBe(true);
    expect(clean.html).not.toContain("«`html");
    expect(clean.html).not.toContain("<script>");
    expect(clean.extractedMetaDescription).toBe("Texto meta seo");
  });

  it("extrae presentaciones y costo unitario real", () => {
    const p1 = extractPresentation("DETERG. VIRGINIA 3L");
    expect(p1.unitMeasure).toBe("L");
    expect(p1.unitAmount).toBe(3);
    expect(formatUnitComparison(2990, p1.unitAmount, p1.unitMeasure)).toBe("$997 / L");

    const p2 = extractPresentation("D. QUIX LAVALOZA 200ML");
    expect(p2.unitMeasure).toBe("ML");
    expect(p2.unitAmount).toBe(200);
    expect(formatUnitComparison(590, p2.unitAmount, p2.unitMeasure)).toBe("$2.950 / L");
  });

  it("detecta marcas reales presentes en títulos", () => {
    expect(detectBrandFromTitle("DETERG. OMO 400G").brandName).toBe("Omo");
    expect(detectBrandFromTitle("ESPUMA DE AFEITAR GILLETTE 175GR").brandName).toBe("Gillette");
    expect(detectBrandFromTitle("PANAL MEGA 50MT").brandName).toBeNull();
  });
});
