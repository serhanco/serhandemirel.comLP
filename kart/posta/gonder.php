<?php
/*
 * Tek kart e-postası. GET: ucun hazır olup olmadığını söyler ve form jetonu verir. POST: kartı gönderir.
 * Ayarlar public_html dışındaki kart-posta-ayar.php dosyasından okunur; dosya yoksa uç kapalıdır.
 */
declare(strict_types=1);
ini_set('display_errors', '0');
mb_internal_encoding('UTF-8');

const KART_ADRES = 'https://serhandemirel.com/kart/';

function cevap(int $kod, array $v): void {
    http_response_code($kod);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($v, JSON_UNESCAPED_UNICODE);
    exit;
}

function ayar(): ?array {
    $yol = getenv('KART_POSTA_AYAR') ?: dirname(__DIR__, 3) . '/kart-posta-ayar.php';
    if (!is_file($yol)) return null;
    $a = include $yol;
    if (!is_array($a) || empty($a['acik'])) return null;
    if (!filter_var($a['gonderen_adres'] ?? '', FILTER_VALIDATE_EMAIL)) return null;
    if (strlen((string)($a['gizli'] ?? '')) < 32 || empty($a['veri'])) return null;
    $y = $a['yontem'] ?? '';
    if ($y === 'resend' && !empty($a['resend_anahtar'])) return $a;
    if ($y === 'smtp' && !empty($a['smtp']['sunucu']) && !empty($a['smtp']['kullanici']) && !empty($a['smtp']['parola'])) return $a;
    if ($y === 'dosya') return $a; // yalnız deneme: e-postayı veri klasörüne .eml olarak yazar
    return null;
}

function istemci(): string { return $_SERVER['REMOTE_ADDR'] ?? '0'; }

function jeton(array $a): string {
    $t = (string)time();
    return $t . '.' . substr(hash_hmac('sha256', $t . '|' . istemci(), $a['gizli']), 0, 32);
}

function jetonGecerli(array $a, string $j): bool {
    if (!preg_match('/^(\d{10})\.([0-9a-f]{32})$/', $j, $m)) return false;
    $yas = time() - (int)$m[1];
    if ($yas < 2 || $yas > 7200) return false;
    return hash_equals(substr(hash_hmac('sha256', $m[1] . '|' . istemci(), $a['gizli']), 0, 32), $m[2]);
}

/** Sınırları denetler ve bu gönderimi sayar. true: gönderilebilir, false: sınır doldu, null: sayaç tutulamıyor. */
function say(array $a, string $alici): ?bool {
    $s = ($a['sinir'] ?? []) + ['ip_saat' => 5, 'ip_gun' => 15, 'alici_gun' => 2, 'toplam_gun' => 200];
    $k = $a['veri'];
    if (!is_dir($k) && !@mkdir($k, 0700, true)) return null;
    $f = @fopen($k . '/sayac.json', 'c+');
    if (!$f || !flock($f, LOCK_EX)) return null;
    $v = json_decode((string)stream_get_contents($f), true) ?: [];
    $simdi = time();
    $v = array_values(array_filter($v, fn($x) => is_array($x) && $x[0] > $simdi - 86400));
    $ip = substr(hash_hmac('sha256', 'ip|' . istemci(), $a['gizli']), 0, 20);
    $al = substr(hash_hmac('sha256', 'al|' . mb_strtolower($alici), $a['gizli']), 0, 20);
    $ipS = $ipG = $alG = 0;
    foreach ($v as $x) {
        if ($x[1] === $ip) { $ipG++; if ($x[0] > $simdi - 3600) $ipS++; }
        if ($x[2] === $al) $alG++;
    }
    $izin = $ipS < $s['ip_saat'] && $ipG < $s['ip_gun'] && $alG < $s['alici_gun'] && count($v) < $s['toplam_gun'];
    if ($izin) $v[] = [$simdi, $ip, $al];
    rewind($f); ftruncate($f, 0); fwrite($f, json_encode($v)); fflush($f);
    flock($f, LOCK_UN); fclose($f);
    return $izin;
}

