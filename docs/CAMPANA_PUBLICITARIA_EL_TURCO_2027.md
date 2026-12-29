# CAMPAÑA PUBLICITARIA CINEMATOGRÁFICA 2027 — DISTRIBUIDORA EL TURCO
## «EL TURCO: TODO LO QUE NECESITAS, EN UN SOLO LUGAR.»

> **Estado de producción y honestidad de entrega (Regla #9):**  
> Tu clave actual `GEMINI_API_KEY` en [`.env`](file:///c:/Users/pc/Desktop/elturco.cl/.env) está autenticada (`models.list()` OK), y ya generó las **6 locuciones reales en español de Chile** (`data/raw/video-staging/vo_escena1..6.wav` vía `gemini-3.8-flash-tts`), pero el proyecto en Google AI Studio sigue en **Free Tier**, donde la API devuelve `429 Rate limit exceeded (limit: 0 requests per day on Free Tier)` tanto para **`gemini-omni-1.2-flash`** (vídeo 4K/1080p) como para **`lyria-4` / `lyria-3.5` / `lyria-3-clip`** (banda sonora). En paralelo, tu cuenta de Kling AI (`508270902`, plan `NORMAL`) registra `0.0` créditos disponibles. **No se ha simulado ningún vídeo ni se ha montado una presentación de fotos como comercial terminado.**  
> Todos los **activos reales**, las **6 locuciones reales ya cacheadas**, los **monitos 3D oficiales**, las **capturas reales del sitio web**, el **guion plano a plano**, los **subtítulos + placas gráficas `.ass`/`.srt` sincronizados** y el **pipeline reanudable 4K (`ffmpeg` + `@google/genai`)** quedan 100% listos para renderizar las 3 versiones apenas vincules facturación (**Tier 1 / Billing**) en Google AI Studio (`https://aistudio.google.com/rate-limit`).

---

## 1. Identidad Corporativa Verificada (`https://www.elturco.cl`)

| Elemento | Valor Real Verificado | Archivo en Proyecto |
| :--- | :--- | :--- |
| **Logotipo oficial** | El Turco original (`354 × 256` PNG) | [elturco-logo-original.png](file:///c:/Users/pc/Desktop/elturco.cl/assets/brand/elturco-logo-original.png) |
| **Personaje 3D (Monito 1)** | Mascota El Turco con envases **OMO para diluir** | [turco-mascot-omo.jpg](file:///c:/Users/pc/Desktop/elturco.cl/assets/brand/mascot/turco-mascot-omo.jpg) |
| **Personaje 3D (Monito 2)** | Mascota El Turco sobre packs **Confort** | [turco-mascot-confort.jpg](file:///c:/Users/pc/Desktop/elturco.cl/assets/brand/mascot/turco-mascot-confort.jpg) |
| **Banners completos** | Piezas panorámicas oficiales OMO y Confort | [turco-omo-diluir.jpeg](file:///c:/Users/pc/Desktop/elturco.cl/assets/banners/turco-omo-diluir.jpeg) · [turco-confort.jpeg](file:///c:/Users/pc/Desktop/elturco.cl/assets/banners/turco-confort.jpeg) |
| **Paleta corporativa** | Negro/Navy `#000000` / `#0B1220`, Cyan `#1BB0CE`, Ámbar `#FFA700`, Blanco `#FFFFFF` | [styles.css](file:///c:/Users/pc/Desktop/elturco.cl/styles.css) |
| **Regla mayorista vigente** | **Precios mayoristas desde 6 unidades del mismo producto** | [pricing.ts](file:///c:/Users/pc/Desktop/elturco.cl/lib/pricing.ts) |
| **Ubicación / Contacto** | Mega Bodega Nueva Central 4431, Conchalí · WhatsApp `+56 9 4857 7913` | [index.html](file:///c:/Users/pc/Desktop/elturco.cl/index.html) |

### Capturas reales del sitio web (para Escena 3 en smartphone 3D)

- **Portada real (`1440×900`):** [escena3-ui-home-desktop.png](file:///c:/Users/pc/Desktop/elturco.cl/assets/video/refs/escena3-ui-home-desktop.png)
- **Catálogo real con precios detalle y mayorista:** [escena3-ui-catalogo.png](file:///c:/Users/pc/Desktop/elturco.cl/assets/video/refs/escena3-ui-catalogo.png)
- **Carrito móvil real (`390×844`, `ARIEL CAPSULAS PODS`, `Mayorista (6+ un.) $14.590 c/u`, ahorro `$11.382`, subtotal `$87.540`):** [escena3-ui-carrito-mobile.png](file:///c:/Users/pc/Desktop/elturco.cl/assets/video/refs/escena3-ui-carrito-mobile.png)

### Referencias reales de productos del catálogo (`assets/products/`)

- **Detergentes:** `T050028` (`D. DETERG. ARIEL PODS 57C`), `T516516` (`DETERG. OMO DILUIR ALOE`)
- **Limpieza:** `T020111` (`D. CIF FORMATO PROMOCIONAL`), `252681` (`LIMPIAPISO POETT 900 ML - MUSICA`)
- **Perfumería e Higiene personal:** `252635` (`DOVE SHAMPOO 400ML - MEN ANTICASPA`), `T040020` (`D. PEPSODENT 90 PACK X12`)
- **Hogar y Negocios / Mayorista:** `252651` (`AMBIENTAL GLADE 360CC`), `252616` (`CERA MILLON 5LT`), `252617` (`CLORO IGENIX 1L`), `T050030` (`D. CONFORT SUAVIZANTE 1LT`)

---

## 2. Storyboard Cinematográfico (6 Escenas · 30 Segundos · 30 FPS)

| Escena | Tiempo | Referencias reales ancladas | Texto animado en pantalla | Locución oficial (Español de Chile) | Dirección visual y cámara |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **1. Impacto Inicial** | `0–3 s` | `turco-mascot-omo.jpg` + `T050028` + `T020111` + `252651` | **`TODO LO QUE NECESITAS...`** | *"Todo lo que necesitas..."* *(1,27 s)* | Fondo oscuro de estudio (`#000000`); haz volumétrico cyan `#1BB0CE` y dorado `#FFA700` revela envases reales suspendidos en cámara lenta y al personaje 3D de El Turco en órbita anamórfica. Impacto subgrabe cristalino inicial. |
| **2. Explosión de Variedad** | `3–8 s` | `turco-mascot-confort.jpg` + 5 SKUs reales (Detergentes, Limpieza, Perfumería, Higiene, Hogar, Negocios) | **`VARIEDAD PARA TU HOGAR Y TU NEGOCIO`** | *"Encuentra variedad para tu hogar y tu negocio."* *(2,96 s)* | Transición 3D rítmica al pulso musical agrupando por categorías con cortes precisos de estudio sin deformar etiquetas; plano dinámico con el monito de El Turco rodeado de variedad real. |
| **3. El Poder de Comprar Online** | `8–13 s` | `escena3-ui-home-desktop.png`, `escena3-ui-catalogo.png`, `escena3-ui-carrito-mobile.png` | **`COMPRA ONLINE`** | *"Compra online, de forma fácil y cómoda."* *(3,26 s)* | Smartphone 3D flotando en entorno `#0B1220` con reflejos reales. Dolly-in hacia la pantalla mostrando la web auténtica (`elturco.cl`: categorías, precios, selección de 6 unidades y carrito activo con ahorro real). |
| **4. Compras Mayoristas** | `13–18 s` | `turco-mascot-omo.jpg` + `252616`, `T040020`, `252617`, `T050030` | **`PRECIOS MAYORISTAS DESDE 6 UNIDADES`**<br/>*(secundario: `Del mismo producto`)* | *"Y aprovecha nuestros precios mayoristas desde seis unidades del mismo producto."* *(4,47 s)* | Travelling horizontal frente a estanterías de exhibición y packs organizados de a 6 unidades; el monito de El Turco sosteniendo envases OMO con contador visual por volumen de 1 a 6 unidades. |
| **5. Confianza y Distribución** | `18–23 s` | Representación conceptual (sin atribuir personal ni instalaciones reales ajenas) | **`TU COMPRA, MÁS SIMPLE`** | *"Para que comprar lo que necesitas sea más simple."* *(2,80 s)* | Escenario logístico moderno y luminoso (cajas ordenadas listas para despacho, cinta de preparación limpia, entrega cordial en mostrador comercial o domicilio). |
| **6. Gran Final** | `23–30 s` | `elturco-logo-original.png` + `turco-mascot-omo.jpg` + `turco-mascot-confort.jpg` + `escena3-ui-home-desktop.png` | **`EL TURCO · ASEO · LIMPIEZA · PERFUMERÍA`**<br/>**`TODO LO QUE NECESITAS, EN UN SOLO LUGAR.`**<br/>**`WWW.ELTURCO.CL · ► COMPRA AHORA`** | *"El Turco. Todo lo que necesitas, en un solo lugar. Entra a elturco.cl."* *(6,62 s)* | Estudio premium `#000000 → #0B1220`: productos alrededor del smartphone y los monitos de El Turco; destello luminoso recorre el logotipo oficial en 3D + placa vectorial nítida `WWW.ELTURCO.CL · ► COMPRA AHORA` y sello sonoro final sin cortes de locución. |

---

## 3. Especificaciones Técnicas de Audio, Subtítulos y Entregables

- **Códec de vídeo:** H.264 (`libx264`, `yuv420p`, `+faststart`, **30 FPS** constantes, sin marcas de agua).
- **Audio:** Estéreo `48 kHz`, AAC `192–256 kbps`, normalizado a `-14 LUFS`, banda sonora electrónica-cinematográfica moderna (`lyria-4`) con graves profundos, percusión comercial y *sidechain ducking* automático bajo la locución chilena (`gemini-3.8-flash-tts`).
- **Subtítulos integrados y zonas seguras:**
  - En `16:9` (`3840×2160`): márgenes seguros horizontales ≥ 10% y margen inferior ≥ 90 px (`MarginV=95`).
  - En `9:16` (`1080×1920` Reels / TikTok): textos y subtítulos dentro de la zona central segura (`MarginV=340`, evitando barra superior y descripción/botones inferiores de Reels y TikTok).
- **Las 3 versiones generadas automáticamente por [produce-commercial.ts](file:///c:/Users/pc/Desktop/elturco.cl/scripts/produce-commercial.ts):**
  1. **Versión A — Redes Sociales (`assets/video/el-turco-2027-redes-9x16.mp4`):** `1080 × 1920` (`9:16`), `30 s`, `30 FPS`, subtítulos integrados.
  2. **Versión B — Publicidad Digital (`assets/video/el-turco-comercial-4k.mp4` + versión web `assets/video/el-turco-comercial-hero.mp4`):** `3840 × 2160` (`16:9` 4K, `30 s`, `30 FPS`) y copia optimizada para **Slide #1 automático** en [index.html](file:///c:/Users/pc/Desktop/elturco.cl/index.html).
  3. **Versión C — Anuncio Corto (`assets/video/el-turco-2027-corto-15s-9x16.mp4`):** `1080 × 1920` (`9:16`), `15 s` (`0–3 s` Impacto + `3–8 s` Online + `8–15 s` Cierre `WWW.ELTURCO.CL`), `30 FPS`.

---

## 4. Cómo completar el renderizado final en 1 paso

### Opción 1 — Activar Paid Tier 1 en tu proyecto actual de Google AI Studio (1 paso)
Tu clave actual en [`.env`](file:///c:/Users/pc/Desktop/elturco.cl/.env) ya está verificada y las 6 locuciones WAV ya quedaron guardadas en `data/raw/video-staging/`. Para desbloquear `gemini-omni-1.2-flash` (`8 RPM / 40 RPD` en Tier 1) y `lyria-4`/`lyria-3.5`:
1. Ingresa a **Google AI Studio → Rate limits / API Keys**: `https://aistudio.google.com/rate-limit` (o **Google Cloud Console → Billing**) con la cuenta donde creaste esa clave.
2. Vincula una cuenta de facturación (**Set up Billing / Paid Tier 1**) al proyecto de Google Cloud asociado a tu `GEMINI_API_KEY` (no necesitas generar otra clave si mantienes el mismo proyecto; la API cambia automáticamente de *Free* a *Tier 1*).
3. Avísame *"Listo el billing"* o ejecuta:
   ```powershell
   npm run video:produce
   ```
   El script reutilizará automáticamente las 6 locuciones WAV ya generadas, creará la música + los 12 clips (`16:9` 4K y `9:16` 1080p), ensamblará las **Versiones A, B y C**, activará `assets/video/el-turco-comercial-hero.mp4` como **Slide #1** en [index.html](file:///c:/Users/pc/Desktop/elturco.cl/index.html) y luego actualizaremos `data/catalogo.json` para producción.

### Opción 2 — Kling AI (`userId: 508270902`)
Actualmente tu cuenta registra **`0.0` créditos disponibles** (`NORMAL`, limitado a `720p` sin membresía para `4K`). Si recargas saldo en Kling AI y me avisas, subimos los mismos activos de `assets/brand/mascot/`, `assets/products/` y `assets/video/refs/` como referencias de personaje/cuadro inicial en `kling-video-v4_0` / `kling-video-v3_0_omni` y montamos los 3 MP4 finales a `30 FPS` con `ffmpeg`.
