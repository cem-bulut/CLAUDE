package com.tara3d.scanner.core.export

import com.tara3d.scanner.core.Colors
import com.tara3d.scanner.core.MeshData
import java.io.ByteArrayOutputStream
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.sqrt

/**
 * Binary glTF 2.0 (.glb), metres, Y up. Textured meshes embed the texture image; otherwise vertex
 * colours are written as linear COLOR_0. The material is optionally KHR_materials_unlit, which
 * shows photographic scan colours as captured (lighting is already baked into them).
 */
object GlbWriter {
    fun write(
        mesh: MeshData,
        out: OutputStream,
        textureBytes: ByteArray? = null,
        textureMime: String = "image/jpeg",
        unlit: Boolean = true,
        name: String = "scan",
    ) {
        val n = mesh.vertexCount
        val textured = textureBytes != null && mesh.uvs != null
        val normals = mesh.normals ?: mesh.copy().also { it.computeNormals() }.normals!!
        val bin = ByteArrayOutputStream(n * 40 + mesh.indices.size * 4 + (textureBytes?.size ?: 0) + 64)
        data class View(val offset: Int, val length: Int, val target: Int?)
        val views = ArrayList<View>()
        fun addView(bytes: ByteArray, target: Int?): Int {
            while (bin.size() % 4 != 0) bin.write(0)
            views.add(View(bin.size(), bytes.size, target))
            bin.write(bytes)
            return views.size - 1
        }

        // POSITION
        val p = mesh.positions
        var minX = Float.MAX_VALUE; var minY = Float.MAX_VALUE; var minZ = Float.MAX_VALUE
        var maxX = -Float.MAX_VALUE; var maxY = -Float.MAX_VALUE; var maxZ = -Float.MAX_VALUE
        val posBuf = ByteBuffer.allocate(n * 12).order(ByteOrder.LITTLE_ENDIAN)
        for (v in 0 until n) {
            val x = p[v * 3]; val y = p[v * 3 + 1]; val z = p[v * 3 + 2]
            posBuf.putFloat(x); posBuf.putFloat(y); posBuf.putFloat(z)
            if (x < minX) minX = x; if (y < minY) minY = y; if (z < minZ) minZ = z
            if (x > maxX) maxX = x; if (y > maxY) maxY = y; if (z > maxZ) maxZ = z
        }
        if (n == 0) { minX = 0f; minY = 0f; minZ = 0f; maxX = 0f; maxY = 0f; maxZ = 0f }
        val vPos = addView(posBuf.array(), 34962)

        // NORMAL (must be unit length)
        val nrmBuf = ByteBuffer.allocate(n * 12).order(ByteOrder.LITTLE_ENDIAN)
        for (v in 0 until n) {
            var x = normals[v * 3]; var y = normals[v * 3 + 1]; var z = normals[v * 3 + 2]
            val l = sqrt(x * x + y * y + z * z)
            if (l > 1e-12f) { x /= l; y /= l; z /= l } else { x = 0f; y = 1f; z = 0f }
            nrmBuf.putFloat(x); nrmBuf.putFloat(y); nrmBuf.putFloat(z)
        }
        val vNrm = addView(nrmBuf.array(), 34962)

        var vColor = -1
        var vUv = -1
        if (textured) {
            val uv = mesh.uvs!!
            val uvBuf = ByteBuffer.allocate(n * 8).order(ByteOrder.LITTLE_ENDIAN)
            for (v in 0 until n) { uvBuf.putFloat(uv[v * 2]); uvBuf.putFloat(uv[v * 2 + 1]) }
            vUv = addView(uvBuf.array(), 34962)
        } else {
            val colors = mesh.resolvedVertexColors()
            val cBuf = ByteBuffer.allocate(n * 8).order(ByteOrder.LITTLE_ENDIAN)
            for (v in 0 until n) {
                val c = colors[v]
                cBuf.putShort((Colors.srgbToLinear(c shr 16) * 65535f + 0.5f).toInt().toShort())
                cBuf.putShort((Colors.srgbToLinear(c shr 8) * 65535f + 0.5f).toInt().toShort())
                cBuf.putShort((Colors.srgbToLinear(c) * 65535f + 0.5f).toInt().toShort())
                cBuf.putShort(65535.toShort())
            }
            vColor = addView(cBuf.array(), 34962)
        }
        val idxBuf = ByteBuffer.allocate(mesh.indices.size * 4).order(ByteOrder.LITTLE_ENDIAN)
        idxBuf.asIntBuffer().put(mesh.indices)
        val vIdx = addView(idxBuf.array(), 34963)
        val vImg = if (textured) addView(textureBytes!!, null) else -1
        while (bin.size() % 4 != 0) bin.write(0)
        val binBytes = bin.toByteArray()

        // JSON
        val j = StringBuilder()
        j.append("{\"asset\":{\"version\":\"2.0\",\"generator\":\"Tara3D scanner\"},")
        if (unlit) j.append("\"extensionsUsed\":[\"KHR_materials_unlit\"],")
        j.append("\"scene\":0,\"scenes\":[{\"nodes\":[0]}],")
        j.append("\"nodes\":[{\"mesh\":0,\"name\":").append(jsonString(name)).append("}],")
        j.append("\"meshes\":[{\"name\":").append(jsonString(name)).append(",\"primitives\":[{\"attributes\":{\"POSITION\":0,\"NORMAL\":1,")
        if (textured) j.append("\"TEXCOORD_0\":2") else j.append("\"COLOR_0\":2")
        j.append("},\"indices\":3,\"material\":0,\"mode\":4}]}],")
        j.append("\"materials\":[{\"name\":\"scan_material\",\"pbrMetallicRoughness\":{\"baseColorFactor\":[1,1,1,1],")
        if (textured) j.append("\"baseColorTexture\":{\"index\":0},")
        j.append("\"metallicFactor\":0,\"roughnessFactor\":1},\"doubleSided\":true")
        if (unlit) j.append(",\"extensions\":{\"KHR_materials_unlit\":{}}")
        j.append("}],")
        if (textured) {
            j.append("\"samplers\":[{\"magFilter\":9729,\"minFilter\":9729,\"wrapS\":33071,\"wrapT\":33071}],")
            j.append("\"textures\":[{\"sampler\":0,\"source\":0}],")
            j.append("\"images\":[{\"bufferView\":").append(vImg).append(",\"mimeType\":\"").append(textureMime).append("\"}],")
        }
        j.append("\"accessors\":[")
        j.append("{\"bufferView\":").append(vPos).append(",\"componentType\":5126,\"count\":").append(n).append(",\"type\":\"VEC3\",\"min\":[")
        j.append(minX).append(',').append(minY).append(',').append(minZ).append("],\"max\":[").append(maxX).append(',').append(maxY).append(',').append(maxZ).append("]},")
        j.append("{\"bufferView\":").append(vNrm).append(",\"componentType\":5126,\"count\":").append(n).append(",\"type\":\"VEC3\"},")
        if (textured) j.append("{\"bufferView\":").append(vUv).append(",\"componentType\":5126,\"count\":").append(n).append(",\"type\":\"VEC2\"},")
        else j.append("{\"bufferView\":").append(vColor).append(",\"componentType\":5123,\"normalized\":true,\"count\":").append(n).append(",\"type\":\"VEC4\"},")
        j.append("{\"bufferView\":").append(vIdx).append(",\"componentType\":5125,\"count\":").append(mesh.indices.size).append(",\"type\":\"SCALAR\"}")
        j.append("],\"bufferViews\":[")
        views.forEachIndexed { i, v ->
            if (i > 0) j.append(',')
            j.append("{\"buffer\":0,\"byteOffset\":").append(v.offset).append(",\"byteLength\":").append(v.length)
            if (v.target != null) j.append(",\"target\":").append(v.target)
            j.append('}')
        }
        j.append("],\"buffers\":[{\"byteLength\":").append(binBytes.size).append("}]}")
        val jsonRaw = j.toString().toByteArray(Charsets.UTF_8)
        val jsonPadded = ByteArray((jsonRaw.size + 3) / 4 * 4) { 0x20 }
        System.arraycopy(jsonRaw, 0, jsonPadded, 0, jsonRaw.size)

        val total = 12 + 8 + jsonPadded.size + 8 + binBytes.size
        val head = ByteBuffer.allocate(20).order(ByteOrder.LITTLE_ENDIAN)
        head.putInt(0x46546C67) // "glTF"
        head.putInt(2)
        head.putInt(total)
        head.putInt(jsonPadded.size)
        head.putInt(0x4E4F534A) // "JSON"
        out.write(head.array())
        out.write(jsonPadded)
        val binHead = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
        binHead.putInt(binBytes.size)
        binHead.putInt(0x004E4942) // "BIN\0"
        out.write(binHead.array())
        out.write(binBytes)
        out.flush()
    }

    fun jsonString(s: String): String {
        val sb = StringBuilder("\"")
        for (ch in s) {
            when {
                ch == '"' -> sb.append("\\\"")
                ch == '\\' -> sb.append("\\\\")
                ch < ' ' -> sb.append(String.format("\\u%04x", ch.code))
                else -> sb.append(ch)
            }
        }
        return sb.append('"').toString()
    }
}
