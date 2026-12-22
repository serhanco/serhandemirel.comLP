<?php
/*
 * E-posta ayarı ÖRNEĞİ. Bu dosyaya gerçek anahtar ya da parola YAZMA.
 *
 * 1. Bu dosyayı public_html'nin DIŞINA, bir üst klasöre kopyala ve adını değiştir:
 *      domains/serhandemirel.com/kart-posta-ayar.php
 * 2. Aşağıdaki boş alanları orada doldur, 'acik' değerini true yap.
 * 3. Sayfayı yenile: "E-posta" düğmesi artık kartı doğrudan gönderir.
 */
return [
    'acik'   => false,

    // 'resend' ya da 'smtp'
    'yontem' => 'smtp',

    // Resend kullanılacaksa: alan adı Resend'de doğrulanmış olmalı
    'resend_anahtar' => '',

    // SMTP kullanılacaksa (Hostinger e-posta kutusu için hazır değerler)
    'smtp' => [
        'sunucu'    => 'smtp.hostinger.com',
        'kapi'      => 465,           // 465: SSL, 587: STARTTLS
        'kullanici' => '',            // ör. kart@serhandemirel.com
        'parola'    => '',
    ],

    'gonderen_ad'    => 'Yılbaşı kartı',
    'gonderen_adres' => '',           // ör. kart@serhandemirel.com
    'yanit_adresi'   => '',           // boş kalabilir

    // En az 32 karakterlik rastgele bir metin (form jetonu bununla imzalanır)
    'gizli' => '',

    // Kötüye kullanım sınırları
    'sinir' => [
        'ip_saat'    => 5,
        'ip_gun'     => 15,
        'alici_gun'  => 2,
        'toplam_gun' => 200,
    ],

    // Sayaçların tutulduğu klasör (public_html dışında). İsim ve e-posta yazılmaz, yalnız karma tutulur.
    'veri' => __DIR__ . '/kart-posta-veri',
];
