/* Lux4Pets – měření návštěvnosti a souhlas s ním.
   Měření je VYPNUTÉ, dokud je MERENI prázdné. Web pak nic neměří a na nic se neptá.
   Zapnutí: vložte ID z Google Analytics 4, třeba 'G-ABC123DEF4'. Lišta se souhlasem i texty
   na stránkách Cookies a Osobní údaje se objeví samy. Bez souhlasu se od Googlu nic nenačte. */
(() => {
const MERENI = '';

const zapnuto = /^G-[A-Z0-9]+$/.test(MERENI);
document.querySelectorAll('[data-mereni]').forEach(e => { e.hidden = (e.dataset.mereni === 'ano') !== zapnuto; });
if (!zapnuto) return;

const KEY = 'lux4pets-souhlas', ROK = 365 * 864e5; // na souhlas i odmítnutí se znovu ptáme až po roce
let volba = null, bezi = false;
try {
  const v = JSON.parse(localStorage.getItem(KEY)), stari = Date.now() - v?.kdy;
  if (v?.id === MERENI && typeof v.ano === 'boolean' && stari >= 0 && stari < ROK) volba = v.ano;
} catch {}

function spust() {
  window[`ga-disable-${MERENI}`] = false;
  if (bezi) return;
  bezi = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  gtag('js', new Date());
  gtag('config', MERENI, { allow_google_signals: false, allow_ad_personalization_signals: false, cookie_expires: ROK / 1000, cookie_update: false });
  const s = document.createElement('script');
  s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${MERENI}`;
  document.head.append(s);
}
function zastav() {
  window[`ga-disable-${MERENI}`] = true;
  // cookies mohou být uložené pro celou doménu i její nadřazené části
  const casti = location.hostname.split('.');
  document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^_ga/.test(n)).forEach(n => {
    ['', ...casti.map((_, i) => `;domain=${casti.slice(i).join('.')}`)].forEach(d => { document.cookie = `${n}=;max-age=0;path=/${d}`; });
  });
}

const lista = document.createElement('section');
lista.className = 'souhlas'; lista.dataset.g = 'bila'; lista.hidden = true; lista.tabIndex = -1;
lista.setAttribute('aria-labelledby', 'souhlas-h');
lista.innerHTML = `<h2 id="souhlas-h">Můžeme měřit návštěvnost?</h2>
  <p>S vaším svolením zjistíme přes Google Analytics, které stránky lidé čtou. Bez něj web funguje úplně stejně. <a href="cookies.html">Podrobnosti</a></p>
  <div class="souhlas-tl"><button class="tl" type="button" data-ano="0">Odmítnout</button><button class="tl" type="button" data-ano="1">Povolit měření</button></div>`;
document.querySelector('.skok').after(lista);

let odkud = null;
const stav = () => document.querySelectorAll('[data-mereni-stav]').forEach(e => {
  e.textContent = volba === null ? 'Zatím jste nevybrali, takže neměříme.' : volba ? 'Měření máte povolené.' : 'Měření máte odmítnuté.';
});
lista.addEventListener('click', e => {
  const b = e.target.closest('[data-ano]'); if (!b) return;
  volba = b.dataset.ano === '1';
  try { localStorage.setItem(KEY, JSON.stringify({ id: MERENI, ano: volba, kdy: Date.now() })); } catch {}
  volba ? spust() : zastav();
  lista.hidden = true; stav();
  (odkud ?? document.querySelector('main')).focus({ preventScroll: true });
});
document.querySelectorAll('[data-mereni-zmenit]').forEach(b => b.addEventListener('click', () => { odkud = b; lista.hidden = false; lista.focus({ preventScroll: true }); }));
// změna v jiné záložce platí i tady
addEventListener('storage', e => { if (e.key === KEY || e.key === null) location.reload(); });

stav();
if (volba) spust(); else if (volba === null) lista.hidden = false;
})();
