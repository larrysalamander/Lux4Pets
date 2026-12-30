/* Lux4Pets – ovládání stránek. Každá část se spustí jen tam, kde má na stránce své prvky. */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

// barva výrobku -> barva plochy, na které je vždy dobře vidět
const PLOCHA = { bezova: 'malina', hneda: 'ruzova', seda: 'safran', safran: 'svestka', tortora: 'svestka', ruzova: 'svestka', zelena: 'ruzova', modra: 'safran' };
const barva = Object.fromEntries(LX.products.map(p => [p.id, p.color]));
const aktivni = document.body.dataset.vyrobek; // vyplněné jen na stránce výrobku
const hlavicka = $('#hlavicka'), klid = matchMedia('(prefers-reduced-motion: reduce)');

/* ---- ceny z obchod.js ---- */
$$('[data-cena]').forEach(e => { e.textContent = LX.czk(LX.product(e.dataset.cena).price); });
$$('[data-cena-dopravy]').forEach(e => { e.textContent = LX.czk(LX.shipping.find(s => s.id === e.dataset.cenaDopravy).price); });

/* ---- menu na mobilu ---- */
const menu = $('#menu'), menuTl = $('.menu-tl');
const prepni = o => { menu.classList.toggle('otevreno', o); menuTl.setAttribute('aria-expanded', o); menuTl.textContent = o ? 'Zavřít' : 'Menu'; };
const zavri = () => prepni(false);
menuTl.addEventListener('click', () => prepni(!menu.classList.contains('otevreno')));
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('otevreno')) { zavri(); menuTl.focus(); } });
document.addEventListener('click', e => { if (!e.target.closest('header') || e.target.closest('#menu a')) zavri(); });
hlavicka.addEventListener('focusout', e => { if (e.relatedTarget && !hlavicka.contains(e.relatedTarget)) zavri(); }); // jinak by menu zakrylo další prvky
addEventListener('pagehide', zavri);

