# Yelme logo yarışması

Yelme: yeni kurulan Türk oyun firması. İlk oyunu Anadolu Rallisi (81 ilde geçen 3B arcade ralli). Ad Göktürkçe; Tonyukuk Yazıtı'nda
"yelme", çoğunlukla "öncü atlı birlik / keşif kolu" diye çevrilir ("yel-": tempolu gitmek, tırıs). Firma ileride başka türde oyunlar da çıkaracak.

## Teslim (klasörünüze)
- `simge.svg`: viewBox="0 0 512 512", kare. Zemini kendisi dolu (tam kare; Play köşeleri kendi yuvarlatır). Yazısız ya da en çok bir harf/işaret.
- `yatay.svg`: işaret + "Yelme" yazısı, yatay; viewBox içeriğe sıkı. Zemini kendi taşısın (dolu dikdörtgen/şekil) ya da hem açık hem koyu
  zeminde okunacak biçimde olsun: önizlemede krem zeminde VE oyun afişi üzerinde sınanır.
- `NOT.md`: en çok 80 sözcük: fikir, neden Yelme.
- `onizleme.png`: `goster.js` ile üretilir.

## Kurallar
- Saf SVG: yol ve temel şekiller. `<text>`, dış yazı tipi, raster, filtre YOK. Yazı YOL olmalı: ya kendiniz çizin ya da fontTools ile
  bir OFL yazı tipinden (/home/user/CLAUDE/yaris/yazi/*.woff2 ya da pypi/npm'den OFL lisanslı) yola çevirin ve harfleri logoya göre uyarlayın.
- Düz renk, en çok 4 renk. 16 px'te seçilmeli, tek renge indirgenince de çalışmalı.
- Özgün: bilinen bir markanın (Ferrari, Mustang, Porsche vb. atları dahil), devlet, ordu, parti ya da derneğin işaretine benzemesin.
  Bozkurt, ay-yıldız, tuğ/kılıç gibi siyasi ya da askerî okunacak simge kullanmayın.
- Doğru anatomi, temiz eğriler, optik denge. Klişe (gamepad, joystick, alev) yok.
- Göktürk harfi kullanılırsa: YeLMe = U+10C18 (y2), U+10C20 (l2), U+10C22 (m), U+10C00 (a/e), SAĞDAN SOLA yazılır. Harf biçimlerini Unicode
  tablosundan ya da Noto Sans Old Turkic'ten (OFL) doğrulayın.

## Puanlama (100)
Akılda kalıcılık 25, küçük boyda okunurluk 20, Yelme anlamına uygunluk 20, zanaat (eğri, denge, yazı) 25, özgünlük 10.
