import fs from "node:fs/promises";
import path from "node:path";
import { prisma, ensureSqliteWal } from "../lib/prisma";

async function main() {
  await ensureSqliteWal();
  const brandsDir = path.resolve(process.cwd(), "assets", "brands");
  const files = await fs.readdir(brandsDir);
  const bySlug = new Map<string, string>();
  for (const f of files) {
    if (!/\.(webp|svg|png|jpe?g)$/i.test(f)) continue;
    const slug = f.replace(/\.[^.]+$/, "");
    bySlug.set(slug, `/assets/brands/${f}`);
  }

  const allBrands = await prisma.brand.findMany();
  let updated = 0;
  for (const b of allBrands) {
    const nextLogo = bySlug.get(b.slug) || "";
    if (b.logoUrl !== nextLogo) {
      await prisma.brand.update({
        where: { id: b.id },
        data: { logoUrl: nextLogo },
      });
      updated++;
    }
  }
  console.log(`Brand logos synced: ${bySlug.size} logo files matched, ${updated} DB brand rows updated.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
