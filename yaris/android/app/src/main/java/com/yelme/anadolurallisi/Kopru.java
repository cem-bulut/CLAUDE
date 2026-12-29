package com.yelme.anadolurallisi;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Web tarafındaki window.Kopru. İşlevler WebView'un kendi iş parçacığında çağrılır.
 * Yalnızca paketteki sayfa yüklendiği için bu arayüze dış içerik erişemez.
 */
final class Kopru {
    private final AnaEtkinlik etkinlik;
    private final Vibrator titresim;
    private final boolean gucAyarli;

    Kopru(AnaEtkinlik etkinlik) {
        this.etkinlik = etkinlik;
        Vibrator v = (Vibrator) etkinlik.getApplicationContext().getSystemService(Context.VIBRATOR_SERVICE);
        titresim = v != null && v.hasVibrator() ? v : null;
        gucAyarli = titresim != null && Build.VERSION.SDK_INT >= 26 && titresim.hasAmplitudeControl();
    }

    @JavascriptInterface
    public void titre(int ms, int guc) {
        if (titresim == null) return;
        if (ms <= 0 || guc <= 0) {
            titresim.cancel();
            return;
        }
        // Arka plandayken titremesin.
        if (!etkinlik.onde) return;
        int sure = Math.min(ms, 1000);
        if (Build.VERSION.SDK_INT >= 26) {
            int siddet = gucAyarli ? Math.min(guc, 255) : VibrationEffect.DEFAULT_AMPLITUDE;
            titresim.vibrate(VibrationEffect.createOneShot(sure, siddet));
        } else {
            eskiTitre(sure);
        }
    }

    @SuppressWarnings("deprecation")
    private void eskiTitre(int ms) {
        titresim.vibrate(ms);
    }

    @JavascriptInterface
    public void cik() {
        etkinlik.runOnUiThread(etkinlik::finishAndRemoveTask);
    }

    @JavascriptInterface
    public String surum() {
        return BuildConfig.VERSION_NAME;
    }

    /** ram: GB (ondalıklı), cekirdek: işlemci çekirdeği, api: Android API düzeyi, hz: ekranın en yüksek yenileme hızı. */
    @JavascriptInterface
    public String cihaz() {
        ActivityManager.MemoryInfo bellek = new ActivityManager.MemoryInfo();
        ActivityManager y = (ActivityManager) etkinlik.getSystemService(Context.ACTIVITY_SERVICE);
        y.getMemoryInfo(bellek);
        try {
            return new JSONObject()
                    .put("ram", Math.round(bellek.totalMem / 107374182.4) / 10.0)
                    .put("cekirdek", Runtime.getRuntime().availableProcessors())
                    .put("api", Build.VERSION.SDK_INT)
                    .put("hz", etkinlik.enYuksekHz)
                    .toString();
        } catch (JSONException e) {
            return "{}";
        }
    }

    @JavascriptInterface
    public void yildizla() {
        etkinlik.runOnUiThread(() -> etkinlik.magazaAc(BuildConfig.APPLICATION_ID));
    }

    @JavascriptInterface
    public void paylas(String yazi) {
        if (yazi == null || yazi.isEmpty()) return;
        etkinlik.runOnUiThread(() -> etkinlik.paylas(yazi));
    }
}
