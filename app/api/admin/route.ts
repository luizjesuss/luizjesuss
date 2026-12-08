import {env} from 'cloudflare:workers';
import {authorized} from '../../../lib/server/admin-auth';
import {getCatalog,getProduct,validProductVariant} from '../../../lib/server/products';
import {releaseAbandonedCheckouts} from '../../../lib/server/mercado-pago';
import {releaseExpiredWhatsAppOrders} from '../../../lib/server/whatsapp-order';

export const runtime='edge';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});

export async function GET(request:Request){
  if(!authorized(request))return reply({error:'Acesso não autorizado.'},401);
  if(!env.DB)return reply({error:'Banco indisponível.'},503);
  await Promise.all([releaseAbandonedCheckouts(env.DB),releaseExpiredWhatsAppOrders(env.DB)]);
  const [orders,inventory,waitlist,customers,products]=await Promise.all([
    env.DB.prepare(`SELECT id,created_at,customer_name,customer_phone,customer_email,postal_code,street,
      address_number,neighborhood,complement,address_reference,items_json,subtotal_cents,delivery_cents,
      total_cents,payment_method,payment_preference,status,expires_at_ms FROM orders ORDER BY created_at DESC LIMIT 200`).all(),
    env.DB.prepare('SELECT product_id,size,color,quantity FROM inventory ORDER BY product_id,size,color').all(),
    env.DB.prepare('SELECT id,created_at,product_id,size,color,customer_phone FROM waitlist ORDER BY created_at DESC LIMIT 100').all(),
    env.DB.prepare(`SELECT c.phone,c.name,c.email,c.postal_code,c.street,c.address_number,c.neighborhood,
      c.complement,c.address_reference,c.notes,c.created_at,c.updated_at,
      COALESCE(s.order_count,0) AS orderCount,s.last_order_at AS lastOrderAt,
      COALESCE(s.total_cents,0) AS totalCents
      FROM customers c LEFT JOIN (
        SELECT customer_phone_normalized,COUNT(*) AS order_count,MAX(created_at) AS last_order_at,
        SUM(CASE WHEN status='cancelado' OR status='expirado' THEN 0 ELSE total_cents END) AS total_cents
        FROM orders GROUP BY customer_phone_normalized
      ) s ON s.customer_phone_normalized=c.phone ORDER BY c.updated_at DESC LIMIT 500`).all(),
    getCatalog(env.DB,true),
  ]);
  return reply({orders:orders.results,inventory:inventory.results,waitlist:waitlist.results,customers:customers.results,products});
}

export async function POST(request:Request){
  if(!authorized(request))return reply({error:'Acesso não autorizado.'},401);
  if(!env.DB)return reply({error:'Banco indisponível.'},503);
  let input:{productId?:number;size?:string;color?:string;quantity?:number};
  try{input=await request.json() as typeof input}catch{return reply({error:'Solicitação inválida.'},400)}
  const product=Number.isInteger(input.productId)?await getProduct(env.DB,input.productId!):null;
  if(!product||!await validProductVariant(env.DB,product,input.size||'',input.color||'',false)||
    !Number.isInteger(input.quantity)||input.quantity!<0||input.quantity!>1000)
    return reply({error:'Revise produto, tamanho, cor e quantidade.'},400);
  await env.DB.prepare(`INSERT INTO inventory(product_id,size,color,quantity) VALUES(?,?,?,?)
    ON CONFLICT(product_id,size,color) DO UPDATE SET quantity=excluded.quantity`)
    .bind(input.productId,input.size,input.color,input.quantity).run();
  return reply({saved:true});
}
