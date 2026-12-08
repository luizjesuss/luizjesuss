type ReservedItem = {id:number;size:string;color:string;quantity:number};

export async function cancelWhatsAppOrder(db:D1Database,id:string,status:'cancelado'|'expirado') {
  const order=await db.prepare("SELECT status,reserved_items_json FROM orders WHERE id=? AND payment_method='whatsapp'")
    .bind(id).first<{status:string;reserved_items_json:string}>();
  if (!order || order.status==='cancelado' || order.status==='expirado' || order.status==='concluido') return false;
  if (status==='expirado' && order.status!=='aguardando_confirmacao') return false;
  if (status==='cancelado' && !['aguardando_confirmacao','em_separacao'].includes(order.status)) return false;
  const allowed=status==='expirado'?"status='aguardando_confirmacao'":"status IN ('aguardando_confirmacao','em_separacao')";
  let reserved:ReservedItem[]=[];
  try {reserved=JSON.parse(order.reserved_items_json) as ReservedItem[];} catch {return false;}
  const statements=reserved.map(item=>db.prepare(
    `UPDATE inventory SET quantity=quantity+? WHERE product_id=? AND size=? AND color=? AND EXISTS(SELECT 1 FROM orders WHERE id=? AND ${allowed})`
  ).bind(item.quantity,item.id,item.size,item.color,id));
  statements.push(db.prepare(`UPDATE orders SET status=? WHERE id=? AND payment_method='whatsapp' AND ${allowed}`)
    .bind(status,id));
  const result=await db.batch(statements);
  return Boolean(result.at(-1)?.meta.changes);
}

export async function releaseExpiredWhatsAppOrders(db:D1Database,targetId?:string):Promise<void>{
  const rows=targetId
    ?await db.prepare("SELECT id FROM orders WHERE id=? AND payment_method='whatsapp' AND status='aguardando_confirmacao' AND expires_at_ms < ?")
      .bind(targetId,Date.now()).all<{id:string}>()
    :await db.prepare("SELECT id FROM orders WHERE payment_method='whatsapp' AND status='aguardando_confirmacao' AND expires_at_ms < ? LIMIT 20")
      .bind(Date.now()).all<{id:string}>();
  for (const row of rows.results) await cancelWhatsAppOrder(db,row.id,'expirado');
}
