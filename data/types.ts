export type SizeSystem = 'letras' | 'numeros';

/** Rol de la cuenta: el administrador ve todo el dinero; el empleado solo opera. */
export type Role = 'admin' | 'employee';

/** Conjuntos de tallas disponibles según el sistema elegido. */
export const SIZE_SETS: Record<SizeSystem, string[]> = {
  letras: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  numeros: ['6', '8', '10', '12', '14', '16'],
};

export type Product = {
  id: string;
  name: string;
  category: string;
  /** Costo: lo que te cuesta el producto (para calcular ganancia). */
  cost: number;
  /** Precio de venta sugerido. Si priceVariable es true, se ajusta al vender. */
  price: number;
  priceVariable: boolean;
  stock: number;
  sold: number;
  image: string | null;
  /** Sistema de tallas elegido para este producto (o null si no usa tallas). */
  sizeSystem: SizeSystem | null;
  /** Tallas disponibles (ej. ['S','M','L'] o ['8','10','12']). */
  sizes: string[];
  createdAt: number;
};

/** Categoría especial: lo que pagas por mercancía (se separa en el estado de resultados). */
export const MERCHANDISE = 'Mercancía';

/** Categorías de gasto. La compra de mercancía es un gasto más (categoría "Mercancía"). */
export const EXPENSE_CATEGORIES = [
  { key: 'Mercancía', color: '#C28A2C' },
  { key: 'Arriendo', color: '#2E4A7A' },
  { key: 'Servicios', color: '#4A6CA6' },
  { key: 'Nómina', color: '#3E7C5A' },
  { key: 'Publicidad', color: '#8C5FA8' },
  { key: 'Transporte', color: '#C0492E' },
  { key: 'Empaque', color: '#2E9AA6' },
  { key: 'Impuestos', color: '#5C626B' },
  { key: 'Otros', color: '#9AA0A8' },
] as const;

export function categoryColor(key: string): string {
  return EXPENSE_CATEGORIES.find((c) => c.key === key)?.color ?? '#9AA0A8';
}

/** Gasto del negocio (renta, servicios, etc.). */
export type Expense = {
  id: string;
  date: number;
  concept: string;
  amount: number;
  category: string;
  /** Si nació de un gasto fijo (arriendo, nómina…), cuál. */
  fixedId?: string | null;
};

/** Plantilla de gasto fijo mensual (arriendo, nómina, servicios…). */
export type FixedExpense = {
  id: string;
  concept: string;
  category: string;
  /** Monto por defecto; cada mes se puede ajustar al registrarlo. */
  amount: number;
};

export type Sale = {
  id: string;
  /** epoch ms del momento de la venta */
  date: number;
  items: {
    productId: string;
    name: string;
    qty: number;
    unitPrice: number;
    /** Costo unitario al momento de la venta (para ganancia histórica fiel). */
    unitCost: number;
  }[];
  total: number;
  /** Quién registró la venta (id y nombre de usuario). */
  sellerId?: string;
  sellerName?: string;
};

export type Period = 'day' | '7d' | '14d' | 'month';

export const PERIODS: { key: Period; label: string; days: number }[] = [
  { key: 'day', label: 'Hoy', days: 1 },
  { key: '7d', label: '7 días', days: 7 },
  { key: '14d', label: '14 días', days: 14 },
  { key: 'month', label: '1 mes', days: 30 },
];
