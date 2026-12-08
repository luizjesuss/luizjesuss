import {money} from '../../lib/catalog';

export type OrderItem = {id?: number; productId?: number; name: string; size: string; color: string; quantity: number; unitCents?: number; priceCents?: number};
export type OrderStatus = 'aguardando_confirmacao' | 'em_separacao' | 'enviado' | 'concluido' | 'cancelado';
export type Order = {
  id: string; created_at: string; customer_name: string; customer_phone: string; customer_email: string;
  postal_code: string; street: string; address_number: string; neighborhood: string;
  complement: string; address_reference: string; items_json: string; subtotal_cents: number;
  delivery_cents: number; total_cents: number; payment_method: string; payment_preference?: string; status: string;
};
export type Inventory = {product_id: number; size: string; color: string; quantity: number};
export type Customer = {
  phone: string; name: string; email: string; postal_code: string; street: string; address_number: string;
  neighborhood: string; complement: string; address_reference: string; notes: string;
  orderCount: number; lastOrderAt: string | null; totalCents: number;
};
export type Wait = {id: string; created_at: string; product_id: number; size: string; color: string; customer_phone: string};
export type ManagedProduct = {
  id: number; name: string; price: number; category: string; detail: string; image: string;
  options: {sizes: string[]; colors: string[]}; active: boolean;
};
export type AdminData = {orders: Order[]; inventory: Inventory[]; customers: Customer[]; products: ManagedProduct[]; waitlist: Wait[]};
export type Tab = 'pedidos' | 'clientes' | 'estoque' | 'catalogo' | 'espera';

export const statusLabels: Record<OrderStatus, string> = {
  aguardando_confirmacao: 'Aguardando confirmação',
  em_separacao: 'Em separação',
  enviado: 'Enviado',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};
export const statusOptions = Object.keys(statusLabels) as OrderStatus[];
export const canEditOrderStatus = (status: string) => ['aguardando_confirmacao', 'em_separacao', 'enviado'].includes(status);
export function nextOrderStatuses(status: string): OrderStatus[] {
  if (status === 'aguardando_confirmacao') return statusOptions;
  if (status === 'em_separacao') return ['em_separacao', 'enviado', 'concluido', 'cancelado'];
  if (status === 'enviado') return ['enviado', 'concluido'];
  return [];
}

export function displayStatus(status: string) {
  if (status in statusLabels) return statusLabels[status as OrderStatus];
  if (status === 'aguardando_dinheiro') return 'Aguardando dinheiro';
  if (status === 'pago') return 'Pago';
  if (status === 'expirado') return 'Expirado';
  return status.replaceAll('_', ' ');
}

export function formatDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Manaus',
  }).format(date);
}

export function orderItems(order: Order): OrderItem[] {
  try { const items = JSON.parse(order.items_json) as unknown; return Array.isArray(items) ? items as OrderItem[] : []; }
  catch { return []; }
}

export function phoneLink(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits.startsWith('55') ? digits : `55${digits}`}`;
}

export function addressText(order: Order) {
  return [
    `${order.street}, ${order.address_number}`,
    order.complement,
    `${order.neighborhood}, Manaus - AM`,
    `CEP ${order.postal_code}`,
    order.address_reference ? `Referência: ${order.address_reference}` : '',
  ].filter(Boolean).join('\n');
}

export function customerAddress(customer: Customer) {
  return [
    customer.street && `${customer.street}, ${customer.address_number}`,
    customer.complement,
    customer.neighborhood && `${customer.neighborhood}, Manaus - AM`,
    customer.postal_code && `CEP ${customer.postal_code}`,
    customer.address_reference && `Referência: ${customer.address_reference}`,
  ].filter(Boolean).join('\n');
}

export function productStock(product: ManagedProduct, inventory: Inventory[]) {
  const rows = inventory.filter(row => row.product_id === product.id && row.quantity > 0);
  return {units: rows.reduce((sum, row) => sum + row.quantity, 0), variants: rows.length};
}

export {money};
