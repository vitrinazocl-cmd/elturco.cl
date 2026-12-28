(function () {
  "use strict";

  const ET = window.ElTurco;

  function initHeroSlider() {
    const slider = document.getElementById("heroMainSlider");
    const track = document.getElementById("heroSliderTrack");
    if (!slider || !track) return;
    const slides = Array.from(track.children);
    if (slides.length <= 1) return;

    if (slider.__heroTimer) {
      clearInterval(slider.__heroTimer);
      slider.__heroTimer = null;
    }
    if (slider.__heroAbort) {
      slider.__heroAbort.abort();
    }
    const ac = new AbortController();
    slider.__heroAbort = ac;

    const dots = slider.querySelectorAll("[data-slide-to]");
    const prevBtn = document.getElementById("heroSlidePrev");
    const nextBtn = document.getElementById("heroSlideNext");
    let current = 0;
    let paused = false;
    let touchStartX = null;

    function goTo(idx) {
      current = ((idx % slides.length) + slides.length) % slides.length;
      track.style.transform = `translateX(-${current * 100}%)`;
      dots.forEach((dot, i) => {
        const active = i === current;
        dot.classList.toggle("is-active", active);
        dot.setAttribute("aria-pressed", active ? "true" : "false");
      });
      const vid = slides[current]?.querySelector("video");
      if (vid && vid.paused) {
        vid.play().catch(() => {});
      }
    }

    function stopAuto() {
      if (slider.__heroTimer) {
        clearInterval(slider.__heroTimer);
        slider.__heroTimer = null;
      }
    }

    function startAuto() {
      stopAuto();
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
      slider.__heroTimer = setInterval(() => {
        if (!paused) goTo(current + 1);
      }, 5500);
    }

    prevBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      goTo(current - 1);
      startAuto();
    }, { signal: ac.signal });
    nextBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      goTo(current + 1);
      startAuto();
    }, { signal: ac.signal });
    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        goTo(Number(dot.dataset.slideTo || 0));
        startAuto();
      }, { signal: ac.signal });
    });

    slider.addEventListener("mouseenter", () => { paused = true; }, { signal: ac.signal });
    slider.addEventListener("mouseleave", () => { paused = false; }, { signal: ac.signal });
    slider.addEventListener("focusin", () => { paused = true; }, { signal: ac.signal });
    slider.addEventListener("focusout", () => { paused = false; }, { signal: ac.signal });

    slider.addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches?.[0]?.clientX ?? null;
    }, { passive: true, signal: ac.signal });
    slider.addEventListener("touchend", (e) => {
      if (touchStartX === null) return;
      const dx = (e.changedTouches?.[0]?.clientX ?? touchStartX) - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) >= 40) {
        goTo(dx < 0 ? current + 1 : current - 1);
        startAuto();
      }
    }, { passive: true, signal: ac.signal });

    goTo(0);
    startAuto();
  }

  function mountLiveCatalogEngine(opts) {
    const sp = new URLSearchParams(window.location.search);
    const state = {
      q: sp.get("q") || "",
      category: sp.get("category") || "all",
      brand: sp.get("brand") || "all",
      inStock: sp.get("inStock") === "1",
      onlyPromos: sp.get("onlyPromos") === "1",
      minPrice: sp.get("minPrice") || "",
      maxPrice: sp.get("maxPrice") || "",
      sort: sp.get("sort") || "featured",
      page: Number(sp.get("page") || 1),
      view: "grid",
    };

    const elQ = document.getElementById(opts.searchId);
    const elCat = document.getElementById(opts.categoryId);
    const elBrand = document.getElementById(opts.brandId);
    const elMin = opts.minPriceId ? document.getElementById(opts.minPriceId) : null;
    const elMax = opts.maxPriceId ? document.getElementById(opts.maxPriceId) : null;
    const elStock = document.getElementById(opts.inStockId);
    const elPromos = document.getElementById(opts.promosId);
    const elSort = document.getElementById(opts.sortId);

    if (elQ) elQ.value = state.q;
    if (elMin) elMin.value = state.minPrice;
    if (elMax) elMax.value = state.maxPrice;
    if (elStock) elStock.checked = state.inStock;
    if (elPromos) elPromos.checked = state.onlyPromos;
    if (elSort) elSort.value = state.sort;

    let facetsLoaded = false;

    function queryStaticCatalog(catJson) {
      const tokens = ET.normalizeText(state.q).split(/\s+/).filter((t) => t.length >= 2);
      const minP = state.minPrice ? Number(state.minPrice) : 0;
      const maxP = state.maxPrice ? Number(state.maxPrice) : 0;
      let list = (catJson.products || []).filter((p) => {
        if (state.category !== "all" && !(p.categories || []).some((c) => c.category?.slug === state.category)) return false;
        if (state.brand !== "all" && p.brand?.slug !== state.brand) return false;
        if (state.inStock && (!p.isInStock || p.stockQty <= 0)) return false;
        if (state.onlyPromos && !p.saleActive && !(p.priceTiers && p.priceTiers.length > 0)) return false;
        if (minP > 0 && p.wholesalePrice < minP) return false;
        if (maxP > 0 && p.wholesalePrice > maxP) return false;
        if (tokens.length > 0) {
          const hay = ET.normalizeText(`${p.name} ${p.sku} ${p.presentation || ""} ${p.brand?.name || ""} ${(p.categories || []).map((c) => c.category?.name || "").join(" ")}`);
          if (!tokens.every((t) => hay.includes(t))) return false;
        }
        return true;
      });

      list = [...list].sort((a, b) => {
        if (state.sort === "price_asc") return a.wholesalePrice - b.wholesalePrice;
        if (state.sort === "price_desc") return b.wholesalePrice - a.wholesalePrice;
        if (state.sort === "name_asc") return a.name.localeCompare(b.name, "es");
        if (state.sort === "newest") return Number(b.isNewArrival) - Number(a.isNewArrival);
        if (state.sort === "bestseller") return Number(b.isBestSeller) - Number(a.isBestSeller);
        return (Number(b.isInStock) - Number(a.isInStock)) || (Number(b.isFeatured) - Number(a.isFeatured)) || a.name.localeCompare(b.name, "es");
      });

      const pageSize = 24;
      const totalCount = list.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      const safePage = Math.min(state.page, totalPages);
      return {
        items: list.slice((safePage - 1) * pageSize, safePage * pageSize),
        totalCount,
        page: safePage,
        pageSize,
        totalPages,
        categories: catJson.categories || [],
        brands: catJson.brands || [],
        usedFuzzyFallback: false,
      };
    }

    function renderCategoryPills(categoriesList) {
      const pillsRoot = opts.pillsId ? document.getElementById(opts.pillsId) : null;
      if (!pillsRoot || !Array.isArray(categoriesList)) return;
      const pills = [
        { slug: "all", name: "Todas", count: categoriesList.reduce((acc, c) => acc + (c.slug === "uncategorized" ? 0 : (c.count || 0)), 0) },
        ...categoriesList,
      ];
      pillsRoot.innerHTML = pills
        .map((c) => {
          const active = state.category === c.slug;
          return `<button type="button" data-cat-pill="${ET.escapeHtml(c.slug)}" class="px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
            active
              ? "bg-[#0B1220] text-white border-[#0B1220]"
              : "bg-white text-slate-700 border-slate-200 hover:border-sky-400 hover:text-sky-700"
          }">${ET.escapeHtml(c.name)}${c.slug !== "all" ? ` <span class="opacity-70">(${c.count || 0})</span>` : ""}</button>`;
        })
        .join("");

      pillsRoot.querySelectorAll("[data-cat-pill]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (elCat) elCat.value = btn.dataset.catPill;
          syncAndFetch(true);
        });
      });
    }

    async function fetchAndRender() {
      const qs = new URLSearchParams({
        page: String(state.page),
        pageSize: "24",
        sort: state.sort,
        ...(facetsLoaded ? {} : { withFacets: "1" }),
      });
      if (state.q.trim()) qs.set("q", state.q.trim());
      if (state.category !== "all") qs.set("category", state.category);
      if (state.brand !== "all") qs.set("brand", state.brand);
      if (state.inStock) qs.set("inStock", "1");
      if (state.onlyPromos) qs.set("onlyPromos", "1");
      if (state.minPrice) qs.set("minPrice", state.minPrice);
      if (state.maxPrice) qs.set("maxPrice", state.maxPrice);

      let data;
      try {
        data = await ET.apiFetch(`/api/products?${qs.toString()}`);
      } catch {
        const catJson = await ET.loadStaticCatalog();
        if (!catJson) throw new Error("Catálogo no disponible.");
        data = queryStaticCatalog(catJson);
      }

      if (!facetsLoaded && data.categories && data.brands) {
        facetsLoaded = true;
        window.__ELTURCO_FACETS_CATS__ = data.categories;
        if (elCat) {
          elCat.innerHTML = `<option value="all">Todas las categorías</option>` +
            data.categories.map((c) => `<option value="${ET.escapeHtml(c.slug)}">${ET.escapeHtml(c.name)} (${c.count})</option>`).join("");
          elCat.value = state.category;
        }
        if (elBrand) {
          elBrand.innerHTML = `<option value="all">Todas las marcas</option>` +
            data.brands.map((b) => `<option value="${ET.escapeHtml(b.slug)}">${ET.escapeHtml(b.name)} (${b.count})</option>`).join("");
          elBrand.value = state.brand;
        }
      }

      ET.setActiveNavCategory(state.onlyPromos ? "__promos" : state.category);

      if (window.__ELTURCO_FACETS_CATS__) {
        renderCategoryPills(window.__ELTURCO_FACETS_CATS__);
        const activeCat = window.__ELTURCO_FACETS_CATS__.find((c) => c.slug === state.category);
        const headingEl = document.getElementById(opts.headingId);
        const subHeadingEl = opts.subHeadingId ? document.getElementById(opts.subHeadingId) : null;
        if (headingEl) {
          headingEl.textContent = state.onlyPromos
            ? `PROMOCIONES Y ESCALAS (${data.totalCount})`
            : activeCat
              ? `${activeCat.name} (${data.totalCount})`
              : state.q.trim()
                ? `RESULTADOS: "${state.q.trim()}"`
                : state.brand !== "all"
                  ? `MARCA: ${state.brand.toUpperCase()}`
                  : opts.defaultHeading;
        }
        if (subHeadingEl) {
          subHeadingEl.textContent = "Productos originales de Distribuidora El Turco con fotografía, descripción y escala de precios mayorista y detalle.";
        }
      }

      const countEl = document.getElementById(opts.countId);
      if (countEl) countEl.textContent = `${data.totalCount} productos encontrados`;

      const fuzzyEl = document.getElementById(opts.fuzzyId);
      if (fuzzyEl) {
        if (data.usedFuzzyFallback) {
          fuzzyEl.textContent = `Mostrando coincidencias aproximadas para "${state.q}".`;
          fuzzyEl.classList.remove("hidden");
        } else {
          fuzzyEl.classList.add("hidden");
        }
      }

      const grid = document.getElementById(opts.gridId);
      if (grid) {
        grid.className = state.view === "list" ? "space-y-3" : opts.gridClass;
        grid.innerHTML = "";
        if (!data.items || data.items.length === 0) {
          grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl border p-10 text-center text-sm text-slate-500">No se encontraron productos con esos filtros.</div>`;
        } else {
          data.items.forEach((p) => grid.appendChild(ET.createProductCardElement(p, state.view)));
        }
      }

      const pageInd = document.getElementById(opts.pageIndicatorId);
      const prevBtn = document.getElementById(opts.prevBtnId);
      const nextBtn = document.getElementById(opts.nextBtnId);
      if (pageInd) pageInd.textContent = `Página ${data.page} de ${data.totalPages}`;
      if (prevBtn) prevBtn.disabled = data.page <= 1;
      if (nextBtn) nextBtn.disabled = data.page >= data.totalPages;
    }

    const syncAndFetch = (resetPage = true) => {
      if (elQ) state.q = elQ.value;
      if (elCat) state.category = elCat.value;
      if (elBrand) state.brand = elBrand.value;
      if (elMin) state.minPrice = elMin.value;
      if (elMax) state.maxPrice = elMax.value;
      if (elStock) state.inStock = elStock.checked;
      if (elPromos) state.onlyPromos = elPromos.checked;
      if (elSort) state.sort = elSort.value;
      if (resetPage) state.page = 1;
      void fetchAndRender();
    };

    if (opts.applyBtnId) document.getElementById(opts.applyBtnId)?.addEventListener("click", () => syncAndFetch(true));
    elCat?.addEventListener("change", () => syncAndFetch(true));
    elBrand?.addEventListener("change", () => syncAndFetch(true));
    elStock?.addEventListener("change", () => syncAndFetch(true));
    elPromos?.addEventListener("change", () => syncAndFetch(true));
    elSort?.addEventListener("change", () => syncAndFetch(true));
    elQ?.addEventListener("keydown", (e) => e.key === "Enter" && syncAndFetch(true));
    elQ?.addEventListener("search", () => syncAndFetch(true));

    if (opts.resetBtnId) {
      document.getElementById(opts.resetBtnId)?.addEventListener("click", () => {
        if (elQ) elQ.value = "";
        if (elCat) elCat.value = "all";
        if (elBrand) elBrand.value = "all";
        if (elMin) elMin.value = "";
        if (elMax) elMax.value = "";
        if (elStock) elStock.checked = false;
        if (elPromos) elPromos.checked = false;
        if (elSort) elSort.value = "featured";
        syncAndFetch(true);
      });
    }

    const vGridBtn = document.getElementById(opts.viewGridId);
    const vListBtn = document.getElementById(opts.viewListId);
    vGridBtn?.addEventListener("click", () => {
      state.view = "grid";
      vGridBtn.className = "px-3 py-2 text-xs font-bold bg-[#0B1220] text-white cursor-pointer";
      if (vListBtn) vListBtn.className = "px-3 py-2 text-xs font-bold bg-white text-slate-600 cursor-pointer";
      void fetchAndRender();
    });
    vListBtn?.addEventListener("click", () => {
      state.view = "list";
      vListBtn.className = "px-3 py-2 text-xs font-bold bg-[#0B1220] text-white cursor-pointer";
      if (vGridBtn) vGridBtn.className = "px-3 py-2 text-xs font-bold bg-white text-slate-600 cursor-pointer";
      void fetchAndRender();
    });

    document.getElementById(opts.prevBtnId)?.addEventListener("click", () => {
      if (state.page > 1) {
        state.page -= 1;
        void fetchAndRender();
        document.getElementById(opts.scrollTargetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    document.getElementById(opts.nextBtnId)?.addEventListener("click", () => {
      state.page += 1;
      void fetchAndRender();
      document.getElementById(opts.scrollTargetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    if (opts.listenGlobalFilter) {
      window.addEventListener("elturco:catalog-filter", (ev) => {
        const d = ev.detail || {};
        state.q = d.q ?? "";
        state.category = d.category ?? "all";
        state.brand = d.brand ?? "all";
        state.onlyPromos = Boolean(d.onlyPromos);
        state.page = 1;
        if (elQ) elQ.value = state.q;
        if (elCat) elCat.value = state.category;
        if (elBrand) elBrand.value = state.brand;
        if (elPromos) elPromos.checked = state.onlyPromos;
        void fetchAndRender();
        if (d.scroll !== false) {
          document.getElementById(opts.scrollTargetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }

    return fetchAndRender();
  }

  async function loadHomePage() {
    initHeroSlider();
    let data = window.__ELTURCO_HOME__;
    if (!data) {
      try {
        data = await ET.apiFetch("/api/storefront/home");
      } catch {
        const staticData = await ET.loadStaticCatalog();
        if (staticData) {
          data = {
            ...staticData,
            featured: (staticData.products || []).filter((p) => p.isFeatured && p.isInStock).slice(0, 8),
            newArrivals: (staticData.products || []).filter((p) => p.isNewArrival).slice(0, 8),
            wholesaleDeals: (staticData.products || []).filter((p) => p.isInStock).slice(0, 12),
            featuredBrands: (staticData.brands || []).filter((b) => b.isFeatured).slice(0, 16),
          };
        }
      }
    }
    if (!data) return;

    if (data.commercialVideo?.src) {
      const track = document.getElementById("heroSliderTrack");
      const dotsWrap = document.getElementById("heroSliderDots");
      if (track && !track.querySelector('[data-hero-video-slide="true"]')) {
        const videoSlide = document.createElement("div");
        videoSlide.className = "w-full min-w-full shrink-0 relative bg-black aspect-[3/2]";
        videoSlide.setAttribute("data-hero-video-slide", "true");
        videoSlide.innerHTML = `
          <video id="heroCommercialVideo" src="${ET.escapeHtml(data.commercialVideo.src)}" ${data.commercialVideo.poster ? `poster="${ET.escapeHtml(data.commercialVideo.poster)}"` : ""} autoplay muted playsinline loop preload="metadata" class="w-full h-full object-cover block"></video>
          <button type="button" id="btnHeroVideoMute" class="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full bg-slate-950/75 border border-white/25 text-white text-[11px] font-bold hover:bg-slate-900 transition-colors cursor-pointer">Activar sonido</button>
        `;
        track.prepend(videoSlide);

        if (dotsWrap) {
          const videoDot = document.createElement("button");
          videoDot.type = "button";
          videoDot.setAttribute("aria-label", "Ver comercial oficial El Turco");
          videoDot.className = "hero-slider-dot is-active";
          dotsWrap.prepend(videoDot);
          Array.from(dotsWrap.children).forEach((dot, idx) => {
            dot.dataset.slideTo = String(idx);
            const active = idx === 0;
            dot.classList.toggle("is-active", active);
            dot.setAttribute("aria-pressed", active ? "true" : "false");
          });
        }

        const vidEl = document.getElementById("heroCommercialVideo");
        const muteBtn = document.getElementById("btnHeroVideoMute");
        muteBtn?.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!vidEl) return;
          vidEl.muted = !vidEl.muted;
          if (!vidEl.muted && vidEl.paused) {
            vidEl.play().catch(() => {});
          }
          muteBtn.textContent = vidEl.muted ? "Activar sonido" : "Silenciar";
        });
        initHeroSlider();
      }
    }

    // Hero dynamic banner & featured star product
    const heroBanner = data.banners?.[0];
    if (heroBanner) {
      const bEl = document.getElementById("heroBadge");
      const tEl = document.getElementById("heroTitle");
      const sEl = document.getElementById("heroSubtitle");
      if (bEl && heroBanner.badgeText) bEl.textContent = heroBanner.badgeText;
      if (tEl && heroBanner.title) tEl.textContent = heroBanner.title;
      if (sEl && heroBanner.subtitle) sEl.textContent = heroBanner.subtitle;
    }

    const star = data.featured?.[0] || data.products?.[0];
    const starEl = document.getElementById("heroStarProduct");
    if (star && starEl) {
      starEl.innerHTML = `
        ${ET.productThumbHtml(star.primaryImageUrl, star.name, star.sku, "w-16 h-16 shrink-0")}
        <div class="flex-1 min-w-0 space-y-1">
          <span class="text-[10px] font-extrabold uppercase text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">Producto Destacado</span>
          <a href="/producto.html?slug=${encodeURIComponent(star.slug)}" class="font-display font-bold text-xs text-slate-900 hover:text-sky-700 block truncate">${ET.escapeHtml(star.name)}</a>
          <p class="text-[11px] text-slate-500">Det. ${ET.formatCLP(star.retailPrice)} · <strong class="text-amber-800">May. ${ET.formatCLP(star.wholesalePrice)} (6+)</strong></p>
          <button type="button" id="btnHeroStarAdd" class="bg-[#0B1220] hover:bg-sky-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer">Agregar 6 un.</button>
        </div>
      `;
      document.getElementById("btnHeroStarAdd")?.addEventListener("click", () => ET.addToCart(star.id, 6, true));
    }

    // Wire slide banner click links smoothly inside #productos
    document.querySelectorAll("[data-slide-filter]").forEach((slideLink) => {
      slideLink.addEventListener("click", (e) => {
        e.preventDefault();
        const q = slideLink.getAttribute("data-slide-filter") || "";
        ET.navigateOrFilterCatalog({ category: "all", q, scroll: true });
      });
    });

    // Marcas Marquee (duplicado para desplazamiento continuo sin cortes)
    const marqueeEl = document.getElementById("homeBrandsMarquee");
    const brands = (data.allBrands || data.featuredBrands || data.brands || []).slice(0, 18);
    if (marqueeEl && brands.length > 0) {
      const renderBrandPills = () =>
        brands
          .map(
            (b) => `
            <button type="button" data-brand-filter="${ET.escapeHtml(b.slug)}" class="inline-flex items-center gap-2 bg-white text-slate-950 hover:bg-amber-400 px-5 py-2.5 rounded-xl font-display font-extrabold text-xs sm:text-sm uppercase tracking-wide shadow-sm transition-colors cursor-pointer shrink-0">
              <span>${ET.escapeHtml(b.name)}</span>
              <span class="text-[10px] font-bold text-slate-500">(${b._count?.products ?? b.count ?? 0})</span>
            </button>
          `
          )
          .join("");
      marqueeEl.innerHTML = renderBrandPills() + renderBrandPills();
      marqueeEl.querySelectorAll("[data-brand-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ET.navigateOrFilterCatalog({
            category: "all",
            brand: btn.getAttribute("data-brand-filter") || "all",
            scroll: true,
          });
        });
      });
    }

    // Preview table inside #catalogo-oficial
    const previewBody = document.getElementById("homeCatalogPreviewBody");
    const previewRows = (data.featured || data.wholesaleDeals || data.products || []).slice(0, 10);
    if (previewBody && previewRows.length > 0) {
      previewBody.innerHTML = previewRows
        .map(
          (p) => `
          <tr class="hover:bg-slate-50">
            <td class="px-4 py-2.5 font-mono text-[11px] text-slate-500">${ET.escapeHtml(p.sku)}</td>
            <td class="px-4 py-2.5 font-bold text-slate-900"><a href="/producto.html?slug=${encodeURIComponent(p.slug)}" class="hover:text-sky-700">${ET.escapeHtml(p.name)}</a></td>
            <td class="px-4 py-2.5 text-slate-600">${ET.escapeHtml(p.categories?.[0]?.category?.name || "General")}</td>
            <td class="px-4 py-2.5 text-right tabular-nums">${ET.formatCLP(p.retailPrice)}</td>
            <td class="px-4 py-2.5 text-right font-extrabold text-amber-800 tabular-nums">${ET.formatCLP(p.wholesalePrice)}</td>
          </tr>
        `
        )
        .join("");
    }

    // Categories Grid (todas las 13 categorías reales clicables directo al catálogo de la portada)
    const catsGrid = document.getElementById("homeCategoriesGrid");
    if (catsGrid && data.categories) {
      catsGrid.innerHTML = data.categories
        .map(
          (c) => `
          <button type="button" data-home-cat="${ET.escapeHtml(c.slug)}" class="text-left bg-white rounded-2xl border border-slate-200 hover:border-sky-400 hover:shadow-md p-4 flex flex-col justify-between gap-2 transition-all cursor-pointer">
            <span class="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 font-display font-extrabold text-sm flex items-center justify-center">${ET.escapeHtml(c.name.slice(0, 2))}</span>
            <div>
              <h3 class="font-display font-bold text-sm text-slate-900">${ET.escapeHtml(c.name)}</h3>
              <p class="text-xs text-slate-500 tabular-nums">${c._count?.products ?? c.count ?? 0} productos</p>
            </div>
          </button>
        `
        )
        .join("");
      catsGrid.querySelectorAll("[data-home-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ET.navigateOrFilterCatalog({ category: btn.getAttribute("data-home-cat") || "all", scroll: true });
        });
      });
    }

    // Inline live catalog right on index.html (#productos)
    await mountLiveCatalogEngine({
      searchId: "homeFilterSearch",
      categoryId: "homeFilterCategory",
      brandId: "homeFilterBrand",
      inStockId: "homeFilterInStock",
      promosId: "homeFilterPromos",
      sortId: "homeFilterSort",
      viewGridId: "homeViewGrid",
      viewListId: "homeViewList",
      gridId: "homeCatalogGrid",
      gridClass: "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4",
      countId: "homeCatalogCount",
      fuzzyId: "homeFuzzyNotice",
      headingId: "productosTitle",
      defaultHeading: "TODOS LOS PRODUCTOS",
      pageIndicatorId: "homePageIndicator",
      prevBtnId: "homeBtnPrevPage",
      nextBtnId: "homeBtnNextPage",
      scrollTargetId: "productos",
      listenGlobalFilter: true,
    });
  }

  async function loadCatalogPage() {
    await mountLiveCatalogEngine({
      searchId: "filterSearch",
      categoryId: "filterCategory",
      brandId: "filterBrand",
      minPriceId: "filterMinPrice",
      maxPriceId: "filterMaxPrice",
      inStockId: "filterInStock",
      promosId: "filterPromos",
      sortId: "filterSort",
      applyBtnId: "btnApplyFilters",
      resetBtnId: "btnResetFilters",
      viewGridId: "btnViewGrid",
      viewListId: "btnViewList",
      gridId: "catalogResultsGrid",
      gridClass: "grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4",
      pillsId: "catalogCategoryPills",
      countId: "catalogCountLabel",
      fuzzyId: "fuzzyNotice",
      headingId: "catalogHeading",
      subHeadingId: "catalogSubheading",
      defaultHeading: "Catálogo Mayorista y Detalle",
      pageIndicatorId: "pageIndicator",
      prevBtnId: "btnPrevPage",
      nextBtnId: "btnNextPage",
      scrollTargetId: "catalogResultsGrid",
      listenGlobalFilter: false,
    });
  }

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
            <div id="pdpMainPhotoWrap">${ET.productThumbHtml(p.primaryImageUrl, p.name, p.sku, "h-80 sm:h-96 w-full")}</div>
            ${gallery.length > 1 ? `
              <div class="flex flex-wrap gap-2">
                ${gallery.map((imgUrl, gIdx) => `
                  <button type="button" data-pdp-thumb="${ET.escapeHtml(imgUrl)}" class="w-16 h-16 rounded-xl border ${gIdx === 0 ? "border-sky-500 ring-2 ring-sky-200" : "border-slate-200"} bg-white overflow-hidden p-1 cursor-pointer">
                    <img src="${ET.escapeHtml(imgUrl)}" alt="${ET.escapeHtml(p.name)}" class="w-full h-full object-contain" />
                  </button>
                `).join("")}
              </div>
            ` : ""}
          </div>
          <div class="lg:col-span-7 space-y-5">
            <div class="flex flex-wrap gap-2 text-xs">
              ${p.brand ? `<a href="/catalogo.html?brand=${encodeURIComponent(p.brand.slug)}" class="font-bold uppercase text-sky-700 bg-sky-50 px-3 py-1 rounded-full">${ET.escapeHtml(p.brand.name)}</a>` : ""}
              ${(p.categories || []).map((c) => `<a href="/catalogo.html?category=${encodeURIComponent(c.category.slug)}" class="font-semibold text-slate-700 bg-slate-100 hover:bg-sky-50 hover:text-sky-700 px-3 py-1 rounded-full">${ET.escapeHtml(c.category.name)}</a>`).join("")}
              <span class="bg-slate-100 text-slate-600 font-semibold px-3 py-1 rounded-full">SKU: ${ET.escapeHtml(p.sku)}</span>
              ${p.presentation ? `<span class="bg-slate-100 text-slate-700 font-semibold px-3 py-1 rounded-full">Formato: ${ET.escapeHtml(p.presentation)}</span>` : ""}
              <span class="font-bold px-3 py-1 rounded-full ${p.isInStock ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}">${p.isInStock ? `Disponible (${p.stockQty} un.)` : "Sin existencias"}</span>
            </div>

            <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">${ET.escapeHtml(p.name)}</h1>

            <div class="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="bg-white rounded-xl border p-4">
                  <p class="text-xs text-slate-500 font-semibold">Precio Detalle (1–${minQty - 1} un.)</p>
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
                    <button type="button" id="pdpDec" class="px-3.5 py-2.5 font-bold cursor-pointer">-</button>
                    <input id="pdpQty" type="number" min="1" max="${p.stockQty}" value="1" class="w-16 text-center font-extrabold text-base outline-none tabular-nums" />
                    <button type="button" id="pdpInc" class="px-3.5 py-2.5 font-bold cursor-pointer">+</button>
                  </div>
                  <button type="button" data-pdp-preset="${minQty}" class="px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300 cursor-pointer">${minQty} un. (Mayorista)</button>
                  <button type="button" data-pdp-preset="12" class="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200 cursor-pointer">12 un.</button>
                </div>
                <button type="button" id="pdpAddBtn" class="w-full sm:w-auto bg-[#0B1220] hover:bg-sky-700 text-white font-extrabold px-8 py-4 rounded-xl text-sm cursor-pointer">
                  Agregar al Carrito · ${ET.formatCLP(p.retailPrice)}
                </button>
              </div>
            ` : `<p class="text-sm font-semibold text-slate-500">Temporalmente sin stock.</p>`}

            <div class="border-t pt-4 space-y-3">
              <h2 class="font-display font-bold text-sm text-slate-900">Descripción y Especificaciones</h2>
              <div class="text-sm text-slate-700 leading-relaxed space-y-2">${p.descriptionHtml || ET.escapeHtml(p.shortDescription || "Producto original del catálogo oficial de Distribuidora El Turco (Mega Bodega Conchalí, despachos en Santiago y a todo Chile).")}</div>
              <dl class="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-xs">
                <div><dt class="text-slate-500">SKU</dt><dd class="font-bold text-slate-900">${ET.escapeHtml(p.sku)}</dd></div>
                <div><dt class="text-slate-500">Categoría</dt><dd class="font-bold text-slate-900">${ET.escapeHtml(firstCat?.name || "General")}</dd></div>
                <div><dt class="text-slate-500">Formato</dt><dd class="font-bold text-slate-900">${ET.escapeHtml(p.presentation || "Unidad")}</dd></div>
              </dl>
            </div>
          </div>
        </div>
      `;

      container.querySelectorAll("[data-pdp-thumb]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const wrap = document.getElementById("pdpMainPhotoWrap");
          if (wrap) wrap.innerHTML = ET.productThumbHtml(btn.dataset.pdpThumb, p.name, p.sku, "h-80 sm:h-96 w-full");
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

    // Pre-fill logged user
    if (ET.state.user) {
      document.getElementById("chkFirstName").value = ET.state.user.firstName || "";
      document.getElementById("chkLastName").value = ET.state.user.lastName || "";
      document.getElementById("chkEmail").value = ET.state.user.email || "";
      document.getElementById("chkPhone").value = ET.state.user.phone || "";
      document.getElementById("chkRut").value = ET.state.user.rut || "";
      document.getElementById("chkBusinessName").value = ET.state.user.businessName || "";
    }

    // Document type toggle
    document.querySelectorAll('input[name="documentType"]').forEach((r) =>
      r.addEventListener("change", () => {
        const isFact = document.querySelector('input[name="documentType"]:checked')?.value === "FACTURA";
        document.getElementById("facturaFields")?.classList.toggle("hidden", !isFact);
        document.getElementById("lblDocBoleta").className = `flex items-center gap-2 p-3 rounded-xl border cursor-pointer text-xs font-bold ${!isFact ? "border-sky-500 bg-sky-50 text-slate-900" : "border-slate-200 bg-white text-slate-800"}`;
        document.getElementById("lblDocFactura").className = `flex items-center gap-2 p-3 rounded-xl border cursor-pointer text-xs font-bold ${isFact ? "border-sky-500 bg-sky-50 text-slate-900" : "border-slate-200 bg-white text-slate-800"}`;
      })
    );

    // Load payment capabilities from API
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
        itemsEl.innerHTML = `<p class="text-slate-500">Tu carrito está vacío. <a href="/catalogo.html" class="text-sky-700 font-bold">Agregar productos</a></p>`;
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
            <p class="text-xs text-slate-500">Documento: <strong>${ET.escapeHtml(res.order.documentType)}</strong> · Referencia: <code>${ET.escapeHtml(res.payment.paymentReference)}</code> · Total: <strong>${ET.formatCLP(res.order.total)}</strong></p>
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
                  <span class="text-xs font-bold">Tope $:</span>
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
              <input id="b2bSearchInput" placeholder="Ej. T010026, Omo, Quix, Confort..." class="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none" />
              <div id="b2bSearchResults" class="divide-y divide-slate-100 max-h-72 overflow-y-auto"></div>
              <div class="border-t pt-4 space-y-2">
                <label class="text-xs font-bold text-slate-700">Pegar lote rápido (<code>SKU, CANTIDAD</code> por línea)</label>
                <textarea id="b2bPasteArea" rows="3" placeholder="T010026, 6&#10;T020006, 12" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"></textarea>
                <button id="btnB2bBulkPaste" type="button" class="bg-sky-600 text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">Cargar SKUs al Carrito</button>
              </div>
            </div>
            <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h3 class="font-display font-bold text-base">Pedido Mayorista Armado (${staged.reduce((s, r) => s + r.quantity, 0)} un.)</h3>
              <div class="space-y-2 max-h-72 overflow-y-auto">
                ${staged.length === 0 ? `<p class="text-xs text-slate-500 py-4 text-center">Busca y agrega productos desde la izquierda.</p>` : staged.map((r, idx) => `
                  <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div class="min-w-0 flex-1"><p class="font-bold truncate">${ET.escapeHtml(r.name)}</p><p class="text-slate-500">${ET.formatCLP(r.wholesalePrice)} c/u</p></div>
                    <input type="number" min="1" value="${r.quantity}" data-b2b-idx="${idx}" class="w-14 px-2 py-1 rounded border bg-white text-center font-bold" />
                    <button type="button" data-b2b-del="${idx}" class="text-rose-600 font-bold px-1 cursor-pointer">✕</button>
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
                  <div class="min-w-0"><p class="text-xs font-bold truncate">${ET.escapeHtml(p.name)}</p><p class="text-[11px] text-slate-500">SKU ${ET.escapeHtml(p.sku)} · Mayorista ${ET.formatCLP(p.wholesalePrice)}</p></div>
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
                  <div class="flex justify-between"><strong>${ET.escapeHtml(l.name)}</strong><span class="text-xs text-slate-500">${l.items.length} productos</span></div>
                  <button type="button" data-list-load="${ET.escapeHtml(l.id)}" class="w-full bg-[#0B1220] text-white text-xs font-bold py-2.5 rounded-xl cursor-pointer">Cargar Lista al Carrito</button>
                </div>
              `).join("") || `<p class="text-xs text-slate-500">Sin listas guardadas todavía.</p>`}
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
                <div><strong>${ET.escapeHtml(o.orderNumber)}</strong><p class="text-xs text-slate-500">${new Date(o.createdAt).toLocaleDateString("es-CL")} · ${ET.formatCLP(o.total)}</p></div>
                <button type="button" data-reorder-num="${ET.escapeHtml(o.orderNumber)}" class="bg-[#0B1220] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">Repetir Pedido</button>
              </div>
            `).join("") || `<p class="text-xs text-slate-500">Aún no registras pedidos en esta cuenta.</p>`}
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
          <input id="qSearchInput" placeholder="Buscar por nombre o SKU..." class="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none no-print" />
          <div id="qSearchResults" class="divide-y divide-slate-100 max-h-60 overflow-y-auto no-print"></div>

          <div class="border-t pt-4">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 text-slate-500 uppercase">
                <tr><th class="p-2">SKU</th><th class="p-2">Producto</th><th class="p-2">Cant.</th><th class="p-2">P. Unit Mayor</th><th class="p-2 text-right">Subtotal</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${quoteRows.length === 0 ? `<tr><td colspan="5" class="p-4 text-center text-slate-400">Agrega productos para cotizar.</td></tr>` : quoteRows.map((r, i) => `
                  <tr>
                    <td class="p-2 font-mono">${ET.escapeHtml(r.sku)}</td>
                    <td class="p-2 font-bold">${ET.escapeHtml(r.name)}</td>
                    <td class="p-2"><input type="number" min="1" value="${r.quantity}" data-q-qty="${i}" class="w-14 px-1.5 py-1 border rounded text-center font-bold" /></td>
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
          <input id="qContact" required placeholder="Nombre de contacto *" value="${ET.escapeHtml(ET.state.user ? `${ET.state.user.firstName} ${ET.state.user.lastName}` : "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qBusiness" placeholder="Razón Social / Almacén" value="${ET.escapeHtml(ET.state.user?.businessName || "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qRut" placeholder="RUT Empresa" value="${ET.escapeHtml(ET.state.user?.rut || "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qEmail" type="email" required placeholder="Correo electrónico *" value="${ET.escapeHtml(ET.state.user?.email || "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <input id="qPhone" required placeholder="Teléfono / WhatsApp *" value="${ET.escapeHtml(ET.state.user?.phone || "")}" class="w-full px-3 py-2 rounded-xl border text-xs" />
          <textarea id="qMsg" rows="2" placeholder="Comentarios de despacho o volumen..." class="w-full px-3 py-2 rounded-xl border text-xs"></textarea>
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
            <button type="button" id="tabBtnReg" class="flex-1 pb-3 text-sm font-extrabold border-b-2 border-transparent text-slate-500 cursor-pointer">Crear Cuenta / Comerciante</button>
          </div>
          <div id="authErr" class="hidden rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-700"></div>

          <form id="loginForm" class="space-y-4">
            <input id="lEmail" type="email" required placeholder="Correo electrónico" class="w-full px-3.5 py-2.5 rounded-xl border text-sm" />
            <input id="lPass" type="password" required placeholder="Contraseña" class="w-full px-3.5 py-2.5 rounded-xl border text-sm" />
            <button type="submit" class="w-full bg-[#0B1220] hover:bg-sky-700 text-white font-bold py-3.5 rounded-xl text-sm cursor-pointer">Ingresar</button>
          </form>

          <form id="regForm" class="hidden space-y-3">
            <div class="grid grid-cols-2 gap-2">
              <input id="rFirst" required placeholder="Nombre *" class="px-3 py-2 rounded-xl border text-sm" />
              <input id="rLast" required placeholder="Apellido *" class="px-3 py-2 rounded-xl border text-sm" />
            </div>
            <input id="rEmail" type="email" required placeholder="Correo *" class="w-full px-3 py-2 rounded-xl border text-sm" />
            <input id="rPhone" required placeholder="Teléfono / WhatsApp *" class="w-full px-3 py-2 rounded-xl border text-sm" />
            <input id="rPass" type="password" minlength="8" required placeholder="Contraseña (mín. 8 caracteres) *" class="w-full px-3 py-2 rounded-xl border text-sm" />
            <label class="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold cursor-pointer">
              <input id="rWholesale" type="checkbox" /> Soy comerciante / quiero solicitar acceso mayorista
            </label>
            <div id="rMerchantBox" class="hidden space-y-2">
              <input id="rRut" placeholder="RUT Empresa o Personal *" class="w-full px-3 py-2 rounded-xl border text-sm" />
              <input id="rBizName" placeholder="Nombre Almacén / Razón Social" class="w-full px-3 py-2 rounded-xl border text-sm" />
              <input id="rBizGiro" placeholder="Giro Comercial" class="w-full px-3 py-2 rounded-xl border text-sm" />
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
            <p class="text-xs text-slate-500">${ET.escapeHtml(u.email)} · Rol ${ET.escapeHtml(u.role)} · Mayorista: ${ET.escapeHtml(u.wholesaleStatus)}</p>
          </div>
          <div class="flex gap-2">
            ${isAdmin ? `<a href="/admin.html" class="bg-amber-500 text-slate-950 font-extrabold text-xs px-4 py-2.5 rounded-xl">Panel Admin</a>` : ""}
            <a href="/para-tu-negocio.html" class="bg-sky-600 text-white font-bold text-xs px-4 py-2.5 rounded-xl">Portal Negocios</a>
            <button id="btnLogout" type="button" class="border border-slate-300 text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer">Cerrar Sesión</button>
          </div>
        </div>

        <div class="bg-white rounded-2xl border p-6 space-y-3">
          <h2 class="font-display font-bold text-lg">Tus Pedidos Recientes</h2>
          ${(orders || []).map((o) => `
            <div class="rounded-xl border p-4 flex flex-wrap justify-between items-center gap-3 text-xs">
              <div><strong>${ET.escapeHtml(o.orderNumber)}</strong> · ${ET.escapeHtml(o.orderStatus)}<p class="text-slate-500">${new Date(o.createdAt).toLocaleString("es-CL")} · ${ET.formatCLP(o.total)}</p></div>
              <div class="flex gap-2">
                <button type="button" data-cl-reorder="${ET.escapeHtml(o.orderNumber)}" class="bg-[#0B1220] text-white font-bold px-3 py-2 rounded-lg cursor-pointer">Repetir Pedido</button>
                <a href="/seguimiento.html?order=${encodeURIComponent(o.orderNumber)}" class="border px-3 py-2 rounded-lg font-bold">Seguimiento</a>
              </div>
            </div>
          `).join("") || `<p class="text-xs text-slate-500">Todavía no registras compras.</p>`}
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
              <div><h2 class="font-display text-xl font-extrabold">${ET.escapeHtml(o.orderNumber)}</h2><p class="text-xs text-slate-500">${ET.escapeHtml(o.streetAddress)}, ${ET.escapeHtml(o.comuna)}</p></div>
              <div class="text-right"><span class="bg-sky-100 text-sky-900 text-xs font-extrabold px-3 py-1 rounded-full">${ET.escapeHtml(o.orderStatus)}</span><p class="font-bold mt-1">${ET.formatCLP(o.total)}</p></div>
            </div>
            <div class="space-y-1.5 text-xs">
              ${o.statusHistory.map((h) => `<div class="bg-white p-2.5 rounded-lg border flex justify-between"><span><strong>${ET.escapeHtml(h.status)}:</strong> ${ET.escapeHtml(h.note)}</span><span class="text-slate-400">${new Date(h.createdAt).toLocaleString("es-CL")}</span></div>`).join("")}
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

  async function loadComparePage() {
    const sp = new URLSearchParams(window.location.search);
    const ids = sp.get("ids") || (ET.state.compareItems || []).map((i) => i.slug).join(",");
    const root = document.getElementById("compareRoot");
    if (!ids) {
      root.innerHTML = `<p class="text-sm text-slate-500 text-center py-8">Selecciona productos desde el catálogo con el botón ⚖ para compararlos aquí.</p>`;
      return;
    }
    const { products } = await ET.apiFetch(`/api/products/compare?ids=${encodeURIComponent(ids)}`);
    if (!products || products.length === 0) {
      root.innerHTML = `<p class="text-sm text-slate-500 text-center py-8">Sin productos válidos para comparar.</p>`;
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
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-500 font-bold">Ventas Totales</p><p class="font-display text-2xl font-extrabold mt-1">${ET.formatCLP(dash.kpis.totalRevenue)}</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-500 font-bold">Pedidos</p><p class="font-display text-2xl font-extrabold mt-1">${dash.kpis.totalOrders}</p><p class="text-[11px] text-slate-500">${dash.kpis.pendingOrders} pendientes</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-500 font-bold">Catálogo Real</p><p class="font-display text-2xl font-extrabold mt-1">${dash.kpis.activeProducts} / ${dash.kpis.totalProducts}</p><p class="text-[11px] text-slate-500">${dash.kpis.inStockProducts} en stock</p></div>
            <div class="bg-white rounded-2xl border p-5"><p class="text-xs text-slate-500 font-bold">Cola de Revisión</p><p class="font-display text-2xl font-extrabold mt-1">${dash.kpis.reviewQueueCount}</p><p class="text-[11px] text-slate-500">${dash.kpis.pendingMerchants} mayoristas por aprobar</p></div>
          </div>
          <div class="bg-white rounded-2xl border p-5 space-y-2">
            <h2 class="font-display font-bold text-base">Bitácora de Auditoría Reciente</h2>
            ${dash.recentLogs.slice(0, 8).map((l) => `<div class="text-xs bg-slate-50 p-2.5 rounded-xl flex justify-between"><span><strong>${ET.escapeHtml(l.action)}</strong>: ${ET.escapeHtml(l.summary)}</span><span class="text-slate-400">${ET.escapeHtml(l.actorEmail)}</span></div>`).join("")}
          </div>
        `;
      } else if (tab === "products") {
        const sp = new URLSearchParams({ page: String(prodPage), pageSize: "20", ...(prodQ ? { q: prodQ } : {}), ...(reviewOnly ? { review: "1" } : {}) });
        const pData = await ET.apiFetch(`/api/admin/products?${sp.toString()}`);
        extraHtml = `
          <div class="bg-white rounded-2xl border p-4 flex flex-wrap gap-3 items-center justify-between">
            <input id="admProdQ" value="${ET.escapeHtml(prodQ)}" placeholder="Buscar SKU o nombre..." class="px-3 py-2 rounded-xl border text-xs w-64" />
            <label class="text-xs font-bold flex items-center gap-2"><input id="admRevChk" type="checkbox" ${reviewOnly ? "checked" : ""} /> Solo Cola de Revisión (${dash.kpis.reviewQueueCount})</label>
          </div>
          <div class="bg-white rounded-2xl border overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 border-b"><tr><th class="p-3">SKU</th><th class="p-3">Nombre</th><th class="p-3">Detalle</th><th class="p-3">Mayorista</th><th class="p-3">Stock</th><th class="p-3">Estado</th></tr></thead>
              <tbody class="divide-y">
                ${pData.items.map((p) => `
                  <tr>
                    <td class="p-3 font-mono font-bold">${ET.escapeHtml(p.sku)}</td>
                    <td class="p-3"><strong>${ET.escapeHtml(p.name)}</strong><p class="text-[10px] text-amber-700">${ET.escapeHtml(p.reviewNotes || "")}</p></td>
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
                      <select data-adm-ord="${ET.escapeHtml(o.id)}" class="border rounded px-2 py-1 font-bold">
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
              <input id="admImportFile" type="file" accept=".csv,.xlsx" class="text-xs" />
              <button type="submit" class="bg-[#0B1220] text-white text-xs font-bold px-4 py-2 rounded-xl cursor-pointer">Importar Archivo</button>
              <a href="/api/admin/export?format=xlsx" class="border px-4 py-2 rounded-xl text-xs font-bold">Exportar Excel (.xlsx)</a>
              <a href="/api/admin/export?format=csv" class="border px-4 py-2 rounded-xl text-xs font-bold">Exportar CSV</a>
              <a href="/api/admin/backup" class="bg-amber-500 text-slate-950 font-extrabold px-4 py-2 rounded-xl text-xs">Respaldo DB JSON</a>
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
              <a href="/api/admin/backup" class="bg-amber-500 text-slate-950 text-xs font-extrabold px-4 py-2 rounded-xl">Respaldo</a>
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

  document.addEventListener("DOMContentLoaded", async () => {
    await ET.initShell();
    const page = document.body.dataset.page || "static";
    if (page === "home") await loadHomePage();
    else if (page === "catalogo") await loadCatalogPage();
    else if (page === "producto") await loadProductPage();
    else if (page === "checkout") await loadCheckoutPage();
    else if (page === "b2b") await loadB2BPage();
    else if (page === "cotizacion") await loadCotizacionPage();
    else if (page === "cliente") await loadClientePage();
    else if (page === "seguimiento") await loadTrackingPage();
    else if (page === "comparar") await loadComparePage();
    else if (page === "contacto") await loadContactoPage();
    else if (page === "admin") await loadAdminPage();
  });
})();
