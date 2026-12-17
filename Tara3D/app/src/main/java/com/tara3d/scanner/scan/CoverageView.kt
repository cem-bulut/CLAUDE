package com.tara3d.scanner.scan

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View

/** Radar-style indicator: which directions around the object have been scanned. */
class CoverageView @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : View(context, attrs) {
    private var coverage = BooleanArray(72)
    private var azimuth = 0f
    private var active = false
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.BUTT }
    private val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    private val bg = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x88000000.toInt() }
    private val rect = RectF()

    fun update(cov: BooleanArray, az: Float, isActive: Boolean) {
        System.arraycopy(cov, 0, coverage, 0, minOf(cov.size, coverage.size))
        azimuth = az
        active = isActive
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val s = minOf(width, height).toFloat()
        val cx = width / 2f; val cy = height / 2f
        canvas.drawCircle(cx, cy, s / 2f, bg)
        val ring = s * 0.1f
        paint.strokeWidth = ring * 0.85f
        // band 0 = inner ring, band 2 = outer ring
        for (band in 0 until 3) {
            val r = s * 0.17f + band * ring * 1.05f
            rect.set(cx - r, cy - r, cx + r, cy + r)
            for (bin in 0 until 24) {
                paint.color = if (coverage[band * 24 + bin]) 0xFF3DDC84.toInt() else 0x55FFFFFF
                // azimuth 0 = +Z (towards the user at placement); draw clockwise from top
                val start = -90f + bin * 15f + 1f
                canvas.drawArc(rect, start, 13f, false, paint)
            }
        }
        if (active) {
            val r = s * 0.47f
            val a = Math.toRadians((azimuth * 180.0 / Math.PI) - 90.0)
            canvas.drawCircle(cx + (r * Math.cos(a)).toFloat(), cy + (r * Math.sin(a)).toFloat(), s * 0.035f, dot)
        }
    }
}