/** Linkteki kartı çözer: [ön yüz, dilek, kime, kimden, yazı, kurumsal, logo, dil] ve cevap kartında sonda 1 */
function kart(string $k): ?array {
    if (!preg_match('/^[A-Za-z0-9_-]{8,1400}$/', $k)) return null;
    $o = json_decode((string)base64_decode(strtr($k, '-_', '+/')), true);
    if (!is_array($o) || !array_is_list($o) || (count($o) !== 8 && !(count($o) === 9 && $o[8] === 1))) return null;
    if (!is_int($o[0]) || $o[0] < 0 || $o[0] > 500 || !empty($o[5])) return null;
    $dilek = is_int($o[1]) ? ($o[1] >= 0 && $o[1] < 10) : (is_string($o[1]) && mb_strlen($o[1]) <= 120);
    if (!$dilek || !is_string($o[2]) || !is_string($o[3]) || mb_strlen($o[2]) > 24 || mb_strlen($o[3]) > 24) return null;
    return ['kime' => isim($o[2]), 'kimden' => isim($o[3]), 'dil' => !empty($o[7]) ? 'tr' : 'en', 'cevap' => isset($o[8])];
}

/** E-postaya yalnız isme benzeyen metin girer; adres, link ve satır sonu girmez. */
function isim(string $s): string {
    $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
    return preg_match("/^[\p{L}\p{M}][\p{L}\p{M} .'’&\-]{0,23}$/u", $s) && !preg_match('/\.\p{L}{2,}/u', $s) && !preg_match('/www/i', $s) ? $s : '';
}

function metin(array $c, string $link): array {
    $h = fn(string $s) => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
    $tr = $c['dil'] === 'tr';
    if ($tr) {
        $konu = $c['kimden'] ? $c['kimden'] . ' sana bir yılbaşı kartı gönderdi' : 'Sana bir yılbaşı kartı var';
        $bas = $c['kime'] ? $c['kime'] . ', sana bir yılbaşı kartı var.' : 'Sana bir yılbaşı kartı var.';
        $govde = 'Zarfı açınca eski usul bir kartpostal kısa bir melodiyle açılıyor. İçinde senin için küçük bir dilek var.';
        $dugme = 'Kartını aç';
        $alt = ($c['kimden'] ?: 'Bir tanıdığın') . ' bu kartı serhandemirel.com/kart sayfasından gönderdi. E-posta adresin saklanmaz.';
    } else {
        $konu = $c['kimden'] ? $c['kimden'] . ' sent you a New Year card' : "You've got a New Year card";
        $bas = $c['kime'] ? $c['kime'] . ', you have a New Year card.' : 'You have a New Year card.';
        $govde = "Open the envelope and an old-fashioned postcard unfolds to a short tune. There's a little wish inside for you.";
        $dugme = 'Open your card';
        $alt = ($c['kimden'] ?: 'Someone you know') . ' sent this card from serhandemirel.com/kart. Your email address is not stored.';
    }
    if ($c['cevap']) {
        if ($c['kimden']) $konu = $tr ? $c['kimden'] . ' kartına cevap verdi' : $c['kimden'] . ' replied to your card';
        $bas = $tr ? ($c['kime'] ? $c['kime'] . ', kartına cevap geldi.' : 'Kartına cevap geldi.') : ($c['kime'] ? $c['kime'] . ', your card got a reply.' : 'Your card got a reply.');
    }
    // Siteye özel metinler (yayin/siteler/*.json "eposta" bölümü); yazılmayanlar yukarıdaki gibi kalır
    $o = is_file(__DIR__ . '/metin.json') ? (json_decode((string)file_get_contents(__DIR__ . '/metin.json'), true)[$c['dil']] ?? []) : [];
    $sec = fn(string $ad, string $isimsiz, string $isim, string $yer, string $eski): string => $isim !== '' && isset($o[$ad]) ? str_replace($yer, $isim, $o[$ad]) : ($isim === '' && isset($o[$isimsiz]) ? $o[$isimsiz] : $eski);
    if ($c['cevap']) {
        $konu = $c['kimden'] !== '' ? $sec('cevapKonu', '', $c['kimden'], '{kimden}', $konu) : $sec('', 'konuIsimsiz', '', '', $konu);
        $bas = $sec('cevapBaslik', 'cevapBaslikIsimsiz', $c['kime'], '{kime}', $bas);
    } else {
        $konu = $sec('konu', 'konuIsimsiz', $c['kimden'], '{kimden}', $konu);
        $bas = $sec('baslik', 'baslikIsimsiz', $c['kime'], '{kime}', $bas);
    }
    $govde = $o['metin'] ?? $govde;
    $dugme = $o['dugme'] ?? $dugme;
    $alt = isset($o['alt']) ? str_replace('{kimden}', $c['kimden'] ?: ($tr ? 'Bir tanıdığın' : 'Someone you know'), $o['alt']) : $alt;
    // İmza: kartları hazırlayanın adı ve dileği (ayarın "imza" bölümü)
    $imza = $imzaDuz = '';
    if (!empty($o['imza']) && !empty($o['imzaAd'])) {
        $ad = '<span style="font-family:Georgia,serif;font-style:italic;font-size:18px;color:#8a5a1e">' . $h($o['imzaAd']) . '</span>';
        if (!empty($o['imzaLink'])) $ad = '<a href="' . $h($o['imzaLink']) . '" target="_blank" style="text-decoration:none;color:#8a5a1e">' . $ad . '</a>';
        $imza = '<tr><td align="center" style="padding:16px 24px 6px;border-top:1px solid #eee6d6;font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:#33433c">' . str_replace('{ad}', $ad, $h($o['imza'])) . '</td></tr>';
        $imzaDuz = "\n\n" . str_replace('{ad}', $o['imzaAd'], $o['imza']) . (!empty($o['imzaLink']) ? ' ' . $o['imzaLink'] : '');
    }
    $u = $h($link);
    $html = '<!DOCTYPE html><html lang="' . $c['dil'] . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . $h($konu) . '</title></head>'
        . '<body style="margin:0;padding:0;background:#f3efe6"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3efe6"><tr><td align="center" style="padding:24px 12px">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">'
        . '<tr><td><a href="' . $u . '"><img src="' . KART_ADRES . 'onizleme.jpg" width="560" alt="' . $h($bas) . '" style="display:block;width:100%;height:auto;border:0"></a></td></tr>'
        . '<tr><td style="padding:26px 24px 8px;font-family:Georgia,serif;font-size:24px;line-height:1.3;color:#123d30">' . $h($bas) . '</td></tr>'
        . '<tr><td style="padding:0 24px 20px;font-family:Arial,sans-serif;font-size:16px;line-height:1.55;color:#33433c">' . $h($govde) . '</td></tr>'
        . '<tr><td align="center" style="padding:0 24px 28px"><a href="' . $u . '" style="display:inline-block;background:#c8262f;color:#ffffff;font-family:Arial,sans-serif;font-size:17px;font-weight:bold;text-decoration:none;padding:14px 30px;border-radius:28px">' . $h($dugme) . '</a></td></tr>'
        . $imza . '<tr><td' . ($imza ? ' align="center"' : '') . ' style="padding:' . ($imza ? '4px 24px 20px' : '14px 24px 22px;border-top:1px solid #eee6d6') . ';font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#6b776f">' . $h($alt) . '</td></tr>'
        . '</table></td></tr></table></body></html>';
    return ['konu' => $konu, 'html' => $html, 'duz' => $bas . "\n\n" . $govde . "\n\n" . $dugme . ': ' . $link . $imzaDuz . "\n\n" . $alt . "\n"];
}

