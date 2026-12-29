package com.yelme.anadolurallisi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class DenetimSinamasi {
    @Test
    public void chromiumSurumunuOkur() {
        assertEquals(74, Denetim.chromium("Mozilla/5.0 (Linux; Android 10; wv) Version/4.0 Chrome/74.0.3729.185 Mobile Safari/537.36"));
        assertEquals(143, Denetim.chromium("Mozilla/5.0 Chrome/143.0.0.0 Mobile"));
        assertEquals(0, Denetim.chromium("Mozilla/5.0"));
        assertEquals(0, Denetim.chromium(null));
        assertEquals(0, Denetim.chromium("Chrome/99999999999"));
    }

    @Test
    public void cozunurlukDegismedenEnHizliKipiSecer() {
        int[] en = {1080, 1080, 1440, 1080}, boy = {2400, 2400, 3200, 2400};
        float[] hz = {60, 90, 144, 120};
        assertEquals(3, Denetim.enHizli(en, boy, hz, 0));
        assertEquals(-1, Denetim.enHizli(en, boy, hz, 3));
        assertEquals(-1, Denetim.enHizli(new int[]{1}, new int[]{1}, new float[]{60}, 0));
    }

    @Test
    public void ardArdaCokmedeDurur() {
        Denetim.CokmeSayaci s = new Denetim.CokmeSayaci();
        assertTrue(s.yenidenAcilsinMi(5_000));
        assertFalse(s.yenidenAcilsinMi(20_000));
        assertTrue(s.yenidenAcilsinMi(120_000));
    }
}
