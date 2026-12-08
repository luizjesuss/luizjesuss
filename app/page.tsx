'use client';

import {useEffect, useMemo, useState, type CSSProperties} from 'react';
import {ArrowUpRight, Check, Minus, Plus, Search, ShoppingBag, UserRound, X} from 'lucide-react';
import {products, optionsForProduct, validProductVariant, money, deliveryCents, type Product} from '../lib/catalog';
import {readCart, saveCart} from '../lib/cart-storage';
import {angleLabels, hasAngles} from '../lib/gallery';
import {ProductFrame} from '../components/store/product-frame';
import {Brand} from '../components/store/brand';

type CartItem = {id: number; size: string; color: string; quantity: number};
type StockRow = {product_id: number; size: string; color: string; quantity: number};

const categories: [string, string][] = [
  ['todos', 'Tudo'],
  ['conjuntos', 'Conjuntos'],
  ['macacoes', 'Macacões'],
  ['macaquinhos', 'Macaquinhos'],
  ['leggings', 'Leggings'],
  ['shorts', 'Shorts'],
  ['casacos', 'Casacos'],
];
const categoryName: Record<string, string> = {
  conjuntos: 'Conjunto', macacoes: 'Macacão', macaquinhos: 'Macaquinho',
  leggings: 'Legging', shorts: 'Short', casacos: 'Casaco',
};
const heroImage = '/images/produto-30-quadro.webp';
const instagram = 'https://www.instagram.com/acli.fit/';
const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const cents = (price: number) => Math.round(price * 100);

