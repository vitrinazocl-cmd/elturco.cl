"use strict";(function(){"use strict";const e=window.ElTurco;async function g(){const i=document.getElementById("chkRegion"),n=document.getElementById("chkComuna"),u=a=>{const t=e.CHILE_REGIONS.find(l=>l.code===a)||e.CHILE_REGIONS[0];n.innerHTML=t.comunas.map(l=>`<option value="${e.escapeHtml(l)}">${e.escapeHtml(l)}</option>`).join("")};i.innerHTML=e.CHILE_REGIONS.map(a=>`<option value="${e.escapeHtml(a.code)}">${e.escapeHtml(a.name)}</option>`).join(""),u("RM"),i.addEventListener("change",()=>u(i.value)),e.state.user&&(document.getElementById("chkFirstName").value=e.state.user.firstName||"",document.getElementById("chkLastName").value=e.state.user.lastName||"",document.getElementById("chkEmail").value=e.state.user.email||"",document.getElementById("chkPhone").value=e.state.user.phone||"",document.getElementById("chkRut").value=e.state.user.rut||"",document.getElementById("chkBusinessName").value=e.state.user.businessName||""),document.querySelectorAll('input[name="documentType"]').forEach(a=>a.addEventListener("change",()=>{const t=document.querySelector('input[name="documentType"]:checked')?.value==="FACTURA";document.getElementById("facturaFields")?.classList.toggle("hidden",!t),document.getElementById("lblDocBoleta").className=`flex items-center gap-2 p-3 rounded-xl border cursor-pointer text-xs font-bold ${t?"border-slate-200 bg-white text-slate-800":"border-sky-500 bg-sky-50 text-slate-900"}`,document.getElementById("lblDocFactura").className=`flex items-center gap-2 p-3 rounded-xl border cursor-pointer text-xs font-bold ${t?"border-sky-500 bg-sky-50 text-slate-900":"border-slate-200 bg-white text-slate-800"}`}));try{const a=await e.apiFetch("/api/payments/capabilities"),t=document.getElementById("paymentMethodsContainer");t.innerHTML=a.methods.map((l,o)=>`
          <label class="flex items-start gap-3 p-4 rounded-2xl border ${o===0?"border-sky-500 bg-sky-50":"border-slate-200 bg-white"} cursor-pointer">
            <input type="radio" name="paymentMethod" value="${e.escapeHtml(l.id)}" ${o===0?"checked":""} class="mt-1" />
            <div class="flex-1">
              <div class="flex items-center justify-between">
                <span class="font-bold text-sm text-slate-900">${e.escapeHtml(l.label)}</span>
                <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${l.isSandboxOnly?"bg-amber-100 text-amber-800":"bg-emerald-100 text-emerald-800"}">${l.isSandboxOnly?"Sandbox":"Activo"}</span>
              </div>
              <p class="text-xs text-slate-600 mt-1">${e.escapeHtml(l.description)}</p>
            </div>
          </label>
        `).join("")}catch{}let d={eligible:!0,cost:0,zoneLabel:"Conchalí",reasonIfBlocked:null};async function r(){const a=document.querySelector('input[name="deliveryMethod"]:checked')?.value||"DISPATCH";document.getElementById("dispatchFields")?.classList.toggle("hidden",a==="PICKUP"),document.getElementById("lblDelDispatch").className=`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer ${a==="DISPATCH"?"border-sky-500 bg-sky-50":"border-slate-200 bg-white"}`,document.getElementById("lblDelPickup").className=`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer ${a==="PICKUP"?"border-sky-500 bg-sky-50":"border-slate-200 bg-white"}`;try{d=(await e.apiFetch("/api/shipping/quote",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({deliveryMethod:a,regionCode:i.value,comuna:n.value})})).quote;const p=document.getElementById("shippingQuoteBanner");d.eligible?(p.className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900",p.innerHTML=`<strong>${e.escapeHtml(d.zoneLabel)}:</strong> ${d.isFreeShipping?"Despacho GRATIS ($0)":e.formatCLP(d.cost)} · ${e.escapeHtml(d.estimatedDays)}`):(p.className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs font-bold text-amber-900",p.textContent=d.reasonIfBlocked)}catch{}const t=e.state.cart?.summary,l=document.getElementById("checkoutCartItems"),o=document.getElementById("checkoutTotals");if(!t||t.lines.length===0){l.innerHTML='<p class="text-slate-600">Tu carrito está vacío. <a href="/catalogo.html" class="text-sky-700 font-bold">Agregar productos</a></p>',o.innerHTML="";return}l.innerHTML=t.lines.map(m=>`<div class="pt-2 first:pt-0 flex justify-between gap-2"><span><strong>${m.quantity}x</strong> ${e.escapeHtml(m.name)}</span><strong class="tabular-nums shrink-0">${e.formatCLP(m.lineSubtotal)}</strong></div>`).join("");const s=d.eligible?d.cost:0,c=t.totalBeforeShipping+s;o.innerHTML=`
        <div class="flex justify-between text-slate-600"><span>Subtotal (${t.totalUnits} un.)</span><span class="tabular-nums">${e.formatCLP(t.subtotal)}</span></div>
        ${t.wholesaleSavings>0?`<div class="flex justify-between text-emerald-700 font-semibold text-xs"><span>Ahorro mayorista</span><span>-${e.formatCLP(t.wholesaleSavings)}</span></div>`:""}
        ${t.couponDiscount>0?`<div class="flex justify-between text-sky-700 font-semibold text-xs"><span>Cupón (${e.escapeHtml(t.couponCode)})</span><span>-${e.formatCLP(t.couponDiscount)}</span></div>`:""}
        <div class="flex justify-between text-slate-600"><span>Despacho / Retiro</span><span class="tabular-nums font-bold">${d.eligible?s===0?"Gratis ($0)":e.formatCLP(s):"No elegible"}</span></div>
        <div class="flex justify-between font-display font-extrabold text-xl text-slate-900 border-t pt-2"><span>Total</span><span class="tabular-nums">${e.formatCLP(c)}</span></div>
      `}document.querySelectorAll('input[name="deliveryMethod"]').forEach(a=>a.addEventListener("change",r)),n.addEventListener("change",r),window.addEventListener("elturco:cart-updated",r),document.getElementById("btnChkApplyCoupon")?.addEventListener("click",async()=>{const a=document.getElementById("chkCouponInput")?.value.trim();a&&(await e.cartAction({action:"applyCoupon",code:a}),await r())}),await r(),document.getElementById("checkoutForm")?.addEventListener("submit",async a=>{a.preventDefault();const t=document.getElementById("checkoutErrorBox");t.classList.add("hidden");const l=document.getElementById("chkRut").value.trim();if(l&&!e.validateRut(l)){t.textContent="El RUT ingresado no es válido.",t.classList.remove("hidden");return}try{const o={customerFirstName:document.getElementById("chkFirstName").value,customerLastName:document.getElementById("chkLastName").value,customerEmail:document.getElementById("chkEmail").value,customerPhone:document.getElementById("chkPhone").value,customerRut:l?e.formatRut(l):"",documentType:document.querySelector('input[name="documentType"]:checked')?.value||"BOLETA",businessName:document.getElementById("chkBusinessName").value,businessGiro:document.getElementById("chkBusinessGiro").value,deliveryMethod:document.querySelector('input[name="deliveryMethod"]:checked')?.value||"DISPATCH",regionCode:i.value,comuna:n.value,streetAddress:document.getElementById("chkAddress").value,deliveryReference:document.getElementById("chkReference").value,paymentMethod:document.querySelector('input[name="paymentMethod"]:checked')?.value||"TRANSFERENCIA_RETIRO",notes:document.getElementById("chkNotes").value},s=await e.apiFetch("/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(o)});await e.refreshCart(),document.getElementById("checkoutForm").classList.add("hidden");const c=document.getElementById("checkoutConfirmedPanel");c.classList.remove("hidden"),c.innerHTML=`
          <div class="bg-white rounded-3xl border border-emerald-200 p-8 space-y-4 max-w-3xl mx-auto">
            <p class="text-xs font-extrabold uppercase text-emerald-700">Pedido Confirmado</p>
            <h2 class="font-display text-3xl font-extrabold text-slate-900">Orden ${e.escapeHtml(s.order.orderNumber)}</h2>
            ${s.payment.sandboxNotice?`<div class="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs font-bold text-amber-950">${e.escapeHtml(s.payment.sandboxNotice)}</div>`:""}
            <p class="text-sm text-slate-700">${e.escapeHtml(s.payment.instructions)}</p>
            <p class="text-xs text-slate-600">Documento: <strong>${e.escapeHtml(s.order.documentType)}</strong> · Referencia: <code>${e.escapeHtml(s.payment.paymentReference)}</code> · Total: <strong>${e.formatCLP(s.order.total)}</strong></p>
            <div class="flex gap-3 pt-2">
              <a href="/seguimiento.html?order=${encodeURIComponent(s.order.orderNumber)}&email=${encodeURIComponent(s.order.customerEmail)}" class="bg-[#0B1220] text-white font-bold px-5 py-3 rounded-xl text-sm">Ver Seguimiento</a>
              <a href="/catalogo.html" class="border border-slate-300 px-5 py-3 rounded-xl text-sm font-bold">Seguir comprando</a>
            </div>
          </div>
        `}catch(o){t.textContent=o.message,t.classList.remove("hidden")}})}async function h(){const i=document.getElementById("b2bWorkspace");let n="quick",u=[],d=15e4;async function r(){if(document.querySelectorAll(".b2b-tab-btn").forEach(a=>{const t=a.dataset.b2bTab===n;a.className=`b2b-tab-btn px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer ${t?"bg-[#0B1220] text-white":"text-slate-700 hover:bg-slate-100"}`}),n==="quick"||n==="budget"){const a=u.reduce((s,c)=>s+c.wholesalePrice*c.quantity,0),t=Math.min(100,Math.round(a/Math.max(1,d)*100));i.innerHTML=`
          ${n==="budget"?`
            <div class="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
              <div class="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h2 class="font-display font-bold text-base text-amber-950">Planificador por Presupuesto Máximo</h2>
                  <p class="text-xs text-amber-900">Define tu tope de inversión y optimiza tu reposición sin pasarte.</p>
                </div>
                <div class="flex items-center gap-2">
                  <label for="b2bBudgetInput" class="text-xs font-bold">Tope $:</label>
                  <input id="b2bBudgetInput" type="number" min="10000" step="10000" value="${d}" class="w-32 px-3 py-1.5 rounded-xl border border-amber-300 bg-white font-bold text-sm" />
                </div>
              </div>
              <div class="w-full h-3 bg-amber-200 rounded-full overflow-hidden"><div class="h-full ${t>95?"bg-rose-500":"bg-emerald-600"}" style="width:${t}%"></div></div>
              <div class="flex justify-between text-xs font-bold"><span>Usado: ${e.formatCLP(a)} (${t}%)</span><span>Disponible: ${e.formatCLP(Math.max(0,d-a))}</span></div>
            </div>
          `:""}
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
              <h3 class="font-display font-bold text-base">Pedido Mayorista Armado (${u.reduce((s,c)=>s+c.quantity,0)} un.)</h3>
              <div class="space-y-2 max-h-72 overflow-y-auto">
                ${u.length===0?'<p class="text-xs text-slate-600 py-4 text-center">Busca y agrega productos desde la izquierda.</p>':u.map((s,c)=>`
                  <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div class="min-w-0 flex-1"><p class="font-bold truncate">${e.escapeHtml(s.name)}</p><p class="text-slate-600">${e.formatCLP(s.wholesalePrice)} c/u</p></div>
                    <input type="number" min="1" value="${s.quantity}" data-b2b-idx="${c}" aria-label="Cantidad de ${e.escapeHtml(s.name)}" class="w-14 px-2 py-1 rounded border bg-white text-center font-bold" />
                    <button type="button" data-b2b-del="${c}" aria-label="Quitar ${e.escapeHtml(s.name)}" class="text-rose-600 font-bold px-1 cursor-pointer">✕</button>
                  </div>
                `).join("")}
              </div>
              <div class="border-t pt-3 flex justify-between font-display font-extrabold text-lg"><span>Total Mayorista</span><span>${e.formatCLP(a)}</span></div>
              <button id="btnB2bToCart" type="button" ${u.length===0?"disabled":""} class="w-full bg-[#0B1220] hover:bg-sky-700 disabled:bg-slate-200 text-white text-xs font-bold py-3 rounded-xl cursor-pointer">Pasar Todo al Carrito</button>
            </div>
          </div>
        `,document.getElementById("b2bBudgetInput")?.addEventListener("change",s=>{d=Math.max(1e4,Number(s.target.value)||1e4),r()}),document.getElementById("btnB2bBulkPaste")?.addEventListener("click",async()=>{const c=document.getElementById("b2bPasteArea").value.split(/\r?\n/).map(m=>m.trim()).filter(Boolean).map(m=>{const p=m.split(/[,\t;\s]+/).filter(Boolean);return{sku:p[0],quantity:Math.max(1,Number(p[1]||6))}}).filter(m=>m.sku);c.length>0&&await e.bulkAddToCart(c)}),document.getElementById("btnB2bToCart")?.addEventListener("click",()=>{u.length>0&&e.bulkAddToCart(u.map(s=>({productId:s.id,quantity:s.quantity})))}),i.querySelectorAll("[data-b2b-idx]").forEach(s=>s.addEventListener("change",()=>{u[Number(s.dataset.b2bIdx)].quantity=Math.max(1,Number(s.value)||1),r()})),i.querySelectorAll("[data-b2b-del]").forEach(s=>s.addEventListener("click",()=>{u.splice(Number(s.dataset.b2bDel),1),r()}));const l=document.getElementById("b2bSearchInput");let o=null;l?.addEventListener("input",()=>{clearTimeout(o);const s=l.value.trim();s.length<2||(o=setTimeout(async()=>{const c=await e.apiFetch(`/api/products?q=${encodeURIComponent(s)}&inStock=1&pageSize=10`),m=document.getElementById("b2bSearchResults");m.innerHTML=(c.items||[]).map((p,b)=>`
                <div class="p-3 flex items-center justify-between gap-2">
                  <div class="min-w-0"><p class="text-xs font-bold truncate">${e.escapeHtml(p.name)}</p><p class="text-[11px] text-slate-600">SKU ${e.escapeHtml(p.sku)} · Mayorista ${e.formatCLP(p.wholesalePrice)}</p></div>
                  <button type="button" data-b2b-pick="${b}" class="bg-[#0B1220] text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer">+6 un.</button>
                </div>
              `).join(""),m.querySelectorAll("[data-b2b-pick]").forEach(p=>p.addEventListener("click",()=>{const b=c.items[Number(p.dataset.b2bPick)],x=b.wholesaleMinQty||6;if(n==="budget"&&a+b.wholesalePrice*x>d){e.notify("Excede el presupuesto máximo definido.","error");return}const y=u.find(B=>B.id===b.id);y?y.quantity+=x:u.push({id:b.id,sku:b.sku,name:b.name,wholesalePrice:b.wholesalePrice,quantity:x}),r()}))},220))})}else if(n==="lists"){if(!e.state.user){i.innerHTML='<div class="bg-white rounded-2xl border p-8 text-center text-sm"><a href="/cliente.html" class="text-sky-700 font-bold underline">Inicia sesión</a> para administrar tus listas frecuentes de abastecimiento.</div>';return}const a=await e.apiFetch("/api/supply-lists");i.innerHTML=`
          <div class="bg-white rounded-2xl border p-6 space-y-4">
            <h2 class="font-display font-bold text-lg">Tus Listas de Abastecimiento</h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${(a.lists||[]).map(t=>`
                <div class="rounded-2xl border p-4 space-y-3">
                  <div class="flex justify-between"><strong>${e.escapeHtml(t.name)}</strong><span class="text-xs text-slate-600">${t.items.length} productos</span></div>
                  <button type="button" data-list-load="${e.escapeHtml(t.id)}" class="w-full bg-[#0B1220] text-white text-xs font-bold py-2.5 rounded-xl cursor-pointer">Cargar Lista al Carrito</button>
                </div>
              `).join("")||'<p class="text-xs text-slate-600">Sin listas guardadas todavía.</p>'}
            </div>
          </div>
        `,i.querySelectorAll("[data-list-load]").forEach(t=>t.addEventListener("click",async()=>{await e.apiFetch(`/api/supply-lists/${t.dataset.listLoad}/to-cart`,{method:"POST"}),await e.refreshCart(),e.openCartDrawer()}))}else if(n==="reorder"){if(!e.state.user){i.innerHTML='<div class="bg-white rounded-2xl border p-8 text-center text-sm"><a href="/cliente.html" class="text-sky-700 font-bold underline">Inicia sesión</a> para repetir pedidos anteriores.</div>';return}const a=await e.apiFetch("/api/orders");i.innerHTML=`
          <div class="bg-white rounded-2xl border p-6 space-y-3">
            <h2 class="font-display font-bold text-lg">Repetir mi Pedido (Verifica Stock y Precios Actuales)</h2>
            ${(a.orders||[]).map(t=>`
              <div class="rounded-xl border p-4 flex flex-wrap justify-between items-center gap-3">
                <div><strong>${e.escapeHtml(t.orderNumber)}</strong><p class="text-xs text-slate-600">${new Date(t.createdAt).toLocaleDateString("es-CL")} · ${e.formatCLP(t.total)}</p></div>
                <button type="button" data-reorder-num="${e.escapeHtml(t.orderNumber)}" class="bg-[#0B1220] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">Repetir Pedido</button>
              </div>
            `).join("")||'<p class="text-xs text-slate-600">Aún no registras pedidos en esta cuenta.</p>'}
          </div>
        `,i.querySelectorAll("[data-reorder-num]").forEach(t=>t.addEventListener("click",async()=>{await e.apiFetch(`/api/orders/${encodeURIComponent(t.dataset.reorderNum)}/reorder`,{method:"POST"}),await e.refreshCart(),e.openCartDrawer()}))}}document.querySelectorAll(".b2b-tab-btn").forEach(a=>a.addEventListener("click",()=>{n=a.dataset.b2bTab,r()})),await r()}async function f(){const i=document.getElementById("quoteBuilderRoot");let n=(e.state.cart?.summary?.lines||[]).map(d=>({sku:d.sku,name:d.name,quantity:Math.max(6,d.quantity),unitPrice:d.wholesaleUnitPrice}));function u(){const d=n.reduce((o,s)=>o+s.quantity*s.unitPrice,0),r=Math.round(d/1.19),a=d-r;i.innerHTML=`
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
                ${n.length===0?'<tr><td colspan="5" class="p-4 text-center text-slate-500">Agrega productos para cotizar.</td></tr>':n.map((o,s)=>`
                  <tr>
                    <td class="p-2 font-mono">${e.escapeHtml(o.sku)}</td>
                    <td class="p-2 font-bold">${e.escapeHtml(o.name)}</td>
                    <td class="p-2"><input type="number" min="1" value="${o.quantity}" data-q-qty="${s}" aria-label="Cantidad de ${e.escapeHtml(o.name)}" class="w-14 px-1.5 py-1 border rounded text-center font-bold" /></td>
                    <td class="p-2 tabular-nums">${e.formatCLP(o.unitPrice)}</td>
                    <td class="p-2 text-right font-bold tabular-nums">${e.formatCLP(o.quantity*o.unitPrice)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
          <div class="border-t pt-3 space-y-1 text-xs text-right">
            <p>Total Neto Estimado: <strong>${e.formatCLP(r)}</strong></p>
            <p>IVA (19%): <strong>${e.formatCLP(a)}</strong></p>
            <p class="font-display text-lg font-extrabold text-slate-900">Total Cotización (IVA inc.): ${e.formatCLP(d)}</p>
          </div>
        </div>

        <form id="qSubmitForm" class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3 no-print">
          <h2 class="font-display font-bold text-base">Enviar Cotización Formal a Bodega</h2>
          <div id="qFeedback" class="hidden rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-900"></div>
          <input id="qContact" required aria-label="Nombre de contacto" placeholder="Nombre de contacto *" value="${e.escapeHtml(e.state.user?`${e.state.user.firstName} ${e.state.user.lastName}`:"")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qBusiness" aria-label="Razón Social o Almacén" placeholder="Razón Social / Almacén" value="${e.escapeHtml(e.state.user?.businessName||"")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qRut" aria-label="RUT Empresa" placeholder="RUT Empresa" value="${e.escapeHtml(e.state.user?.rut||"")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qEmail" type="email" required aria-label="Correo electrónico" placeholder="Correo electrónico *" value="${e.escapeHtml(e.state.user?.email||"")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qPhone" required aria-label="Teléfono o WhatsApp" placeholder="Teléfono / WhatsApp *" value="${e.escapeHtml(e.state.user?.phone||"")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <textarea id="qMsg" rows="2" aria-label="Comentarios de despacho o volumen" placeholder="Comentarios de despacho o volumen..." class="w-full px-3 py-2 rounded-xl border text-xs"></textarea>
          <button type="submit" class="w-full bg-[#0B1220] hover:bg-sky-700 text-white text-xs font-bold py-3 rounded-xl cursor-pointer">Registrar Cotización Formal</button>
        </form>
      `,i.querySelectorAll("[data-q-qty]").forEach(o=>o.addEventListener("change",()=>{n[Number(o.dataset.qQty)].quantity=Math.max(1,Number(o.value)||1),u()}));let t=null;const l=document.getElementById("qSearchInput");l?.addEventListener("input",()=>{clearTimeout(t),!(l.value.trim().length<2)&&(t=setTimeout(async()=>{const o=await e.apiFetch(`/api/products?q=${encodeURIComponent(l.value.trim())}&inStock=1&pageSize=8`),s=document.getElementById("qSearchResults");s.innerHTML=(o.items||[]).map((c,m)=>`<div class="p-2 flex justify-between items-center text-xs"><span><strong>${e.escapeHtml(c.sku)}</strong> · ${e.escapeHtml(c.name)}</span><button type="button" data-q-add="${m}" class="bg-sky-600 text-white font-bold px-2.5 py-1 rounded-lg cursor-pointer">+6</button></div>`).join(""),s.querySelectorAll("[data-q-add]").forEach(c=>c.addEventListener("click",()=>{const m=o.items[Number(c.dataset.qAdd)],p=n.find(b=>b.sku===m.sku);p?p.quantity+=6:n.push({sku:m.sku,name:m.name,quantity:6,unitPrice:m.wholesalePrice}),u()}))},200))}),document.getElementById("qSubmitForm")?.addEventListener("submit",async o=>{o.preventDefault();try{const s=await e.apiFetch("/api/quotes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contactName:document.getElementById("qContact").value,businessName:document.getElementById("qBusiness").value,rut:document.getElementById("qRut").value,email:document.getElementById("qEmail").value,phone:document.getElementById("qPhone").value,message:document.getElementById("qMsg").value,items:n})}),c=document.getElementById("qFeedback");c.textContent=`Cotización registrada con folio ${s.quote.quoteNumber}.`,c.classList.remove("hidden")}catch(s){e.notify(s.message,"error")}})}document.getElementById("btnPrintQuote")?.addEventListener("click",()=>window.print()),document.getElementById("btnDownloadQuoteCsv")?.addEventListener("click",()=>{const d="SKU,Producto,Cantidad,Precio Mayorista CLP,Subtotal CLP",r=n.map(o=>`"${o.sku}","${o.name.replace(/"/g,'""')}",${o.quantity},${o.unitPrice},${o.quantity*o.unitPrice}`),a=new Blob(["\uFEFF"+[d,...r].join(`\r
`)],{type:"text/csv;charset=utf-8;"}),t=URL.createObjectURL(a),l=document.createElement("a");l.href=t,l.download="cotizacion-elturco.csv",l.click(),URL.revokeObjectURL(t)}),u()}async function v(){const i=document.getElementById("clienteRoot");if(!e.state.user){i.innerHTML=`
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
      `,document.getElementById("tabBtnLogin")?.addEventListener("click",()=>{document.getElementById("loginForm").classList.remove("hidden"),document.getElementById("regForm").classList.add("hidden")}),document.getElementById("tabBtnReg")?.addEventListener("click",()=>{document.getElementById("regForm").classList.remove("hidden"),document.getElementById("loginForm").classList.add("hidden")}),document.getElementById("rWholesale")?.addEventListener("change",r=>{document.getElementById("rMerchantBox").classList.toggle("hidden",!r.target.checked)}),document.getElementById("loginForm")?.addEventListener("submit",async r=>{r.preventDefault();try{const a=await e.apiFetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:document.getElementById("lEmail").value,password:document.getElementById("lPass").value})});window.location.href=["ADMIN","SUPER_ADMIN","STAFF"].includes(a.user.role)?"/admin.html":"/cliente.html"}catch(a){const t=document.getElementById("authErr");t.textContent=a.message,t.classList.remove("hidden")}}),document.getElementById("regForm")?.addEventListener("submit",async r=>{r.preventDefault();try{await e.apiFetch("/api/auth/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({firstName:document.getElementById("rFirst").value,lastName:document.getElementById("rLast").value,email:document.getElementById("rEmail").value,phone:document.getElementById("rPhone").value,password:document.getElementById("rPass").value,requestWholesale:document.getElementById("rWholesale").checked,rut:document.getElementById("rRut").value,businessName:document.getElementById("rBizName").value,businessGiro:document.getElementById("rBizGiro").value})}),window.location.reload()}catch(a){const t=document.getElementById("authErr");t.textContent=a.message,t.classList.remove("hidden")}});return}const n=e.state.user,u=["ADMIN","SUPER_ADMIN","STAFF"].includes(n.role),{orders:d}=await e.apiFetch("/api/orders").catch(()=>({orders:[]}));i.innerHTML=`
      <div class="space-y-6">
        <div class="bg-white rounded-3xl border p-6 flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 class="font-display text-2xl font-extrabold">${e.escapeHtml(n.firstName)} ${e.escapeHtml(n.lastName)}</h1>
            <p class="text-xs text-slate-600">${e.escapeHtml(n.email)} · Rol ${e.escapeHtml(n.role)} · Mayorista: ${e.escapeHtml(n.wholesaleStatus)}</p>
          </div>
          <div class="flex gap-2">
            ${u?'<a href="/admin.html" class="bg-amber-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl">Panel Admin</a>':""}
            <a href="/para-tu-negocio.html" class="bg-sky-600 text-white font-bold text-xs px-4 py-2.5 rounded-xl">Portal Negocios</a>
            <button id="btnLogout" type="button" class="border border-slate-300 text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer">Cerrar Sesión</button>
          </div>
        </div>

        <div class="bg-white rounded-2xl border p-6 space-y-3">
          <h2 class="font-display font-bold text-lg">Tus Pedidos Recientes</h2>
          ${(d||[]).map(r=>`
            <div class="rounded-xl border p-4 flex flex-wrap justify-between items-center gap-3 text-xs">
              <div><strong>${e.escapeHtml(r.orderNumber)}</strong> · ${e.escapeHtml(r.orderStatus)}<p class="text-slate-600">${new Date(r.createdAt).toLocaleString("es-CL")} · ${e.formatCLP(r.total)}</p></div>
              <div class="flex gap-2">
                <button type="button" data-cl-reorder="${e.escapeHtml(r.orderNumber)}" class="bg-[#0B1220] text-white font-bold px-3 py-2 rounded-lg cursor-pointer">Repetir Pedido</button>
                <a href="/seguimiento.html?order=${encodeURIComponent(r.orderNumber)}" class="border px-3 py-2 rounded-lg font-bold">Seguimiento</a>
              </div>
            </div>
          `).join("")||'<p class="text-xs text-slate-600">Todavía no registras compras.</p>'}
        </div>
      </div>
    `,document.getElementById("btnLogout")?.addEventListener("click",async()=>{await e.apiFetch("/api/auth/logout",{method:"POST"}),window.location.reload()}),i.querySelectorAll("[data-cl-reorder]").forEach(r=>r.addEventListener("click",async()=>{await e.apiFetch(`/api/orders/${encodeURIComponent(r.dataset.clReorder)}/reorder`,{method:"POST"}),await e.refreshCart(),e.openCartDrawer()}))}async function E(){const i=new URLSearchParams(window.location.search),n=document.getElementById("trackOrderInput"),u=document.getElementById("trackEmailInput"),d=document.getElementById("trackingResult");n.value=i.get("order")||"",u.value=i.get("email")||"";const r=async()=>{const a=n.value.trim();if(a)try{const{order:t}=await e.apiFetch(`/api/orders/${encodeURIComponent(a)}?email=${encodeURIComponent(u.value.trim())}`);d.innerHTML=`
          <div class="rounded-2xl border p-5 space-y-4 mt-4 bg-slate-50">
            <div class="flex justify-between items-center">
              <div><h2 class="font-display text-xl font-extrabold">${e.escapeHtml(t.orderNumber)}</h2><p class="text-xs text-slate-600">${e.escapeHtml(t.streetAddress)}, ${e.escapeHtml(t.comuna)}</p></div>
              <div class="text-right"><span class="bg-sky-100 text-sky-900 text-xs font-extrabold px-3 py-1 rounded-full">${e.escapeHtml(t.orderStatus)}</span><p class="font-bold mt-1">${e.formatCLP(t.total)}</p></div>
            </div>
            <div class="space-y-1.5 text-xs">
              ${t.statusHistory.map(l=>`<div class="bg-white p-2.5 rounded-lg border flex justify-between"><span><strong>${e.escapeHtml(l.status)}:</strong> ${e.escapeHtml(l.note)}</span><span class="text-slate-600">${new Date(l.createdAt).toLocaleString("es-CL")}</span></div>`).join("")}
            </div>
          </div>
        `}catch(t){d.innerHTML=`<p class="text-xs text-rose-600 font-bold mt-3">${e.escapeHtml(t.message)}</p>`}};document.getElementById("trackingForm")?.addEventListener("submit",a=>{a.preventDefault(),r()}),n.value&&await r()}async function w(){document.getElementById("contactForm")?.addEventListener("submit",async i=>{i.preventDefault();try{const n=await e.apiFetch("/api/quotes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contactName:document.getElementById("cntName").value,businessName:document.getElementById("cntBusiness").value,email:document.getElementById("cntEmail").value,phone:document.getElementById("cntPhone").value,message:document.getElementById("cntMessage").value,items:[]})}),u=document.getElementById("contactSuccessBox");u.textContent=`Solicitud registrada con folio ${n.quote.quoteNumber}. Te contactaremos a la brevedad.`,u.classList.remove("hidden"),i.target.reset()}catch(n){e.notify(n.message,"error")}})}window.ElTurcoPages=Object.assign(window.ElTurcoPages||{},{loadCheckoutPage:g,loadB2BPage:h,loadCotizacionPage:f,loadClientePage:v,loadTrackingPage:E,loadContactoPage:w})})();
