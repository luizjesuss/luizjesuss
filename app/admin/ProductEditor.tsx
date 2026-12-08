'use client';
/* eslint-disable @next/next/no-img-element -- Seller photos can be same-origin uploads or external URLs. */

import {useState, type FormEvent} from 'react';
import type {ManagedProduct} from './admin-model';

const categories = [
  ['conjuntos', 'Conjuntos'], ['casacos', 'Casacos'], ['macacoes', 'Macacões'],
  ['macaquinhos', 'Macaquinhos'], ['leggings', 'Leggings'], ['shorts', 'Shorts'],
] as const;

type Props = {product: ManagedProduct | null; secret: string; onSaved: (product: ManagedProduct) => Promise<void>};

export default function ProductEditor({product, secret, onSaved}: Props) {
  const [name, setName] = useState(product?.name || '');
  const [price, setPrice] = useState(product?.price?.toFixed(2).replace('.', ',') || '');
  const [category, setCategory] = useState(product?.category || 'conjuntos');
  const [detail, setDetail] = useState(product?.detail || '');
  const [image, setImage] = useState(product?.image || '');
  const [sizes, setSizes] = useState(product?.options.sizes.join(', ') || 'P, M, G');
  const [colors, setColors] = useState(product?.options.colors.join(', ') || 'Preto');
  const [active, setActive] = useState(product?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function uploadPhoto(file: File) {
    setError(''); setNotice(''); setUploading(true);
    try {
      const form = new FormData(); form.set('file', file);
      const response = await fetch('/api/admin/product-image', {method: 'POST', headers: {authorization: `Bearer ${secret}`}, body: form});
      const result = await response.json() as {url?: string; error?: string};
      if (!response.ok || !result.url) throw new Error(result.error || 'Não foi possível enviar a foto.');
      setImage(result.url); setNotice('Foto enviada. Salve a peça para publicar a alteração.');
    } catch (cause) {setError(cause instanceof Error ? cause.message : 'Não foi possível enviar a foto.')}
    finally {setUploading(false)}
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    const numericPrice = Number(price.replace(',', '.'));
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {setError('Informe um preço válido.'); setBusy(false); return}
    const options = {
      sizes: [...new Set(sizes.split(',').map(value => value.trim()).filter(Boolean))],
      colors: [...new Set(colors.split(',').map(value => value.trim()).filter(Boolean))],
    };
    if (!options.sizes.length || !options.colors.length) {setError('Informe ao menos um tamanho e uma cor.'); setBusy(false); return}
    try {
      const response = await fetch(product ? `/api/admin/products/${product.id}` : '/api/admin/products', {
        method: product ? 'PATCH' : 'POST',
        headers: {authorization: `Bearer ${secret}`, 'content-type': 'application/json'},
        body: JSON.stringify({name: name.trim(), price: numericPrice, category, detail: detail.trim(), image: image.trim(), options, active}),
      });
      const result = await response.json() as {product?: ManagedProduct; error?: string};
      if (!response.ok || !result.product) throw new Error(result.error || 'Não foi possível salvar a peça.');
      await onSaved(result.product);
      setNotice(product ? 'Peça atualizada.' : 'Peça cadastrada. Agora registre as quantidades em estoque.');
    } catch (cause) {setError(cause instanceof Error ? cause.message : 'Não foi possível salvar a peça.')}
    finally {setBusy(false)}
  }

  return <form className="admin-product-form" onSubmit={event => void submit(event)}>
    <div className="admin-form-heading"><div><span className="eyebrow">{product ? `Peça #${product.id}` : 'Nova peça'}</span><h3>{product ? 'Editar produto' : 'Cadastrar produto'}</h3></div></div>
    <div className="admin-photo-box">{image ? <img src={image} alt={`Foto de ${name || 'produto'}`}/> : <span>Adicione uma foto da peça</span>}</div>
    <label>Foto do produto<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || busy} onChange={event => {const file = event.target.files?.[0]; if (file) void uploadPhoto(file)}}/><small>Envie uma imagem composta com frente, lado e costas da mesma peça. JPG, PNG ou WebP, até 8 MB.</small></label>
    {uploading && <p className="admin-upload-status" role="status">Enviando foto…</p>}
    <label>Ou use uma URL de imagem<input type="url" value={image.startsWith('/') ? '' : image} onChange={event => setImage(event.target.value)} placeholder="https://..."/><small>Fotos enviadas acima já ficam salvas no site.</small></label>
    <label>Nome da peça<input required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="Ex.: Conjunto fitness canelado"/></label>
    <div className="admin-two-fields"><label>Preço (R$)<input required inputMode="decimal" value={price} onChange={event => setPrice(event.target.value)} placeholder="129,90"/></label><label>Categoria<select value={category} onChange={event => setCategory(event.target.value)}>{categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
    <label>Descrição<textarea required maxLength={1000} rows={4} value={detail} onChange={event => setDetail(event.target.value)} placeholder="Tecido, caimento e características da peça"/></label>
    <div className="admin-two-fields"><label>Tamanhos<input required value={sizes} onChange={event => setSizes(event.target.value)} placeholder="P, M, G"/><small>Separe por vírgula.</small></label><label>Cores<input required value={colors} onChange={event => setColors(event.target.value)} placeholder="Preto, Rosa"/><small>Separe por vírgula.</small></label></div>
    <label className="admin-checkbox"><input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)}/><span>Produto visível na loja</span></label>
    <button type="submit" className="primary-button" disabled={busy || uploading}>{busy ? 'Salvando…' : product ? 'Salvar alterações' : 'Cadastrar peça'} <span>→</span></button>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="admin-notice" role="status">{notice}</p>}
  </form>;
}