function basAd(string $s): string { return '=?UTF-8?B?' . base64_encode($s) . '?='; }

function eml(array $a, string $alici, array $m): string {
    $s = 'k' . bin2hex(random_bytes(12));
    $alan = substr(strrchr($a['gonderen_adres'], '@'), 1);
    $b = 'From: ' . basAd($a['gonderen_ad'] ?? 'Yılbaşı kartı') . ' <' . $a['gonderen_adres'] . ">\r\n"
        . 'To: <' . $alici . ">\r\n"
        . (filter_var($a['yanit_adresi'] ?? '', FILTER_VALIDATE_EMAIL) ? 'Reply-To: <' . $a['yanit_adresi'] . ">\r\n" : '')
        . 'Subject: ' . basAd($m['konu']) . "\r\n"
        . 'Date: ' . date('r') . "\r\n"
        . 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $alan . ">\r\n"
        . "MIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=\"$s\"\r\n\r\n";
    foreach ([['text/plain', $m['duz']], ['text/html', $m['html']]] as [$t, $g]) {
        $b .= "--$s\r\nContent-Type: $t; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($g)) . "\r\n";
    }
    return $b . "--$s--\r\n";
}

function smtp(array $a, string $alici, string $eml): bool {
    $c = $a['smtp'];
    $kapi = (int)($c['kapi'] ?? 465);
    $tls = stream_context_create(['ssl' => ['peer_name' => $c['sunucu'], 'verify_peer' => true, 'verify_peer_name' => true]]);
    $f = @stream_socket_client(($kapi === 465 ? 'ssl://' : 'tcp://') . $c['sunucu'] . ':' . $kapi, $no, $err, 15, STREAM_CLIENT_CONNECT, $tls);
    if (!$f) return false;
    stream_set_timeout($f, 20);
    $oku = function () use ($f): int { $k = 0; while (($l = fgets($f, 1024)) !== false) { $k = (int)substr($l, 0, 3); if (($l[3] ?? ' ') !== '-') break; } return $k; };
    $de = function (string $s, int $bekle) use ($f, $oku): bool { fwrite($f, $s . "\r\n"); return $oku() === $bekle; };
    $ad = 'serhandemirel.com';
    $ok = $oku() === 220 && $de("EHLO $ad", 250);
    if ($ok && $kapi !== 465) $ok = $de('STARTTLS', 220) && stream_socket_enable_crypto($f, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) && $de("EHLO $ad", 250);
    $ok = $ok && $de('AUTH LOGIN', 334) && $de(base64_encode($c['kullanici']), 334) && $de(base64_encode($c['parola']), 235)
        && $de('MAIL FROM:<' . $a['gonderen_adres'] . '>', 250) && $de('RCPT TO:<' . $alici . '>', 250) && $de('DATA', 354)
        && $de(preg_replace('/^\./m', '..', rtrim($eml)) . "\r\n.", 250);
    @fwrite($f, "QUIT\r\n"); fclose($f);
    return $ok;
}

