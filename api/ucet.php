<?php
/* Účty: registrace, potvrzení e-mailu, přihlášení, nové heslo, změna údajů a smazání.
   Volá ho js/ucet.js jako POST api/ucet.php?akce=… s tělem JSON. */
declare(strict_types=1);
require __DIR__ . '/spolecne.php';

const COOKIE = '__Host-lux4pets';

function odpovez(array $co, int $stav = 200): void {
  http_response_code($stav);
  echo json_encode($co ?: new stdClass(), JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
}

/* ---- kontrola vstupu ---- */
function text(array $t, string $k, int $max): string {
  $v = $t[$k] ?? '';
  if (!is_string($v) || !mb_check_encoding($v, 'UTF-8') || mb_strlen($v) > $max) throw new Chyba('neznama');
  return $v;
}
function email(array $t): string {
  $e = strtolower(trim(text($t, 'email', 254)));
  if (!filter_var($e, FILTER_VALIDATE_EMAIL)) throw new Chyba('email', 422);
  return $e;
}
function nove_heslo(array $t, string $email): string {
  $h = text($t, 'heslo', 1000);
  if (strlen($h) > 72 || str_contains($h, "\0")) throw new Chyba('dlouhe_heslo', 422); // víc bajtů by se z hesla nepoužilo
  $m = mb_strtolower($h);
  $bezne = ['heslo', 'password', 'qwertz', 'qwerty', 'lux4pets', 'asdfgh', '123456', '987654', explode('@', $email)[0]];
  $zbytek = preg_replace('/[^\p{L}]/u', '', str_replace($bezne, '', $m)); // co zbude bez běžných slov, číslic a znaků
  $znaku = count(array_unique(mb_str_split($m)));
  $obsahuje = str_replace($bezne, '', $m) !== $m;
  if (mb_strlen($h) < 10 || $znaku < 5 || ($obsahuje && mb_strlen($zbytek) < 4)) throw new Chyba('slabe_heslo', 422);
  return $h;
}
function udaje(array $t): array {
  $d = is_array($t['data'] ?? null) ? $t['data'] : [];
  $v = ['novinky' => ($d['novinky'] ?? null) === true, 'mereni' => ($d['mereni'] ?? null) === true];
  foreach (['jmeno', 'prijmeni'] as $k) {
    $v[$k] = trim(text($d, $k, 80));
    if ($v[$k] === '' || preg_match('/\p{Cc}/u', $v[$k])) throw new Chyba('neznama');
  }
  $n = text($d, 'narozeniny', 10);
  $datum = DateTimeImmutable::createFromFormat('!Y-m-d', $n);
  if ($n !== '' && (!$datum || $datum->format('Y-m-d') !== $n || $n < '1990-01-01' || $n > date('Y-m-d'))) throw new Chyba('neznama');
  $v['narozeniny'] = $n ?: null;
  $z = text($d, 'zvire', 10);
  if (!in_array($z, ['', 'pes', 'kocka', 'oba'], true)) throw new Chyba('neznama');
  $v['zvire'] = $z ?: null;
  return $v;
}

/** Ověří u Cloudflare, že formulář neodeslal robot. Bez odpovědi služby se dál nejde. */
function over_robota(array $t): void {
  $k = text($t, 'robot', 2048);
  if ($k === '') throw new Chyba('robot');
  $c = curl_init(nastaveni('turnstile_overeni') ?: 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_POSTFIELDS => http_build_query(['secret' => nastaveni('turnstile_tajny'), 'response' => $k, 'remoteip' => $_SERVER['REMOTE_ADDR'] ?? ''])]);
  $o = curl_exec($c);
  $v = is_string($o) ? json_decode($o, true) : null;
  if (!is_array($v)) throw new RuntimeException('Turnstile neodpovídá');
  if (($v['success'] ?? false) !== true) throw new Chyba('robot');
}

