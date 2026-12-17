package com.tara3d.scanner.core

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Compact binary persistence for [MeshData] (texture is stored separately as an image file). */
object MeshStore {
    private const val MAGIC = 0x5433444D // "T3DM"
    private const val VERSION = 1

    fun write(mesh: MeshData, out: OutputStream) {
        val d = DataOutputStream(out.buffered(1 shl 16))
        d.writeInt(MAGIC); d.writeInt(VERSION)
        d.writeInt(mesh.vertexCount); d.writeInt(mesh.triangleCount)
        var flags = 0
        if (mesh.colors != null) flags = flags or 1
        if (mesh.normals != null) flags = flags or 2
        if (mesh.uvs != null) flags = flags or 4
        d.writeInt(flags)
        writeFloats(d, mesh.positions)
        writeInts(d, mesh.indices)
        mesh.colors?.let { writeInts(d, it) }
        mesh.normals?.let { writeFloats(d, it) }
        mesh.uvs?.let { writeFloats(d, it) }
        d.flush()
    }

    fun read(input: InputStream): MeshData {
        val d = DataInputStream(input.buffered(1 shl 16))
        require(d.readInt() == MAGIC) { "not a Tara3D mesh" }
        val ver = d.readInt()
        require(ver == VERSION) { "unsupported mesh version $ver" }
        val n = d.readInt(); val m = d.readInt(); val flags = d.readInt()
        val pos = readFloats(d, n * 3)
        val idx = readInts(d, m * 3)
        val col = if (flags and 1 != 0) readInts(d, n) else null
        val nrm = if (flags and 2 != 0) readFloats(d, n * 3) else null
        val uv = if (flags and 4 != 0) readFloats(d, n * 2) else null
        return MeshData(pos, idx, col, nrm, uv)
    }

    private const val CHUNK = 1 shl 14

    private fun writeFloats(d: DataOutputStream, a: FloatArray) {
        val bb = ByteBuffer.allocate(CHUNK * 4).order(ByteOrder.LITTLE_ENDIAN)
        var i = 0
        while (i < a.size) {
            val n = minOf(CHUNK, a.size - i)
            bb.clear(); bb.asFloatBuffer().put(a, i, n)
            d.write(bb.array(), 0, n * 4)
            i += n
        }
    }

    private fun writeInts(d: DataOutputStream, a: IntArray) {
        val bb = ByteBuffer.allocate(CHUNK * 4).order(ByteOrder.LITTLE_ENDIAN)
        var i = 0
        while (i < a.size) {
            val n = minOf(CHUNK, a.size - i)
            bb.clear(); bb.asIntBuffer().put(a, i, n)
            d.write(bb.array(), 0, n * 4)
            i += n
        }
    }

    private fun readFloats(d: DataInputStream, count: Int): FloatArray {
        val out = FloatArray(count)
        val buf = ByteArray(CHUNK * 4)
        val bb = ByteBuffer.wrap(buf).order(ByteOrder.LITTLE_ENDIAN)
        var i = 0
        while (i < count) {
            val n = minOf(CHUNK, count - i)
            d.readFully(buf, 0, n * 4)
            bb.clear(); bb.asFloatBuffer().get(out, i, n)
            i += n
        }
        return out
    }

    private fun readInts(d: DataInputStream, count: Int): IntArray {
        val out = IntArray(count)
        val buf = ByteArray(CHUNK * 4)
        val bb = ByteBuffer.wrap(buf).order(ByteOrder.LITTLE_ENDIAN)
        var i = 0
        while (i < count) {
            val n = minOf(CHUNK, count - i)
            d.readFully(buf, 0, n * 4)
            bb.clear(); bb.asIntBuffer().get(out, i, n)
            i += n
        }
        return out
    }
}
