<?php
// Formular-Skript meinlev.de: Terminmeldung (typ=termin) und Kontakt (typ=kontakt).
// Schickt die Angaben per Mail an mail@meinlev.de. Speichert nichts auf dem Server (ausser einem kurzen Zaehler gegen Missbrauch, ohne Inhalte). Kein Versand an Dritte.
// Bild (optional): nur JPG/PNG bis 10 MB, wird mit GD neu gerechnet (entfernt Schadcode-Reste und Metadaten) und NUR als Mail-Anhang verschickt. Die PHP-Temp-Datei wird sofort geloescht.
declare(strict_types=1);
date_default_timezone_set('Europe/Berlin');   // „Eingegangen“ in deutscher Zeit (vorher UTC)
header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');

const ZIEL = 'mail@meinlev.de';
const ABSENDER = 'formular@meinlev.de';   // Standard; massgeblich ist 'user' in der Zugangsdatei

// Versand per angemeldetem SMTP (Power Netz: mail() und Port 25 sind gesperrt).
// Zugangsdaten liegen NICHT hier und nicht im Repo, sondern in einer Datei AUSSERHALB von /httpdocs:
//   <Webspace>/meinlev-formular-smtp.php  mit Inhalt:  <?php return ['user' => 'formular@meinlev.de', 'pass' => '...'];
const SMTP_HOST = 'd310.x-mailer.de';
const SMTP_PORT = 587;
function smtp_zugang(): ?array {
    static $cache = false; if ($cache !== false) return $cache;
    $kandidaten = [dirname(__DIR__, 2) . '/meinlev-formular-smtp.php', dirname(__DIR__) . '/meinlev-formular-smtp.php'];
    foreach ($kandidaten as $f) {
        if (@is_file($f)) { $z = include $f; if (is_array($z) && !empty($z['user']) && !empty($z['pass'])) return $cache = $z; }
    }
    error_log('meinlev-formular: SMTP-Zugangsdatei fehlt (meinlev-formular-smtp.php oberhalb von httpdocs)');
    return $cache = null;
}
function absender(): string { $z = smtp_zugang(); return $z ? (string) $z['user'] : ABSENDER; }
function smtp_senden(string $an, string $von, string $betreff, string $kopf, string $inhalt): bool {
    $z = smtp_zugang(); if (!$z) return false;
    $s = @stream_socket_client('tcp://' . SMTP_HOST . ':' . SMTP_PORT, $nr, $txt, 15);
    if (!$s) { error_log("meinlev-formular: SMTP nicht erreichbar: $txt"); return false; }
    stream_set_timeout($s, 20);
    $lies = function () use ($s) { $r = ''; while (($l = fgets($s, 1024)) !== false) { $r .= $l; if (strlen($l) < 4 || $l[3] === ' ') break; } return $r; };
    $cmd = function (string $c, string $soll, string $log = '') use ($s, $lies) { fwrite($s, $c . "\r\n"); $a = $lies(); if (strpos($a, $soll) !== 0) { error_log('meinlev-formular: SMTP ' . ($log !== '' ? $log : strtok($c, ' ')) . ' -> ' . trim($a)); return false; } return true; };
    $ok = strpos($lies(), '220') === 0 && $cmd('EHLO meinlev.de', '250') && $cmd('STARTTLS', '220');
    if ($ok) {
        stream_context_set_option($s, 'ssl', 'peer_name', SMTP_HOST);
        $ok = (bool) @stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT') ? STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT : 0));
        if (!$ok) error_log('meinlev-formular: STARTTLS fehlgeschlagen');
    }
    $ok = $ok && $cmd('EHLO meinlev.de', '250')
        && $cmd('AUTH LOGIN', '334') && $cmd(base64_encode((string) $z['user']), '334', 'AUTH user') && $cmd(base64_encode((string) $z['pass']), '235', 'AUTH pass')
        && $cmd("MAIL FROM:<$von>", '250') && $cmd("RCPT TO:<$an>", '250') && $cmd('DATA', '354');
    if ($ok) {
        $daten = "To: <$an>\r\nSubject: $betreff\r\nDate: " . date('r') . "\r\nMessage-ID: <" . bin2hex(random_bytes(8)) . "@meinlev.de>\r\n" . $kopf . "\r\n\r\n" . $inhalt;
        $daten = preg_replace('/^\./m', '..', str_replace(["\r\n", "\n"], ["\n", "\r\n"], $daten));
        fwrite($s, $daten . "\r\n.\r\n");
        $a = $lies(); $ok = strpos($a, '250') === 0; if (!$ok) error_log('meinlev-formular: SMTP DATA -> ' . trim($a));
    }
    @fwrite($s, "QUIT\r\n"); fclose($s);
    return $ok;
}