/* ---- přihlášení ---- */
function cookie(string $hodnota, int $konec): void {
  setcookie(COOKIE, $hodnota, ['expires' => $konec, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
}
function klic_cookie(): string { $k = $_COOKIE[COOKIE] ?? ''; return is_string($k) ? hash('sha256', $k) : ''; }

/** Přihlášený účet. $t['ucet'] je účet, který návštěvník vidí na stránce; v jiné záložce se mohl přihlásit někdo jiný. */
function prihlaseny(array $t): array {
  $u = sql('SELECT u.*, p.konec < UTC_TIMESTAMP() + INTERVAL ? DAY AS stary FROM prihlaseni p JOIN ucty u ON u.id = p.ucet WHERE p.otisk = ? AND p.konec > UTC_TIMESTAMP()', [PRIHLASENI_DNU - 1, klic_cookie()])->fetch();
  if (!$u) { cookie('', 1); throw new Chyba('prihlaseni', 401); }
  if (isset($t['ucet']) && $t['ucet'] !== (int)$u['id']) throw new Chyba('jiny_ucet', 409);
  if ($u['stary']) { // jednou denně posunout konec tohoto přihlášení
    sql('UPDATE ucty SET naposledy = UTC_TIMESTAMP(), upozorneno = NULL WHERE id = ?', [$u['id']]);
    sql('UPDATE prihlaseni SET konec = UTC_TIMESTAMP() + INTERVAL ? DAY WHERE otisk = ?', [PRIHLASENI_DNU, klic_cookie()]);
    cookie($_COOKIE[COOKIE], time() + PRIHLASENI_DNU * 86400);
  }
  return $u;
}
/** Zamkne účet a ověří, že se heslo od kontroly nezměnilo. Obnova hesla tak zruší i přihlášení, které právě probíhá. */
function zamkni_heslo(array $u, Chyba $jinak): void {
  if (sql('SELECT heslo FROM ucty WHERE id = ? FOR UPDATE', [$u['id']])->fetchColumn() !== $u['heslo']) throw $jinak;
}
function prihlas(int $ucet): void {
  $k = novy_klic();
  sql('DELETE FROM prihlaseni WHERE otisk = ?', [klic_cookie()]);
  sql('INSERT INTO prihlaseni (otisk, ucet, konec) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? DAY)', [hash('sha256', $k), $ucet, PRIHLASENI_DNU]);
  sql('UPDATE ucty SET naposledy = UTC_TIMESTAMP(), upozorneno = NULL WHERE id = ?', [$ucet]);
  cookie($k, time() + PRIHLASENI_DNU * 86400);
}

/* ---- souhlasy a podoba účtu pro prohlížeč ---- */
function souhlasy(int $ucet): array {
  $v = ['novinky' => false, 'mereni' => false];
  foreach (sql('SELECT druh, ano FROM souhlasy WHERE ucet = ? ORDER BY id', [$ucet]) as $r) $v[$r['druh']] = (bool)$r['ano'];
  return $v;
}
function uloz_souhlasy(int $ucet, array $d, ?string $kdy = null): void {
  $drive = souhlasy($ucet);
  foreach ($drive as $druh => $ano) if ($d[$druh] !== $ano)
    sql('INSERT INTO souhlasy (ucet, druh, ano, kdy, zneni) VALUES (?, ?, ?, COALESCE(?, UTC_TIMESTAMP()), ?)', [$ucet, $druh, (int)$d[$druh], $kdy, $d['zneni'] ?? ZNENI_SOUHLASU]);
}
function ucet(int $id): array {
  $u = sql('SELECT * FROM ucty WHERE id = ?', [$id])->fetch();
  return ['id' => $id, 'email' => $u['email'], 'sleva' => ma_slevu($u['otisk']),
    'data' => ['jmeno' => $u['jmeno'], 'prijmeni' => $u['prijmeni'], 'narozeniny' => $u['narozeniny'] ?? '', 'zvire' => $u['zvire'] ?? ''] + souhlasy($id)];
}
function omez_formular(): void { omez('formular', odkud(), 40, 3600); }
/** Na jednu adresu nejvýš e-mail za minutu a šest za den, ať se web nedá zneužít k obtěžování. */
function omez_postu(string $email): void { omez('minuta', $email, 1, 60); omez('den', $email, 6, 86400); }
function posli_zmenu_hesla(string $email): void {
  try { posli($email, 'Heslo je změněné', "Dobrý den,\n\nheslo k vašemu účtu Lux4Pets bylo právě změněno a ostatní zařízení jsme odhlásili.\n\nPokud jste to nebyli vy, nastavte si hned nové heslo:\n" . nastaveni('adresa') . '/nove-heslo.html'); }
  catch (Throwable $e) { zapis_chybu($e); } // heslo už změněné je, kvůli e-mailu se to vracet nebude
}

/* ---- co server umí ---- */
$akce = [
  'registrace' => function (array $t): array {
    omez_formular();
    $email = email($t); $heslo = nove_heslo($t, $email); $d = udaje($t);
    over_robota($t); omez_postu($email);
    $hash = password_hash($heslo, PASSWORD_DEFAULT);
    // odpověď je vždy stejná, aby nešlo zjišťovat, kdo u nás účet má
    if (sql('SELECT 1 FROM ucty WHERE email = ?', [$email])->fetchColumn()) {
      if (!posli($email, 'Účet u nás už máte', "Dobrý den,\n\nněkdo se s tímto e-mailem zkusil zaregistrovat na Lux4Pets. Účet už ale máte, stačí se přihlásit:\n" . nastaveni('adresa') . "/prihlaseni.html\n\nPokud jste to nebyli vy, nemusíte nic dělat.")) throw new Chyba('posta', 503);
      return [];
    }
    $k = novy_klic();
    sql('INSERT INTO registrace (otisk, email, heslo, udaje, vytvoreno, konec) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP() + INTERVAL ? HOUR)',
      [hash('sha256', $k), $email, $hash, json_encode($d + ['zneni' => ZNENI_SOUHLASU], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), ODKAZ_REGISTRACE_H]);
    $souhlas = $d['novinky'] ? "\n\nTím zároveň potvrdíte, že od nás chcete dostávat novinky e-mailem. Kdykoli to změníte ve svém účtu." : '';
    if (!posli($email, 'Potvrďte svůj e-mail', "Dobrý den,\n\nregistraci na Lux4Pets dokončíte klepnutím na tento odkaz. Platí " . ODKAZ_REGISTRACE_H . " hodin:\n" . nastaveni('adresa') . "/prihlaseni.html#potvrdit=$k$souhlas\n\nPokud jste se neregistrovali, na odkaz neklepejte. Účet pak nevznikne.")) throw new Chyba('posta', 503);
    return [];
  },

  'potvrzeni' => function (array $t): array {
    omez_formular();
    v_transakci(function () use ($t) {
      $r = sql('SELECT * FROM registrace WHERE otisk = ? AND konec > UTC_TIMESTAMP() FOR UPDATE', [hash('sha256', text($t, 'klic', 64))])->fetch();
      if (!$r) throw new Chyba('odkaz', 410);
      $d = json_decode($r['udaje'], true, 5, JSON_THROW_ON_ERROR);
      try {
        sql('INSERT INTO ucty (email, otisk, heslo, jmeno, prijmeni, narozeniny, zvire, potvrzeno, naposledy) VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())',
          [$r['email'], otisk('email', $r['email']), $r['heslo'], $d['jmeno'], $d['prijmeni'], $d['narozeniny'], $d['zvire']]);
      } catch (PDOException $e) { throw $e->getCode() === '23000' ? new Chyba('odkaz', 410) : $e; } // mezitím vznikl z jiného odkazu
      uloz_souhlasy((int)db()->lastInsertId(), $d, $r['vytvoreno']);
      sql('DELETE FROM registrace WHERE email = ?', [$r['email']]);
    });
    return []; // schválně nepřihlašuje: cizí odkaz by jinak návštěvníka přihlásil do cizího účtu
  },

  'prihlaseni' => function (array $t): array {
    omez_formular();
    $email = email($t); $heslo = text($t, 'heslo', 1000);
    over_robota($t);
    // hlavní omezení je pro dvojici místo a účet, jinak by šlo cizí účet schválně zablokovat
    omez('heslo', odkud() . '|' . $email, 15, 3600); omez('heslo-vse', $email, 300, 3600);
    $u = sql('SELECT id, heslo FROM ucty WHERE email = ?', [$email])->fetch();
    // u neznámého e-mailu se počítá stejně dlouho, aby existenci účtu neprozradil čas
    static $jako = '$2y$12$C6UzMDM.H6dfI/f/IKcEeO7ZBpQ0lTFJq6Kl7cJ3Sg6zq1M4Q1xKa';
    if (!password_verify($heslo, $u['heslo'] ?? $jako) || !$u) throw new Chyba('udaje', 400);
    $novy = password_needs_rehash($u['heslo'], PASSWORD_DEFAULT) ? password_hash($heslo, PASSWORD_DEFAULT) : null;
    v_transakci(function () use ($u, $novy) {
      zamkni_heslo($u, new Chyba('udaje'));
      if ($novy) sql('UPDATE ucty SET heslo = ? WHERE id = ?', [$novy, $u['id']]);
      prihlas((int)$u['id']);
    });
    return ucet((int)$u['id']);
  },

  'ja' => fn(array $t): array => ucet((int)prihlaseny($t)['id']),

  'zmena' => function (array $t): array {
    $u = prihlaseny($t); $d = udaje($t);
    v_transakci(function () use ($u, $d) {
      sql('SELECT id FROM ucty WHERE id = ? FOR UPDATE', [$u['id']]);
      sql('UPDATE ucty SET jmeno = ?, prijmeni = ?, narozeniny = ?, zvire = ? WHERE id = ?', [$d['jmeno'], $d['prijmeni'], $d['narozeniny'], $d['zvire'], $u['id']]);
      uloz_souhlasy((int)$u['id'], $d);
    });
    return ucet((int)$u['id']);
  },

  'zapomenute' => function (array $t): array {
    omez_formular();
    $email = email($t);
    over_robota($t); omez_postu($email);
    odpovez([]); // odpovědět hned a vždy stejně, e-mail se pošle až potom
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    try {
      $id = sql('SELECT id FROM ucty WHERE email = ?', [$email])->fetchColumn();
      if (!$id) exit;
      $k = novy_klic();
      sql('INSERT INTO obnovy (otisk, ucet, konec) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? HOUR)', [hash('sha256', $k), $id, ODKAZ_HESLO_H]);
      if (!posli($email, 'Nové heslo', "Dobrý den,\n\nnové heslo si nastavíte na tomto odkazu. Platí hodinu:\n" . nastaveni('adresa') . "/nove-heslo.html#obnova=$k\n\nPokud jste o nové heslo nežádali, nemusíte nic dělat.")) throw new RuntimeException('Pošta neodešla');
    } catch (Throwable $e) { zapis_chybu($e); } // odpověď už odešla
    exit;
  },

  // z odkazu v e-mailu
  'obnova' => function (array $t): array {
    omez_formular();
    $email = v_transakci(function () use ($t) {
      $u = sql('SELECT u.id, u.email FROM obnovy o JOIN ucty u ON u.id = o.ucet WHERE o.otisk = ? AND o.konec > UTC_TIMESTAMP() FOR UPDATE', [hash('sha256', text($t, 'klic', 64))])->fetch();
      if (!$u) throw new Chyba('odkaz', 410);
      sql('UPDATE ucty SET heslo = ? WHERE id = ?', [password_hash(nove_heslo($t, $u['email']), PASSWORD_DEFAULT), $u['id']]);
      sql('DELETE FROM obnovy WHERE ucet = ?', [$u['id']]);
      sql('DELETE FROM prihlaseni WHERE ucet = ?', [$u['id']]);
      return $u['email'];
    });
    posli_zmenu_hesla($email);
    return [];
  },

  // přihlášený zákazník, musí znát dosavadní heslo
  'heslo' => function (array $t): array {
    $u = prihlaseny($t);
    omez('zmena-hesla', (string)$u['id'], 20, 3600);
    if (!password_verify(text($t, 'stare', 1000), $u['heslo'])) throw new Chyba('stare_heslo', 422);
    $h = nove_heslo($t, $u['email']);
    if (password_verify($h, $u['heslo'])) throw new Chyba('stejne_heslo', 422);
    v_transakci(function () use ($u, $h) {
      zamkni_heslo($u, new Chyba('prihlaseni', 401));
      sql('UPDATE ucty SET heslo = ? WHERE id = ?', [password_hash($h, PASSWORD_DEFAULT), $u['id']]);
      sql('DELETE FROM obnovy WHERE ucet = ?', [$u['id']]);
      sql('DELETE FROM prihlaseni WHERE ucet = ? AND otisk <> ?', [$u['id'], klic_cookie()]);
    });
    posli_zmenu_hesla($u['email']);
    return [];
  },

  'odhlaseni' => function (array $t): array {
    sql('DELETE FROM prihlaseni WHERE otisk = ?', [klic_cookie()]);
    cookie('', 1);
    return [];
  },

  'smazani' => function (array $t): array {
    $u = prihlaseny($t);
    v_transakci(function () use ($u) {
      sql('DELETE FROM registrace WHERE email = ?', [$u['email']]);
      sql('DELETE FROM ucty WHERE id = ?', [$u['id']]); // přihlášení, odkazy a souhlasy zmizí s ním
    });
    cookie('', 1);
    return [];
  },
];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
try {
  // jen z našich stránek: cizí web takový požadavek bez našeho svolení neodešle
  $puvod = $_SERVER['HTTP_ORIGIN'] ?? '';
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') throw new Chyba('neznama', 405);
  if (!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') || ($puvod !== '' && preg_replace('~^https?://~', '', $puvod) !== ($_SERVER['HTTP_HOST'] ?? ''))) throw new Chyba('neznama', 403);
  $telo = file_get_contents('php://input', length: 20001);
  $t = strlen($telo) > 20000 ? null : json_decode($telo, true, 5);
  $ktera = $_GET['akce'] ?? '';
  if (!is_array($t) || !is_string($ktera) || !isset($akce[$ktera])) throw new Chyba('neznama');
  odpovez($akce[$ktera]($t));
} catch (Chyba $e) {
  odpovez(['chyba' => $e->kod], $e->stav);
} catch (Throwable $e) {
  zapis_chybu($e);
  odpovez(['chyba' => 'neznama'], 500);
}
