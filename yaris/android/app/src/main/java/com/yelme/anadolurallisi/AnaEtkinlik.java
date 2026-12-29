package com.yelme.anadolurallisi;

import android.annotation.SuppressLint;
import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Display;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.util.Collections;

/** Oyunu tam ekran WebView içinde çalıştıran tek etkinlik. */
public final class AnaEtkinlik extends ComponentActivity {
    /** Kayıt (localStorage) bu kökene bağlıdır: değiştirilirse bütün oyuncular ilerlemesini yitirir. */
    private static final String KOKEN = WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String SAYFA = "https://" + KOKEN + "/oyun/index.html";
    /** Android 7, 8 ve 9'da sistem WebView'unu Chrome sağlar. */
    private static final String WEBVIEW_PAKETI =
            Build.VERSION.SDK_INT < 29 ? "com.android.chrome" : "com.google.android.webview";
    private static final long EN_UZUN_ACILIS_MS = 4000;
    private static final long YANIT_BEKLEME_MS = 400;

    private final Handler zamanlayici = new Handler(Looper.getMainLooper());
    private final Denetim.CokmeSayaci cokmeler = new Denetim.CokmeSayaci();
    private final AudioManager.OnAudioFocusChangeListener odakDinleyici = this::odakDegisti;

    private FrameLayout kok;
    private WebView web;
    private WebViewAssetLoader dosyalar;
    private AudioManager ses;
    private AudioFocusRequest odakIstegi;
    private boolean sayfaHazir;
    private boolean acilisBitti;
    private boolean webDurdu;
    private boolean kurtarma;

    // Kopru başka iş parçacığından okur.
    volatile boolean onde;
    volatile int enYuksekHz = 60;

