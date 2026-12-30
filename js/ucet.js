/* Lux4Pets – registrace, přihlášení, účet a okno se slevou.

   UKÁZKA: dokud není vyplněný klíč TURNSTILE, nic se neodesílá. Účet je jen „jako“,
   drží se v této záložce prohlížeče a heslo se nikam neukládá.

   OSTRÝ PROVOZ: účty vede server ve složce api/ na hostingu VEDOS a roboty hlídá Cloudflare Turnstile.
   Postup je v README. Sem patří jen veřejný klíč (Site Key), tajný klíč patří do api/nastaveni.php. */
(() => {
const TURNSTILE = ''; // veřejný klíč webu z Cloudflare Turnstile, začíná 0x

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ostry = !!TURNSTILE;
const KEY = 'lux4pets-ucet', PREDEM = 'lux4pets-predvyplneni', OKNO = 'lux4pets-nabidka';
const zde = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') + '.html'; // GitHub Pages umí stránku i bez .html
$$('[data-ucty]').forEach(e => { e.hidden = (e.dataset.ucty === 'ano') !== ostry; });

/* ---- uložený účet: v ukázce jen do zavření záložky, naostro do odhlášení ----
   Naostro je to jen kopie údajů pro zobrazení. Samotné přihlášení drží cookie, ke které se skripty nedostanou. */
const sklad = () => ostry ? localStorage : sessionStorage;
let nouze = null; // prohlížeč ukládání zakázal: účet platí jen na této stránce
let ja = null;    // čí účet tahle stránka ukazuje; v jiné záložce se mezitím může přihlásit někdo jiný
const nacti = () => { try { return JSON.parse(sklad().getItem(KEY)) ?? nouze; } catch { return nouze; } };
const kdo = (u = nacti()) => u ? u.id ?? u.email : null;
const uloz = u => { ja = kdo(u); nouze = null; try { u ? sklad().setItem(KEY, JSON.stringify(u)) : sklad().removeItem(KEY); } catch { nouze = u; } };
const zustava = () => { if (kdo() !== ja) throw new Chyba('jiny_ucet'); };
const dopln = zmeny => { zustava(); uloz({ ...nacti(), ...zmeny }); };
const naZacatku = ja = kdo();

class Chyba extends Error { constructor(kod) { super(kod); this.kod = kod; } }

/* ---- spojení se serverem ---- */
async function volej(akce, telo = {}) {
  let r, o;
  try {
    r = await fetch(`api/ucet.php?akce=${akce}`, {
      method: 'POST', credentials: 'same-origin', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(telo)
    });
    const text = await r.text(); // přerušená odpověď není prázdná odpověď
    try { o = JSON.parse(text); } catch (e) { if (r.ok) throw e; o = {}; }
  } catch { throw new Chyba('spojeni'); }
  if (!r.ok) throw new Chyba(o.chyba ?? 'neznama');
  return o;
}
// jen pro přihlášené; server porovná, že jde o účet, který je vidět na stránce
async function volejMuj(akce, telo = {}) {
  zustava();
  if (!nacti()) throw new Chyba('prihlaseni');
  try { return await volej(akce, { ...telo, ucet: ja }); }
  catch (e) { if (e.kod === 'prihlaseni' && kdo() === ja) uloz(null); throw e; } // jinak by se Účet a Přihlášení přehazovaly dokola
}

const pockej = () => new Promise(r => setTimeout(r, 350)); // ukázka: ať je vidět, že tlačítko pracuje
const sluzba = ostry ? {
  /** Vrátí true, když je účet hned přihlášený; false, když se čeká na potvrzení e-mailu. */
  async registruj(email, heslo, data, robot) { await volej('registrace', { email, heslo, data, robot }); return false; },
  async potvrd(klic) { await volej('potvrzeni', { klic }); },
  async prihlas(email, heslo, robot) { uloz(await volej('prihlaseni', { email, heslo, robot })); },
  async zapomenute(email, robot) { await volej('zapomenute', { email, robot }); },
  async obnovHeslo(klic, heslo) { await volej('obnova', { klic, heslo }); },
  async zmenHeslo(stare, heslo) { await volejMuj('heslo', { stare, heslo }); },
  async zmen(data) { dopln(await volejMuj('zmena', { data })); },
  /** Srovná kopii údajů se serverem: platí účet, který uznává on. */
  async obnov() {
    try { const u = await volej('ja'); zustava(); uloz(u); }
    catch (e) { if (e.kod === 'prihlaseni' && kdo() === ja) uloz(null); throw e; }
  },
  async odhlas() { await volej('odhlaseni'); uloz(null); },
  async smaz() { await volejMuj('smazani'); uloz(null); }
} : {
  async registruj(email, heslo, data) { await pockej(); uloz({ email, data }); return true; },
  async prihlas(email) { await pockej(); uloz({ email, data: {} }); },
  async zapomenute() { await pockej(); },
  async zmenHeslo() { await pockej(); },
  async zmen(data) { await pockej(); dopln({ data: { ...nacti().data, ...data } }); },
  async obnov() {},
  async odhlas() { uloz(null); },
  async smaz() { await pockej(); uloz(null); }
};

const TEXTY = {
  spojeni: 'Nepodařilo se spojit se serverem. Zkontrolujte připojení a zkuste to znovu.',
  udaje: 'E-mail nebo heslo nesedí. Zkuste to znovu, nebo si nastavte nové heslo.',
  slabe_heslo: 'Tohle heslo je příliš slabé. Zvolte delší nebo méně obvyklé.',
  dlouhe_heslo: 'Tohle heslo je příliš dlouhé. Zkraťte ho asi na 60 znaků.',
  stejne_heslo: 'Nové heslo musí být jiné než to dosavadní.',
  stare_heslo: 'Dosavadní heslo nesedí.',
  email: 'Tenhle e-mail nejde použít. Zkontrolujte, jestli v něm není překlep.',
  robot: 'Ověření proti robotům neprošlo. Zkuste ho prosím znovu.',
  limit: 'Pokusů bylo moc rychle za sebou. Zkuste to za pár minut.',
  posta: 'Nepodařilo se odeslat e-mail. Zkuste to prosím za chvíli znovu.',
  odkaz: 'Odkaz už neplatí nebo byl použitý.',
  prihlaseni: 'Přihlášení vypršelo. Přihlaste se prosím znovu.',
  jiny_ucet: 'V jiné záložce se mezitím přihlásil jiný účet. Obnovte prosím stránku.',
  neznama: 'Něco se nepovedlo. Zkuste to prosím za chvíli znovu.'
};
const vysvetli = e => TEXTY[e.kod] ?? TEXTY.neznama;

/* ---- co z účtu potřebuje zbytek webu ---- */
LX.ucet = {
  prihlasen: () => !!nacti(),
  /** Má přihlášený ještě nevyužitou slevu? */
  narok: () => !!nacti() && nacti().sleva !== false,
  /** Sleva v Kč z ceny zboží. Naostro ji musí při objednávce znovu ověřit server (uplatni_slevu), prohlížeči se věřit nedá. */
  sleva: castka => LX.ucet.narok() ? Math.round(castka * LX.sleva / 100) : 0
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
        sitekey: TURNSTILE, language: 'cs', theme: 'light', size: e.clientWidth < 300 ? 'compact' : 'flexible',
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
      const pole = f.elements[{ slabe_heslo: 'heslo', dlouhe_heslo: 'heslo', stejne_heslo: 'heslo', stare_heslo: 'stare', email: 'email' }[x.kod]];
      if (pole) { LX.chybaPole(pole, vysvetli(x)); pole.focus(); hlidac?.znovu(); return; }
      zprava.textContent = vysvetli(x); zprava.focus(); hlidac?.znovu(); if (x.kod === 'prihlaseni') setTimeout(() => location.replace('prihlaseni.html'), 2500);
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

// odkaz z e-mailu nese klíč za znakem #, takže se neposílá na server v adrese; z adresy hned zmizí
function zOdkazu(co) {
  const k = new URLSearchParams(location.hash.slice(1)).get(co);
  if (k) history.replaceState(null, '', location.pathname + location.search);
  return ostry ? k : null;
}
const ohlas = t => { $('#hlaska').textContent = t; $('#hlaska').hidden = false; };

if (doKosiku()) $$('main a').forEach(a => { if (/^(registrace|prihlaseni|nove-heslo)\.html$/.test(a.getAttribute('href'))) a.href += '?zpet=kosik'; });

const stranky = {
  'registrace.html'() {
    if (nacti()) return location.replace('ucet.html');
    const f = $('#registrace'); vypln(f, prevezmi(PREDEM) ?? {});
    obsluz(f, async t => {
      const mail = f.elements.email.value.trim();
      if (await sluzba.registruj(mail, f.elements.heslo.value, cti(f), t)) { predej(HLASKY, doKosiku() ? 'Účet je hotový a sleva je odečtená.' : 'Účet je hotový, vítejte u nás.'); return dal(); }
      f.reset(); $('#potvrdit-mail').textContent = mail; hotovo($('#potvrdit'));
    });
  },
  async 'prihlaseni.html'() {
    const f = $('#prihlaseni'), klic = zOdkazu('potvrdit');
    if (klic) {
      try { await sluzba.potvrd(klic); ohlas('E-mail je potvrzený a účet je hotový. Teď se přihlaste.'); }
      catch (e) { ohlas(e.kod === 'odkaz' ? 'Odkaz už neplatí nebo byl použitý. Zkuste se přihlásit, nebo se zaregistrujte znovu.' : `${vysvetli(e)} Pak klepněte na odkaz v e-mailu ještě jednou.`); }
    } else {
      if (nacti()) return dal();
      const h = prevezmi(HLASKY); if (h) ohlas(h);
    }
    obsluz(f, async t => { await sluzba.prihlas(f.elements.email.value.trim(), f.elements.heslo.value, t); dal(); });
  },
  'nove-heslo.html'() {
    const klic = zOdkazu('obnova'), z = $('#zadost'), n = $('#nastavit');
    const menim = klic || nacti(); // přihlášený si heslo mění rovnou, jen k tomu musí znát to dosavadní
    z.hidden = !!menim; n.hidden = !menim; $('#stare').hidden = !!klic;
    if (menim) $('h1').textContent = 'Nové heslo';
    obsluz(z, async t => { await sluzba.zapomenute(z.elements.email.value.trim(), t); hotovo($('#odeslano')); });
    obsluz(n, async () => {
      const heslo = n.elements.heslo.value;
      if (!klic) { await sluzba.zmenHeslo(n.elements.stare.value, heslo); predej(HLASKY, 'Heslo je změněné.'); return location.replace('ucet.html'); }
      try { await sluzba.obnovHeslo(klic, heslo); } catch (e) {
        if (e.kod !== 'odkaz') throw e;
        n.hidden = true; z.hidden = false; $('.zprava', z).textContent = 'Odkaz už neplatí nebo byl použitý. Pošlete si nový.'; $('.zprava', z).focus(); return;
      }
      uloz(null); predej(HLASKY, 'Heslo je změněné. Teď se přihlaste.'); location.replace('prihlaseni.html');
    });
  },
  async 'ucet.html'() {
    // naostro rozhoduje server: prohlížeč mohl ukládání zakázat, a přesto je zákazník přihlášený
    const znam = !!nacti();
    if (!ostry && !znam) return location.replace('prihlaseni.html');
    const pomale = setTimeout(() => ohlas('Načítáme váš účet…'), 600);
    try { await sluzba.obnov(); } catch (e) {
      if (e.kod === 'prihlaseni' && znam) predej(HLASKY, TEXTY.prihlaseni);
      if (!nacti()) return location.replace('prihlaseni.html');
    }
    clearTimeout(pomale); $('#hlaska').hidden = true;
    const f = $('#udaje-f'), u = nacti();
    $('#ucet-mail').textContent = u.email; vypln(f, u.data); $('#ucet').hidden = false;
    $('#ucet-sleva').hidden = !LX.ucet.narok(); $('#ucet-sleva-ne').hidden = LX.ucet.narok();
    const h = prevezmi(HLASKY); if (h) ohlas(h);
    obsluz(f, async (t, dobre) => { await sluzba.zmen(cti(f)); dobre('Uloženo.'); });
    $('#odhlasit').addEventListener('click', async () => {
      try { await sluzba.odhlas(); } catch (e) { return ohlas(vysvetli(e)); } // bez spojení by přihlášení na serveru zůstalo
      predej(HLASKY, 'Jste odhlášeni.'); location.replace('prihlaseni.html');
    });
    const s = $('#smazat'), p = $('#smazat-opravdu');
    s.addEventListener('click', () => { p.hidden = false; s.hidden = true; $('#smazat-text').focus(); });
    $('#smazat-ne').addEventListener('click', () => { p.hidden = true; s.hidden = false; s.focus(); });
    obsluz(p, async () => { await sluzba.smaz(); predej(HLASKY, 'Účet je smazaný.'); location.replace('prihlaseni.html'); });
  },
  'kosik.html'() {
    const u = nacti(); if (!u) return;
    const h = prevezmi(HLASKY); if (h) ohlas(h);
    // přihlášení mohlo vypršet nebo se sleva už využila: souhrn musí odpovídat serveru
    const narok = LX.ucet.narok(), kdoTo = ja;
    sluzba.obnov().catch(() => {}).then(() => { if (LX.ucet.narok() !== narok || kdo() !== kdoTo) location.reload(); });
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
