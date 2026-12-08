export type PaymentResult = {
  id?: number | string;
  status?: string;
  status_detail?: string;
  three_ds_info?: { external_resource_url?: string; creq?: string };
  external_reference?: string;
  transaction_amount?: number;
  point_of_interaction?: {
    transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string };
  };
};

type PaymentOrder = {
  id: string;
  status: string;
  payment_method: string;
  payment_id: string | null;
  total_cents: number;
  items_json: string;
};

export async function fetchMercadoPagoPayment(token: string, paymentId: string): Promise<PaymentResult | null> {
  if (!/^\d{1,30}$/.test(paymentId)) return null;
  const response = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  return response.json() as Promise<PaymentResult>;
}

export async function applyPaymentResult(db: D1Database, payment: PaymentResult): Promise<string | null> {
  const paymentId = String(payment.id ?? '');
  const orderId = payment.external_reference;
  if (!/^\d{1,30}$/.test(paymentId) || !orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const order = await db.prepare('SELECT id,status,payment_method,payment_id,total_cents,items_json FROM orders WHERE id=?')
    .bind(orderId).first<PaymentOrder>();
  if (!order || order.payment_method !== 'mercado_pago' ||
      Math.round((payment.transaction_amount ?? 0) * 100) !== order.total_cents ||
      (order.payment_id && order.payment_id !== paymentId)) return null;

  if (payment.status === 'approved') {
    await db.prepare("UPDATE orders SET status='pago',payment_id=?,payment_status_detail=?,pix_qr_code=NULL,pix_qr_code_base64=NULL,pix_ticket_url=NULL,three_ds_url=NULL,three_ds_creq=NULL WHERE id=? AND status='aguardando_pagamento'")
      .bind(paymentId, payment.status_detail ?? null, orderId).run();
  } else if (['rejected', 'cancelled'].includes(payment.status ?? '') && order.status === 'aguardando_pagamento') {
    const items = JSON.parse(order.items_json) as { id: number; size: string; color: string; quantity: number }[];
    // D1 batch is atomic: duplicate notifications see the changed order status and cannot release stock twice.
    await db.batch([
      ...items.map(item => db.prepare(
        "UPDATE inventory SET quantity=quantity+? WHERE product_id=? AND size=? AND color=? AND EXISTS(SELECT 1 FROM orders WHERE id=? AND status='aguardando_pagamento')"
      ).bind(item.quantity, item.id, item.size, item.color, orderId)),
      db.prepare("UPDATE orders SET status='pagamento_recusado',payment_id=?,payment_status_detail=?,pix_qr_code=NULL,pix_qr_code_base64=NULL,pix_ticket_url=NULL,three_ds_url=NULL,three_ds_creq=NULL WHERE id=? AND status='aguardando_pagamento'")
        .bind(paymentId, payment.status_detail ?? null, orderId),
    ]);
  } else if (['pending', 'in_process', 'authorized'].includes(payment.status ?? '')) {
    const qr = payment.point_of_interaction?.transaction_data;
    const threeDs = payment.three_ds_info;
    await db.prepare("UPDATE orders SET payment_id=?,payment_status_detail=?,pix_qr_code=COALESCE(?,pix_qr_code),pix_qr_code_base64=COALESCE(?,pix_qr_code_base64),pix_ticket_url=COALESCE(?,pix_ticket_url),three_ds_url=COALESCE(?,three_ds_url),three_ds_creq=COALESCE(?,three_ds_creq) WHERE id=? AND status='aguardando_pagamento' AND (payment_id IS NULL OR payment_id=?)")
      .bind(paymentId, payment.status_detail ?? null, qr?.qr_code ?? null, qr?.qr_code_base64 ?? null, qr?.ticket_url ?? null, threeDs?.external_resource_url ?? null, threeDs?.creq ?? null, orderId, paymentId).run();
  }
  const current = await db.prepare('SELECT status FROM orders WHERE id=?').bind(orderId).first<{ status: string }>();
  return current?.status ?? null;
}

export async function releaseUnpaidOrder(db: D1Database, orderId: string, status: string): Promise<void> {
  const order = await db.prepare("SELECT items_json FROM orders WHERE id=? AND status='aguardando_pagamento'")
    .bind(orderId).first<{ items_json: string }>();
  if (!order) return;
  const items = JSON.parse(order.items_json) as { id: number; size: string; color: string; quantity: number }[];
  await db.batch([
    ...items.map(item => db.prepare(
      "UPDATE inventory SET quantity=quantity+? WHERE product_id=? AND size=? AND color=? AND EXISTS(SELECT 1 FROM orders WHERE id=? AND status='aguardando_pagamento')"
    ).bind(item.quantity, item.id, item.size, item.color, orderId)),
    db.prepare("UPDATE orders SET status=?,pix_qr_code=NULL,pix_qr_code_base64=NULL,pix_ticket_url=NULL,three_ds_url=NULL,three_ds_creq=NULL WHERE id=? AND status='aguardando_pagamento'").bind(status, orderId),
  ]);
}

export async function releaseAbandonedCheckouts(db: D1Database): Promise<void> {
  // A checkout without a payment attempt cannot have charged the buyer.
  const rows = await db.prepare(
    "SELECT id FROM orders WHERE status='aguardando_pagamento' AND payment_attempt_key IS NULL AND expires_at_ms < ? LIMIT 20"
  ).bind(Date.now()).all<{ id: string }>();
  for (const row of rows.results) await releaseUnpaidOrder(db, row.id, 'expirado');
}
