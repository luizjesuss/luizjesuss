import {env} from 'cloudflare:workers';
import {currentAccount, endSession, json} from '../../../lib/server/accounts';
import {releaseExpiredWhatsAppOrders} from '../../../lib/server/whatsapp-order';

export const runtime = 'edge';

type OrderRow = {
  id: string; status: string; total_cents: number; created_at: string; items_json: string;
  customer_name: string; customer_phone: string; customer_email: string; postal_code: string; street: string;
  address_number: string; neighborhood: string; complement: string; address_reference: string;
};

/** The signed-in customer, their orders and the address of their latest order. */
export async function GET(request: Request) {
  if (!env.DB) return json({account: null});
  const account = await currentAccount(env.DB, request);
  if (!account) return json({account: null});
  await releaseExpiredWhatsAppOrders(env.DB);
  const rows = await env.DB.prepare(`SELECT id,status,total_cents,created_at,items_json,customer_name,customer_phone,customer_email,
    postal_code,street,address_number,neighborhood,complement,address_reference
    FROM orders WHERE account_id=? ORDER BY created_at DESC LIMIT 50`).bind(account.id).all<OrderRow>();
  const orders = rows.results.map(row => {
    let items: {name?: string; quantity: number; size: string; color: string; unitCents?: number}[] = [];
    try { items = JSON.parse(row.items_json); } catch {}
    return {id: row.id, status: row.status, totalCents: row.total_cents, createdAt: row.created_at, items};
  });
  const last = rows.results[0];
  const profile = last ? {
    name: last.customer_name, phone: last.customer_phone, email: last.customer_email,
    cep: last.postal_code.length === 8 ? last.postal_code.slice(0, 5) + '-' + last.postal_code.slice(5) : last.postal_code,
    street: last.street, number: last.address_number, neighborhood: last.neighborhood,
    complement: last.complement, reference: last.address_reference,
  } : null;
  return json({account: {name: account.name, phone: account.phone}, orders, profile});
}

/** Signs out. */
export async function DELETE(request: Request) {
  if (!env.DB) return json({ok: true});
  return json({ok: true}, 200, await endSession(env.DB, request));
}
