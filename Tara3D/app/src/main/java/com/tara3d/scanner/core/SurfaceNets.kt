package com.tara3d.scanner.core

/**
 * Naive Surface Nets iso-surface extraction (zero level of the TSDF).
 * Produces an indexed, mostly manifold mesh with outward-facing (counter-clockwise) triangles.
 * Cells with an unobserved corner are skipped so no surface appears at the edge of the scanned space.
 */
object SurfaceNets {
    // corner n: dx = n & 1, dy = (n >> 1) & 1, dz = (n >> 2) & 1
    private val EDGES = intArrayOf(
        0, 1, 2, 3, 4, 5, 6, 7, // x edges
        0, 2, 1, 3, 4, 6, 5, 7, // y edges
        0, 4, 1, 5, 2, 6, 3, 7, // z edges
    )

    fun extract(vol: TsdfVolume, minWeight: Int = 2, progress: Progress = Progress.NONE): MeshData {
        val nx = vol.nx; val ny = vol.ny; val nz = vol.nz
        val cnx = nx - 1; val cny = ny - 1
        val tArr = vol.tsdf; val wArr = vol.weight; val cArr = vol.color
        val vs = vol.voxelSize
        var prev = IntArray(cnx * cny) { -1 }
        var cur = IntArray(cnx * cny) { -1 }
        val pos = FloatList(1 shl 16)
        val col = IntList(1 shl 14)
        val tris = IntList(1 shl 16)

        val values = FloatArray(8)
        val cornerOffsets = IntArray(8)
        for (n in 0 until 8) {
            cornerOffsets[n] = (n and 1) + ((n shr 1) and 1) * nx + ((n shr 2) and 1) * nx * ny
        }
        val sliceSize = nx * ny

        for (k in 0 until nz - 1) {
            java.util.Arrays.fill(cur, -1)
            // 1) one vertex per cell that straddles the surface
            for (j in 0 until cny) {
                for (i in 0 until cnx) {
                    val base = k * sliceSize + j * nx + i
                    var mask = 0
                    var valid = true
                    for (n in 0 until 8) {
                        val id = base + cornerOffsets[n]
                        if ((wArr[id].toInt() and 0xFF) < minWeight) { valid = false; break }
                        val v = tArr[id] / 32767f
                        values[n] = v
                        if (v < 0f) mask = mask or (1 shl n)
                    }
                    if (!valid || mask == 0 || mask == 255) continue
                    var sx = 0f; var sy = 0f; var sz = 0f; var cnt = 0
                    var cr = 0f; var cg = 0f; var cb = 0f; var cw = 0f
                    var e = 0
                    while (e < 24) {
                        val a = EDGES[e]; val b = EDGES[e + 1]
                        e += 2
                        val va = values[a]; val vb = values[b]
                        if ((va < 0f) == (vb < 0f)) continue
                        val t = va / (va - vb)
                        val ax = (a and 1).toFloat(); val ay = ((a shr 1) and 1).toFloat(); val az = ((a shr 2) and 1).toFloat()
                        val bxx = (b and 1).toFloat(); val byy = ((b shr 1) and 1).toFloat(); val bzz = ((b shr 2) and 1).toFloat()
                        sx += ax + t * (bxx - ax); sy += ay + t * (byy - ay); sz += az + t * (bzz - az)
                        cnt++
                        val ca = cArr[base + cornerOffsets[a]]; val cbv = cArr[base + cornerOffsets[b]]
                        val wa = (ca ushr 24) * (1f - t); val wb = (cbv ushr 24) * t
                        if (wa + wb > 0f) {
                            cr += (ca shr 16 and 0xFF) * wa + (cbv shr 16 and 0xFF) * wb
                            cg += (ca shr 8 and 0xFF) * wa + (cbv shr 8 and 0xFF) * wb
                            cb += (ca and 0xFF) * wa + (cbv and 0xFF) * wb
                            cw += wa + wb
                        }
                    }
                    val inv = 1f / cnt
                    pos.add3(
                        vol.originX + (i + 0.5f + sx * inv) * vs,
                        vol.originY + (j + 0.5f + sy * inv) * vs,
                        vol.originZ + (k + 0.5f + sz * inv) * vs,
                    )
                    col.add(if (cw > 0f) Colors.pack((cr / cw).toInt(), (cg / cw).toInt(), (cb / cw).toInt()) else 0)
                    cur[j * cnx + i] = col.size - 1
                }
            }
            // 2) faces for grid edges whose 4 surrounding cells are known
            for (j in 0 until ny) {
                for (i in 0 until nx) {
                    val id0 = k * sliceSize + j * nx + i
                    if ((wArr[id0].toInt() and 0xFF) < minWeight) continue
                    val inside = tArr[id0] < 0
                    // z edge: (i,j,k)-(i,j,k+1), cells in layer k
                    if (i >= 1 && j >= 1 && i < cnx && j < cny) {
                        val id1 = id0 + sliceSize
                        if ((tArr[id1] < 0) != inside) {
                            quad(tris, pos, cur[(j - 1) * cnx + (i - 1)], cur[(j - 1) * cnx + i], cur[j * cnx + i], cur[j * cnx + (i - 1)], inside)
                        }
                    }
                    if (k >= 1) {
                        // x edge: (i,j,k)-(i+1,j,k); cells (i,j-1,k-1),(i,j,k-1),(i,j,k),(i,j-1,k)
                        if (i < cnx && j >= 1 && j < cny) {
                            if ((tArr[id0 + 1] < 0) != inside) {
                                quad(tris, pos, prev[(j - 1) * cnx + i], prev[j * cnx + i], cur[j * cnx + i], cur[(j - 1) * cnx + i], inside)
                            }
                        }
                        // y edge: (i,j,k)-(i,j+1,k); cells (i-1,j,k-1),(i-1,j,k),(i,j,k),(i,j,k-1)
                        if (j < cny && i >= 1 && i < cnx) {
                            if ((tArr[id0 + nx] < 0) != inside) {
                                quad(tris, pos, prev[j * cnx + (i - 1)], cur[j * cnx + (i - 1)], cur[j * cnx + i], prev[j * cnx + i], inside)
                            }
                        }
                    }
                }
            }
            val tmp = prev; prev = cur; cur = tmp
            if (k % 8 == 0) progress.report(k.toFloat() / (nz - 1), "surface")
        }
        val colors = col.toArray()
        // Fill vertices that had no colour with the nearest coloured voxel.
        val p = pos.data
        for (v in colors.indices) {
            if (colors[v] == 0) {
                val c = vol.colorAt(p[v * 3], p[v * 3 + 1], p[v * 3 + 2])
                colors[v] = if (c == 0) 0xFFB0B0B0.toInt() else c
            }
        }
        val mesh = MeshData(pos.toArray(), tris.toArray(), colors)
        return mesh
    }

    private fun quad(tris: IntList, pos: FloatList, c0: Int, c1: Int, c2: Int, c3: Int, lowInside: Boolean) {
        if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return
        val p = pos.data
        val d02 = dist2(p, c0, c2)
        val d13 = dist2(p, c1, c3)
        if (lowInside) {
            // outward normal points along +axis: c0,c1,c2,c3 is counter-clockwise
            if (d02 <= d13) { tris.add3(c0, c1, c2); tris.add3(c0, c2, c3) } else { tris.add3(c0, c1, c3); tris.add3(c1, c2, c3) }
        } else {
            if (d02 <= d13) { tris.add3(c0, c2, c1); tris.add3(c0, c3, c2) } else { tris.add3(c0, c3, c1); tris.add3(c1, c3, c2) }
        }
    }

    private fun dist2(p: FloatArray, a: Int, b: Int): Float {
        val dx = p[a * 3] - p[b * 3]; val dy = p[a * 3 + 1] - p[b * 3 + 1]; val dz = p[a * 3 + 2] - p[b * 3 + 2]
        return dx * dx + dy * dy + dz * dz
    }
}
