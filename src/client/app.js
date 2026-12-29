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
      clearTimeout(slider.__heroTimer);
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
    const reducedMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    let current = 0;
    let paused = false;
    let touchStartX = null;

    function stopAuto() {
      if (slider.__heroTimer) {
        clearTimeout(slider.__heroTimer);
        clearInterval(slider.__heroTimer);
        slider.__heroTimer = null;
      }
    }

    function activateHeroVideo(vid) {
      if (!vid) return;
      const showVid = () => {
        vid.classList.remove("opacity-0");
        vid.classList.add("opacity-100");
      };
      if (!vid.__heroShowBound) {
        vid.__heroShowBound = true;
        vid.addEventListener("loadeddata", showVid, { signal: ac.signal });
        vid.addEventListener("playing", showVid, { signal: ac.signal });
        vid.addEventListener("canplay", showVid, { signal: ac.signal });
      }
      if (!vid.getAttribute("src") && vid.dataset.src) {
        vid.preload = "auto";
        vid.src = vid.dataset.src;
        vid.load();
      }
      if (vid.readyState >= 2) {
        showVid();
      }
      slides.forEach((s) => {
        s.querySelectorAll('img[loading="lazy"]').forEach((img) => {
          img.loading = "eager";
        });
      });
      if (vid.paused) {
        vid.play().catch(() => {});
      }
    }

    function scheduleNext() {
      stopAuto();
      if (reducedMotion || paused) return;
      const activeSlide = slides[current];
      const activeVid = activeSlide?.querySelector("video");
      if (activeVid) {
        if (!activeVid.muted) return;
        const waitMs =
          Number.isFinite(activeVid.duration) && activeVid.duration > 1
            ? Math.ceil(activeVid.duration * 1000) + 1200
            : 22000;
        slider.__heroTimer = setTimeout(() => {
          if (!paused && activeVid.muted) goTo(current + 1);
        }, waitMs);
        return;
      }
      slider.__heroTimer = setTimeout(() => {
        if (!paused) goTo(current + 1);
      }, 5500);
    }

    function goTo(idx, fromManual = false) {
      const prevIdx = current;
      current = ((idx % slides.length) + slides.length) % slides.length;
      track.style.transform = `translateX(-${current * 100}%)`;
      dots.forEach((dot, i) => {
        const active = i === current;
        dot.classList.toggle("is-active", active);
        dot.setAttribute("aria-pressed", active ? "true" : "false");
      });

      slides.forEach((slide, i) => {
        if (i === current) {
          slide.querySelectorAll('img[loading="lazy"]').forEach((img) => {
            img.loading = "eager";
          });
        }
        const vid = slide.querySelector("video");
        if (!vid) return;
        if (i === current) {
          if ((prevIdx !== current || vid.ended || fromManual) && vid.currentTime > 1 && prevIdx !== current) {
            try {
              vid.currentTime = 0;
            } catch {}
          }
          if (vid.getAttribute("src") || fromManual) {
            activateHeroVideo(vid);
          }
        } else if (!vid.paused) {
          vid.pause();
        }
      });

      scheduleNext();
    }

    function startAuto() {
      scheduleNext();
    }

    const vidEl = document.getElementById("heroCommercialVideo");
    const muteBtn = document.getElementById("btnHeroVideoMute");
    if (vidEl) {
      const triggerEarly = () => {
        if (slides[current]?.querySelector("video") === vidEl && !reducedMotion) {
          activateHeroVideo(vidEl);
        }
      };
      slider.addEventListener("pointerenter", triggerEarly, { once: true, signal: ac.signal });
      window.addEventListener("scroll", triggerEarly, { once: true, passive: true, signal: ac.signal });
      const queueVideoStart = () => {
        if (slides[current]?.querySelector("video") !== vidEl || reducedMotion) return;
        setTimeout(triggerEarly, 2400);
      };
      if (document.readyState === "complete") {
        queueVideoStart();
      } else {
        window.addEventListener("load", queueVideoStart, { once: true, signal: ac.signal });
      }
      vidEl.addEventListener(
        "ended",
        () => {
          const activeVid = slides[current]?.querySelector("video");
          if (activeVid === vidEl && !paused && vidEl.muted && !reducedMotion) {
            goTo(current + 1);
          }
        },
        { signal: ac.signal }
      );
    }
    if (vidEl && muteBtn) {
      muteBtn.textContent = vidEl.muted ? "Activar sonido" : "Silenciar";
      muteBtn.setAttribute("aria-pressed", vidEl.muted ? "false" : "true");
      muteBtn.addEventListener(
        "click",
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          vidEl.muted = !vidEl.muted;
          activateHeroVideo(vidEl);
          muteBtn.textContent = vidEl.muted ? "Activar sonido" : "Silenciar";
          muteBtn.setAttribute("aria-pressed", vidEl.muted ? "false" : "true");
          muteBtn.setAttribute(
            "aria-label",
            vidEl.muted ? "Activar sonido del video OMO para diluir" : "Silenciar video OMO para diluir"
          );
          scheduleNext();
        },
        { signal: ac.signal }
      );
    }

    prevBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      goTo(current - 1, true);
    }, { signal: ac.signal });
    nextBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      goTo(current + 1, true);
    }, { signal: ac.signal });
    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        goTo(Number(dot.dataset.slideTo || 0), true);
      }, { signal: ac.signal });
    });

    slider.addEventListener("mouseenter", () => { paused = true; stopAuto(); }, { signal: ac.signal });
    slider.addEventListener("mouseleave", () => { paused = false; startAuto(); }, { signal: ac.signal });
    slider.addEventListener("focusin", () => { paused = true; stopAuto(); }, { signal: ac.signal });
    slider.addEventListener("focusout", () => { paused = false; startAuto(); }, { signal: ac.signal });

    slider.addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches?.[0]?.clientX ?? null;
    }, { passive: true, signal: ac.signal });
    slider.addEventListener("touchend", (e) => {
      if (touchStartX === null) return;
      const dx = (e.changedTouches?.[0]?.clientX ?? touchStartX) - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) >= 40) {
        goTo(dx < 0 ? current + 1 : current - 1, true);
      }
    }, { passive: true, signal: ac.signal });

    goTo(0);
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
    let usedHomePreload = false;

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

      const pageSize = window.__ELTURCO_PAGE_SIZE__ || 24;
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
      const pageSize = window.__ELTURCO_PAGE_SIZE__ || 24;
      const qs = new URLSearchParams({
        page: String(state.page),
        pageSize: String(pageSize),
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
        if (!usedHomePreload && opts.scrollTargetId === "productos" && window.__ELTURCO_HOME_PRODS_PROMISE__) {
          usedHomePreload = true;
          const preloaded = await window.__ELTURCO_HOME_PRODS_PROMISE__;
          window.__ELTURCO_HOME_PRODS_PROMISE__ = null;
          data = preloaded || (await ET.apiFetch(`/api/products?${qs.toString()}`));
        } else {
          data = await ET.apiFetch(`/api/products?${qs.toString()}`);
        }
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
          grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl border p-10 text-center text-sm text-slate-600">No se encontraron productos con esos filtros.</div>`;
        } else {
          const items = data.items;
          const firstBatch = items.slice(0, 8);
          const restBatch = items.slice(8);
          const frag1 = document.createDocumentFragment();
          firstBatch.forEach((p) => frag1.appendChild(ET.createProductCardElement(p, state.view)));
          grid.appendChild(frag1);
          if (restBatch.length > 0) {
            await new Promise((r) => setTimeout(r, 0));
            const frag2 = document.createDocumentFragment();
            restBatch.forEach((p) => frag2.appendChild(ET.createProductCardElement(p, state.view)));
            grid.appendChild(frag2);
          }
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
          <video id="heroCommercialVideo" src="${ET.escapeHtml(data.commercialVideo.src)}" ${data.commercialVideo.poster ? `poster="${ET.escapeHtml(data.commercialVideo.poster)}"` : ""} autoplay muted playsinline preload="metadata" class="w-full h-full object-cover block"></video>
          <button type="button" id="btnHeroVideoMute" class="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-10 px-3 py-1 rounded-full bg-slate-950/75 border border-white/25 text-white text-[11px] font-bold hover:bg-slate-900 transition-colors cursor-pointer">Activar sonido</button>
        `;
        track.prepend(videoSlide);

        if (dotsWrap) {
          const videoDot = document.createElement("button");
          videoDot.type = "button";
          videoDot.setAttribute("aria-label", "Ver video OMO para diluir en 3 pasos");
          videoDot.className = "hero-slider-dot is-active";
          dotsWrap.prepend(videoDot);
          Array.from(dotsWrap.children).forEach((dot, idx) => {
            dot.dataset.slideTo = String(idx);
            const active = idx === 0;
            dot.classList.toggle("is-active", active);
            dot.setAttribute("aria-pressed", active ? "true" : "false");
          });
        }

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
        ${ET.productThumbHtml(star.primaryImageUrl, star.name, star.sku, "w-16 h-16 shrink-0", true)}
        <div class="flex-1 min-w-0 space-y-1">
          <span class="text-[10px] font-extrabold uppercase text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full">Producto Destacado</span>
          <a href="/producto.html?slug=${encodeURIComponent(star.slug)}" class="font-display font-bold text-xs text-slate-900 hover:text-sky-700 block truncate">${ET.escapeHtml(star.name)}</a>
          <p class="text-[11px] text-slate-600">Det. ${ET.formatCLP(star.retailPrice)} · <strong class="text-amber-800">May. ${ET.formatCLP(star.wholesalePrice)} (6+)</strong></p>
          <button type="button" id="btnHeroStarAdd" class="bg-[#0B1220] hover:bg-sky-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer transition-colors">Agregar 6 un.</button>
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

    // Marcas Marquee con logotipos reales (duplicado para desplazamiento continuo sin cortes)
    const marqueeEl = document.getElementById("homeBrandsMarquee");
    const rawBrands = data.allBrands || data.featuredBrands || data.brands || [];
    const brandsWithLogos = [...rawBrands]
      .filter((b) => b.logoUrl)
      .sort((a, b) => (b._count?.products ?? b.count ?? 0) - (a._count?.products ?? a.count ?? 0));
    const brands = (brandsWithLogos.length > 0 ? brandsWithLogos : rawBrands.slice(0, 24));
    if (marqueeEl && brands.length > 0) {
      const renderBrandPills = () =>
        brands
          .map((b) => {
            const count = b._count?.products ?? b.count ?? 0;
            const isDarkTile = b.slug === "igenix";
            const label = `${b.name} — Ver ${count} productos`;
            if (b.logoUrl) {
              return `<button type="button" data-brand-filter="${ET.escapeHtml(b.slug)}" title="${ET.escapeHtml(label)}" aria-label="${ET.escapeHtml(label)}" class="inline-flex items-center justify-center w-[132px] sm:w-[154px] h-[64px] sm:h-[72px] px-3 py-2 rounded-2xl border ${isDarkTile ? "bg-[#11223b] border-sky-400/35 hover:border-amber-400" : "bg-white border-slate-200 hover:border-amber-400"} shadow-sm hover:shadow-md transition-all cursor-pointer shrink-0 group"><img src="${ET.escapeHtml(b.logoUrl)}" alt="${ET.escapeHtml(b.name)}" width="120" height="46" loading="lazy" fetchpriority="low" decoding="async" class="max-h-[42px] sm:max-h-[48px] max-w-[112px] sm:max-w-[128px] w-auto h-auto object-contain transition-transform duration-200 group-hover:scale-105" /></button>`;
            }
            return `<button type="button" data-brand-filter="${ET.escapeHtml(b.slug)}" class="inline-flex items-center gap-2 bg-white text-slate-950 hover:bg-amber-400 px-5 py-2.5 rounded-xl font-display font-extrabold text-xs sm:text-sm uppercase tracking-wide shadow-sm transition-colors cursor-pointer shrink-0"><span>${ET.escapeHtml(b.name)}</span><span class="text-[10px] font-bold text-slate-600">(${count})</span></button>`;
          })
          .join("");
      marqueeEl.innerHTML = renderBrandPills() + renderBrandPills();
      marqueeEl.addEventListener("click", (ev) => {
        const btn = ev.target?.closest?.("[data-brand-filter]");
        if (!btn) return;
        ET.navigateOrFilterCatalog({
          category: "all",
          brand: btn.getAttribute("data-brand-filter") || "all",
          scroll: true,
        });
      });
    }

    await new Promise((r) => setTimeout(r, 0));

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

    await new Promise((r) => setTimeout(r, 0));

    // Preview table inside #catalogo-oficial
    const previewBody = document.getElementById("homeCatalogPreviewBody");
    const previewRows = (data.featured || data.wholesaleDeals || data.products || []).slice(0, 10);
    if (previewBody && previewRows.length > 0) {
      previewBody.innerHTML = previewRows
        .map(
          (p) => `
          <tr class="hover:bg-slate-50">
            <td class="px-4 py-2.5 font-mono text-[11px] text-slate-600">${ET.escapeHtml(p.sku)}</td>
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
              <p class="text-xs text-slate-600 tabular-nums">${c._count?.products ?? c.count ?? 0} productos</p>
            </div>
          </button>
        `
        )
        .join("");
      catsGrid.addEventListener("click", (ev) => {
        const btn = ev.target?.closest?.("[data-home-cat]");
        if (!btn) return;
        ET.navigateOrFilterCatalog({ category: btn.getAttribute("data-home-cat") || "all", scroll: true });
      });
    }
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

  const loadedScripts = new Map();
  function loadScriptOnce(src) {
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const p = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`No se pudo cargar módulo ${src}`));
      document.head.appendChild(s);
    });
    loadedScripts.set(src, p);
    return p;
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const page = document.body?.dataset?.page || "home";
    await ET.initShell();

    if (page === "home") {
      await loadHomePage();
      return;
    }
    if (page === "catalogo") {
      await loadCatalogPage();
      return;
    }

    const bundleMap = {
      producto: "/js/pages/storefront.js?v=202704",
      comparar: "/js/pages/storefront.js?v=202704",
      checkout: "/js/pages/trade.js?v=202704",
      b2b: "/js/pages/trade.js?v=202704",
      cotizacion: "/js/pages/trade.js?v=202704",
      cliente: "/js/pages/trade.js?v=202704",
      seguimiento: "/js/pages/trade.js?v=202704",
      contacto: "/js/pages/trade.js?v=202704",
      admin: "/js/pages/admin.js?v=202704",
    };

    const bundle = bundleMap[page];
    if (!bundle) return;

    await loadScriptOnce(bundle);
    const pages = window.ElTurcoPages || {};
    if (page === "producto" && pages.loadProductPage) await pages.loadProductPage();
    else if (page === "comparar" && pages.loadComparePage) await pages.loadComparePage();
    else if (page === "checkout" && pages.loadCheckoutPage) await pages.loadCheckoutPage();
    else if (page === "b2b" && pages.loadB2BPage) await pages.loadB2BPage();
    else if (page === "cotizacion" && pages.loadCotizacionPage) await pages.loadCotizacionPage();
    else if (page === "cliente" && pages.loadClientePage) await pages.loadClientePage();
    else if (page === "seguimiento" && pages.loadTrackingPage) await pages.loadTrackingPage();
    else if (page === "contacto" && pages.loadContactoPage) await pages.loadContactoPage();
    else if (page === "admin" && pages.loadAdminPage) await pages.loadAdminPage();
  });
})();

