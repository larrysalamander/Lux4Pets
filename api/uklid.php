<?php
/* Pravidelný úklid. Spouští ho CRON ve VEDOSu jednou denně: https://…/api/uklid.php?klic=KLIC_UKLIDU
   Maže prošlá přihlášení a odkazy, upozorní na dlouho nepoužité účty a po 30 dnech je smaže. */
declare(strict_types=1);
require __DIR__ . '/spolecne.php';
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

try {
  if (!hash_equals(nastaveni('klic_uklidu'), is_string($_GET['klic'] ?? null) ? $_GET['klic'] : '')) { http_response_code(403); exit("Špatný klíč.\n"); }
  if (!sql("SELECT GET_LOCK('lux4pets-uklid', 0)")->fetchColumn()) exit("Úklid už běží.\n");

  foreach (['registrace', 'prihlaseni', 'obnovy', 'pokusy'] as $t) sql("DELETE FROM $t WHERE konec <= UTC_TIMESTAMP()");

  // smazat účty, které jsou nepoužité celou dobu a nejméně 30 dní po upozornění
  $smazano = sql('DELETE FROM ucty WHERE naposledy < UTC_TIMESTAMP() - INTERVAL ? YEAR AND upozorneno < UTC_TIMESTAMP() - INTERVAL 30 DAY', [NECINNOST_LET])->rowCount();
  // otisk využité slevy stačí držet 3 roky, u existujících účtů po celou dobu
  sql('DELETE s FROM slevy s LEFT JOIN ucty u ON u.otisk = s.otisk WHERE u.id IS NULL AND s.kdy < UTC_TIMESTAMP() - INTERVAL ? YEAR', [NECINNOST_LET]);

  $upozorneno = 0;
  foreach (sql('SELECT id, email FROM ucty WHERE upozorneno IS NULL AND naposledy < UTC_TIMESTAMP() - INTERVAL ? YEAR + INTERVAL 30 DAY ORDER BY naposledy LIMIT 50', [NECINNOST_LET])->fetchAll() as $u) {
    if (!posli($u['email'], 'Účet brzy smažeme', "Dobrý den,\n\nsvůj účet Lux4Pets jste skoro " . NECINNOST_LET . " roky nepoužili. Za 30 dní ho proto smažeme.\n\nPokud si ho chcete nechat, stačí se přihlásit:\n" . nastaveni('adresa') . '/prihlaseni.html')) break;
    sql('UPDATE ucty SET upozorneno = UTC_TIMESTAMP() WHERE id = ?', [$u['id']]);
    $upozorneno++;
  }
  echo "Hotovo. Smazané účty: $smazano, upozornění: $upozorneno.\n";
} catch (Throwable $e) {
  zapis_chybu($e);
  http_response_code(500);
  echo "Úklid se nepovedl, podrobnosti jsou v api/chyby.log.\n";
}
