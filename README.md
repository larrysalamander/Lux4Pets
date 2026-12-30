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
| `api/` | Server pro účty na VEDOSu: PHP, databáze, úklid a kontrola nastavení |
| `js/souhlas.js` | Měření návštěvnosti a souhlas s ním, zatím vypnuté |
| `pisma/` | Písma DynaPuff a Onest s licencí |
| `img/` | Obrázky, varianta `-700` je pro mobil |

- **Ceny** měňte v `js/obchod.js`, na stránkách se přepíšou samy. Ceny přepravky, sedátka a podložky jsou zatím ukázkové.
- **Texty** měňte přímo v souborech `.html`. Hlavička a patička jsou v každém souboru zvlášť, úpravu je potřeba udělat všude.

## Účty a sleva za registraci

Teď je to ukázka: nic se neodesílá, heslo se neukládá a účet zmizí po zavření záložky. Serverová část pro webhosting VEDOS je hotová ve složce `api/` a čeká na zapnutí. Na GitHubu neběží, tam jen leží.

### Zapnutí na VEDOSu

Je potřeba webhosting **NoLimit** (LowCost dovolí jen 50 e-mailů denně) a vlastní doména.

1. **Hosting:** v administraci zvolte PHP 8.4, vypněte `display_errors` a zapněte HTTPS. Do souboru `.htaccess` ve složce `www` přidejte hned pod řádek `RewriteEngine On`:

   ```
   RewriteCond %{HTTPS} off
   RewriteRule (.*) https://%{SERVER_NAME}/$1 [R=301,L]
   ErrorDocument 404 /404.html
   ```

   Zbytek souboru nechte být, VEDOS ho potřebuje.
2. **Databáze:** založte databázi a v phpMyAdmin do ní naimportujte `api/tabulky.sql`.
3. **E-mail:** založte schránku, ze které budou zprávy chodit (třeba `info@vase-domena.cz`), a nechte zapnuté SPF a DKIM.
4. **Ochrana proti robotům:** na [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) založte widget pro svou doménu, režim Managed, pre-clearance vypnuté. Dostanete dva klíče.
5. **Nastavení:** zkopírujte `api/nastaveni.vzor.php` jako `api/nastaveni.php` a vyplňte ho. Patří do něj i tajný klíč Turnstile. **Tenhle soubor nikdy nedávejte na GitHub**, Git ho proto přeskakuje.
6. **Zapnutí:** v `js/ucet.js` vložte do řádku `const TURNSTILE = '';` veřejný klíč. Tím zmizí poznámky o ukázce u účtů a texty na stránkách Osobní údaje a Cookies se samy přepnou. Udělejte to jen v kopii pro VEDOS, na GitHubu by účty přestaly fungovat.
7. **Nahrání:** nahrajte přes FTP všechny soubory do složky webu, i `api/.htaccess`. Soubory `README.md` a `.gitignore` nahrávat nemusíte.
8. **Kontrola:** otevřete `https://vase-domena.cz/api/kontrola.php?klic=…&posta=1` s hodnotou `klic_uklidu` z nastavení. Napíše, co je v pořádku a co opravit, a pošle zkušební e-mail. Potom zkuste otevřít `/api/tabulky.sql`: musí se objevit zákaz přístupu.
9. **Úklid:** v části Cron nastavte jednou denně `https://vase-domena.cz/api/uklid.php?klic=…`. Maže prošlé odkazy a účty nepoužité 3 roky, předtím na to upozorní e-mailem.
10. **Zkouška:** projděte registraci, potvrzení e-mailu, přihlášení, nové heslo a smazání účtu.

### Co ještě zbývá

- **Objednávky:** zatím neexistují, proto se sleva v košíku jen ukazuje. Až je bude server ukládat, musí cenu spočítat sám a slevu odečíst jen tehdy, když `uplatni_slevu()` v `api/spolecne.php` vrátí `true`. Při odstoupení od celé objednávky zavolejte `vrat_slevu()`.
- **Novinky:** VEDOS hromadné rozesílání nedovoluje, bude potřeba zvláštní služba. Kdo s nimi souhlasí, je v tabulce `souhlasy`: platí vždy poslední řádek pro daný účet a druh. Data z měření e-mailů mažte po roce.
- Výši slevy změníte v `js/obchod.js` (`sleva`) a v `obchodni-podminky.html`.

Když něco nefunguje, podívejte se do `api/chyby.log`. Je v něm jen druh a místo chyby, žádné osobní údaje. Hodnotu `tajemstvi` po spuštění neměňte, jinak web zapomene, kdo už slevu využil.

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
- Přesunout web na VEDOS a doplnit objednávky a platby. GitHub Pages podle svých podmínek není určený k provozu skutečného e-shopu.
- Smazat z hlavičky stránek řádek `noindex`, aby web našly vyhledávače, a z těla proužek „Ukázka e-shopu“.
