'use client';

import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {ArrowLeft, ChevronRight, LoaderCircle, LogOut, Package, ShoppingBag} from 'lucide-react';
import {money} from '../../lib/catalog';
import {Brand} from '../../components/store/brand';
import {orderStatus} from '../../lib/order-status';

type Order = {id: string; status: string; totalCents: number; createdAt: string; items: {name?: string; quantity: number; size: string; color: string}[]};
type Me = {account: {name: string; phone: string} | null; orders?: Order[]};
type Mode = 'entrar' | 'criar' | 'redefinir';

async function post(url: string, body: unknown) {
  const response = await fetch(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
  const result = await response.json().catch(() => ({})) as {error?: string};
  if (!response.ok) throw new Error(result.error || 'Não foi possível concluir agora. Tente de novo.');
  return result;
}
const formatDate = (value: string) => {
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-BR', {day: '2-digit', month: 'short', year: 'numeric'});
};
const formatPhone = (digits: string) => digits.length === 11 ? `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}` : digits;

export default function Conta() {
  const [me, setMe] = useState<Me | null>(null);
  const [mode, setMode] = useState<Mode>('entrar');
  const [form, setForm] = useState({name: '', phone: '', password: '', code: ''});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [linkCode, setLinkCode] = useState('');
  const [linkMessage, setLinkMessage] = useState('');
  const [linkError, setLinkError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/conta', {cache: 'no-store'});
      setMe(await response.json() as Me);
    } catch {
      setMe({account: null});
    }
  }, []);
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('modo');
    let active = true;
    queueMicrotask(() => { if (requested === 'criar' || requested === 'redefinir') setMode(requested); });
    fetch('/api/conta', {cache: 'no-store'})
      .then(response => response.json())
      .then(result => { if (active) setMe(result as Me); })
      .catch(() => { if (active) setMe({account: null}); });
    return () => { active = false; };
  }, []);

  const set = (key: keyof typeof form, value: string) => setForm(current => ({...current, [key]: value}));
  function switchMode(next: Mode) { setMode(next); setError(''); }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      if (mode === 'entrar') await post('/api/conta/entrar', {phone: form.phone, password: form.password});
      if (mode === 'criar') await post('/api/conta/cadastro', {name: form.name, phone: form.phone, password: form.password});
      if (mode === 'redefinir') await post('/api/conta/redefinir', {phone: form.phone, code: form.code, password: form.password});
      setForm({name: '', phone: '', password: '', code: ''});
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Não foi possível concluir agora.');
    } finally {
      setBusy(false);
    }
  }
  async function link(event: FormEvent) {
    event.preventDefault();
    setLinkError(''); setLinkMessage('');
    try {
      await post('/api/conta/vincular', {code: linkCode});
      setLinkCode('');
      setLinkMessage('Pedido adicionado à sua conta.');
      await load();
    } catch (problem) {
      setLinkError(problem instanceof Error ? problem.message : 'Não foi possível adicionar o pedido.');
    }
  }
  async function signOut() {
    await fetch('/api/conta', {method: 'DELETE'}).catch(() => {});
    setMe({account: null});
    setMode('entrar');
  }

  const titles: Record<Mode, [string, string]> = {
    entrar: ['Entrar', 'Acompanhe seus pedidos sem precisar chamar no WhatsApp.'],
    criar: ['Criar conta', 'Use o mesmo celular dos seus pedidos. Pedidos feitos com a conta aberta aparecem aqui automaticamente.'],
    redefinir: ['Criar nova senha', 'Informe o celular e o código de um pedido seu. O código aparece na tela do pedido e na mensagem do WhatsApp, como 7F3A9C21.'],
  };

  return <div className="account-page">
    <header className="checkout-header">
      <div className="checkout-header-inner">
        <a className="checkout-back" href="/"><ArrowLeft size={16} aria-hidden="true"/> <span>Voltar à loja</span></a>
        <Brand/>
        <a className="checkout-secure" href="/checkout"><ShoppingBag size={15} aria-hidden="true"/> <span>Sacola</span></a>
      </div>
    </header>

    {!me ? <div className="account-shell"><div className="panel-loading"><LoaderCircle className="spin" size={20} aria-hidden="true"/> Carregando…</div></div>
      : !me.account ? <div className="account-shell narrow">
        <section className="panel auth-panel">
          <div className="auth-tabs" role="tablist" aria-label="Acesso à conta">
            <button role="tab" aria-selected={mode === 'entrar'} className={mode === 'entrar' ? 'is-active' : ''} onClick={() => switchMode('entrar')}>Entrar</button>
            <button role="tab" aria-selected={mode === 'criar'} className={mode === 'criar' ? 'is-active' : ''} onClick={() => switchMode('criar')}>Criar conta</button>
          </div>
          <h1>{titles[mode][0]}</h1>
          <p className="auth-lede">{titles[mode][1]}</p>
          <form className="auth-form" onSubmit={submit} noValidate>
            {mode === 'criar' && <label className="field"><span>Nome completo</span><input autoComplete="name" value={form.name} onChange={e => set('name', e.target.value)} placeholder="Como devemos chamar você"/></label>}
            <label className="field"><span>Celular com DDD</span><input type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="(92) 99999-9999"/></label>
            {mode === 'redefinir' && <label className="field"><span>Código de um pedido</span><input autoCapitalize="characters" value={form.code} onChange={e => set('code', e.target.value)} placeholder="7F3A9C21" maxLength={36}/></label>}
            <label className="field"><span>{mode === 'entrar' ? 'Senha' : 'Nova senha'} {mode !== 'entrar' && <em>mínimo de 6 caracteres</em>}</span><input type="password" autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'} value={form.password} onChange={e => set('password', e.target.value)}/></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
              {busy ? <><LoaderCircle className="spin" size={18} aria-hidden="true"/> Aguarde…</> : mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Salvar nova senha e entrar'}
            </button>
          </form>
          <div className="auth-foot">
            {mode === 'entrar' && <button className="btn btn-text" onClick={() => switchMode('redefinir')}>Esqueci a senha</button>}
            {mode === 'redefinir' && <button className="btn btn-text" onClick={() => switchMode('entrar')}>Voltar para entrar</button>}
            {mode === 'criar' && <button className="btn btn-text" onClick={() => switchMode('entrar')}>Já tenho conta</button>}
          </div>
        </section>
      </div>
      : <div className="account-shell">
        <div className="account-head">
          <div>
            <h1>Olá, {me.account.name.split(' ')[0]}</h1>
            <p>{formatPhone(me.account.phone)}</p>
          </div>
          <button className="btn btn-ghost" onClick={signOut}><LogOut size={16} aria-hidden="true"/> Sair</button>
        </div>

        <section className="panel">
          <div className="panel-head"><h2>Meus pedidos</h2><span>{me.orders?.length || 0}</span></div>
          {!me.orders?.length ? <div className="panel-empty">
            <Package size={40} strokeWidth={1.2} aria-hidden="true"/>
            <h3>Nenhum pedido na sua conta ainda</h3>
            <p>Pedidos feitos com a conta aberta aparecem aqui. Para um pedido anterior, adicione o código abaixo.</p>
            <a className="btn btn-primary btn-lg" href="/#colecao">Ver a coleção</a>
          </div> : <ul className="order-list">{me.orders.map(order => {
            const status = orderStatus(order.status);
            const pieces = order.items.reduce((sum, item) => sum + item.quantity, 0);
            return <li key={order.id}>
              <a href={'/pedido?id=' + order.id}>
                <span className="order-list-main">
                  <strong>Pedido {order.id.slice(0, 8).toUpperCase()}</strong>
                  <small>{formatDate(order.createdAt)}, {pieces} {pieces === 1 ? 'peça' : 'peças'}</small>
                  <small className="order-list-items">{order.items.map(item => item.name).filter(Boolean).join(', ')}</small>
                </span>
                <span className={'status-pill tone-' + status.tone}>{status.label}</span>
                <b>{money(order.totalCents)}</b>
                <ChevronRight size={18} aria-hidden="true"/>
              </a>
            </li>;
          })}</ul>}
        </section>

        <section className="panel link-panel">
          <h2>Não encontrou um pedido?</h2>
          <p>Pedidos feitos antes de criar a conta podem ser adicionados com o código, se foram feitos com o celular {formatPhone(me.account.phone)}.</p>
          <form className="link-form" onSubmit={link}>
            <label className="field"><span className="sr-only">Código do pedido</span><input value={linkCode} onChange={e => setLinkCode(e.target.value)} placeholder="Código, como 7F3A9C21" maxLength={36} autoCapitalize="characters"/></label>
            <button className="btn btn-ghost btn-lg">Adicionar pedido</button>
          </form>
          {linkError && <p className="form-error" role="alert">{linkError}</p>}
          {linkMessage && <p className="form-ok" role="status">{linkMessage}</p>}
        </section>
      </div>}
  </div>;
}
