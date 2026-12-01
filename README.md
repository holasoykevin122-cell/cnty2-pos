# CNTY2 Jeans — App POS

Sistema de punto de venta e inventario para **CNTY2 Jeans**.
Hecho con **Expo (React Native)** para Android e iOS.

> **Estado:** app web/móvil con inventario, ventas y finanzas guardados en la nube
> (Supabase). Se despliega en Vercel como página web (sin pagar nada de iOS).

## Cómo correrla

```bash
npm install
npm run web        # abre la versión web en el navegador
npm run build:web  # genera la carpeta dist/ (lo que se publica en Vercel)
```

Sin credenciales en `.env` la app arranca en **modo demo** con datos de ejemplo
(y un chip arriba para cambiar entre Viviana —administradora— y Sara —vendedora—).
Para la nube, sigue [SUPABASE_SETUP.md](./SUPABASE_SETUP.md).

## Roles

- **Administrador:** todo. Resumen (entró / salió / te queda), Finanzas (estado de
  resultados, punto de equilibrio, entradas vs salidas, gastos por categoría y libro
  de movimientos), inventario con costos, ventas y gastos.
- **Vendedora (Sara):** solo **Vender** e **Inventario** (subir stock y fotos, crear productos).
  No ve ventas históricas, ganancias, gastos ni costos.

## Qué incluye

- **Resumen:** cuánto entró, cuánto salió y cuánto te queda; ventas con gráfica
  interactiva (toca un día para ver su valor), ventas por vendedor y alertas
  (stock bajo, productos sin costo).
- **Finanzas:** estado de resultados (ventas − mercancía − otros gastos), **gastos fijos por mes**
  (arriendo, nómina, servicios: se configuran una vez y cada mes se registran ajustando el monto),
  **compras de mercancía** con detalle (qué, piezas, proveedor), punto de equilibrio, flujo de
  entradas y salidas, dona de gastos por categoría y movimientos con filtro.
- **Inventario:** búsqueda, filtros (incluye *Stock bajo*), **+ Stock** rápido en cada
  producto y valor del inventario a costo y a precio (solo administrador).
- **Producto (nuevo/editar):** foto, nombre, categoría, precio, precio variable,
  existencias y tallas.
- **Vender:** carrito colapsable, filtro por categoría, precio editable por línea.

## Estructura

```
app/                 Pantallas (expo-router)
  (tabs)/            Resumen, Inventario, Vender, Finanzas
  product/           Crear / editar producto
  expense/           Nuevo gasto
supabase/            schema.sql (tablas) y roles.sql (admin / empleado)
components/          Icon, BarChart, AnimatedNumber, SegmentedControl, etc.
store/               Estado en memoria + cálculo de métricas
data/                Tipos, configuración y datos de ejemplo
theme/               Colores, tipografías y espaciado
```

## Personalización rápida

- **Moneda:** `data/config.ts` → `currencySymbol` (ej. `$`, `Q`, `€`).
- **Colores:** `theme/colors.ts`.
- **Tipografías:** `theme/typography.ts`.
