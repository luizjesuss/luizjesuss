'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {ArrowLeft, Check, LoaderCircle, MapPin, MessageCircle, Minus, Plus, ShoppingBag, Truck, X} from 'lucide-react';
import {ProductFrame} from '../../components/store/product-frame';
import {Brand} from '../../components/store/brand';
import {deliveryCents, money, products as baseProducts} from '../../lib/catalog';
import {readCart, saveCart} from '../../lib/cart-storage';
import {isManausPostalCode} from '../../lib/delivery';
import {paymentLabels, whatsappOrderUrl, type PaymentPreference, type Receipt, type ReceiptItem} from '../../lib/order-message';

type CartItem = {id: number; size: string; color: string; quantity: number};
type ProductView = {id: number; name: string; price: number; category: string; image: string};
type StockRow = {product_id: number; size: string; color: string; quantity: number};
type Customer = Receipt['customer'] & {email: string; cep: string; reference: string};
type Phase = 'items' | 'delivery' | 'review' | 'result';
type CheckoutResponse = {orderId?: string; status?: string; amount?: number; totalCents?: number; deliveryCents?: number; items?: ReceiptItem[]; error?: string; code?: string};

const emptyCustomer: Customer = {
  name: '', phone: '', email: '', cep: '', street: '', number: '',
  neighborhood: '', complement: '', reference: '',
};

