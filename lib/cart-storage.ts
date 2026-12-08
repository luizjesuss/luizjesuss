export type StoredCartItem = {id: number; size: string; color: string; quantity: number};

export function parseCart(value: unknown): StoredCartItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is StoredCartItem =>
    item !== null && typeof item === 'object' &&
    Number.isSafeInteger(item.id) && item.id > 0 &&
    typeof item.size === 'string' && item.size.length > 0 &&
    typeof item.color === 'string' && item.color.length > 0 &&
    Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= 10
  );
}

export function readCart(): StoredCartItem[] {
  for (const getStorage of [() => localStorage, () => sessionStorage]) {
    try {
      const saved = getStorage().getItem('acli-cart');
      if (saved) return parseCart(JSON.parse(saved));
    } catch { /* A storage provider can be blocked in a mobile browser. */ }
  }
  return [];
}

export function saveCart(cart: StoredCartItem[]): void {
  const saved = JSON.stringify(cart);
  for (const getStorage of [() => localStorage, () => sessionStorage]) {
    try { getStorage().setItem('acli-cart', saved); }
    catch { /* Keep the cart usable in memory when storage is blocked. */ }
  }
}
