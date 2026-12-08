import {env} from 'cloudflare:workers';
import {releaseAbandonedCheckouts} from '../../../lib/server/mercado-pago';
import {releaseExpiredWhatsAppOrders} from '../../../lib/server/whatsapp-order';
export const runtime='edge';
export async function GET(){if(!env.DB)return Response.json([]);await Promise.all([releaseAbandonedCheckouts(env.DB),releaseExpiredWhatsAppOrders(env.DB)]);const rows=await env.DB.prepare('SELECT product_id,size,color,quantity FROM inventory').all();return Response.json(rows.results,{headers:{'cache-control':'no-store'}})}
