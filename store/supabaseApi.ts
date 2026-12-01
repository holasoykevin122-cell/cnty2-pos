import { supabase } from '../lib/supabase';
import { Expense, Product, Sale, SizeSystem } from '../data/types';

type ProductValues = Omit<Product, 'id' | 'sold' | 'createdAt'>;
type CartLine = { product: Product; qty: number; unitPrice: number };

function mapProduct(r: any): Product {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    cost: Number(r.cost),
    price: Number(r.price),
    priceVariable: !!r.price_variable,
    stock: r.stock ?? 0,
    sold: r.sold ?? 0,
    image: r.image_url ?? null,
    sizeSystem: (r.size_system ?? null) as SizeSystem | null,
    sizes: Array.isArray(r.sizes) ? r.sizes : [],
    createdAt: r.created_at ? Date.parse(r.created_at) : Date.now(),
  };
}

function mapExpense(r: any): Expense {
  return {
    id: r.id,
    concept: r.concept,
    amount: Number(r.amount),
    category: r.category ?? 'Otros',
    date: r.created_at ? Date.parse(r.created_at) : Date.now(),
  };
}

function mapSale(r: any, sellers: Record<string, string> = {}): Sale {
  return {
    sellerId: r.owner_id ?? undefined,
    sellerName: r.owner_id ? sellers[r.owner_id] : undefined,
    id: r.id,
    date: r.created_at ? Date.parse(r.created_at) : Date.now(),
    total: Number(r.total),
    items: (r.sale_items ?? []).map((it: any) => ({
      productId: it.product_id,
      name: it.name,
      qty: it.qty,
      unitPrice: Number(it.unit_price),
      unitCost: Number(it.unit_cost),
    })),
  };
}

export async function fetchProducts(): Promise<Product[]> {
  const { data, error } = await supabase!
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapProduct);
}

/** id de usuario → nombre de usuario (solo el administrador puede leerlo). */
export async function fetchSellers(): Promise<Record<string, string>> {
  const { data, error } = await supabase!.from('profiles').select('id, username');
  if (error) return {}; // sin la tabla de perfiles las ventas salen sin vendedor
  const out: Record<string, string> = {};
  (data ?? []).forEach((r: any) => (out[r.id] = r.username));
  return out;
}

export async function fetchSales(): Promise<Sale[]> {
  const [sellers, res] = await Promise.all([
    fetchSellers(),
    supabase!
      .from('sales')
      .select('id, owner_id, total, created_at, sale_items ( product_id, name, qty, unit_price, unit_cost )')
      .order('created_at', { ascending: false })
      .limit(3000),
  ]);
  if (res.error) throw res.error;
  return (res.data ?? []).map((r) => mapSale(r, sellers));
}

/** Sube una imagen local al bucket y devuelve su URL pública. */
async function uploadImage(uri: string | null, userId: string): Promise<string | null> {
  if (!uri) return null;
  if (/^https?:\/\//.test(uri)) return uri; // ya es una URL remota
  try {
    const res = await fetch(uri);
    const buffer = await res.arrayBuffer();
    const path = `${userId}/${Date.now()}.jpg`;
    const { error } = await supabase!.storage
      .from('product-images')
      .upload(path, buffer, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    const { data } = supabase!.storage.from('product-images').getPublicUrl(path);
    return data.publicUrl;
  } catch (e) {
    console.warn('No se pudo subir la imagen, se guarda la referencia local:', e);
    return uri;
  }
}

export async function insertProduct(values: ProductValues, userId: string): Promise<Product> {
  const image = await uploadImage(values.image, userId);
  const { data, error } = await supabase!
    .from('products')
    .insert({
      name: values.name,
      category: values.category,
      cost: values.cost,
      price: values.price,
      price_variable: values.priceVariable,
      stock: values.stock,
      image_url: image,
      size_system: values.sizeSystem,
      sizes: values.sizes,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapProduct(data);
}

export async function updateProductDb(
  id: string,
  patch: Partial<ProductValues>,
  userId: string
): Promise<Product> {
  const body: Record<string, any> = {};
  if (patch.name !== undefined) body.name = patch.name;
  if (patch.category !== undefined) body.category = patch.category;
  if (patch.cost !== undefined) body.cost = patch.cost;
  if (patch.price !== undefined) body.price = patch.price;
  if (patch.priceVariable !== undefined) body.price_variable = patch.priceVariable;
  if (patch.stock !== undefined) body.stock = patch.stock;
  if (patch.sizeSystem !== undefined) body.size_system = patch.sizeSystem;
  if (patch.sizes !== undefined) body.sizes = patch.sizes;
  if (patch.image !== undefined) body.image_url = await uploadImage(patch.image, userId);

  const { data, error } = await supabase!
    .from('products')
    .update(body)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return mapProduct(data);
}

export async function deleteProductDb(id: string): Promise<void> {
  const { error } = await supabase!.from('products').delete().eq('id', id);
  if (error) throw error;
}

/** Registra una venta de forma atómica (inserta + descuenta stock) vía RPC. */
export async function recordSaleRpc(items: CartLine[]): Promise<void> {
  const payload = items.map((it) => ({
    product_id: it.product.id,
    name: it.product.name,
    qty: it.qty,
    unit_price: it.unitPrice,
    unit_cost: it.product.cost,
  }));
  const { error } = await supabase!.rpc('record_sale', { items: payload });
  if (error) throw error;
}

// ---------- GASTOS ----------
export async function fetchExpenses(): Promise<Expense[]> {
  const { data, error } = await supabase!
    .from('expenses')
    .select('id, concept, amount, category, created_at')
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) throw error;
  return (data ?? []).map(mapExpense);
}

export async function insertExpense(
  concept: string,
  amount: number,
  category: string,
  date: number
): Promise<Expense> {
  const { data, error } = await supabase!
    .from('expenses')
    .insert({ concept, amount, category, created_at: new Date(date).toISOString() })
    .select('id, concept, amount, category, created_at')
    .single();
  if (error) throw error;
  return mapExpense(data);
}

export async function deleteExpenseDb(id: string): Promise<void> {
  const { error } = await supabase!.from('expenses').delete().eq('id', id);
  if (error) throw error;
}
