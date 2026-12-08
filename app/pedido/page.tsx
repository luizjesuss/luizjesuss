'use client';

import {useEffect, useState} from 'react';
import {Check, LoaderCircle, MessageCircle, X} from 'lucide-react';
import {money} from '../../lib/catalog';
import {Brand} from '../../components/store/brand';
import {paymentLabels, whatsappOrderIdUrl, whatsappOrderUrl, type PaymentPreference, type Receipt} from '../../lib/order-message';

type Order = {id: string; status: string; total_cents: number; payment_method: string; payment_preference?: PaymentPreference;
  details?: {items: {id: number; name?: string; size: string; color: string; quantity: number; unitCents?: number}[]; address: string} | null};

function statusCopy(status: string) {
  switch (status) {
    case 'aguardando_confirmacao':
    case 'aguardando_vendedora':
    case 'novo':
      return {title: 'Pedido registrado', detail: 'Envie a mensagem pronta à vendedora para que ela confirme suas peças, entrega e pagamento.'};
    case 'confirmado':
      return {title: 'Pedido confirmado', detail: 'A loja confirmou seu pedido. Acompanhe a preparação por aqui.'};
    case 'em_separacao':
    case 'separando':
    case 'em_preparacao':
      return {title: 'Separando suas peças', detail: 'A loja está preparando seu pedido.'};
    case 'enviado':
    case 'em_entrega':
      return {title: 'Pedido a caminho', detail: 'Seu pedido saiu para entrega.'};
    case 'concluido':
    case 'entregue':
      return {title: 'Pedido concluído', detail: 'A loja concluiu seu pedido.'};
    case 'cancelado':
      return {title: 'Pedido cancelado', detail: 'Entre em contato com a loja se precisar de ajuda.'};
    case 'expirado':
      return {title: 'Pedido expirado', detail: 'O prazo de confirmação terminou. Volte à loja para fazer um novo pedido.'};
    case 'pago':
      return {title: 'Pagamento confirmado', detail: 'O pagamento foi confirmado. A loja seguirá com a entrega.'};
    case 'aguardando_dinheiro':
      return {title: 'Pedido registrado', detail: 'O pagamento será combinado com a loja.'};
    case 'aguardando_pagamento':
    case 'pagamento_pendente':
      return {title: 'Aguardando pagamento', detail: 'Este pedido segue o fluxo de pagamento anterior. A loja receberá a confirmação quando o pagamento for aprovado.'};
    case 'pagamento_recusado':
      return {title: 'Pagamento não aprovado', detail: 'Volte à loja para iniciar um novo pedido.'};
    default:
      return {title: 'Acompanhe seu pedido', detail: 'Atualizaremos esta página quando o andamento do pedido mudar.'};
  }
}


const stages = ['Registrado', 'Confirmado', 'Em separação', 'A caminho', 'Entregue'];
function stageOf(status: string) {
  if (['confirmado', 'pago'].includes(status)) return 1;
  if (['em_separacao', 'separando', 'em_preparacao'].includes(status)) return 2;
  if (['enviado', 'em_entrega'].includes(status)) return 3;
  if (['concluido', 'entregue'].includes(status)) return 4;
  return 0;
}

