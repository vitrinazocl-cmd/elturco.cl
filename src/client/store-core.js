(function () {
  "use strict";

  const CHILE_REGIONS = [
    {
      code: "RM",
      name: "Región Metropolitana de Santiago",
      comunas: [
        "Conchalí", "Recoleta", "Independencia", "Quilicura", "Huechuraba", "Renca", "Santiago",
        "Providencia", "Ñuñoa", "Las Condes", "Vitacura", "Lo Barnechea", "La Reina", "Macul",
        "Peñalolén", "La Florida", "Puente Alto", "San Joaquín", "San Miguel", "La Cisterna",
        "El Bosque", "La Granja", "San Ramón", "La Pintana", "Pedro Aguirre Cerda", "Lo Espejo",
        "Estación Central", "Quinta Normal", "Cerro Navia", "Lo Prado", "Pudahuel", "Maipú",
        "Cerrillos", "San Bernardo", "Colina", "Lampa", "Buin", "Paine", "Peñaflor", "Talagante"
      ],
    },
    { code: "VS", name: "Valparaíso", comunas: ["Valparaíso", "Viña del Mar", "Quilpué", "Villa Alemana", "Concón", "San Antonio", "Quillota"] },
    { code: "LI", name: "O'Higgins", comunas: ["Rancagua", "Machalí", "San Fernando", "Rengo"] },
    { code: "ML", name: "Maule", comunas: ["Talca", "Curicó", "Linares"] },
    { code: "NB", name: "Ñuble", comunas: ["Chillán", "San Carlos"] },
    { code: "BI", name: "Biobío", comunas: ["Concepción", "Talcahuano", "San Pedro de la Paz", "Los Ángeles"] },
    { code: "AR", name: "La Araucanía", comunas: ["Temuco", "Villarrica", "Pucón"] },
    { code: "LR", name: "Los Ríos", comunas: ["Valdivia", "La Unión"] },
    { code: "LL", name: "Los Lagos", comunas: ["Puerto Montt", "Puerto Varas", "Osorno"] },
    { code: "CO", name: "Coquimbo", comunas: ["La Serena", "Coquimbo", "Ovalle"] },
    { code: "AN", name: "Antofagasta", comunas: ["Antofagasta", "Calama"] },
    { code: "AT", name: "Atacama", comunas: ["Copiapó", "Vallenar"] },
    { code: "TA", name: "Tarapacá", comunas: ["Iquique", "Alto Hospicio"] },
    { code: "AP", name: "Arica y Parinacota", comunas: ["Arica"] },
    { code: "AI", name: "Aysén", comunas: ["Coyhaique"] },
    { code: "MA", name: "Magallanes", comunas: ["Punta Arenas"] },
  ];

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatCLP(n) {
    const val = Math.round(Number.isFinite(Number(n)) ? Number(n) : 0);
    return "$" + val.toLocaleString("es-CL");
  }

  function formatUnitComparison(price, unitAmount, unitMeasure) {
    if (!unitAmount || unitAmount <= 0 || !unitMeasure || price <= 0) return "";
    if (unitMeasure === "L") return `${formatCLP(price / unitAmount)} / L`;
    if (unitMeasure === "ML") return `${formatCLP((price / unitAmount) * 1000)} / L`;
    if (unitMeasure === "KG") return `${formatCLP(price / unitAmount)} / kg`;
    if (unitMeasure === "G") return `${formatCLP((price / unitAmount) * 1000)} / kg`;
    if (unitMeasure === "UN" && unitAmount > 1) return `${formatCLP(price / unitAmount)} c/u`;
    return "";
  }

  function cleanRut(raw) {
    return String(raw || "").replace(/[^0-9kK]/g, "").toUpperCase();
  }

  function validateRut(raw) {
    const c = cleanRut(raw);
    if (c.length < 8 || c.length > 9) return false;
    const body = c.slice(0, -1);
    const dv = c.slice(-1);
    if (!/^\d+$/.test(body)) return false;
    let sum = 0, mult = 2;
    for (let i = body.length - 1; i >= 0; i--) {
      sum += Number(body[i]) * mult;
      mult = mult === 7 ? 2 : mult + 1;
    }
    const mod = 11 - (sum % 11);
    const expected = mod === 11 ? "0" : mod === 10 ? "K" : String(mod);
    return expected === dv;
  }

  function formatRut(raw) {
    const c = cleanRut(raw);
    if (c.length < 2) return c;
    const body = c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return `${body}-${c.slice(-1)}`;
  }

  async function apiFetch(url, options) {
    const res = await fetch(url, { credentials: "include", ...(options || {}) });
    const ct = res.headers.get("content-type") || "";
    const data = ct.includes("application/json") ? await res.json() : await res.text();
    if (!res.ok) {
      const msg = (data && data.error) || `Error HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data;
  }

  const state = {
    cart: null,
    user: null,
    favoriteIds: [],
    compareItems: JSON.parse(localStorage.getItem("elturco_compare") || "[]"),
    categories: [],
    config: {
      topAnnouncement: "Lleva 6+ del mismo producto o supera $60.000 y accede a precio mayorista en todo tu pedido",
      address: "Nueva Central 4431, Conchalí, Región Metropolitana",
      phone: "+56 9 4857 7913",
      whatsappNumber: "56948577913",
      email: "ventas@elturco.cl",
    },
    drawerOpen: false,
  };

  function ensureToastContainer() {
    let el = document.getElementById("turcoToastContainer");
    if (!el) {
      el = document.createElement("div");
      el.id = "turcoToastContainer";
      el.className = "fixed bottom-20 left-4 md:bottom-6 md:left-6 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none no-print";
      document.body.appendChild(el);
    }
    return el;
  }

  function notify(text, tone = "success") {
    const container = ensureToastContainer();
    const toast = document.createElement("div");
    const color =
      tone === "error"
        ? "bg-red-950/95 text-red-100 border-red-800"
        : tone === "info"
          ? "bg-slate-900/95 text-slate-100 border-slate-700"
          : "bg-emerald-950/95 text-emerald-50 border-emerald-700";
    toast.className = `pointer-events-auto rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold shadow-xl border ${color}`;
    toast.textContent = text;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  function logoSvg(inverted) {
    return `
      <span class="inline-flex items-center gap-2 select-none">
        <svg width="36" height="36" viewBox="0 0 44 44" fill="none" aria-hidden="true" class="shrink-0 sm:w-[40px] sm:h-[40px]">
          <rect width="44" height="44" rx="11" fill="${inverted ? "#0EA5E9" : "#0B1220"}" />
          <path d="M11 14H33V19H17V21.5H29V26H17V29H33V34H11V14Z" fill="#FFFFFF" />
          <circle cx="32.5" cy="11.5" r="3.5" fill="#F59E0B" />
        </svg>
        <span class="flex flex-col leading-none">
          <span class="font-display text-base sm:text-xl font-extrabold tracking-tight ${inverted ? "text-white" : "text-slate-900"}">EL TURCO</span>
          <span class="hidden sm:block text-[10px] font-bold tracking-[0.14em] uppercase mt-0.5 ${inverted ? "text-sky-300" : "text-sky-700"}">Distribuidora Mayorista</span>
        </span>
      </span>
    `;
  }

  const BROKEN_PRODUCT_FILES = new Set([
    "d-ambiental-teddy-gatillo-862-c97f70.jpg",
    "toalla-tersus-4-rollos-diseo-navideo-908-387ee1.jpg",
    "d-genesis-lavaloza-2l-verde-744-c1d3af.jpg",
    "d-genesis-limpia-piso-2l-934-2a98cf.jpg",
    "d-jabon-dex-125g-163-de701c.jpg",
    "d-suavelina-sachet-shampoo-217-c54510.jpg",
    "d-toll-antihongos-gatillo-175-3b4716.jpg",
    "ero-cloro-5l-652-c46860.jpg",
    "ero-con-suavisante-5l-872-ff8a1a.jpg",
    "ero-deterg-matic-5l-652-80c5e7.jpg",
    "galleta-cubierta-de-chocolate-touch-x3-25gr-24und-634-9c22fa.jpg",
    "galleta-cubirta-de-chocolate-touch-x4-25gr-24und-177-77f145.jpg",
    "genesis-desengrasante-1lt-573-9620e3.jpg",
    "limpia-piso-dom-1-8l-280-dddeb7.jpg",
    "verito-detergente-5l-633-09590e.jpg",
    "d-arcadia-clorogel-118-041cf2.jpg",
    "d-arcadia-multiuso-845-d0475d.jpg",
    "d-family-d-toallas-bebe-248-3212db.jpg",
    "d-genesis-limpia-piso-2l-floral-852-2e26b5.jpg",
    "ero-con-suavisante-5l-amarillo-339-f4cfe8.jpg",
  ]);

  function productThumbHtml(src, alt, sku, sizeClass, eager = false) {
    const raw = String(src || "").trim();
    const baseName = raw.split("?")[0].split("/").pop() || "";
    if (!raw || BROKEN_PRODUCT_FILES.has(baseName)) {
      return `<div class="flex flex-col items-center justify-center gap-1 bg-slate-50 text-slate-600 rounded-xl border border-slate-200 p-2 text-center leading-tight break-words ${sizeClass}">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-700">El Turco</span>
        <span class="text-[9px] font-semibold text-slate-600">Sin foto en origen · SKU ${escapeHtml(sku)}</span>
      </div>`;
    }
    const isLocalProduct = raw.startsWith("/assets/products/");
    const stem = isLocalProduct ? baseName.replace(/\.[^.]+$/, "") : "";
    const webpSrc = isLocalProduct && stem ? `/assets/thumbs/${stem}.webp` : "";
    const loadingAttr = eager ? "eager" : "lazy";
    const imgTag = `<img src="${escapeHtml(raw)}" alt="${escapeHtml(alt)}" width="220" height="220" loading="${loadingAttr}" decoding="async" class="w-full h-full object-contain p-1.5" onerror="var p=this.closest('picture')||this;p.style.display='none';if(p.nextElementSibling)p.nextElementSibling.style.display='flex';" />`;
    const mediaHtml = webpSrc
      ? `<picture class="w-full h-full flex items-center justify-center"><source srcset="${escapeHtml(webpSrc)}" type="image/webp" />${imgTag}</picture>`
      : imgTag;
    return `<div class="product-stage relative overflow-hidden rounded-xl flex items-center justify-center ${sizeClass}">
      ${mediaHtml}
      <div style="display:none" class="w-full h-full flex-col items-center justify-center gap-1 bg-slate-50 text-slate-600 text-[9px] font-bold text-center p-2 leading-tight break-words">
        <span class="text-[10px] text-slate-700">El Turco</span>
        <span>SKU ${escapeHtml(sku)}</span>
      </div>
    </div>`;
  }

  let staticCatalogPromise = null;
  async function loadStaticCatalog() {
    if (!staticCatalogPromise) {
      staticCatalogPromise = apiFetch("/data/catalogo.json").catch(() => null);
    }
    return staticCatalogPromise;
  }

  function normalizeText(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  state.activeNavCategory = "all";

  function navigateOrFilterCatalog(opts) {
    const isHome = document.body?.dataset?.page === "home";
    const category = opts.category || "all";
    const onlyPromos = Boolean(opts.onlyPromos);
    const q = opts.q || "";
    const brand = opts.brand || "all";
    if (isHome) {
      setActiveNavCategory(onlyPromos ? "__promos" : category);
      window.dispatchEvent(
        new CustomEvent("elturco:catalog-filter", {
          detail: { category, onlyPromos, q, brand, scroll: opts.scroll !== false },
        })
      );
      return;
    }
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (category && category !== "all") qs.set("category", category);
    if (brand && brand !== "all") qs.set("brand", brand);
    if (onlyPromos) qs.set("onlyPromos", "1");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    window.location.href = `/index.html${suffix}#productos`;
  }

  function setActiveNavCategory(key) {
    state.activeNavCategory = key || "all";
    document.querySelectorAll("[data-nav-category]").forEach((el) => {
      const match = el.getAttribute("data-nav-category") === state.activeNavCategory;
      el.classList.toggle("is-active", match);
    });
  }

  function renderHeader() {
    const mount = document.getElementById("siteHeader");
    if (!mount) return;
    const totalUnits = state.cart?.summary?.totalUnits ?? 0;
    const subtotal = state.cart?.summary?.subtotal ?? 0;
    const isAdmin = state.user && ["ADMIN", "SUPER_ADMIN", "STAFF"].includes(state.user.role);
    const navCats = state.categories || [];
    const tickerParts = [
      `<span><strong class="text-amber-300">REGLA MAYORISTA:</strong> Lleva <strong>6+ unidades</strong> del mismo producto o supera <strong>$60.000</strong> para acceder a Precio Mayorista</span>`,
      `<span><strong class="text-sky-300">MEGA BODEGA CONCHALÍ:</strong> ${escapeHtml(state.config.address)} · Retiro en Bodega <strong>$0</strong></span>`,
      `<span><strong class="text-emerald-300">DESPACHOS RM Y REGIONES:</strong> Calcula tu tarifa por comuna y sigue tu pedido en vivo</span>`,
      `<span class="text-amber-300 font-extrabold uppercase">Venta al detalle y por mayor · WhatsApp ${escapeHtml(state.config.phone)}</span>`,
    ];
    const marqueeTrackHtml = [...tickerParts, ...tickerParts].join(`<span class="text-amber-400/50">•</span>`);

    mount.innerHTML = `
      <header class="sticky top-0 z-50 bg-[#0B1220] text-white shadow-lg no-print">
        <!-- Fila 1: Header Principal estilo Eleodoro El Grande (Logo | Arma tu Pedido | Buscador | Cuenta & Carro) -->
        <div class="border-b border-slate-800/80">
          <div class="max-w-[1400px] mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-4">
            <button type="button" id="btnOpenMobileMenu" aria-label="Menú de categorías" class="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shrink-0 cursor-pointer">☰</button>
            <a href="/index.html" class="shrink-0">${logoSvg(true)}</a>

            <button type="button" id="btnHeaderArmaPedido" class="hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-full border-2 border-rose-500/85 bg-rose-500/10 hover:bg-rose-500 text-white text-xs font-extrabold tracking-wide transition-colors cursor-pointer shrink-0">
              <span>Arma tu pedido</span>
            </button>

            <div class="relative flex-1 max-w-xl mx-auto hidden md:block" id="desktopSearchWrap">
              <form id="desktopSearchForm" class="relative flex items-center">
                <input id="desktopSearchInput" type="search" placeholder="¿Qué producto buscas?... (Omo, Ariel, Confort, SKU)" class="w-full pl-5 pr-14 py-2.5 rounded-full bg-slate-900/90 border border-slate-700 text-white placeholder-slate-400 focus:bg-slate-950 focus:border-amber-400 text-sm outline-none" />
                <button type="submit" aria-label="Buscar producto" class="absolute right-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold px-3.5 py-1.5 rounded-full cursor-pointer">Ir</button>
              </form>
              <div id="desktopSearchDropdown" class="hidden absolute left-0 right-0 top-full mt-2 bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl overflow-hidden z-50"></div>
            </div>

            <div class="flex items-center gap-2 ml-auto shrink-0">
              ${isAdmin ? `<a href="/admin.html" class="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-bold hover:bg-amber-400/25">Admin</a>` : ""}
              <a href="/cliente.html" class="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-sky-400 hover:text-white text-xs font-bold">${state.user ? escapeHtml(state.user.firstName) : "Mi Cuenta"}</a>
              <button type="button" id="btnOpenCart" class="inline-flex items-center gap-2 min-h-[40px] sm:min-h-[42px] px-3 sm:px-4 py-1.5 rounded-full border-2 border-sky-500/80 bg-sky-950/60 hover:bg-sky-600 text-white cursor-pointer transition-colors shrink-0">
                <span class="bg-amber-400 text-slate-950 text-[11px] font-extrabold min-w-[22px] h-[22px] px-1.5 rounded-full flex items-center justify-center tabular-nums" id="headerCartCount">${totalUnits}</span>
                <span class="text-xs font-extrabold hidden sm:inline">Carro Compras</span>
                <span id="headerCartTotal" class="hidden xl:inline text-xs font-extrabold text-amber-300 tabular-nums">${formatCLP(subtotal)}</span>
              </button>
            </div>
          </div>

          <!-- Fila móvil: Buscador + Arma tu pedido -->
          <div class="px-3 pb-2.5 space-y-2 md:hidden">
            <form id="mobileSearchForm" class="relative flex items-center">
              <input id="mobileSearchInput" type="search" placeholder="¿Qué producto buscas en El Turco?..." class="w-full min-h-[42px] pl-4 pr-16 py-2 rounded-full bg-slate-900 border border-slate-700 text-white placeholder-slate-400 text-sm outline-none focus:border-amber-400" />
              <button type="submit" class="absolute right-1.5 bg-amber-400 text-slate-950 text-xs font-extrabold min-w-[44px] min-h-[32px] px-3 rounded-full">Ir</button>
            </form>
            <div class="flex items-center justify-center gap-2">
              <button type="button" id="btnMobileArmaPedido" class="px-3.5 py-1.5 rounded-full border border-rose-500/80 bg-rose-500/15 text-white text-[11px] font-extrabold cursor-pointer">Arma tu pedido</button>
              <a href="/para-tu-negocio.html" class="px-3.5 py-1.5 rounded-full border border-amber-400/60 bg-amber-400/15 text-amber-300 text-[11px] font-extrabold">Mayorista B2B</a>
              <a href="/cliente.html" class="px-3.5 py-1.5 rounded-full border border-slate-700 bg-slate-900 text-slate-200 text-[11px] font-bold">${state.user ? escapeHtml(state.user.firstName) : "Mi Cuenta"}</a>
            </div>
          </div>
        </div>

        <!-- Fila 2: Menú Horizontal de Categorías y Accesos estilo Eleodoro (Centrado en desktop / Scroll 1 fila en móvil) -->
        <nav aria-label="Categorías y accesos principales" class="bg-[#0F172A] border-b border-slate-800">
          <div class="max-w-[1400px] mx-auto px-3 sm:px-4 py-2.5 flex items-center lg:flex-wrap lg:justify-center gap-2 overflow-x-auto no-scrollbar">
            <button type="button" data-nav-category="all" class="nav-pill-eleodoro ${state.activeNavCategory === "all" ? "is-active" : ""}">Todos</button>
            ${navCats
              .map(
                (c) =>
                  `<button type="button" data-nav-category="${escapeHtml(c.slug)}" class="nav-pill-eleodoro ${state.activeNavCategory === c.slug ? "is-active" : ""}">${escapeHtml(c.name)}</button>`
              )
              .join("")}
            <button type="button" data-nav-category="__promos" class="nav-pill-eleodoro ${state.activeNavCategory === "__promos" ? "is-active" : ""}">Promociones</button>
            <a href="/para-tu-negocio.html" class="nav-pill-eleodoro pill-amber">Para tu Negocio</a>
            <a href="/seguimiento.html" class="nav-pill-eleodoro pill-emerald">Seguimiento</a>
            <a href="/contacto.html" class="nav-pill-eleodoro pill-rose">Contacto</a>
            <a href="/api/catalog/export?format=xlsx" class="nav-pill-eleodoro pill-sky">Catálogo Excel</a>
          </div>
        </nav>

        <!-- Fila 3: Barra Ticker de Despachos y Regla Mayorista con borde inferior dorado -->
        <div class="bg-[#070C16] border-b-2 border-amber-400">
          <div class="max-w-[1400px] mx-auto px-3 sm:px-4 py-1.5 flex items-center gap-3 text-[11px] sm:text-xs">
            <div class="flex items-center gap-1.5 pr-3 border-r-2 border-amber-400 text-amber-400 font-extrabold uppercase tracking-wider shrink-0">
              <span>DESPACHOS</span>
            </div>
            <div class="turco-marquee-viewport">
              <div class="turco-marquee-track text-slate-200">${marqueeTrackHtml}</div>
            </div>
          </div>
        </div>
      </header>

      <!-- Drawer Lateral Móvil -->
      <div id="mobileDrawerMenu" class="hidden fixed inset-0 z-[80] bg-slate-950/70 flex">
        <div class="w-80 max-w-[85vw] bg-[#0B1220] text-slate-100 h-full overflow-y-auto p-5 space-y-4 border-r border-slate-800">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <span class="font-display font-extrabold text-amber-400 uppercase tracking-wider text-sm">Categorías El Turco</span>
            <button type="button" id="btnCloseMobileMenu" aria-label="Cerrar menú" class="min-w-[38px] min-h-[38px] rounded-lg border border-slate-700 text-white cursor-pointer">✕</button>
          </div>
          <div class="space-y-1 text-xs font-bold">
            <button type="button" data-drawer-category="all" class="w-full text-left flex justify-between px-3 py-2.5 rounded-xl bg-amber-400 text-slate-950 cursor-pointer">
              <span>Todos los Productos</span>
              <span>727</span>
            </button>
            ${navCats
              .map(
                (c) =>
                  `<button type="button" data-drawer-category="${escapeHtml(c.slug)}" class="w-full text-left flex justify-between px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 cursor-pointer">
                    <span>${escapeHtml(c.name)}</span>
                    <span class="text-slate-400">${c.count || ""}</span>
                  </button>`
              )
              .join("")}
            <button type="button" data-drawer-category="__promos" class="w-full text-left flex justify-between px-3 py-2 rounded-xl hover:bg-slate-800 text-amber-300 cursor-pointer">
              <span>Promociones Top</span>
              <span>6+</span>
            </button>
          </div>
          <hr class="border-slate-800" />
          <div class="space-y-1 text-xs font-bold">
            <a href="/para-tu-negocio.html" class="block px-3 py-2 rounded-xl hover:bg-slate-800 text-amber-300">Para tu Negocio (B2B)</a>
            <a href="/cotizacion.html" class="block px-3 py-2 rounded-xl hover:bg-slate-800 text-sky-300">Cotizador B2B Formal</a>
            <a href="/seguimiento.html" class="block px-3 py-2 rounded-xl hover:bg-slate-800 text-emerald-300">Seguimiento de Pedido</a>
            <a href="/contacto.html" class="block px-3 py-2 rounded-xl hover:bg-slate-800 text-rose-300">Contacto y Bodega</a>
            <a href="/api/catalog/export?format=xlsx" class="block px-3 py-2 rounded-xl bg-sky-950 border border-sky-700 text-sky-200">Catálogo Oficial Excel (.xlsx)</a>
            <a href="/cliente.html" class="block px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200">Mi Cuenta</a>
            ${isAdmin ? `<a href="/admin.html" class="block px-3 py-2 rounded-xl bg-amber-500/20 text-amber-300">Panel Admin</a>` : ""}
          </div>
        </div>
        <div id="mobileMenuBackdrop" class="flex-1"></div>
      </div>
    `;

    // Wire triggers
    document.getElementById("btnOpenCart")?.addEventListener("click", openCartDrawer);
    document.getElementById("btnHeaderArmaPedido")?.addEventListener("click", openCartDrawer);
    document.getElementById("btnMobileArmaPedido")?.addEventListener("click", openCartDrawer);
    document.getElementById("btnOpenMobileMenu")?.addEventListener("click", () => document.getElementById("mobileDrawerMenu")?.classList.remove("hidden"));
    document.getElementById("btnCloseMobileMenu")?.addEventListener("click", () => document.getElementById("mobileDrawerMenu")?.classList.add("hidden"));
    document.getElementById("mobileMenuBackdrop")?.addEventListener("click", () => document.getElementById("mobileDrawerMenu")?.classList.add("hidden"));

    mount.querySelectorAll("[data-nav-category]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-nav-category") || "all";
        if (key === "__promos") navigateOrFilterCatalog({ category: "all", onlyPromos: true, scroll: true });
        else navigateOrFilterCatalog({ category: key, onlyPromos: false, scroll: true });
      });
    });

    mount.querySelectorAll("[data-drawer-category]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("mobileDrawerMenu")?.classList.add("hidden");
        const key = btn.getAttribute("data-drawer-category") || "all";
        if (key === "__promos") navigateOrFilterCatalog({ category: "all", onlyPromos: true, scroll: true });
        else navigateOrFilterCatalog({ category: key, onlyPromos: false, scroll: true });
      });
    });

    document.getElementById("desktopSearchForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = document.getElementById("desktopSearchInput")?.value.trim() || "";
      document.getElementById("desktopSearchDropdown")?.classList.add("hidden");
      navigateOrFilterCatalog({ category: "all", q, scroll: true });
    });
    document.getElementById("mobileSearchForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = document.getElementById("mobileSearchInput")?.value.trim() || "";
      navigateOrFilterCatalog({ category: "all", q, scroll: true });
    });

    const input = document.getElementById("desktopSearchInput");
    const drop = document.getElementById("desktopSearchDropdown");
    let timer = null;
    input?.addEventListener("input", () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) {
        drop?.classList.add("hidden");
        return;
      }
      timer = setTimeout(async () => {
        try {
          let data = null;
          try {
            data = await apiFetch(`/api/products/suggest?q=${encodeURIComponent(q)}`);
          } catch {
            const catJson = await loadStaticCatalog();
            if (catJson && Array.isArray(catJson.products)) {
              const tokens = normalizeText(q).split(/\s+/).filter((t) => t.length >= 2);
              const matched = catJson.products.filter((p) => {
                const hay = normalizeText(`${p.name} ${p.sku} ${p.brand?.name || ""} ${(p.categories || []).map((c) => c.category?.name || "").join(" ")}`);
                return tokens.every((t) => hay.includes(t));
              });
              data = {
                products: matched.slice(0, 6).map((p) => ({
                  ...p,
                  brandName: p.brand?.name || null,
                })),
                totalMatches: matched.length,
                usedFuzzyFallback: false,
              };
            }
          }
          if (!drop || !data) return;
          if (!data.products || data.products.length === 0) {
            drop.innerHTML = `<div class="p-4 text-xs text-slate-500 text-center">Sin coincidencias para "${escapeHtml(q)}". <a href="/catalogo.html" class="text-sky-700 font-bold">Ver todo</a></div>`;
          } else {
            drop.innerHTML = `
              ${data.usedFuzzyFallback ? `<div class="px-4 py-1.5 bg-amber-50 text-amber-800 text-[11px] font-bold">Coincidencias aproximadas para "${escapeHtml(q)}"</div>` : ""}
              <div class="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                ${data.products.map((p) => `
                  <a href="/producto.html?slug=${encodeURIComponent(p.slug)}" class="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                    ${productThumbHtml(p.primaryImageUrl, p.name, p.sku, "w-11 h-11 shrink-0")}
                    <div class="flex-1 min-w-0">
                      <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(p.name)}</p>
                      <p class="text-[11px] text-slate-500">SKU ${escapeHtml(p.sku)} ${p.brandName ? `· ${escapeHtml(p.brandName)}` : ""}</p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-[11px] text-slate-600">Detalle ${formatCLP(p.retailPrice)}</p>
                      <p class="text-xs font-extrabold text-amber-800 tabular-nums">${formatCLP(p.wholesalePrice)} mayor</p>
                    </div>
                  </a>
                `).join("")}
              </div>
              <a href="/catalogo.html?q=${encodeURIComponent(q)}" class="block text-center py-2.5 bg-sky-50 text-sky-700 text-xs font-bold hover:bg-sky-100">Ver ${data.totalMatches} resultados &rarr;</a>
            `;
          }
          drop.classList.remove("hidden");
        } catch {
          // ignore
        }
      }, 220);
    });

    document.addEventListener("click", (ev) => {
      if (!document.getElementById("desktopSearchWrap")?.contains(ev.target)) {
        drop?.classList.add("hidden");
      }
    });
  }

  function renderFooterAndMobileNav() {
    const fMount = document.getElementById("siteFooter");
    if (fMount) {
      fMount.innerHTML = `
        <footer class="bg-[#0B1220] text-slate-300 mt-16 pb-20 md:pb-8 no-print">
          <div class="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div class="space-y-3">
              ${logoSvg(true)}
              <p class="text-xs text-slate-300 leading-relaxed">Distribuidora El Turco (desde 2022 en Recoleta, hoy en Mega Bodega Central Conchalí). Abastecemos hogares, almacenes, minimarkets y empresas en todo Chile.</p>
              <div class="flex gap-2 text-xs">
                <a href="https://www.instagram.com/elturcodistribuidora/" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg bg-white/10 text-white font-semibold">Instagram</a>
                <a href="https://www.facebook.com/profile.php?id=100078957420896" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg bg-white/10 text-white font-semibold">Facebook</a>
              </div>
            </div>
            <div class="space-y-2 text-sm">
              <h3 class="font-display font-bold text-white text-xs uppercase tracking-wider">Compra y B2B</h3>
              <a href="/catalogo.html" class="block hover:text-sky-300">Catálogo Completo</a>
              <a href="/para-tu-negocio.html" class="block hover:text-sky-300">Portal Para tu Negocio</a>
              <a href="/cotizacion.html" class="block hover:text-sky-300">Cotizador B2B</a>
              <a href="/comparar.html" class="block hover:text-sky-300">Comparador de Precios</a>
            </div>
            <div class="space-y-2 text-sm">
              <h3 class="font-display font-bold text-white text-xs uppercase tracking-wider">Servicio y Legal</h3>
              <a href="/seguimiento.html" class="block hover:text-sky-300">Seguimiento de Pedido</a>
              <a href="/nosotros.html" class="block hover:text-sky-300">Nuestra Historia</a>
              <a href="/contacto.html" class="block hover:text-sky-300">Contacto y Ubicación</a>
              <a href="/terminos.html" class="block hover:text-sky-300">Términos y Condiciones</a>
              <a href="/privacidad.html" class="block hover:text-sky-300">Política de Privacidad</a>
            </div>
            <div class="space-y-2 text-xs">
              <h3 class="font-display font-bold text-white uppercase tracking-wider">Mega Bodega Central</h3>
              <p>${escapeHtml(state.config.address)}</p>
              <p>WhatsApp: <a href="https://wa.me/${escapeHtml(state.config.whatsappNumber)}" target="_blank" rel="noopener noreferrer" class="text-emerald-400 font-bold">${escapeHtml(state.config.phone)}</a></p>
              <p>Correo: <a href="mailto:${escapeHtml(state.config.email)}" class="text-sky-300">${escapeHtml(state.config.email)}</a></p>
              <a href="/admin.html" class="inline-block mt-2 text-amber-300 hover:underline font-bold">Acceso Administración &rarr;</a>
            </div>
          </div>
          <div class="border-t border-slate-800">
            <div class="max-w-7xl mx-auto px-4 py-4 pr-20 flex flex-col sm:flex-row justify-between gap-2 text-xs text-slate-300">
              <span>&copy; ${new Date().getFullYear()} Distribuidora El Turco. Todos los derechos reservados.</span>
              <span>Precios mayoristas calculados en servidor · Chile</span>
            </div>
          </div>
        </footer>
      `;
    }

    const mMount = document.getElementById("mobileBottomNav");
    if (mMount) {
      const units = state.cart?.summary?.totalUnits ?? 0;
      mMount.innerHTML = `
        <nav class="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B1220]/95 text-slate-100 backdrop-blur-md border-t border-slate-800 px-2 py-1.5 flex items-center justify-around no-print">
          <a href="/index.html" id="btnBottomHome" class="flex flex-col items-center text-[10px] font-bold text-slate-200 px-3 py-1">Inicio</a>
          <button type="button" id="btnBottomMenu" class="flex flex-col items-center text-[10px] font-bold text-sky-300 px-3 py-1 cursor-pointer">Menú</button>
          <button type="button" id="btnBottomPromos" class="flex flex-col items-center text-[10px] font-bold text-amber-300 px-3 py-1 cursor-pointer">Promos</button>
          <button type="button" id="btnMobileCart" class="flex flex-col items-center text-[10px] font-extrabold text-white px-3 py-1 cursor-pointer">
            <span>Carro (<span id="bottomCartCount">${units}</span>)</span>
          </button>
        </nav>
        <div id="compareFloatingPill"></div>
        <a href="https://wa.me/${escapeHtml(state.config.whatsappNumber)}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp Ventas El Turco" title="WhatsApp Ventas" class="fixed bottom-20 md:bottom-5 right-4 z-40 inline-flex items-center justify-center w-12 h-12 bg-emerald-700 hover:bg-emerald-800 text-white rounded-full shadow-lg border border-emerald-400/30 no-print transition-transform hover:scale-105">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.03 2c-5.52 0-10 4.44-10 9.91 0 1.75.46 3.45 1.34 4.95L2 22l5.29-1.38a10 10 0 0 0 4.74 1.2h.01c5.52 0 10-4.44 10-9.91S17.55 2 12.03 2zm5.82 14.12c-.25.7-1.45 1.34-2.01 1.41-.51.07-1.17.1-1.88-.12-.43-.14-.99-.32-1.71-.63-3.01-1.29-4.97-4.3-5.12-4.5-.15-.2-1.22-1.61-1.22-3.07s.77-2.18 1.05-2.48c.27-.3.6-.37.8-.37h.57c.18 0 .43-.07.67.51.25.6.85 2.07.92 2.22.08.15.13.33.03.53-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.3-.13.6.17.3.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.36 1.45.3.15.48.13.65-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.12.08.7-.17 1.4z"/></svg>
          <span class="sr-only">WhatsApp Ventas El Turco</span>
        </a>
      `;
      document.getElementById("btnBottomMenu")?.addEventListener("click", () => document.getElementById("mobileDrawerMenu")?.classList.remove("hidden"));
      document.getElementById("btnBottomPromos")?.addEventListener("click", () => navigateOrFilterCatalog({ category: "all", onlyPromos: true, scroll: true }));
      document.getElementById("btnMobileCart")?.addEventListener("click", openCartDrawer);
      renderCompareFloatingBar();
    }
  }

  function renderCompareFloatingBar() {
    const el = document.getElementById("compareFloatingPill");
    if (!el) return;
    if (!state.compareItems || state.compareItems.length === 0) {
      el.innerHTML = "";
      return;
    }
    el.innerHTML = `
      <div class="fixed bottom-20 md:bottom-6 left-4 z-40 bg-[#0B1220] text-white rounded-2xl shadow-xl border border-slate-700 px-4 py-2.5 flex items-center gap-3 no-print">
        <span class="text-xs font-bold">${state.compareItems.length} para comparar</span>
        <a href="/comparar.html?ids=${encodeURIComponent(state.compareItems.map((i) => i.slug).join(","))}" class="bg-sky-600 text-white text-xs font-bold px-3 py-1 rounded-lg">Comparar</a>
        <button type="button" id="btnClearCompare" aria-label="Cerrar comparador" class="text-slate-300 hover:text-white text-xs cursor-pointer">✕</button>
      </div>
    `;
    document.getElementById("btnClearCompare")?.addEventListener("click", () => {
      state.compareItems = [];
      localStorage.setItem("elturco_compare", "[]");
      renderCompareFloatingBar();
    });
  }

  function renderCartDrawer() {
    const root = document.getElementById("cartDrawerRoot");
    if (!root) return;
    if (!state.drawerOpen) {
      root.innerHTML = "";
      return;
    }
    const summary = state.cart?.summary;
    const threshold = summary?.cartThreshold ?? 60000;
    const pct = Math.min(100, Math.round(((summary?.subtotal ?? 0) / Math.max(1, threshold)) * 100));

    root.innerHTML = `
      <div class="fixed inset-0 z-[85] flex justify-end bg-slate-950/60 backdrop-blur-xs no-print">
        <div id="cartDrawerBackdrop" class="flex-1"></div>
        <aside class="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
          <div class="px-5 py-4 bg-[#0B1220] text-white flex items-center justify-between">
            <div>
              <h2 class="font-display font-bold text-base">Tu Carrito de Compras</h2>
              <p class="text-[11px] text-slate-300">${summary?.totalUnits ?? 0} unidades · Precio mayorista verificado en servidor</p>
            </div>
            <button type="button" id="btnCloseCart" aria-label="Cerrar carrito" class="min-w-[40px] min-h-[40px] rounded-lg hover:bg-white/10 text-white cursor-pointer">✕</button>
          </div>

          ${summary && summary.lines.length > 0 ? `
            <div class="px-5 py-3 bg-amber-50 border-b border-amber-200 text-xs">
              ${summary.wholesaleUnlockedByCart
                ? `<p class="font-bold text-emerald-800">¡Precio Mayorista activado en todo tu pedido! Ahorro: ${formatCLP(summary.wholesaleSavings)}</p>`
                : `<p class="font-semibold text-amber-900">Te faltan <strong>${formatCLP(summary.amountToCartWholesale)}</strong> para activar precio mayorista en todo el carro (o lleva 6+ un. por producto).</p><div class="w-full h-2 bg-amber-200 rounded-full mt-1.5 overflow-hidden"><div class="h-full bg-amber-500" style="width:${pct}%"></div></div>`
              }
            </div>
          ` : ""}

          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            ${!summary || summary.lines.length === 0 ? `
              <div class="text-center py-12 space-y-3">
                <p class="font-display font-bold text-slate-800">Tu carrito está vacío</p>
                <p class="text-xs text-slate-500">Explora los 727 productos activos o usa Compra Rápida.</p>
                <a href="/catalogo.html" class="inline-block bg-sky-600 text-white text-xs font-bold px-5 py-2.5 rounded-xl">Ir al Catálogo</a>
              </div>
            ` : `
              ${summary.lines.map((line) => `
                <div class="flex gap-3 p-3 rounded-xl border border-slate-200 bg-white">
                  ${productThumbHtml(line.primaryImageUrl, line.name, line.sku, "w-16 h-16 shrink-0")}
                  <div class="flex-1 min-w-0">
                    <div class="flex justify-between gap-2">
                      <a href="/producto.html?slug=${encodeURIComponent(line.slug)}" class="text-xs font-bold text-slate-900 hover:text-sky-700 line-clamp-2">${escapeHtml(line.name)}</a>
                      <button type="button" data-cart-remove="${escapeHtml(line.productId)}" aria-label="Eliminar ${escapeHtml(line.name)} del carrito" class="text-slate-600 hover:text-rose-700 p-1 cursor-pointer">✕</button>
                    </div>
                    <div class="flex items-center gap-2 mt-1">
                      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${line.pricingReason === "DETAIL" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-900"}">${escapeHtml(line.pricingLabel)}</span>
                      <span class="text-xs font-bold text-slate-700 tabular-nums">${formatCLP(line.appliedUnitPrice)} c/u</span>
                    </div>
                    ${line.nextTierHint ? `<button type="button" data-cart-upsell="${escapeHtml(line.productId)}" data-upsell-qty="${line.quantity + line.unitsToWholesale}" class="mt-1 text-[11px] font-semibold text-sky-700 hover:underline text-left cursor-pointer">${escapeHtml(line.nextTierHint)}</button>` : ""}
                    <div class="flex items-center justify-between mt-2">
                      <div class="flex items-center border border-slate-200 rounded-lg bg-slate-50">
                        <button type="button" data-cart-qty="${escapeHtml(line.productId)}" data-next-qty="${line.quantity - 1}" aria-label="Disminuir cantidad de ${escapeHtml(line.name)}" class="px-2.5 py-1.5 text-xs font-bold cursor-pointer">-</button>
                        <span class="px-2 text-xs font-bold tabular-nums">${line.quantity}</span>
                        <button type="button" data-cart-qty="${escapeHtml(line.productId)}" data-next-qty="${line.quantity + 1}" aria-label="Aumentar cantidad de ${escapeHtml(line.name)}" class="px-2.5 py-1.5 text-xs font-bold cursor-pointer">+</button>
                      </div>
                      <span class="text-sm font-extrabold text-slate-900 tabular-nums">${formatCLP(line.lineSubtotal)}</span>
                    </div>
                  </div>
                </div>
              `).join("")}

              ${state.cart?.suggestions?.length ? `
                <div class="border-t pt-3 space-y-2">
                  <p class="text-[11px] font-bold uppercase text-slate-500">Completa tu reposición</p>
                  ${state.cart.suggestions.slice(0, 3).map((s) => `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div class="min-w-0">
                        <p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(s.name)}</p>
                        <p class="text-[11px] text-slate-500">${formatCLP(s.wholesalePrice)} mayor</p>
                      </div>
                      <button type="button" data-quick-add="${escapeHtml(s.id)}" class="shrink-0 bg-white border border-slate-300 hover:border-sky-500 text-xs font-bold px-2.5 py-1.5 rounded-lg cursor-pointer">+ Agregar</button>
                    </div>
                  `).join("")}
                </div>
              ` : ""}
            `}
          </div>

          ${summary && summary.lines.length > 0 ? `
            <div class="p-5 border-t border-slate-200 bg-slate-50 space-y-3">
              <div class="flex gap-2">
                <input id="drawerCouponInput" aria-label="Código de cupón" placeholder="Cupón (ej. ALMACEN5)" class="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs outline-none" />
                ${summary.couponCode
                  ? `<button type="button" id="btnDrawerRemoveCoupon" class="px-3 py-2 rounded-lg border border-rose-200 bg-white text-rose-600 text-xs font-bold cursor-pointer">Quitar ${escapeHtml(summary.couponCode)}</button>`
                  : `<button type="button" id="btnDrawerApplyCoupon" class="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold cursor-pointer">Aplicar</button>`
                }
              </div>
              <div class="space-y-1 text-xs">
                ${summary.wholesaleSavings > 0 ? `<div class="flex justify-between text-emerald-700 font-bold"><span>Ahorro mayorista</span><span>-${formatCLP(summary.wholesaleSavings)}</span></div>` : ""}
                ${summary.couponDiscount > 0 ? `<div class="flex justify-between text-sky-700 font-bold"><span>Cupón (${escapeHtml(summary.couponCode)})</span><span>-${formatCLP(summary.couponDiscount)}</span></div>` : ""}
                <div class="flex justify-between font-display font-extrabold text-base text-slate-900 pt-1">
                  <span>Subtotal</span>
                  <span class="tabular-nums">${formatCLP(summary.totalBeforeShipping)}</span>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <a href="/cotizacion.html" class="text-center py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800">Cotizar B2B</a>
                <a href="/checkout.html" class="text-center py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold">Ir a Pagar &rarr;</a>
              </div>
            </div>
          ` : ""}
        </aside>
      </div>
    `;

    document.getElementById("btnCloseCart")?.addEventListener("click", closeCartDrawer);
    document.getElementById("cartDrawerBackdrop")?.addEventListener("click", closeCartDrawer);
    root.querySelectorAll("[data-cart-remove]").forEach((btn) =>
      btn.addEventListener("click", () => cartAction({ action: "remove", productId: btn.dataset.cartRemove }))
    );
    root.querySelectorAll("[data-cart-qty]").forEach((btn) =>
      btn.addEventListener("click", () => cartAction({ action: "updateQty", productId: btn.dataset.cartQty, quantity: Number(btn.dataset.nextQty) }))
    );
    root.querySelectorAll("[data-cart-upsell]").forEach((btn) =>
      btn.addEventListener("click", () => cartAction({ action: "updateQty", productId: btn.dataset.cartUpsell, quantity: Number(btn.dataset.upsellQty) }))
    );
    root.querySelectorAll("[data-quick-add]").forEach((btn) =>
      btn.addEventListener("click", () => addToCart(btn.dataset.quickAdd, 1, false))
    );
    document.getElementById("btnDrawerApplyCoupon")?.addEventListener("click", async () => {
      const code = document.getElementById("drawerCouponInput")?.value.trim();
      if (code) await cartAction({ action: "applyCoupon", code });
    });
    document.getElementById("btnDrawerRemoveCoupon")?.addEventListener("click", () => cartAction({ action: "removeCoupon" }));
  }

  function openCartDrawer() {
    state.drawerOpen = true;
    renderCartDrawer();
  }

  function closeCartDrawer() {
    state.drawerOpen = false;
    renderCartDrawer();
  }

  async function refreshCart() {
    try {
      state.cart = await apiFetch("/api/cart");
      updateHeaderBadges();
      if (state.drawerOpen) renderCartDrawer();
      window.dispatchEvent(new CustomEvent("elturco:cart-updated", { detail: state.cart }));
    } catch {
      // ignore
    }
  }

  function updateHeaderBadges() {
    const units = state.cart?.summary?.totalUnits ?? 0;
    const subtotal = state.cart?.summary?.subtotal ?? 0;
    const c = document.getElementById("headerCartCount");
    const t = document.getElementById("headerCartTotal");
    const m = document.getElementById("btnMobileCart");
    if (c) c.textContent = String(units);
    if (t) t.textContent = formatCLP(subtotal);
    if (m) m.innerHTML = `<span>Carro (${units})</span>`;
  }

  async function cartAction(payload) {
    try {
      state.cart = await apiFetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      updateHeaderBadges();
      renderCartDrawer();
      window.dispatchEvent(new CustomEvent("elturco:cart-updated", { detail: state.cart }));
      return state.cart;
    } catch (err) {
      notify(err.message, "error");
      return null;
    }
  }

  async function addToCart(productId, quantity = 1, openDrawer = false) {
    const updated = await cartAction({ action: "add", productId, quantity });
    if (!updated) return false;
    const line = updated.summary?.lines?.find((l) => l.productId === productId);
    notify(line ? `Agregado (${quantity} un.) ${line.name}` : "Producto agregado al carro", "success");
    if (openDrawer) openCartDrawer();
    return true;
  }

  async function bulkAddToCart(items) {
    const updated = await cartAction({ action: "bulkAdd", items });
    if (!updated) return false;
    notify(`Productos agregados al carrito (${updated.summary.totalUnits} un. totales).`, "success");
    openCartDrawer();
    return true;
  }

  function toggleCompare(item) {
    const exists = state.compareItems.some((c) => c.id === item.id);
    if (exists) {
      state.compareItems = state.compareItems.filter((c) => c.id !== item.id);
    } else {
      if (state.compareItems.length >= 4) {
        notify("Puedes comparar hasta 4 productos a la vez.", "info");
        return;
      }
      state.compareItems.push(item);
    }
    localStorage.setItem("elturco_compare", JSON.stringify(state.compareItems));
    renderCompareFloatingBar();
  }

  async function toggleFavorite(productId) {
    if (!state.user) {
      notify("Inicia sesión en Mi Cuenta para guardar favoritos.", "info");
      return;
    }
    try {
      const res = await apiFetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      if (res.favorited) state.favoriteIds.push(productId);
      else state.favoriteIds = state.favoriteIds.filter((id) => id !== productId);
      notify(res.favorited ? "Guardado en favoritos." : "Quitado de favoritos.", "info");
    } catch (err) {
      notify(err.message, "error");
    }
  }

  function createProductCardElement(p, viewMode = "grid") {
    const minQty = p.wholesaleMinQty || 6;
    const effectiveRetail = p.saleActive && p.salePrice && p.salePrice < p.retailPrice ? p.salePrice : p.retailPrice;
    const savingsAt6 = Math.max(0, (effectiveRetail - p.wholesalePrice) * minQty);
    const unitComp = formatUnitComparison(p.wholesalePrice, p.unitAmount, p.unitMeasure);
    const has12Tier = (p.priceTiers || []).find((t) => t.minQty >= 12);
    let currentQty = 1;

    const card = document.createElement("article");
    card.className =
      viewMode === "list"
        ? "product-card p-3.5 sm:p-4 flex flex-col sm:flex-row gap-4 items-center"
        : "product-card p-2.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 relative min-w-0";

    const getAppliedUnit = (q) => {
      let price = q >= minQty ? p.wholesalePrice : effectiveRetail;
      for (const tier of p.priceTiers || []) {
        if (q >= tier.minQty && tier.unitPrice < price) price = tier.unitPrice;
      }
      return price;
    };

    const catName = p.categories?.[0]?.category?.name || "";
    const brandLabel = p.brand?.name || (catName && catName !== "Sin Categorizar (Origen)" ? catName : "El Turco");
    const descSnippet = String(p.shortDescription || "").trim();
    const categoryChipHtml = catName ? `<span class="text-[10px] font-semibold bg-sky-50 text-sky-800 px-2 py-0.5 rounded-full truncate max-w-[140px]">${escapeHtml(catName)}</span>` : "";

    if (viewMode === "list") {
      card.innerHTML = `
        <a href="/producto.html?slug=${encodeURIComponent(p.slug)}" class="w-full sm:w-32 shrink-0">
          ${productThumbHtml(p.primaryImageUrl, p.name, p.sku, "h-32 w-full")}
        </a>
        <div class="flex-1 min-w-0 w-full space-y-1">
          <p class="text-[11px] font-bold uppercase text-sky-700">${escapeHtml(brandLabel)} · SKU ${escapeHtml(p.sku)}</p>
          <a href="/producto.html?slug=${encodeURIComponent(p.slug)}" class="font-display font-bold text-slate-900 hover:text-sky-700 text-base block">${escapeHtml(p.name)}</a>
          ${descSnippet ? `<p class="text-xs text-slate-600 line-clamp-2 leading-relaxed">${escapeHtml(descSnippet)}</p>` : ""}
          <div class="flex flex-wrap gap-2 pt-1">
            ${categoryChipHtml}
            ${p.presentation ? `<span class="text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full font-semibold">${escapeHtml(p.presentation)}</span>` : ""}
            ${unitComp ? `<span class="text-xs bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full font-bold">${escapeHtml(unitComp)}</span>` : ""}
            <span class="text-xs px-2.5 py-0.5 rounded-full font-bold ${p.isInStock ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}">${p.isInStock ? "Disponible" : "Sin existencias"}</span>
          </div>
        </div>
        <div class="w-full sm:w-64 shrink-0 space-y-2 border-t sm:border-t-0 sm:border-l border-slate-100 pt-3 sm:pt-0 sm:pl-4">
          <div class="flex justify-between text-xs"><span class="text-slate-500">Detalle:</span><strong class="tabular-nums">${formatCLP(effectiveRetail)}</strong></div>
          <div class="flex justify-between bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs"><span class="font-bold text-amber-900">Mayorista (${minQty}+):</span><strong class="font-display text-sm text-amber-950 tabular-nums">${formatCLP(p.wholesalePrice)}</strong></div>
          ${p.isInStock ? `
            <div class="flex items-center gap-2">
              <div class="flex items-center border border-slate-200 rounded-xl bg-slate-50">
                <button type="button" data-qty-dec aria-label="Disminuir cantidad de ${escapeHtml(p.name)}" class="min-w-[28px] min-h-[34px] px-2 py-1.5 font-bold cursor-pointer flex items-center justify-center">-</button>
                <input type="number" min="1" max="999" value="1" data-qty-input aria-label="Cantidad de ${escapeHtml(p.name)}" class="w-10 text-center text-xs font-bold bg-transparent outline-none tabular-nums" />
                <button type="button" data-qty-inc aria-label="Aumentar cantidad de ${escapeHtml(p.name)}" class="min-w-[28px] min-h-[34px] px-2 py-1.5 font-bold cursor-pointer flex items-center justify-center">+</button>
              </div>
              <button type="button" data-add-btn class="btn-turco-buy flex-1 text-white text-xs font-extrabold py-2.5 px-3 rounded-xl cursor-pointer">Agregar</button>
            </div>
          ` : `<a href="/producto.html?slug=${encodeURIComponent(p.slug)}" class="block text-center text-xs font-bold py-2 rounded-xl border border-slate-200 text-slate-500">Ver ficha</a>`}
        </div>
      `;
    } else {
      card.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2 min-h-[24px]">
            <div>
              ${p.isInStock && savingsAt6 > 0 ? `<span class="inline-block bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full">Ahorra ${formatCLP(savingsAt6)}</span>` : !p.isInStock ? `<span class="inline-block bg-slate-700 text-white text-[10px] font-bold uppercase px-2 py-0.5 rounded-full">Sin existencias</span>` : ""}
            </div>
            <div class="flex gap-1">
              <button type="button" data-cmp-btn aria-label="Comparar ${escapeHtml(p.name)}" title="Comparar" class="p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:text-sky-700 hover:border-sky-400 text-[11px] cursor-pointer transition-colors">⚖</button>
              <button type="button" data-fav-btn aria-label="Guardar ${escapeHtml(p.name)} en favoritos" title="Favorito" class="p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-400 text-[11px] cursor-pointer transition-colors">♥</button>
            </div>
          </div>

          <a href="/producto.html?slug=${encodeURIComponent(p.slug)}" class="block">
            ${productThumbHtml(p.primaryImageUrl, p.name, p.sku, "h-32 sm:h-44 w-full")}
          </a>

          <div class="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
            <span class="font-bold uppercase text-sky-700 truncate">${escapeHtml(brandLabel)}</span>
            ${p.presentation ? `<span class="bg-slate-100 text-slate-700 font-semibold px-1.5 sm:px-2 py-0.5 rounded shrink-0">${escapeHtml(p.presentation)}</span>` : categoryChipHtml}
          </div>

          <a href="/producto.html?slug=${encodeURIComponent(p.slug)}" class="font-display font-bold text-slate-900 hover:text-sky-700 text-xs sm:text-sm leading-snug line-clamp-2 min-h-[2.1rem] sm:min-h-[2.4rem] block">${escapeHtml(p.name)}</a>
          ${descSnippet ? `<p class="text-[11px] text-slate-600 line-clamp-2 leading-snug hidden sm:block">${escapeHtml(descSnippet)}</p>` : ""}
          <p class="text-[10px] sm:text-[11px] text-slate-600 truncate">SKU: ${escapeHtml(p.sku)}${catName && p.presentation ? ` · ${escapeHtml(catName)}` : ""}</p>
        </div>

        <div class="space-y-1.5 sm:space-y-2 pt-1">
          <!-- Precio original El Turco: Mayorista (6+) y Detalle -->
          ${p.isInStock ? `
            <div class="grid grid-cols-3 gap-1">
              <button type="button" data-tier-qty="1" class="tier-pill active-retail">1 u.<br><span class="tabular-nums">${formatCLP(effectiveRetail)}</span></button>
              <button type="button" data-tier-qty="${minQty}" class="tier-pill">${minQty}+ un.<br><span class="tabular-nums font-extrabold text-amber-800">${formatCLP(p.wholesalePrice)}</span></button>
              <button type="button" data-tier-qty="${has12Tier ? has12Tier.minQty : 12}" class="tier-pill">${has12Tier ? `${has12Tier.minQty}+` : "12+"}<br><span class="tabular-nums">${formatCLP(has12Tier ? has12Tier.unitPrice : p.wholesalePrice)}</span></button>
            </div>
          ` : `
            <div class="rounded-xl bg-slate-50 border border-slate-200 p-2 text-[11px] sm:text-xs flex justify-between">
              <span class="text-slate-500">Precio:</span>
              <strong class="tabular-nums">${formatCLP(p.wholesalePrice)}</strong>
            </div>
          `}

          ${unitComp ? `<p class="text-[10px] sm:text-[11px] font-semibold text-emerald-700 text-right tabular-nums">Mayorista: ${escapeHtml(unitComp)}</p>` : ""}

          ${p.isInStock ? `
            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
              <div class="flex items-center justify-between sm:justify-center border border-slate-200 rounded-xl bg-slate-50 px-1">
                <button type="button" data-qty-dec aria-label="Disminuir cantidad de ${escapeHtml(p.name)}" class="min-w-[28px] min-h-[32px] px-2 py-1.5 sm:py-2 font-bold text-slate-700 cursor-pointer flex items-center justify-center">-</button>
                <input type="number" min="1" max="999" value="1" data-qty-input aria-label="Cantidad de ${escapeHtml(p.name)}" class="w-10 text-center text-xs font-bold bg-transparent outline-none tabular-nums" />
                <button type="button" data-qty-inc aria-label="Aumentar cantidad de ${escapeHtml(p.name)}" class="min-w-[28px] min-h-[32px] px-2 py-1.5 sm:py-2 font-bold text-slate-700 cursor-pointer flex items-center justify-center">+</button>
              </div>
              <button type="button" data-add-btn class="btn-turco-buy flex-1 text-white text-[11px] sm:text-xs font-extrabold py-2.5 px-2.5 sm:px-3 rounded-xl cursor-pointer tabular-nums truncate">
                Agregar · ${formatCLP(effectiveRetail)}
              </button>
            </div>
          ` : `
            <a href="/producto.html?slug=${encodeURIComponent(p.slug)}" class="block text-center py-2 rounded-xl border border-slate-200 bg-slate-50 text-[11px] sm:text-xs font-bold text-slate-600">Sin existencias</a>
          `}
        </div>
      `;
    }

    const qtyInput = card.querySelector("[data-qty-input]");
    const addBtn = card.querySelector("[data-add-btn]");
    const tierBtns = card.querySelectorAll("[data-tier-qty]");

    const syncCardQty = (nextQ) => {
      currentQty = Math.max(1, Number(nextQ) || 1);
      if (qtyInput) qtyInput.value = String(currentQty);
      if (addBtn) {
        const uPrice = getAppliedUnit(currentQty);
        addBtn.classList.toggle("is-wholesale", currentQty >= minQty);
        addBtn.textContent = viewMode === "list" ? "Agregar" : `Agregar · ${formatCLP(uPrice * currentQty)}`;
      }
      tierBtns.forEach((b) => {
        const tq = Number(b.dataset.tierQty);
        b.classList.remove("active", "active-retail");
        if (currentQty >= minQty && tq >= minQty) {
          if (tq === (has12Tier ? has12Tier.minQty : 12) && currentQty >= tq) b.classList.add("active");
          else if (tq === minQty && currentQty < (has12Tier ? has12Tier.minQty : 12)) b.classList.add("active");
        } else if (currentQty < minQty && tq === 1) {
          b.classList.add("active-retail");
        }
      });
    };

    card.querySelector("[data-qty-dec]")?.addEventListener("click", () => syncCardQty(currentQty - 1));
    card.querySelector("[data-qty-inc]")?.addEventListener("click", () => syncCardQty(currentQty + 1));
    qtyInput?.addEventListener("change", () => syncCardQty(qtyInput.value));
    tierBtns.forEach((b) => b.addEventListener("click", () => syncCardQty(Number(b.dataset.tierQty))));
    addBtn?.addEventListener("click", async () => {
      const ok = await addToCart(p.id, currentQty, false);
      if (ok && addBtn) {
        addBtn.classList.add("is-added");
        addBtn.textContent = "✓ ¡En carro!";
        setTimeout(() => {
          addBtn.classList.remove("is-added");
          const uPrice = getAppliedUnit(currentQty);
          addBtn.textContent = viewMode === "list" ? "Agregar" : `Agregar · ${formatCLP(uPrice * currentQty)}`;
        }, 950);
      }
    });
    card.querySelector("[data-fav-btn]")?.addEventListener("click", () => toggleFavorite(p.id));
    card.querySelector("[data-cmp-btn]")?.addEventListener("click", () =>
      toggleCompare({ id: p.id, slug: p.slug, name: p.name, primaryImageUrl: p.primaryImageUrl })
    );

    return card;
  }

  async function initShell() {
    const conn = navigator.connection;
    const lowBw = Boolean(conn && (conn.saveData || /2g/i.test(conn.effectiveType || "")));
    if (lowBw) document.documentElement.classList.add("turco-low-bandwidth");
    if (!window.__ELTURCO_PAGE_SIZE__) window.__ELTURCO_PAGE_SIZE__ = lowBw ? 12 : 24;

    renderHeader();
    renderFooterAndMobileNav();
    if ("serviceWorker" in navigator) {
      window.addEventListener(
        "load",
        () => navigator.serviceWorker.register("/sw.js").catch(() => {}),
        { once: true }
      );
    }

    try {
      const sp = new URLSearchParams(window.location.search);
      if (document.body?.dataset?.page === "home" && !window.__ELTURCO_HOME_PRODS_PROMISE__) {
        const qp = new URLSearchParams({
          page: "1",
          pageSize: String(window.__ELTURCO_PAGE_SIZE__ || 24),
          sort: "featured",
          withFacets: "1",
        });
        if (sp.get("q")) qp.set("q", sp.get("q"));
        if (sp.get("category") && sp.get("category") !== "all") qp.set("category", sp.get("category"));
        if (sp.get("brand") && sp.get("brand") !== "all") qp.set("brand", sp.get("brand"));
        if (sp.get("onlyPromos") === "1") qp.set("onlyPromos", "1");
        if (sp.get("inStock") === "1") qp.set("inStock", "1");
        window.__ELTURCO_HOME_PRODS_PROMISE__ = apiFetch(`/api/products?${qp.toString()}`).catch(() => null);
      }

      const [meData, homeDataApi, cartData] = await Promise.all([
        apiFetch("/api/auth/me").catch(() => ({ user: null, favoriteIds: [] })),
        (window.__ELTURCO_HOME_DATA_PROMISE__ || apiFetch("/api/storefront/home")).catch(() => null),
        apiFetch("/api/cart").catch(() => null),
      ]);
      state.user = meData.user || null;
      state.favoriteIds = meData.favoriteIds || [];
      if (cartData) state.cart = cartData;

      let homeData = homeDataApi;
      if (!homeData) {
        const catJson = await loadStaticCatalog();
        if (catJson) {
          homeData = {
            ...catJson,
            featured: (catJson.products || []).filter((p) => p.isFeatured && p.isInStock).slice(0, 8),
            newArrivals: (catJson.products || []).filter((p) => p.isNewArrival).slice(0, 8),
            wholesaleDeals: (catJson.products || []).filter((p) => p.isInStock).slice(0, 8),
            featuredBrands: (catJson.brands || []).filter((b) => b.isFeatured).slice(0, 12),
          };
        }
      }

      if (homeData) {
        if (homeData.config) state.config = homeData.config;
        state.categories = (homeData.categories || []).map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          count: c._count?.products ?? c.count ?? 0,
        }));
        window.__ELTURCO_HOME__ = homeData;
      }
      renderHeader();
      renderFooterAndMobileNav();
      updateHeaderBadges();
      if (state.drawerOpen) renderCartDrawer();
      if (state.cart) {
        window.dispatchEvent(new CustomEvent("elturco:cart-updated", { detail: state.cart }));
      } else {
        await refreshCart();
      }
    } catch {
      // Static mode fallback active
    }
  }

  window.ElTurco = {
    CHILE_REGIONS,
    state,
    escapeHtml,
    formatCLP,
    formatUnitComparison,
    validateRut,
    formatRut,
    normalizeText,
    loadStaticCatalog,
    apiFetch,
    notify,
    productThumbHtml,
    createProductCardElement,
    setActiveNavCategory,
    navigateOrFilterCatalog,
    addToCart,
    bulkAddToCart,
    cartAction,
    refreshCart,
    openCartDrawer,
    closeCartDrawer,
    toggleFavorite,
    toggleCompare,
    initShell,
  };
})();
