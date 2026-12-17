package com.tara3d.scanner.util

import android.content.Context

/** User settings (SharedPreferences). */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("tara3d", Context.MODE_PRIVATE)

    /** 0 = fast (160³), 1 = detailed (224³), 2 = ultra (288³). */
    var quality: Int
        get() = sp.getInt("quality", 1)
        set(v) = sp.edit().putInt("quality", v).apply()

    /** 0 = hybrid (raw + smoothed), 1 = raw only, 2 = smoothed only. */
    var depthSource: Int
        get() = sp.getInt("depthSource", 0)
        set(v) = sp.edit().putInt("depthSource", v).apply()

    var maxKeyframes: Int
        get() = sp.getInt("maxKeyframes", 60)
        set(v) = sp.edit().putInt("maxKeyframes", v).apply()

    var smoothing: Int
        get() = sp.getInt("smoothing", 2)
        set(v) = sp.edit().putInt("smoothing", v).apply()

    var keepLargest: Boolean
        get() = sp.getBoolean("keepLargest", true)
        set(v) = sp.edit().putBoolean("keepLargest", v).apply()

    var removeGround: Boolean
        get() = sp.getBoolean("removeGround", true)
        set(v) = sp.edit().putBoolean("removeGround", v).apply()

    var lastFormat: Int
        get() = sp.getInt("lastFormat", 0)
        set(v) = sp.edit().putInt("lastFormat", v).apply()

    fun gridResolution(q: Int = quality) = when (q) { 0 -> 160; 2 -> 288; else -> 224 }

    companion object {
        val QUALITY_LABELS = arrayOf("Hızlı (160³ voksel)", "Detaylı (224³ voksel)", "Ultra (288³ voksel)")
        val DEPTH_LABELS = arrayOf("Hibrit: ham + yumuşatılmış (önerilen)", "Yalnızca ham derinlik (en hassas)", "Yalnızca yumuşatılmış (en dolu)")
    }
}
