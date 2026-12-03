import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Expense, FixedExpense, MERCHANDISE, Period, PERIODS, Product, Sale } from '../data/types';
import { useToast } from '../components/Toast';
import { generateInitialExpenses, generateInitialFixed, generateInitialSales, initialProducts } from '../data/mock';
import { isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from './AuthContext';
import {
  fetchProducts,
  fetchSales,
  fetchExpenses,
  insertProduct,
  updateProductDb,
  deleteProductDb,
  recordSaleRpc,
  deleteSaleRpc,
  updateSaleRpc,
  SaleLine,
  insertExpense,
  deleteExpenseDb,
  fetchFixedExpenses,
  insertFixedExpense,
  updateFixedExpenseDb,
  deleteFixedExpenseDb,
} from './supabaseApi';

const DAY = 24 * 60 * 60 * 1000;

export type CartItem = { product: Product; qty: number; unitPrice: number };

export type SeriesPoint = { label: string; value: number; isToday?: boolean; /** texto largo para el tooltip */ tip?: string };

export type Metrics = {
  revenue: number;
  profit: number;
  marginPct: number;
  orders: number;
  units: number;
  avgTicket: number;
  deltaPct: number | null;
  series: SeriesPoint[];
  topProducts: { product: Product; units: number; revenue: number }[];
};

export type ProductStats = {
  unitsSold: number;
  revenue: number;
  profit: number;
  marginPct: number;
  series: SeriesPoint[];
  recent: { date: number; qty: number; total: number }[];
};

export type DayRow = {
  date: number;
  label: string;
  revenue: number;
  profit: number;
  marginPct: number;
  orders: number;
};

/** Un punto del flujo de dinero (un día o una semana). */
export type FlowPoint = {
  label: string;
  tip: string;
  /** Entradas: ventas cobradas. */
  income: number;
  /** Salidas: mercancía + demás gastos. */
  outflow: number;
  cogs: number;
  expenses: number;
  isToday?: boolean;
};

/** Estado de resultados de un rango [start, end). */
export type Finance = {
  /** Entradas: lo que vendiste. */
  revenue: number;
  /** Lo que pagaste por mercancía (gastos de categoría "Mercancía"). */
  cogs: number;
  /** Ventas − mercancía. */
  grossProfit: number;
  grossMarginPct: number;
  /** Demás gastos (arriendo, nómina, servicios…), sin la mercancía. */
  expenses: number;
  /** Lo que realmente queda: utilidad bruta − gastos. */
  net: number;
  netMarginPct: number;
  orders: number;
  units: number;
  byCategory: { category: string; amount: number; pct: number }[];
  flow: FlowPoint[];
  /** true si en el periodo se registraron compras de mercancía. */
  hasMerch: boolean;
  /**
   * Margen real de las prendas vendidas = (precio − costo) / precio, usando el costo
   * de cada producto. null si ninguna de las prendas vendidas tiene costo.
   */
  costMarginPct: number | null;
  /** Qué parte de las ventas (0–1) tiene costo conocido y entra en ese margen. */
  costCoverage: number;
  /** Ventas necesarias para cubrir los gastos (null si no hay margen). */
  breakEvenRevenue: number | null;
  /** Resultado neto del periodo anterior de igual duración. */
  prevNet: number;
};

/** Un movimiento del libro: una venta (entra) o un gasto (sale). */
export type LedgerEntry = {
  id: string;
  kind: 'sale' | 'expense';
  date: number;
  title: string;
  subtitle: string;
  /** Con signo: + entra, − sale. */
  amount: number;
  /** Solo ventas: ganancia de esa venta. */
  profit?: number;
  items?: { name: string; qty: number; unitPrice: number }[];
  category?: string;
};

type StoreContextValue = {
  products: Product[];
  sales: Sale[];
  expenses: Expense[];
  addProduct: (p: Omit<Product, 'id' | 'sold' | 'createdAt'>) => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  /** Registra una venta. Con `date` se anota una venta pasada (ej. la de ayer). */
  recordSale: (items: CartItem[], date?: number) => void;
  /** Elimina una venta y devuelve sus piezas al inventario. */
  deleteSale: (id: string) => void;
  /** Corrige una venta (productos, cantidades, precios y/o fecha). */
  updateSale: (id: string, lines: SaleLine[], date?: number) => void;
  /** Suma (o resta, si es negativo) piezas al stock de un producto. */
  addStock: (id: string, delta: number) => void;
  addExpense: (concept: string, amount: number, category: string, date?: number, fixedId?: string | null) => void;
  deleteExpense: (id: string) => void;
  fixedExpenses: FixedExpense[];
  addFixedExpense: (v: Omit<FixedExpense, 'id'>) => void;
  updateFixedExpense: (id: string, v: Omit<FixedExpense, 'id'>) => void;
  deleteFixedExpense: (id: string) => void;
  /** Registra el gasto fijo de un mes (con el monto de ese mes). */
  payFixedExpense: (fixed: FixedExpense, amount: number, date: number) => void;
  getMetrics: (period: Period) => Metrics;
  getProductStats: (productId: string) => ProductStats;
  getDailyBreakdown: (period: Period) => DayRow[];
  /** Métricas para un rango [start, end) personalizado (ej. un mes). */
  getMetricsRange: (start: number, end: number) => Metrics;
  /** Desglose día por día para un rango [start, end). */
  getBreakdownRange: (start: number, end: number) => DayRow[];
  /** Estado de resultados + flujo de dinero de un rango [start, end). */
  getFinance: (start: number, end: number) => Finance;
  /** Movimientos (ventas y gastos) de un rango, el más reciente primero. */
  getLedger: (start: number, end: number) => LedgerEntry[];
};

/** Rango [inicio, fin) en días calendario que termina hoy (inclusive). */
export function periodRange(period: Period): { start: number; end: number } {
  const days = PERIODS.find((p) => p.key === period)!.days;
  const todayStart = startOfDay(Date.now());
  return { start: todayStart - (days - 1) * DAY, end: todayStart + DAY };
}

function dayLabel(dayStart: number, today: number) {
  if (dayStart === today) return 'Hoy';
  if (dayStart === today - DAY) return 'Ayer';
  const d = new Date(dayStart);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { session, role, isAdmin } = useAuth();
  const toast = useToast();
  const userId = session?.user?.id;
  // Usa la nube solo si hay credenciales, sesión iniciada y un rol asignado.
  const useSb = isSupabaseConfigured && !!userId && !!role;

  const [products, setProducts] = useState<Product[]>(isSupabaseConfigured ? [] : initialProducts);
  const [sales, setSales] = useState<Sale[]>(() =>
    isSupabaseConfigured ? [] : generateInitialSales(initialProducts)
  );
  const [expenses, setExpenses] = useState<Expense[]>(() =>
    isSupabaseConfigured ? [] : generateInitialExpenses()
  );
  const [fixedExpenses, setFixedExpenses] = useState<FixedExpense[]>(() =>
    isSupabaseConfigured ? [] : generateInitialFixed()
  );

  /**
   * Carga desde Supabase. Cada tabla se pide por separado: si una falla
   * (p. ej. falta una migración) las demás igual se muestran.
   * El empleado solo carga productos: ventas y gastos son del administrador.
   */
  const loadAll = useCallback(async () => {
    const [p, s, e, f] = await Promise.allSettled([
      fetchProducts(),
      fetchSales(), // la vendedora solo recibe los últimos 7 días (lo limita la base de datos)
      isAdmin ? fetchExpenses() : Promise.resolve([] as Expense[]),
      isAdmin ? fetchFixedExpenses() : Promise.resolve([] as FixedExpense[]),
    ]);
    if (p.status === 'fulfilled') setProducts(p.value);
    else console.warn('Error cargando productos:', p.reason);
    if (s.status === 'fulfilled') setSales(s.value);
    else console.warn('Error cargando ventas:', s.reason);
    if (e.status === 'fulfilled') setExpenses(e.value);
    else console.warn('Error cargando gastos:', e.reason);
    if (f.status === 'fulfilled') setFixedExpenses(f.value);
    else console.warn('Error cargando gastos fijos:', f.reason);
  }, [isAdmin]);

  // Carga inicial: desde Supabase (si hay sesión) o datos de ejemplo.
  useEffect(() => {
    if (useSb) {
      loadAll();
    } else if (!isSupabaseConfigured) {
      setProducts(initialProducts);
      setSales(generateInitialSales(initialProducts));
      setExpenses(generateInitialExpenses());
      setFixedExpenses(generateInitialFixed());
    } else {
      setProducts([]);
      setSales([]);
      setExpenses([]);
      setFixedExpenses([]);
    }
  }, [useSb, loadAll]);

  const addProduct = useCallback(
    async (p: Omit<Product, 'id' | 'sold' | 'createdAt'>) => {
      if (useSb && userId) {
        try {
          const created = await insertProduct(p, userId);
          setProducts((prev) => [created, ...prev]);
          toast('Producto guardado');
        } catch (e) {
          console.warn(e);
          toast('No se pudo guardar el producto', 'error');
        }
      } else {
        setProducts((prev) => [
          { ...p, id: 'p' + Date.now(), sold: 0, createdAt: Date.now() },
          ...prev,
        ]);
        toast('Producto guardado');
      }
    },
    [useSb, userId, toast]
  );

  const updateProduct = useCallback(
    async (id: string, patch: Partial<Product>) => {
      if (useSb && userId) {
        try {
          const updated = await updateProductDb(id, patch, userId);
          setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
          toast('Cambios guardados');
        } catch (e) {
          console.warn(e);
          toast('No se pudo actualizar el producto', 'error');
        }
      } else {
        setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
        toast('Cambios guardados');
      }
    },
    [useSb, userId, toast]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      if (useSb) {
        try {
          await deleteProductDb(id);
          setProducts((prev) => prev.filter((p) => p.id !== id));
          toast('Producto eliminado');
        } catch (e) {
          console.warn(e);
          toast('No se pudo eliminar el producto', 'error');
        }
      } else {
        setProducts((prev) => prev.filter((p) => p.id !== id));
        toast('Producto eliminado');
      }
    },
    [useSb, toast]
  );

  const addStock = useCallback(
    async (id: string, delta: number) => {
      const current = products.find((p) => p.id === id);
      if (!current || !delta) return;
      const next = Math.max(0, current.stock + delta);
      const msg = delta > 0 ? `+${delta} al stock · ahora ${next}` : `Stock ajustado · ahora ${next}`;
      if (useSb && userId) {
        try {
          const updated = await updateProductDb(id, { stock: next }, userId);
          setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
          toast(msg);
        } catch (e) {
          console.warn(e);
          toast('No se pudo actualizar el stock', 'error');
        }
      } else {
        setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, stock: next } : p)));
        toast(msg);
      }
    },
    [products, useSb, userId, toast]
  );

  const recordSale = useCallback(
    async (items: CartItem[], date?: number) => {
      if (items.length === 0) return;
      const past = !!date && startOfDay(date) < startOfDay(Date.now());
      const okMsg = past ? `Venta de ${dayLabel(startOfDay(date!), startOfDay(Date.now())).toLowerCase()} registrada` : '¡Venta registrada!';
      if (useSb) {
        try {
          await recordSaleRpc(items, date);
          await loadAll();
          toast(okMsg);
        } catch (e) {
          console.warn(e);
          toast('No se pudo registrar la venta', 'error');
        }
        return;
      }
      const total = items.reduce((s, it) => s + it.qty * it.unitPrice, 0);
      const sale: Sale = {
        id: 's' + Date.now(),
        date: date ?? Date.now(),
        sellerId: role ?? undefined,
        sellerName: role === 'employee' ? 'sara' : 'viviana',
        items: items.map((it) => ({
          productId: it.product.id,
          name: it.product.name,
          qty: it.qty,
          unitPrice: it.unitPrice,
          unitCost: it.product.cost,
        })),
        total,
      };
      setSales((prev) => [sale, ...prev]);
      setProducts((prev) =>
        prev.map((p) => {
          const sold = items.find((it) => it.product.id === p.id);
          if (!sold) return p;
          return {
            ...p,
            stock: Math.max(0, p.stock - sold.qty),
            sold: p.sold + sold.qty,
          };
        })
      );
      toast(okMsg);
    },
    [useSb, loadAll, role, toast]
  );

  const deleteSale = useCallback(
    async (id: string) => {
      if (useSb) {
        try {
          await deleteSaleRpc(id);
          await loadAll();
          toast('Venta eliminada');
        } catch (e) {
          console.warn(e);
          toast('No se pudo eliminar la venta', 'error');
        }
        return;
      }
      const sale = sales.find((s) => s.id === id);
      if (!sale) return;
      setSales((prev) => prev.filter((s) => s.id !== id));
      setProducts((prev) =>
        prev.map((p) => {
          const back = sale.items.filter((it) => it.productId === p.id).reduce((a, it) => a + it.qty, 0);
          return back ? { ...p, stock: p.stock + back, sold: Math.max(0, p.sold - back) } : p;
        })
      );
      toast('Venta eliminada');
    },
    [useSb, loadAll, sales, toast]
  );

  const updateSale = useCallback(
    async (id: string, lines: SaleLine[], date?: number) => {
      if (lines.length === 0) return;
      if (useSb) {
        try {
          await updateSaleRpc(id, lines, date);
          await loadAll();
          toast('Venta actualizada');
        } catch (e) {
          console.warn(e);
          toast('No se pudo actualizar la venta', 'error');
        }
        return;
      }
      const old = sales.find((s) => s.id === id);
      if (!old) return;
      setProducts((prev) =>
        prev.map((p) => {
          const back = old.items.filter((it) => it.productId === p.id).reduce((a, it) => a + it.qty, 0);
          const take = lines.filter((l) => l.productId === p.id).reduce((a, l) => a + l.qty, 0);
          if (!back && !take) return p;
          return { ...p, stock: Math.max(0, p.stock + back - take), sold: Math.max(0, p.sold - back + take) };
        })
      );
      setSales((prev) =>
        prev.map((s) =>
          s.id !== id
            ? s
            : {
                ...s,
                date: date ?? s.date,
                total: lines.reduce((a, l) => a + l.qty * l.unitPrice, 0),
                items: lines.map((l) => ({
                  productId: l.productId,
                  name: l.name,
                  qty: l.qty,
                  unitPrice: l.unitPrice,
                  unitCost: products.find((p) => p.id === l.productId)?.cost ?? 0,
                })),
              }
        )
      );
      toast('Venta actualizada');
    },
    [useSb, loadAll, sales, products, toast]
  );

  const addExpense = useCallback(
    async (
      concept: string,
      amount: number,
      category: string,
      date: number = Date.now(),
      fixedId: string | null = null
    ) => {
      if (!concept.trim() || amount <= 0) return;
      if (useSb) {
        try {
          const created = await insertExpense(concept.trim(), amount, category, date, fixedId);
          setExpenses((prev) => [created, ...prev]);
          toast('Gasto guardado');
        } catch (e) {
          console.warn(e);
          toast('No se pudo guardar el gasto', 'error');
        }
      } else {
        setExpenses((prev) => [
          { id: 'e' + Date.now(), date, concept: concept.trim(), amount, category, fixedId },
          ...prev,
        ]);
        toast('Gasto guardado');
      }
    },
    [useSb, toast]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      if (useSb) {
        try {
          await deleteExpenseDb(id);
          setExpenses((prev) => prev.filter((e) => e.id !== id));
          toast('Gasto eliminado');
        } catch (e) {
          console.warn(e);
          toast('No se pudo eliminar el gasto', 'error');
        }
      } else {
        setExpenses((prev) => prev.filter((e) => e.id !== id));
        toast('Gasto eliminado');
      }
    },
    [useSb, toast]
  );

  const addFixedExpense = useCallback(
    async (v: Omit<FixedExpense, 'id'>) => {
      if (!v.concept.trim() || v.amount <= 0) return;
      const clean = { ...v, concept: v.concept.trim() };
      if (useSb) {
        try {
          const created = await insertFixedExpense(clean);
          setFixedExpenses((prev) => [...prev, created]);
          toast('Gasto fijo guardado');
        } catch (e) {
          console.warn(e);
          toast('No se pudo guardar el gasto fijo', 'error');
        }
      } else {
        setFixedExpenses((prev) => [...prev, { ...clean, id: 'f' + Date.now() }]);
        toast('Gasto fijo guardado');
      }
    },
    [useSb, toast]
  );

  const updateFixedExpense = useCallback(
    async (id: string, v: Omit<FixedExpense, 'id'>) => {
      if (!v.concept.trim() || v.amount <= 0) return;
      const clean = { ...v, concept: v.concept.trim() };
      if (useSb) {
        try {
          const updated = await updateFixedExpenseDb(id, clean);
          setFixedExpenses((prev) => prev.map((f) => (f.id === id ? updated : f)));
          toast('Gasto fijo actualizado');
        } catch (e) {
          console.warn(e);
          toast('No se pudo actualizar el gasto fijo', 'error');
        }
      } else {
        setFixedExpenses((prev) => prev.map((f) => (f.id === id ? { ...clean, id } : f)));
        toast('Gasto fijo actualizado');
      }
    },
    [useSb, toast]
  );

  const deleteFixedExpense = useCallback(
    async (id: string) => {
      if (useSb) {
        try {
          await deleteFixedExpenseDb(id);
        } catch (e) {
          console.warn(e);
          toast('No se pudo eliminar el gasto fijo', 'error');
          return;
        }
      }
      setFixedExpenses((prev) => prev.filter((f) => f.id !== id));
      // Los gastos ya registrados se conservan (solo pierden el vínculo)
      setExpenses((prev) => prev.map((e) => (e.fixedId === id ? { ...e, fixedId: null } : e)));
      toast('Gasto fijo eliminado');
    },
    [useSb, toast]
  );

  const payFixedExpense = useCallback(
    (fixed: FixedExpense, amount: number, date: number) => {
      addExpense(fixed.concept, amount, fixed.category, date, fixed.id);
    },
    [addExpense]
  );

  const getMetrics = useCallback(
    (period: Period): Metrics => {
      const days = PERIODS.find((p) => p.key === period)!.days;
      const now = Date.now();
      const todayStart = startOfDay(now);
      // Días calendario que terminan hoy (igual que Finanzas).
      const windowStart = todayStart - (days - 1) * DAY;
      const prevStart = windowStart - days * DAY;
      const prevEnd = windowStart;

      const inWindow = sales.filter((s) => s.date >= windowStart);
      const inPrev = sales.filter((s) => s.date >= prevStart && s.date < prevEnd);

      const revenue = inWindow.reduce((s, x) => s + x.total, 0);
      const prevRevenue = inPrev.reduce((s, x) => s + x.total, 0);
      const profit = inWindow.reduce(
        (s, x) => s + x.items.reduce((a, it) => a + it.qty * (it.unitPrice - it.unitCost), 0),
        0
      );
      const marginPct = revenue > 0 ? profit / revenue : 0;
      const orders = inWindow.length;
      const units = inWindow.reduce(
        (s, x) => s + x.items.reduce((a, it) => a + it.qty, 0),
        0
      );
      const avgTicket = orders ? revenue / orders : 0;
      const deltaPct =
        prevRevenue > 0 ? (revenue - prevRevenue) / prevRevenue : null;

      // Serie diaria para el gráfico. "Hoy" muestra los últimos 7 días de contexto.
      const chartDays = period === 'day' ? 7 : days;
      const buckets = new Map<number, number>();
      for (let i = chartDays - 1; i >= 0; i--) {
        buckets.set(startOfDay(now - i * DAY), 0);
      }
      const chartStart = startOfDay(now - (chartDays - 1) * DAY);
      sales
        .filter((s) => s.date >= chartStart)
        .forEach((s) => {
          const k = startOfDay(s.date);
          if (buckets.has(k)) buckets.set(k, (buckets.get(k) || 0) + s.total);
        });

      const entries = [...buckets.entries()];
      const series: SeriesPoint[] = entries.map(([k, v], idx) => {
        const date = new Date(k);
        // En ventanas largas mostramos día del mes; en cortas el día de semana
        const label =
          chartDays > 14
            ? idx % 5 === 0 || idx === entries.length - 1
              ? `${date.getDate()}`
              : ''
            : chartDays > 7
            ? `${date.getDate()}`
            : WEEKDAYS[date.getDay()];
        return { label, value: v, isToday: k === todayStart, tip: dayLabel(k, todayStart) };
      });

      // Top productos en la ventana
      const agg = new Map<string, { units: number; revenue: number }>();
      inWindow.forEach((s) =>
        s.items.forEach((it) => {
          const cur = agg.get(it.productId) || { units: 0, revenue: 0 };
          cur.units += it.qty;
          cur.revenue += it.qty * it.unitPrice;
          agg.set(it.productId, cur);
        })
      );
      const topProducts = [...agg.entries()]
        .map(([id, v]) => ({
          product: products.find((p) => p.id === id)!,
          ...v,
        }))
        .filter((x) => x.product)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 4);

      return { revenue, profit, marginPct, orders, units, avgTicket, deltaPct, series, topProducts };
    },
    [sales, products]
  );

  const getProductStats = useCallback(
    (productId: string): ProductStats => {
      const now = Date.now();
      const todayStart = startOfDay(now);
      let unitsSold = 0;
      let revenue = 0;
      let profit = 0;
      const recent: { date: number; qty: number; total: number }[] = [];

      // Serie de ingresos por día de este producto (últimos 14 días)
      const chartDays = 14;
      const buckets = new Map<number, number>();
      for (let i = chartDays - 1; i >= 0; i--) buckets.set(startOfDay(now - i * DAY), 0);
      const chartStart = startOfDay(now - (chartDays - 1) * DAY);

      sales.forEach((s) => {
        const line = s.items.filter((it) => it.productId === productId);
        if (line.length === 0) return;
        let qty = 0;
        let total = 0;
        line.forEach((it) => {
          qty += it.qty;
          total += it.qty * it.unitPrice;
          profit += it.qty * (it.unitPrice - it.unitCost);
        });
        unitsSold += qty;
        revenue += total;
        if (s.date >= chartStart) {
          const k = startOfDay(s.date);
          if (buckets.has(k)) buckets.set(k, (buckets.get(k) || 0) + total);
        }
        recent.push({ date: s.date, qty, total });
      });

      const entries = [...buckets.entries()];
      const series: SeriesPoint[] = entries.map(([k, v], idx) => {
        const date = new Date(k);
        const label = idx % 3 === 0 || idx === entries.length - 1 ? `${date.getDate()}` : '';
        return { label, value: v, isToday: k === todayStart, tip: dayLabel(k, todayStart) };
      });

      return {
        unitsSold,
        revenue,
        profit,
        marginPct: revenue > 0 ? profit / revenue : 0,
        series,
        recent: recent.sort((a, b) => b.date - a.date).slice(0, 8),
      };
    },
    [sales]
  );

  const getBreakdownRange = useCallback(
    (start: number, end: number): DayRow[] => {
      const today = startOfDay(Date.now());
      const dayStarts: number[] = [];
      for (let t = startOfDay(start); t < end; t += DAY) dayStarts.push(t);
      dayStarts.reverse(); // más reciente primero
      return dayStarts.map((dayStart) => {
        const dayEnd = dayStart + DAY;
        const inDay = sales.filter((s) => s.date >= dayStart && s.date < dayEnd);
        const revenue = inDay.reduce((a, x) => a + x.total, 0);
        const profit = inDay.reduce(
          (a, x) => a + x.items.reduce((b, it) => b + it.qty * (it.unitPrice - it.unitCost), 0),
          0
        );
        return {
          date: dayStart,
          label: dayLabel(dayStart, today),
          revenue,
          profit,
          marginPct: revenue > 0 ? profit / revenue : 0,
          orders: inDay.length,
        };
      });
    },
    [sales]
  );

  const getDailyBreakdown = useCallback(
    (period: Period): DayRow[] => {
      const { start, end } = periodRange(period);
      return getBreakdownRange(start, end);
    },
    [getBreakdownRange]
  );

  const getMetricsRange = useCallback(
    (start: number, end: number): Metrics => {
      const todayStart = startOfDay(Date.now());
      const inWindow = sales.filter((s) => s.date >= start && s.date < end);
      const len = end - start;
      const prevStart = start - len;
      const inPrev = sales.filter((s) => s.date >= prevStart && s.date < start);

      const revenue = inWindow.reduce((s, x) => s + x.total, 0);
      const prevRevenue = inPrev.reduce((s, x) => s + x.total, 0);
      const profit = inWindow.reduce(
        (s, x) => s + x.items.reduce((a, it) => a + it.qty * (it.unitPrice - it.unitCost), 0),
        0
      );
      const orders = inWindow.length;
      const units = inWindow.reduce((s, x) => s + x.items.reduce((a, it) => a + it.qty, 0), 0);
      const avgTicket = orders ? revenue / orders : 0;
      const deltaPct = prevRevenue > 0 ? (revenue - prevRevenue) / prevRevenue : null;

      const dayStarts: number[] = [];
      for (let t = startOfDay(start); t < end; t += DAY) dayStarts.push(t);
      const buckets = new Map<number, number>(dayStarts.map((t) => [t, 0]));
      inWindow.forEach((s) => {
        const k = startOfDay(s.date);
        if (buckets.has(k)) buckets.set(k, (buckets.get(k) || 0) + s.total);
      });
      const entries = [...buckets.entries()];
      const series: SeriesPoint[] = entries.map(([k, v], idx) => {
        const d = new Date(k);
        const label =
          entries.length > 14
            ? idx % 5 === 0 || idx === entries.length - 1
              ? `${d.getDate()}`
              : ''
            : `${d.getDate()}`;
        return { label, value: v, isToday: k === todayStart, tip: dayLabel(k, todayStart) };
      });

      const agg = new Map<string, { units: number; revenue: number }>();
      inWindow.forEach((s) =>
        s.items.forEach((it) => {
          const cur = agg.get(it.productId) || { units: 0, revenue: 0 };
          cur.units += it.qty;
          cur.revenue += it.qty * it.unitPrice;
          agg.set(it.productId, cur);
        })
      );
      const topProducts = [...agg.entries()]
        .map(([id, v]) => ({ product: products.find((p) => p.id === id)!, ...v }))
        .filter((x) => x.product)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 4);

      return {
        revenue,
        profit,
        marginPct: revenue > 0 ? profit / revenue : 0,
        orders,
        units,
        avgTicket,
        deltaPct,
        series,
        topProducts,
      };
    },
    [sales, products]
  );

  const getFinance = useCallback(
    (start: number, end: number): Finance => {
      const todayStart = startOfDay(Date.now());
      const totals = (from: number, to: number) => {
        const ss = sales.filter((s) => s.date >= from && s.date < to);
        const ee = expenses.filter((e) => e.date >= from && e.date < to);
        const revenue = ss.reduce((a, s) => a + s.total, 0);
        const cogs = ee.filter((e) => e.category === MERCHANDISE).reduce((a, e) => a + e.amount, 0);
        const exp = ee.filter((e) => e.category !== MERCHANDISE).reduce((a, e) => a + e.amount, 0);
        return { ss, ee, revenue, cogs, exp, net: revenue - cogs - exp };
      };

      const cur = totals(start, end);
      const prev = totals(start - (end - start), start);
      const grossProfit = cur.revenue - cur.cogs;
      const grossMarginPct = cur.revenue > 0 ? grossProfit / cur.revenue : 0;
      const net = grossProfit - cur.exp;

      // Gastos por categoría (todas, incluida la mercancía)
      const catMap = new Map<string, number>();
      cur.ee.forEach((e) => catMap.set(e.category, (catMap.get(e.category) || 0) + e.amount));
      const totalOut = cur.cogs + cur.exp;
      const byCategory = [...catMap.entries()]
        .map(([category, amount]) => ({ category, amount, pct: totalOut > 0 ? amount / totalOut : 0 }))
        .sort((a, b) => b.amount - a.amount);

      // Flujo: diario (hasta 31 días) o semanal si el rango es más largo
      const nDays = Math.max(1, Math.round((end - start) / DAY));
      const step = nDays > 31 ? 7 : 1;
      const flow: FlowPoint[] = [];
      for (let t = startOfDay(start); t < end; t += step * DAY) {
        const tEnd = Math.min(t + step * DAY, end);
        const ss = cur.ss.filter((s) => s.date >= t && s.date < tEnd);
        const ee = cur.ee.filter((e) => e.date >= t && e.date < tEnd);
        const income = ss.reduce((a, s) => a + s.total, 0);
        const cogs = ee.filter((e) => e.category === MERCHANDISE).reduce((a, e) => a + e.amount, 0);
        const expAmt = ee.filter((e) => e.category !== MERCHANDISE).reduce((a, e) => a + e.amount, 0);
        const d = new Date(t);
        const label =
          step === 7
            ? `${d.getDate()}`
            : nDays <= 7
            ? WEEKDAYS[d.getDay()]
            : nDays > 14
            ? flow.length % 5 === 0
              ? `${d.getDate()}`
              : ''
            : `${d.getDate()}`;
        flow.push({
          label,
          tip: step === 7 ? `Semana del ${d.getDate()} ${MESES[d.getMonth()]}` : dayLabel(t, todayStart),
          income,
          cogs,
          expenses: expAmt,
          outflow: cogs + expAmt,
          isToday: step === 1 && t === todayStart,
        });
      }

      // Margen según el costo de cada prenda vendida (solo prendas con costo definido)
      let revWithCost = 0;
      let costOfThose = 0;
      cur.ss.forEach((s) =>
        s.items.forEach((it) => {
          if (it.unitCost > 0) {
            revWithCost += it.qty * it.unitPrice;
            costOfThose += it.qty * it.unitCost;
          }
        })
      );
      const costMarginPct = revWithCost > 0 ? (revWithCost - costOfThose) / revWithCost : null;
      const costCoverage = cur.revenue > 0 ? Math.min(1, revWithCost / cur.revenue) : 0;
      const hasMerch = cur.cogs > 0;
      // Margen para el punto de equilibrio: el real por prenda; si no hay, el de las compras
      const marginForBE = costMarginPct !== null ? costMarginPct : hasMerch ? grossMarginPct : null;

      return {
        revenue: cur.revenue,
        cogs: cur.cogs,
        grossProfit,
        grossMarginPct,
        hasMerch,
        costMarginPct,
        costCoverage,
        expenses: cur.exp,
        net,
        netMarginPct: cur.revenue > 0 ? net / cur.revenue : 0,
        orders: cur.ss.length,
        units: cur.ss.reduce((a, s) => a + s.items.reduce((b, it) => b + it.qty, 0), 0),
        byCategory,
        flow,
        breakEvenRevenue: marginForBE !== null && marginForBE > 0 ? cur.exp / marginForBE : null,
        prevNet: prev.net,
      };
    },
    [sales, expenses]
  );

  const getLedger = useCallback(
    (start: number, end: number): LedgerEntry[] => {
      const out: LedgerEntry[] = [];
      sales
        .filter((s) => s.date >= start && s.date < end)
        .forEach((s) => {
          const first = s.items[0];
          const pieces = s.items.reduce((a, it) => a + it.qty, 0);
          const extra = s.items.length - 1;
          out.push({
            id: s.id,
            kind: 'sale',
            date: s.date,
            title: first ? `${first.name}${extra > 0 ? ` +${extra} más` : ''}` : 'Venta',
            subtitle: `${pieces} ${pieces === 1 ? 'pieza' : 'piezas'}${s.sellerName ? ` · ${s.sellerName}` : ''}`,
            amount: s.total,
            items: s.items.map((it) => ({ name: it.name, qty: it.qty, unitPrice: it.unitPrice })),
          });
        });
      expenses
        .filter((e) => e.date >= start && e.date < end)
        .forEach((e) =>
          out.push({
            id: e.id,
            kind: 'expense',
            date: e.date,
            title: e.concept,
            subtitle: e.category,
            amount: -e.amount,
            category: e.category,
          })
        );
      return out.sort((a, b) => b.date - a.date);
    },
    [sales, expenses]
  );

  const value = useMemo(
    () => ({ products, sales, expenses, addProduct, updateProduct, deleteProduct, recordSale, deleteSale, updateSale, addStock, addExpense, deleteExpense, fixedExpenses, addFixedExpense, updateFixedExpense, deleteFixedExpense, payFixedExpense, getMetrics, getProductStats, getDailyBreakdown, getMetricsRange, getBreakdownRange, getFinance, getLedger }),
    [products, sales, expenses, addProduct, updateProduct, deleteProduct, recordSale, deleteSale, updateSale, addStock, addExpense, deleteExpense, fixedExpenses, addFixedExpense, updateFixedExpense, deleteFixedExpense, payFixedExpense, getMetrics, getProductStats, getDailyBreakdown, getMetricsRange, getBreakdownRange, getFinance, getLedger]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore debe usarse dentro de StoreProvider');
  return ctx;
}
