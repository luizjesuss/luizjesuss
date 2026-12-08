import {env} from 'cloudflare:workers';
import {applyPaymentResult,fetchMercadoPagoPayment} from '../../../../lib/server/mercado-pago';
export const runtime='edge';

async function processPayment(paymentId:string){
  if(!env.DB||!env.MERCADO_PAGO_ACCESS_TOKEN||!/^[0-9]{1,30}$/.test(paymentId))return;
  const payment=await fetchMercadoPagoPayment(env.MERCADO_PAGO_ACCESS_TOKEN,paymentId);
  if(payment)await applyPaymentResult(env.DB,payment);
}

export async function POST(request:Request){
  try{const url=new URL(request.url);const body=await request.json() as {type?:string;data?:{id?:string|number}};if((body.type==='payment'||url.searchParams.get('type')==='payment')&&body.data?.id)await processPayment(String(body.data.id));}catch{}
  return Response.json({received:true});
}
export async function GET(request:Request){
  try{const url=new URL(request.url);if(url.searchParams.get('type')==='payment'&&url.searchParams.get('data.id'))await processPayment(url.searchParams.get('data.id')!);}catch{}
  return Response.json({received:true});
}
