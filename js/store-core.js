"use strict";(function(){"use strict";const G=[{code:"RM",name:"Región Metropolitana de Santiago",comunas:["Conchalí","Recoleta","Independencia","Quilicura","Huechuraba","Renca","Santiago","Providencia","Ñuñoa","Las Condes","Vitacura","Lo Barnechea","La Reina","Macul","Peñalolén","La Florida","Puente Alto","San Joaquín","San Miguel","La Cisterna","El Bosque","La Granja","San Ramón","La Pintana","Pedro Aguirre Cerda","Lo Espejo","Estación Central","Quinta Normal","Cerro Navia","Lo Prado","Pudahuel","Maipú","Cerrillos","San Bernardo","Colina","Lampa","Buin","Paine","Peñaflor","Talagante"]},{code:"VS",name:"Valparaíso",comunas:["Valparaíso","Viña del Mar","Quilpué","Villa Alemana","Concón","San Antonio","Quillota"]},{code:"LI",name:"O'Higgins",comunas:["Rancagua","Machalí","San Fernando","Rengo"]},{code:"ML",name:"Maule",comunas:["Talca","Curicó","Linares"]},{code:"NB",name:"Ñuble",comunas:["Chillán","San Carlos"]},{code:"BI",name:"Biobío",comunas:["Concepción","Talcahuano","San Pedro de la Paz","Los Ángeles"]},{code:"AR",name:"La Araucanía",comunas:["Temuco","Villarrica","Pucón"]},{code:"LR",name:"Los Ríos",comunas:["Valdivia","La Unión"]},{code:"LL",name:"Los Lagos",comunas:["Puerto Montt","Puerto Varas","Osorno"]},{code:"CO",name:"Coquimbo",comunas:["La Serena","Coquimbo","Ovalle"]},{code:"AN",name:"Antofagasta",comunas:["Antofagasta","Calama"]},{code:"AT",name:"Atacama",comunas:["Copiapó","Vallenar"]},{code:"TA",name:"Tarapacá",comunas:["Iquique","Alto Hospicio"]},{code:"AP",name:"Arica y Parinacota",comunas:["Arica"]},{code:"AI",name:"Aysén",comunas:["Coyhaique"]},{code:"MA",name:"Magallanes",comunas:["Punta Arenas"]}];function s(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function p(e){return"$"+Math.round(Number.isFinite(Number(e))?Number(e):0).toLocaleString("es-CL")}function D(e,t,o){return!t||t<=0||!o||e<=0?"":o==="L"?`${p(e/t)} / L`:o==="ML"?`${p(e/t*1e3)} / L`:o==="KG"?`${p(e/t)} / kg`:o==="G"?`${p(e/t*1e3)} / kg`:o==="UN"&&t>1?`${p(e/t)} c/u`:""}function N(e){return String(e||"").replace(/[^0-9kK]/g,"").toUpperCase()}function W(e){const t=N(e);if(t.length<8||t.length>9)return!1;const o=t.slice(0,-1),i=t.slice(-1);if(!/^\d+$/.test(o))return!1;let a=0,u=2;for(let d=o.length-1;d>=0;d--)a+=Number(o[d])*u,u=u===7?2:u+1;const c=11-a%11;return(c===11?"0":c===10?"K":String(c))===i}function K(e){const t=N(e);return t.length<2?t:`${t.slice(0,-1).replace(/\B(?=(\d{3})+(?!\d))/g,".")}-${t.slice(-1)}`}async function g(e,t){const o=await fetch(e,{credentials:"include",...t||{}}),a=(o.headers.get("content-type")||"").includes("application/json")?await o.json():await o.text();if(!o.ok){const u=a&&a.error||`Error HTTP ${o.status}`;throw new Error(u)}return a}const r={cart:null,user:null,favoriteIds:[],compareItems:JSON.parse(localStorage.getItem("elturco_compare")||"[]"),categories:[],config:{topAnnouncement:"Lleva 6+ del mismo producto o supera $60.000 y accede a precio mayorista en todo tu pedido",address:"Nueva Central 4431, Conchalí, Región Metropolitana",phone:"+56 9 4857 7913",whatsappNumber:"56948577913",email:"ventas@elturco.cl"},drawerOpen:!1};function J(){let e=document.getElementById("turcoToastContainer");return e||(e=document.createElement("div"),e.id="turcoToastContainer",e.className="fixed bottom-20 left-4 md:bottom-6 md:left-6 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none no-print",document.body.appendChild(e)),e}function v(e,t="success"){const o=J(),i=document.createElement("div"),a=t==="error"?"bg-red-950/95 text-red-100 border-red-800":t==="info"?"bg-slate-900/95 text-slate-100 border-slate-700":"bg-emerald-950/95 text-emerald-50 border-emerald-700";i.className=`pointer-events-auto rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold shadow-xl border ${a}`,i.textContent=e,o.appendChild(i),setTimeout(()=>i.remove(),3500)}function U(e){return`
      <span class="inline-flex items-center gap-2 select-none">
        <svg width="36" height="36" viewBox="0 0 44 44" fill="none" aria-hidden="true" class="shrink-0 sm:w-[40px] sm:h-[40px]">
          <rect width="44" height="44" rx="11" fill="${e?"#0EA5E9":"#0B1220"}" />
          <path d="M11 14H33V19H17V21.5H29V26H17V29H33V34H11V14Z" fill="#FFFFFF" />
          <circle cx="32.5" cy="11.5" r="3.5" fill="#F59E0B" />
        </svg>
        <span class="flex flex-col leading-none">
          <span class="font-display text-base sm:text-xl font-extrabold tracking-tight ${e?"text-white":"text-slate-900"}">EL TURCO</span>
          <span class="hidden sm:block text-[10px] font-bold tracking-[0.14em] uppercase mt-0.5 ${e?"text-sky-300":"text-sky-700"}">Distribuidora Mayorista</span>
        </span>
      </span>
    `}const Z=new Set(["d-ambiental-teddy-gatillo-862-c97f70.jpg","toalla-tersus-4-rollos-diseo-navideo-908-387ee1.jpg","d-genesis-lavaloza-2l-verde-744-c1d3af.jpg","d-genesis-limpia-piso-2l-934-2a98cf.jpg","d-jabon-dex-125g-163-de701c.jpg","d-suavelina-sachet-shampoo-217-c54510.jpg","d-toll-antihongos-gatillo-175-3b4716.jpg","ero-cloro-5l-652-c46860.jpg","ero-con-suavisante-5l-872-ff8a1a.jpg","ero-deterg-matic-5l-652-80c5e7.jpg","galleta-cubierta-de-chocolate-touch-x3-25gr-24und-634-9c22fa.jpg","galleta-cubirta-de-chocolate-touch-x4-25gr-24und-177-77f145.jpg","genesis-desengrasante-1lt-573-9620e3.jpg","limpia-piso-dom-1-8l-280-dddeb7.jpg","verito-detergente-5l-633-09590e.jpg","d-arcadia-clorogel-118-041cf2.jpg","d-arcadia-multiuso-845-d0475d.jpg","d-family-d-toallas-bebe-248-3212db.jpg","d-genesis-limpia-piso-2l-floral-852-2e26b5.jpg","ero-con-suavisante-5l-amarillo-339-f4cfe8.jpg"]);function I(e,t,o,i,a=!1){const u=String(e||"").trim(),c=u.split("?")[0].split("/").pop()||"";if(!u||Z.has(c))return`<div class="flex flex-col items-center justify-center gap-1 bg-slate-50 text-slate-600 rounded-xl border border-slate-200 p-2 text-center leading-tight break-words ${i}">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-700">El Turco</span>
        <span class="text-[9px] font-semibold text-slate-600">Sin foto en origen · SKU ${s(o)}</span>
      </div>`;const n=u.startsWith("/assets/products/"),d=n?c.replace(/\.[^.]+$/,""):"",$=n&&d?`/assets/thumbs/${d}.webp`:"",l=a?"eager":"lazy",m=`<img src="${s(u)}" alt="${s(t)}" width="220" height="220" loading="${l}" decoding="async" class="w-full h-full object-contain p-1.5" onerror="var p=this.closest('picture')||this;p.style.display='none';if(p.nextElementSibling)p.nextElementSibling.style.display='flex';" />`,x=$?`<picture class="w-full h-full flex items-center justify-center"><source srcset="${s($)}" type="image/webp" />${m}</picture>`:m;return`<div class="product-stage relative overflow-hidden rounded-xl flex items-center justify-center ${i}">
      ${x}
      <div style="display:none" class="w-full h-full flex-col items-center justify-center gap-1 bg-slate-50 text-slate-600 text-[9px] font-bold text-center p-2 leading-tight break-words">
        <span class="text-[10px] text-slate-700">El Turco</span>
        <span>SKU ${s(o)}</span>
      </div>
    </div>`}let B=null;async function M(){return B||(B=g("/data/catalogo.json").catch(()=>null)),B}function T(e){return String(e||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()}r.activeNavCategory="all";function w(e){const t=document.body?.dataset?.page==="home",o=e.category||"all",i=!!e.onlyPromos,a=e.q||"",u=e.brand||"all";if(t){O(i?"__promos":o),window.dispatchEvent(new CustomEvent("elturco:catalog-filter",{detail:{category:o,onlyPromos:i,q:a,brand:u,scroll:e.scroll!==!1}}));return}const c=new URLSearchParams;a&&c.set("q",a),o&&o!=="all"&&c.set("category",o),u&&u!=="all"&&c.set("brand",u),i&&c.set("onlyPromos","1");const n=c.toString()?`?${c.toString()}`:"";window.location.href=`/index.html${n}#productos`}function O(e){r.activeNavCategory=e||"all",document.querySelectorAll("[data-nav-category]").forEach(t=>{const o=t.getAttribute("data-nav-category")===r.activeNavCategory;t.classList.toggle("is-active",o)})}function H(){const e=document.getElementById("siteHeader");if(!e)return;const t=r.cart?.summary?.totalUnits??0,o=r.cart?.summary?.subtotal??0,i=r.user&&["ADMIN","SUPER_ADMIN","STAFF"].includes(r.user.role),a=r.categories||[],u=['<span><strong class="text-amber-300">REGLA MAYORISTA:</strong> Lleva <strong>6+ unidades</strong> del mismo producto o supera <strong>$60.000</strong> para acceder a Precio Mayorista</span>',`<span><strong class="text-sky-300">MEGA BODEGA CONCHALÍ:</strong> ${s(r.config.address)} · Retiro en Bodega <strong>$0</strong></span>`,'<span><strong class="text-emerald-300">DESPACHOS RM Y REGIONES:</strong> Calcula tu tarifa por comuna y sigue tu pedido en vivo</span>',`<span class="text-amber-300 font-extrabold uppercase">Venta al detalle y por mayor · WhatsApp ${s(r.config.phone)}</span>`],c=[...u,...u].join('<span class="text-amber-400/50">•</span>');e.innerHTML=`
      <header class="sticky top-0 z-50 bg-[#0B1220] text-white shadow-lg no-print">
        <!-- Fila 1: Header Principal estilo Eleodoro El Grande (Logo | Arma tu Pedido | Buscador | Cuenta & Carro) -->
        <div class="border-b border-slate-800/80">
          <div class="max-w-[1400px] mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-4">
            <button type="button" id="btnOpenMobileMenu" aria-label="Menú de categorías" class="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shrink-0 cursor-pointer">☰</button>
            <a href="/index.html" class="shrink-0">${U(!0)}</a>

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
              ${i?'<a href="/admin.html" class="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-bold hover:bg-amber-400/25">Admin</a>':""}
              <a href="/cliente.html" class="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-700 bg-slate-900/80 text-slate-200 hover:border-sky-400 hover:text-white text-xs font-bold">${r.user?s(r.user.firstName):"Mi Cuenta"}</a>
              <button type="button" id="btnOpenCart" class="inline-flex items-center gap-2 min-h-[40px] sm:min-h-[42px] px-3 sm:px-4 py-1.5 rounded-full border-2 border-sky-500/80 bg-sky-950/60 hover:bg-sky-600 text-white cursor-pointer transition-colors shrink-0">
                <span class="bg-amber-400 text-slate-950 text-[11px] font-extrabold min-w-[22px] h-[22px] px-1.5 rounded-full flex items-center justify-center tabular-nums" id="headerCartCount">${t}</span>
                <span class="text-xs font-extrabold hidden sm:inline">Carro Compras</span>
                <span id="headerCartTotal" class="hidden xl:inline text-xs font-extrabold text-amber-300 tabular-nums">${p(o)}</span>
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
              <a href="/cliente.html" class="px-3.5 py-1.5 rounded-full border border-slate-700 bg-slate-900 text-slate-200 text-[11px] font-bold">${r.user?s(r.user.firstName):"Mi Cuenta"}</a>
            </div>
          </div>
        </div>

        <!-- Fila 2: Menú Horizontal de Categorías y Accesos estilo Eleodoro (Centrado en desktop / Scroll 1 fila en móvil) -->
        <nav aria-label="Categorías y accesos principales" class="bg-[#0F172A] border-b border-slate-800">
          <div class="max-w-[1400px] mx-auto px-3 sm:px-4 py-2.5 flex items-center lg:flex-wrap lg:justify-center gap-2 overflow-x-auto no-scrollbar">
            <button type="button" data-nav-category="all" class="nav-pill-eleodoro ${r.activeNavCategory==="all"?"is-active":""}">Todos</button>
            ${a.map(l=>`<button type="button" data-nav-category="${s(l.slug)}" class="nav-pill-eleodoro ${r.activeNavCategory===l.slug?"is-active":""}">${s(l.name)}</button>`).join("")}
            <button type="button" data-nav-category="__promos" class="nav-pill-eleodoro ${r.activeNavCategory==="__promos"?"is-active":""}">Promociones</button>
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
              <div class="turco-marquee-track text-slate-200">${c}</div>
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
            ${a.map(l=>`<button type="button" data-drawer-category="${s(l.slug)}" class="w-full text-left flex justify-between px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 cursor-pointer">
                    <span>${s(l.name)}</span>
                    <span class="text-slate-400">${l.count||""}</span>
                  </button>`).join("")}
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
            ${i?'<a href="/admin.html" class="block px-3 py-2 rounded-xl bg-amber-500/20 text-amber-300">Panel Admin</a>':""}
          </div>
        </div>
        <div id="mobileMenuBackdrop" class="flex-1"></div>
      </div>
    `,document.getElementById("btnOpenCart")?.addEventListener("click",E),document.getElementById("btnHeaderArmaPedido")?.addEventListener("click",E),document.getElementById("btnMobileArmaPedido")?.addEventListener("click",E),document.getElementById("btnOpenMobileMenu")?.addEventListener("click",()=>document.getElementById("mobileDrawerMenu")?.classList.remove("hidden")),document.getElementById("btnCloseMobileMenu")?.addEventListener("click",()=>document.getElementById("mobileDrawerMenu")?.classList.add("hidden")),document.getElementById("mobileMenuBackdrop")?.addEventListener("click",()=>document.getElementById("mobileDrawerMenu")?.classList.add("hidden")),e.querySelectorAll("[data-nav-category]").forEach(l=>{l.addEventListener("click",()=>{const m=l.getAttribute("data-nav-category")||"all";w(m==="__promos"?{category:"all",onlyPromos:!0,scroll:!0}:{category:m,onlyPromos:!1,scroll:!0})})}),e.querySelectorAll("[data-drawer-category]").forEach(l=>{l.addEventListener("click",()=>{document.getElementById("mobileDrawerMenu")?.classList.add("hidden");const m=l.getAttribute("data-drawer-category")||"all";w(m==="__promos"?{category:"all",onlyPromos:!0,scroll:!0}:{category:m,onlyPromos:!1,scroll:!0})})}),document.getElementById("desktopSearchForm")?.addEventListener("submit",l=>{l.preventDefault();const m=document.getElementById("desktopSearchInput")?.value.trim()||"";document.getElementById("desktopSearchDropdown")?.classList.add("hidden"),w({category:"all",q:m,scroll:!0})}),document.getElementById("mobileSearchForm")?.addEventListener("submit",l=>{l.preventDefault();const m=document.getElementById("mobileSearchInput")?.value.trim()||"";w({category:"all",q:m,scroll:!0})});const n=document.getElementById("desktopSearchInput"),d=document.getElementById("desktopSearchDropdown");let $=null;n?.addEventListener("input",()=>{clearTimeout($);const l=n.value.trim();if(l.length<2){d?.classList.add("hidden");return}$=setTimeout(async()=>{try{let m=null;try{m=await g(`/api/products/suggest?q=${encodeURIComponent(l)}`)}catch{const x=await M();if(x&&Array.isArray(x.products)){const P=T(l).split(/\s+/).filter(b=>b.length>=2),S=x.products.filter(b=>{const A=T(`${b.name} ${b.sku} ${b.brand?.name||""} ${(b.categories||[]).map(C=>C.category?.name||"").join(" ")}`);return P.every(C=>A.includes(C))});m={products:S.slice(0,6).map(b=>({...b,brandName:b.brand?.name||null})),totalMatches:S.length,usedFuzzyFallback:!1}}}if(!d||!m)return;!m.products||m.products.length===0?d.innerHTML=`<div class="p-4 text-xs text-slate-500 text-center">Sin coincidencias para "${s(l)}". <a href="/catalogo.html" class="text-sky-700 font-bold">Ver todo</a></div>`:d.innerHTML=`
              ${m.usedFuzzyFallback?`<div class="px-4 py-1.5 bg-amber-50 text-amber-800 text-[11px] font-bold">Coincidencias aproximadas para "${s(l)}"</div>`:""}
              <div class="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                ${m.products.map(x=>`
                  <a href="/producto.html?slug=${encodeURIComponent(x.slug)}" class="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                    ${I(x.primaryImageUrl,x.name,x.sku,"w-11 h-11 shrink-0")}
                    <div class="flex-1 min-w-0">
                      <p class="text-xs font-bold text-slate-900 truncate">${s(x.name)}</p>
                      <p class="text-[11px] text-slate-500">SKU ${s(x.sku)} ${x.brandName?`· ${s(x.brandName)}`:""}</p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-[11px] text-slate-600">Detalle ${p(x.retailPrice)}</p>
                      <p class="text-xs font-extrabold text-amber-800 tabular-nums">${p(x.wholesalePrice)} mayor</p>
                    </div>
                  </a>
                `).join("")}
              </div>
              <a href="/catalogo.html?q=${encodeURIComponent(l)}" class="block text-center py-2.5 bg-sky-50 text-sky-700 text-xs font-bold hover:bg-sky-100">Ver ${m.totalMatches} resultados &rarr;</a>
            `,d.classList.remove("hidden")}catch{}},220)}),document.addEventListener("click",l=>{document.getElementById("desktopSearchWrap")?.contains(l.target)||d?.classList.add("hidden")})}function F(){const e=document.getElementById("siteFooter");e&&(e.innerHTML=`
        <footer class="bg-[#0B1220] text-slate-300 mt-16 pb-20 md:pb-8 no-print">
          <div class="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div class="space-y-3">
              ${U(!0)}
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
              <p>${s(r.config.address)}</p>
              <p>WhatsApp: <a href="https://wa.me/${s(r.config.whatsappNumber)}" target="_blank" rel="noopener noreferrer" class="text-emerald-400 font-bold">${s(r.config.phone)}</a></p>
              <p>Correo: <a href="mailto:${s(r.config.email)}" class="text-sky-300">${s(r.config.email)}</a></p>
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
      `);const t=document.getElementById("mobileBottomNav");if(t){const o=r.cart?.summary?.totalUnits??0;t.innerHTML=`
        <nav class="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B1220]/95 text-slate-100 backdrop-blur-md border-t border-slate-800 px-2 py-1.5 flex items-center justify-around no-print">
          <a href="/index.html" id="btnBottomHome" class="flex flex-col items-center text-[10px] font-bold text-slate-200 px-3 py-1">Inicio</a>
          <button type="button" id="btnBottomMenu" class="flex flex-col items-center text-[10px] font-bold text-sky-300 px-3 py-1 cursor-pointer">Menú</button>
          <button type="button" id="btnBottomPromos" class="flex flex-col items-center text-[10px] font-bold text-amber-300 px-3 py-1 cursor-pointer">Promos</button>
          <button type="button" id="btnMobileCart" class="flex flex-col items-center text-[10px] font-extrabold text-white px-3 py-1 cursor-pointer">
            <span>Carro (<span id="bottomCartCount">${o}</span>)</span>
          </button>
        </nav>
        <div id="compareFloatingPill"></div>
        <a href="https://wa.me/${s(r.config.whatsappNumber)}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp Ventas El Turco" title="WhatsApp Ventas" class="fixed bottom-20 md:bottom-5 right-4 z-40 inline-flex items-center justify-center w-12 h-12 bg-emerald-700 hover:bg-emerald-800 text-white rounded-full shadow-lg border border-emerald-400/30 no-print transition-transform hover:scale-105">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.03 2c-5.52 0-10 4.44-10 9.91 0 1.75.46 3.45 1.34 4.95L2 22l5.29-1.38a10 10 0 0 0 4.74 1.2h.01c5.52 0 10-4.44 10-9.91S17.55 2 12.03 2zm5.82 14.12c-.25.7-1.45 1.34-2.01 1.41-.51.07-1.17.1-1.88-.12-.43-.14-.99-.32-1.71-.63-3.01-1.29-4.97-4.3-5.12-4.5-.15-.2-1.22-1.61-1.22-3.07s.77-2.18 1.05-2.48c.27-.3.6-.37.8-.37h.57c.18 0 .43-.07.67.51.25.6.85 2.07.92 2.22.08.15.13.33.03.53-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.3-.13.6.17.3.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.36 1.45.3.15.48.13.65-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.12.08.7-.17 1.4z"/></svg>
          <span class="sr-only">WhatsApp Ventas El Turco</span>
        </a>
      `,document.getElementById("btnBottomMenu")?.addEventListener("click",()=>document.getElementById("mobileDrawerMenu")?.classList.remove("hidden")),document.getElementById("btnBottomPromos")?.addEventListener("click",()=>w({category:"all",onlyPromos:!0,scroll:!0})),document.getElementById("btnMobileCart")?.addEventListener("click",E),j()}}function j(){const e=document.getElementById("compareFloatingPill");if(e){if(!r.compareItems||r.compareItems.length===0){e.innerHTML="";return}e.innerHTML=`
      <div class="fixed bottom-20 md:bottom-6 left-4 z-40 bg-[#0B1220] text-white rounded-2xl shadow-xl border border-slate-700 px-4 py-2.5 flex items-center gap-3 no-print">
        <span class="text-xs font-bold">${r.compareItems.length} para comparar</span>
        <a href="/comparar.html?ids=${encodeURIComponent(r.compareItems.map(t=>t.slug).join(","))}" class="bg-sky-600 text-white text-xs font-bold px-3 py-1 rounded-lg">Comparar</a>
        <button type="button" id="btnClearCompare" aria-label="Cerrar comparador" class="text-slate-300 hover:text-white text-xs cursor-pointer">✕</button>
      </div>
    `,document.getElementById("btnClearCompare")?.addEventListener("click",()=>{r.compareItems=[],localStorage.setItem("elturco_compare","[]"),j()})}}function L(){const e=document.getElementById("cartDrawerRoot");if(!e)return;if(!r.drawerOpen){e.innerHTML="";return}const t=r.cart?.summary,o=t?.cartThreshold??6e4,i=Math.min(100,Math.round((t?.subtotal??0)/Math.max(1,o)*100));e.innerHTML=`
      <div class="fixed inset-0 z-[85] flex justify-end bg-slate-950/60 backdrop-blur-xs no-print">
        <div id="cartDrawerBackdrop" class="flex-1"></div>
        <aside class="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
          <div class="px-5 py-4 bg-[#0B1220] text-white flex items-center justify-between">
            <div>
              <h2 class="font-display font-bold text-base">Tu Carrito de Compras</h2>
              <p class="text-[11px] text-slate-300">${t?.totalUnits??0} unidades · Precio mayorista verificado en servidor</p>
            </div>
            <button type="button" id="btnCloseCart" aria-label="Cerrar carrito" class="min-w-[40px] min-h-[40px] rounded-lg hover:bg-white/10 text-white cursor-pointer">✕</button>
          </div>

          ${t&&t.lines.length>0?`
            <div class="px-5 py-3 bg-amber-50 border-b border-amber-200 text-xs">
              ${t.wholesaleUnlockedByCart?`<p class="font-bold text-emerald-800">¡Precio Mayorista activado en todo tu pedido! Ahorro: ${p(t.wholesaleSavings)}</p>`:`<p class="font-semibold text-amber-900">Te faltan <strong>${p(t.amountToCartWholesale)}</strong> para activar precio mayorista en todo el carro (o lleva 6+ un. por producto).</p><div class="w-full h-2 bg-amber-200 rounded-full mt-1.5 overflow-hidden"><div class="h-full bg-amber-500" style="width:${i}%"></div></div>`}
            </div>
          `:""}

          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            ${!t||t.lines.length===0?`
              <div class="text-center py-12 space-y-3">
                <p class="font-display font-bold text-slate-800">Tu carrito está vacío</p>
                <p class="text-xs text-slate-500">Explora los 727 productos activos o usa Compra Rápida.</p>
                <a href="/catalogo.html" class="inline-block bg-sky-600 text-white text-xs font-bold px-5 py-2.5 rounded-xl">Ir al Catálogo</a>
              </div>
            `:`
              ${t.lines.map(a=>`
                <div class="flex gap-3 p-3 rounded-xl border border-slate-200 bg-white">
                  ${I(a.primaryImageUrl,a.name,a.sku,"w-16 h-16 shrink-0")}
                  <div class="flex-1 min-w-0">
                    <div class="flex justify-between gap-2">
                      <a href="/producto.html?slug=${encodeURIComponent(a.slug)}" class="text-xs font-bold text-slate-900 hover:text-sky-700 line-clamp-2">${s(a.name)}</a>
                      <button type="button" data-cart-remove="${s(a.productId)}" aria-label="Eliminar ${s(a.name)} del carrito" class="text-slate-600 hover:text-rose-700 p-1 cursor-pointer">✕</button>
                    </div>
                    <div class="flex items-center gap-2 mt-1">
                      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${a.pricingReason==="DETAIL"?"bg-slate-100 text-slate-600":"bg-amber-100 text-amber-900"}">${s(a.pricingLabel)}</span>
                      <span class="text-xs font-bold text-slate-700 tabular-nums">${p(a.appliedUnitPrice)} c/u</span>
                    </div>
                    ${a.nextTierHint?`<button type="button" data-cart-upsell="${s(a.productId)}" data-upsell-qty="${a.quantity+a.unitsToWholesale}" class="mt-1 text-[11px] font-semibold text-sky-700 hover:underline text-left cursor-pointer">${s(a.nextTierHint)}</button>`:""}
                    <div class="flex items-center justify-between mt-2">
                      <div class="flex items-center border border-slate-200 rounded-lg bg-slate-50">
                        <button type="button" data-cart-qty="${s(a.productId)}" data-next-qty="${a.quantity-1}" aria-label="Disminuir cantidad de ${s(a.name)}" class="px-2.5 py-1.5 text-xs font-bold cursor-pointer">-</button>
                        <span class="px-2 text-xs font-bold tabular-nums">${a.quantity}</span>
                        <button type="button" data-cart-qty="${s(a.productId)}" data-next-qty="${a.quantity+1}" aria-label="Aumentar cantidad de ${s(a.name)}" class="px-2.5 py-1.5 text-xs font-bold cursor-pointer">+</button>
                      </div>
                      <span class="text-sm font-extrabold text-slate-900 tabular-nums">${p(a.lineSubtotal)}</span>
                    </div>
                  </div>
                </div>
              `).join("")}

              ${r.cart?.suggestions?.length?`
                <div class="border-t pt-3 space-y-2">
                  <p class="text-[11px] font-bold uppercase text-slate-500">Completa tu reposición</p>
                  ${r.cart.suggestions.slice(0,3).map(a=>`
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div class="min-w-0">
                        <p class="text-xs font-bold text-slate-800 truncate">${s(a.name)}</p>
                        <p class="text-[11px] text-slate-500">${p(a.wholesalePrice)} mayor</p>
                      </div>
                      <button type="button" data-quick-add="${s(a.id)}" class="shrink-0 bg-white border border-slate-300 hover:border-sky-500 text-xs font-bold px-2.5 py-1.5 rounded-lg cursor-pointer">+ Agregar</button>
                    </div>
                  `).join("")}
                </div>
              `:""}
            `}
          </div>

          ${t&&t.lines.length>0?`
            <div class="p-5 border-t border-slate-200 bg-slate-50 space-y-3">
              <div class="flex gap-2">
                <input id="drawerCouponInput" aria-label="Código de cupón" placeholder="Cupón (ej. ALMACEN5)" class="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs outline-none" />
                ${t.couponCode?`<button type="button" id="btnDrawerRemoveCoupon" class="px-3 py-2 rounded-lg border border-rose-200 bg-white text-rose-600 text-xs font-bold cursor-pointer">Quitar ${s(t.couponCode)}</button>`:'<button type="button" id="btnDrawerApplyCoupon" class="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold cursor-pointer">Aplicar</button>'}
              </div>
              <div class="space-y-1 text-xs">
                ${t.wholesaleSavings>0?`<div class="flex justify-between text-emerald-700 font-bold"><span>Ahorro mayorista</span><span>-${p(t.wholesaleSavings)}</span></div>`:""}
                ${t.couponDiscount>0?`<div class="flex justify-between text-sky-700 font-bold"><span>Cupón (${s(t.couponCode)})</span><span>-${p(t.couponDiscount)}</span></div>`:""}
                <div class="flex justify-between font-display font-extrabold text-base text-slate-900 pt-1">
                  <span>Subtotal</span>
                  <span class="tabular-nums">${p(t.totalBeforeShipping)}</span>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <a href="/cotizacion.html" class="text-center py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800">Cotizar B2B</a>
                <a href="/checkout.html" class="text-center py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold">Ir a Pagar &rarr;</a>
              </div>
            </div>
          `:""}
        </aside>
      </div>
    `,document.getElementById("btnCloseCart")?.addEventListener("click",_),document.getElementById("cartDrawerBackdrop")?.addEventListener("click",_),e.querySelectorAll("[data-cart-remove]").forEach(a=>a.addEventListener("click",()=>k({action:"remove",productId:a.dataset.cartRemove}))),e.querySelectorAll("[data-cart-qty]").forEach(a=>a.addEventListener("click",()=>k({action:"updateQty",productId:a.dataset.cartQty,quantity:Number(a.dataset.nextQty)}))),e.querySelectorAll("[data-cart-upsell]").forEach(a=>a.addEventListener("click",()=>k({action:"updateQty",productId:a.dataset.cartUpsell,quantity:Number(a.dataset.upsellQty)}))),e.querySelectorAll("[data-quick-add]").forEach(a=>a.addEventListener("click",()=>R(a.dataset.quickAdd,1,!1))),document.getElementById("btnDrawerApplyCoupon")?.addEventListener("click",async()=>{const a=document.getElementById("drawerCouponInput")?.value.trim();a&&await k({action:"applyCoupon",code:a})}),document.getElementById("btnDrawerRemoveCoupon")?.addEventListener("click",()=>k({action:"removeCoupon"}))}function E(){r.drawerOpen=!0,L()}function _(){r.drawerOpen=!1,L()}async function z(){try{r.cart=await g("/api/cart"),q(),r.drawerOpen&&L(),window.dispatchEvent(new CustomEvent("elturco:cart-updated",{detail:r.cart}))}catch{}}function q(){const e=r.cart?.summary?.totalUnits??0,t=r.cart?.summary?.subtotal??0,o=document.getElementById("headerCartCount"),i=document.getElementById("headerCartTotal"),a=document.getElementById("btnMobileCart");o&&(o.textContent=String(e)),i&&(i.textContent=p(t)),a&&(a.innerHTML=`<span>Carro (${e})</span>`)}async function k(e){try{return r.cart=await g("/api/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(e)}),q(),L(),window.dispatchEvent(new CustomEvent("elturco:cart-updated",{detail:r.cart})),r.cart}catch(t){return v(t.message,"error"),null}}async function R(e,t=1,o=!1){const i=await k({action:"add",productId:e,quantity:t});if(!i)return!1;const a=i.summary?.lines?.find(u=>u.productId===e);return v(a?`Agregado (${t} un.) ${a.name}`:"Producto agregado al carro","success"),o&&E(),!0}async function Y(e){const t=await k({action:"bulkAdd",items:e});return t?(v(`Productos agregados al carrito (${t.summary.totalUnits} un. totales).`,"success"),E(),!0):!1}function Q(e){if(r.compareItems.some(o=>o.id===e.id))r.compareItems=r.compareItems.filter(o=>o.id!==e.id);else{if(r.compareItems.length>=4){v("Puedes comparar hasta 4 productos a la vez.","info");return}r.compareItems.push(e)}localStorage.setItem("elturco_compare",JSON.stringify(r.compareItems)),j()}async function V(e){if(!r.user){v("Inicia sesión en Mi Cuenta para guardar favoritos.","info");return}try{const t=await g("/api/favorites",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:e})});t.favorited?r.favoriteIds.push(e):r.favoriteIds=r.favoriteIds.filter(o=>o!==e),v(t.favorited?"Guardado en favoritos.":"Quitado de favoritos.","info")}catch(t){v(t.message,"error")}}function X(e,t="grid"){const o=e.wholesaleMinQty||6,i=e.saleActive&&e.salePrice&&e.salePrice<e.retailPrice?e.salePrice:e.retailPrice,a=Math.max(0,(i-e.wholesalePrice)*o),u=D(e.wholesalePrice,e.unitAmount,e.unitMeasure),c=(e.priceTiers||[]).find(y=>y.minQty>=12);let n=1;const d=document.createElement("article");d.className=t==="list"?"product-card p-3.5 sm:p-4 flex flex-col sm:flex-row gap-4 items-center":"product-card p-2.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 relative min-w-0";const $=y=>{let f=y>=o?e.wholesalePrice:i;for(const h of e.priceTiers||[])y>=h.minQty&&h.unitPrice<f&&(f=h.unitPrice);return f},l=e.categories?.[0]?.category?.name||"",m=e.brand?.name||(l&&l!=="Sin Categorizar (Origen)"?l:"El Turco"),x=String(e.shortDescription||"").trim(),P=l?`<span class="text-[10px] font-semibold bg-sky-50 text-sky-800 px-2 py-0.5 rounded-full truncate max-w-[140px]">${s(l)}</span>`:"";t==="list"?d.innerHTML=`
        <a href="/producto.html?slug=${encodeURIComponent(e.slug)}" class="w-full sm:w-32 shrink-0">
          ${I(e.primaryImageUrl,e.name,e.sku,"h-32 w-full")}
        </a>
        <div class="flex-1 min-w-0 w-full space-y-1">
          <p class="text-[11px] font-bold uppercase text-sky-700">${s(m)} · SKU ${s(e.sku)}</p>
          <a href="/producto.html?slug=${encodeURIComponent(e.slug)}" class="font-display font-bold text-slate-900 hover:text-sky-700 text-base block">${s(e.name)}</a>
          ${x?`<p class="text-xs text-slate-600 line-clamp-2 leading-relaxed">${s(x)}</p>`:""}
          <div class="flex flex-wrap gap-2 pt-1">
            ${P}
            ${e.presentation?`<span class="text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full font-semibold">${s(e.presentation)}</span>`:""}
            ${u?`<span class="text-xs bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full font-bold">${s(u)}</span>`:""}
            <span class="text-xs px-2.5 py-0.5 rounded-full font-bold ${e.isInStock?"bg-emerald-50 text-emerald-700":"bg-slate-100 text-slate-500"}">${e.isInStock?"Disponible":"Sin existencias"}</span>
          </div>
        </div>
        <div class="w-full sm:w-64 shrink-0 space-y-2 border-t sm:border-t-0 sm:border-l border-slate-100 pt-3 sm:pt-0 sm:pl-4">
          <div class="flex justify-between text-xs"><span class="text-slate-500">Detalle:</span><strong class="tabular-nums">${p(i)}</strong></div>
          <div class="flex justify-between bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs"><span class="font-bold text-amber-900">Mayorista (${o}+):</span><strong class="font-display text-sm text-amber-950 tabular-nums">${p(e.wholesalePrice)}</strong></div>
          ${e.isInStock?`
            <div class="flex items-center gap-2">
              <div class="flex items-center border border-slate-200 rounded-xl bg-slate-50">
                <button type="button" data-qty-dec aria-label="Disminuir cantidad de ${s(e.name)}" class="min-w-[28px] min-h-[34px] px-2 py-1.5 font-bold cursor-pointer flex items-center justify-center">-</button>
                <input type="number" min="1" max="999" value="1" data-qty-input aria-label="Cantidad de ${s(e.name)}" class="w-10 text-center text-xs font-bold bg-transparent outline-none tabular-nums" />
                <button type="button" data-qty-inc aria-label="Aumentar cantidad de ${s(e.name)}" class="min-w-[28px] min-h-[34px] px-2 py-1.5 font-bold cursor-pointer flex items-center justify-center">+</button>
              </div>
              <button type="button" data-add-btn class="btn-turco-buy flex-1 text-white text-xs font-extrabold py-2.5 px-3 rounded-xl cursor-pointer">Agregar</button>
            </div>
          `:`<a href="/producto.html?slug=${encodeURIComponent(e.slug)}" class="block text-center text-xs font-bold py-2 rounded-xl border border-slate-200 text-slate-500">Ver ficha</a>`}
        </div>
      `:d.innerHTML=`
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2 min-h-[24px]">
            <div>
              ${e.isInStock&&a>0?`<span class="inline-block bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full">Ahorra ${p(a)}</span>`:e.isInStock?"":'<span class="inline-block bg-slate-700 text-white text-[10px] font-bold uppercase px-2 py-0.5 rounded-full">Sin existencias</span>'}
            </div>
            <div class="flex gap-1">
              <button type="button" data-cmp-btn aria-label="Comparar ${s(e.name)}" title="Comparar" class="p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:text-sky-700 hover:border-sky-400 text-[11px] cursor-pointer transition-colors">⚖</button>
              <button type="button" data-fav-btn aria-label="Guardar ${s(e.name)} en favoritos" title="Favorito" class="p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-400 text-[11px] cursor-pointer transition-colors">♥</button>
            </div>
          </div>

          <a href="/producto.html?slug=${encodeURIComponent(e.slug)}" class="block">
            ${I(e.primaryImageUrl,e.name,e.sku,"h-32 sm:h-44 w-full")}
          </a>

          <div class="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
            <span class="font-bold uppercase text-sky-700 truncate">${s(m)}</span>
            ${e.presentation?`<span class="bg-slate-100 text-slate-700 font-semibold px-1.5 sm:px-2 py-0.5 rounded shrink-0">${s(e.presentation)}</span>`:P}
          </div>

          <a href="/producto.html?slug=${encodeURIComponent(e.slug)}" class="font-display font-bold text-slate-900 hover:text-sky-700 text-xs sm:text-sm leading-snug line-clamp-2 min-h-[2.1rem] sm:min-h-[2.4rem] block">${s(e.name)}</a>
          ${x?`<p class="text-[11px] text-slate-600 line-clamp-2 leading-snug hidden sm:block">${s(x)}</p>`:""}
          <p class="text-[10px] sm:text-[11px] text-slate-600 truncate">SKU: ${s(e.sku)}${l&&e.presentation?` · ${s(l)}`:""}</p>
        </div>

        <div class="space-y-1.5 sm:space-y-2 pt-1">
          <!-- Precio original El Turco: Mayorista (6+) y Detalle -->
          ${e.isInStock?`
            <div class="grid grid-cols-3 gap-1">
              <button type="button" data-tier-qty="1" class="tier-pill active-retail">1 u.<br><span class="tabular-nums">${p(i)}</span></button>
              <button type="button" data-tier-qty="${o}" class="tier-pill">${o}+ un.<br><span class="tabular-nums font-extrabold text-amber-800">${p(e.wholesalePrice)}</span></button>
              <button type="button" data-tier-qty="${c?c.minQty:12}" class="tier-pill">${c?`${c.minQty}+`:"12+"}<br><span class="tabular-nums">${p(c?c.unitPrice:e.wholesalePrice)}</span></button>
            </div>
          `:`
            <div class="rounded-xl bg-slate-50 border border-slate-200 p-2 text-[11px] sm:text-xs flex justify-between">
              <span class="text-slate-500">Precio:</span>
              <strong class="tabular-nums">${p(e.wholesalePrice)}</strong>
            </div>
          `}

          ${u?`<p class="text-[10px] sm:text-[11px] font-semibold text-emerald-700 text-right tabular-nums">Mayorista: ${s(u)}</p>`:""}

          ${e.isInStock?`
            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
              <div class="flex items-center justify-between sm:justify-center border border-slate-200 rounded-xl bg-slate-50 px-1">
                <button type="button" data-qty-dec aria-label="Disminuir cantidad de ${s(e.name)}" class="min-w-[28px] min-h-[32px] px-2 py-1.5 sm:py-2 font-bold text-slate-700 cursor-pointer flex items-center justify-center">-</button>
                <input type="number" min="1" max="999" value="1" data-qty-input aria-label="Cantidad de ${s(e.name)}" class="w-10 text-center text-xs font-bold bg-transparent outline-none tabular-nums" />
                <button type="button" data-qty-inc aria-label="Aumentar cantidad de ${s(e.name)}" class="min-w-[28px] min-h-[32px] px-2 py-1.5 sm:py-2 font-bold text-slate-700 cursor-pointer flex items-center justify-center">+</button>
              </div>
              <button type="button" data-add-btn class="btn-turco-buy flex-1 text-white text-[11px] sm:text-xs font-extrabold py-2.5 px-2.5 sm:px-3 rounded-xl cursor-pointer tabular-nums truncate">
                Agregar · ${p(i)}
              </button>
            </div>
          `:`
            <a href="/producto.html?slug=${encodeURIComponent(e.slug)}" class="block text-center py-2 rounded-xl border border-slate-200 bg-slate-50 text-[11px] sm:text-xs font-bold text-slate-600">Sin existencias</a>
          `}
        </div>
      `;const S=d.querySelector("[data-qty-input]"),b=d.querySelector("[data-add-btn]"),A=d.querySelectorAll("[data-tier-qty]"),C=y=>{if(n=Math.max(1,Number(y)||1),S&&(S.value=String(n)),b){const f=$(n);b.classList.toggle("is-wholesale",n>=o),b.textContent=t==="list"?"Agregar":`Agregar · ${p(f*n)}`}A.forEach(f=>{const h=Number(f.dataset.tierQty);f.classList.remove("active","active-retail"),n>=o&&h>=o?(h===(c?c.minQty:12)&&n>=h||h===o&&n<(c?c.minQty:12))&&f.classList.add("active"):n<o&&h===1&&f.classList.add("active-retail")})};return d.querySelector("[data-qty-dec]")?.addEventListener("click",()=>C(n-1)),d.querySelector("[data-qty-inc]")?.addEventListener("click",()=>C(n+1)),S?.addEventListener("change",()=>C(S.value)),A.forEach(y=>y.addEventListener("click",()=>C(Number(y.dataset.tierQty)))),b?.addEventListener("click",async()=>{await R(e.id,n,!1)&&b&&(b.classList.add("is-added"),b.textContent="✓ ¡En carro!",setTimeout(()=>{b.classList.remove("is-added");const f=$(n);b.textContent=t==="list"?"Agregar":`Agregar · ${p(f*n)}`},950))}),d.querySelector("[data-fav-btn]")?.addEventListener("click",()=>V(e.id)),d.querySelector("[data-cmp-btn]")?.addEventListener("click",()=>Q({id:e.id,slug:e.slug,name:e.name,primaryImageUrl:e.primaryImageUrl})),d}async function ee(){const e=navigator.connection,t=!!(e&&(e.saveData||/2g/i.test(e.effectiveType||"")));t&&document.documentElement.classList.add("turco-low-bandwidth"),window.__ELTURCO_PAGE_SIZE__||(window.__ELTURCO_PAGE_SIZE__=t?12:24),H(),F(),"serviceWorker"in navigator&&window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}),{once:!0});try{const o=new URLSearchParams(window.location.search);if(document.body?.dataset?.page==="home"&&!window.__ELTURCO_HOME_PRODS_PROMISE__){const n=new URLSearchParams({page:"1",pageSize:String(window.__ELTURCO_PAGE_SIZE__||24),sort:"featured",withFacets:"1"});o.get("q")&&n.set("q",o.get("q")),o.get("category")&&o.get("category")!=="all"&&n.set("category",o.get("category")),o.get("brand")&&o.get("brand")!=="all"&&n.set("brand",o.get("brand")),o.get("onlyPromos")==="1"&&n.set("onlyPromos","1"),o.get("inStock")==="1"&&n.set("inStock","1"),window.__ELTURCO_HOME_PRODS_PROMISE__=g(`/api/products?${n.toString()}`).catch(()=>null)}const[i,a,u]=await Promise.all([g("/api/auth/me").catch(()=>({user:null,favoriteIds:[]})),(window.__ELTURCO_HOME_DATA_PROMISE__||g("/api/storefront/home")).catch(()=>null),g("/api/cart").catch(()=>null)]);r.user=i.user||null,r.favoriteIds=i.favoriteIds||[],u&&(r.cart=u);let c=a;if(!c){const n=await M();n&&(c={...n,featured:(n.products||[]).filter(d=>d.isFeatured&&d.isInStock).slice(0,8),newArrivals:(n.products||[]).filter(d=>d.isNewArrival).slice(0,8),wholesaleDeals:(n.products||[]).filter(d=>d.isInStock).slice(0,8),featuredBrands:(n.brands||[]).filter(d=>d.isFeatured).slice(0,12)})}c&&(c.config&&(r.config=c.config),r.categories=(c.categories||[]).map(n=>({id:n.id,name:n.name,slug:n.slug,count:n._count?.products??n.count??0})),window.__ELTURCO_HOME__=c),H(),F(),q(),r.drawerOpen&&L(),r.cart?window.dispatchEvent(new CustomEvent("elturco:cart-updated",{detail:r.cart})):await z()}catch{}}window.ElTurco={CHILE_REGIONS:G,state:r,escapeHtml:s,formatCLP:p,formatUnitComparison:D,validateRut:W,formatRut:K,normalizeText:T,loadStaticCatalog:M,apiFetch:g,notify:v,productThumbHtml:I,createProductCardElement:X,setActiveNavCategory:O,navigateOrFilterCatalog:w,addToCart:R,bulkAddToCart:Y,cartAction:k,refreshCart:z,openCartDrawer:E,closeCartDrawer:_,toggleFavorite:V,toggleCompare:Q,initShell:ee}})();
