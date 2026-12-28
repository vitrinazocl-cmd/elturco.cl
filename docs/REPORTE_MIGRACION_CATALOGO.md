# Reporte Verificable de Migración de Catálogo — El Turco

- **Fecha:** 2026-12-28T21:01:21.266Z
- **Origen:** WooCommerce Store API & WP REST (`https://elturco.cl`)
- **Total productos en origen:** **730**
- **Total productos importados en DB:** **730**
- **SKUs faltantes:** `0`
- **SKUs duplicados:** `0`
- **Creados / Actualizados:** 0 / 730
- **Productos activos:** 727
- **En cuarentena (precio anómalo / producto de prueba):** 3
- **Disponibles / Sin stock:** 524 / 206

## Auditoría de Calidad Detectada (Marcados para Revisión sin Pérdida de Datos)
- Productos sin categoría comercial en origen (`Uncategorized`): **330**
- Productos sin fotografía en origen: **61**
- Descripciones sanitizadas de artefactos HTML/IA: **201**
- Títulos con posibles caracteres corruptos (`?`): **7**
- Precios anómalos (`<=$10 CLP`): **2**
- Productos de prueba detectados (`Articulo ejemplo`): **1**
- Marcas confirmadas por taxonomía: **11** | Detectadas por título: **346** | Pendientes de revisión: **373**

## Comparativa de Categorías (Origen vs. Importado)
| Categoría | Slug | Conteo Origen | Conteo Importado |
| :--- | :--- | ---: | ---: |
| Limpieza | `limpieza` | 118 | 118 |
| Detergentes | `detergente` | 58 | 58 |
| Papelería | `papeleria` | 69 | 69 |
| Perfumería | `perfumeria` | 81 | 81 |
| Higiene Femenina | `toallas-higienicas` | 12 | 12 |
| Bebé | `bebe` | 13 | 13 |
| Cuidado Dental | `dientes` | 15 | 15 |
| Bolsas | `bolsas` | 22 | 22 |
| Afeitado | `prestobarba` | 6 | 6 |
| Pilas y Energía | `pilas` | 3 | 3 |
| Otros | `otros` | 3 | 3 |
| Confort | `confort` | 5 | 5 |
| Sin Categorizar (Origen) | `uncategorized` | 357 | 357 |

## Muestra de Registros Marcados como `Pendiente de Revisión`
| SKU | Nombre | Motivos |
| :--- | :--- | :--- |
| `32` | PANAL MEGA 50MT | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen); Marca pendiente de confirmación |
| `252715` | TOALLA LIKE 70X6 – NAVIDEÑA | Sin descripción en origen |
| `252616` | CERA MILLON 5LT | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252701` | NOBLE 20 X 6 | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252698` | CEPILLO PEPSODENT SOFT | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252703` | OMO ULTRA RAPIDO 1.8L – VERDE | Sin fotografía en origen; Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252702` | OMO ULTRA RAPIDO 1.8L – AZUL | Sin fotografía en origen; Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252699` | ESPUMA DE AFEITAR GILLETTE 175GR – MENTOL | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252716` | TOALLA TERSUS 4 ROLLOS – DISE?O NAVIDE?O | Posible caracter corrupto (?) en título original; Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252643` | VIRUTILLA FINA BRILLASOL PACK X25 | Sin fotografía en origen; Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252700` | DOVE ACONDICIONADOR 250ML – BOND+PEPTIDEOS | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252635` | DOVE SHAMPOO 400ML – MEN ANTICASPA | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252692` | INSECT. KILLER 560 ML SIN OLOR – ARA?A Y CUCARACHA | Posible caracter corrupto (?) en título original; Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252691` | INSECT. KILLER 560 ML SIN OLOR – TODO INSECTO | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
| `252690` | INSECT. KILLER 560 ML SIN OLOR – MOSCA Y ZANCUDOS | Sin descripción en origen; Sin categoría comercial asignada (Uncategorized en origen) |