/* ---- barvy výrobků ---- */
const obrazek = (o, id, b) => { o.srcset = `${LX.imgMale(id, b)} 700w, ${LX.img(id, b)} 1400w`; o.src = LX.img(id, b); };
const mackni = o => { o.classList.remove('mackni'); void o.offsetWidth; o.classList.add('mackni'); };
// spodní lišta na mobilu říká přesně to, co její tlačítko přidá
const popisNakupu = () => {
  const n = +$('#det-krok input').value;
  $('#nakup-stav').textContent = `${LX.product(aktivni).name}, ${LX.colors[barva[aktivni]].name.toLowerCase()}${n > 1 ? ', ' + LX.kusy(n) : ''}`;
};
function obarvi(id, b, hrat) {
  const zmena = barva[id] !== b;
  barva[id] = b;
  $$(`[data-vz="${id}"]`).forEach(f => {
    $('[data-nazev]', f).textContent = LX.colors[b].name;
    $$('input', f).forEach(i => { i.checked = i.value === b; }); // srovná i volbu, kterou si prohlížeč pamatuje
  });
  if (!zmena) return;
  $$(`.pole[data-id="${id}"]`).forEach(e => {
    e.dataset.g = PLOCHA[b];
    const o = $('[data-obr]', e); obrazek(o, id, b); if (hrat) mackni(o);
    $$('[data-odkaz]', e).forEach(a => { a.href = LX.url(id, b); });
  });
  if (aktivni === id) {
    $('#det').dataset.g = hlavicka.dataset.g = PLOCHA[b];
    const o = $('#det-img'); obrazek(o, id, b); if (hrat) mackni(o);
    o.alt = o.alt.replace(/barva .+? \(/, `barva ${LX.colors[b].name.toLowerCase()} (`);
    popisNakupu();
    // barva zůstane v adrese, takže odkaz na výrobek jde poslat i s ní; u souboru otevřeného z disku to prohlížeč nedovolí
    if (hrat) try { history.replaceState(null, '', LX.url(id, b)); } catch {}
  }
}
const zAdresy = new URLSearchParams(location.search).get('barva');
LX.products.forEach(p => obarvi(p.id, p.id === aktivni && p.colors.includes(zAdresy) ? zAdresy : p.color));
document.addEventListener('change', e => {
  const f = e.target.closest('[data-vz]'); if (!f) return;
  obarvi(f.dataset.vz, e.target.value, true);
  if (f.closest('#det')) $('#det-stav').textContent = '';
});

/* ---- vložení do košíku ---- */
function letDoKose(obr) {
  const cil = $('#pocet');
  if (klid.matches || !obr?.animate) return;
  const a = obr.getBoundingClientRect(), b = cil.getBoundingClientRect(), k = obr.cloneNode();
  if (a.bottom < 0 || a.top > innerHeight) return; // obrázek není vidět, nemá odkud letět
  k.removeAttribute('id'); k.alt = ''; k.className = 'leti';
  Object.assign(k.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
  document.body.append(k);
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
  k.animate([{ transform: 'none' }, { transform: `translate(${dx * .55}px,${dy * .75}px) scale(.4) rotate(-8deg)`, offset: .55 }, { transform: `translate(${dx}px,${dy}px) scale(.03)` }], { duration: 620, easing: 'cubic-bezier(.5,0,.4,1)' }).onfinish = () => {
    k.remove(); cil.animate([{ transform: 'none' }, { transform: 'scale(1.3,1.15)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  };
}
const PLNO = 'V košíku už máte všechny kusy, které jsou skladem.';
const doKosiku = () => LX.cart.ulozeno() ? ' <a href="kosik.html">Přejít do košíku</a>' : ' Prohlížeč ale košík neukládá, na další stránce bude prázdný.';
document.addEventListener('click', e => {
  const t = e.target.closest('[data-koupit]'); if (!t) return;
  const id = t.dataset.koupit, k = t.closest('.pole'), n = LX.cart.add(id, barva[id]);
  $('.stav', k).innerHTML = (n ? `Přidáno do košíku: ${LX.product(id).name}, ${LX.colors[barva[id]].name.toLowerCase()}.` : PLNO) + doKosiku();
  if (n) letDoKose($('[data-obr]', k));
});

/* ---- stránka výrobku ---- */
if (aktivni) {
  const p = LX.product(aktivni), krok = $('#det-krok'), pocet = $('input', krok);
  const srovnej = () => {
    const v = Math.min(p.stock, Math.max(1, Math.floor(Number(pocet.value)) || 1));
    pocet.value = v; pocet.max = p.stock; popisNakupu();
    $('[data-o="-1"]', krok).setAttribute('aria-disabled', v <= 1);
    $('[data-o="1"]', krok).setAttribute('aria-disabled', v >= p.stock);
    return v;
  };
  pocet.value = 1; srovnej();
  krok.addEventListener('click', e => { const o = e.target.dataset.o; if (o) { pocet.value = srovnej() + +o; srovnej(); } });
  pocet.addEventListener('change', srovnej);
  const kup = () => {
    const chci = srovnej(), n = LX.cart.add(p.id, barva[p.id], chci);
    $('#det-stav').innerHTML = (n ? `Přidáno do košíku: ${p.name}, ${LX.colors[barva[p.id]].name.toLowerCase()}, ${LX.kusy(n)}.${n < chci ? ' Víc kusů skladem není.' : ''}` : PLNO) + doKosiku();
    $('#nakup-stav').innerHTML = !LX.cart.ulozeno() ? 'Prohlížeč košík neukládá.' : n ? '<a href="kosik.html">Přejít do košíku</a>' : 'Víc kusů skladem není. <a href="kosik.html">Košík</a>';
    if (n) letDoKose($('#det-img'));
  };
  $('#det-koupit').addEventListener('click', kup); $('#nakup-tl').addEventListener('click', kup);

  // spodní lišta na mobilu
  const vidim = new Set();
  const hlidac = new IntersectionObserver(z => {
    z.forEach(e => vidim[e.isIntersecting ? 'add' : 'delete'](e.target));
    $('#nakup').classList.toggle('videt', !vidim.size);
  }, { rootMargin: `-${hlavicka.offsetHeight + 40}px 0px 0px` }); // tlačítko pod přilepenou hlavičkou vidět není
  hlidac.observe($('#det-koupit')); hlidac.observe($('footer'));
}

/* ---- filtr kolekce ---- */
const filtry = $$('[data-filtr]');
if (filtry.length) {
  const filtruj = f => {
    filtry.forEach(b => b.setAttribute('aria-pressed', b.dataset.filtr === f));
    let n = 0;
    $$('.triptych .pole').forEach(e => { const ok = !f || e.dataset.pro.split(',').includes(f); e.hidden = !ok; n += ok; });
    $('#filtr-stav').textContent = n === 1 ? 'Zobrazen 1 model' : `Zobrazeny ${n} modely`;
  };
  filtry.forEach(b => b.addEventListener('click', () => filtruj(b.dataset.filtr)));
}

/* ---- počet v hlavičce ---- */
LX.cart.onChange(() => {
  const n = LX.cart.count();
  $('#pocet').textContent = $('#pocet').dataset.n = n; $('#kos').setAttribute('aria-label', `Košík, ${LX.kusy(n)}`);
});

/* ---- stránka košíku ---- */
const polozky = $('#polozky');
if (polozky) {
  let doprava = LX.shipping[0].id;
  const soucet = () => {
    const s = LX.shipping.find(x => x.id === doprava);
    $('#s-ks').textContent = LX.kusy(LX.cart.count()); $('#s-zbozi').textContent = LX.czk(LX.cart.sum());
    $('#s-dopn').textContent = s.name; $('#s-dop').textContent = LX.czk(s.price);
    const sleva = LX.ucet.sleva(LX.cart.sum()), celkem = LX.czk(LX.cart.sum() - sleva + s.price);
    $('#s-slevar').hidden = !sleva; $('#s-sleva').textContent = `−${LX.czk(sleva)}`; $('#s-nabidka').hidden = LX.ucet.prihlasen();
    $$('[data-celkem]').forEach(e => { e.textContent = celkem; });
    if (soucet.byl && soucet.byl !== celkem) $('#s-hlas').textContent = `Celkem ${celkem}`; // pro čtečky, při otevření stránky mlčí
    soucet.byl = celkem;
    $$('[data-dop]').forEach(e => { e.hidden = e.dataset.dop !== doprava; });
  };
  $('#doprava').innerHTML = LX.shipping.map(s => `<label><input type="radio" name="doprava" value="${s.id}" autocomplete="off"${s.id === doprava ? ' checked' : ''}><span>${s.name}</span><span>${LX.czk(s.price)}</span></label>`).join('');
  $('#doprava').addEventListener('change', e => { doprava = e.target.value; soucet(); });

  const radek = i => {
    const k = `${i.id} ${i.color}`, popis = `${i.product.name}, ${i.colorName}`;
    return `<li class="polozka">
      <span class="kulate" data-g="${PLOCHA[i.color]}"><img src="${LX.imgMale(i.id, i.color)}" width="700" height="700" alt=""></span>
      <div><h2><a href="${LX.url(i.id, i.color)}">${i.product.name}</a></h2><p>${i.colorName}<br>${LX.czk(i.product.price)} za kus</p></div>
      <div class="pol-r">
        <div class="krok" role="group" aria-label="Počet: ${popis}"><button type="button" data-f="${k} -" data-k="${k}" aria-label="Ubrat kus">−</button><input type="number" min="1" max="${i.product.stock}" inputmode="numeric" data-f="${k} i" data-k="${k}" aria-label="Počet"><button type="button" data-f="${k} +" data-k="${k}" aria-label="Přidat kus">+</button></div>
        <button class="text-tl" type="button" data-f="${k} x" data-k="${k}" data-q="0">Odebrat<span class="sr"> ${popis}</span></button><span class="cena"></span>
      </div></li>`;
  };
  LX.cart.onChange(() => {
    const n = LX.cart.count(), l = LX.cart.list(), fokus = document.activeElement?.dataset?.f;
    $('#kosik-prazdny').hidden = !!n; $('#kosik-plny').hidden = !n;
    hlavicka.dataset.g = n ? 'ruzova' : 'malina';
    // seznam se staví znovu jen při přidání nebo odebrání položky; jinak se mění hodnoty na místě, aby se neztratil fokus ani kliknutí
    const klice = l.map(i => `${i.id} ${i.color}`).join();
    if (polozky.dataset.klice !== klice) { polozky.dataset.klice = klice; polozky.innerHTML = l.map(radek).join(''); }
    l.forEach((i, x) => {
      const li = polozky.children[x], [min, plus] = $$('.krok button', li);
      const plno = l.reduce((s, y) => s + (y.id === i.id ? y.qty : 0), 0) >= i.product.stock;
      min.dataset.q = i.qty - 1; min.setAttribute('aria-disabled', i.qty < 2);
      plus.dataset.q = i.qty + 1; plus.setAttribute('aria-disabled', plno);
      $('.krok input', li).value = i.qty; $('.cena', li).textContent = LX.czk(i.total);
    });
    soucet();
    // odebraná položka měla fokus: přesune se na nadpis
    if (fokus && !document.activeElement?.dataset?.f) $(n ? '#kosik-plny h1' : '#kosik-prazdny h1').focus({ preventScroll: true });
  });
  // odebranou položku jde vrátit; nabídka zmizí s další změnou košíku nebo když zákazník začne vyplňovat objednávku
  const vratit = $('#vratit'), vratitP = $('p', vratit), vratitTl = $('button', vratit);
  let odebrano = null;
  const nabidni = i => {
    odebrano = i;
    vratit.classList.toggle('videt', !!i); vratitTl.hidden = !i;
    vratitP.textContent = i ? `Odebráno: ${i.product.name}, ${i.colorName.toLowerCase()}.` : '';
  };
  vratitTl.addEventListener('click', () => {
    const i = odebrano; nabidni(null);
    const n = LX.cart.add(i.id, i.color, i.qty, i.kam);
    // jiná záložka mohla mezitím zabrat sklad
    if (n < i.qty) { vratit.classList.add('videt'); vratitP.textContent = n ? `Víc kusů skladem není. Vráceno: ${LX.kusy(n)}.` : 'Vrátit nejde, všechny kusy už máte v košíku.'; }
    ($(`[data-f="${i.id} ${i.color} x"]`) ?? $('#kosik-plny h1')).focus();
  });
  $('#objednavka').addEventListener('focusin', () => nabidni(null));

  polozky.addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
    const [id, color] = b.dataset.k.split(' '), l = LX.cart.list(), kam = l.findIndex(i => i.id === id && i.color === color);
    LX.cart.set(id, color, +b.dataset.q);
    nabidni(+b.dataset.q || kam < 0 ? null : { ...l[kam], kam });
    if (odebrano) vratitTl.focus({ preventScroll: true });
  });
  // prázdné pole nechá 1 kus, odebírá jen tlačítko Odebrat
  polozky.addEventListener('change', e => { if (e.target.dataset.k) nabidni(null), LX.cart.set(...e.target.dataset.k.split(' '), Math.max(1, Math.floor(+e.target.value) || 1)); });
}

/* ---- formuláře: UKÁZKA, nic se neodesílá ---- */
/** Ukáže chybu pod polem a přidá ji k jeho popisu; prázdný text chybu zruší. */
LX.chybaPole = (i, text) => {
  let c = $(`#${i.id}-ch`);
  if (!c) { c = document.createElement('p'); c.className = 'chyba'; c.id = `${i.id}-ch`; (i.closest('.souhlas-r, .heslo') ?? i).after(c); i.setAttribute('aria-describedby', `${c.id} ${i.getAttribute('aria-describedby') ?? ''}`.trim()); }
  c.textContent = text;
  if (text) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
};
function zkontroluj(f) {
  let prvni = null;
  [...f.elements].filter(i => i.required || i.type === 'date').forEach(i => { // i pole, která k formuláři patří jen přes form="…"
    if (i.closest('[hidden]')) return;
    if (i.type === 'date') { // nepovinné, ale napůl vyplněné nebo budoucí datum by se tiše ztratilo
      LX.chybaPole(i, i.validity.valid ? '' : 'Zadejte skutečné datum, které už bylo, nebo pole nechte prázdné.');
      if (!i.validity.valid) prvni ??= i;
      return;
    }
    const v = i.type === 'checkbox' ? i.checked && 'ano' : i.value.trim(), ok = v && (i.type !== 'email' || /^\S+@\S+\.\S+$/.test(v)) && (!i.pattern || new RegExp(`^(?:${i.pattern})$`).test(v));
    LX.chybaPole(i, ok ? '' : i.dataset.chyba);
    if (!ok) prvni ??= i;
  });
  prvni?.focus();
  return !prvni;
}
LX.zkontroluj = zkontroluj; // používá i ucet.js
// chyba zmizí, jakmile návštěvník pole opraví
document.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid')) LX.chybaPole(e.target, ''); });
$$('form[data-hotovo]').forEach(f => {
  const h = $(`#${f.dataset.hotovo}`), k = $(`[data-patri="${f.id}"]`); // k = část formuláře, která na stránce stojí mimo něj
  const ukaz = hotovo => { f.hidden = hotovo; h.hidden = !hotovo; if (k) k.hidden = hotovo; };
  f.addEventListener('submit', e => {
    e.preventDefault();
    if (!zkontroluj(f)) return;
    ukaz(true); h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'center' });
  });
  $('button', h).addEventListener('click', () => { ukaz(false); $('input', f).focus(); });
});

/* ---- animace při posouvání ---- */
const uvod = $('.hraj .scena picture');
if (uvod) {
  // úvod dohrál, nebo ho zrušilo vypnutí pohybu v systému: pomocné vrstvy už nejsou potřeba
  const uklid = () => { document.documentElement.classList.remove('hraj'); $$('.vrstva, .pad').forEach(o => o.remove()); };
  Promise.all((uvod.getAnimations?.() ?? []).map(a => a.finished)).then(uklid, uklid);
}
if (!klid.matches && 'IntersectionObserver' in window) {
  const zvirata = '.kocka, .foto svg', ozij = o => { o.classList.remove('zije'); void o.getBoundingClientRect(); o.classList.add('zije'); };
  const prichod = new IntersectionObserver(z => z.forEach(({ isIntersecting, target: o }) => {
    if (!isIntersecting) return;
    prichod.unobserve(o);
    if (o.matches(zvirata)) return ozij(o);
    o.classList.replace('ceka', 'prisel');
    // po dohrání třídu sundat, ať nepřekáží reakci na najetí myší a změnu barvy
    setTimeout(() => o.classList.remove('prisel', 'vstup'), 1300);
  }), { rootMargin: '0px 0px -40px' });
  $$('.pole-obr, .strih h2, .fakta > div, .volba li, .proc-dira').forEach(o => {
    // co je při otevření vidět, zůstane v klidu; skryté části (třeba prázdný košík) a stránky ke čtení taky
    if (o.closest('.info') || !o.getClientRects().length || o.getBoundingClientRect().top < innerHeight) return;
    if (!o.matches('.pole-obr')) { o.classList.add('vstup'); if (!o.matches('h2')) o.style.setProperty('--i', [...o.parentNode.children].indexOf(o)); }
    o.classList.add('ceka'); prichod.observe(o);
  });
  $$(zvirata).forEach(o => { prichod.observe(o); o.addEventListener('mouseenter', () => ozij(o)); });
}

/* ---- obrázek z karty přejede na stránku výrobku (kde to prohlížeč umí) ---- */
document.addEventListener('click', e => {
  if (!e.target.closest('a')) return;
  // odkaz mimo kartu jméno smaže, jinak by se po návratu zpět spároval obrázek jiného výrobku
  const o = e.target.closest('[data-odkaz]') && $('[data-obr]', e.target.closest('.pole'));
  $$('[data-obr], #det-img').forEach(x => { x.style.viewTransitionName = x === o ? 'vyrobek' : 'none'; });
});

// barevné přechody zapnout až po načtení, jinak by stránka při otevření přebarvila hlavičku
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('pripraveno')));
})();
