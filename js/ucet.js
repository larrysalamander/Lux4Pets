/* Lux4Pets – registrace, přihlášení, účet a okno se slevou.

   UKÁZKA: dokud nejsou vyplněné všechny tři hodnoty v UCTY, nic se neodesílá. Účet je jen „jako“,
   drží se v této záložce prohlížeče a heslo se nikam neukládá.

   OSTRÝ PROVOZ: účty vede služba Supabase a roboty hlídá Cloudflare Turnstile. Postup je v README.
   Sem patří jen veřejné klíče. Tajné klíče (service_role, sb_secret_, tajný klíč Turnstile) sem NIKDY nepatří. */
(() => {
const UCTY = {
  url: '',       // adresa projektu, třeba 'https://abcdefgh.supabase.co'
  klic: '',      // veřejný klíč, začíná sb_publishable_
  turnstile: ''  // veřejný klíč webu z Cloudflare Turnstile
};

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ostry = !!(UCTY.url && UCTY.klic && UCTY.turnstile);
const KEY = 'lux4pets-ucet', PREDEM = 'lux4pets-predvyplneni', OKNO = 'lux4pets-nabidka';
const zde = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') + '.html'; // GitHub Pages umí stránku i bez .html
$$('[data-ucty]').forEach(e => { e.hidden = (e.dataset.ucty === 'ano') !== ostry; });

/* ---- uložený účet: v ukázce jen do zavření záložky, naostro do odhlášení ---- */
const sklad = () => ostry ? localStorage : sessionStorage;
let nouze = null; // prohlížeč ukládání zakázal: účet platí jen na této stránce
let ja = null;    // čí účet tahle stránka ukazuje; v jiné záložce se mezitím může přihlásit někdo jiný
const nacti = () => { try { return JSON.parse(sklad().getItem(KEY)) ?? nouze; } catch { return nouze; } };
const kdo = (u = nacti()) => u ? u.id ?? u.email : null;
const uloz = u => { ja = kdo(u); nouze = null; try { u ? sklad().setItem(KEY, JSON.stringify(u)) : sklad().removeItem(KEY); } catch { nouze = u; } };
const zustava = () => { if (kdo() !== ja) throw new Chyba('jiny_ucet'); };
const dopln = zmeny => { zustava(); uloz({ ...nacti(), ...zmeny }); };
const naZacatku = ja = kdo();

class Chyba extends Error { constructor(kod, stav) { super(kod); this.kod = kod; this.stav = stav; } }

/* ---- spojení se Supabase, bez knihovny ---- */
async function volej(cesta, { metoda = 'POST', telo, token } = {}) {
  let r, o;
  try {
    r = await fetch(UCTY.url + cesta, {
      method: metoda, signal: AbortSignal.timeout(15000),
      headers: { apikey: UCTY.klic, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: telo && JSON.stringify(telo)
    });
    const text = await r.text(); // přerušená odpověď není prázdná odpověď
    try { o = JSON.parse(text || '{}') ?? {}; } catch (e) { if (r.ok) throw e; o = {}; }
  } catch { throw new Chyba('spojeni'); }
  // server přihlášení už neuznává: zapomenout ho, jinak by se Účet a Přihlášení přehazovaly dokola
  if (token && (r.status === 401 || ['bad_jwt', 'session_not_found', 'session_expired', 'user_not_found'].includes(o.error_code ?? o.code))) { if (nacti()?.token === token) uloz(null); throw new Chyba('session_expired'); }
  if (!r.ok) throw new Chyba(o.error_code ?? (typeof o.code === 'string' ? o.code : null) ?? (r.status === 429 ? 'over_request_rate_limit' : r.status === 401 ? 'session_expired' : 'neznama'), r.status);
  return o;
}
const relace = (o, uzivatel = o.user) => ({ id: uzivatel.id, token: o.access_token, obnova: o.refresh_token, do: Date.now() + o.expires_in * 1000, email: uzivatel.email, data: uzivatel.user_metadata ?? {} });
const robot = t => ({ gotrue_meta_security: { captcha_token: t } });
const adresa = s => encodeURIComponent(new URL(s, location.href).href.split(/[?#]/)[0]);

// platný token; o obnovu se stará vždy jen jedna záložka, obnovovací klíč jde použít jen jednou
async function token() {
  const zajisti = async () => {
    const u = nacti();
    if (!u) throw new Chyba('session_expired');
    zustava();
    if (u.do - Date.now() > 60000) return u.token;
    try {
      const n = relace(await volej('/auth/v1/token?grant_type=refresh_token', { telo: { refresh_token: u.obnova } }));
      zustava(); uloz(n); return n.token;
    } catch (e) {
      // odhlásit jen tehdy, když server obnovu opravdu odmítl, ne při výpadku
      if (![400, 401, 403, 404, 422].includes(e.stav)) throw e;
      zustava(); uloz(null); throw new Chyba('session_expired');
    }
  };
  return navigator.locks ? navigator.locks.request(KEY, zajisti) : zajisti();
}

const pockej = () => new Promise(r => setTimeout(r, 350)); // ukázka: ať je vidět, že tlačítko pracuje
const sluzba = ostry ? {
  /** Vrátí true, když je účet hned přihlášený; false, když se čeká na potvrzení e-mailu. */
  async registruj(email, heslo, data, t) {
    const o = await volej(`/auth/v1/signup?redirect_to=${adresa('ucet.html')}`, { telo: { email, password: heslo, data, ...robot(t) } });
    if (!o.access_token) return false;
    uloz(relace(o)); return true;
  },
  async prihlas(email, heslo, t) { uloz(relace(await volej('/auth/v1/token?grant_type=password', { telo: { email, password: heslo, ...robot(t) } }))); },
  async zapomenute(email, t) { await volej(`/auth/v1/recover?redirect_to=${adresa('nove-heslo.html')}`, { telo: { email, ...robot(t) } }); },
  async noveHeslo(heslo) { await volej('/auth/v1/user', { metoda: 'PUT', token: await token(), telo: { password: heslo } }); },
  async zmen(data) {
    const o = await volej('/auth/v1/user', { metoda: 'PUT', token: await token(), telo: { data } });
    dopln({ data: o.user_metadata });
  },
  async obnov() { const o = await volej('/auth/v1/user', { metoda: 'GET', token: await token() }); if (!o.email) throw new Chyba('neznama'); dopln({ email: o.email, data: o.user_metadata ?? {} }); },
  async odhlas() { try { await volej('/auth/v1/logout?scope=local', { token: await token() }); } catch {} uloz(null); },
  async smaz() { await volej('/rest/v1/rpc/smaz_muj_ucet', { token: await token(), telo: {} }); uloz(null); }
} : {
  async registruj(email, heslo, data) { await pockej(); uloz({ email, data }); return true; },
  async prihlas(email) { await pockej(); uloz({ email, data: {} }); },
  async zapomenute() { await pockej(); },
  async noveHeslo() { await pockej(); },
  async zmen(data) { await pockej(); dopln({ data: { ...nacti().data, ...data } }); },
  async obnov() {},
  async odhlas() { uloz(null); },
  async smaz() { await pockej(); uloz(null); }
};

const TEXTY = {
  spojeni: 'Nepodařilo se spojit se serverem. Zkontrolujte připojení a zkuste to znovu.',
  invalid_credentials: 'E-mail nebo heslo nesedí. Zkuste to znovu, nebo si nastavte nové heslo.',
  email_not_confirmed: 'Nejdřív prosím potvrďte svůj e-mail. Odkaz jsme vám poslali při registraci.',
  weak_password: 'Tohle heslo je příliš slabé. Zvolte delší nebo méně obvyklé.',
  same_password: 'Nové heslo musí být jiné než to dosavadní.',
  email_address_invalid: 'Tenhle e-mail nejde použít. Zkontrolujte, jestli v něm není překlep.',
  captcha_failed: 'Ověření proti robotům neprošlo. Zkuste ho prosím znovu.',
  over_email_send_rate_limit: 'E-mail jsme vám před chvílí poslali. Další si vyžádejte za pár minut.',
  over_request_rate_limit: 'Pokusů bylo moc rychle za sebou. Zkuste to za pár minut.',
  user_already_exists: 'Účet s tímto e-mailem už existuje. Zkuste se přihlásit.',
  reauthentication_needed: 'Kvůli bezpečnosti se prosím odhlaste, znovu přihlaste a heslo změňte pak.',
  session_expired: 'Přihlášení vypršelo. Přihlaste se prosím znovu.',
  jiny_ucet: 'V jiné záložce se mezitím přihlásil jiný účet. Obnovte prosím stránku.',
  neznama: 'Něco se nepovedlo. Zkuste to prosím za chvíli znovu.'
};
const vysvetli = e => TEXTY[e.kod] ?? TEXTY.neznama;

/* ---- co z účtu potřebuje zbytek webu ---- */
LX.ucet = {
  prihlasen: () => !!nacti(),
  /** Sleva v Kč z ceny zboží. Naostro ji musí znovu spočítat a ověřit obchod, prohlížeči se věřit nedá. */
  sleva: castka => nacti() ? Math.round(castka * LX.sleva / 100) : 0
};
$$('[data-ucet-odkaz]').forEach(a => { if (nacti()) a.href = 'ucet.html'; });
$$('[data-sleva]').forEach(e => { e.textContent = `${LX.sleva}\u00a0%`; });

/* ---- společná pole: stejná v okně se slevou, při registraci i v účtu ---- */
const poleOsoba = (p, email) => `
  <div class="pul"><label for="${p}-jmeno">Jméno</label><input type="text" id="${p}-jmeno" name="jmeno" autocomplete="given-name" maxlength="80" required data-chyba="Vyplňte jméno."></div>
  <div class="pul"><label for="${p}-prijmeni">Příjmení</label><input type="text" id="${p}-prijmeni" name="prijmeni" autocomplete="family-name" maxlength="80" required data-chyba="Vyplňte příjmení."></div>
  ${email ? `<div><label for="${p}-mail">E-mail</label><input type="email" id="${p}-mail" name="email" autocomplete="email" maxlength="254" required data-chyba="Vyplňte e-mail ve tvaru jana@example.cz."></div>` : ''}
  <div class="pul"><label for="${p}-nar">Narozeniny mazlíčka <small>(nepovinné)</small></label><input type="date" id="${p}-nar" name="narozeniny" min="1990-01-01" max="${new Date().toISOString().slice(0, 10)}" autocomplete="off"></div>
  <div class="pul"><label for="${p}-zvire">Pes, nebo kočka? <small>(nepovinné)</small></label><select id="${p}-zvire" name="zvire" autocomplete="off"><option value="">Nevybráno</option><option value="pes">Pes</option><option value="kocka">Kočka</option><option value="oba">Mám oba</option></select></div>`;
const poleSouhlasy = p => `
  <div class="souhlasy" role="group" aria-label="Dobrovolné souhlasy">
    <label class="souhlas-r"><input type="checkbox" id="${p}-novinky" name="novinky" autocomplete="off"><span><b>Novinky e-mailem</b>Chci dostávat novinky a&nbsp;nabídky Lux4Pets.</span></label>
    <label class="souhlas-r"><input type="checkbox" id="${p}-mereni" name="mereni" autocomplete="off"><span><b>Měření e-mailů</b>Souhlasím, abyste viděli, jestli e-mail otevřu a&nbsp;na co v&nbsp;něm kliknu.</span></label>
  </div>`;
$$('[data-pole]').forEach(e => { e.innerHTML = e.dataset.pole === 'souhlasy' ? poleSouhlasy(e.dataset.p) : poleOsoba(e.dataset.p, e.dataset.pole === 'vse'); });

const cti = f => {
  const e = f.elements;
  return { jmeno: e.jmeno.value.trim(), prijmeni: e.prijmeni.value.trim(), narozeniny: e.narozeniny.value, zvire: e.zvire.value, novinky: e.novinky.checked, mereni: e.mereni.checked };
};
const vypln = (f, d) => {
  for (const k of ['jmeno', 'prijmeni', 'email', 'narozeniny', 'zvire']) if (f.elements[k] && typeof d[k] === 'string') f.elements[k].value = d[k];
  for (const k of ['novinky', 'mereni']) if (f.elements[k]) f.elements[k].checked = d[k] === true;
};
// k souhlasu patří datum a znění, aby šel později doložit; datum se mění jen se změnou volby
const ZNENI = '2026-12-30';
const seSouhlasy = (d, drive = {}) => {
  const o = { ...d, znam_souhlasu: { ...drive.znam_souhlasu } };
  for (const k of ['novinky', 'mereni']) if (d[k] !== (drive[k] === true)) o.znam_souhlasu[k] = [...(o.znam_souhlasu[k] ?? []), { ano: d[k], kdy: new Date().toISOString(), zneni: ZNENI }].slice(-10); // historie, starší záznam se nepřepisuje
  return o;
};

/* ---- ochrana proti robotům ---- */
let skript;
const turnstile = () => skript ??= new Promise((ok, ne) => {
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onload = () => ok(window.turnstile); s.onerror = () => { skript = null; ne(new Chyba('spojeni')); };
  document.head.append(s);
});
const OBRAZKY = [['přepravka', 'prepravka'], ['podložka', 'podlozka'], ['pelíšek', 'cave']]; // sedátko tu není, jde splést s pelíškem
const zamichej = p => p.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/** Vloží ověření do prvku a vrátí { over(), znovu() }. over() dá token, nebo ukáže chybu a vrátí null. */
function ochrana(e) {
  const chyba = t => { const c = $('.chyba', e); c.textContent = t; };
  if (ostry) {
    e.innerHTML = '<div class="turnstile"></div><p class="chyba" role="alert"></p>';
    let t = null, id;
    turnstile().then(ts => {
      id = ts.render($('.turnstile', e), {
        sitekey: UCTY.turnstile, language: 'cs', theme: 'light', size: e.clientWidth < 300 ? 'compact' : 'flexible',
        callback: x => { t = x; chyba(''); }, 'expired-callback': () => { t = null; }, 'timeout-callback': () => { t = null; },
        'error-callback': () => { t = null; chyba('Ověření proti robotům se nenačetlo. Obnovte stránku, případně vypněte blokování reklam.'); return true; }
      });
    }).catch(() => chyba('Ověření proti robotům se nenačetlo. Zkontrolujte připojení a obnovte stránku.'));
    return {
      over() { if (!t) chyba('Počkejte prosím na ověření proti robotům, případně ho potvrďte.'); return t; },
      znovu() { t = null; if (id !== undefined) window.turnstile.reset(id); } // token platí jen na jedno použití
    };
  }
  let spravne;
  const nova = () => {
    const v = zamichej(OBRAZKY); spravne = v[Math.floor(Math.random() * 3)][0];
    $('b', e).textContent = spravne;
    $('.robot-r', e).innerHTML = v.map(([n, id]) => `<label><input type="radio" name="robot" value="${n}" autocomplete="off"><img src="${LX.imgMale(id, zamichej(LX.product(id).colors)[0])}" width="700" height="700" alt="${n}"></label>`).join('');
  };
  e.innerHTML = '<fieldset class="robot" aria-describedby="robot-ch"><legend>Nejste robot? <span>Vyberte obrázek, na kterém je <b></b>.</span></legend><div class="robot-r"></div><p class="chyba" id="robot-ch" role="alert"></p></fieldset>';
  e.addEventListener('change', () => chyba(''));
  nova();
  return {
    over() {
      const v = $('input:checked', e)?.value;
      if (v === spravne) return 'ukazka';
      if (v) nova();
      chyba(v ? `To není ono. Teď vyberte obrázek, na kterém je ${spravne}.` : 'Vyberte jeden z obrázků.');
      return null;
    },
    znovu: nova
  };
}

/* ---- formuláře ---- */
const HLASKY = 'lux4pets-hlaska'; // zpráva pro stránku, na kterou se přechází
const predej = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const prevezmi = k => { try { const v = JSON.parse(sessionStorage.getItem(k)); sessionStorage.removeItem(k); return v; } catch { return null; } };

/** Obslouží formulář: kontrola polí, ověření proti robotům, jedno odeslání naráz, srozumitelná chyba. */
function obsluz(f, prace) {
  const o = $('[data-robot]', f), hlidac = o && (ostry || o.dataset.robot === 'vzdy') ? ochrana(o) : null;
  const tl = $('button[type=submit]', f), zprava = $('.zprava', f);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if (tl.getAttribute('aria-disabled') === 'true') return;
    zprava.textContent = ''; zprava.classList.remove('dobre');
    if (!LX.zkontroluj(f)) return;
    const t = hlidac ? hlidac.over() : null;
    if (hlidac && !t) { $('input', o)?.focus({ preventScroll: true }); o.scrollIntoView({ block: 'nearest' }); return; }
    const popis = tl.textContent;
    tl.setAttribute('aria-disabled', 'true'); tl.textContent = 'Chvilku…';
    try { await prace(t, h => { zprava.textContent = h; zprava.classList.add('dobre'); }); }
    catch (x) {
      const pole = f.elements[{ weak_password: 'heslo', same_password: 'heslo', email_address_invalid: 'email', user_already_exists: 'email' }[x.kod]];
      if (pole) { LX.chybaPole(pole, vysvetli(x)); pole.focus(); hlidac?.znovu(); return; }
      zprava.textContent = vysvetli(x); zprava.focus(); hlidac?.znovu(); if (x.kod === 'session_expired') setTimeout(() => location.replace('prihlaseni.html'), 2500);
    }
    finally { tl.removeAttribute('aria-disabled'); tl.textContent = popis; }
  });
  // heslo jde ukázat, ať se dá zkontrolovat
  $$('.heslo button', f).forEach(b => b.addEventListener('click', () => {
    const i = b.previousElementSibling, vidi = i.type === 'password';
    i.type = vidi ? 'text' : 'password'; b.textContent = vidi ? 'Skrýt' : 'Ukázat'; b.setAttribute('aria-label', vidi ? 'Skrýt heslo' : 'Ukázat heslo');
  }));
}
const doKosiku = () => new URLSearchParams(location.search).get('zpet') === 'kosik';
const dal = () => location.replace(doKosiku() ? 'kosik.html' : 'ucet.html');
const hotovo = h => { $('#ucet-form').hidden = true; h.hidden = false; h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'center' }); };

// odkaz z e-mailu (potvrzení registrace, nové heslo) přinese přihlášení za znakem #; z adresy hned zmizí
async function zOdkazu() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!ostry || !(h.has('access_token') || h.has('error'))) return null;
  history.replaceState(null, '', location.pathname);
  if (h.has('error')) return 'chyba';
  try {
    const o = { access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600 };
    uloz(relace(o, await volej('/auth/v1/user', { metoda: 'GET', token: o.access_token })));
    return h.get('type') ?? 'ok';
  } catch (e) {
    if (e.kod !== 'spojeni') return 'chyba';
    history.replaceState(null, '', `${location.pathname}#${h}`); // odkaz jde použít jen jednou, po obnovení stránky se zkusí znovu
    return 'spojeni';
  }
}