function resend(array $a, string $alici, array $m): bool {
    $v = ['from' => ($a['gonderen_ad'] ?? 'Yılbaşı kartı') . ' <' . $a['gonderen_adres'] . '>', 'to' => [$alici], 'subject' => $m['konu'], 'html' => $m['html'], 'text' => $m['duz']];
    if (filter_var($a['yanit_adresi'] ?? '', FILTER_VALIDATE_EMAIL)) $v['reply_to'] = $a['yanit_adresi'];
    $h = curl_init('https://api.resend.com/emails');
    curl_setopt_array($h, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $a['resend_anahtar'], 'Content-Type: application/json'], CURLOPT_POSTFIELDS => json_encode($v)]);
    curl_exec($h);
    $k = (int)curl_getinfo($h, CURLINFO_HTTP_CODE);
    curl_close($h);
    return $k >= 200 && $k < 300;
}

$a = ayar();
$yontem = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($yontem === 'GET' || $yontem === 'HEAD') cevap(200, $a ? ['hazir' => true, 'jeton' => jeton($a)] : ['hazir' => false]);
if ($yontem !== 'POST') cevap(405, ['hata' => 'yontem']);
if (!$a) cevap(503, ['hata' => 'kapali']);
$koken = parse_url($_SERVER['HTTP_ORIGIN'] ?? '', PHP_URL_HOST);
if (!$koken || strcasecmp($koken, (string)preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '')) !== 0) cevap(403, ['hata' => 'koken']);
$g = (string)file_get_contents('php://input', false, null, 0, 8192);
$v = json_decode($g, true);
if (!is_array($v)) cevap(400, ['hata' => 'veri']);
$al = fn(string $k): string => is_string($v[$k] ?? null) ? trim($v[$k]) : '';
if ($al('site') !== '') cevap(200, ['tamam' => true]); // gizli alanı dolduran robotlar
if (!jetonGecerli($a, $al('jeton'))) cevap(409, ['hata' => 'jeton', 'jeton' => jeton($a)]);
$alici = $al('alici');
if (strlen($alici) > 120 || !filter_var($alici, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n<>,;]/', $alici)) cevap(422, ['hata' => 'adres']);
$c = kart($al('k'));
if (!$c) cevap(400, ['hata' => 'kart']);
$izin = say($a, $alici);
if ($izin === null) cevap(503, ['hata' => 'sayac']);
if (!$izin) cevap(429, ['hata' => 'sinir']);
$m = metin($c, KART_ADRES . '?utm_source=email&utm_medium=kart&utm_campaign=yilbasi2027#k=' . $al('k'));
if ($a['yontem'] === 'dosya') $ok = (bool)file_put_contents($a['veri'] . '/deneme-' . bin2hex(random_bytes(4)) . '.eml', eml($a, $alici, $m));
elseif ($a['yontem'] === 'resend') $ok = resend($a, $alici, $m);
else $ok = smtp($a, $alici, eml($a, $alici, $m));
if (!$ok) { error_log('kart-posta: gonderilemedi (' . $a['yontem'] . ')'); cevap(502, ['hata' => 'gonderim', 'jeton' => jeton($a)]); }
cevap(200, ['tamam' => true, 'jeton' => jeton($a)]);
