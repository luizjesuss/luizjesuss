import {env} from 'cloudflare:workers';
export const runtime='edge';
export async function GET(_request:Request,context:{params:Promise<{key:string}>}){
  const {key}=await context.params;
  if(!env.BUCKET||!checkedKey(key))return new Response('Imagem não encontrada.',{status:404});
  const image=await env.BUCKET.get(`products/${key}`);
  if(!image)return new Response('Imagem não encontrada.',{status:404});
  const type=image.httpMetadata?.contentType||'application/octet-stream';
  return new Response(image.body,{headers:{'content-type':type,'content-length':String(image.size),
    'cache-control':'public,max-age=31536000,immutable','x-content-type-options':'nosniff'}});
}
function checkedKey(key:string){return /^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(key)}
