(function () {
  "use strict";
  const ET = window.ElTurco;

  async function loadAdminPage() {
    const root = document.getElementById("adminRoot");
    if (!ET.state.user || !["ADMIN", "SUPER_ADMIN", "STAFF"].includes(ET.state.user.role)) {
      root.innerHTML = `
        <div class="max-w-md mx-auto bg-white rounded-3xl border p-8 text-center space-y-4">
          <h1 class="font-display text-2xl font-extrabold">Acceso Administrativo Restringido</h1>
          <p class="text-sm text-slate-600">Inicia sesión con una cuenta administrativa para gestionar catálogo, pedidos, clientes y reglas comerciales.</p>
          <a href="/cliente.html" class="inline-block bg-[#0B1220] text-white text-xs font-bold px-6 py-3 rounded-xl">Ir a Iniciar Sesión</a>
        </div>
      `;
      return;
    }

    let tab = "dashboard";
    let reviewOnly = false;
    let prodQ = "";
    let prodPage = 1;

    async function renderAdmin() {
      const dash = await ET.apiFetch("/api/admin/dashboard");
      let extraHtml = "";

      if (tab === "dashboard") {
        extraHtml = `
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-600 font-bold">Ventas Totales</p><p class="font-display text-2xl font-extrabold mt-1">${ET.formatCLP(dash.kpis.totalRevenue)}</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-600 font-bold">Pedidos</p><p class="font-display text-2xl font-extrabold mt-1">${dash.kpis.totalOrders}</p><p class="text-[11px] text-slate-600">${dash.kpis.pendingOrders} pendientes</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-600 font-bold">Catálogo Real</p><p class="font-display text-2xl font-extrabold mt-1">${dash.kpis.activeProducts} / ${dash.kpis.totalProducts}</p><p class="text-[11px] text-slate-600">${dash.kpis.inStockProducts} en stock</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-600 font-bold">Cola de Revisión</p><p class="font-display text-2xl font-extrabold mt-1">${dash.kpis.reviewQueueCount}</p><p class="text-[11px] text-slate-600">${dash.kpis.pendingMerchants} mayoristas por aprobar</p></div>
          </div>
          <div class="bg-white rounded-2xl border p-5 space-y-2">
            <h2 class="font-display font-bold text-base">Bitácora de Auditoría Reciente</h2>
            ${dash.recentLogs.slice(0, 8).map((l) => `<div class="text-xs bg-slate-50 p-2.5 rounded-xl flex justify-between"><span><strong>${ET.escapeHtml(l.action)}</strong>: ${ET.escapeHtml(l.summary)}</span><span class="text-slate-600">${ET.escapeHtml(l.actorEmail)}</span></div>`).join("")}
          </div>
        `;
      } else if (tab === "products") {
        const sp = new URLSearchParams({ page: String(prodPage), pageSize: "20", ...(prodQ ? { q: prodQ } : {}), ...(reviewOnly ? { review: "1" } : {}) });
        const pData = await ET.apiFetch(`/api/admin/products?${sp.toString()}`);
        extraHtml = `
          <div class="bg-white rounded-2xl border p-4 flex flex-wrap gap-3 items-center justify-between">
            <input id="admProdQ" value="${ET.escapeHtml(prodQ)}" aria-label="Buscar producto por SKU o nombre" placeholder="Buscar SKU o nombre..." class="px-3 py-2 rounded-xl border text-xs w-64" />
            <label class="text-xs font-bold flex items-center gap-2"><input id="admRevChk" type="checkbox" ${reviewOnly ? "checked" : ""} /> Solo Cola de Revisión (${dash.kpis.reviewQueueCount})</label>
          </div>
          <div class="bg-white rounded-2xl border overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 border-b"><tr><th class="p-3">SKU</th><th class="p-3">Nombre</th><th class="p-3">Detalle</th><th class="p-3">Mayorista</th><th class="p-3">Stock</th><th class="p-3">Estado</th></tr></thead>
              <tbody class="divide-y">
                ${pData.items.map((p) => `
                  <tr>
                    <td class="p-3 font-mono font-bold">${ET.escapeHtml(p.sku)}</td>
                    <td class="p-3"><strong>${ET.escapeHtml(p.name)}</strong><p class="text-[10px] text-amber-800">${ET.escapeHtml(p.reviewNotes || "")}</p></td>
                    <td class="p-3">${ET.formatCLP(p.retailPrice)}</td>
                    <td class="p-3 font-bold text-amber-800">${ET.formatCLP(p.wholesalePrice)}</td>
                    <td class="p-3">${p.stockQty}</td>
                    <td class="p-3 font-bold">${ET.escapeHtml(p.status)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `;
      } else if (tab === "orders") {
        const oData = await ET.apiFetch("/api/admin/orders");
        extraHtml = `
          <div class="bg-white rounded-2xl border overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 border-b"><tr><th class="p-3">Orden</th><th class="p-3">Cliente</th><th class="p-3">Total</th><th class="p-3">Estado</th></tr></thead>
              <tbody class="divide-y">
                ${oData.orders.map((o) => `
                  <tr>
                    <td class="p-3 font-bold">${ET.escapeHtml(o.orderNumber)}</td>
                    <td class="p-3">${ET.escapeHtml(o.customerFirstName)} ${ET.escapeHtml(o.customerLastName)} (${ET.escapeHtml(o.customerEmail)})</td>
                    <td class="p-3 font-bold">${ET.formatCLP(o.total)}</td>
                    <td class="p-3">
                      <select data-adm-ord="${ET.escapeHtml(o.id)}" aria-label="Estado de orden ${ET.escapeHtml(o.orderNumber)}" class="border rounded px-2 py-1 font-bold">
                        ${["RECEIVED", "PAID", "PREPARING", "DISPATCHED", "DELIVERED", "CANCELLED"].map((s) => `<option value="${s}" ${o.orderStatus === s ? "selected" : ""}>${s}</option>`).join("")}
                      </select>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `;
      } else if (tab === "import") {
        extraHtml = `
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
        `;
      }

      root.innerHTML = `
        <div class="space-y-6">
          <div class="bg-[#0B1220] text-white rounded-3xl p-6 flex flex-wrap justify-between items-center gap-4">
            <div><p class="text-xs text-amber-400 font-bold uppercase">Panel Administrativo · El Turco</p><h1 class="font-display text-2xl font-extrabold">Control General (${ET.escapeHtml(ET.state.user.email)})</h1></div>
            <div class="flex gap-2">
              <a href="/api/admin/export?format=xlsx" class="bg-white/10 text-white text-xs font-bold px-4 py-2 rounded-xl">Excel</a>
              <a href="/api/admin/backup" class="bg-amber-400 text-slate-950 text-xs font-extrabold px-4 py-2 rounded-xl">Respaldo</a>
            </div>
          </div>

          <div class="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border">
            <button type="button" data-adm-tab="dashboard" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${tab === "dashboard" ? "bg-[#0B1220] text-white" : "text-slate-700"}">Dashboard</button>
            <button type="button" data-adm-tab="products" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${tab === "products" ? "bg-[#0B1220] text-white" : "text-slate-700"}">Productos (${dash.kpis.totalProducts})</button>
            <button type="button" data-adm-tab="orders" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${tab === "orders" ? "bg-[#0B1220] text-white" : "text-slate-700"}">Pedidos (${dash.kpis.totalOrders})</button>
            <button type="button" data-adm-tab="import" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${tab === "import" ? "bg-[#0B1220] text-white" : "text-slate-700"}">Importar / Exportar</button>
          </div>
          ${extraHtml}
        </div>
      `;

      root.querySelectorAll("[data-adm-tab]").forEach((b) =>
        b.addEventListener("click", () => {
          tab = b.dataset.admTab;
          void renderAdmin();
        })
      );
      document.getElementById("admProdQ")?.addEventListener("change", (e) => {
        prodQ = e.target.value;
        void renderAdmin();
      });
      document.getElementById("admRevChk")?.addEventListener("change", (e) => {
        reviewOnly = e.target.checked;
        void renderAdmin();
      });
      root.querySelectorAll("[data-adm-ord]").forEach((sel) =>
        sel.addEventListener("change", async () => {
          await ET.apiFetch(`/api/admin/orders/${sel.dataset.admOrd}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderStatus: sel.value }),
          });
          ET.notify("Estado de pedido actualizado.", "success");
        })
      );
      document.getElementById("admImportForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const f = document.getElementById("admImportFile")?.files?.[0];
        if (!f) return;
        const fd = new FormData();
        fd.append("file", f);
        const res = await fetch("/api/admin/import", { method: "POST", body: fd, credentials: "include" });
        const json = await res.json();
        const out = document.getElementById("admImportOut");
        out.textContent = JSON.stringify(json, null, 2);
        out.classList.remove("hidden");
      });
    }

    await renderAdmin();
  }

  window.ElTurcoPages = Object.assign(window.ElTurcoPages || {}, {
    loadAdminPage,
  });
})();
