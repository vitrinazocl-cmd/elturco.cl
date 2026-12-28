# Estado Final del Proyecto y Guía de Despliegue — El Turco Retail 2027

## 1. Estructura Clásica y Ultra-Mejorada (Estilo Valle Lindo / AhorraYa! / Eleodoro)
El proyecto quedó organizado con una estructura limpia, directa y lista tanto para **Netlify** (`index.html` + `netlify.toml` + `netlify/functions/`) como para **servidor Node/Render/VPS** (`server.mjs` + `lib/` + Prisma SQLite/PostgreSQL):

- **Páginas HTML en raíz:**
  - `index.html`: Portada de alto impacto, hero administrable, accesos rápidos, categorías reales, productos destacados, escalas mayoristas, recién llegados, marcas y nuestra historia.
  - `catalogo.html`: Filtros reales (categoría, marca, precio, stock, ofertas), vista cuadrícula/lista, paginación y tarjetas con tramos interactivos (`1 u.`, `6+ un.`, `12+ un.`).
  - `producto.html`: Ficha dinámica con tabla de escalas, costo unitario (`$/L`, `$/kg`, `c/u`) y productos relacionados.
  - `checkout.html`: Checkout en 3 pasos con selector **Boleta / Factura Electrónica (SII)**, validación de RUT Módulo 11, Retiro en Bodega (`$0`, Conchalí) o Despacho por Región/Comuna, y medios de pago listos para conectar pasarelas (**Transferencia/Retiro**, **Webpay Plus Transbank**, **Getnet Santander**, **Mercado Pago**).
  - `para-tu-negocio.html` y `cotizacion.html`: Compra Rápida por SKU/lote, Compra por Presupuesto, Listas de Abastecimiento, Repetir Pedido y Cotizador B2B formal con Neto/IVA 19% e impresión/CSV.
  - `cliente.html`, `seguimiento.html`, `comparar.html`, `admin.html`, `nosotros.html`, `contacto.html`, `terminos.html`, `privacidad.html`.
- **Frontend Modular:** `styles.css`, `js/store-core.js`, `app.js`, `data/catalogo.json` (727 productos activos generados desde la DB).
- **Backend Dual y Netlify:**
  - `netlify.toml` con redirecciones 301 desde WooCommerce, URLs limpias, proxy `/api/* -> /.netlify/functions/api/:splat` y CSP autorizado para Transbank Webpay, Getnet y Mercado Pago.
  - `netlify/functions/api.mts` y `netlify/functions/payments.mts`.
  - `server.mjs` + `lib/` + `prisma/` (730 productos reales migrados, 0 faltantes, 0 duplicados).

## 2. Credenciales Locales de Prueba (Rotar Obligatoriamente Antes de Producción)
- **Super Admin (`/admin.html`):** `admin@elturco.cl` / `ElTurcoAdmin2027!`
- **Comerciante Mayorista Demo:** `almacen@demo.cl` / `Almacen2027!`
- **Cliente Minorista Demo:** `cliente@demo.cl` / `Cliente2027!`

## 3. Cómo conectar Pasarelas de Pago y Desplegar
1. **Variables de Entorno (Netlify UI o `.env`):**
   - `WEBPAY_COMMERCE_CODE` y `WEBPAY_API_KEY` (Transbank Webpay Plus).
   - `GETNET_LOGIN` y `GETNET_SECRET_KEY` (Getnet Santander Chile).
   - `MERCADOPAGO_ACCESS_TOKEN` (Mercado Pago Chile).
   - Cambiar `PAYMENT_MODE="PRODUCTION"` al contar con credenciales oficiales.
   - Configurar `DATABASE_URL` apuntando a **PostgreSQL 16** (`prisma/schema.postgresql.prisma` + `docker-compose.yml`) y un `AUTH_SECRET` único de al menos 64 caracteres.
2. **Ejecución en Windows con un clic:**
   - Doble clic en `iniciar-elturco.bat` o `npm.cmd start` en `c:\Users\pc\Desktop\elturco.cl`.
