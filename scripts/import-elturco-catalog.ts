import fs from "node:fs/promises";
import path from "node:path";
import { importWooSnapshot, type WooSnapshotPayload } from "../lib/importer";

async function main() {
  const snapshotPath = path.resolve(process.cwd(), "data", "raw", "elturco-snapshot.json");
  const raw = await fs.readFile(snapshotPath, "utf8");
  const snapshot = JSON.parse(raw) as WooSnapshotPayload;

  console.log(`Importando ${snapshot.storeProducts.length} productos y ${snapshot.storeCategories.length} categorías desde ${snapshotPath}...`);
  const report = await importWooSnapshot(snapshot, {
    actorEmail: "migration-cli",
    markupPct: 13,
    defaultMinQty: 6,
  });

  const jsonOut = path.resolve(process.cwd(), "docs", "REPORTE_MIGRACION_CATALOGO.json");
  const mdOut = path.resolve(process.cwd(), "docs", "REPORTE_MIGRACION_CATALOGO.md");

  await fs.writeFile(jsonOut, JSON.stringify(report, null, 2), "utf8");

  const catRows = report.categoryComparison
    .map((c) => `| ${c.name} | \`${c.slug}\` | ${c.sourceCount} | ${c.importedCount} |`)
    .join("\n");

  const anomalyRows = report.anomaliesSample
    .slice(0, 15)
    .map((a) => `| \`${a.sku}\` | ${a.name} | ${a.reasons.join("; ")} |`)
    .join("\n");

  const md = `# Reporte Verificable de Migración de Catálogo — El Turco

- **Fecha:** ${report.timestamp}
- **Origen:** WooCommerce Store API & WP REST (\`https://elturco.cl\`)
- **Total productos en origen:** **${report.totalSourceProducts}**
- **Total productos importados en DB:** **${report.importedTotalProducts}**
- **SKUs faltantes:** \`${report.missingSkus.length}\`
- **SKUs duplicados:** \`${report.duplicateSkus.length}\`
- **Creados / Actualizados:** ${report.createdCount} / ${report.updatedCount}
- **Productos activos:** ${report.activeCount}
- **En cuarentena (precio anómalo / producto de prueba):** ${report.quarantinedReviewCount}
- **Disponibles / Sin stock:** ${report.inStockCount} / ${report.outOfStockCount}

## Auditoría de Calidad Detectada (Marcados para Revisión sin Pérdida de Datos)
- Productos sin categoría comercial en origen (\`Uncategorized\`): **${report.uncategorizedCount}**
- Productos sin fotografía en origen: **${report.missingImageCount}**
- Descripciones sanitizadas de artefactos HTML/IA: **${report.sanitizedDescriptionCount}**
- Títulos con posibles caracteres corruptos (\`?\`): **${report.encodingGlitchCount}**
- Precios anómalos (\`<=$10 CLP\`): **${report.anomalousPriceCount}**
- Productos de prueba detectados (\`Articulo ejemplo\`): **${report.testProductCount}**
- Marcas confirmadas por taxonomía: **${report.brandsConfirmedCount}** | Detectadas por título: **${report.brandsTitleMatchCount}** | Pendientes de revisión: **${report.brandsPendingCount}**

## Comparativa de Categorías (Origen vs. Importado)
| Categoría | Slug | Conteo Origen | Conteo Importado |
| :--- | :--- | ---: | ---: |
${catRows}

## Muestra de Registros Marcados como \`Pendiente de Revisión\`
| SKU | Nombre | Motivos |
| :--- | :--- | :--- |
${anomalyRows}
`;

  await fs.writeFile(mdOut, md, "utf8");
  console.log("Migración completada:", {
    totalSourceProducts: report.totalSourceProducts,
    importedTotalProducts: report.importedTotalProducts,
    missingSkus: report.missingSkus.length,
    duplicateSkus: report.duplicateSkus.length,
    activeCount: report.activeCount,
    quarantinedReviewCount: report.quarantinedReviewCount,
    errors: report.errors.length,
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