export default function Checkout() {
  const [mounted, setMounted] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [phase, setPhase] = useState<Phase>('items');
  const [customer, setCustomer] = useState<Customer>(emptyCustomer);
  const [paymentPreference, setPaymentPreference] = useState<PaymentPreference>('combinar');
  const [catalog, setCatalog] = useState<ProductView[]>(baseProducts);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [inventory, setInventory] = useState<StockRow[] | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [resultStatus, setResultStatus] = useState('');
  const [lastOrderId, setLastOrderId] = useState('');
  const [priceChanged, setPriceChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [account, setAccount] = useState<{name: string; phone: string} | null>(null);
  const [accountPassword, setAccountPassword] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [accountExists, setAccountExists] = useState(false);
  const creatingRef = useRef(false);
  const requestRef = useRef<{id: string; fingerprint: string} | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        setCart(readCart());
        setLastOrderId(sessionStorage.getItem('acli-last-order') || '');
      } catch {}
      setMounted(true);
    });
    fetch('/api/products')
      .then(response => response.json())
      .then((result: unknown) => {
        const data = result as {products?: ProductView[]};
        if (active && Array.isArray(data.products)) setCatalog(data.products);
      })
      .catch(() => {})
      .finally(() => { if (active) setCatalogLoading(false); });
    // A signed-in customer gets the address of their last order filled in.
    fetch('/api/conta', {cache: 'no-store'})
      .then(response => response.json())
      .then((result: unknown) => {
        const data = result as {account?: {name: string; phone: string} | null; profile?: Partial<Customer> | null};
        if (!active || !data.account) return;
        setAccount(data.account);
        const profile = data.profile;
        setCustomer(current => {
          if (current.name || current.phone) return current;
          if (!profile) return {...current, name: data.account!.name, phone: data.account!.phone};
          return {...current, ...Object.fromEntries(Object.entries(profile).map(([key, value]) => [key, value ?? '']))} as Customer;
        });
      })
      .catch(() => {});
    fetch('/api/inventory')
      .then(response => response.json())
      .then((rows: unknown) => {
        if (active) setInventory(Array.isArray(rows) ? rows as StockRow[] : []);
      })
      .catch(() => { if (active) setInventory([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (mounted) {
      saveCart(cart);
    }
  }, [cart, mounted]);

  const displayItems = receipt?.items ?? cart;
  const subtotal = displayItems.reduce((sum, item) => {
    const price = 'unitCents' in item && typeof item.unitCents === 'number'
      ? item.unitCents
      : Math.round((catalog.find(product => product.id === item.id)?.price || 0) * 100);
    return sum + price * item.quantity;
  }, 0);
  const total = receipt?.totalCents ?? subtotal + deliveryCents;
  const delivery = receipt?.deliveryCents ?? deliveryCents;
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const hasUnavailableProduct = cart.some(item => !catalog.some(product => product.id === item.id));
  const steps = ['Sacola', 'Entrega', 'Revisão'];
  const stepIndex = {items: 0, delivery: 1, review: 2, result: 3}[phase];

  function changeQuantity(index: number, delta: number) {
    setCart(items => items
      .map((item, itemIndex) => itemIndex === index ? {...item, quantity: item.quantity + delta} : item)
      .filter(item => item.quantity > 0));
  }

  function field<K extends keyof Customer>(key: K, value: Customer[K]) {
    setCustomer(current => ({...current, [key]: value}));
  }

  function validateDelivery() {
    if (customer.name.trim().length < 3) return 'Informe seu nome completo.';
    const phone = customer.phone.trim();
    const phoneDigits = phone.replace(/\D/g, '');
    if (!/^\+?[0-9 ()-]{10,20}$/.test(phone) || phoneDigits.length < 10 || phoneDigits.length > 13) return 'Informe um celular válido com DDD.';
    if (customer.email && !/^\S+@\S+\.\S+$/.test(customer.email)) return 'Informe um e-mail válido ou deixe o campo vazio.';
    if (!/^\d{5}-?\d{3}$/.test(customer.cep.trim())) return 'Informe um CEP de oito números.';
    if (!isManausPostalCode(customer.cep)) return 'A entrega de R$ 10,00 atende apenas CEPs de Manaus (69000-001 a 69099-999).';
    if (!customer.street.trim() || !customer.number.trim() || !customer.neighborhood.trim()) return 'Complete o endereço de entrega.';
    return '';
  }

  function continueToReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validateDelivery();
    if (problem) { setError(problem); return; }
    setError('');
    setPhase('review');
  }

  async function createOrder() {
    if (creatingRef.current) return;
    const problem = validateDelivery();
    if (problem) { setError(problem); setPhase('delivery'); return; }
    if (cart.length === 0) { setError('Sua sacola está vazia.'); setPhase('items'); return; }
    creatingRef.current = true;
    setError('');
    setBusy(true);
    try {
      const fingerprint = JSON.stringify({items: cart, customer, paymentPreference});
      if (requestRef.current?.fingerprint !== fingerprint) {
        requestRef.current = {id: crypto.randomUUID(), fingerprint};
      }
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({items: cart, customer, payment: 'whatsapp', paymentPreference, expectedTotalCents: total, clientRequestId: requestRef.current.id}),
      });
      const result = await response.json() as CheckoutResponse;
      if (!response.ok || !result.orderId) {
        if (result.code === 'ORDER_ALREADY_SUBMITTED') requestRef.current = null;
        if (result.code === 'PRICE_CHANGED') {
          try {
            const catalogResponse = await fetch('/api/products', {cache: 'no-store'});
            const updated = await catalogResponse.json() as {products?: ProductView[]};
            if (Array.isArray(updated.products)) setCatalog(updated.products);
          } catch {}
        }
        throw new Error(result.error || 'Não foi possível registrar o pedido.');
      }
      const serverTotal = result.totalCents ?? (typeof result.amount === 'number' ? Math.round(result.amount * 100) : undefined);
      if (['expirado', 'cancelado', 'concluido'].includes(result.status || '')) {
        requestRef.current = null;
        setError('O pedido anterior já foi encerrado. Confira os dados e registre um novo pedido.');
        return;
      }
      setPriceChanged(serverTotal !== undefined && serverTotal !== total);
      const fallbackItems: ReceiptItem[] = cart.map(item => {
        const product = catalog.find(entry => entry.id === item.id);
        return {...item, name: product?.name, unitCents: Math.round((product?.price || 0) * 100)};
      });
      const saved: Receipt = {
        id: result.orderId,
        items: result.items || fallbackItems,
        customer,
        payment: 'whatsapp',
        paymentPreference,
        totalCents: serverTotal,
        deliveryCents: result.deliveryCents,
      };
      try {
        sessionStorage.setItem('acli-order-' + result.orderId, JSON.stringify(saved));
        sessionStorage.setItem('acli-last-order', result.orderId);
      } catch { /* The result screen still shows the saved order. */ }
      setReceipt(saved);
      setResultStatus(result.status || 'aguardando_confirmacao');
      setLastOrderId(result.orderId);
      setCart([]);
      setPhase('result');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível registrar o pedido.');
    } finally {
      creatingRef.current = false;
      setBusy(false);
    }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receipt) return;
    setAccountBusy(true); setAccountError('');
    try {
      const response = await fetch('/api/conta/cadastro', {
        method: 'POST', headers: {'content-type': 'application/json'},
        body: JSON.stringify({name: receipt.customer.name, phone: receipt.customer.phone, password: accountPassword, orderId: receipt.id}),
      });
      const result = await response.json() as {error?: string; code?: string};
      if (result.code === 'ACCOUNT_EXISTS') { setAccountExists(true); return; }
      if (!response.ok) throw new Error(result.error || 'Não foi possível criar a conta.');
      setAccount({name: receipt.customer.name, phone: receipt.customer.phone});
    } catch (problem) {
      setAccountError(problem instanceof Error ? problem.message : 'Não foi possível criar a conta.');
    } finally {
      setAccountBusy(false);
    }
  }

  const itemName = (item: CartItem | ReceiptItem) => {
    const product = catalog.find(entry => entry.id === item.id);
    return 'name' in item && typeof item.name === 'string' && item.name ? item.name : product?.name || 'Peça';
  };
  const itemUnit = (item: CartItem | ReceiptItem) => 'unitCents' in item && typeof item.unitCents === 'number'
    ? item.unitCents
    : Math.round((catalog.find(entry => entry.id === item.id)?.price || 0) * 100);
  const formatCep = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 8);
    return digits.length > 5 ? digits.slice(0, 5) + '-' + digits.slice(5) : digits;
  };

  return <div className="checkout-page">
    <header className="checkout-header">
      <div className="checkout-header-inner">
        <a className="checkout-back" href="/"><ArrowLeft size={16} aria-hidden="true"/> <span>Voltar à loja</span></a>
        <Brand/>
        <span className="checkout-secure"><Truck size={15} aria-hidden="true"/> <span>Entrega em Manaus</span></span>
      </div>
    </header>

    <div className="checkout-shell">
      <div className="checkout-main">
        {phase !== 'result' && <>
          <div className="checkout-intro">
            <h1>Finalizar pedido</h1>
            <p>Revise as peças, informe onde receber e envie o pedido à vendedora pelo WhatsApp. O pagamento é combinado com ela.</p>
            {account ? <p className="checkout-account">Comprando como {account.name.split(' ')[0]}. O pedido fica salvo em <a className="text-link" href="/conta">Meus pedidos</a>.</p>
              : <p className="checkout-account">Já tem conta? <a className="text-link" href="/conta">Entre para acompanhar seus pedidos</a></p>}
            {lastOrderId && !account && <a className="text-link" href={'/pedido?id=' + lastOrderId}>Acompanhar meu último pedido</a>}
          </div>
          <ol className="stepper-track" aria-label="Etapas do pedido">
            {steps.map((label, index) => <li key={label} className={stepIndex > index ? 'is-done' : stepIndex === index ? 'is-current' : ''} aria-current={stepIndex === index ? 'step' : undefined}>
              <span className="track-dot">{stepIndex > index ? <Check size={14} aria-hidden="true"/> : index + 1}</span>
              <span className="track-label">{label}</span>
            </li>)}
          </ol>
        </>}

        {phase === 'items' && <section className="panel">
          <div className="panel-head"><h2>Sua sacola</h2><span>{count} {count === 1 ? 'peça' : 'peças'}</span></div>
          {!mounted || catalogLoading ? <div className="panel-loading"><LoaderCircle className="spin" size={20} aria-hidden="true"/> Carregando sua sacola…</div> : cart.length === 0 ? <div className="panel-empty">
            <ShoppingBag size={40} strokeWidth={1.2} aria-hidden="true"/>
            <h3>Sua sacola está vazia</h3>
            <p>Escolha suas peças na coleção e volte aqui para finalizar.</p>
            <a className="btn btn-primary btn-lg" href="/#colecao">Ver a coleção</a>
          </div> : <>
            <div className="ck-items">{cart.map((item, index) => {
              const product = catalog.find(entry => entry.id === item.id);
              if (!product) return <article className="ck-item is-unavailable" key={item.id + '-' + item.size + '-' + item.color}>
                <div className="ck-missing" aria-hidden="true"><X size={22}/></div>
                <div className="ck-item-main"><p className="ck-flag">Indisponível</p><h3>Peça removida do catálogo</h3><p>Tamanho {item.size}, {item.color}</p><button type="button" className="btn btn-text" onClick={() => changeQuantity(index, -item.quantity)}>Remover da sacola</button></div>
              </article>;
              const stock = inventory?.find(row => row.product_id === item.id && row.size === item.size && row.color === item.color);
              return <article className="ck-item" key={item.id + '-' + item.size + '-' + item.color}>
                <ProductFrame image={product.image} name={product.name} className="ck-frame"/>
                <div className="ck-item-main">
                  <h3>{product.name}</h3>
                  <p>Tamanho {item.size}, {item.color}</p>
                  <div className="ck-item-foot">
                    <div className="stepper">
                      <button type="button" onClick={() => changeQuantity(index, -1)} aria-label={item.quantity === 1 ? 'Remover ' + product.name : 'Diminuir ' + product.name}><Minus size={14}/></button>
                      <span aria-live="polite">{item.quantity}</span>
                      <button type="button" onClick={() => changeQuantity(index, 1)} disabled={item.quantity >= 10 || Boolean(stock && item.quantity >= stock.quantity)} aria-label={'Aumentar ' + product.name}><Plus size={14}/></button>
                    </div>
                    <strong>{money(Math.round(product.price * 100) * item.quantity)}</strong>
                  </div>
                </div>
              </article>;
            })}</div>
            {hasUnavailableProduct && <p className="form-error" role="alert">Remova as peças indisponíveis para continuar.</p>}
            <div className="panel-actions"><button type="button" className="btn btn-primary btn-lg" disabled={hasUnavailableProduct} onClick={() => {setError(''); setPhase('delivery');}}>Continuar para entrega</button></div>
          </>}
        </section>}

        {phase === 'delivery' && <form className="panel" onSubmit={continueToReview} noValidate>
          <div className="panel-head"><h2>Seus dados e entrega</h2></div>
          <p className="panel-lede"><Truck size={16} aria-hidden="true"/> Entregamos em toda Manaus por {money(deliveryCents)}.</p>
          <fieldset className="fields">
            <legend>Contato</legend>
            <label className="field wide"><span>Nome completo</span><input required autoComplete="name" value={customer.name} onChange={event => field('name', event.target.value)} placeholder="Como devemos chamar você"/></label>
            <label className="field"><span>Celular com DDD</span><input required type="tel" autoComplete="tel" inputMode="tel" value={customer.phone} onChange={event => field('phone', event.target.value)} placeholder="(92) 99999-9999"/></label>
            <label className="field"><span>E-mail <em>opcional</em></span><input type="email" autoComplete="email" value={customer.email} onChange={event => field('email', event.target.value)} placeholder="voce@exemplo.com"/></label>
          </fieldset>
          <fieldset className="fields">
            <legend>Endereço de entrega</legend>
            <label className="field"><span>CEP</span><input required inputMode="numeric" autoComplete="postal-code" maxLength={9} value={customer.cep} onChange={event => field('cep', formatCep(event.target.value))} placeholder="69000-000"/></label>
            <label className="field"><span>Cidade</span><input value="Manaus - AM" disabled/></label>
            <label className="field wide"><span>Rua ou avenida</span><input required autoComplete="address-line1" value={customer.street} onChange={event => field('street', event.target.value)} placeholder="Nome da rua"/></label>
            <label className="field"><span>Número</span><input required value={customer.number} onChange={event => field('number', event.target.value)} placeholder="123"/></label>
            <label className="field"><span>Bairro</span><input required value={customer.neighborhood} onChange={event => field('neighborhood', event.target.value)} placeholder="Bairro"/></label>
            <label className="field"><span>Complemento <em>opcional</em></span><input value={customer.complement} onChange={event => field('complement', event.target.value)} placeholder="Apto, bloco, casa"/></label>
            <label className="field"><span>Ponto de referência <em>opcional</em></span><input value={customer.reference} onChange={event => field('reference', event.target.value)} placeholder="Perto de…"/></label>
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="panel-actions split"><button type="button" className="btn btn-ghost btn-lg" onClick={() => {setError(''); setPhase('items');}}>Voltar à sacola</button><button type="submit" className="btn btn-primary btn-lg">Revisar pedido</button></div>
        </form>}

        {phase === 'review' && <section className="panel">
          <div className="panel-head"><h2>Confira antes de enviar</h2></div>
          <div className="review-grid">
            <div className="review-card">
              <div className="review-card-head"><MapPin size={16} aria-hidden="true"/><h3>Entrega</h3><button type="button" className="btn btn-text btn-sm" onClick={() => {setError(''); setPhase('delivery');}}>Editar</button></div>
              <p><strong>{customer.name}</strong><br/>{customer.street}, {customer.number}{customer.complement ? ', ' + customer.complement : ''}<br/>{customer.neighborhood}, Manaus - AM, CEP {customer.cep}{customer.reference ? <><br/>Referência: {customer.reference}</> : null}</p>
              <p className="muted">{customer.phone}{customer.email ? <><br/>{customer.email}</> : null}</p>
            </div>
            <div className="review-card">
              <div className="review-card-head"><MessageCircle size={16} aria-hidden="true"/><h3>Depois de registrar</h3></div>
              <p>Você abre uma mensagem pronta no WhatsApp com peças, valores e endereço. Toque em Enviar para avisar a vendedora.</p>
              <p className="muted">Nada é cobrado neste site.</p>
            </div>
          </div>
          <fieldset className="pay-options">
            <legend>Como prefere pagar?</legend>
            <p>A vendedora confirma a forma de pagamento pelo WhatsApp.</p>
            <div>{(Object.entries(paymentLabels) as [PaymentPreference, string][]).map(([value, label]) => <label key={value} className={paymentPreference === value ? 'is-checked' : ''}>
              <input type="radio" name="paymentPreference" value={value} checked={paymentPreference === value} onChange={() => setPaymentPreference(value)}/>
              <span>{label}</span>
            </label>)}</div>
          </fieldset>
          <p className="fine-print">Seus dados de contato e entrega são salvos para processar o pedido. Ao enviar a mensagem no WhatsApp, você compartilha esses dados e as peças escolhidas com a vendedora.</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="panel-actions split"><button type="button" className="btn btn-ghost btn-lg" onClick={() => {setError(''); setPhase('delivery');}}>Voltar à entrega</button><button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={createOrder}>{busy ? <><LoaderCircle className="spin" size={18} aria-hidden="true"/> Registrando…</> : 'Registrar pedido'}</button></div>
        </section>}

        {phase === 'result' && receipt && <section className="panel result">
          <div className="result-mark"><Check size={28} aria-hidden="true"/></div>
          <p className="result-id">Pedido {receipt.id.slice(0, 8).toUpperCase()}</p>
          <h1>{resultStatus === 'aguardando_confirmacao' ? 'Pedido registrado' : 'Este pedido já foi registrado'}</h1>
          <p className="result-lede">{resultStatus === 'aguardando_confirmacao' ? 'Falta um passo: envie a mensagem pronta para a vendedora pelo WhatsApp. Ela confirma as peças, a entrega e o pagamento.' : 'Ele já está em andamento. Acompanhe a etapa atual pelo botão abaixo.'}</p>
          {priceChanged && <p className="notice-warn">O total registrado é diferente do resumo exibido antes. Confira o valor abaixo antes de enviar a mensagem.</p>}
          <div className="result-total"><span>Total do pedido</span><strong>{money(total)}</strong></div>
          <div className="result-actions">
            {resultStatus === 'aguardando_confirmacao' && <a className="btn btn-whatsapp btn-lg btn-block" href={whatsappOrderUrl(receipt)} target="_blank" rel="noopener noreferrer"><MessageCircle size={19} aria-hidden="true"/> Enviar pedido pelo WhatsApp</a>}
            <a className="btn btn-ghost btn-lg btn-block" href={'/pedido?id=' + receipt.id}>Acompanhar pedido</a>
          </div>
          {account ? <p className="fine-print center">Este pedido já está em <a className="text-link" href="/conta">Meus pedidos</a>.</p>
            : <div className="account-cta">
              <h2>Acompanhe sem precisar do WhatsApp</h2>
              <p>Crie uma senha e veja este e os próximos pedidos em Minha conta, com o celular {receipt.customer.phone}.</p>
              {accountExists ? <p className="checkout-account">Você já tem conta com este celular. <a className="text-link" href="/conta">Entre</a> e adicione o pedido com o código {receipt.id.slice(0, 8).toUpperCase()}.</p>
                : <form onSubmit={createAccount}>
                  <label className="field"><span>Crie uma senha <em>mínimo de 6 caracteres</em></span><input type="password" autoComplete="new-password" value={accountPassword} onChange={event => setAccountPassword(event.target.value)}/></label>
                  {accountError && <p className="form-error" role="alert">{accountError}</p>}
                  <button className="btn btn-ghost btn-lg" disabled={accountBusy}>{accountBusy ? 'Criando conta…' : 'Criar conta'}</button>
                </form>}
            </div>}
          <p className="fine-print center">Pagamento escolhido: {paymentLabels[receipt.paymentPreference || 'combinar']}. Nenhum pagamento foi feito neste site.</p>
          <a className="text-link" href="/">Voltar à loja</a>
        </section>}
      </div>

      <aside className="summary" aria-label="Resumo do pedido">
        <h2>Resumo</h2>
        {displayItems.length > 0 ? <ul className="summary-items">{displayItems.map((item, index) => {
          const product = catalog.find(entry => entry.id === item.id);
          return <li key={item.id + '-' + item.size + '-' + item.color + '-' + index}>
            {product ? <ProductFrame image={product.image} name="" className="summary-frame"/> : <span className="summary-frame frame"/>}
            <span className="summary-name">{itemName(item)}<small>{item.quantity}× {item.size}, {item.color}</small></span>
            <b>{money(itemUnit(item) * item.quantity)}</b>
          </li>;
        })}</ul> : <p className="muted">Nenhuma peça ainda.</p>}
        <div className="totals">
          <div><span>Peças</span><span>{money(subtotal)}</span></div>
          <div><span>Entrega em Manaus</span><span>{money(delivery)}</span></div>
          <div className="totals-grand"><span>Total</span><strong>{money(total)}</strong></div>
        </div>
        <p className="summary-note">Aceitamos dinheiro, cartão por link e crediário Bemol. A forma de pagamento é combinada com a vendedora.</p>
      </aside>
    </div>
  </div>;
}
