"use strict";(function(){"use strict";const t=window.ElTurco;async function x(){const r=document.getElementById("adminRoot");if(!t.state.user||!["ADMIN","SUPER_ADMIN","STAFF"].includes(t.state.user.role)){r.innerHTML=`
        <div class="max-w-md mx-auto bg-white rounded-3xl border p-8 text-center space-y-4">
          <h1 class="font-display text-2xl font-extrabold">Acceso Administrativo Restringido</h1>
          <p class="text-sm text-slate-600">Inicia sesión con una cuenta administrativa para gestionar catálogo, pedidos, clientes y reglas comerciales.</p>
          <a href="/cliente.html" class="inline-block bg-[#0B1220] text-white text-xs font-bold px-6 py-3 rounded-xl">Ir a Iniciar Sesión</a>
        </div>
      `;return}let d="dashboard",c=!1,i="",b=1;async function n(){const o=await t.apiFetch("/api/admin/dashboard");let l="";if(d==="dashboard")l=`
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-600 font-bold">Ventas Totales</p><p class="font-display text-2xl font-extrabold mt-1">${t.formatCLP(o.kpis.totalRevenue)}</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-600 font-bold">Pedidos</p><p class="font-display text-2xl font-extrabold mt-1">${o.kpis.totalOrders}</p><p class="text-[11px] text-slate-600">${o.kpis.pendingOrders} pendientes</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-600 font-bold">Catálogo Real</p><p class="font-display text-2xl font-extrabold mt-1">${o.kpis.activeProducts} / ${o.kpis.totalProducts}</p><p class="text-[11px] text-slate-600">${o.kpis.inStockProducts} en stock</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-600 font-bold">Cola de Revisión</p><p class="font-display text-2xl font-extrabold mt-1">${o.kpis.reviewQueueCount}</p><p class="text-[11px] text-slate-600">${o.kpis.pendingMerchants} mayoristas por aprobar</p></div>
          </div>
          <div class="bg-white rounded-2xl border p-5 space-y-2">
            <h2 class="font-display font-bold text-base">Bitácora de Auditoría Reciente</h2>
            ${o.recentLogs.slice(0,8).map(e=>`<div class="text-xs bg-slate-50 p-2.5 rounded-xl flex justify-between"><span><strong>${t.escapeHtml(e.action)}</strong>: ${t.escapeHtml(e.summary)}</span><span class="text-slate-600">${t.escapeHtml(e.actorEmail)}</span></div>`).join("")}
          </div>
        `;else if(d==="products"){const e=new URLSearchParams({page:String(b),pageSize:"20",...i?{q:i}:{},...c?{review:"1"}:{}}),s=await t.apiFetch(`/api/admin/products?${e.toString()}`);l=`
          <div class="bg-white rounded-2xl border p-4 flex flex-wrap gap-3 items-center justify-between">
            <input id="admProdQ" value="${t.escapeHtml(i)}" aria-label="Buscar producto por SKU o nombre" placeholder="Buscar SKU o nombre..." class="px-3 py-2 rounded-xl border text-xs w-64" />
            <label class="text-xs font-bold flex items-center gap-2"><input id="admRevChk" type="checkbox" ${c?"checked":""} /> Solo Cola de Revisión (${o.kpis.reviewQueueCount})</label>
          </div>
          <div class="bg-white rounded-2xl border overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 border-b"><tr><th class="p-3">SKU</th><th class="p-3">Nombre</th><th class="p-3">Detalle</th><th class="p-3">Mayorista</th><th class="p-3">Stock</th><th class="p-3">Estado</th></tr></thead>
              <tbody class="divide-y">
                ${s.items.map(a=>`
                  <tr>
                    <td class="p-3 font-mono font-bold">${t.escapeHtml(a.sku)}</td>
                    <td class="p-3"><strong>${t.escapeHtml(a.name)}</strong><p class="text-[10px] text-amber-800">${t.escapeHtml(a.reviewNotes||"")}</p></td>
                    <td class="p-3">${t.formatCLP(a.retailPrice)}</td>
                    <td class="p-3 font-bold text-amber-800">${t.formatCLP(a.wholesalePrice)}</td>
                    <td class="p-3">${a.stockQty}</td>
                    <td class="p-3 font-bold">${t.escapeHtml(a.status)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}else d==="orders"?l=`
          <div class="bg-white rounded-2xl border overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 border-b"><tr><th class="p-3">Orden</th><th class="p-3">Cliente</th><th class="p-3">Total</th><th class="p-3">Estado</th></tr></thead>
              <tbody class="divide-y">
                ${(await t.apiFetch("/api/admin/orders")).orders.map(s=>`
                  <tr>
                    <td class="p-3 font-bold">${t.escapeHtml(s.orderNumber)}</td>
                    <td class="p-3">${t.escapeHtml(s.customerFirstName)} ${t.escapeHtml(s.customerLastName)} (${t.escapeHtml(s.customerEmail)})</td>
                    <td class="p-3 font-bold">${t.formatCLP(s.total)}</td>
                    <td class="p-3">
                      <select data-adm-ord="${t.escapeHtml(s.id)}" aria-label="Estado de orden ${t.escapeHtml(s.orderNumber)}" class="border rounded px-2 py-1 font-bold">
                        ${["RECEIVED","PAID","PREPARING","DISPATCHED","DELIVERED","CANCELLED"].map(a=>`<option value="${a}" ${s.orderStatus===a?"selected":""}>${a}</option>`).join("")}
                      </select>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `:d==="import"&&(l=`
          <div class="bg-white rounded-2xl border p-6 space-y-4">
            <h2 class="font-display font-bold text-lg">Importar Excel / CSV y Exportación</h2>
            <form id="admImportForm" class="flex flex-wrap gap-3 items-center">
              <input id="admImportFile" type="file" accept=".csv,.xlsx" aria-label="Seleccionar archivo CSV o Excel" class="text-xs" />
              <button type="submit" class="bg-[#0B1220] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">Importar Archivo</button>
              <a href="/api/admin/export?format=xlsx" class="border px-4 py-2 rounded-xl text-xs font-bold">Exportar Excel (.xlsx)</a>
              <a href="/api/admin/export?format=csv" class="border px-4 py-2 rounded-xl text-xs font-bold">Exportar CSV</a>
              <a href="/api/admin/backup" class="bg-amber-400 text-slate-950 font-extrabold px-4 py-2 rounded-xl text-xs">Respaldo DB JSON</a>
            </form>
            <pre id="admImportOut" class="hidden bg-slate-950 text-emerald-300 p-3 rounded-xl text-xs overflow-auto"></pre>
          </div>
        `);r.innerHTML=`
        <div class="space-y-6">
          <div class="bg-[#0B1220] text-white rounded-3xl p-6 flex flex-wrap justify-between items-center gap-4">
            <div><p class="text-xs text-amber-400 font-bold uppercase">Panel Administrativo · El Turco</p><h1 class="font-display text-2xl font-extrabold">Control General (${t.escapeHtml(t.state.user.email)})</h1></div>
            <div class="flex gap-2">
              <a href="/api/admin/export?format=xlsx" class="bg-white/10 text-white text-xs font-bold px-4 py-2 rounded-xl">Excel</a>
              <a href="/api/admin/backup" class="bg-amber-400 text-slate-950 text-xs font-extrabold px-4 py-2 rounded-xl">Respaldo</a>
            </div>
          </div>

          <div class="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border">
            <button type="button" data-adm-tab="dashboard" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${d==="dashboard"?"bg-[#0B1220] text-white":"text-slate-700"}">Dashboard</button>
            <button type="button" data-adm-tab="products" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${d==="products"?"bg-[#0B1220] text-white":"text-slate-700"}">Productos (${o.kpis.totalProducts})</button>
            <button type="button" data-adm-tab="orders" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${d==="orders"?"bg-[#0B1220] text-white":"text-slate-700"}">Pedidos (${o.kpis.totalOrders})</button>
            <button type="button" data-adm-tab="import" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${d==="import"?"bg-[#0B1220] text-white":"text-slate-700"}">Importar / Exportar</button>
          </div>
          ${l}
        </div>
      `,r.querySelectorAll("[data-adm-tab]").forEach(e=>e.addEventListener("click",()=>{d=e.dataset.admTab,n()})),document.getElementById("admProdQ")?.addEventListener("change",e=>{i=e.target.value,n()}),document.getElementById("admRevChk")?.addEventListener("change",e=>{c=e.target.checked,n()}),r.querySelectorAll("[data-adm-ord]").forEach(e=>e.addEventListener("change",async()=>{await t.apiFetch(`/api/admin/orders/${e.dataset.admOrd}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderStatus:e.value})}),t.notify("Estado de pedido actualizado.","success")})),document.getElementById("admImportForm")?.addEventListener("submit",async e=>{e.preventDefault();const s=document.getElementById("admImportFile")?.files?.[0];if(!s)return;const a=new FormData;a.append("file",s);const m=await(await fetch("/api/admin/import",{method:"POST",body:a,credentials:"include"})).json(),p=document.getElementById("admImportOut");p.textContent=JSON.stringify(m,null,2),p.classList.remove("hidden")})}await n()}window.ElTurcoPages=Object.assign(window.ElTurcoPages||{},{loadAdminPage:x})})();
