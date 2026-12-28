# BIBLIA DE PRODUCCIÓN CINEMATOGRÁFICA — EL TURCO (CAMPAÑA 2026)
## Concepto: «EL TURCO: LA LIMPIEZA SE VIVE EN GRANDE»

> **Estado actual:** Documento maestro y especificaciones técnicas verificadas sobre activos reales de `https://www.elturco.cl`.  
> **Requisito pendiente para ejecutar el renderizado real:** configurar `GEMINI_API_KEY` (nivel Paid Tier / Billing activo en Google AI Studio para `gemini-omni-1.2-flash` en 4K y `lyria-4`) en [`.env`](file:///c:/Users/pc/Desktop/elturco.cl/.env) e instalar `@google/genai` + `ffmpeg` para generar y ensamblar las pistas finales de vídeo, voz y música antes de publicar el vídeo como **Slide #1** en [index.html](file:///c:/Users/pc/Desktop/elturco.cl/index.html).

---

## 1. Auditoría de Identidad Visual y Activos Reales (`elturco.cl`)

Todos los datos siguientes provienen de la inspección directa de `https://elturco.cl/` y de [elturco-snapshot.json](file:///c:/Users/pc/Desktop/elturco.cl/data/raw/elturco-snapshot.json):

- **Logotipo oficial original:**  
  `https://elturco.cl/wp-content/uploads/2026/07/imagen_2026-07-29_182945044.png` (`354 × 256`)
- **Paleta corporativa observada:**
  - Negro principal: `#000000` (y grises profundos `#111111` / `#292929` / `#0B1220`)
  - Cyan / Turquesa corporativo: `#1BB0CE` (`rgb(27, 176, 206)`)
  - Ámbar / Dorado comercial: `#E29010` / `#FFA700`
  - Blancos y superficies limpias: `#FFFFFF` / `#F8FAFC`
- **Propuesta comercial verificable:**
  - Venta al **detalle y por mayor** (precio mayorista automático desde **6 unidades** del mismo producto)
  - **Mega Bodega:** Nueva Central 4431, Conchalí, Región Metropolitana, Chile
  - **Canales reales:** `https://www.elturco.cl` · `ventas@elturco.cl` · WhatsApp `+56 9 4857 7913`
  - **Categorías activas (`730` productos totales):** Detergente, Limpieza, Perfumería, Papelería, Bolsas, Dientes, Bebé, Toallas Higiénicas, Prestobarba, Pilas, Confort, Otros.

### Envases Reales Seleccionados del Catálogo Oficial (Referencia R2V sin Alterar Etiquetas)

| Categoría en Guion | SKU Real | Producto Exacto en `elturco.cl` | Precio Referencia | Imagen Oficial |
| :--- | :--- | :--- | :---: | :--- |
| Detergentes | `T050028` | `D. DETERG. ARIEL PODS 57C` | `$15.990` | `https://elturco.cl/wp-content/uploads/2026/11/d-deterg-ariel-pods-57c-234.jpg` |
| Detergentes | `T516516` | `DETERG. OMO DILUIR ALOE` | `$3.590` | `https://elturco.cl/wp-content/uploads/2026/10/deterg-omo-diluir-aloe-832.jpg` |
| Detergentes | `252623` | `DETERG. ARIEL 700G - DOWNY` | `$1.690` | `https://elturco.cl/wp-content/uploads/2026/09/deterg-ariel-700g-downy-463-scaled.jpg` |
| Limpieza / Superficies | `T020111` | `D. CIF FORMATO PROMOCIONAL` | `$1.090` | `https://elturco.cl/wp-content/uploads/2026/11/d-cif-formato-promocional-456.jpg` |
| Limpieza / Superficies | `T020019` | `D. FUZOL ANTIGRASA COCINA` | `$1.299` | `https://elturco.cl/wp-content/uploads/2026/11/d-fuzol-antigrasa-cocina-369.jpg` |
| Limpieza / Superficies | `T060111` | `D. LYSOFORM LIQUIDO 900 ML FLORAL` | `$1.190` | `https://elturco.cl/wp-content/uploads/2026/09/d-lysoform-liquido-900-ml-floral-622.jpg` |
| Suelos / Aromas | `252681` | `LIMPIAPISO POETT 900 ML - MUSICA` | `$1.290` | `https://elturco.cl/wp-content/uploads/2026/11/limpiapiso-poett-900-ml-musica-476.jpg` |
| Suelos / Aromas | `T60113` | `D. GLADE LIMPIAPISO 900ML LAVANDA` | `$1.090` | `https://elturco.cl/wp-content/uploads/2026/07/d-glade-limpiapiso-900ml-lavanda-143.jpg` |
| Suelos / Ceras | `252616` | `CERA MILLON 5LT` | `$7.390` | `https://elturco.cl/wp-content/uploads/2026/11/cera-millon-5lt-398.jpg` |
| Aromatizantes | `252651` | `AMBIENTAL GLADE 360CC` | `$1.690` | `https://elturco.cl/wp-content/uploads/2026/10/ambiental-glade-360cc-214.jpg` |
| Higiene | `252635` | `DOVE SHAMPOO 400ML - MEN ANTICASPA` | `$2.490` | `https://elturco.cl/wp-content/uploads/2026/11/dove-shampoo-400ml-men-anticaspa-192.jpg` |
| Higiene Dental | `T040020` | `D. PEPSODENT 90 PACK X12` | `$7.800` | `https://elturco.cl/wp-content/uploads/2026/11/d-pepsodent-90-pack-x12-366.jpg` |
| Aseo / Lavaloza | `T020039` | `D. QUIX LAVALOZA ULTRA 300ML` | `$1.490` | `https://elturco.cl/wp-content/uploads/2026/11/d-quix-lavaloza-ultra-300ml-418.jpg` |
| Aseo / Desinfección | `252617` | `CLORO IGENIX 1L` | `$790` | `https://elturco.cl/wp-content/uploads/2026/09/cloro-igenix-1l-216.jpg` |

---

## 2. Arquitectura de Renderizado (`Gemini API + ffmpeg`)

- **Vídeo generativo 4K y vertical (`gemini-omni-1.2-flash` vía `@google/genai` `interactions.create`):**
  - Versión Principal (`45s` = `6 + 8 + 9 + 9 + 8 + 5s`): `response_format: { type: "video", aspect_ratio: "16:9", resolution: "4k", duration: "<Ns>" }` (`3840 × 2160`).
  - Versión Redes Sociales (`30s`): `aspect_ratio: "9:16"`, `resolution: "1080p"` (`1080 × 1920`), montaje comprimido con escenas clave `1, 2, 3, 5, 6`.
  - Versión Corta (`15s`): `aspect_ratio: "9:16"`, `resolution: "1080p"` (`1080 × 1920`), gancho líquido + producto héroe + revelación `WWW.ELTURCO.CL`.
- **Locución chilena (`gemini-3.8-flash-tts`):** voz adulta masculina profunda y cálida con acento español de Chile (sin palabras impresas inventadas ni lectura de etiquetas).
- **Banda sonora original (`lyria-4`, `v1beta`, `48 kHz` WAV):** progresión épica corporativa desde atmósfera minimalista con gotas/cristal hasta clímax orquestal-electrónico sincronizado en `32s–45s`.
- **Postproducción y mezcla final (`ffmpeg`):**
  - Normalización LUFS (`-14 LUFS`), *sidechain ducking* de música bajo cada línea de locución.
  - Placa gráfica vectorial nítida en la Escena 6 sobre el fondo oscuro corporativo (`#000000` + destellos `#1BB0CE` / `#FFA700`) garantizando legibilidad perfecta del logotipo oficial, `ASEO · LIMPIEZA · PERFUMERÍA`, `VENTA AL DETALLE Y POR MAYOR` y `WWW.ELTURCO.CL`.

---

## 3. Guion Técnico Plano a Plano y Prompts (`gemini-omni-1.2-flash`)

### Escena 1 — El Poder de la Limpieza (`0–6 s` · `duration: "6s"`)
- **Locución:** *"Hay algo que transforma cada espacio... <short pause> el poder de una limpieza extraordinaria."*
- **Diseño sonoro:** Impacto subgrabe cristalino de gota + estela envolvente de agua en cámara lenta.
- **Prompt cinematográfico:**  
  `Extreme macro ultra-slow-motion cinema footage, single unbroken shot. Starting from deep pitch-black luxury studio darkness, a crystal-clear water droplet falls slowly and impacts a sleek obsidian glass surface. Microscopic luminous pure white and electric cyan (#1BB0CE) water particles and fine silk foam explode radially, morphing into a sweeping hyper-realistic tidal wave of freshness racing toward the anamorphic lens. Volumetric rim lighting, physically accurate caustics, zero text, photorealistic 4K P&G luxury advertising cinematography.`

### Escena 2 — Transformación Total (`6–14 s` · `duration: "8s"`)
- **Locución:** *"Cada rincón merece brillar. Cada espacio merece lo mejor."*
- **Prompt cinematográfico:**  
  `Fluid high-budget commercial montage across three immaculate modern architectural interiors: [0-3s] Smooth orbital dolly-in around a designer minimalist kitchen island as a translucent wave of pure crystal water and micro-foam sweeps past, leaving the marble countertop mirror-clean under golden-hour sunlight; [3-5.5s] Cut to an architectural glass bathroom with specular highlights and luminous white soap foam gliding effortlessly off chrome fixtures; [5.5-8s] Low-angle steadi-glide 3 centimeters above a spotless porcelain floor reflecting ambient sky-cyan light. Shallow depth of field, zero warped geometry, photorealistic 4K cinema camera.`

### Escena 3 — Los Productos son los Protagonistas (`14–23 s` · `duration: "9s"`)
- **Entradas `-i` reales (`--image`):** hasta 6 fotografías reales del catálogo (`T050028` Ariel Pods, `T516516` OMO Diluir Aloe, `T020111` Cif, `252681` Poett, `252651` Glade, `T020039` Quix Lavaloza).
- **Locución:** *"Las grandes marcas que conoces... en un solo lugar."*
- **Prompt cinematográfico:**  
  `High-end dark studio tabletop macro showcase featuring the exact retail product bottles and packages shown in the uploaded reference images—keep every brand name, label typography, color, and cap 100% faithful with zero distortion. Smooth 360-degree robotic motion-control orbit around suspended bottles with high-speed splashes of crystal water and silver sparkles passing behind, sculpted specular rim lighting revealing every real label sharply against deep obsidian #000000, #1BB0CE cyan and #FFA700 amber accents. 4K luxury FMCG commercial.`

### Escena 4 — El Turco, Variedad y Ahorro (`23–32 s` · `duration: "9s"`)
- **Entradas `-i` reales (`--image`):** packs mayoristas y cajas reales (`252616` Cera Millón 5L, `T040020` Pack x12 Pepsodent, `252635` Dove, `252617` Cloro Igenix, `T050030` Confort Suavizante).
- **Locución:** *"Para tu hogar. Para tu negocio. Para quienes buscan variedad y buenos precios. El Turco tiene lo que necesitas."*
- **Prompt cinematográfico:**  
  `Dynamic horizontal lateral tracking shot in a sleek dark-navy and cyan-lit showroom (#0B1220, #1BB0CE, #FFA700) displaying crisp architectural shelves and bulk multi-packs matching the uploaded catalog product images—preserve exact packaging without altering labels—transitioning smoothly through a bright spotless modern home kitchen and a bustling neatly organized Chilean neighborhood minimarket. Warm trustworthy cinematic grading, subtle optical bokeh particles, 4K broadcast commercial.`

### Escena 5 — Revelación de la Marca (`32–40 s` · `duration: "8s"`)
- **Entrada `-i` real:** logotipo oficial `imagen_2026-07-29_182945044.png` (anclado en composición para fidelidad exacta).
- **Locución:** *"EL TURCO. ¡La limpieza se vive en grande!"*
- **Prompt cinematográfico:**  
  `Dramatic climax reveal on a pure #000000 obsidian stage. Thousands of golden-amber (#FFA700) and electric cyan (#1BB0CE) luminous water droplets swirl inside a sweeping slow-motion fluid ribbon, parting cleanly to reveal the exact El Turco logo from the reference image standing razor-sharp, glossy and perfectly proportioned without changing any letter or emblem shape, backlit by a controlled crystal water crown splash and volumetric cinema rays. Epic international brand film finale.`

### Escena 6 — Llamado a la Acción (`40–45 s` · `duration: "5s"`)
- **Locución:** *"Descubre El Turco. Visítanos en www.elturco.cl."* + sello sonoro final.
- **Composición limpia (Híbrido IA + Gráfico vectorial exacto en `ffmpeg` / Canvas 4K):** Fondo líquido oscuro elegante generado a `4K` + superposición vectorial cristalina garantizando 100% de nitidez tipográfica sin alucinaciones de texto:
  - Logotipo oficial de **El Turco**
  - **ASEO · LIMPIEZA · PERFUMERÍA**
  - **VENTA AL DETALLE Y POR MAYOR**
  - Protagonista central en gran escala: **WWW.ELTURCO.CL**

---

## 4. Integración Automática en el Slide Principal (`index.html`)

Apenas se exporte el máster final (`assets/video/el-turco-comercial-4k.mp4`, o versión web optimizada `assets/video/el-turco-comercial-hero.mp4` + póster), se actualizará `#heroMainSlider` en [index.html](file:///c:/Users/pc/Desktop/elturco.cl/index.html) y [app.js](file:///c:/Users/pc/Desktop/elturco.cl/app.js) siguiendo exactamente este orden solicitado:
1. **Slide 1 (Principal):** `<video>` del comercial oficial (reproducción automática silenciada con botón rápido de activar sonido, pausa automática del carrusel mientras reproduce el vídeo o avance tras finalizar).
2. **Slide 2:** Banner oficial [turco-omo-diluir.jpeg](file:///c:/Users/pc/Desktop/elturco.cl/assets/banners/turco-omo-diluir.jpeg) (`/catalogo.html?q=omo+diluir`).
3. **Slide 3:** Banner oficial [turco-confort.jpeg](file:///c:/Users/pc/Desktop/elturco.cl/assets/banners/turco-confort.jpeg) (`/catalogo.html?q=confort`).
