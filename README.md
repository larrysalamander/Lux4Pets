# Lux4Pets – ukázka e-shopu

Ukázkový web e-shopu s ručně plstěnými pelíšky. Funguje na mobilu i na počítači, dá se v něm vybírat barva, plnit košík a zkoušet formuláře. **Objednávky ani zprávy se nikam neodesílají.**

Web je čisté HTML, CSS a JavaScript. Nic se neinstaluje, stačí otevřít `index.html`.

**Web:** https://larrysalamander.github.io/Lux4Pets/

Na mobilu stačí odkaz otevřít. Na plochu telefonu ho přidáte v nabídce prohlížeče volbou **Přidat na plochu**.

## Jak web upravit

1. Upravte soubory v počítači.
2. Tady v repozitáři zvolte **Add file → Upload files**, přetáhněte upravené soubory a klikněte na **Commit changes**. Soubory se stejným názvem se přepíšou. Soubory ze složek `css`, `js` a `img` přetahujte i s jejich složkou.
3. Za pár minut se změna ukáže na webu.

Kdyby se změnila adresa webu, přepište ji i v souborech `.html` u značky `og:image`. Podle ní se ve WhatsAppu nebo Messengeru ukazuje obrázek k odkazu.

## Co je kde

| Soubor | Stránka |
|---|---|
| `index.html` | Úvod |
| `kolekce.html` | Kolekce s filtrem |
| `cave.html`, `nook.html`, `basket.html` | Plstěné pelíšky |
| `prepravka.html`, `sedatko.html`, `podlozka.html` | Přepravka, sedátko s pelíškem, pratelná podložka |
| `kosik.html` | Košík a objednávka |
| `registrace.html`, `prihlaseni.html`, `nove-heslo.html`, `ucet.html` | Registrace, přihlášení, nové heslo a účet |
| `velikosti-a-pece.html` | Velikosti a péče |
| `pro-obchody.html` | Velkoobchod |
| `informace.html` | Doprava, reklamace, bezpečnost výrobků a rozcestník k pravidlům |
| `vraceni-penez.html` | Vrácení peněz, formulář pro odstoupení od smlouvy |
| `obchodni-podminky.html` | Obchodní podmínky |
| `osobni-udaje.html` | Zásady ochrany osobních údajů |
| `zakonna-zaruka.html` | Povinné oznámení EU o zákonné záruce |
| `cookies.html` | Co web ukládá do prohlížeče a služby třetích stran |
| `pristupnost.html` | Přístupnost webu |
| `404.html` | Neexistující adresa |
| `css/styl.css` | Vzhled, barvy a písma jsou hned nahoře |
| `js/obchod.js` | Ceny, sklad, doprava a košík |
| `js/web.js` | Ovládání stránek |
| `js/ucet.js` | Účty, ochrana proti robotům a okno se slevou |
| `ucty.sql` | Jednorázové nastavení databáze účtů |
| `js/souhlas.js` | Měření návštěvnosti a souhlas s ním, zatím vypnuté |
| `pisma/` | Písma DynaPuff a Onest s licencí |
| `img/` | Obrázky, varianta `-700` je pro mobil |

- **Ceny** měňte v `js/obchod.js`, na stránkách se přepíšou samy. Ceny přepravky, sedátka a podložky jsou zatím ukázkové.
- **Texty** měňte přímo v souborech `.html`. Hlavička a patička jsou v každém souboru zvlášť, úpravu je potřeba udělat všude.

## Účty a sleva za registraci

Teď je to ukázka: nic se neodesílá, heslo se neukládá a účet zmizí po zavření záložky. Skutečné účty zapnete takto:

1. Založte projekt na [supabase.com](https://supabase.com) v evropské oblasti (třeba Frankfurt).
2. Založte widget na [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile), režim Managed, doménu webu, pre-clearance nechte vypnuté.
3. V Supabase nastavte:
   - **Authentication → Attack Protection:** zapněte CAPTCHA, vyberte Turnstile a vložte jeho tajný klíč. Bez toho ochrana proti robotům nic nechrání.
   - **Authentication → Providers → Email:** potvrzení e-mailu zapnuté, heslo aspoň 10 znaků.
   - **Authentication → URL Configuration:** Site URL je adresa webu, do Redirect URLs přidejte adresy `ucet.html` a `nove-heslo.html`.
   - **Authentication → SMTP:** vlastní poštovní služba. Vestavěná posílá jen 2 e-maily za hodinu.
   - **Authentication → Email Templates:** přeložte texty do češtiny. Do potvrzení registrace napište, že potvrzuje i zvolené novinky.
   - **SQL Editor:** spusťte `ucty.sql`.
4. Do `js/ucet.js` nahoru vložte adresu projektu, veřejný klíč (`sb_publishable_…`) a veřejný klíč Turnstile. **Tajné klíče do webu nikdy nedávejte.**
5. Zařiďte, co slibují zásady ochrany osobních údajů: účty nepoužité 3 roky po upozornění mazat, data z měření e-mailů mazat po roce a doplnit dobu uložení záznamů o přihlášení.
6. Vyzkoušejte registraci, potvrzení, přihlášení, nové heslo a smazání účtu.

Výši slevy změníte v `js/obchod.js` (`sleva`) a v `obchodni-podminky.html`. Košík slevu jen ukazuje. Že má zákazník nárok a že ji ještě nevyužil, musí při objednávce ověřit server obchodu. Kdo už slevu využil, tomu ji pak web nesmí ukazovat.

Okno se slevou se ukáže po 12 vteřinách nebo po posunutí stránky, jednou za 30 dní a jen nepřihlášeným.

## Měření návštěvnosti

Měření je vypnuté, proto web nepotřebuje lištu s cookies. Zapnete ho v `js/souhlas.js`: do řádku `const MERENI = '';` vložte ID z Google Analytics 4 (začíná `G-`). Lišta se souhlasem i texty na stránkách Cookies a Osobní údaje se pak objeví samy a bez souhlasu se nic nenačte. V Google Analytics nastavte uchování dat nejvýš na 14 měsíců, tak to stojí v zásadách.

Když přidáte jinou službu (mapa, video, chat, platby), dopište ji do `cookies.html` a `osobni-udaje.html`. Pokud ukládá něco, co není nezbytné, smí se spustit až po souhlasu.

## Než z ukázky bude skutečný obchod

- Doplnit všechna místa v čárkovaném rámečku: rozměry, složení, kontakty, IČO, platby a dopravu. Doprava a stav skladu jsou ukázkové.
- Nahradit vizualizace fotografiemi skutečných výrobků.
- Nechat právní texty zkontrolovat právníkem. Jsou psané podle pravidel platných od 1. 1. 2027.
- Odstoupení od smlouvy musí skutečně odejít a zákazník musí hned dostat e-mail s jeho zněním, datem a časem.
- Oznámení EU o zákonné záruce (`img/zakonna-zaruka-eu.svg`) přidat i do potvrzovacího e-mailu. Soubor pochází od Evropské komise a nesmí se upravovat.
- Přenést vzhled do e-shopové platformy, která umí objednávky a platby. GitHub Pages podle svých podmínek není určený k provozu skutečného e-shopu.
- Smazat z hlavičky stránek řádek `noindex`, aby web našly vyhledávače, a z těla proužek „Ukázka e-shopu“.
