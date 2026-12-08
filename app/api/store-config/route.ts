import {env} from 'cloudflare:workers';
export const runtime='edge';
export async function GET(){const ready=Boolean(env.ONLINE_PAYMENTS_ENABLED==='true'&&env.MERCADO_PAGO_ACCESS_TOKEN&&env.MERCADO_PAGO_PUBLIC_KEY&&env.DB);return Response.json({mercadoPagoReady:ready,mercadoPagoPublicKey:ready?env.MERCADO_PAGO_PUBLIC_KEY:null,ordersReady:Boolean(env.DB)},{headers:{'cache-control':'no-store'}})}
