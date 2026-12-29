(function () {
  "use strict";
  const ET = window.ElTurco;

  async function loadProductPage() {
    const slug = new URLSearchParams(window.location.search).get("slug") || "ariel-capsulas-pods";
    const container = document.getElementById("productDetailContainer");
    try {
      let detail;
      try {
        detail = await ET.apiFetch(`/api/products/${encodeURIComponent(slug)}`);
      } catch {
        const catJson = await ET.loadStaticCatalog();
        const found = catJson?.products?.find((x) => x.slug === slug);
        if (!found) throw new Error("Not found");
        const firstSlug = found.categories?.[0]?.category?.slug;
        const relatedStatic = (catJson.products || []).filter((x) => x.id !== found.id && x.isInStock && (x.categories?.some((c) => c.category?.slug === firstSlug) || (found.brand && x.brand?.slug === found.brand.slug))).slice(0, 4);
        detail = { product: found, related: relatedStatic };
      }

      const { product: p, related } = detail;
      document.title = `${p.name} | Distribuidora El Turco`;
      const minQty = p.wholesaleMinQty || 6;
      const unitComp = ET.formatUnitComparison(p.wholesalePrice, p.unitAmount, p.unitMeasure);
      const savings6 = Math.max(0, (p.retailPrice - p.wholesalePrice) * minQty);
      const firstCat = p.categories?.[0]?.category;

      const breadcrumbEl = document.getElementById("productBreadcrumb");
      if (breadcrumbEl) {
        breadcrumbEl.innerHTML = `
          <a href="/" class="hover:text-sky-700">Inicio</a>
          <span>/</span>
          <a href="/catalogo.html" class="hover:text-sky-700">Catálogo</a>
          ${firstCat ? `<span>/</span><a href="/catalogo.html?category=${encodeURIComponent(firstCat.slug)}" class="hover:text-sky-700 font-semibold text-slate-700">${ET.escapeHtml(firstCat.name)}</a>` : ""}
          <span>/</span>
          <span class="text-slate-900 font-semibold truncate max-w-xs">${ET.escapeHtml(p.name)}</span>
        `;
      }

      let gallery = [];
      try {
        gallery = JSON.parse(p.galleryJson || "[]");
      } catch {
        gallery = [];
      }
      if (!Array.isArray(gallery) || gallery.length === 0) {
        gallery = p.primaryImageUrl ? [p.primaryImageUrl] : [];
      }

      container.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div class="lg:col-span-5 space-y-3">
            <div id="pdpMainPhotoWrap">${ET.productThumbHtml(p.primaryImageUrl, p.name, p.sku, "h-80 sm:h-96 w-full", true)}</div>
            ${gallery.length > 1 ? `
              <div class="flex flex-wrap gap-2">
                ${gallery.map((imgUrl, gIdx) => `
                  <button type="button" data-pdp-thumb="${ET.escapeHtml(imgUrl)}" aria-label="Ver imagen ${gIdx + 1} de ${ET.escapeHtml(p.name)}" class="w-16 h-16 rounded-xl border ${gIdx === 0 ? "border-sky-500 ring-2 ring-sky-200" : "border-slate-200"} bg-white overflow-hidden p-1 cursor-pointer">
                    <img src="${ET.escapeHtml(imgUrl)}" alt="${ET.escapeHtml(p.name)}" width="64" height="64" class="w-full h-full object-contain" />
                  </button>
                `).join("")}
              </div>
            ` : ""}
          </div>
          <div class="lg:col-span-7 space-y-5">
            <div class="flex flex-wrap gap-2 text-xs">
              ${p.brand ? `<a href="/catalogo.html?brand=${encodeURIComponent(p.brand.slug)}" class="font-bold uppercase text-sky-700 bg-sky-50 px-3 py-1 rounded-full">${ET.escapeHtml(p.brand.name)}</a>` : ""}
              ${(p.categories || []).map((c) => `<a href="/catalogo.html?category=${encodeURIComponent(c.category.slug)}" class="font-semibold text-slate-700 bg-slate-100 hover:bg-sky-50 hover:text-sky-700 px-3 py-1 rounded-full">${ET.escapeHtml(c.category.name)}</a>`).join("")}
              <span class="bg-slate-100 text-slate-700 font-semibold px-3 py-1 rounded-full">SKU: ${ET.escapeHtml(p.sku)}</span>
              ${p.presentation ? `<span class="bg-slate-100 text-slate-700 font-semibold px-3 py-1 rounded-full">Formato: ${ET.escapeHtml(p.presentation)}</span>` : ""}
              <span class="font-bold px-3 py-1 rounded-full ${p.isInStock ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}">${p.isInStock ? `Disponible (${p.stockQty} un.)` : "Sin existencias"}</span>
            </div>

            <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">${ET.escapeHtml(p.name)}</h1>

            <div class="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="bg-white rounded-xl border p-4">
                  <p class="text-xs text-slate-600 font-semibold">Precio Detalle (1–${minQty - 1} un.)</p>
                  <p class="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${ET.formatCLP(p.retailPrice)}</p>
                </div>
                <div class="bg-amber-50 rounded-xl border border-amber-300 p-4">
                  <p class="text-xs font-extrabold uppercase text-amber-900">Precio Mayorista (${minQty}+ un.)</p>
                  <p class="font-display text-3xl font-extrabold text-amber-950 mt-0.5 tabular-nums">${ET.formatCLP(p.wholesalePrice)} <span class="text-xs font-semibold">c/u</span></p>
                  ${unitComp ? `<p class="text-xs font-bold text-emerald-800 mt-1">Equivale a ${ET.escapeHtml(unitComp)}</p>` : ""}
                </div>
              </div>
              <p class="text-xs font-bold text-sky-800">Lleva ${minQty} unidades o supera $60.000 en tu pedido para activar precio mayorista. ${savings6 > 0 ? `Ahorras ${ET.formatCLP(savings6)} al llevar ${minQty}.` : ""}</p>
            </div>

            ${p.isInStock ? `
              <div class="space-y-3">
                <div class="flex flex-wrap items-center gap-2">
                  <div class="flex items-center border border-slate-300 rounded-xl bg-white">
                    <button type="button" id="pdpDec" aria-label="Disminuir cantidad" class="px-3.5 py-2.5 font-bold cursor-pointer">-</button>
                    <input id="pdpQty" type="number" min="1" max="${p.stockQty}" value="1" aria-label="Cantidad de ${ET.escapeHtml(p.name)}" class="w-16 text-center font-extrabold text-base outline-none tabular-nums" />
                    <button type="button" id="pdpInc" aria-label="Aumentar cantidad" class="px-3.5 py-2.5 font-bold cursor-pointer">+</button>
                  </div>
                  <button type="button" data-pdp-preset="${minQty}" class="px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300 cursor-pointer">${minQty} un. (Mayorista)</button>
                  <button type="button" data-pdp-preset="12" class="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200 cursor-pointer">12 un.</button>
                </div>
                <button type="button" id="pdpAddBtn" class="w-full sm:w-auto bg-[#0B1220] hover:bg-sky-700 text-white font-extrabold px-8 py-4 rounded-xl text-sm cursor-pointer transition-colors">
                  Agregar al Carrito · ${ET.formatCLP(p.retailPrice)}
                </button>
              </div>
            ` : `<p class="text-sm font-semibold text-slate-600">Temporalmente sin stock.</p>`}

            <div class="border-t pt-4 space-y-3">
              <h2 class="font-display font-bold text-sm text-slate-900">Descripción y Especificaciones</h2>
              <div class="text-sm text-slate-700 leading-relaxed space-y-2">${p.descriptionHtml || ET.escapeHtml(p.shortDescription || "Producto original del catálogo oficial de Distribuidora El Turco (Mega Bodega Conchalí, despachos en Santiago y a todo Chile).")}</div>
              <dl class="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-xs">
                <div><dt class="text-slate-600">SKU</dt><dd class="font-bold text-slate-900">${ET.escapeHtml(p.sku)}</dd></div>
                <div><dt class="text-slate-600">Categoría</dt><dd class="font-bold text-slate-900">${ET.escapeHtml(firstCat?.name || "General")}</dd></div>
                <div><dt class="text-slate-600">Formato</dt><dd class="font-bold text-slate-900">${ET.escapeHtml(p.presentation || "Unidad")}</dd></div>
              </dl>
            </div>
          </div>
        </div>
      `;

      container.querySelectorAll("[data-pdp-thumb]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const wrap = document.getElementById("pdpMainPhotoWrap");
          if (wrap) wrap.innerHTML = ET.productThumbHtml(btn.dataset.pdpThumb, p.name, p.sku, "h-80 sm:h-96 w-full", true);
          container.querySelectorAll("[data-pdp-thumb]").forEach((b) => b.classList.remove("border-sky-500", "ring-2", "ring-sky-200"));
          btn.classList.add("border-sky-500", "ring-2", "ring-sky-200");
        });
      });

      const qtyEl = document.getElementById("pdpQty");
      const btnAdd = document.getElementById("pdpAddBtn");
      const updatePdpTotal = (val) => {
        const q = Math.max(1, Math.min(p.stockQty || 1, Number(val) || 1));
        if (qtyEl) qtyEl.value = String(q);
        let unit = q >= minQty ? p.wholesalePrice : p.retailPrice;
        for (const t of p.priceTiers || []) {
          if (q >= t.minQty && t.unitPrice < unit) unit = t.unitPrice;
        }
        if (btnAdd) btnAdd.textContent = `Agregar ${q} un. al Carrito · ${ET.formatCLP(unit * q)}`;
      };
      document.getElementById("pdpDec")?.addEventListener("click", () => updatePdpTotal(Number(qtyEl.value) - 1));
      document.getElementById("pdpInc")?.addEventListener("click", () => updatePdpTotal(Number(qtyEl.value) + 1));
      qtyEl?.addEventListener("change", () => updatePdpTotal(qtyEl.value));
      container.querySelectorAll("[data-pdp-preset]").forEach((b) => b.addEventListener("click", () => updatePdpTotal(b.dataset.pdpPreset)));
      btnAdd?.addEventListener("click", () => ET.addToCart(p.id, Number(qtyEl.value), true));

      if (related && related.length > 0) {
        document.getElementById("relatedProductsSection")?.classList.remove("hidden");
        const rg = document.getElementById("relatedProductsGrid");
        rg.innerHTML = "";
        related.slice(0, 4).forEach((rp) => rg.appendChild(ET.createProductCardElement(rp, "grid")));
      }
    } catch {
      container.innerHTML = `<p class="text-sm text-rose-600 font-bold">Producto no encontrado. <a href="/catalogo.html" class="underline text-sky-700">Volver al catálogo</a></p>`;
    }
  }

  async function loadComparePage() {
    const sp = new URLSearchParams(window.location.search);
    const ids = sp.get("ids") || (ET.state.compareItems || []).map((i) => i.slug).join(",");
    const root = document.getElementById("compareRoot");
    if (!ids) {
      root.innerHTML = `<p class="text-sm text-slate-600 text-center py-8">Selecciona productos desde el catálogo con el botón ⚖ para compararlos aquí.</p>`;
      return;
    }
    const { products } = await ET.apiFetch(`/api/products/compare?ids=${encodeURIComponent(ids)}`);
    if (!products || products.length === 0) {
      root.innerHTML = `<p class="text-sm text-slate-600 text-center py-8">Sin productos válidos para comparar.</p>`;
      return;
    }
    root.innerHTML = `
      <table class="w-full text-xs text-left">
        <thead class="bg-slate-50 border-b"><tr><th class="p-3">Atributo</th>${products.map((p) => `<th class="p-3">${ET.escapeHtml(p.name)}</th>`).join("")}</tr></thead>
        <tbody class="divide-y">
          <tr><td class="p-3 font-bold">SKU / Formato</td>${products.map((p) => `<td class="p-3">${ET.escapeHtml(p.sku)} · ${ET.escapeHtml(p.presentation)}</td>`).join("")}</tr>
          <tr><td class="p-3 font-bold">Precio Detalle</td>${products.map((p) => `<td class="p-3 font-bold">${ET.formatCLP(p.retailPrice)}</td>`).join("")}</tr>
          <tr class="bg-amber-50"><td class="p-3 font-bold">Precio Mayorista (6+)</td>${products.map((p) => `<td class="p-3 font-extrabold text-amber-900">${ET.formatCLP(p.wholesalePrice)}</td>`).join("")}</tr>
          <tr><td class="p-3 font-bold">Costo por Medida</td>${products.map((p) => `<td class="p-3 text-emerald-700 font-bold">${ET.escapeHtml(p.unitWholesaleFormatted || "N/A")}</td>`).join("")}</tr>
        </tbody>
      </table>
    `;
  }

  window.ElTurcoPages = Object.assign(window.ElTurcoPages || {}, {
    loadProductPage,
    loadComparePage,
  });
})();
