/* Lux4Pets – nabídka a košík.
   Ceny, sklad a dopravu měňte tady. Stránky si je při načtení převezmou odsud. */
window.LX = (() => {
  const colors = {
    bezova: { name: 'Béžová' },
    hneda:  { name: 'Přírodní hnědá' },
    seda:   { name: 'Šedá' },
    safran: { name: 'Šafránová' }
  };

  // Ceny v Kč včetně DPH. stock = UKÁZKOVÝ počet kusů skladem, nahraďte skutečným.
  // color = barva, ve které se výrobek ukáže jako první.
  const products = [
    { id: 'cave',   name: 'Cave',   price: 1290, stock: 12, color: 'safran' },
    { id: 'nook',   name: 'Nook',   price: 1490, stock: 12, color: 'bezova' },
    { id: 'basket', name: 'Basket', price: 1690, stock: 6,  color: 'hneda' }
  ];

  // UKÁZKOVÉ ceny dopravy, nahraďte ceníkem dopravce.
  const shipping = [
    { id: 'box',   name: 'Výdejní místo',   price: 89 },
    { id: 'kuryr', name: 'Kurýr na adresu', price: 129 }
  ];

  const product = id => products.find(p => p.id === id);
  const img = (id, color) => `img/${id}-${color}.webp`;
  const imgMale = (id, color) => `img/${id}-${color}-700.webp`;
  const url = (id, color) => `${id}.html` + (color && color !== product(id).color ? `?barva=${color}` : '');
  const czk = n => n.toLocaleString('cs-CZ').replace(/\s/g, '\u00a0') + '\u00a0Kč';
  const kusy = n => n + '\u00a0' + (n === 1 ? 'kus' : n >= 2 && n <= 4 ? 'kusy' : 'kusů');

  /* ---- košík: ukládá se jen v prohlížeči návštěvníka ---- */
  const KEY = 'lux4pets-kosik';
  let items = [];

  // uložený košík se vždy znovu ověří proti nabídce a skladu
  const load = () => {
    const out = [], left = Object.fromEntries(products.map(p => [p.id, p.stock]));
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      for (const i of Array.isArray(raw) ? raw : []) {
        if (!i || !product(i.id) || !Object.hasOwn(colors, i.color) || !Number.isInteger(i.qty)) continue;
        if (out.some(o => o.id === i.id && o.color === i.color)) continue;
        const qty = Math.min(i.qty, left[i.id]);
        if (qty > 0) { out.push({ id: i.id, color: i.color, qty }); left[i.id] -= qty; }
      }
    } catch { return items; } // bez úložiště platí košík v paměti
    return out;
  };
  items = load();

  const subs = [];
  const oznam = () => subs.forEach(f => f());
  let neulozeno = false; // prohlížeč zápis odmítl: platí košík v paměti, starý uložený ho nesmí přepsat
  const nacti = () => { if (!neulozeno) items = load(); };
  const changed = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); neulozeno = false; } catch { neulozeno = true; } oznam(); };
  const obnov = () => { nacti(); oznam(); };
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) obnov(); }); // změna v jiné záložce
  addEventListener('pageshow', e => { if (e.persisted) obnov(); });                    // návrat tlačítkem Zpět

  const inModel = (id, except) => items.reduce((s, i) => s + (i.id === id && i !== except ? i.qty : 0), 0);

  const cart = {
    list: () => items.map(i => ({ ...i, product: product(i.id), colorName: colors[i.color].name, total: i.qty * product(i.id).price })),
    count: () => items.reduce((s, i) => s + i.qty, 0),
    sum: () => items.reduce((s, i) => s + i.qty * product(i.id).price, 0),
    /** Přidá kusy a vrátí, kolik jich skutečně přibylo (hlídá sklad). */
    add(id, color, qty = 1) {
      nacti(); // jiná záložka mohla košík mezitím změnit
      const n = Math.min(qty, product(id).stock - inModel(id));
      if (n <= 0) { oznam(); return 0; }
      const f = items.find(i => i.id === id && i.color === color);
      if (f) f.qty += n; else items.push({ id, color, qty: n });
      changed();
      return n;
    },
    /** Nastaví počet kusů, 0 položku odebere. */
    set(id, color, qty) {
      nacti();
      const f = items.find(i => i.id === id && i.color === color);
      if (!f) return oznam();
      const n = Math.min(Math.max(0, Math.floor(qty) || 0), product(id).stock - inModel(id, f));
      if (n) f.qty = n; else items = items.filter(i => i !== f);
      changed();
    },
    ulozeno: () => !neulozeno,
    onChange(f) { subs.push(f); f(); }
  };

  return { colors, products, product, shipping, img, imgMale, url, czk, kusy, cart };
})();
