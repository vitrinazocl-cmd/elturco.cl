# Etapa A y B: Auditoría Técnica y Arquitectura — El Turco Retail 2027

## 1. Diagnóstico del Sitio Actual (`https://elturco.cl/`)

### Arquitectura detectada
- **CMS / E-commerce:** WordPress `7.0.9` + WooCommerce `10.9.5`.
- **Tema y Builder:** Phlox Pro `5.17.12` (`auxin-pro` / `auxin-elements 2.17.21`) + Elementor `4.2.1`.
- **Plugins detectados:** Jetpack, Mailchimp (`mc4wp`), Code Snippets (`code-snippets`), WooCommerce POS (`wc/pos`), Google for WooCommerce (`wc/gla`), WP ULike, Swiper 10, Google reCAPTCHA.
- **API pública disponible (solo lectura):** `/wp-json/wc/store/v1/products`, `/wp-json/wc/store/v1/products/categories`, `/wp-json/wp/v2/product` y `/wp-sitemap.xml`.

### Inventario verificado en extracción oficial (`data/raw/elturco-snapshot.json`)
- **Total de productos en sitemap y Store API:** `730` productos (`0` faltantes entre sitemap y API).
- **Disponibilidad:** `524` en stock, `206` sin existencias.
- **SKUs:** `730/730` productos con SKU único (`0` duplicados).
- **Categorías reales (`13`):** `Uncategorized` (`357` en taxonomía WP / `330` sin categoría asignada en Store API), `LIMPIEZA` (`118`), `PERFUMERIA` (`81`), `PAPELERÍA` (`69`, con subcategoría `confort` `5`), `DETERGENTE` (`58`), `BOLSAS` (`22`), `DIENTES` (`15`), `BEBE` (`13`), `TOALLAS HIGIENICAS` (`12`), `PRESTOBARBA` (`6`), `PILAS` (`3`), `OTROS` (`3`).
- **Marcas en taxonomía:** Solo `4` términos (`glade`, `ballerina`, `confort`, `omo`) asignados a `11` productos; la marca real está embebida en los títulos (`Omo`, `Ariel`, `Quix`, `Poett`, `Confort`, `Noble`, `Colgate`, `Pepsodent`, `Dove`, `Gillette`, `Familand`, `Lysoform`, `Blem`, `Pato`, `Babysec`, `Swan`, `Brillasol`, etc.).
- **Regla mayorista y precios observados:**
  - La API base almacena el **precio mayorista** en CLP (`currency_minor_unit: 0`).
  - La tienda en producción aplica un recargo de **~13% para venta al detalle** (`Math.round(precioMayorista * 1.13)`), bajando al precio mayorista al llevar **6 unidades del mismo producto** o alcanzar **$60.000** en la cuenta/pedido.
- **Datos de empresa verificados:**
  - **Marca:** Distribuidora El Turco (fundada en 2022 en Recoleta, hoy operando desde su Mega Bodega Central en Conchalí).
  - **Dirección:** Nueva Central 4431, Conchalí, Región Metropolitana, Chile.
  - **Contacto:** `ventas@elturco.cl`, WhatsApp `+56 9 4857 7913`.
  - **Redes sociales:** Instagram (`@elturcodistribuidora`), Facebook.
  - **Medio de pago observado en Store API:** `transferencia_retiro`.

### Hallazgos críticos y anomalías de catálogo / UX / seguridad
1. **Integridad de datos en origen:**
   - `357` productos bajo `Uncategorized` (~48.9% del catálogo).
   - `42` productos sin fotografía.
   - `526` productos sin descripción y `201` con fragmentos crudos de prompt/HTML (`«\`html`, `Meta Descripción Sugerida:...`).
   - `7` títulos con caracteres corruptos (`?` en lugar de `Ñ`, ej. `ARA?A`, `DISE?O NAVIDE?O`).
   - `2` productos con precio anómalo `$1 CLP` (`COPOS SWISS BEAUTY` SKU `T010041` y `D. DESINFECTANTE LYSOFORM 360 CC AROMAS` SKU `252532`).
   - `1` producto de prueba vivo en página 1 (`Articulo ejemplo`, SKU `ej1`, `$100`).
