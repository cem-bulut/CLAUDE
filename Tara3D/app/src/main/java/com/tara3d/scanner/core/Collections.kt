package com.tara3d.scanner.core

/** Growable primitive lists (avoid boxing for millions of elements). */
class FloatList(initial: Int = 1024) {
    var data = FloatArray(maxOf(4, initial)); private set
    var size = 0; private set

    fun add(v: Float) {
        if (size == data.size) data = data.copyOf(data.size * 2)
        data[size++] = v
    }

    fun add3(a: Float, b: Float, c: Float) {
        if (size + 3 > data.size) data = data.copyOf(maxOf(data.size * 2, size + 3))
        data[size] = a; data[size + 1] = b; data[size + 2] = c
        size += 3
    }

    fun toArray(): FloatArray = data.copyOf(size)
    fun clear() { size = 0 }
}

class IntList(initial: Int = 1024) {
    var data = IntArray(maxOf(4, initial)); private set
    var size = 0; private set

    fun add(v: Int) {
        if (size == data.size) data = data.copyOf(data.size * 2)
        data[size++] = v
    }

    fun add3(a: Int, b: Int, c: Int) {
        if (size + 3 > data.size) data = data.copyOf(maxOf(data.size * 2, size + 3))
        data[size] = a; data[size + 1] = b; data[size + 2] = c
        size += 3
    }

    operator fun get(i: Int) = data[i]
    operator fun set(i: Int, v: Int) { data[i] = v }
    fun toArray(): IntArray = data.copyOf(size)
    fun clear() { size = 0 }
    fun truncate(newSize: Int) { size = newSize }
}

/** Progress callback: fraction in [0,1] and a short stage label. */
fun interface Progress {
    fun report(fraction: Float, stage: String)

    companion object {
        val NONE = Progress { _, _ -> }
    }
}

/** Maps a sub-range of an outer progress. */
fun Progress.sub(from: Float, to: Float): Progress = Progress { f, s -> report(from + (to - from) * f.coerceIn(0f, 1f), s) }
