(function () {
  "use strict";
  const ET = window.ElTurco;

  async function loadCheckoutPage() {
    const selReg = document.getElementById("chkRegion");
    const selCom = document.getElementById("chkComuna");
    const populateComunas = (code) => {
      const reg = ET.CHILE_REGIONS.find((r) => r.code === code) || ET.CHILE_REGIONS[0];
      selCom.innerHTML = reg.comunas.map((c) => `<option value="${ET.escapeHtml(c)}">${ET.escapeHtml(c)}</option>`).join("");
    };
    selReg.innerHTML = ET.CHILE_REGIONS.map((r) => `<option value="${ET.escapeHtml(r.code)}">${ET.escapeHtml(r.name)}</option>`).join("");
    populateComunas("RM");
    selReg.addEventListener("change", () => populateComunas(selReg.value));

    if (ET.state.user) {
      document.getElementById("chkFirstName").value = ET.state.user.firstName || "";
      document.getElementById("chkLastName").value = ET.state.user.lastName || "";
      document.getElementById("chkEmail").value = ET.state.user.email || "";
      document.getElementById("chkPhone").value = ET.state.user.phone || "";
      document.getElementById("chkRut").value = ET.state.user.rut || "";
      document.getElementById("chkBusinessName").value = ET.state.user.businessName || "";
    }

    document.querySelectorAll('input[name="documentType"]').forEach((r) =>
      r.addEventListener("change", () => {
        const isFact = document.querySelector('input[name="documentType"]:checked')?.value === "FACTURA";
        document.getElementById("facturaFields")?.classList.toggle("hidden", !isFact);
        document.getElementById("lblDocBoleta").className = `flex items-center gap-2 p-3 rounded-xl border cursor-pointer text-xs font-bold ${!isFact ? "border-sky-500 bg-sky-50 text-slate-900" : "border-slate-200 bg-white text-slate-800"}`;
        document.getElementById("lblDocFactura").className = `flex items-center gap-2 p-3 rounded-xl border cursor-pointer text-xs font-bold ${isFact ? "border-sky-500 bg-sky-50 text-slate-900" : "border-slate-200 bg-white text-slate-800"}`;
      })
    );

    try {
      const caps = await ET.apiFetch("/api/payments/capabilities");
      const pmMount = document.getElementById("paymentMethodsContainer");
      pmMount.innerHTML = caps.methods
        .map(
          (m, idx) => `
          <label class="flex items-start gap-3 p-4 rounded-2xl border ${idx === 0 ? "border-sky-500 bg-sky-50" : "border-slate-200 bg-white"} cursor-pointer">
            <input type="radio" name="paymentMethod" value="${ET.escapeHtml(m.id)}" ${idx === 0 ? "checked" : ""} class="mt-1" />
            <div class="flex-1">
              <div class="flex items-center justify-between">
                <span class="font-bold text-sm text-slate-900">${ET.escapeHtml(m.label)}</span>
                <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${m.isSandboxOnly ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}">${m.isSandboxOnly ? "Sandbox" : "Activo"}</span>
              </div>
              <p class="text-xs text-slate-600 mt-1">${ET.escapeHtml(m.description)}</p>
            </div>
          </label>
        `
        )
        .join("");
    } catch {
      // ignore
    }

    let currentShipping = { eligible: true, cost: 0, zoneLabel: "Conchalí", reasonIfBlocked: null };

    async function refreshQuoteAndSummary() {
      const deliveryMethod = document.querySelector('input[name="deliveryMethod"]:checked')?.value || "DISPATCH";
      document.getElementById("dispatchFields")?.classList.toggle("hidden", deliveryMethod === "PICKUP");
      document.getElementById("lblDelDispatch").className = `flex items-start gap-3 p-4 rounded-2xl border cursor-pointer ${deliveryMethod === "DISPATCH" ? "border-sky-500 bg-sky-50" : "border-slate-200 bg-white"}`;
      document.getElementById("lblDelPickup").className = `flex items-start gap-3 p-4 rounded-2xl border cursor-pointer ${deliveryMethod === "PICKUP" ? "border-sky-500 bg-sky-50" : "border-slate-200 bg-white"}`;
      try {
        const res = await ET.apiFetch("/api/shipping/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deliveryMethod, regionCode: selReg.value, comuna: selCom.value }),
        });
        currentShipping = res.quote;
        const banner = document.getElementById("shippingQuoteBanner");
        if (currentShipping.eligible) {
          banner.className = "rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900";
          banner.innerHTML = `<strong>${ET.escapeHtml(currentShipping.zoneLabel)}:</strong> ${currentShipping.isFreeShipping ? "Despacho GRATIS ($0)" : ET.formatCLP(currentShipping.cost)} · ${ET.escapeHtml(currentShipping.estimatedDays)}`;
        } else {
          banner.className = "rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs font-bold text-amber-900";
          banner.textContent = currentShipping.reasonIfBlocked;
        }
      } catch {
        // ignore
      }

      const summary = ET.state.cart?.summary;
      const itemsEl = document.getElementById("checkoutCartItems");
      const totalsEl = document.getElementById("checkoutTotals");
      if (!summary || summary.lines.length === 0) {
        itemsEl.innerHTML = `<p class="text-slate-600">Tu carrito está vacío. <a href="/catalogo.html" class="text-sky-700 font-bold">Agregar productos</a></p>`;
        totalsEl.innerHTML = "";
        return;
      }
      itemsEl.innerHTML = summary.lines
        .map(
          (l) => `<div class="pt-2 first:pt-0 flex justify-between gap-2"><span><strong>${l.quantity}x</strong> ${ET.escapeHtml(l.name)}</span><strong class="tabular-nums shrink-0">${ET.formatCLP(l.lineSubtotal)}</strong></div>`
        )
        .join("");

      const shipCost = currentShipping.eligible ? currentShipping.cost : 0;
      const grandTotal = summary.totalBeforeShipping + shipCost;
      totalsEl.innerHTML = `
        <div class="flex justify-between text-slate-600"><span>Subtotal (${summary.totalUnits} un.)</span><span class="tabular-nums">${ET.formatCLP(summary.subtotal)}</span></div>
        ${summary.wholesaleSavings > 0 ? `<div class="flex justify-between text-emerald-700 font-semibold text-xs"><span>Ahorro mayorista</span><span>-${ET.formatCLP(summary.wholesaleSavings)}</span></div>` : ""}
        ${summary.couponDiscount > 0 ? `<div class="flex justify-between text-sky-700 font-semibold text-xs"><span>Cupón (${ET.escapeHtml(summary.couponCode)})</span><span>-${ET.formatCLP(summary.couponDiscount)}</span></div>` : ""}
        <div class="flex justify-between text-slate-600"><span>Despacho / Retiro</span><span class="tabular-nums font-bold">${currentShipping.eligible ? (shipCost === 0 ? "Gratis ($0)" : ET.formatCLP(shipCost)) : "No elegible"}</span></div>
        <div class="flex justify-between font-display font-extrabold text-xl text-slate-900 border-t pt-2"><span>Total</span><span class="tabular-nums">${ET.formatCLP(grandTotal)}</span></div>
      `;
    }

    document.querySelectorAll('input[name="deliveryMethod"]').forEach((r) => r.addEventListener("change", refreshQuoteAndSummary));
    selCom.addEventListener("change", refreshQuoteAndSummary);
    window.addEventListener("elturco:cart-updated", refreshQuoteAndSummary);

    document.getElementById("btnChkApplyCoupon")?.addEventListener("click", async () => {
      const code = document.getElementById("chkCouponInput")?.value.trim();
      if (code) {
        await ET.cartAction({ action: "applyCoupon", code });
        await refreshQuoteAndSummary();
      }
    });

    await refreshQuoteAndSummary();

    document.getElementById("checkoutForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("checkoutErrorBox");
      errEl.classList.add("hidden");
      const rutVal = document.getElementById("chkRut").value.trim();
      if (rutVal && !ET.validateRut(rutVal)) {
        errEl.textContent = "El RUT ingresado no es válido.";
        errEl.classList.remove("hidden");
        return;
      }

      try {
        const payload = {
          customerFirstName: document.getElementById("chkFirstName").value,
          customerLastName: document.getElementById("chkLastName").value,
          customerEmail: document.getElementById("chkEmail").value,
          customerPhone: document.getElementById("chkPhone").value,
          customerRut: rutVal ? ET.formatRut(rutVal) : "",
          documentType: document.querySelector('input[name="documentType"]:checked')?.value || "BOLETA",
          businessName: document.getElementById("chkBusinessName").value,
          businessGiro: document.getElementById("chkBusinessGiro").value,
          deliveryMethod: document.querySelector('input[name="deliveryMethod"]:checked')?.value || "DISPATCH",
          regionCode: selReg.value,
          comuna: selCom.value,
          streetAddress: document.getElementById("chkAddress").value,
          deliveryReference: document.getElementById("chkReference").value,
          paymentMethod: document.querySelector('input[name="paymentMethod"]:checked')?.value || "TRANSFERENCIA_RETIRO",
          notes: document.getElementById("chkNotes").value,
        };

        const res = await ET.apiFetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        await ET.refreshCart();
        document.getElementById("checkoutForm").classList.add("hidden");
        const conf = document.getElementById("checkoutConfirmedPanel");
        conf.classList.remove("hidden");
        conf.innerHTML = `
          <div class="bg-white rounded-3xl border border-emerald-200 p-8 space-y-4 max-w-3xl mx-auto">
            <p class="text-xs font-extrabold uppercase text-emerald-700">Pedido Confirmado</p>
            <h2 class="font-display text-3xl font-extrabold text-slate-900">Orden ${ET.escapeHtml(res.order.orderNumber)}</h2>
            ${res.payment.sandboxNotice ? `<div class="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs font-bold text-amber-950">${ET.escapeHtml(res.payment.sandboxNotice)}</div>` : ""}
            <p class="text-sm text-slate-700">${ET.escapeHtml(res.payment.instructions)}</p>
            <p class="text-xs text-slate-600">Documento: <strong>${ET.escapeHtml(res.order.documentType)}</strong> · Referencia: <code>${ET.escapeHtml(res.payment.paymentReference)}</code> · Total: <strong>${ET.formatCLP(res.order.total)}</strong></p>
            <div class="flex gap-3 pt-2">
              <a href="/seguimiento.html?order=${encodeURIComponent(res.order.orderNumber)}&email=${encodeURIComponent(res.order.customerEmail)}" class="bg-[#0B1220] text-white font-bold px-5 py-3 rounded-xl text-sm">Ver Seguimiento</a>
              <a href="/catalogo.html" class="border border-slate-300 px-5 py-3 rounded-xl text-sm font-bold">Seguir comprando</a>
            </div>
          </div>
        `;
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });
  }

  async function loadB2BPage() {
    const ws = document.getElementById("b2bWorkspace");
    let currentTab = "quick";
    let staged = [];
    let budgetLimit = 150000;

    async function renderTab() {
      document.querySelectorAll(".b2b-tab-btn").forEach((b) => {
        const active = b.dataset.b2bTab === currentTab;
        b.className = `b2b-tab-btn px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer ${active ? "bg-[#0B1220] text-white" : "text-slate-700 hover:bg-slate-100"}`;
      });

      if (currentTab === "quick" || currentTab === "budget") {
        const total = staged.reduce((s, r) => s + r.wholesalePrice * r.quantity, 0);
        const pct = Math.min(100, Math.round((total / Math.max(1, budgetLimit)) * 100));
        ws.innerHTML = `
          ${currentTab === "budget" ? `
            <div class="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
              <div class="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h2 class="font-display font-bold text-base text-amber-950">Planificador por Presupuesto Máximo</h2>
                  <p class="text-xs text-amber-900">Define tu tope de inversión y optimiza tu reposición sin pasarte.</p>
                </div>
                <div class="flex items-center gap-2">
                  <label for="b2bBudgetInput" class="text-xs font-bold">Tope $:</label>
                  <input id="b2bBudgetInput" type="number" min="10000" step="10000" value="${budgetLimit}" class="w-32 px-3 py-1.5 rounded-xl border border-amber-300 bg-white font-bold text-sm" />
                </div>
              </div>
              <div class="w-full h-3 bg-amber-200 rounded-full overflow-hidden"><div class="h-full ${pct > 95 ? "bg-rose-500" : "bg-emerald-600"}" style="width:${pct}%"></div></div>
              <div class="flex justify-between text-xs font-bold"><span>Usado: ${ET.formatCLP(total)} (${pct}%)</span><span>Disponible: ${ET.formatCLP(Math.max(0, budgetLimit - total))}</span></div>
            </div>
          ` : ""}
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h2 class="font-display font-bold text-base text-slate-900">Buscar Productos por Nombre o SKU</h2>
              <input id="b2bSearchInput" aria-label="Buscar productos mayoristas por nombre o SKU" placeholder="Ej. T010026, Omo, Quix, Confort..." class="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none" />
              <div id="b2bSearchResults" class="divide-y divide-slate-100 max-h-72 overflow-y-auto"></div>
              <div class="border-t pt-4 space-y-2">
                <label for="b2bPasteArea" class="text-xs font-bold text-slate-700">Pegar lote rápido (<code>SKU, CANTIDAD</code> por línea)</label>
                <textarea id="b2bPasteArea" rows="3" placeholder="T010026, 6&#10;T020006, 12" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"></textarea>
                <button id="btnB2bBulkPaste" type="button" class="bg-sky-600 text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">Cargar SKUs al Carrito</button>
              </div>
            </div>
            <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h3 class="font-display font-bold text-base">Pedido Mayorista Armado (${staged.reduce((s, r) => s + r.quantity, 0)} un.)</h3>
              <div class="space-y-2 max-h-72 overflow-y-auto">
                ${staged.length === 0 ? `<p class="text-xs text-slate-600 py-4 text-center">Busca y agrega productos desde la izquierda.</p>` : staged.map((r, idx) => `
                  <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div class="min-w-0 flex-1"><p class="font-bold truncate">${ET.escapeHtml(r.name)}</p><p class="text-slate-600">${ET.formatCLP(r.wholesalePrice)} c/u</p></div>
                    <input type="number" min="1" value="${r.quantity}" data-b2b-idx="${idx}" aria-label="Cantidad de ${ET.escapeHtml(r.name)}" class="w-14 px-2 py-1 rounded border bg-white text-center font-bold" />
                    <button type="button" data-b2b-del="${idx}" aria-label="Quitar ${ET.escapeHtml(r.name)}" class="text-rose-600 font-bold px-1 cursor-pointer">✕</button>
                  </div>
                `).join("")}
              </div>
              <div class="border-t pt-3 flex justify-between font-display font-extrabold text-lg"><span>Total Mayorista</span><span>${ET.formatCLP(total)}</span></div>
              <button id="btnB2bToCart" type="button" ${staged.length === 0 ? "disabled" : ""} class="w-full bg-[#0B1220] hover:bg-sky-700 disabled:bg-slate-200 text-white text-xs font-bold py-3 rounded-xl cursor-pointer">Pasar Todo al Carrito</button>
            </div>
          </div>
        `;

        document.getElementById("b2bBudgetInput")?.addEventListener("change", (e) => {
          budgetLimit = Math.max(10000, Number(e.target.value) || 10000);
          renderTab();
        });
        document.getElementById("btnB2bBulkPaste")?.addEventListener("click", async () => {
          const lines = document.getElementById("b2bPasteArea").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const items = lines.map((l) => {
            const parts = l.split(/[,\t;\s]+/).filter(Boolean);
            return { sku: parts[0], quantity: Math.max(1, Number(parts[1] || 6)) };
          }).filter((x) => x.sku);
          if (items.length > 0) await ET.bulkAddToCart(items);
        });
        document.getElementById("btnB2bToCart")?.addEventListener("click", () => {
          if (staged.length > 0) ET.bulkAddToCart(staged.map((r) => ({ productId: r.id, quantity: r.quantity })));
        });
        ws.querySelectorAll("[data-b2b-idx]").forEach((inp) =>
          inp.addEventListener("change", () => {
            staged[Number(inp.dataset.b2bIdx)].quantity = Math.max(1, Number(inp.value) || 1);
            renderTab();
          })
        );
        ws.querySelectorAll("[data-b2b-del]").forEach((btn) =>
          btn.addEventListener("click", () => {
            staged.splice(Number(btn.dataset.b2bDel), 1);
            renderTab();
          })
        );

        const sInput = document.getElementById("b2bSearchInput");
        let sTimer = null;
        sInput?.addEventListener("input", () => {
          clearTimeout(sTimer);
          const q = sInput.value.trim();
          if (q.length < 2) return;
          sTimer = setTimeout(async () => {
            const data = await ET.apiFetch(`/api/products?q=${encodeURIComponent(q)}&inStock=1&pageSize=10`);
            const box = document.getElementById("b2bSearchResults");
            box.innerHTML = (data.items || [])
              .map(
                (p, i) => `
                <div class="p-3 flex items-center justify-between gap-2">
                  <div class="min-w-0"><p class="text-xs font-bold truncate">${ET.escapeHtml(p.name)}</p><p class="text-[11px] text-slate-600">SKU ${ET.escapeHtml(p.sku)} · Mayorista ${ET.formatCLP(p.wholesalePrice)}</p></div>
                  <button type="button" data-b2b-pick="${i}" class="bg-[#0B1220] text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer">+6 un.</button>
                </div>
              `
              )
              .join("");
            box.querySelectorAll("[data-b2b-pick]").forEach((btn) =>
              btn.addEventListener("click", () => {
                const p = data.items[Number(btn.dataset.b2bPick)];
                const qty = p.wholesaleMinQty || 6;
                if (currentTab === "budget" && total + p.wholesalePrice * qty > budgetLimit) {
                  ET.notify("Excede el presupuesto máximo definido.", "error");
                  return;
                }
                const ex = staged.find((x) => x.id === p.id);
                if (ex) ex.quantity += qty;
                else staged.push({ id: p.id, sku: p.sku, name: p.name, wholesalePrice: p.wholesalePrice, quantity: qty });
                renderTab();
              })
            );
          }, 220);
        });
      } else if (currentTab === "lists") {
        if (!ET.state.user) {
          ws.innerHTML = `<div class="bg-white rounded-2xl border p-8 text-center text-sm"><a href="/cliente.html" class="text-sky-700 font-bold underline">Inicia sesión</a> para administrar tus listas frecuentes de abastecimiento.</div>`;
          return;
        }
        const data = await ET.apiFetch("/api/supply-lists");
        ws.innerHTML = `
          <div class="bg-white rounded-2xl border p-6 space-y-4">
            <h2 class="font-display font-bold text-lg">Tus Listas de Abastecimiento</h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${(data.lists || []).map((l) => `
                <div class="rounded-2xl border p-4 space-y-3">
                  <div class="flex justify-between"><strong>${ET.escapeHtml(l.name)}</strong><span class="text-xs text-slate-600">${l.items.length} productos</span></div>
                  <button type="button" data-list-load="${ET.escapeHtml(l.id)}" class="w-full bg-[#0B1220] text-white text-xs font-bold py-2.5 rounded-xl cursor-pointer">Cargar Lista al Carrito</button>
                </div>
              `).join("") || `<p class="text-xs text-slate-600">Sin listas guardadas todavía.</p>`}
            </div>
          </div>
        `;
        ws.querySelectorAll("[data-list-load]").forEach((btn) =>
          btn.addEventListener("click", async () => {
            await ET.apiFetch(`/api/supply-lists/${btn.dataset.listLoad}/to-cart`, { method: "POST" });
            await ET.refreshCart();
            ET.openCartDrawer();
          })
        );
      } else if (currentTab === "reorder") {
        if (!ET.state.user) {
          ws.innerHTML = `<div class="bg-white rounded-2xl border p-8 text-center text-sm"><a href="/cliente.html" class="text-sky-700 font-bold underline">Inicia sesión</a> para repetir pedidos anteriores.</div>`;
          return;
        }
        const data = await ET.apiFetch("/api/orders");
        ws.innerHTML = `
          <div class="bg-white rounded-2xl border p-6 space-y-3">
            <h2 class="font-display font-bold text-lg">Repetir mi Pedido (Verifica Stock y Precios Actuales)</h2>
            ${(data.orders || []).map((o) => `
              <div class="rounded-xl border p-4 flex flex-wrap justify-between items-center gap-3">
                <div><strong>${ET.escapeHtml(o.orderNumber)}</strong><p class="text-xs text-slate-600">${new Date(o.createdAt).toLocaleDateString("es-CL")} · ${ET.formatCLP(o.total)}</p></div>
                <button type="button" data-reorder-num="${ET.escapeHtml(o.orderNumber)}" class="bg-[#0B1220] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">Repetir Pedido</button>
              </div>
            `).join("") || `<p class="text-xs text-slate-600">Aún no registras pedidos en esta cuenta.</p>`}
          </div>
        `;
        ws.querySelectorAll("[data-reorder-num]").forEach((btn) =>
          btn.addEventListener("click", async () => {
            await ET.apiFetch(`/api/orders/${encodeURIComponent(btn.dataset.reorderNum)}/reorder`, { method: "POST" });
            await ET.refreshCart();
            ET.openCartDrawer();
          })
        );
      }
    }

    document.querySelectorAll(".b2b-tab-btn").forEach((b) =>
      b.addEventListener("click", () => {
        currentTab = b.dataset.b2bTab;
        void renderTab();
      })
    );
    await renderTab();
  }

  async function loadCotizacionPage() {
    const root = document.getElementById("quoteBuilderRoot");
    let quoteRows = (ET.state.cart?.summary?.lines || []).map((l) => ({
      sku: l.sku,
      name: l.name,
      quantity: Math.max(6, l.quantity),
      unitPrice: l.wholesaleUnitPrice,
    }));

    function renderQuote() {
      const grossTotal = quoteRows.reduce((s, r) => s + r.quantity * r.unitPrice, 0);
      const netTotal = Math.round(grossTotal / 1.19);
      const ivaTotal = grossTotal - netTotal;

      root.innerHTML = `
        <div class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 class="font-display font-bold text-base">Agregar Productos a la Cotización</h2>
          <input id="qSearchInput" aria-label="Buscar producto por nombre o SKU para cotizar" placeholder="Buscar por nombre o SKU..." class="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none no-print" />
          <div id="qSearchResults" class="divide-y divide-slate-100 max-h-60 overflow-y-auto no-print"></div>

          <div class="border-t pt-4">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 text-slate-600 uppercase">
                <tr><th class="p-2">SKU</th><th class="p-2">Producto</th><th class="p-2">Cant.</th><th class="p-2">P. Unit Mayor</th><th class="p-2 text-right">Subtotal</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${quoteRows.length === 0 ? `<tr><td colspan="5" class="p-4 text-center text-slate-500">Agrega productos para cotizar.</td></tr>` : quoteRows.map((r, i) => `
                  <tr>
                    <td class="p-2 font-mono">${ET.escapeHtml(r.sku)}</td>
                    <td class="p-2 font-bold">${ET.escapeHtml(r.name)}</td>
                    <td class="p-2"><input type="number" min="1" value="${r.quantity}" data-q-qty="${i}" aria-label="Cantidad de ${ET.escapeHtml(r.name)}" class="w-14 px-1.5 py-1 border rounded text-center font-bold" /></td>
                    <td class="p-2 tabular-nums">${ET.formatCLP(r.unitPrice)}</td>
                    <td class="p-2 text-right font-bold tabular-nums">${ET.formatCLP(r.quantity * r.unitPrice)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
          <div class="border-t pt-3 space-y-1 text-xs text-right">
            <p>Total Neto Estimado: <strong>${ET.formatCLP(netTotal)}</strong></p>
            <p>IVA (19%): <strong>${ET.formatCLP(ivaTotal)}</strong></p>
            <p class="font-display text-lg font-extrabold text-slate-900">Total Cotización (IVA inc.): ${ET.formatCLP(grossTotal)}</p>
          </div>
        </div>

        <form id="qSubmitForm" class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3 no-print">
          <h2 class="font-display font-bold text-base">Enviar Cotización Formal a Bodega</h2>
          <div id="qFeedback" class="hidden rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-900"></div>
          <input id="qContact" required aria-label="Nombre de contacto" placeholder="Nombre de contacto *" value="${ET.escapeHtml(ET.state.user ? `${ET.state.user.firstName} ${ET.state.user.lastName}` : "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qBusiness" aria-label="Razón Social o Almacén" placeholder="Razón Social / Almacén" value="${ET.escapeHtml(ET.state.user?.businessName || "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qRut" aria-label="RUT Empresa" placeholder="RUT Empresa" value="${ET.escapeHtml(ET.state.user?.rut || "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qEmail" type="email" required aria-label="Correo electrónico" placeholder="Correo electrónico *" value="${ET.escapeHtml(ET.state.user?.email || "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qPhone" required aria-label="Teléfono o WhatsApp" placeholder="Teléfono / WhatsApp *" value="${ET.escapeHtml(ET.state.user?.phone || "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <textarea id="qMsg" rows="2" aria-label="Comentarios de despacho o volumen" placeholder="Comentarios de despacho o volumen..." class="w-full px-3 py-2 rounded-xl border text-xs"></textarea>
          <button type="submit" class="w-full bg-[#0B1220] hover:bg-sky-700 text-white text-xs font-bold py-3 rounded-xl cursor-pointer">Registrar Cotización Formal</button>
        </form>
      `;

      root.querySelectorAll("[data-q-qty]").forEach((inp) =>
        inp.addEventListener("change", () => {
          quoteRows[Number(inp.dataset.qQty)].quantity = Math.max(1, Number(inp.value) || 1);
          renderQuote();
        })
      );

      let qt = null;
      const qi = document.getElementById("qSearchInput");
      qi?.addEventListener("input", () => {
        clearTimeout(qt);
        if (qi.value.trim().length < 2) return;
        qt = setTimeout(async () => {
          const res = await ET.apiFetch(`/api/products?q=${encodeURIComponent(qi.value.trim())}&inStock=1&pageSize=8`);
          const box = document.getElementById("qSearchResults");
          box.innerHTML = (res.items || [])
            .map((p, i) => `<div class="p-2 flex justify-between items-center text-xs"><span><strong>${ET.escapeHtml(p.sku)}</strong> · ${ET.escapeHtml(p.name)}</span><button type="button" data-q-add="${i}" class="bg-sky-600 text-white font-bold px-2.5 py-1 rounded-lg cursor-pointer">+6</button></div>`)
            .join("");
          box.querySelectorAll("[data-q-add]").forEach((btn) =>
            btn.addEventListener("click", () => {
              const p = res.items[Number(btn.dataset.qAdd)];
              const ex = quoteRows.find((r) => r.sku === p.sku);
              if (ex) ex.quantity += 6;
              else quoteRows.push({ sku: p.sku, name: p.name, quantity: 6, unitPrice: p.wholesalePrice });
              renderQuote();
            })
          );
        }, 200);
      });

      document.getElementById("qSubmitForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const res = await ET.apiFetch("/api/quotes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contactName: document.getElementById("qContact").value,
              businessName: document.getElementById("qBusiness").value,
              rut: document.getElementById("qRut").value,
              email: document.getElementById("qEmail").value,
              phone: document.getElementById("qPhone").value,
              message: document.getElementById("qMsg").value,
              items: quoteRows,
            }),
          });
          const fb = document.getElementById("qFeedback");
          fb.textContent = `Cotización registrada con folio ${res.quote.quoteNumber}.`;
          fb.classList.remove("hidden");
        } catch (err) {
          ET.notify(err.message, "error");
        }
      });
    }

    document.getElementById("btnPrintQuote")?.addEventListener("click", () => window.print());
    document.getElementById("btnDownloadQuoteCsv")?.addEventListener("click", () => {
      const header = "SKU,Producto,Cantidad,Precio Mayorista CLP,Subtotal CLP";
      const lines = quoteRows.map((r) => `"${r.sku}","${r.name.replace(/"/g, '""')}",${r.quantity},${r.unitPrice},${r.quantity * r.unitPrice}`);
      const blob = new Blob(["\uFEFF" + [header, ...lines].join("\r\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "cotizacion-elturco.csv";
      a.click();
      URL.revokeObjectURL(url);
    });

    renderQuote();
  }

  async function loadClientePage() {
    const root = document.getElementById("clienteRoot");
    if (!ET.state.user) {
      root.innerHTML = `
        <div class="max-w-lg mx-auto bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-5">
          <div class="flex border-b">
            <button type="button" id="tabBtnLogin" class="flex-1 pb-3 text-sm font-extrabold border-b-2 border-sky-600 text-sky-700 cursor-pointer">Iniciar Sesión</button>
            <button type="button" id="tabBtnReg" class="flex-1 pb-3 text-sm font-extrabold border-b-2 border-transparent text-slate-600 cursor-pointer">Crear Cuenta / Comerciante</button>
          </div>
          <div id="authErr" class="hidden rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-700"></div>

          <form id="loginForm" class="space-y-4">
            <input id="lEmail" type="email" required aria-label="Correo electrónico" placeholder="Correo electrónico" class="w-full px-3.5 py-2.5 rounded-xl border text-sm" />
            <input id="lPass" type="password" required aria-label="Contraseña" placeholder="Contraseña" class="w-full px-3.5 py-2.5 rounded-xl border text-sm" />
            <button type="submit" class="w-full bg-[#0B1220] hover:bg-sky-700 text-white font-bold py-3.5 rounded-xl text-sm cursor-pointer">Ingresar</button>
          </form>

          <form id="regForm" class="hidden space-y-3">
            <div class="grid grid-cols-2 gap-2">
              <input id="rFirst" required aria-label="Nombre" placeholder="Nombre *" class="px-3 py-2 rounded-xl border text-sm" />
              <input id="rLast" required aria-label="Apellido" placeholder="Apellido *" class="px-3 py-2 rounded-xl border text-sm" />
            </div>
            <input id="rEmail" type="email" required aria-label="Correo" placeholder="Correo *" class="w-full px-3 py-2 rounded-xl border text-sm" />
            <input id="rPhone" required aria-label="Teléfono o WhatsApp" placeholder="Teléfono / WhatsApp *" class="w-full px-3 py-2 rounded-xl border text-sm" />
            <input id="rPass" type="password" minlength="8" required aria-label="Contraseña" placeholder="Contraseña (mín. 8 caracteres) *" class="w-full px-3 py-2 rounded-xl border text-sm" />
            <label class="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold cursor-pointer">
              <input id="rWholesale" type="checkbox" /> Soy comerciante / quiero solicitar acceso mayorista
            </label>
            <div id="rMerchantBox" class="hidden space-y-2">
              <input id="rRut" aria-label="RUT Empresa o Personal" placeholder="RUT Empresa o Personal *" class="w-full px-3 py-2 rounded-xl border text-sm" />
              <input id="rBizName" aria-label="Nombre Almacén o Razón Social" placeholder="Nombre Almacén / Razón Social" class="w-full px-3 py-2 rounded-xl border text-sm" />
              <input id="rBizGiro" aria-label="Giro Comercial" placeholder="Giro Comercial" class="w-full px-3 py-2 rounded-xl border text-sm" />
            </div>
            <button type="submit" class="w-full bg-sky-600 text-white font-bold py-3 rounded-xl text-sm cursor-pointer">Crear Cuenta</button>
          </form>
        </div>
      `;

      document.getElementById("tabBtnLogin")?.addEventListener("click", () => {
        document.getElementById("loginForm").classList.remove("hidden");
        document.getElementById("regForm").classList.add("hidden");
      });
      document.getElementById("tabBtnReg")?.addEventListener("click", () => {
        document.getElementById("regForm").classList.remove("hidden");
        document.getElementById("loginForm").classList.add("hidden");
      });
      document.getElementById("rWholesale")?.addEventListener("change", (e) => {
        document.getElementById("rMerchantBox").classList.toggle("hidden", !e.target.checked);
      });

      document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const res = await ET.apiFetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: document.getElementById("lEmail").value, password: document.getElementById("lPass").value }),
          });
          window.location.href = ["ADMIN", "SUPER_ADMIN", "STAFF"].includes(res.user.role) ? "/admin.html" : "/cliente.html";
        } catch (err) {
          const el = document.getElementById("authErr");
          el.textContent = err.message;
          el.classList.remove("hidden");
        }
      });

      document.getElementById("regForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await ET.apiFetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              firstName: document.getElementById("rFirst").value,
              lastName: document.getElementById("rLast").value,
              email: document.getElementById("rEmail").value,
              phone: document.getElementById("rPhone").value,
              password: document.getElementById("rPass").value,
              requestWholesale: document.getElementById("rWholesale").checked,
              rut: document.getElementById("rRut").value,
              businessName: document.getElementById("rBizName").value,
              businessGiro: document.getElementById("rBizGiro").value,
            }),
          });
          window.location.reload();
        } catch (err) {
          const el = document.getElementById("authErr");
          el.textContent = err.message;
          el.classList.remove("hidden");
        }
      });
      return;
    }

    const u = ET.state.user;
    const isAdmin = ["ADMIN", "SUPER_ADMIN", "STAFF"].includes(u.role);
    const { orders } = await ET.apiFetch("/api/orders").catch(() => ({ orders: [] }));

    root.innerHTML = `
      <div class="space-y-6">
        <div class="bg-white rounded-3xl border p-6 flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 class="font-display text-2xl font-extrabold">${ET.escapeHtml(u.firstName)} ${ET.escapeHtml(u.lastName)}</h1>
            <p class="text-xs text-slate-600">${ET.escapeHtml(u.email)} · Rol ${ET.escapeHtml(u.role)} · Mayorista: ${ET.escapeHtml(u.wholesaleStatus)}</p>
          </div>
          <div class="flex gap-2">
            ${isAdmin ? `<a href="/admin.html" class="bg-amber-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl">Panel Admin</a>` : ""}
            <a href="/para-tu-negocio.html" class="bg-sky-600 text-white font-bold text-xs px-4 py-2.5 rounded-xl">Portal Negocios</a>
            <button id="btnLogout" type="button" class="border border-slate-300 text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer">Cerrar Sesión</button>
          </div>
        </div>

        <div class="bg-white rounded-2xl border p-6 space-y-3">
          <h2 class="font-display font-bold text-lg">Tus Pedidos Recientes</h2>
          ${(orders || []).map((o) => `
            <div class="rounded-xl border p-4 flex flex-wrap justify-between items-center gap-3 text-xs">
              <div><strong>${ET.escapeHtml(o.orderNumber)}</strong> · ${ET.escapeHtml(o.orderStatus)}<p class="text-slate-600">${new Date(o.createdAt).toLocaleString("es-CL")} · ${ET.formatCLP(o.total)}</p></div>
              <div class="flex gap-2">
                <button type="button" data-cl-reorder="${ET.escapeHtml(o.orderNumber)}" class="bg-[#0B1220] text-white font-bold px-3 py-2 rounded-lg cursor-pointer">Repetir Pedido</button>
                <a href="/seguimiento.html?order=${encodeURIComponent(o.orderNumber)}" class="border px-3 py-2 rounded-lg font-bold">Seguimiento</a>
              </div>
            </div>
          `).join("") || `<p class="text-xs text-slate-600">Todavía no registras compras.</p>`}
        </div>
      </div>
    `;

    document.getElementById("btnLogout")?.addEventListener("click", async () => {
      await ET.apiFetch("/api/auth/logout", { method: "POST" });
      window.location.reload();
    });
    root.querySelectorAll("[data-cl-reorder]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        await ET.apiFetch(`/api/orders/${encodeURIComponent(btn.dataset.clReorder)}/reorder`, { method: "POST" });
        await ET.refreshCart();
        ET.openCartDrawer();
      })
    );
  }

  async function loadTrackingPage() {
    const sp = new URLSearchParams(window.location.search);
    const oInput = document.getElementById("trackOrderInput");
    const eInput = document.getElementById("trackEmailInput");
    const resBox = document.getElementById("trackingResult");
    oInput.value = sp.get("order") || "";
    eInput.value = sp.get("email") || "";

    const lookup = async () => {
      const num = oInput.value.trim();
      if (!num) return;
      try {
        const { order: o } = await ET.apiFetch(`/api/orders/${encodeURIComponent(num)}?email=${encodeURIComponent(eInput.value.trim())}`);
        resBox.innerHTML = `
          <div class="rounded-2xl border p-5 space-y-4 mt-4 bg-slate-50">
            <div class="flex justify-between items-center">
              <div><h2 class="font-display text-xl font-extrabold">${ET.escapeHtml(o.orderNumber)}</h2><p class="text-xs text-slate-600">${ET.escapeHtml(o.streetAddress)}, ${ET.escapeHtml(o.comuna)}</p></div>
              <div class="text-right"><span class="bg-sky-100 text-sky-900 text-xs font-extrabold px-3 py-1 rounded-full">${ET.escapeHtml(o.orderStatus)}</span><p class="font-bold mt-1">${ET.formatCLP(o.total)}</p></div>
            </div>
            <div class="space-y-1.5 text-xs">
              ${o.statusHistory.map((h) => `<div class="bg-white p-2.5 rounded-lg border flex justify-between"><span><strong>${ET.escapeHtml(h.status)}:</strong> ${ET.escapeHtml(h.note)}</span><span class="text-slate-600">${new Date(h.createdAt).toLocaleString("es-CL")}</span></div>`).join("")}
            </div>
          </div>
        `;
      } catch (err) {
        resBox.innerHTML = `<p class="text-xs text-rose-600 font-bold mt-3">${ET.escapeHtml(err.message)}</p>`;
      }
    };

    document.getElementById("trackingForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      void lookup();
    });
    if (oInput.value) await lookup();
  }

  async function loadContactoPage() {
    document.getElementById("contactForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await ET.apiFetch("/api/quotes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contactName: document.getElementById("cntName").value,
            businessName: document.getElementById("cntBusiness").value,
            email: document.getElementById("cntEmail").value,
            phone: document.getElementById("cntPhone").value,
            message: document.getElementById("cntMessage").value,
            items: [],
          }),
        });
        const box = document.getElementById("contactSuccessBox");
        box.textContent = `Solicitud registrada con folio ${res.quote.quoteNumber}. Te contactaremos a la brevedad.`;
        box.classList.remove("hidden");
        e.target.reset();
      } catch (err) {
        ET.notify(err.message, "error");
      }
    });
  }

  window.ElTurcoPages = Object.assign(window.ElTurcoPages || {}, {
    loadCheckoutPage,
    loadB2BPage,
    loadCotizacionPage,
    loadClientePage,
    loadTrackingPage,
    loadContactoPage,
  });
})();
