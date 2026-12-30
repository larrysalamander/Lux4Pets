<?php
/* Společné funkce serveru: nastavení, databáze, pošta, omezení pokusů a sleva. Samo o sobě nic nedělá. */
declare(strict_types=1);

ini_set('display_errors', '0'); // hosting má výpis chyb zapnutý, návštěvník je vidět nesmí
error_reporting(E_ALL);

const PRIHLASENI_DNU = 30;   // od posledního použití
const ODKAZ_REGISTRACE_H = 24;
const ODKAZ_HESLO_H = 1;
const NECINNOST_LET = 3;     // stejně to stojí v osobni-udaje.html a obchodni-podminky.html
const ZNENI_SOUHLASU = '2026-12-30'; // datum znění textů u souhlasů ve formulářích
const POSTY_DENNE = 400;     // VEDOS dovolí 500 e-mailů denně, zbytek zůstane objednávkám

/** Chyba, o které se má dozvědět návštěvník. Kódy překládá do češtiny js/ucet.js. */
class Chyba extends Exception {
  public function __construct(public string $kod, public int $stav = 400) { parent::__construct($kod); }
}

/** Zapíše chybu do api/chyby.log. Jen druh a místo, žádné osobní údaje. */
function zapis_chybu(Throwable $e): void {
  $soubor = __DIR__ . '/chyby.log';
  if (@filesize($soubor) > 1000000) return;
  $kod = $e instanceof PDOException ? ' ' . $e->getCode() : '';
  $misto = array_map(fn($k) => basename($k['file'] ?? '') . ':' . ($k['line'] ?? ''), array_slice($e->getTrace(), 0, 4));
  @file_put_contents($soubor, gmdate('Y-m-d H:i:s ') . get_class($e) . $kod . ' ' . basename($e->getFile()) . ':' . $e->getLine() . ' < ' . implode(' < ', $misto) . "\n", FILE_APPEND | LOCK_EX);
}

function nastaveni(string $co): string {
  static $n = null;
  if ($n === null) {
    $soubor = __DIR__ . '/nastaveni.php';
    if (!is_file($soubor)) throw new RuntimeException('Chybí nastaveni.php');
    $n = require $soubor;
    foreach (['tajemstvi', 'klic_uklidu'] as $k) if (strlen($n[$k] ?? '') < 32) throw new RuntimeException("Krátké $k");
  }
  return (string)($n[$co] ?? '');
}

function db(): PDO {
  static $db = null;
  return $db ??= new PDO(
    'mysql:host=' . nastaveni('db_server') . ';dbname=' . nastaveni('db_nazev') . ';charset=utf8mb4',
    nastaveni('db_uzivatel'), nastaveni('db_heslo'),
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_TIMEOUT => 5]
  );
}

/** Dotaz s hodnotami oddělenými od SQL. */
function sql(string $dotaz, array $hodnoty = []): PDOStatement {
  $d = db()->prepare($dotaz);
  $d->execute($hodnoty);
  return $d;
}

function v_transakci(callable $prace): mixed {
  db()->beginTransaction();
  try { $v = $prace(); db()->commit(); return $v; }
  catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
}

/** Otisk, ze kterého se bez tajemství z nastavení nedá původní údaj uhodnout. */
function otisk(string $druh, string $co): string { return hash_hmac('sha256', "$druh|$co", nastaveni('tajemstvi')); }

/** Náhodný klíč do odkazu nebo cookie. V databázi je jen jeho otisk, takže únik databáze nikoho nepřihlásí. */
function novy_klic(): string { return bin2hex(random_bytes(32)); }

/** Odkud požadavek přišel. U IPv6 celá síť /64, protože tu má jeden zákazník obvykle celou pro sebe. */
function odkud(): string {
  $ip = $_SERVER['REMOTE_ADDR'] ?? '';
  $b = @inet_pton($ip);
  return $b !== false && strlen($b) === 16 ? bin2hex(substr($b, 0, 8)) : $ip;
}

/** Dovolí $nejvys pokusů za $vterin, pak hlásí chybu. */
function omez(string $druh, string $koho, int $nejvys, int $vterin): void {
  $k = otisk("pokusy-$druh", $koho);
  sql('INSERT INTO pokusy (klic, pocet, konec) VALUES (?, 1, UTC_TIMESTAMP() + INTERVAL ? SECOND)
       ON DUPLICATE KEY UPDATE pocet = IF(konec <= UTC_TIMESTAMP(), 1, pocet + 1), konec = IF(konec <= UTC_TIMESTAMP(), VALUES(konec), konec)', [$k, $vterin]);
  if ((int)sql('SELECT pocet FROM pokusy WHERE klic = ?', [$k])->fetchColumn() > $nejvys) throw new Chyba('limit', 429);
}

function posli(string $komu, string $predmet, string $text): bool {
  omez('posta', 'vse', POSTY_DENNE, 86400);
  $od = nastaveni('posta_od');
  $text .= "\n\nLux4Pets\n" . nastaveni('adresa') . "\n";
  return mail($komu, mb_encode_mimeheader($predmet, 'UTF-8', 'B', "\r\n"), rtrim(chunk_split(base64_encode($text))), [
    'From' => "Lux4Pets <$od>", 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=UTF-8',
    'Content-Transfer-Encoding' => 'base64', 'Auto-Submitted' => 'auto-generated',
  ], '-f' . $od); // bez -f by VEDOS e-maily nedoručoval spolehlivě
}

/* ---- sleva za registraci: jednou na e-mail, první objednávka z účtu ---- */

function ma_slevu(string $otisk): bool { return !sql('SELECT 1 FROM slevy WHERE otisk = ?', [$otisk])->fetchColumn(); }

/** Zavolat při uložení objednávky ve stejné transakci. Vrátí false, když už sleva využitá je: pak ji neodečítat. */
function uplatni_slevu(int $ucet, string $objednavka): bool {
  return sql('INSERT IGNORE INTO slevy (otisk, objednavka, kdy) SELECT otisk, ?, UTC_TIMESTAMP() FROM ucty WHERE id = ?', [$objednavka, $ucet])->rowCount() === 1;
}

/** Zavolat, když objednávku nepřijmete nebo od ní zákazník celé odstoupí: slevu pak může použít znovu. */
function vrat_slevu(string $objednavka): void { sql('DELETE FROM slevy WHERE objednavka = ?', [$objednavka]); }