2. **Fallos visuales y técnicos:**
   - CSS de encabezado roto en páginas internas (texto blanco invisible sobre fondo blanco).
   - Marca de agua `"PHLOX"` visible detrás del carrusel; recuadro oscuro superpuesto al mapa en footer; `<meta theme-color>` rojo (`rgb(248, 37, 58)`) inconsistente con la paleta negro/cian/ámbar; falta de tipografía ortográfica en logo (`"ATÍCULOS"`).
   - Enlaces legales muertos (`Term And Conditions` y `Privacy Policy` apuntan a `#`); botón `"Ver nuestro catálogo"` apunta a `#`.
3. **Exposición de rutas internas en sitemap público:**
   - `wp-sitemap-posts-page-1.xml` expone slugs operativos internos (`/adminturco/`, `/panel-administracion/`, `/datos-banco/`, `/depositos-turco/`, `/gestor-de-cajas/`, `/merma/`, etc.) y slugs de prueba (`/xasfr325tgasdas/`, `/asassa/`, `/sasasasas/`). En la nueva arquitectura, toda ruta administrativa quedará protegida detrás de autenticación RBAC y excluida de `robots.txt` y `sitemap.xml`.

---

## 2. Benchmarking Funcional (`https://www.eleodoroelgrande.cl/`)

### Patrones positivos a adoptar y superar
- Barra superior de despacho con reglas claras y umbral de despacho gratis.
- Selector directo de cantidad (`CANT:`) visible en cada tarjeta del catálogo sin obligar a entrar al detalle.
- Cálculo explícito de **economía unitaria** (`$X c/u`) para facilitar la evaluación de margen por parte de almaceneros.
- Descarga de catálogos oficiales en Excel (`.xlsx`) y acceso rápido desde la navegación.
- Flujo ágil en móvil con barra inferior fija (`mobile-bottom-bar`) y toggle directo **Envío a Domicilio vs. Retiro en Tienda**.

### Errores de la referencia que corregiremos en El Turco 2027
- **No bloquear el ingreso** con un modal obligatorio que salta el Hero.
- **No ocultar el carrito en un modal sin steppers**: ofreceremos **cajón lateral deslizable + página `/carrito`** con botones `-/+`, barra de progreso mayorista y sugerencias inteligentes reales.
- **Reglas de despacho consistentes**: aplicar en servidor la lógica de despacho mínimo y gratis (en la referencia el banner prometía despacho gratis sobre `$250.000`, pero el modal seguía cobrando `$3.000`).
- **Checkout transaccional real** (preparado para Webpay Plus, Mercado Pago y Transferencia/Retiro con órdenes persistentes en DB), sin depender solo de un enlace a WhatsApp ni exponer listas de precios solo en JS estático (`catalogo.js`).
- **Sin widgets flotantes intrusivos** (evitar reproductor MP3 superpuesto a checkboxes legales en móvil).
- **Reseñas/stock reales y precios calculados en servidor**, nunca generados aleatoriamente en el cliente.

---

## 3. Etapa B: Decisión Arquitectónica

### Evaluación: ¿Conservar WooCommerce como motor o plataforma desacoplada?
Conservar WordPress + Phlox + Elementor como núcleo operativo mantiene deuda técnica grave (49% del catálogo sin clasificar, sin escalas mayoristas B2B nativas, sin listas de abastecimiento ni compra por presupuesto, sin bitácora administrativa ni importación transaccional verificable, y dependencia de plugins heterogéneos).

**Arquitectura elegida (menor riesgo de migración + máxima capacidad comercial):**
- **Plataforma Full-Stack Next.js (App Router) + React + TypeScript + Tailwind CSS + Prisma ORM + Base de Datos Relacional Persistente.**
- **Puente de Migración y Sincronización Autorizada desde WooCommerce + CSV/Excel:** permite importar los `730` productos existentes con trazabilidad exacta (`wooId`, `sku`, `legacyUrl`), generar informe comparativo origen vs. destino y preservar el posicionamiento en Google mediante **redirecciones 301 automáticas** desde `/product/:slug`, `/product-category/:slug`, `/shop` hacia `/producto/:slug`, `/categoria/:slug` y `/catalogo`.
- **Base de datos dual lista para producción:**
  - Desarrollo y operación local inmediata: **SQLite en modo WAL con Prisma** (`prisma/data/elturco.db`) para persistencia real ACID sin fricción de credenciales externas.
  - Producción empresarial: esquema equivalente para **PostgreSQL 16** (`prisma/schema.postgresql.prisma` + `docker-compose.yml` + script de respaldo/migración).