function antwort(bool $ok, string $fehler = ''): void {
    echo json_encode($ok ? ['ok' => true] : ['ok' => false, 'fehler' => $fehler], JSON_UNESCAPED_UNICODE);
    exit;
}
function feld(string $k, int $max): string {
    $v = isset($_POST[$k]) && is_string($_POST[$k]) ? trim($_POST[$k]) : '';
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $v) ?? '';
    return mb_substr($v, 0, $max);
}
function einzeilig(string $v): string { return trim(preg_replace('/[\r\n]+/', ' ', $v) ?? ''); }

// Liefert [jpeg-bytes, dateiname] oder null (kein Bild). Bricht bei ungueltigem Bild mit Fehlermeldung ab.
function bild_aus_upload(string $titel): ?array {
    if (!isset($_FILES['foto']) || !is_array($_FILES['foto']) || ($_FILES['foto']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) { return null; }
    $f = $_FILES['foto']; $tmp = (string) ($f['tmp_name'] ?? '');
    $weg = function () use ($tmp) { if ($tmp !== '' && is_file($tmp)) { @unlink($tmp); } };
    if (($f['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file($tmp)) { $weg(); antwort(false, 'Das Bild konnte nicht übertragen werden. Bitte höchstens 10 MB oder schick es per E-Mail an ' . ZIEL . '.'); }
    if ((int) $f['size'] > 10 * 1024 * 1024) { $weg(); antwort(false, 'Das Bild ist zu groß. Bitte höchstens 10 MB.'); }
    $info = @getimagesize($tmp);
    $typ = is_array($info) ? (int) $info[2] : 0;
    if (!in_array($typ, [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) { $weg(); antwort(false, 'Bitte nur ein Bild als JPG oder PNG auswählen.'); }
    $w = (int) $info[0]; $h = (int) $info[1];
    if ($w < 200 || $h < 200 || $w * $h > 50000000) { $weg(); antwort(false, 'Das Bild ist zu klein oder zu groß (Pixel). Bitte ein anderes Bild nehmen.'); }
    if (!function_exists('imagecreatefromjpeg')) { $weg(); antwort(false, 'Bilder können gerade nicht angenommen werden. Bitte schick es per E-Mail an ' . ZIEL . '.'); }
    @ini_set('memory_limit', '512M');
    $src = $typ === IMAGETYPE_JPEG ? @imagecreatefromjpeg($tmp) : @imagecreatefrompng($tmp);
    $weg();   // Original sofort loeschen, weiter nur im Speicher
    if (!$src) { antwort(false, 'Das Bild ließ sich nicht öffnen. Bitte ein anderes Bild nehmen.'); }
    $max = 2400; $f_ = min(1, $max / max($w, $h)); $nw = max(1, (int) round($w * $f_)); $nh = max(1, (int) round($h * $f_));
    $dst = imagecreatetruecolor($nw, $nh);
    imagefill($dst, 0, 0, imagecolorallocate($dst, 255, 255, 255));   // transparente PNG auf Weiss
    imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
    imagedestroy($src);
    ob_start(); imagejpeg($dst, null, 85); $jpg = (string) ob_get_clean(); imagedestroy($dst);
    if ($jpg === '') { antwort(false, 'Das Bild ließ sich nicht verarbeiten. Bitte schick es per E-Mail an ' . ZIEL . '.'); }
    $name = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower(iconv('UTF-8', 'ASCII//TRANSLIT', $titel) ?: 'bild')) ?? 'bild', '-');
    return [$jpg, 'bild-' . substr($name !== '' ? $name : 'termin', 0, 50) . '.jpg'];
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); antwort(false, 'Bitte das Formular benutzen.'); }

// Spam: Honigtopf, Mindestzeit 3 Sekunden, Hoechstzeit 6 Stunden, hoechstens 8 Meldungen je Stunde und Adresse
if (feld('website', 50) !== '') { antwort(true); }
$t = (int) feld('t', 20);
$jetzt = (int) round(microtime(true) * 1000);
if ($t <= 0 || $jetzt - $t < 3000 || $jetzt - $t > 6 * 3600 * 1000) {
    antwort(false, 'Bitte lade die Seite neu und sende das Formular noch einmal.');
}
$zaehler = sys_get_temp_dir() . '/meinlev-form-' . substr(hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . date('YmdH')), 0, 24);
$n = is_file($zaehler) ? (int) @file_get_contents($zaehler) : 0;
if ($n >= 8) { antwort(false, 'Zu viele Meldungen in kurzer Zeit. Bitte versuche es später noch einmal oder schreib an ' . ZIEL . '.'); }
@file_put_contents($zaehler, (string) ($n + 1));
foreach ((array) @glob(sys_get_temp_dir() . '/meinlev-form-*') as $alt) { if (is_file($alt) && filemtime($alt) < time() - 7200) { @unlink($alt); } }

if (feld('ok', 5) !== '1') { antwort(false, 'Bitte stimme der Verarbeitung deiner Angaben zu.'); }
$typ = feld('typ', 10);
$mail = einzeilig(feld('mail', 160));
if (!filter_var($mail, FILTER_VALIDATE_EMAIL)) { antwort(false, 'Bitte gib eine gültige E-Mail-Adresse an.'); }

$foto = null;
if ($typ === 'kontakt') {
    $name = einzeilig(feld('name', 100));
    $thema = einzeilig(feld('thema', 60));
    $nachricht = feld('nachricht', 3000);
    if ($name === '' || $nachricht === '') { antwort(false, 'Bitte fülle Name und Nachricht aus.'); }
    $text = "Nachricht über das Kontaktformular auf meinlev.de\n\nThema: $thema\nName: $name\nE-Mail: $mail\n\n$nachricht\n\nEingegangen: " . date('d.m.Y H:i') . " Uhr\n";
    $betreff = 'Kontaktformular: ' . ($thema !== '' ? $thema : 'Nachricht');
} elseif ($typ === 'termin') {
    $titel = einzeilig(feld('titel', 160)); $von = feld('von', 10); $bis = feld('bis', 10);
    $zeit = einzeilig(feld('zeit', 60)); $kat = einzeilig(feld('kat', 60)); $ort = einzeilig(feld('ort', 200));
    $stadtteil = einzeilig(feld('stadtteil', 60)); $org = einzeilig(feld('org', 120)); $link = einzeilig(feld('link', 250));
    $beschr = feld('text', 1200); $bild = feld('bild', 1) === '1'; $nachweis = einzeilig(feld('nachweis', 120)); $ref = einzeilig(feld('ref', 60)); $vorab = einzeilig(feld('vorab', 400));
    if ($titel === '' || $ort === '' || $org === '' || $von === '') { antwort(false, 'Bitte fülle alle mit * markierten Felder aus.'); }
    $d = DateTime::createFromFormat('Y-m-d', $von);
    if (!$d || $d->format('Y-m-d') !== $von) { antwort(false, 'Bitte gib ein gültiges Datum an.'); }
    $d2 = $bis !== '' ? DateTime::createFromFormat('Y-m-d', $bis) : null;
    if ($bis !== '' && (!$d2 || $d2->format('Y-m-d') !== $bis || $bis < $von)) { antwort(false, 'Bitte prüfe das Enddatum.'); }
    if ($link !== '' && !preg_match('#^https?://#i', $link)) { antwort(false, 'Der Link muss mit https:// beginnen.'); }
    if (preg_match('#https?://#i', $titel . $org . $ort)) { antwort(false, 'Bitte trage Links nur im Feld für Link ein.'); }
    $tage = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
    $dt = fn(DateTime $x): string => $tage[(int) $x->format('w')] . ', ' . $x->format('d.m.Y');
    $datumtext = $dt($d) . ($d2 && $bis !== $von ? ' bis ' . $dt($d2) : '');
    $text = "Terminmeldung über das Formular auf meinlev.de\n\n"
      . "Veranstaltung: $titel\nDatum: $datumtext\nUhrzeit: " . ($zeit !== '' ? $zeit : '-') . "\nOrt: $ort\nStadtteil: " . ($stadtteil !== '' ? $stadtteil : '-') . "\n"
      . "Thema: " . ($kat !== '' ? $kat : '-') . "\nVeranstalter: $org\nLink: " . ($link !== '' ? $link : '-') . "\n"
      . "Beschreibung: " . ($beschr !== '' ? $beschr : '-') . "\nBildrechte bestätigt: " . ($bild ? 'ja' : 'kein Bild / nicht bestätigt') . "\nBildnachweis: " . ($nachweis !== '' ? $nachweis : '-') . "\n\n"
      . "Rückfragen an: $mail\n" . ($ref !== '' ? "Vorausgefüllter Link, Kennung: $ref\n" : '') . ($vorab !== '' ? "$vorab\n" : '')
      . "Eingegangen: " . date('d.m.Y H:i') . " Uhr\n\n"
      . "Hinweis: Angaben ungeprüft. Vor der Veröffentlichung Datum, Uhrzeit und Ort gegenprüfen. Einwilligung zur Verarbeitung wurde im Formular erteilt.\n";
    $foto = bild_aus_upload($titel);
    if ($foto && !$bild) { antwort(false, 'Bitte bestätige, dass du die Rechte an dem Bild hast.'); }
    if ($foto) { $text .= "Bild: im Anhang (" . $foto[1] . ", neu gerechnet, ohne Metadaten)\n"; }
    $betreff = 'Terminformular: ' . mb_substr($titel, 0, 80) . ' (' . $d->format('d.m.Y') . ')' . ($ref !== '' ? ' [' . $ref . ']' : '');
} else {
    antwort(false, 'Unbekanntes Formular.');
}

$header = [
    'From: Mein Leverkusen Formular <' . absender() . '>',
    'Reply-To: ' . $mail,
    'MIME-Version: 1.0',
    'X-Mailer: meinlev-formular',
];
if ($foto) {
    $grenze = 'ml-' . bin2hex(random_bytes(12));
    $header[] = 'Content-Type: multipart/mixed; boundary="' . $grenze . '"';
    $body = "--$grenze\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n" . $text . "\r\n"
          . "--$grenze\r\nContent-Type: image/jpeg; name=\"" . $foto[1] . "\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=\"" . $foto[1] . "\"\r\n\r\n"
          . chunk_split(base64_encode($foto[0]), 76, "\r\n") . "--$grenze--\r\n";
} else {
    $header[] = 'Content-Type: text/plain; charset=UTF-8';
    $header[] = 'Content-Transfer-Encoding: 8bit';
    $body = $text;
}
$betreffKod = '=?UTF-8?B?' . base64_encode($betreff) . '?=';
$ok = smtp_senden(ZIEL, absender(), $betreffKod, implode("\r\n", $header), $body);
if (!$ok) { http_response_code(500); antwort(false, ''); }   // leer: Seite bietet den E-Mail-Weg an
antwort(true);