export default function Pedido() {
  const [order, setOrder] = useState<Order | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id');
    if (!id) {
      queueMicrotask(() => setError('Pedido não encontrado.'));
      return;
    }
    queueMicrotask(() => {
      try {
        const saved = sessionStorage.getItem('acli-order-' + id);
        if (saved) setReceipt(JSON.parse(saved) as Receipt);
      } catch {}
    });
    let active = true;
    async function load() {
      try {
        const response = await fetch('/api/orders/' + encodeURIComponent(id as string), {cache: 'no-store'});
        if (!response.ok) throw new Error();
        const row = await response.json() as Order;
        if (active) { setOrder(row); setError(''); }
      } catch {
        if (active) setError('Não foi possível consultar o pedido agora.');
      }
    }
    void load();
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  const copy = order ? statusCopy(order.status) : null;
  const closed = ['cancelado', 'expirado', 'concluido', 'entregue', 'pagamento_recusado'].includes(order?.status || '');
  const canContact = !closed && (order?.payment_method === 'whatsapp' || order?.status === 'pago');
  const done = ['concluido', 'entregue'].includes(order?.status || '');
  const stopped = ['cancelado', 'expirado', 'pagamento_recusado'].includes(order?.status || '');
  const stage = stageOf(order?.status || '');

  return <main className="order-page">
    <header className="checkout-header">
      <div className="checkout-header-inner single"><Brand/></div>
    </header>
    <div className="order-shell">
      <section className="panel order-panel">
        <div className={'order-mark' + (done ? ' is-done' : stopped ? ' is-stopped' : '')}>
          {!order && !error ? <LoaderCircle className="spin" size={24} aria-hidden="true"/> : done ? <Check size={26} aria-hidden="true"/> : stopped || (error && !order) ? <X size={26} aria-hidden="true"/> : <MessageCircle size={24} aria-hidden="true"/>}
        </div>
        {error && !order ? <><h1>{error}</h1><p className="order-lede">Confira o link do pedido ou fale com a loja pelo WhatsApp.</p></> : !order ? <h1>Consultando seu pedido…</h1> : <>
          <p className="result-id">Pedido {order.id.slice(0, 8).toUpperCase()}</p>
          <h1>{copy?.title}</h1>
          <p className="order-lede">{copy?.detail}</p>
          {error && <p className="form-error" role="alert">{error}</p>}

          {!stopped && <ol className="timeline" aria-label="Andamento do pedido">
            {stages.map((label, index) => <li key={label} className={index < stage ? 'is-done' : index === stage ? 'is-current' : ''} aria-current={index === stage ? 'step' : undefined}>
              <span className="timeline-dot">{index < stage || (done && index === stage) ? <Check size={12} aria-hidden="true"/> : null}</span>
              <span>{label}</span>
            </li>)}
          </ol>}

          {canContact && <div className="order-next">
            <h2>Fale com a vendedora</h2>
            <p>O pedido já está registrado no site. Abra a mensagem pronta no WhatsApp e toque em Enviar para iniciar o atendimento.</p>
            <a className="btn btn-whatsapp btn-lg btn-block" href={receipt ? whatsappOrderUrl(receipt) : whatsappOrderIdUrl(order.id)} target="_blank" rel="noopener noreferrer"><MessageCircle size={19} aria-hidden="true"/> Enviar pedido pelo WhatsApp</a>
            <p className="fine-print">Preferência de pagamento: {paymentLabels[order.payment_preference || 'combinar']}. Nenhum pagamento é feito nesta página.</p>
          </div>}

          <div className="order-details">
            {(order.details || receipt) && <>
              <h2>Suas peças</h2>
              <ul className="summary-items plain">{(order.details?.items || receipt?.items || []).map((item, index) => <li key={item.id + '-' + item.size + '-' + item.color + '-' + index}>
                <span className="summary-name">{item.name || 'Peça'}<small>{item.quantity}× {item.size}, {item.color}</small></span>
                {typeof item.unitCents === 'number' && <b>{money(item.unitCents * item.quantity)}</b>}
              </li>)}</ul>
              <div className="order-row"><span>Entrega</span><span>{order.details?.address || (receipt ? `${receipt.customer.street}, ${receipt.customer.number}, ${receipt.customer.neighborhood}, Manaus - AM` : '')}</span></div>
            </>}
            <div className="order-row total"><span>Total do pedido</span><strong>{money(order.total_cents)}</strong></div>
          </div>
        </>}
        <div className="order-actions"><a className="btn btn-ghost btn-lg btn-block" href="/conta">Meus pedidos</a><a className="btn btn-text btn-block" href="/">Voltar à loja</a></div>
      </section>
    </div>
  </main>;
}
