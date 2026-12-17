package com.tara3d.scanner.core.export

import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

enum class LengthUnit(val label: String, val scale: Float) {
    METER("m", 1f), CENTIMETER("cm", 100f), MILLIMETER("mm", 1000f);
}

/** Fast decimal formatting without String.format (exports write millions of numbers). */
object Num {
    private val POW10 = LongArray(10).also { it[0] = 1; for (i in 1 until 10) it[i] = it[i - 1] * 10 }

    fun append(sb: StringBuilder, v: Float, decimals: Int = 6) {
        if (v.isNaN() || v.isInfinite()) { sb.append('0'); return }
        var x = v.toDouble()
        if (x < 0) { x = -x }
        val p = POW10[decimals]
        val scaled = Math.round(x * p)
        if (scaled == 0L) { sb.append('0'); return }
        if (v < 0) sb.append('-')
        val ip = scaled / p
        var frac = scaled % p
        sb.append(ip)
        if (frac != 0L) {
            var d = decimals
            while (frac % 10 == 0L) { frac /= 10; d-- }
            sb.append('.')
            val s = frac.toString()
            for (i in s.length until d) sb.append('0')
            sb.append(s)
        }
    }
}

/** Little-endian binary writer with a reusable buffer. */
class LeWriter(private val out: OutputStream, capacity: Int = 1 shl 16) {
    private val buf = ByteBuffer.allocate(capacity).order(ByteOrder.LITTLE_ENDIAN)

    private fun ensure(n: Int) { if (buf.remaining() < n) flush() }

    fun f32(v: Float) { ensure(4); buf.putFloat(v) }
    fun i32(v: Int) { ensure(4); buf.putInt(v) }
    fun u16(v: Int) { ensure(2); buf.putShort(v.toShort()) }
    fun u8(v: Int) { ensure(1); buf.put(v.toByte()) }
    fun bytes(b: ByteArray, off: Int = 0, len: Int = b.size) {
        flush()
        out.write(b, off, len)
    }
    fun ascii(s: String) = bytes(s.toByteArray(Charsets.US_ASCII))

    fun flush() {
        if (buf.position() > 0) {
            out.write(buf.array(), 0, buf.position())
            buf.clear()
        }
    }
}
