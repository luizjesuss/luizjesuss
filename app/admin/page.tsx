'use client';
/* eslint-disable @next/next/no-img-element -- Catalog previews can be same-origin uploads or external URLs. */

import {useState, type FormEvent} from 'react';
import {validProductVariant} from '../../lib/catalog';
import {paymentLabels, type PaymentPreference} from '../../lib/order-message';
import ProductEditor from './ProductEditor';
import CustomerEditor from './CustomerEditor';
import {
  type AdminData, type ManagedProduct, type Order, type OrderStatus, type Tab,
  addressText, canEditOrderStatus, displayStatus, formatDate, money, nextOrderStatuses, orderItems, phoneLink,
  productStock, statusLabels, statusOptions,
} from './admin-model';
import './admin.css';

export default function Admin() {
  const [secret, setSecret] = useState('');
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<Tab>('pedidos');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('aguardando_confirmacao');
  const [productEditorId, setProductEditorId] = useState<number | 'new' | null>(null);
  const [customerEditorPhone, setCustomerEditorPhone] = useState<string | 'new' | null>(null);
  const [productId, setProductId] = useState(29);
  const [size, setSize] = useState('P/M');
  const [color, setColor] = useState('Preto');
  const [quantity, setQuantity] = useState(0);
  const [stockQuery, setStockQuery] = useState('');

  async function load(accessKey = secret, successMessage = '') {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/admin', {headers: {authorization: `Bearer ${accessKey}`}, cache: 'no-store'});
      const result = await response.json() as AdminData & {error?: string};
      if (!response.ok) throw new Error(result.error || 'Não foi possível carregar o painel.');
      setData({...result, customers: result.customers || [], products: result.products || []});
      setNotice(successMessage);
    } catch (cause) {setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o painel.')}
    finally {setBusy(false)}
  }

  async function saveStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin', {
        method: 'POST', headers: {authorization: `Bearer ${secret}`, 'content-type': 'application/json'},
        body: JSON.stringify({productId, size, color, quantity}),
      });
      const result = await response.json() as {error?: string};
      if (!response.ok) throw new Error(result.error || 'Não foi possível salvar o estoque.');
      await load(secret, 'Estoque atualizado.');
    } catch (cause) {setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o estoque.'); setBusy(false)}
  }

  async function saveOrderStatus(order: Order) {
    if (nextStatus === order.status) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH', headers: {authorization: `Bearer ${secret}`, 'content-type': 'application/json'},
        body: JSON.stringify({status: nextStatus}),
      });
      const result = await response.json() as {error?: string};
      if (!response.ok) throw new Error(result.error || 'Não foi possível atualizar o pedido.');
      await load(secret, 'Etapa do pedido atualizada.');
    } catch (cause) {setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar o pedido.'); setBusy(false)}
  }

  async function markLegacyCashPaid(order: Order) {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH', headers: {authorization: `Bearer ${secret}`, 'content-type': 'application/json'},
        body: JSON.stringify({action: 'mark_cash_paid'}),
      });
      const result = await response.json() as {error?: string};
      if (!response.ok) throw new Error(result.error || 'Não foi possível confirmar o recebimento.');
      await load(secret, 'Recebimento confirmado.');
    } catch (cause) {setError(cause instanceof Error ? cause.message : 'Não foi possível confirmar o recebimento.'); setBusy(false)}
  }

  const orders = data?.orders || [];
  const customers = data?.customers || [];
  const inventory = data?.inventory || [];
  const products = data?.products || [];
  const waitlist = data?.waitlist || [];
  const pending = orders.filter(order => order.status === 'aguardando_confirmacao').length;
  const active = orders.filter(order => ['em_separacao', 'enviado'].includes(order.status)).length;
  const selectedOrder = orders.find(order => order.id === selectedOrderId) || null;
  const selectedProduct = typeof productEditorId === 'number' ? products.find(product => product.id === productEditorId) || null : null;
  const selectedCustomer = customerEditorPhone && customerEditorPhone !== 'new' ? customers.find(customer => customer.phone === customerEditorPhone) || null : null;
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
  const filteredOrders = orders.filter(order => (statusFilter === 'todos' || order.status === statusFilter) && (!normalizedQuery || [order.id, order.customer_name, order.customer_phone, order.customer_email].some(value => value.toLocaleLowerCase('pt-BR').includes(normalizedQuery))));
  const filteredCustomers = customers.filter(customer => !normalizedQuery || [customer.name, customer.phone, customer.email].some(value => value.toLocaleLowerCase('pt-BR').includes(normalizedQuery)));
  const filteredProducts = products.filter(product => !normalizedQuery || [product.name, product.category, String(product.id)].some(value => value.toLocaleLowerCase('pt-BR').includes(normalizedQuery)));
  const stockRows = inventory.filter(row => !stockQuery || `${products.find(product => product.id === row.product_id)?.name || ''} ${row.size} ${row.color}`.toLocaleLowerCase('pt-BR').includes(stockQuery.toLocaleLowerCase('pt-BR')));
  const stockProduct = products.find(product => product.id === productId);
  const sizes = stockProduct?.options.sizes || [];
  const colors = (stockProduct?.options.colors || []).filter(option => !!stockProduct && validProductVariant(stockProduct, size, option));
  const currentQuantity = inventory.find(row => row.product_id === productId && row.size === size && row.color === color)?.quantity;

  function pickVariant(id: number, nextSize?: string, nextColor?: string) {
    const product = products.find(item => item.id === id);
    if (!product) return;
    const chosenSize = nextSize && product.options.sizes.includes(nextSize) ? nextSize : product.options.sizes[0];
    const availableColors = product.options.colors.filter(option => validProductVariant(product, chosenSize, option));
    const chosenColor = nextColor && availableColors.includes(nextColor) ? nextColor : availableColors[0];
    setProductId(id); setSize(chosenSize); setColor(chosenColor);
    setQuantity(inventory.find(row => row.product_id === id && row.size === chosenSize && row.color === chosenColor)?.quantity ?? 0);
  }

  function openOrder(order: Order) {
    setSelectedOrderId(order.id);
    setNextStatus(statusOptions.includes(order.status as OrderStatus) ? order.status as OrderStatus : 'aguardando_confirmacao');
  }

  async function afterProductSave(product: ManagedProduct) {await load(secret, 'Produto salvo.'); setProductEditorId(product.id)}
  async function afterCustomerSave(phone: string) {await load(secret, 'Cadastro salvo.'); setCustomerEditorPhone(phone)}

  return <main className="admin-page admin-v2">
    <header className="admin-topbar"><a className="brand" href="/"><span>Acli</span><strong>FIT</strong></a><div><span>Painel da loja</span>{data && <button type="button" onClick={() => {setData(null); setSecret(''); setSelectedOrderId(null)}}>Sair</button>}</div></header>
    {!data ? <section className="admin-access"><div className="admin-access-card"><span className="eyebrow">Acesso da loja</span><h1>Organize suas vendas em um só lugar.</h1><p>Consulte pedidos e endereços de entrega, acompanhe clientes e mantenha o catálogo e o estoque atualizados.</p><label htmlFor="admin-secret">Código de acesso</label><input id="admin-secret" type="password" autoComplete="current-password" value={secret} onChange={event => setSecret(event.target.value)} onKeyDown={event => {if (event.key === 'Enter') void load()}} placeholder="Digite o código da loja"/><button type="button" className="primary-button" disabled={busy || !secret} onClick={() => void load()}>{busy ? 'Entrando…' : 'Entrar no painel'} <span>→</span></button>{error && <p className="form-error" role="alert">{error}</p>}</div></section> : <div className="admin-workspace">
      <div className="admin-intro"><div><span className="eyebrow">Gestão Acli Fit</span><h1>Visão da loja</h1><p>Acompanhe cada compra desde o pedido até a entrega.</p></div><button type="button" className="admin-refresh" disabled={busy} onClick={() => void load()}>{busy ? 'Atualizando…' : '↻ Atualizar dados'}</button></div>
      <div className="admin-overview" aria-label="Resumo da loja"><div><span>Pedidos para confirmar</span><strong>{pending}</strong><small>Atenda primeiro estes pedidos</small></div><div><span>Em andamento</span><strong>{active}</strong><small>Separação ou entrega</small></div><div><span>Clientes</span><strong>{customers.length}</strong><small>Cadastros na loja</small></div><div><span>Variações em estoque</span><strong>{inventory.filter(row => row.quantity > 0).length}</strong><small>{inventory.filter(row => row.quantity > 0 && row.quantity <= 2).length} com até 2 unidades</small></div></div>
      <nav className="admin-tabs" aria-label="Áreas do painel">{([['pedidos', 'Pedidos', orders.length], ['clientes', 'Clientes', customers.length], ['estoque', 'Estoque', inventory.length], ['catalogo', 'Catálogo', products.length], ['espera', 'Lista de espera', waitlist.length]] as const).map(([value, label, count]) => <button key={value} type="button" className={tab === value ? 'active' : ''} onClick={() => {setTab(value); setQuery('')}}>{label}<span>{count}</span></button>)}</nav>
      {notice && <p className="admin-notice" role="status">{notice}</p>}{error && <p className="form-error" role="alert">{error}</p>}

      {tab === 'pedidos' && <section className="admin-section"><div className="admin-section-head"><div><h2>Pedidos</h2><p>Veja o endereço e avance a etapa conforme a venda for atendida.</p></div><span>{filteredOrders.length} encontrados</span></div><div className="admin-toolbar"><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por cliente, telefone ou pedido" aria-label="Buscar pedidos"/><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Filtrar etapa"><option value="todos">Todas as etapas</option>{statusOptions.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}<option value="expirado">Expirado</option></select></div>{filteredOrders.length === 0 ? <div className="admin-empty">Nenhum pedido encontrado.</div> : <div className="admin-order-list">{filteredOrders.map(order => <button type="button" key={order.id} className="admin-order-row" onClick={() => openOrder(order)}><span className="admin-row-main"><strong>{order.customer_name}</strong><small>#{order.id.slice(0, 8).toUpperCase()} · {formatDate(order.created_at)}</small></span><span className="admin-row-address">{order.neighborhood}, Manaus<br/><small>{orderItems(order).reduce((sum, item) => sum + item.quantity, 0)} peça(s)</small></span><strong className="admin-row-price">{money(order.total_cents)}</strong><span className={`admin-status status-${order.status}`}>{displayStatus(order.status)}</span><span className="admin-row-arrow" aria-hidden="true">→</span></button>)}</div>}</section>}

      {tab === 'clientes' && <section className="admin-section"><div className="admin-section-head"><div><h2>Cadastro de clientes</h2><p>Cadastre clientes, atualize endereços e guarde anotações para o atendimento.</p></div><button type="button" className="admin-outline-button" onClick={() => setCustomerEditorPhone('new')}>+ Novo cliente</button></div><div className="admin-toolbar"><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por nome, telefone ou e-mail" aria-label="Buscar clientes"/></div><div className="admin-content-grid"><div>{filteredCustomers.length === 0 ? <div className="admin-empty">Nenhum cliente encontrado.</div> : <div className="admin-customer-list">{filteredCustomers.map(customer => <button type="button" key={customer.phone} className={`admin-customer-card ${customerEditorPhone === customer.phone ? 'selected' : ''}`} onClick={() => setCustomerEditorPhone(customer.phone)}><span className="admin-customer-avatar" aria-hidden="true">{customer.name.trim().charAt(0).toUpperCase()}</span><span><strong>{customer.name}</strong><small>{customer.phone} · {customer.email || 'Sem e-mail'}</small><small>{customer.neighborhood ? `${customer.neighborhood}, Manaus` : 'Endereço não informado'}</small></span><span className="admin-customer-metrics"><strong>{customer.orderCount} pedido(s)</strong><small>Valor dos pedidos: {money(customer.totalCents)}</small></span></button>)}</div>}</div><div className="admin-side-editor">{customerEditorPhone ? <CustomerEditor key={customerEditorPhone} customer={selectedCustomer} secret={secret} onSaved={afterCustomerSave}/> : <div className="admin-empty">Selecione um cliente para ver e editar o cadastro.</div>}</div></div></section>}

      {tab === 'estoque' && <div className="admin-content-grid admin-stock-grid"><section className="admin-section" id="admin-stock-form"><div className="admin-section-head"><div><h2>Atualizar estoque</h2><p>Cadastre a quantidade por peça, tamanho e cor. Zero deixa a opção indisponível.</p></div></div><form className="admin-stock-form" onSubmit={event => void saveStock(event)}><label>Peça<select value={stockProduct ? productId : ''} onChange={event => pickVariant(Number(event.target.value))}>{!stockProduct && <option value="">Escolha uma peça</option>}{products.map(product => <option key={product.id} value={product.id}>#{product.id} · {product.name}</option>)}</select></label><div className="admin-two-fields"><label>Tamanho<select value={size} onChange={event => pickVariant(productId, event.target.value)}>{sizes.map(option => <option key={option}>{option}</option>)}</select></label><label>Cor<select value={color} onChange={event => pickVariant(productId, size, event.target.value)}>{colors.map(option => <option key={option}>{option}</option>)}</select></label></div><label>Unidades disponíveis agora<input type="number" min="0" max="1000" required value={quantity} onChange={event => setQuantity(Number(event.target.value))}/></label><p className="admin-stock-current">Quantidade atual: <strong>{currentQuantity === undefined ? 'não cadastrada' : currentQuantity}</strong></p><button className="primary-button" disabled={busy || !stockProduct} type="submit">{busy ? 'Salvando…' : 'Salvar quantidade'} <span>→</span></button></form></section><section className="admin-section"><div className="admin-section-head"><div><h2>Quantidades cadastradas</h2><p>Clique em uma variação para ajustar.</p></div><span>{stockRows.length} variações</span></div><div className="admin-toolbar"><input type="search" value={stockQuery} onChange={event => setStockQuery(event.target.value)} placeholder="Buscar peça, tamanho ou cor" aria-label="Buscar estoque"/></div>{stockRows.length === 0 ? <div className="admin-empty">Nenhuma quantidade cadastrada para esta busca.</div> : <div className="admin-inventory-list">{stockRows.map(row => <button type="button" key={`${row.product_id}-${row.size}-${row.color}`} onClick={() => pickVariant(row.product_id, row.size, row.color)}><span><strong>{products.find(product => product.id === row.product_id)?.name || `Produto #${row.product_id}`}</strong><small>{row.size} · {row.color}</small></span><span className={`admin-qty ${row.quantity <= 2 ? 'low' : ''}`}>{row.quantity}</span></button>)}</div>}</section></div>}

      {tab === 'catalogo' && <section className="admin-section"><div className="admin-section-head"><div><h2>Catálogo da loja</h2><p>Cadastre peças, edite preços e fotos e controle quais aparecem na loja.</p></div><button type="button" className="admin-outline-button" onClick={() => setProductEditorId('new')}>+ Nova peça</button></div><div className="admin-toolbar"><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar peça ou categoria" aria-label="Buscar produtos"/></div><div className="admin-content-grid"><div className="admin-catalog-list">{filteredProducts.map(product => {const stock = productStock(product, inventory); return <button type="button" key={product.id} className={`admin-product-row ${productEditorId === product.id ? 'selected' : ''}`} onClick={() => setProductEditorId(product.id)}><img src={product.image} alt={product.name}/><span><strong>{product.name}</strong><small>#{product.id} · {product.category} · {money(Math.round(product.price * 100))}</small><small>{stock.units > 0 ? `${stock.units} unidade(s) em ${stock.variants} variação(ões)` : 'Sem quantidade cadastrada'} · {product.active ? 'Publicado' : 'Oculto'}</small></span><span aria-hidden="true">→</span></button>})}</div><div className="admin-side-editor">{productEditorId !== null ? <ProductEditor key={productEditorId} product={selectedProduct} secret={secret} onSaved={afterProductSave}/> : <div className="admin-empty">Selecione uma peça ou cadastre um novo produto.</div>}</div></div></section>}

      {tab === 'espera' && <section className="admin-section"><div className="admin-section-head"><div><h2>Lista de espera</h2><p>Pessoas que pediram aviso quando uma variação voltar.</p></div><span>{waitlist.length} pessoas</span></div>{waitlist.length === 0 ? <div className="admin-empty">Nenhuma pessoa na lista de espera.</div> : <div className="admin-wait-list">{waitlist.map(entry => <article key={entry.id}><div><strong>{products.find(product => product.id === entry.product_id)?.name || `Produto #${entry.product_id}`}</strong><small>{entry.size} · {entry.color} · {formatDate(entry.created_at)}</small></div><a href={phoneLink(entry.customer_phone)} target="_blank" rel="noopener noreferrer">Falar com {entry.customer_phone} ↗</a></article>)}</div>}</section>}
    </div>}

    {selectedOrder && <div className="admin-detail-overlay" role="presentation" onMouseDown={event => {if (event.target === event.currentTarget) setSelectedOrderId(null)}}><aside className="admin-detail" role="dialog" aria-modal="true" aria-label={`Pedido de ${selectedOrder.customer_name}`}><div className="admin-detail-top"><span>Pedido #{selectedOrder.id.slice(0, 8).toUpperCase()}</span><button type="button" aria-label="Fechar detalhes" onClick={() => setSelectedOrderId(null)}>×</button></div><div className="admin-detail-content"><span className={`admin-status status-${selectedOrder.status}`}>{displayStatus(selectedOrder.status)}</span><h2>{selectedOrder.customer_name}</h2><p className="admin-detail-date">Feito em {formatDate(selectedOrder.created_at)} · {selectedOrder.id}</p><h3>Itens do pedido</h3><ul className="admin-detail-items">{orderItems(selectedOrder).map((item, index) => <li key={index}><span><strong>{item.quantity}× {item.name}</strong><small>{item.size} · {item.color}</small></span>{(item.unitCents ?? item.priceCents) != null && <b>{money((item.unitCents ?? item.priceCents ?? 0) * item.quantity)}</b>}</li>)}</ul><div className="admin-detail-totals"><span>Peças <b>{money(selectedOrder.subtotal_cents)}</b></span><span>Entrega <b>{money(selectedOrder.delivery_cents)}</b></span><strong>Total <b>{money(selectedOrder.total_cents)}</b></strong></div><h3>Dados do cliente</h3><div className="admin-detail-info"><span>Telefone <a href={phoneLink(selectedOrder.customer_phone)} target="_blank" rel="noopener noreferrer">{selectedOrder.customer_phone} ↗</a></span><span>E-mail <b>{selectedOrder.customer_email || 'Não informado'}</b></span></div><h3>Endereço de entrega</h3><address>{addressText(selectedOrder)}</address><button type="button" className="admin-text-button" onClick={() => void navigator.clipboard.writeText(addressText(selectedOrder)).then(() => setNotice('Endereço copiado.')).catch(() => setError('Não foi possível copiar o endereço.'))}>Copiar endereço</button><h3>Atendimento</h3>{selectedOrder.payment_method === 'whatsapp' && <p className="admin-detail-help">Preferência de pagamento: {paymentLabels[(selectedOrder.payment_preference || 'combinar') as PaymentPreference]}. Nenhum pagamento foi feito no site.</p>}<p className="admin-detail-help">{selectedOrder.payment_method==='whatsapp' ? 'Pagamento combinado diretamente com a vendedora. Atualize a etapa quando separar ou entregar o pedido.' : 'Este pedido foi registrado no fluxo de pagamento anterior.'}</p>{selectedOrder.payment_method==='dinheiro' && selectedOrder.status==='aguardando_dinheiro' && <button type={'button'} className={'admin-confirm'} disabled={busy} onClick={() => void markLegacyCashPaid(selectedOrder)}>{busy ? 'Salvando…' : 'Confirmar dinheiro recebido'}</button>}{canEditOrderStatus(selectedOrder.status) ? <div className="admin-status-edit"><label>Etapa do pedido<select value={nextStatus} onChange={event => setNextStatus(event.target.value as OrderStatus)}>{nextOrderStatuses(selectedOrder.status).map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label><button type="button" className="primary-button" disabled={busy || nextStatus === selectedOrder.status} onClick={() => void saveOrderStatus(selectedOrder)}>{busy ? 'Salvando…' : 'Salvar etapa'}</button></div> : <p className="admin-detail-help">Este pedido é somente leitura. Situação atual: {displayStatus(selectedOrder.status)}.</p>}{error && <p className={'form-error'} role={'alert'}>{error}</p>}</div></aside></div>}
  </main>;
}


