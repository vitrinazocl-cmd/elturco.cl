"use strict";(function(){"use strict";const e=window.ElTurco;async function v(){const g=new URLSearchParams(window.location.search).get("slug")||"ariel-capsulas-pods",l=document.getElementById("productDetailContainer");try{let d;try{d=await e.apiFetch(`/api/products/${encodeURIComponent(g)}`)}catch{const a=await e.loadStaticCatalog(),s=a?.products?.find(p=>p.slug===g);if(!s)throw new Error("Not found");const i=s.categories?.[0]?.category?.slug,m=(a.products||[]).filter(p=>p.id!==s.id&&p.isInStock&&(p.categories?.some(w=>w.category?.slug===i)||s.brand&&p.brand?.slug===s.brand.slug)).slice(0,4);d={product:s,related:m}}const{product:t,related:o}=d;document.title=`${t.name} | Distribuidora El Turco`;const r=t.wholesaleMinQty||6,f=e.formatUnitComparison(t.wholesalePrice,t.unitAmount,t.unitMeasure),y=Math.max(0,(t.retailPrice-t.wholesalePrice)*r),u=t.categories?.[0]?.category,h=document.getElementById("productBreadcrumb");h&&(h.innerHTML=`
          <a href="/" class="hover:text-sky-700">Inicio</a>
          <span>/</span>
          <a href="/catalogo.html" class="hover:text-sky-700">Catálogo</a>
          ${u?`<span>/</span><a href="/catalogo.html?category=${encodeURIComponent(u.slug)}" class="hover:text-sky-700 font-semibold text-slate-700">${e.escapeHtml(u.name)}</a>`:""}
          <span>/</span>
          <span class="text-slate-900 font-semibold truncate max-w-xs">${e.escapeHtml(t.name)}</span>
        `);let n=[];try{n=JSON.parse(t.galleryJson||"[]")}catch{n=[]}(!Array.isArray(n)||n.length===0)&&(n=t.primaryImageUrl?[t.primaryImageUrl]:[]),l.innerHTML=`
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div class="lg:col-span-5 space-y-3">
            <div id="pdpMainPhotoWrap">${e.productThumbHtml(t.primaryImageUrl,t.name,t.sku,"h-80 sm:h-96 w-full",!0)}</div>
            ${n.length>1?`
              <div class="flex flex-wrap gap-2">
                ${n.map((a,s)=>`
                  <button type="button" data-pdp-thumb="${e.escapeHtml(a)}" aria-label="Ver imagen ${s+1} de ${e.escapeHtml(t.name)}" class="w-16 h-16 rounded-xl border ${s===0?"border-sky-500 ring-2 ring-sky-200":"border-slate-200"} bg-white overflow-hidden p-1 cursor-pointer">
                    <img src="${e.escapeHtml(a)}" alt="${e.escapeHtml(t.name)}" width="64" height="64" class="w-full h-full object-contain" />
                  </button>
                `).join("")}
              </div>
            `:""}
          </div>
          <div class="lg:col-span-7 space-y-5">
            <div class="flex flex-wrap gap-2 text-xs">
              ${t.brand?`<a href="/catalogo.html?brand=${encodeURIComponent(t.brand.slug)}" class="font-bold uppercase text-sky-700 bg-sky-50 px-3 py-1 rounded-full">${e.escapeHtml(t.brand.name)}</a>`:""}
              ${(t.categories||[]).map(a=>`<a href="/catalogo.html?category=${encodeURIComponent(a.category.slug)}" class="font-semibold text-slate-700 bg-slate-100 hover:bg-sky-50 hover:text-sky-700 px-3 py-1 rounded-full">${e.escapeHtml(a.category.name)}</a>`).join("")}
              <span class="bg-slate-100 text-slate-700 font-semibold px-3 py-1 rounded-full">SKU: ${e.escapeHtml(t.sku)}</span>
              ${t.presentation?`<span class="bg-slate-100 text-slate-700 font-semibold px-3 py-1 rounded-full">Formato: ${e.escapeHtml(t.presentation)}</span>`:""}
              <span class="font-bold px-3 py-1 rounded-full ${t.isInStock?"bg-emerald-50 text-emerald-700":"bg-rose-50 text-rose-700"}">${t.isInStock?`Disponible (${t.stockQty} un.)`:"Sin existencias"}</span>
            </div>

            <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">${e.escapeHtml(t.name)}</h1>

            <div class="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="bg-white rounded-xl border p-4">
                  <p class="text-xs text-slate-600 font-semibold">Precio Detalle (1–${r-1} un.)</p>
                  <p class="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${e.formatCLP(t.retailPrice)}</p>
                </div>
                <div class="bg-amber-50 rounded-xl border border-amber-300 p-4">
                  <p class="text-xs font-extrabold uppercase text-amber-900">Precio Mayorista (${r}+ un.)</p>
                  <p class="font-display text-3xl font-extrabold text-amber-950 mt-0.5 tabular-nums">${e.formatCLP(t.wholesalePrice)} <span class="text-xs font-semibold">c/u</span></p>
                  ${f?`<p class="text-xs font-bold text-emerald-800 mt-1">Equivale a ${e.escapeHtml(f)}</p>`:""}
                </div>
              </div>
              <p class="text-xs font-bold text-sky-800">Lleva ${r} unidades o supera $60.000 en tu pedido para activar precio mayorista. ${y>0?`Ahorras ${e.formatCLP(y)} al llevar ${r}.`:""}</p>
            </div>

            ${t.isInStock?`
              <div class="space-y-3">
                <div class="flex flex-wrap items-center gap-2">
                  <div class="flex items-center border border-slate-300 rounded-xl bg-white">
                    <button type="button" id="pdpDec" aria-label="Disminuir cantidad" class="px-3.5 py-2.5 font-bold cursor-pointer">-</button>
                    <input id="pdpQty" type="number" min="1" max="${t.stockQty}" value="1" aria-label="Cantidad de ${e.escapeHtml(t.name)}" class="w-16 text-center font-extrabold text-base outline-none tabular-nums" />
                    <button type="button" id="pdpInc" aria-label="Aumentar cantidad" class="px-3.5 py-2.5 font-bold cursor-pointer">+</button>
                  </div>
                  <button type="button" data-pdp-preset="${r}" class="px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300 cursor-pointer">${r} un. (Mayorista)</button>
                  <button type="button" data-pdp-preset="12" class="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200 cursor-pointer">12 un.</button>
                </div>
                <button type="button" id="pdpAddBtn" class="w-full sm:w-auto bg-[#0B1220] hover:bg-sky-700 text-white font-extrabold px-8 py-4 rounded-xl text-sm cursor-pointer transition-colors">
                  Agregar al Carrito · ${e.formatCLP(t.retailPrice)}
                </button>
              </div>
            `:'<p class="text-sm font-semibold text-slate-600">Temporalmente sin stock.</p>'}

            <div class="border-t pt-4 space-y-3">
              <h2 class="font-display font-bold text-sm text-slate-900">Descripción y Especificaciones</h2>
              <div class="text-sm text-slate-700 leading-relaxed space-y-2">${t.descriptionHtml||e.escapeHtml(t.shortDescription||"Producto original del catálogo oficial de Distribuidora El Turco (Mega Bodega Conchalí, despachos en Santiago y a todo Chile).")}</div>
              <dl class="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-xs">
                <div><dt class="text-slate-600">SKU</dt><dd class="font-bold text-slate-900">${e.escapeHtml(t.sku)}</dd></div>
                <div><dt class="text-slate-600">Categoría</dt><dd class="font-bold text-slate-900">${e.escapeHtml(u?.name||"General")}</dd></div>
                <div><dt class="text-slate-600">Formato</dt><dd class="font-bold text-slate-900">${e.escapeHtml(t.presentation||"Unidad")}</dd></div>
              </dl>
            </div>
          </div>
        </div>
      `,l.querySelectorAll("[data-pdp-thumb]").forEach(a=>{a.addEventListener("click",()=>{const s=document.getElementById("pdpMainPhotoWrap");s&&(s.innerHTML=e.productThumbHtml(a.dataset.pdpThumb,t.name,t.sku,"h-80 sm:h-96 w-full",!0)),l.querySelectorAll("[data-pdp-thumb]").forEach(i=>i.classList.remove("border-sky-500","ring-2","ring-sky-200")),a.classList.add("border-sky-500","ring-2","ring-sky-200")})});const c=document.getElementById("pdpQty"),x=document.getElementById("pdpAddBtn"),b=a=>{const s=Math.max(1,Math.min(t.stockQty||1,Number(a)||1));c&&(c.value=String(s));let i=s>=r?t.wholesalePrice:t.retailPrice;for(const m of t.priceTiers||[])s>=m.minQty&&m.unitPrice<i&&(i=m.unitPrice);x&&(x.textContent=`Agregar ${s} un. al Carrito · ${e.formatCLP(i*s)}`)};if(document.getElementById("pdpDec")?.addEventListener("click",()=>b(Number(c.value)-1)),document.getElementById("pdpInc")?.addEventListener("click",()=>b(Number(c.value)+1)),c?.addEventListener("change",()=>b(c.value)),l.querySelectorAll("[data-pdp-preset]").forEach(a=>a.addEventListener("click",()=>b(a.dataset.pdpPreset))),x?.addEventListener("click",()=>e.addToCart(t.id,Number(c.value),!0)),o&&o.length>0){document.getElementById("relatedProductsSection")?.classList.remove("hidden");const a=document.getElementById("relatedProductsGrid");a.innerHTML="",o.slice(0,4).forEach(s=>a.appendChild(e.createProductCardElement(s,"grid")))}}catch{l.innerHTML='<p class="text-sm text-rose-600 font-bold">Producto no encontrado. <a href="/catalogo.html" class="underline text-sky-700">Volver al catálogo</a></p>'}}async function $(){const l=new URLSearchParams(window.location.search).get("ids")||(e.state.compareItems||[]).map(o=>o.slug).join(","),d=document.getElementById("compareRoot");if(!l){d.innerHTML='<p class="text-sm text-slate-600 text-center py-8">Selecciona productos desde el catálogo con el botón ⚖ para compararlos aquí.</p>';return}const{products:t}=await e.apiFetch(`/api/products/compare?ids=${encodeURIComponent(l)}`);if(!t||t.length===0){d.innerHTML='<p class="text-sm text-slate-600 text-center py-8">Sin productos válidos para comparar.</p>';return}d.innerHTML=`
      <table class="w-full text-xs text-left">
        <thead class="bg-slate-50 border-b"><tr><th class="p-3">Atributo</th>${t.map(o=>`<th class="p-3">${e.escapeHtml(o.name)}</th>`).join("")}</tr></thead>
        <tbody class="divide-y">
          <tr><td class="p-3 font-bold">SKU / Formato</td>${t.map(o=>`<td class="p-3">${e.escapeHtml(o.sku)} · ${e.escapeHtml(o.presentation)}</td>`).join("")}</tr>
          <tr><td class="p-3 font-bold">Precio Detalle</td>${t.map(o=>`<td class="p-3 font-bold">${e.formatCLP(o.retailPrice)}</td>`).join("")}</tr>
          <tr class="bg-amber-50"><td class="p-3 font-bold">Precio Mayorista (6+)</td>${t.map(o=>`<td class="p-3 font-extrabold text-amber-900">${e.formatCLP(o.wholesalePrice)}</td>`).join("")}</tr>
          <tr><td class="p-3 font-bold">Costo por Medida</td>${t.map(o=>`<td class="p-3 text-emerald-700 font-bold">${e.escapeHtml(o.unitWholesaleFormatted||"N/A")}</td>`).join("")}</tr>
        </tbody>
      </table>
    `}window.ElTurcoPages=Object.assign(window.ElTurcoPages||{},{loadProductPage:v,loadComparePage:$})})();
