<?php
/* Kontrola nastavení před spuštěním: https://…/api/kontrola.php?klic=KLIC_UKLIDU
   S &posta=1 navíc pošle zkušební e-mail na vaši vlastní schránku z nastavení. */
declare(strict_types=1);
require __DIR__ . '/spolecne.php';
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

try { $klic = nastaveni('klic_uklidu'); }
catch (Throwable $e) { http_response_code(500); exit("CHYBA  V api chybí soubor nastaveni.php, nebo v něm nejsou vyplněné tajemstvi a klic_uklidu (každý aspoň 32 znaků).\n"); }
if (!hash_equals($klic, is_string($_GET['klic'] ?? null) ? $_GET['klic'] : '')) { http_response_code(403); exit("Špatný klíč.\n"); }

$vse = true;
$rekni = function (bool $ok, string $co, string $rada = '') use (&$vse) { $vse = $vse && $ok; echo ($ok ? 'OK     ' : 'CHYBA  ') . $co . ($ok || !$rada ? '' : ". $rada") . "\n"; };
$zkus = function (callable $f): bool { try { return (bool)$f(); } catch (Throwable) { return false; } };

$rekni(PHP_VERSION_ID >= 80200, 'PHP ' . PHP_VERSION, 'V administraci zvolte 8.4');
foreach (['pdo_mysql', 'curl', 'mbstring'] as $r) $rekni(extension_loaded($r), "Rozšíření $r");
$rekni(nastaveni('tajemstvi') !== $klic, 'Tajemství a klíč úklidu se liší', 'Zvolte dva různé texty');
$rekni((bool)preg_match('~^https://[^/]+(/.*)?[^/]$~', nastaveni('adresa')), 'Adresa webu ' . nastaveni('adresa'), 'Musí začínat https:// a nekončit lomítkem');
$rekni(($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off', 'Stránka běží přes HTTPS', 'Zapněte HTTPS, jinak přihlášení nebude fungovat');
$rekni(nastaveni('turnstile_tajny') !== '', 'Tajný klíč Turnstile je vyplněný');
$rekni((bool)filter_var(nastaveni('posta_od'), FILTER_VALIDATE_EMAIL), 'Schránka ' . nastaveni('posta_od'));
$pripojeno = $zkus(fn() => db());
$rekni($pripojeno, 'Připojení k databázi', 'Zkontrolujte server, název, uživatele a heslo');
if ($pripojeno) {
  $chybi = array_filter(['ucty', 'registrace', 'prihlaseni', 'obnovy', 'souhlasy', 'slevy', 'pokusy'], fn($t) => !$zkus(fn() => sql("SELECT 1 FROM $t LIMIT 1")));
  $rekni(!$chybi, 'Tabulky v databázi', 'Naimportujte tabulky.sql, chybí: ' . implode(', ', $chybi));
  if (isset($_GET['posta']) && !$chybi) $rekni($zkus(fn() => posli(nastaveni('posta_od'), 'Zkouška pošty', "Dobrý den,\n\npošta z webu funguje.")), 'Zkušební e-mail odešel, podívejte se do schránky');
}
echo $vse ? "\nVšechno je připravené.\n" : "\nOpravte řádky s CHYBA a stránku obnovte.\n";
