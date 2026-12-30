<?php
/* Nastavení serveru. Zkopírujte tento soubor jako nastaveni.php, vyplňte ho a nahrajte jen na hosting.
   Soubor nastaveni.php obsahuje hesla: NIKDY ho nedávejte na GitHub ani neposílejte e-mailem. */
return [
  // adresa webu, na kterou povedou odkazy v e-mailech, bez lomítka na konci
  'adresa' => 'https://www.vase-domena.cz',

  // databáze: údaje najdete v administraci VEDOS u webhostingu v části Databáze
  'db_server' => '',
  'db_nazev' => '',
  'db_uzivatel' => '',
  'db_heslo' => '',

  // schránka na vaší doméně, ze které budou chodit e-maily; musí existovat
  'posta_od' => 'info@vase-domena.cz',

  // tajný klíč (Secret Key) z Cloudflare Turnstile; veřejný klíč patří do js/ucet.js
  'turnstile_tajny' => '',

  // dva různé náhodné texty, každý aspoň 32 znaků; po spuštění je už neměňte
  'tajemstvi' => '',
  'klic_uklidu' => '',
];
