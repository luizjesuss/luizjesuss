import {products, productById, productOptions, validVariant} from '../catalog';

export const categories = ['conjuntos', 'casacos', 'macacoes', 'macaquinhos', 'leggings', 'shorts'] as const;
export type Options = {sizes: string[]; colors: string[]};
export type StoreProduct = {
  id: number; name: string; price: number; category: string; detail: string; image: string;
  options: Options; active: boolean; sizes?: string; colors?: string; stock?: string;
};
type ProductRow = {id:number;name:string;price_cents:number;category:string;detail:string;image:string;options_json:string;active:number};

function parseOptions(value: string): Options {
  try {
    const options = JSON.parse(value) as Options;
    if (Array.isArray(options.sizes) && Array.isArray(options.colors)) return options;
  } catch { /* Keep the product visible with its original options. */ }
  return {sizes:['A confirmar'], colors:['A confirmar']};
}

function staticProduct(id: number): StoreProduct | null {
  const product = productById(id);
  if (!product) return null;
  return {...product, options:productOptions(id), active:true};
}

function mergedProduct(row: ProductRow): StoreProduct {
  const original = staticProduct(row.id);
  const options=parseOptions(row.options_json);
  const image = original && row.image === `/images/produto-${String(row.id).padStart(2, '0')}-triptico.webp`
    ? original.image : row.image;
  return {...original, id:row.id, name:row.name, price:row.price_cents/100, category:row.category,
    detail:row.detail, image, options, active:row.active===1,
    sizes:options.sizes.join(', '),colors:options.colors.join(', '),stock:undefined};
}

export async function getProduct(db: D1Database, id: number): Promise<StoreProduct | null> {
  const row = await db.prepare('SELECT id,name,price_cents,category,detail,image,options_json,active FROM product_records WHERE id=?')
    .bind(id).first<ProductRow>();
  return row ? mergedProduct(row) : staticProduct(id);
}

export async function getCatalog(db: D1Database | undefined, includeInactive=false): Promise<StoreProduct[]> {
  const catalog = new Map<number, StoreProduct>(products.map(product => [product.id, staticProduct(product.id)!]));
  if (db) {
    const rows = await db.prepare('SELECT id,name,price_cents,category,detail,image,options_json,active FROM product_records ORDER BY id')
      .all<ProductRow>();
    for (const row of rows.results) catalog.set(row.id, mergedProduct(row));
  }
  return [...catalog.values()].filter(product => includeInactive || product.active).sort((a,b) => a.id-b.id);
}

export async function validProductVariant(_db: D1Database, product: StoreProduct, size: string, color: string, requireActive=true): Promise<boolean> {
  if (requireActive && !product.active) return false;
  if (!product.options.sizes.includes(size) || !product.options.colors.includes(color)) return false;
  // Original pieces have a few size/color combinations that were never offered.
  const original=productById(product.id);
  if (!original) return true;
  const originalOptions=productOptions(product.id);
  const changed=JSON.stringify(product.options)!==JSON.stringify(originalOptions);
  return changed || validVariant(product.id, size, color);
}

export function validateProductInput(input: unknown): {name:string;priceCents:number;category:string;detail:string;image:string;options:Options;active:number} | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const detail = typeof raw.detail === 'string' ? raw.detail.trim() : '';
  const category = typeof raw.category === 'string' ? raw.category : '';
  const image = typeof raw.image === 'string' ? raw.image.trim() : '';
  const price = Number(raw.price);
  const candidate = raw.options as Record<string, unknown> | undefined;
  const clean = (values: unknown): string[] | null => {
    if (!Array.isArray(values) || values.length<1 || values.length>20) return null;
    const items = values.map(item => typeof item==='string' ? item.trim() : '');
    if (items.some(item => !item || item.length>40) || new Set(items).size!==items.length) return null;
    return items;
  };
  const sizes=clean(candidate?.sizes), colors=clean(candidate?.colors);
  if (!name || name.length>120 || !detail || detail.length>1000 || !categories.includes(category as typeof categories[number]) ||
      !Number.isFinite(price) || price<=0 || price>10000 || !sizes || !colors ||
      !(image.startsWith('/images/') || /^\/api\/product-images\/[0-9a-f-]{36}\.(webp|png|jpg)$/.test(image) || /^https:\/\/[^\s]{1,500}$/.test(image))) return null;
  return {name,priceCents:Math.round(price*100),category,detail,image,options:{sizes,colors},active:raw.active===false?0:1};
}