    @Override
    protected void onCreate(Bundle durum) {
        SplashScreen acilis = SplashScreen.installSplashScreen(this);
        super.onCreate(durum);
        acilis.setKeepOnScreenCondition(() -> !acilisBitti);
        zamanlayici.postDelayed(() -> acilisBitti = true, EN_UZUN_ACILIS_MS);

        ses = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        dosyalar = new WebViewAssetLoader.Builder()
                .setDomain(KOKEN)
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        kok = new FrameLayout(this);
        kok.setBackgroundColor(getColor(R.color.kobalt));
        setContentView(kok);
        pencereyiAyarla();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                geri();
            }
        });
        oyunuAc();
    }

    // ---- Pencere ----

    private void pencereyiAyarla() {
        WindowManager.LayoutParams p = getWindow().getAttributes();
        if (Build.VERSION.SDK_INT >= 30) {
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        } else if (Build.VERSION.SDK_INT >= 28) {
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        getWindow().setAttributes(p);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        yenilemeHiziniSec();

        PowerManager guc = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (guc.isSustainedPerformanceModeSupported()) getWindow().setSustainedPerformanceMode(true);
        cubuklariGizle();
    }

    @SuppressWarnings("deprecation")
    private void yenilemeHiziniSec() {
        Display ekran = getWindowManager().getDefaultDisplay();
        Display.Mode[] kipler = ekran.getSupportedModes();
        Display.Mode simdiki = ekran.getMode();
        int n = kipler.length, s = 0;
        int[] en = new int[n], boy = new int[n];
        float[] hz = new float[n];
        for (int i = 0; i < n; i++) {
            en[i] = kipler[i].getPhysicalWidth();
            boy[i] = kipler[i].getPhysicalHeight();
            hz[i] = kipler[i].getRefreshRate();
            if (kipler[i].getModeId() == simdiki.getModeId()) s = i;
        }
        if (n == 0) return;
        int secim = Denetim.enHizli(en, boy, hz, s);
        enYuksekHz = Math.round(hz[secim < 0 ? s : secim]);
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.preferredDisplayModeId = kipler[secim < 0 ? s : secim].getModeId();
        getWindow().setAttributes(p);
    }

    private void cubuklariGizle() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean odakta) {
        super.onWindowFocusChanged(odakta);
        if (odakta) cubuklariGizle();
    }

    // ---- WebView ----

    private void oyunuAc() {
        ActivityManager y = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        if (y.getDeviceConfigurationInfo().reqGlEsVersion < 0x30000) {
            uyar(R.string.uyari_grafik_baslik, R.string.uyari_grafik, true);
            return;
        }
        WebView yeni;
        try {
            yeni = new WebView(this);
        } catch (RuntimeException e) {
            // WebView kapalıysa, silinmişse ya da o anda güncelleniyorsa kurucu hata verir.
            uyar(R.string.uyari_yok_baslik, R.string.uyari_yok, true);
            return;
        }
        if (Denetim.chromium(yeni.getSettings().getUserAgentString()) < Denetim.EN_AZ_CHROMIUM) {
            yeni.destroy();
            uyar(R.string.uyari_eski_baslik, R.string.uyari_eski, true);
            return;
        }
        web = yeni;
        sayfaHazir = false;
        if (webDurdu) {
            // Durdurulmuş zamanlayıcılar sürece aittir, yeni WebView'a da geçer.
            webDurdu = false;
            web.resumeTimers();
        }
        webAyarla(web);
        kok.removeAllViews();
        kok.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.requestFocus();
        // Oyun isterse çökmeden sonra daha düşük kaliteyle açılabilsin diye adres bunu bildirir.
        web.loadUrl(kurtarma ? SAYFA + "?kurtarma" : SAYFA);
    }

    @SuppressLint("SetJavaScriptEnabled") // Yalnızca paketteki kendi betiklerimiz çalışır.
    private void webAyarla(WebView w) {
        WebSettings a = w.getSettings();
        a.setJavaScriptEnabled(true);
        a.setDomStorageEnabled(true);
        a.setMediaPlaybackRequiresUserGesture(false);
        a.setAllowFileAccess(false);
        a.setAllowContentAccess(false);
        a.setGeolocationEnabled(false);
        a.setSupportZoom(false);
        a.setTextZoom(100);
        a.setCacheMode(WebSettings.LOAD_NO_CACHE);

        w.setBackgroundColor(getColor(R.color.kobalt));
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        // Uzun basınca metin seçme ve titreşim, dokunmatik düğmeleri bozar.
        w.setLongClickable(false);
        w.setOnLongClickListener(v -> true);
        w.setHapticFeedbackEnabled(false);
        if (Build.VERSION.SDK_INT >= 26) {
            w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
            w.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        }
        if (Build.VERSION.SDK_INT >= 35) w.setRequestedFrameRate(enYuksekHz);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        w.addJavascriptInterface(new Kopru(this), "Kopru");
        w.setWebViewClient(new Istemci());
    }

    private final class Istemci extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest istek) {
            WebResourceResponse yanit = dosyalar.shouldInterceptRequest(istek.getUrl());
            if (yanit != null) return yanit;
            return new WebResourceResponse("text/plain", "utf-8", 403, "Kapali",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest istek) {
            Uri adres = istek.getUrl();
            if (KOKEN.equals(adres.getHost())) return false;
            String sema = adres.getScheme();
            if (istek.hasGesture() && ("https".equals(sema) || "mailto".equals(sema))) {
                ac(new Intent(Intent.ACTION_VIEW, adres));
            }
            return true;
        }

        @Override
        public void onPageCommitVisible(WebView v, String adres) {
            acilisBitti = true;
        }

        @Override
        public void onPageFinished(WebView v, String adres) {
            if (v != web || sayfaHazir) return;
            sayfaHazir = true;
            acilisBitti = true;
            // Sayfa, uygulama arka plandayken yüklenmiş olabilir.
            if (!onde) olay("uygulama-durdu");
            v.evaluateJavascript("(()=>{const g=document.createElement('canvas').getContext('webgl2');"
                    + "if(!g)return false;const k=g.getExtension('WEBGL_lose_context');if(k)k.loseContext();return true})()",
                    sonuc -> {
                        if ("false".equals(sonuc) && v == web) {
                            webKapat();
                            uyar(R.string.uyari_grafik_baslik, R.string.uyari_grafik, true);
                        }
                    });
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail ayrinti) {
            if (v != web) return true;
            webKapat();
            // Arka planda bellek için kapatılması çökme değildir; kaliteyi düşürmesin, sayaca girmesin.
            kurtarma = onde || (Build.VERSION.SDK_INT >= 26 && ayrinti.didCrash());
            if (!kurtarma) return true;
            if (cokmeler.yenidenAcilsinMi(SystemClock.elapsedRealtime())) {
                // Arka planda bellek için kapatıldıysa yeniden yüklemek için dönüşü bekle.
                if (onde) oyunuAc();
            } else {
                uyar(R.string.uyari_cokme_baslik, R.string.uyari_cokme, false);
            }
            return true;
        }
    }

    private void webKapat() {
        if (web == null) return;
        WebView w = web;
        web = null;
        sayfaHazir = false;
        kok.removeView(w);
        w.destroy();
    }

    private void olay(String ad) {
        if (web != null && sayfaHazir) {
            web.evaluateJavascript("window.dispatchEvent(new Event('" + ad + "'))", null);
        }
    }

    // ---- Geri tuşu ----

    private void geri() {
        if (web == null || !sayfaHazir) {
            moveTaskToBack(true);
            return;
        }
        // Sayfa donmuşsa yanıt gelmez; oyuncu yine de çıkabilmeli.
        Runnable gec = () -> moveTaskToBack(true);
        zamanlayici.postDelayed(gec, YANIT_BEKLEME_MS * 3);
        web.evaluateJavascript("window.dispatchEvent(new Event('geri',{cancelable:true}))", islenmedi -> {
            zamanlayici.removeCallbacks(gec);
            if ("true".equals(islenmedi)) moveTaskToBack(true);
        });
    }

    // ---- Yaşam döngüsü ----

    @Override
    protected void onResume() {
        super.onResume();
        onde = true;
        cubuklariGizle();
        odakAl();
        if (web == null) {
            if (kok.getChildCount() == 0) oyunuAc();
            return;
        }
        if (webDurdu) {
            webDurdu = false;
            web.onResume();
            web.resumeTimers();
        }
        olay("uygulama-surdu");
    }

    @Override
    protected void onPause() {
        onde = false;
        odakBirak();
        if (web != null && sayfaHazir) {
            // Önce oyun duraklasın ve kaydetsin, sonra zamanlayıcılar dursun.
            WebView w = web;
            Runnable durdur = () -> webDurdur(w);
            zamanlayici.postDelayed(durdur, YANIT_BEKLEME_MS);
            w.evaluateJavascript("window.dispatchEvent(new Event('uygulama-durdu'))", s -> {
                zamanlayici.removeCallbacks(durdur);
                webDurdur(w);
            });
        } else {
            webDurdur(web);
        }
        super.onPause();
    }

    /** Bölünmüş ekranda oyuncu öbür uygulamaya geçince onPause gelmez; yarış yine de durmalı. */
    @Override
    public void onTopResumedActivityChanged(boolean ustte) {
        super.onTopResumedActivityChanged(ustte);
        if (onde && isInMultiWindowMode()) {
            olay(ustte ? "uygulama-surdu" : "uygulama-durdu");
        }
    }

    private void webDurdur(WebView w) {
        if (w == null || w != web || onde || webDurdu) return;
        webDurdu = true;
        w.onPause();
        w.pauseTimers();
    }

    @Override
    protected void onDestroy() {
        zamanlayici.removeCallbacksAndMessages(null);
        if (web != null && webDurdu) web.resumeTimers(); // Süreç boyunca geçerli bir ayardır, açık bırakılmalı.
        webKapat();
        super.onDestroy();
    }

    // ---- Ses odağı ----

    private void odakAl() {
        // Oyuncu kendi müziğini dinliyorsa kesme, oyunun sesi üstüne karışsın.
        if (ses.isMusicActive()) return;
        if (Build.VERSION.SDK_INT >= 26) {
            if (odakIstegi == null) {
                odakIstegi = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_GAME)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                        .setOnAudioFocusChangeListener(odakDinleyici, zamanlayici)
                        .build();
            }
            ses.requestAudioFocus(odakIstegi);
        } else {
            eskiOdak(true);
        }
    }

    private void odakBirak() {
        if (Build.VERSION.SDK_INT >= 26) {
            if (odakIstegi != null) ses.abandonAudioFocusRequest(odakIstegi);
        } else {
            eskiOdak(false);
        }
    }

    @SuppressWarnings("deprecation")
    private void eskiOdak(boolean al) {
        if (al) ses.requestAudioFocus(odakDinleyici, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        else ses.abandonAudioFocus(odakDinleyici);
    }

    /** Arama ya da alarm gibi geçici kesintide oyun durur. Kalıcı yitirişte (başka uygulamanın müziği) sesler karışır. */
    private void odakDegisti(int degisim) {
        if (!onde) return;
        if (degisim == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) olay("uygulama-durdu");
        else if (degisim == AudioManager.AUDIOFOCUS_GAIN) olay("uygulama-surdu");
    }

    // ---- Başka uygulamalar ----

    private boolean ac(Intent istek) {
        try {
            startActivity(istek);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    void magazaAc(@NonNull String paket) {
        if (!ac(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + paket)))) {
            ac(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + paket)));
        }
    }

    void paylas(@NonNull String yazi) {
        Intent istek = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, yazi);
        ac(Intent.createChooser(istek, getString(R.string.paylas_baslik)));
    }

    // ---- Uyarı ekranı ----

    private void uyar(int baslik, int yazi, boolean guncelle) {
        acilisBitti = true;
        int bosluk = dp(24);
        LinearLayout kutu = new LinearLayout(this);
        kutu.setOrientation(LinearLayout.VERTICAL);
        kutu.setGravity(Gravity.CENTER);
        kutu.setPadding(bosluk * 2, bosluk, bosluk * 2, bosluk);
        kutu.addView(metin(baslik, 22));
        TextView govde = metin(yazi, 16);
        govde.setPadding(0, dp(12), 0, dp(20));
        govde.setMaxWidth(dp(560));
        kutu.addView(govde);
        LinearLayout dugmeler = new LinearLayout(this);
        dugmeler.setGravity(Gravity.CENTER);
        if (guncelle) dugmeler.addView(dugme(R.string.dugme_guncelle, () -> magazaAc(WEBVIEW_PAKETI)));
        dugmeler.addView(dugme(R.string.dugme_yeniden, this::oyunuAc));
        kutu.addView(dugmeler);

        ScrollView kaydir = new ScrollView(this);
        kaydir.setFillViewport(true);
        kaydir.addView(kutu);
        kok.removeAllViews();
        kok.addView(kaydir);
    }

    private TextView metin(int yazi, int sp) {
        TextView t = new TextView(this);
        t.setText(yazi);
        t.setTextColor(getColor(R.color.kirik_beyaz));
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private Button dugme(int yazi, Runnable is) {
        Button d = new Button(this);
        d.setText(yazi);
        d.setAllCaps(false);
        d.setTextColor(Color.WHITE);
        d.setBackgroundTintList(getColorStateList(R.color.mercan));
        d.setOnClickListener(v -> is.run());
        return d;
    }

    private int dp(int deger) {
        return Math.round(deger * getResources().getDisplayMetrics().density);
    }
}
