import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../../acli-fit/dist/app.js', import.meta.url), 'utf8');
const block = source.slice(0, source.indexOf('\nconst labels ='));
const products = vm.runInNewContext(`${block}\nproducts`);
const additions = [
  {id:26,name:'Conjunto canelado azul',price:129.90,category:'conjuntos',detail:'Top com bojo, short com bolsos laterais, gramatura 310 e zero transparência.',sizes:'M',colors:'Azul',stock:'Quantidade não informada.',photo:'/images/novembro/WhatsApp Image 2026-11-26 at 19.59.53.jpeg'},
  {id:27,name:'Conjunto canelado com bolsos',price:129.90,category:'conjuntos',detail:'Top com bojo removível e bolso nas costas; short com dois bolsos laterais. Gramatura 310 e zero transparência.',sizes:'M e G',colors:'Preto: M e G. Vinho: M.',stock:'Quantidade não informada.',photo:'/images/novembro/WhatsApp Image 2026-11-26 at 20.09.57.jpeg'},
  {id:28,name:'Conjunto legging e top com friso',price:159.99,category:'conjuntos',detail:'Poliamida gramatura 310, top com bojo removível e acabamento com friso.',sizes:'G confirmado',colors:'Preto e marrom café na imagem; confirmar disponibilidade.',stock:'Quantidade não confirmada.',photo:'/images/novembro/WhatsApp Image 2026-11-26 at 20.21.51.jpeg'},
  {id:29,name:'Legging canelada premium',price:89.99,category:'leggings',detail:'Legging canelada premium. A distribuição entre P/M e G/GG ainda será confirmada.',sizes:'P/M e G/GG agrupados',colors:'Preto, marrom, cinza, azul marinho e azul bebê conforme grupo.',stock:'G/GG: preto 2, marrom 1, cinza 1. P/M: azul marinho 1, azul bebê 1, preto 3.',photo:'/images/novembro/WhatsApp Image 2026-11-26 at 20.28.03.jpeg'},
  {id:30,name:'Conjunto poliamida de cós alto',price:129.90,category:'conjuntos',detail:'Top com bolso nas costas, short de cós alto e dois bolsos laterais. Gramatura 320 e zero transparência.',sizes:'M',colors:'Marrom e vermelho',stock:'Quantidade não informada.',photo:'/images/novembro/WhatsApp Image 2026-11-26 at 20.36.08.jpeg'},
];
for (const product of products) {
  const number = String(product.id).padStart(2, '0');
  const triptych = true;
  product.image = triptych ? `/images/produto-${number}-triptico.webp` : `/images/produto-${number}-studio.png`;
  delete product.gallery;
  delete product.photo;
}
for (const product of additions) {
  product.image = `/images/produto-${product.id}-triptico.webp`;
  delete product.photo;
}
fs.mkdirSync(new URL('../lib/', import.meta.url), {recursive:true});
fs.writeFileSync(new URL('../lib/products.json', import.meta.url), JSON.stringify([...products,...additions],null,2));