if (doKosiku()) $$('main a').forEach(a => { if (/^(registrace|prihlaseni|nove-heslo)\.html$/.test(a.getAttribute('href'))) a.href += '?zpet=kosik'; });

const stranky = {
  'registrace.html'() {
    if (nacti()) return location.replace('ucet.html');
    const f = $('#registrace'); vypln(f, prevezmi(PREDEM) ?? {});
    obsluz(f, async t => {
      const mail = f.elements.email.value.trim();
      if (await sluzba.registruj(mail, f.elements.heslo.value, seSouhlasy(cti(f)), t)) { predej(HLASKY, doKosiku() ? 'Účet je hotový a sleva je odečtená.' : 'Účet je hotový, vítejte u nás.'); return dal(); }
      f.reset(); $('#potvrdit-mail').textContent = mail; hotovo($('#potvrdit'));
    });
  },
  'prihlaseni.html'() {
    if (nacti()) return dal();
    const h = prevezmi(HLASKY); if (h) { $('#hlaska').textContent = h; $('#hlaska').hidden = false; }
    const f = $('#prihlaseni');
    obsluz(f, async t => { await sluzba.prihlas(f.elements.email.value.trim(), f.elements.heslo.value, t); dal(); });
  },
  async 'nove-heslo.html'() {
    const druh = await zOdkazu(), z = $('#zadost'), n = $('#nastavit');
    if (druh === 'chyba') $('.zprava', z).textContent = 'Odkaz už neplatí nebo byl použitý. Pošlete si nový.';
    if (druh === 'spojeni') $('.zprava', z).textContent = 'Nepodařilo se spojit se serverem. Zkontrolujte připojení a obnovte stránku.';
    const menim = druh === 'recovery' || (!druh && !!nacti()); // přihlášený si heslo mění rovnou, ale ne po nepovedeném odkazu
    z.hidden = menim; n.hidden = !menim;
    if (menim) $('h1').textContent = 'Nové heslo';
    obsluz(z, async t => { await sluzba.zapomenute(z.elements.email.value.trim(), t); hotovo($('#odeslano')); });
    obsluz(n, async () => { await sluzba.noveHeslo(n.elements.heslo.value); predej(HLASKY, 'Heslo je změněné.'); location.replace('ucet.html'); });
  },
  async 'ucet.html'() {
    const druh = await zOdkazu();
    if (druh === 'spojeni') { $('#hlaska').textContent = 'Nepodařilo se spojit se serverem. Zkontrolujte připojení a obnovte stránku.'; $('#hlaska').hidden = false; return; }
    if (!nacti()) { if (druh === 'chyba') predej(HLASKY, 'Odkaz už neplatí nebo byl použitý. Zkuste se přihlásit.'); return location.replace('prihlaseni.html'); }
    try { await sluzba.obnov(); } catch (e) { if (e.kod === 'session_expired') { predej(HLASKY, TEXTY.session_expired); return location.replace('prihlaseni.html'); } }
    const f = $('#udaje-f'), u = nacti();
    $('#ucet-mail').textContent = u.email; vypln(f, u.data); $('#ucet').hidden = false;
    const h = prevezmi(HLASKY) ?? (druh === 'signup' ? 'E-mail je potvrzený, účet je hotový.' : null);
    if (h) { $('#hlaska').textContent = h; $('#hlaska').hidden = false; }
    obsluz(f, async (t, dobre) => { await sluzba.zmen(seSouhlasy(cti(f), nacti()?.data)); dobre('Uloženo.'); });
    $('#odhlasit').addEventListener('click', async () => { await sluzba.odhlas(); predej(HLASKY, 'Jste odhlášeni.'); location.replace('prihlaseni.html'); });
    const s = $('#smazat'), p = $('#smazat-opravdu');
    s.addEventListener('click', () => { p.hidden = false; s.hidden = true; $('#smazat-text').focus(); });
    $('#smazat-ne').addEventListener('click', () => { p.hidden = true; s.hidden = false; s.focus(); });
    obsluz(p, async () => { await sluzba.smaz(); predej(HLASKY, 'Účet je smazaný.'); location.replace('prihlaseni.html'); });
  },
  'kosik.html'() {
    const u = nacti(); if (!u) return;
    const h = prevezmi(HLASKY); if (h) { $('#hlaska').textContent = h; $('#hlaska').hidden = false; }
    const j = $('#o-jmeno'), m = $('#o-mail');
    j.value ||= [u.data.jmeno, u.data.prijmeni].filter(Boolean).join(' '); m.value ||= u.email;
  }
};

