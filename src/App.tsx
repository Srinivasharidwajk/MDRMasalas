import { useEffect, useMemo, useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChefHat,
  CircleUserRound,
  Clock3,
  Download,
  Flame,
  Leaf,
  Menu,
  Minus,
  PackageCheck,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { categories, initialProducts, type Product } from './data';
import type { DeliveryArea, SiteSettings, StoreOrder } from './data';
import { CartPage, CheckoutPage, DeliveryPartnerPage, OrdersPage, ProductPage, TrackPage } from './StorePages';
import { AccountAccess, AdminGate, CustomerGate, DeliveryPartnerGate, useFirebaseSession } from './FirebaseAccess';
import { firebaseConfigured } from './services/firebase';
import {
  updateRemoteOrderStatus,
  watchDeliveryAreas,
  watchOrders,
  watchProducts,
  watchPublicSettings,
  writeAreas,
  writeCatalog,
  writeOrder,
  writePublicSettings,
} from './services/firestoreSync';
import { uploadProductImage } from './services/storageService';
import { ProductVisual } from './ProductVisual';
import heroMasalasImg from './assets/hero-masalas.png';
import storyMasalasImg from './assets/story-masalas.png';
import mdrLogoImg from './assets/mdr-logo.png';

type Cart = Record<string, number>;
const money = (price: number | null) =>
  price === null ? 'Price coming soon' : `₹${price.toLocaleString('en-IN')}`;

function useStoredState<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage may be unavailable */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

function App() {
  const [products, setProducts] = useStoredState<Product[]>('mdr-products', initialProducts);
  const [cart, setCart] = useStoredState<Cart>('mdr-cart', {});
  const [areas, setAreas] = useStoredState<DeliveryArea[]>('mdr-delivery-areas', []);
  const [orders, setOrders] = useStoredState<StoreOrder[]>('mdr-orders', []);
  const [settings, setSettings] = useStoredState<SiteSettings>('mdr-settings', {
    brandName: 'MDR Masalas',
    contactNumber: '',
    email: '',
    cashOnDeliveryEnabled: false,
    currency: 'INR',
  });
  const session = useFirebaseSession();
  const [active, setActive] = useState('All Products');
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState('');
  const location = useLocation();
  const count = Object.values(cart).reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (!firebaseConfigured || !session.ready) return;
    const stopProducts = watchProducts(
      session.role === 'admin',
      items => setProducts(items.length ? items : initialProducts),
      () => setToast('Could not load products from Firestore.')
    );
    const stopAreas = watchDeliveryAreas(setAreas, () =>
      setToast('Could not load delivery areas from Firestore.')
    );
    const stopSettings = watchPublicSettings(
      remote => setSettings(current => ({ ...current, ...remote })),
      () => setToast('Could not load store settings.')
    );
    if (!session.user) setOrders([]);
    const stopOrders = watchOrders(
      session.user?.uid || null,
      session.role === 'admin',
      setOrders,
      () => setToast('Could not load orders from Firestore.')
    );
    return () => {
      stopProducts?.();
      stopAreas?.();
      stopSettings?.();
      stopOrders?.();
    };
  }, [session.ready, session.role, session.user?.uid]);

  const saveProducts = (next: Product[]) => {
    setProducts(next);
    if (firebaseConfigured && session.role === 'admin') {
      void writeCatalog(next, products)
        .then(() => {
          setToast('Saved products to Firebase');
          window.setTimeout(() => setToast(''), 2000);
        })
        .catch(err =>
          setToast(err instanceof Error ? `Product save failed: ${err.message}` : 'Product save failed. Check admin access and Firebase rules.')
        );
    }
  };
  const saveAreas = (next: DeliveryArea[]) => {
    setAreas(next);
    if (firebaseConfigured && session.role === 'admin') {
      void writeAreas(next, areas)
        .then(() => {
          setToast('Saved delivery areas to Firebase');
          window.setTimeout(() => setToast(''), 2000);
        })
        .catch(err =>
          setToast(err instanceof Error ? `Delivery area save failed: ${err.message}` : 'Delivery area save failed. Check admin access and Firebase rules.')
        );
    }
  };
  const saveSettings = (next: SiteSettings) => {
    setSettings(next);
    if (firebaseConfigured && session.role === 'admin') {
      void writePublicSettings(next)
        .then(() => {
          setToast('Saved store settings to Firebase');
          window.setTimeout(() => setToast(''), 2000);
        })
        .catch(err =>
          setToast(err instanceof Error ? `Settings save failed: ${err.message}` : 'Settings save failed. Check admin access and Firebase rules.')
        );
    }
  };
  const saveOrders = (next: StoreOrder[] | ((o: StoreOrder[]) => StoreOrder[])) => {
    const resolved = typeof next === 'function' ? next(orders) : next;
    setOrders(resolved);
    if (firebaseConfigured) {
      for (const order of resolved) {
        const previous = orders.find(o => o.id === order.id);
        if (!previous || JSON.stringify(previous) === JSON.stringify(order)) continue;
        if (session.role === 'admin') {
          void writeOrder(order, previous).catch(() =>
            setToast('Order update failed. Check admin access and Firebase rules.')
          );
        } else if (session.role === 'deliveryPartner' && order.status !== previous.status) {
          void updateRemoteOrderStatus(order.id, order.status).catch(() =>
            setToast('Delivery update failed. Check your assignment.')
          );
        }
      }
    }
  };

  const visibleProducts = useMemo(
    () =>
      products.filter(
        p =>
          p.isActive !== false &&
          (active === 'All Products' || p.category === active) &&
          p.name.toLowerCase().includes(query.toLowerCase())
      ),
    [products, active, query]
  );

  const categoryCount = (category: string) =>
    products.filter(
      p => p.isActive !== false && (category === 'All Products' || p.category === category)
    ).length;

  const add = (id: string) => {
    setCart(c => ({ ...c, [id]: (c[id] || 0) + 1 }));
    setToast('Added to your bag');
    window.setTimeout(() => setToast(''), 1800);
  };
  const changeQty = (id: string, amount: number) =>
    setCart(c => {
      const next = { ...c, [id]: (c[id] || 0) + amount };
      if (next[id] <= 0) delete next[id];
      return next;
    });
  const home = location.pathname === '/';

  return (
    <>
      <div className="announcement">
        <span><Sparkles size={13} /> A little warmth, a lot of flavour</span>
        <span className="announce-right">Thoughtfully blended for your kitchen <ArrowRight size={13} /></span>
      </div>
      <header className="header">
        <Link to="/" className="brand">
          <img className="brand-logo" src={mdrLogoImg} alt="MDR Spices & Masalas" />
        </Link>
        <nav>
          <Link className={home ? 'nav-active' : ''} to="/">Home</Link>
          <a href="/#products">Shop</a>
          <a href="/#how-to-cook">How to cook</a>
          <a href="/#story">Our story</a>
        </nav>
        <div className="head-actions">
          <label className="searchbox">
            <Search size={16} />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search masalas" />
          </label>
          <Link className="iconbtn" to="/account" aria-label="Your account"><CircleUserRound size={20} /></Link>
          <button type="button" className="bag-btn" onClick={() => setDrawer(true)}>
            <ShoppingBag size={17} /><span>Bag</span><b>{count}</b>
          </button>
          <button
            type="button"
            className="mobile-menu"
            onClick={() => setMobileNav(v => !v)}
            aria-label="Open menu"
          >
            {mobileNav ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      {mobileNav && (
        <div className="mobile-nav-panel">
          <Link to="/" onClick={() => setMobileNav(false)}>Home</Link>
          <a href="/#products" onClick={() => setMobileNav(false)}>Shop</a>
          <a href="/#how-to-cook" onClick={() => setMobileNav(false)}>How to cook</a>
          <a href="/#story" onClick={() => setMobileNav(false)}>Our story</a>
          <Link to="/account" onClick={() => setMobileNav(false)}>Account</Link>
          <Link to="/orders" onClick={() => setMobileNav(false)}>My orders</Link>
        </div>
      )}

      <Routes>
        <Route
          path="/admin"
          element={
            <AdminGate>
              <AdminView
                products={products}
                setProducts={saveProducts}
                areas={areas}
                setAreas={saveAreas}
                orders={orders}
                setOrders={saveOrders}
                settings={settings}
                setSettings={saveSettings}
                onUpload={uploadProductImage}
              />
            </AdminGate>
          }
        />
        <Route
          path="/products/:id"
          element={
            <ProductPage
              products={products}
              cart={cart}
              setCart={setCart}
              areas={areas}
              orders={orders}
              setOrders={setOrders}
            />
          }
        />
        <Route
          path="/cart"
          element={
            <CartPage
              products={products}
              cart={cart}
              setCart={setCart}
              areas={areas}
              orders={orders}
              setOrders={setOrders}
            />
          }
        />
        <Route
          path="/checkout"
          element={
            <CheckoutPage
              products={products}
              cart={cart}
              setCart={setCart}
              areas={areas}
              orders={orders}
              setOrders={saveOrders}
              userId={session.user?.uid}
              firebaseEnabled={firebaseConfigured}
              cashOnDeliveryEnabled={settings.cashOnDeliveryEnabled}
            />
          }
        />
        <Route path="/account" element={<AccountAccess />} />
        <Route
          path="/orders"
          element={
            <CustomerGate>
              <OrdersPage
                products={products}
                cart={cart}
                setCart={setCart}
                areas={areas}
                orders={orders}
                setOrders={setOrders}
              />
            </CustomerGate>
          }
        />
        <Route
          path="/orders/:id"
          element={
            <CustomerGate>
              <TrackPage
                products={products}
                cart={cart}
                setCart={setCart}
                areas={areas}
                orders={orders}
                setOrders={saveOrders}
                firebaseEnabled={firebaseConfigured}
              />
            </CustomerGate>
          }
        />
        <Route
          path="/delivery-partner"
          element={
            <DeliveryPartnerGate>
              <DeliveryPartnerPage
                products={products}
                cart={cart}
                setCart={setCart}
                areas={areas}
                orders={orders}
                setOrders={saveOrders}
              />
            </DeliveryPartnerGate>
          }
        />
        <Route
          path="/"
          element={
            <main>
              <section className="hero">
                <div className="hero-copy">
                  <span className="eyebrow"><span className="eyebrow-line" /> THE JOY OF COOKING, SIMPLIFIED</span>
                  <h1>Authentic flavour.<br /><em>Made easy.</em></h1>
                  <p>Bring the warmth of Indian kitchens to your table. Beautifully balanced masalas, ready when you are.</p>
                  <div className="hero-actions">
                    <a href="#products" className="button button-dark">Explore the collection <ArrowRight size={16} /></a>
                    <a href="#story" className="text-link">A little about MDR <ArrowDown size={14} /></a>
                  </div>
                  <div className="hero-proof">
                    <div className="avatar-stack"><span>✦</span><span>✿</span><span>❋</span></div>
                    <div>
                      <b>Made for moments around the table</b>
                      <small>Thoughtful blends · Effortless cooking</small>
                    </div>
                  </div>
                </div>
                <div className="hero-visual">
                  <img
                    className="hero-image"
                    src={heroMasalasImg}
                    alt="MDR Chicken Tandoori Masala, Chicken Kebab Masala, and Prawns Biryani Masala packs with fresh spices"
                  />
                  <div className="hero-stamp"><span>FROM OUR<br />KITCHEN</span><b>✳</b></div>
                  <span className="visual-caption">A good meal begins with a good blend.</span>
                </div>
                <div className="hero-bottom">
                  <span>01 / 03</span>
                  <span className="hero-scroll">SCROLL TO DISCOVER <ArrowDown size={13} /></span>
                  <span>MADE WITH CARE <span className="tiny-star">✦</span></span>
                </div>
              </section>

              <section className="benefits">
                <div><span className="benefit-icon"><Leaf /></span><p><b>Blended with care</b><small>Authentic, thoughtful recipes</small></p></div>
                <div><span className="benefit-icon"><Clock3 /></span><p><b>More time at the table</b><small>Delicious meals, made simple</small></p></div>
                <div><span className="benefit-icon"><PackageCheck /></span><p><b>Sealed in freshness</b><small>Flavour in every spoonful</small></p></div>
                <div><span className="benefit-icon"><Truck /></span><p><b>At your doorstep</b><small>Convenient home delivery</small></p></div>
              </section>

              <section className="shop-section" id="products">
                <div className="section-head">
                  <div>
                    <span className="eyebrow"><span className="eyebrow-line" /> THE MDR COLLECTION</span>
                    <h2>A blend for <em>every craving.</em></h2>
                    <p>Find your next family favourite among our thoughtfully crafted blends.</p>
                  </div>
                  <a href="#products" className="round-link" aria-label="Explore products"><ArrowUpRight /></a>
                </div>

                <div className="category-tabs">
                  {categories.map(c => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setActive(c)}
                      className={active === c ? 'tab active-tab' : 'tab'}
                    >
                      {c}
                      <span>{String(categoryCount(c)).padStart(2, '0')}</span>
                    </button>
                  ))}
                </div>

                {query && (
                  <p className="search-result">
                    Showing matches for “{query}”{' '}
                    <button type="button" onClick={() => setQuery('')}>Clear</button>
                  </p>
                )}

                <div className="product-grid">
                  {visibleProducts.map((p, i) => (
                    <ProductCard key={p.id} product={p} index={i} onAdd={add} />
                  ))}
                </div>

                {visibleProducts.length === 0 && (
                  <div className="empty-state">No blends found. Try another search or category.</div>
                )}

                <div className="center-action">
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => setActive(active === 'All Products' ? 'Biryani Masalas' : 'All Products')}
                  >
                    {active === 'All Products' ? 'Explore Biryani blends' : 'View all blends'}{' '}
                    <ArrowRight size={15} />
                  </button>
                </div>
              </section>

              <section className="steps-section" id="how-to-cook">
                <div className="section-head">
                  <div>
                    <span className="eyebrow"><span className="eyebrow-line" /> SIMPLE HOME COOKING</span>
                    <h2>Authentic taste in <em>3 easy steps.</em></h2>
                    <p>No grinding whole spices or guessing measurements—just open, cook, and serve.</p>
                  </div>
                </div>
                <div className="steps-grid">
                  <article className="step-card">
                    <div className="step-top">
                      <span className="step-num">01</span>
                      <span className="step-icon"><UtensilsCrossed size={18} /></span>
                    </div>
                    <h3>Choose &amp; prep</h3>
                    <p>Pick your favourite MDR blend and prep fresh chicken, mutton, prawns, fish, or paneer.</p>
                  </article>
                  <article className="step-card">
                    <div className="step-top">
                      <span className="step-num">02</span>
                      <span className="step-icon"><ChefHat size={18} /></span>
                    </div>
                    <h3>Add MDR masala</h3>
                    <p>Mix our balanced 100 g ready-to-cook blend with curd, oil, or ginger-garlic paste—no extra spices needed.</p>
                  </article>
                  <article className="step-card">
                    <div className="step-top">
                      <span className="step-num">03</span>
                      <span className="step-icon"><Flame size={18} /></span>
                    </div>
                    <h3>Cook &amp; serve hot</h3>
                    <p>Simmer, roast, or grill to perfection and bring rich, homestyle Indian flavour to your table.</p>
                  </article>
                </div>
              </section>

              <section className="story-section" id="story">
                <div className="story-art">
                  <img
                    className="story-image"
                    src={storyMasalasImg}
                    alt="MDR Paneer Kebab Masala, Chicken Tandoori Kebab Masala, and Chicken Mandi Masala packs with fresh spices"
                  />
                  <span className="story-note">A pinch of tradition. A generous helping of love.</span>
                </div>
                <div className="story-copy">
                  <span className="eyebrow"><span className="eyebrow-line" /> OUR TABLE, YOURS TOO</span>
                  <h2>Rooted in tradition.<br /><em>Made for today.</em></h2>
                  <p>At MDR, we believe the best meals are the ones shared. Our blends bring generations of Indian flavour into the rhythm of your everyday cooking—so you can spend less time measuring and more time making memories.</p>
                  <a href="#products" className="text-link orange-link">Get to know our blends <ArrowRight size={15} /></a>
                </div>
              </section>

              <section className="quote-section">
                <span className="quote-mark">“</span>
                <p>It’s not just about what’s on the plate.<br />It’s about who’s around the table.</p>
                <span className="quote-by">THE MDR KITCHEN</span>
              </section>
            </main>
          }
        />
        <Route
          path="*"
          element={
            <main className="not-found">
              <h1>Something delicious is on its way.</h1>
              <Link to="/">Back to the MDR kitchen</Link>
            </main>
          }
        />
      </Routes>

      <footer className="footer">
        <div className="footer-top">
          <div className="footer-brand">
            <Link to="/" className="brand">
              <img className="brand-logo footer-logo" src={mdrLogoImg} alt="MDR Spices & Masalas" />
            </Link>
            <p>Bringing the joy of authentic Indian cooking to your everyday table.</p>
          </div>
          <div>
            <b>Explore</b>
            <a href="/#products">Our collection</a>
            <a href="/#how-to-cook">How to cook</a>
            <a href="/#story">Our story</a>
          </div>
          <div>
            <b>Need a hand?</b>
            <Link to="/orders">Order history</Link>
            <Link to="/account">Your account</Link>
            <a href="mailto:hello@mdrmasalas.com">Get in touch</a>
          </div>
          <div className="newsletter">
            <b>A note from our kitchen</b>
            <p>Recipes, little joys and fresh blends. Every now and then.</p>
            <form
              onSubmit={e => {
                e.preventDefault();
                setToast('Thank you for joining our kitchen notes');
                window.setTimeout(() => setToast(''), 2400);
              }}
            >
              <input type="email" required placeholder="Your email address" />
              <button aria-label="Subscribe"><ArrowRight size={16} /></button>
            </form>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 MDR Masalas. Made with care.</span>
          <span>Good food. Good company. <span className="tiny-star">✦</span></span>
          <Link to="/delivery-partner">Delivery partner</Link>
          <Link to="/admin">Admin studio</Link>
        </div>
      </footer>

      {drawer && (
        <div className="drawer-backdrop" onClick={() => setDrawer(false)}>
          <aside className="cart-drawer" onClick={e => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span className="eyebrow">YOUR SELECTION</span>
                <h3>Your bag <span>({count})</span></h3>
              </div>
              <button type="button" className="iconbtn" onClick={() => setDrawer(false)} aria-label="Close bag">
                <X />
              </button>
            </div>
            {count === 0 ? (
              <div className="cart-empty">
                <span className="empty-bag"><ShoppingBag /></span>
                <h4>Your bag is empty</h4>
                <p>Find a blend that feels like home.</p>
                <button type="button" onClick={() => setDrawer(false)} className="button button-dark">
                  Explore blends <ArrowRight size={15} />
                </button>
              </div>
            ) : (
              <>
                <div className="drawer-items">
                  {Object.entries(cart).map(([id, qty]) => {
                    const p = products.find(x => x.id === id);
                    if (!p) return null;
                    return (
                      <div className="drawer-item" key={id}>
                        <ProductVisual product={p} />
                        <div className="drawer-product">
                          <b>{p.name}</b>
                          <small>{p.weight}</small>
                          <div className="qty">
                            <button type="button" onClick={() => changeQty(id, -1)}><Minus size={13} /></button>
                            <span>{qty}</span>
                            <button type="button" onClick={() => changeQty(id, 1)}><Plus size={13} /></button>
                          </div>
                        </div>
                        <span className="drawer-price">{money(p.price)}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="drawer-total">
                  <div><span>Subtotal</span><b>See your bag for total</b></div>
                  <small>Delivery charges depend on your configured pincode.</small>
                  <Link className="button button-dark" onClick={() => setDrawer(false)} to="/cart">
                    View bag & checkout <ArrowRight size={16} />
                  </Link>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {toast && (
        <div className="toast">
          <Check size={16} />
          {toast}
        </div>
      )}
    </>
  );
}

function ProductCard({
  product,
  index,
  onAdd,
}: {
  product: Product;
  index: number;
  onAdd: (id: string) => void;
}) {
  return (
    <article className="product-card">
      <Link to={`/products/${product.id}`} className={`product-image tone-${index % 4}`}>
        <ProductVisual product={product} />
        {product.featured && <span className="featured-pill">Popular</span>}
      </Link>
      <div className="product-info">
        <div className="product-category">
          <span>{product.category.replace(' Masalas', '').replace(' Mixes', '')}</span>
          <span className="product-rating"><Star size={12} fill="currentColor" /> {product.rating}</span>
        </div>
        <h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3>
        <p>{product.description}</p>
        <div className="product-meta">
          <div>
            <b>{money(product.price)}</b>
            <small>{product.weight || 'Pack weight'}</small>
          </div>
          <div className="product-actions">
            <Link className="detail-link" to={`/products/${product.id}`}>View details</Link>
            <button
              type="button"
              className="add-btn"
              disabled={product.price === null}
              title={product.price === null ? 'Set a price in Admin to enable ordering' : `Add ${product.name} to bag`}
              onClick={() => onAdd(product.id)}
              aria-label={`Add ${product.name} to bag`}
            >
              <Plus size={15} />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function AdminView({
  products,
  setProducts,
  areas,
  setAreas,
  orders,
  setOrders,
  settings,
  setSettings,
  onUpload,
}: {
  products: Product[];
  setProducts: (p: Product[]) => void;
  areas: DeliveryArea[];
  setAreas: (p: DeliveryArea[]) => void;
  orders: StoreOrder[];
  setOrders: (p: StoreOrder[]) => void;
  settings: SiteSettings;
  setSettings: (s: SiteSettings) => void;
  onUpload: (file: File, id: string) => Promise<string>;
}) {
  const [section, setSection] = useState('Dashboard');
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Product | null>(null);
  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [uploadError, setUploadError] = useState('');
  const menu = ['Dashboard', 'Products', 'Categories', 'Orders', 'Customers', 'Delivery', 'Image URLs', 'Settings'];
  const [newArea, setNewArea] = useState({
    pincode: '',
    city: '',
    area: '',
    deliveryCharge: '',
    minimumOrderValue: '',
    freeDeliveryThreshold: '',
    estimatedDeliveryTime: '',
  });

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  const customers = Array.from(new Set(orders.map(o => o.mobile)))
    .map(mobile => orders.find(o => o.mobile === mobile))
    .filter((o): o is StoreOrder => Boolean(o));

  const startEdit = (p: Product) => {
    setUploadError('');
    setDraft({ ...p });
    setEditing(p.id);
  };
  const startNew = () => {
    setUploadError('');
    const p: Product = {
      id: `mdr-${Date.now()}`,
      name: 'New MDR product',
      category: categories[1],
      description: '',
      price: null,
      weight: '',
      rating: 4.8,
      imageUrl: '',
      isActive: true,
    };
    setDraft(p);
    setEditing(p.id);
  };
  const save = () => {
    if (!draft) return;
    setProducts(
      products.some(p => p.id === draft.id)
        ? products.map(p => (p.id === draft.id ? draft : p))
        : [...products, draft]
    );
    setEditing(null);
    setDraft(null);
    if (!firebaseConfigured) {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    }
  };

  const exportCatalog = () => {
    const blob = new Blob([JSON.stringify(products, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mdr-products-catalog.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importCatalog = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error('Invalid catalog file.');
        setProducts(parsed as Product[]);
        setSaved(true);
        window.setTimeout(() => setSaved(false), 2000);
      } catch {
        setUploadError('Could not import catalog JSON. Choose a valid mdr-products-catalog.json file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <main className="admin-page">
      <aside className="admin-sidebar">
        <Link to="/" className="brand">
          <img className="brand-logo admin-logo" src={mdrLogoImg} alt="MDR Spices & Masalas" />
          <span><small>ADMIN STUDIO</small></span>
        </Link>
        <div className="admin-profile">
          <span className="admin-avatar">M</span>
          <span><b>MDR Kitchen</b><small>Store administrator</small></span>
        </div>
        <small className="sidebar-label">WORKSPACE</small>
        {menu.map((m, i) => (
          <button
            type="button"
            key={m}
            onClick={() => setSection(m)}
            className={section === m ? 'side-item side-active' : 'side-item'}
          >
            <span>{['▦', '⬡', '▤', '🛒', '♙', '♧', '▧', '⚙'][i]}</span>
            {m}
            {m === 'Products' && <small>{products.length}</small>}
          </button>
        ))}
        <Link to="/" className="back-store">← Back to storefront</Link>
      </aside>

      <section className="admin-content">
        <header className="admin-top">
          <div>
            <span className="eyebrow">
              {firebaseConfigured ? 'CONNECTED TO FIREBASE' : 'LOCAL PREVIEW · DATA SAVED IN THIS BROWSER'}
            </span>
            <h1>{section === 'Dashboard' ? 'Good morning, Kitchen.' : section}</h1>
          </div>
          <span className="preview-pill">
            <span /> {firebaseConfigured ? 'Live store' : 'Local preview'}
          </span>
        </header>

        {!firebaseConfigured && (
          <div className="admin-notice">
            <strong>Browser-only preview:</strong> Product images and edits made here are saved in this browser&apos;s local storage only (so images added in Microsoft Edge won&apos;t appear in Chrome automatically). Use <em>Export / Import catalog</em> below to copy products between browsers, or add your Firebase Web App config in <code>.env.local</code> for shared cloud sync.
          </div>
        )}

        {section === 'Dashboard' ? (
          <>
            <div className="admin-stats">
              <div><span className="stat-icon">⬡</span><b>{products.length}</b><small>Total products</small></div>
              <div><span className="stat-icon">♧</span><b>{orders.length}</b><small>Total orders</small></div>
              <div><span className="stat-icon dark-stat">♙</span><b>{new Set(orders.map(o => o.mobile)).size}</b><small>Customers</small></div>
              <div><span className="stat-icon dark-stat">₹</span><b>{money(orders.reduce((s, o) => s + o.total, 0))}</b><small>Revenue</small></div>
            </div>
            <div className="admin-main-grid">
              <div className="admin-panel">
                <div className="panel-heading">
                  <div><span className="eyebrow">YOUR COLLECTION</span><h2>Product catalogue</h2></div>
                  <button type="button" className="mini-action" onClick={() => setSection('Products')}>
                    Manage products <ArrowRight size={14} />
                  </button>
                </div>
                <div className="admin-table">
                  <div className="table-row table-header">
                    <span>PRODUCT</span><span>CATEGORY</span><span>PRICE</span><span>STATUS</span><span></span>
                  </div>
                  {products.slice(0, 6).map(p => (
                    <div className="table-row" key={p.id}>
                      <span className="table-product">
                        <span className="tiny-product">
                          {p.imageUrl ? <img src={p.imageUrl} alt={p.name} /> : <ChefHat size={14} />}
                        </span>
                        {p.name}
                      </span>
                      <span>{p.category.replace(' Masalas', '')}</span>
                      <span>{money(p.price)}</span>
                      <span><i className="status-dot" /> {p.isActive === false ? 'Hidden' : 'Active'}</span>
                      <button type="button" onClick={() => startEdit(p)} aria-label={`Edit ${p.name}`}>Edit</button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="admin-panel admin-shortcuts">
                <span className="eyebrow">QUICK ACCESS</span>
                <h2>Admin navigation</h2>
                {menu.slice(0, 7).map((m, i) => (
                  <button type="button" key={m} onClick={() => setSection(m)}>
                    <span>{['▦', '⬡', '▤', '🛒', '♙', '♧', '▧'][i]}</span>
                    {m}
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : section === 'Products' || section === 'Image URLs' ? (
          <div className="admin-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">EDITABLE CATALOGUE</span>
                <h2>{section === 'Image URLs' ? 'Product image URLs' : 'Manage products'}</h2>
              </div>
              <div className="admin-toolbar">
                <button type="button" className="mini-action" onClick={exportCatalog}>
                  <Download size={14} /> Export JSON
                </button>
                <label className="mini-action import-label">
                  <Upload size={14} /> Import JSON
                  <input
                    type="file"
                    accept="application/json"
                    hidden
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) importCatalog(f);
                    }}
                  />
                </label>
                <button type="button" className="mini-action primary-mini" onClick={startNew}>
                  <Plus size={14} /> Add product
                </button>
              </div>
            </div>
            <div className="admin-table">
              {products.map(p => (
                <div className="table-row" key={p.id}>
                  <span className="table-product">
                    <span className="tiny-product">
                      {p.imageUrl ? <img src={p.imageUrl} alt={p.name} /> : <ChefHat size={14} />}
                    </span>
                    {p.name}
                  </span>
                  <span>{p.category}</span>
                  <span>{money(p.price)}</span>
                  <button type="button" className="mini-action" onClick={() => startEdit(p)}>
                    {section === 'Image URLs' ? 'Edit image' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    className="delete-product"
                    onClick={() => setProducts(products.filter(x => x.id !== p.id))}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : section === 'Delivery' ? (
          <div className="admin-panel">
            <div className="panel-heading">
              <div><span className="eyebrow">CONFIGURABLE SERVICE AREA</span><h2>Delivery coverage</h2></div>
              <span className="muted">{areas.length} areas</span>
            </div>
            <form
              className="area-form"
              onSubmit={e => {
                e.preventDefault();
                if (!/^\d{6}$/.test(newArea.pincode)) return;
                setAreas([
                  ...areas,
                  {
                    id: `area-${Date.now()}`,
                    pincode: newArea.pincode,
                    city: newArea.city,
                    area: newArea.area,
                    deliveryCharge: Number(newArea.deliveryCharge) || 0,
                    minimumOrderValue: Number(newArea.minimumOrderValue) || 0,
                    freeDeliveryThreshold: newArea.freeDeliveryThreshold
                      ? Number(newArea.freeDeliveryThreshold)
                      : null,
                    estimatedDeliveryTime: newArea.estimatedDeliveryTime || 'To be confirmed',
                    isServiceable: true,
                  },
                ]);
                setNewArea({
                  pincode: '',
                  city: '',
                  area: '',
                  deliveryCharge: '',
                  minimumOrderValue: '',
                  freeDeliveryThreshold: '',
                  estimatedDeliveryTime: '',
                });
              }}
            >
              <input
                required
                maxLength={6}
                placeholder="6-digit pincode"
                value={newArea.pincode}
                onChange={e => setNewArea({ ...newArea, pincode: e.target.value.replace(/\D/g, '') })}
              />
              <input
                required
                placeholder="City"
                value={newArea.city}
                onChange={e => setNewArea({ ...newArea, city: e.target.value })}
              />
              <input
                required
                placeholder="Area"
                value={newArea.area}
                onChange={e => setNewArea({ ...newArea, area: e.target.value })}
              />
              <input
                required
                type="number"
                min="0"
                placeholder="Delivery ₹"
                value={newArea.deliveryCharge}
                onChange={e => setNewArea({ ...newArea, deliveryCharge: e.target.value })}
              />
              <input
                type="number"
                min="0"
                placeholder="Minimum order ₹"
                value={newArea.minimumOrderValue}
                onChange={e => setNewArea({ ...newArea, minimumOrderValue: e.target.value })}
              />
              <input
                type="number"
                min="0"
                placeholder="Free delivery from ₹"
                value={newArea.freeDeliveryThreshold}
                onChange={e => setNewArea({ ...newArea, freeDeliveryThreshold: e.target.value })}
              />
              <input
                placeholder="Estimated time"
                value={newArea.estimatedDeliveryTime}
                onChange={e => setNewArea({ ...newArea, estimatedDeliveryTime: e.target.value })}
              />
              <button className="button button-dark">Add service area</button>
            </form>
            {areas.length === 0 ? (
              <p className="muted">All 6-digit pincodes are accepted by default. Add specific pincodes above only if you want custom delivery charges or minimum order rules.</p>
            ) : (
              areas.map(a => (
                <div className="area-row" key={a.id}>
                  <b>{a.pincode}</b>
                  <span>{a.area}, {a.city}</span>
                  <span>{money(a.deliveryCharge)}</span>
                  <span>{a.estimatedDeliveryTime}</span>
                  <button type="button" onClick={() => setAreas(areas.filter(x => x.id !== a.id))}>Remove</button>
                </div>
              ))
            )}
          </div>
        ) : section === 'Orders' ? (
          <div className="admin-panel">
            <div className="panel-heading">
              <div><span className="eyebrow">ORDER QUEUE</span><h2>Orders</h2></div>
              <Link className="mini-action" to="/delivery-partner">Partner view <ArrowRight size={14} /></Link>
            </div>
            {orders.length === 0 ? (
              <p className="muted">No orders have been placed yet.</p>
            ) : (
              orders
                .slice()
                .reverse()
                .map(o => (
                  <div className="admin-order-row" key={o.id}>
                    <div>
                      <b>{o.id}</b>
                      <small>{o.name} · {o.mobile}</small>
                      <small>{o.address}, {o.pincode}</small>
                    </div>
                    <b>{money(o.total)}</b>
                    <select
                      value={o.status}
                      onChange={e =>
                        setOrders(
                          orders.map(x =>
                            x.id === o.id ? { ...x, status: e.target.value as StoreOrder['status'] } : x
                          )
                        )
                      }
                    >
                      {['placed', 'confirmed', 'processing', 'packed', 'shipped', 'delivered', 'cancelled'].map(
                        s => (
                          <option key={s}>{s}</option>
                        )
                      )}
                    </select>
                    <input
                      className="partner-assign"
                      placeholder="Delivery partner UID"
                      defaultValue={o.deliveryPartnerId || ''}
                    />
                    <button
                      type="button"
                      className="mini-action"
                      onClick={e => {
                        const input = e.currentTarget.previousElementSibling as HTMLInputElement;
                        setOrders(
                          orders.map(x =>
                            x.id === o.id ? { ...x, deliveryPartnerId: input.value || undefined } : x
                          )
                        );
                      }}
                    >
                      Assign
                    </button>
                    <Link to={`/orders/${o.id}`}>Track</Link>
                  </div>
                ))
            )}
          </div>
        ) : section === 'Customers' ? (
          <div className="admin-panel">
            <div className="panel-heading">
              <div><span className="eyebrow">CUSTOMER DIRECTORY</span><h2>Customers from orders</h2></div>
              <span className="muted">{customers.length} customers</span>
            </div>
            {customers.length === 0 ? (
              <p className="muted">Customer details will appear when orders are placed.</p>
            ) : (
              customers.map(c => (
                <div className="area-row" key={c.mobile}>
                  <b>{c.name}</b>
                  <span>{c.mobile} · {c.email || 'No email'}</span>
                  <span>{orders.filter(o => o.mobile === c.mobile).length} orders</span>
                  <span>Last order: {new Date(c.createdAt).toLocaleDateString()}</span>
                </div>
              ))
            )}
          </div>
        ) : section === 'Categories' ? (
          <div className="admin-panel">
            <div className="panel-heading">
              <div><span className="eyebrow">PRODUCT ORGANIZATION</span><h2>Categories</h2></div>
            </div>
            {categories.slice(1).map(c => (
              <div className="area-row" key={c}>
                <b>{c}</b>
                <span>{products.filter(p => p.category === c).length} products</span>
              </div>
            ))}
          </div>
        ) : section === 'Settings' ? (
          <div className="admin-panel settings-panel">
            <span className="eyebrow">STORE CONFIGURATION</span>
            <h2>Public store settings</h2>
            <p className="muted">Only enter public contact details here. Never store API secrets or payment credentials in this public settings document.</p>
            <label>Brand name<input value={settingsDraft.brandName} onChange={e => setSettingsDraft({ ...settingsDraft, brandName: e.target.value })} /></label>
            <label>Customer support phone<input value={settingsDraft.contactNumber} onChange={e => setSettingsDraft({ ...settingsDraft, contactNumber: e.target.value })} /></label>
            <label>Customer support email<input type="email" value={settingsDraft.email} onChange={e => setSettingsDraft({ ...settingsDraft, email: e.target.value })} /></label>
            <label className="featured-check">
              <input
                type="checkbox"
                checked={settingsDraft.cashOnDeliveryEnabled}
                onChange={e => setSettingsDraft({ ...settingsDraft, cashOnDeliveryEnabled: e.target.checked })}
              />{' '}
              Enable Cash on Delivery
            </label>
            <button type="button" className="button button-dark" onClick={() => setSettings(settingsDraft)}>
              Save store settings <Check size={15} />
            </button>
            <p className="field-note">Online payments remain unavailable until a trusted payment integration is added.</p>
          </div>
        ) : (
          <div className="admin-panel admin-placeholder">
            <div className="delivery-icon"><PackageCheck /></div>
            <h2>{section} workspace</h2>
            <p>{section} records stay private to this local preview until a protected Firebase Web App and role-based access are configured.</p>
          </div>
        )}

        {editing && draft && (
          <div className="modal-backdrop" onClick={() => setEditing(null)}>
            <div className="edit-modal" onClick={e => e.stopPropagation()}>
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">CATALOGUE DETAILS</span>
                  <h2>{products.some(p => p.id === draft.id) ? 'Edit product' : 'Add product'}</h2>
                </div>
                <button type="button" className="iconbtn" onClick={() => setEditing(null)}><X /></button>
              </div>
              <label>
                Product name
                <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
              </label>
              <label>
                Category
                <select value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value })}>
                  {categories.slice(1).map(c => <option key={c}>{c}</option>)}
                </select>
              </label>
              <div className="edit-row">
                <label>
                  Price (₹)
                  <input
                    type="number"
                    min="0"
                    placeholder="Not supplied"
                    value={draft.price ?? ''}
                    onChange={e => setDraft({ ...draft, price: e.target.value ? Number(e.target.value) : null })}
                  />
                </label>
                <label>
                  Weight
                  <input value={draft.weight} onChange={e => setDraft({ ...draft, weight: e.target.value })} />
                </label>
              </div>
              <label>
                Description
                <textarea rows={3} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} />
              </label>
              <label>
                Product image URL (1:1 square recommended)
                <input
                  type="url"
                  placeholder="https://…"
                  value={draft.imageUrl}
                  onChange={e => setDraft({ ...draft, imageUrl: e.target.value })}
                />
              </label>
              <label>
                {firebaseConfigured ? 'Upload image to Firebase Storage' : 'Upload local image (1:1 preview)'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setUploadError('Processing image…');
                      void onUpload(f, draft.id)
                        .then(url => {
                          setDraft(current => (current ? { ...current, imageUrl: url } : current));
                          setUploadError('Image ready. Click "Save product details" to apply.');
                        })
                        .catch(err =>
                          setUploadError(err instanceof Error ? err.message : 'Upload failed.')
                        );
                    }
                  }}
                />
              </label>
              {uploadError && <small className="field-note">{uploadError}</small>}
              {draft.imageUrl && (
                <img className="admin-image-preview" src={draft.imageUrl} alt="Product preview" />
              )}
              <label className="featured-check">
                <input
                  type="checkbox"
                  checked={!!draft.featured}
                  onChange={e => setDraft({ ...draft, featured: e.target.checked })}
                />{' '}
                Featured product
              </label>
              <label className="featured-check">
                <input
                  type="checkbox"
                  checked={draft.isActive !== false}
                  onChange={e => setDraft({ ...draft, isActive: e.target.checked })}
                />{' '}
                Visible in storefront
              </label>
              <small className="field-note">Prices, weights and official 1:1 packaging images can be updated anytime.</small>
              <button type="button" className="button button-dark full-btn" onClick={save}>
                Save product details <Check size={16} />
              </button>
            </div>
          </div>
        )}

        {saved && (
          <div className="toast">
            <Check size={16} />
            Product catalogue updated
          </div>
        )}
      </section>
    </main>
  );
}

export default App;
