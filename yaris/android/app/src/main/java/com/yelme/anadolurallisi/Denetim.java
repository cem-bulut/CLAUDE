package com.yelme.anadolurallisi;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Android'e bağlı olmayan kararlar; birim sınaması bunları denetler. */
final class Denetim {
    /** Oyunun söz dizimi (?. ve ??) Chromium 80 ister. */
    static final int EN_AZ_CHROMIUM = 80;
    private static final Pattern CHROMIUM = Pattern.compile("Chrome/(\\d+)");
    private static final long COKME_ARALIGI_MS = 60_000;

    private Denetim() { }

    /** WebView paketinin sürüm adı üreticiye göre değişir; Chromium sürümünü tarayıcı kimliği doğru verir. */
    static int chromium(String kimlik) {
        if (kimlik == null) return 0;
        Matcher m = CHROMIUM.matcher(kimlik);
        try {
            return m.find() ? Integer.parseInt(m.group(1)) : 0;
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** Şu anki çözünürlüğü koruyan en yüksek yenileme hızının dizini; daha iyisi yoksa -1. */
    static int enHizli(int[] en, int[] boy, float[] hz, int simdi) {
        int secim = simdi;
        for (int i = 0; i < hz.length; i++) {
            if (en[i] == en[simdi] && boy[i] == boy[simdi] && hz[i] > hz[secim] + .5f) secim = i;
        }
        return secim == simdi ? -1 : secim;
    }

    static final class CokmeSayaci {
        private long onceki = Long.MIN_VALUE / 2;

        /** Kısa sürede ikinci çökmede false döner: sessizce yeniden açmak sonsuz döngü olur. */
        boolean yenidenAcilsinMi(long simdiMs) {
            boolean uzak = simdiMs - onceki > COKME_ARALIGI_MS;
            onceki = simdiMs;
            return uzak;
        }
    }
}
