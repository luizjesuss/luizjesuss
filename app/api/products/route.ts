import {env} from 'cloudflare:workers';
import {getCatalog} from '../../../lib/server/products';
export const runtime='edge';
export async function GET(){
  try{return Response.json({products:await getCatalog(env.DB)},{headers:{'cache-control':'no-store'}})}
  catch{return Response.json({error:'Catálogo indisponível.'},{status:503})}
}