export default function Home() {
  const [category, setCategory] = useState('todos');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [angle, setAngle] = useState(0);
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState('');
  const [inventory, setInventory] = useState<StockRow[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(products);
  const [notifyPhone, setNotifyPhone] = useState('');
  const [notifyDone, setNotifyDone] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (!active) return; setCart(readCart()); setHydrated(true); });
    fetch('/api/inventory').then(r => r.json()).then(raw => { if (active && Array.isArray(raw)) setInventory(raw as StockRow[]); }).catch(() => {});
    fetch('/api/products').then(r => r.json()).then(raw => {
      const list = (raw as {products?: Product[]}).products;
      if (active && Array.isArray(list)) setCatalogProducts(list);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => { if (hydrated) saveCart(cart); }, [cart, hydrated]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) { if (event.key === 'Escape') { setSelected(null); setCartOpen(false); } }
    function onScroll() { setScrolled(window.scrollY > 24); }
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll); };
  }, []);
  useEffect(() => {
    if (!selected && !cartOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [selected, cartOpen]);

  const counts = useMemo(() => {
    const result: Record<string, number> = {todos: catalogProducts.length};
    for (const product of catalogProducts) result[product.category] = (result[product.category] || 0) + 1;
    return result;
  }, [catalogProducts]);
  const visible = useMemo(() => catalogProducts.filter(p =>
    (category === 'todos' || p.category === category) &&
    (!query || normalize(`${p.name} ${p.detail}`).includes(normalize(query)))
  ), [catalogProducts, category, query]);
  const subtotal = cart.reduce((sum, item) => sum + cents(catalogProducts.find(p => p.id === item.id)?.price || 0) * item.quantity, 0);
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const available = selected ? inventory.find(row => row.product_id === selected.id && row.size === size && row.color === color) : undefined;
  const selectedOptions = selected ? optionsForProduct(selected) : null;

  function open(product: Product) {
    const options = optionsForProduct(product);
    setSelected(product); setAngle(0);
    setSize(options.sizes[0]); setColor(options.colors[0]);
    setError(''); setNotifyPhone(''); setNotifyDone(false);
  }
  function add() {
    if (!selected) return;
    if (!validProductVariant(selected, size, color)) { setError('Essa combinação de tamanho e cor não está disponível. Escolha outra cor ou tamanho.'); return; }
    const already = cart.find(i => i.id === selected.id && i.size === size && i.color === color)?.quantity || 0;
    if (already >= 10) { setError('Você já tem 10 unidades desta peça na sacola, o limite por pedido.'); return; }
    if (available && already >= available.quantity) { setError('Você já colocou na sacola todas as unidades disponíveis desta opção.'); return; }
    setCart(current => {
      const found = current.find(i => i.id === selected.id && i.size === size && i.color === color);
      return found ? current.map(i => i === found ? {...i, quantity: i.quantity + 1} : i) : [...current, {id: selected.id, size, color, quantity: 1}];
    });
    setSelected(null);
    setCartOpen(true);
  }
  function change(index: number, delta: number) {
    setCart(current => current.map((item, i) => i === index ? {...item, quantity: item.quantity + delta} : item).filter(item => item.quantity > 0));
  }
  async function notify() {
    if (!selected) return;
    setError(''); setNotifyBusy(true);
    try {
      const response = await fetch('/api/waitlist', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: selected.id, size, color, phone: notifyPhone})});
      const result = await response.json() as {error?: string};
      if (!response.ok) throw new Error(result.error || 'Não foi possível entrar na lista. Confira o celular e tente de novo.');
      setNotifyDone(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Não foi possível entrar na lista. Confira o celular e tente de novo.');
    } finally {
      setNotifyBusy(false);
    }
  }

  return <>
    <header className={'site-header' + (scrolled ? ' is-scrolled' : '')}>
      <div className="site-header-inner">
        <Brand href="#inicio"/>
        <nav aria-label="Principal">
          <a href="#colecao">Coleção</a>
          <a href="#como-comprar">Como comprar</a>
          <a href={instagram} target="_blank" rel="noopener noreferrer">Instagram</a>
        </nav>
        <div className="header-actions">
        <a className="account-link" href="/conta" aria-label="Minha conta"><UserRound size={18} strokeWidth={1.8} aria-hidden="true"/><span>Minha conta</span></a>
        <button className="bag-button" onClick={() => setCartOpen(true)} aria-label={`Abrir sacola com ${count} ${count === 1 ? 'peça' : 'peças'}`}>
          <ShoppingBag size={18} strokeWidth={1.8} aria-hidden="true"/>
          <span className="bag-label">Sacola</span>
          <span className={'bag-count' + (count ? ' has-items' : '')}>{count}</span>
        </button>
        </div>
      </div>
    </header>

    <main id="inicio">
      <section className="hero">
        <div className="hero-copy">
          <p className="hero-kicker">Moda fitness em Manaus</p>
          <h1>Vista o seu melhor movimento</h1>
          <p className="hero-lede">Conjuntos, macacões e leggings para treinar e viver o dia. Veja cada peça de frente, de lado e de costas antes de escolher.</p>
          <div className="hero-actions">
            <a className="btn btn-primary btn-lg" href="#colecao">Ver a coleção</a>
            <a className="btn btn-ghost btn-lg" href="#como-comprar">Como comprar</a>
          </div>
          <p className="hero-note"><span className="dot" aria-hidden="true"/>Entrega em toda Manaus por {money(deliveryCents)}</p>
        </div>
        <div className="hero-turn" aria-label="Conjunto poliamida de cós alto em quatro ângulos">
          {[0, 1, 2, 3].map(index => <figure key={index} style={{'--i': index} as CSSProperties}>
            <ProductFrame image={heroImage} name="Conjunto poliamida de cós alto" angle={index} className="hero-frame" eager/>
            <figcaption>{angleLabels[index]}</figcaption>
          </figure>)}
        </div>
      </section>

      <section className="catalog" id="colecao" aria-labelledby="colecao-titulo">
        <div className="catalog-head">
          <div>
            <h2 id="colecao-titulo">A coleção</h2>
            <p>{visible.length} {visible.length === 1 ? 'peça' : 'peças'}{category !== 'todos' ? ` em ${categories.find(c => c[0] === category)?.[1].toLowerCase()}` : ''}</p>
          </div>
          <label className="search">
            <Search size={17} strokeWidth={1.8} aria-hidden="true"/>
            <span className="sr-only">Buscar peças</span>
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar por nome ou tecido" type="search"/>
          </label>
        </div>
        <div className="chips" role="group" aria-label="Filtrar por categoria">
          {categories.filter(([key]) => key === 'todos' || counts[key]).map(([key, label]) => <button key={key} className={'chip' + (category === key ? ' is-active' : '')} aria-pressed={category === key} onClick={() => setCategory(key)}>
            {label}<span>{counts[key] || 0}</span>
          </button>)}
        </div>

        <div className="product-grid">
          {visible.map(product => <article className="product-card" key={product.id}>
            <button className="product-hit" onClick={() => open(product)} aria-label={`Ver ${product.name}, ${money(cents(product.price))}`}>
              <ProductFrame image={product.image} name={product.name} angle={0} hoverAngle={2} className="card-frame"/>
              <span className="card-cta" aria-hidden="true">Ver detalhes</span>
            </button>
            <div className="product-info">
              <p className="product-cat">{categoryName[product.category] || 'Moda fitness'}</p>
              <h3>{product.name}</h3>
              <p className="product-price">{money(cents(product.price))}</p>
            </div>
          </article>)}
        </div>
        {visible.length === 0 && <div className="catalog-empty">
          <p>Nenhuma peça corresponde a “{query}”{category !== 'todos' ? ' nesta categoria' : ''}.</p>
          <button className="btn btn-ghost" onClick={() => { setQuery(''); setCategory('todos'); }}>Limpar busca e filtros</button>
        </div>}
      </section>

      <section className="howto" id="como-comprar" aria-labelledby="howto-titulo">
        <div className="howto-intro">
          <h2 id="howto-titulo">Como comprar</h2>
          <p>O pedido é registrado no site e finalizado com a vendedora pelo WhatsApp. Nada é cobrado aqui.</p>
        </div>
        <ol className="howto-steps">
          <li><span className="step-n">1</span><h3>Escolha as peças</h3><p>Abra cada peça, veja os quatro ângulos e escolha tamanho e cor.</p></li>
          <li><span className="step-n">2</span><h3>Informe a entrega</h3><p>No checkout, preencha seus dados e o endereço em Manaus. A entrega custa {money(deliveryCents)}.</p></li>
          <li><span className="step-n">3</span><h3>Envie pelo WhatsApp</h3><p>Abra a mensagem pronta e toque em Enviar. A vendedora confirma o pedido e combina o pagamento.</p></li>
        </ol>
      </section>
    </main>

    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <Brand href="#inicio"/>
          <p>Moda fitness em Manaus. Aceitamos dinheiro, cartão por link e crediário Bemol, combinados no atendimento.</p>
        </div>
        <div className="footer-links">
          <a href="#colecao">Coleção</a>
          <a href="/conta">Meus pedidos</a>
          <a href="/checkout">Minha sacola</a>
          <a href={instagram} target="_blank" rel="noopener noreferrer">@acli.fit <ArrowUpRight size={14} aria-hidden="true"/></a>
        </div>
      </div>
      <p className="footer-fine">© {new Date().getFullYear()} Acli Fit</p>
    </footer>

    {hydrated && count > 0 && !cartOpen && !selected && <button className="bag-bar" onClick={() => setCartOpen(true)}>
      <span><ShoppingBag size={18} strokeWidth={1.8} aria-hidden="true"/> Sacola ({count})</span>
      <strong>{money(subtotal)}</strong>
    </button>}

    {selected && selectedOptions && <div className="overlay" role="presentation" onClick={e => { if (e.target === e.currentTarget) setSelected(null); }}>
      <section className="product-modal" role="dialog" aria-modal="true" aria-label={selected.name}>
        <button className="icon-button modal-close" onClick={() => setSelected(null)} aria-label="Fechar"><X size={20}/></button>
        <div className="modal-gallery">
          <ProductFrame key={angle} image={selected.image} name={selected.name} angle={angle} className="modal-frame" eager/>
          {hasAngles(selected.image) && <div className="angle-thumbs" role="group" aria-label="Ângulos da peça">
            {angleLabels.map((label, index) => <button key={label} className={angle === index ? 'is-active' : ''} aria-pressed={angle === index} onClick={() => setAngle(index)}>
              <ProductFrame image={selected.image} name="" angle={index} className="thumb-frame"/>
              <span>{label}</span>
            </button>)}
          </div>}
        </div>
        <div className="modal-info">
          <p className="product-cat">{categoryName[selected.category] || 'Moda fitness'}</p>
          <h2>{selected.name}</h2>
          <p className="modal-price">{money(cents(selected.price))}</p>
          <p className="modal-detail">{selected.detail}</p>

          <fieldset className="option-group">
            <legend>Tamanho <span>{size}</span></legend>
            <div>{selectedOptions.sizes.map(option => <button type="button" key={option} className={'option' + (size === option ? ' is-active' : '')} aria-pressed={size === option} onClick={() => { setSize(option); setError(''); }}>{option}</button>)}</div>
          </fieldset>
          <fieldset className="option-group">
            <legend>Cor <span>{color}</span></legend>
            <div>{selectedOptions.colors.map(option => {
              const ok = validProductVariant(selected, size, option);
              return <button type="button" key={option} className={'option' + (color === option ? ' is-active' : '') + (ok ? '' : ' is-off')} aria-pressed={color === option} onClick={() => { setColor(option); setError(''); }} title={ok ? undefined : 'Indisponível neste tamanho'}>{option}</button>;
            })}</div>
          </fieldset>
          {selected.colors && <p className="modal-fine">{selected.colors}</p>}

          <p className={'availability' + (available?.quantity === 0 ? ' is-out' : '')}>
            {available ? (available.quantity > 0 ? `${available.quantity} ${available.quantity === 1 ? 'unidade disponível' : 'unidades disponíveis'}` : 'Esgotado nesta combinação') : 'Disponibilidade confirmada pela vendedora'}
          </p>
          {error && <p className="form-error" role="alert">{error}</p>}

          {available?.quantity === 0 ? <div className="waitlist">
            <p>Avisamos você pelo WhatsApp quando esta opção voltar.</p>
            {notifyDone ? <p className="waitlist-done"><Check size={16} aria-hidden="true"/> Você está na lista de espera.</p> : <div className="waitlist-row">
              <input type="tel" inputMode="tel" placeholder="Celular com DDD" value={notifyPhone} onChange={e => setNotifyPhone(e.target.value)} aria-label="Celular com DDD"/>
              <button className="btn btn-primary" onClick={notify} disabled={notifyBusy}>{notifyBusy ? 'Enviando…' : 'Avise-me'}</button>
            </div>}
          </div> : <button className="btn btn-primary btn-lg btn-block modal-add" onClick={add}>
            <ShoppingBag size={18} strokeWidth={1.8} aria-hidden="true"/> Adicionar à sacola
          </button>}
          <p className="modal-fine">Entrega em Manaus por {money(deliveryCents)}. Pagamento combinado com a vendedora.</p>
        </div>
      </section>
    </div>}

    {cartOpen && <div className="drawer-overlay" onClick={e => { if (e.target === e.currentTarget) setCartOpen(false); }}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Sua sacola">
        <header className="drawer-head">
          <h2>Sua sacola {count > 0 && <span>{count} {count === 1 ? 'peça' : 'peças'}</span>}</h2>
          <button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Fechar sacola"><X size={20}/></button>
        </header>
        <div className="drawer-body">
          {cart.length === 0 ? <div className="drawer-empty">
            <ShoppingBag size={36} strokeWidth={1.2} aria-hidden="true"/>
            <p>Sua sacola está vazia.</p>
            <button className="btn btn-ghost" onClick={() => setCartOpen(false)}>Ver a coleção</button>
          </div> : cart.map((item, index) => {
            const product = catalogProducts.find(p => p.id === item.id);
            if (!product) return null;
            const atMax = item.quantity >= 10 || inventory.some(row => row.product_id === item.id && row.size === item.size && row.color === item.color && item.quantity >= row.quantity);
            return <div className="line-item" key={`${item.id}-${item.size}-${item.color}`}>
              <ProductFrame image={product.image} name={product.name} className="line-frame"/>
              <div className="line-main">
                <strong>{product.name}</strong>
                <span>Tamanho {item.size}, {item.color}</span>
                <div className="line-foot">
                  <div className="stepper">
                    <button onClick={() => change(index, -1)} aria-label={item.quantity === 1 ? `Remover ${product.name}` : `Diminuir ${product.name}`}><Minus size={14}/></button>
                    <span aria-live="polite">{item.quantity}</span>
                    <button onClick={() => change(index, 1)} disabled={atMax} aria-label={`Aumentar ${product.name}`}><Plus size={14}/></button>
                  </div>
                  <b>{money(cents(product.price) * item.quantity)}</b>
                </div>
              </div>
            </div>;
          })}
        </div>
        {cart.length > 0 && <footer className="drawer-foot">
          <div className="totals">
            <div><span>Peças</span><span>{money(subtotal)}</span></div>
            <div><span>Entrega em Manaus</span><span>{money(deliveryCents)}</span></div>
            <div className="totals-grand"><span>Total</span><strong>{money(subtotal + deliveryCents)}</strong></div>
          </div>
          <a className="btn btn-primary btn-lg btn-block" href="/checkout">Finalizar pedido</a>
          <button className="btn btn-text btn-block" onClick={() => setCartOpen(false)}>Continuar comprando</button>
        </footer>}
      </aside>
    </div>}

  </>;
}