// přihlášení nebo odhlášení v jiné záložce a návrat tlačítkem Zpět
if (ostry) addEventListener('storage', e => { if (e.key === KEY || e.key === null) { if (kdo() !== ja) location.reload(); } });
addEventListener('pageshow', e => { if (e.persisted && kdo() !== naZacatku) location.reload(); });

/* ---- okno se slevou pro nové zákazníky ----
   Ukáže se jednou za 30 dní na úvodu, v kolekci a u výrobků, a to až po chvíli prohlížení. */
function okno() {
  if (nacti() || !$('.uvod, .triptych, #det')) return;
  try { if (Date.now() - localStorage.getItem(OKNO) < 30 * 864e5) return; } catch { return; } // bez paměti by otravovalo na každé stránce
  const zacatek = Date.now(), CEKEJ = 12000;
  let casovac;
  const ukaz = () => {
    const lista = $('.souhlas:not([hidden])'), pise = document.activeElement?.matches('input,textarea,select');
    if (lista || pise || document.hidden || $('#menu.otevreno')) { casovac = setTimeout(ukaz, 4000); return; } // nerušit, zkusit později
    removeEventListener('scroll', posun);
    otevri();
  };
  const posun = () => { if (Date.now() - zacatek > 5000 && scrollY > innerHeight * 1.5) { clearTimeout(casovac); ukaz(); } };
  casovac = setTimeout(ukaz, CEKEJ);
  addEventListener('scroll', posun, { passive: true });
}
function otevri() {
  const d = document.createElement('dialog');
  d.className = 'nabidka'; d.dataset.g = 'bila'; d.setAttribute('aria-labelledby', 'nabidka-h');
  d.innerHTML = `
    <button class="zavrit" type="button" aria-label="Zavřít"></button>
    <div class="nabidka-obr" data-g="safran"><img src="${LX.imgMale('basket', 'hneda')}" width="700" height="700" alt=""></div>
    <form novalidate>
      <div><h2 id="nabidka-h" tabindex="-1">Sleva ${LX.sleva}&nbsp;% na první nákup</h2><p>Založte si u&nbsp;nás účet a&nbsp;slevu vám odečteme v&nbsp;košíku.</p></div>
      <div class="pole-f">${poleOsoba('n', true)}</div>
      ${poleSouhlasy('n')}
      <p class="pozn">Slevu dostanete i&nbsp;bez těchto souhlasů. Kdykoli je změníte ve svém účtu. Víc v&nbsp;<a href="osobni-udaje.html">zásadách ochrany osobních údajů</a>.</p>
      <div class="nabidka-tl"><button class="tl" type="submit">Pokračovat k&nbsp;heslu</button><button class="text-tl" type="button" data-ne>Ne, děkuji</button></div>
    </form>`;
  document.body.append(d);
  const f = $('form', d), zavri = () => d.close();
  $('.zavrit', d).addEventListener('click', zavri); $('[data-ne]', d).addEventListener('click', zavri);
  let dole = false; // zavřít jen když stisk začal i skončil mimo okno, ne při tažení textu ven
  d.addEventListener('pointerdown', e => { dole = e.target === d; });
  d.addEventListener('click', e => { if (dole && e.target === d) zavri(); });
  // pamatuje se jen datum, kdy návštěvník okno zavřel
  const pamatuj = () => { try { localStorage.setItem(OKNO, Date.now()); } catch {} };
  d.addEventListener('close', () => { pamatuj(); d.remove(); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    if (!LX.zkontroluj(f)) return;
    pamatuj(); predej(PREDEM, { ...cti(f), email: f.elements.email.value.trim() }); // do adresy osobní údaje nepatří
    location.href = 'registrace.html';
  });
  d.showModal(); $('h2', d).focus(); // ne do pole, na mobilu by hned vyskočila klávesnice
}

document.addEventListener('DOMContentLoaded', () => { stranky[zde]?.(); okno(); });
})();
