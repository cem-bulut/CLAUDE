package com.tara3d.scanner.util

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.tara3d.scanner.core.ImageCodec
import com.tara3d.scanner.core.RgbImage
import java.io.ByteArrayOutputStream

object AndroidImageCodec : ImageCodec {
    override fun encodeJpeg(image: RgbImage, quality: Int): ByteArray = encode(image, Bitmap.CompressFormat.JPEG, quality)
    override fun encodePng(image: RgbImage): ByteArray = encode(image, Bitmap.CompressFormat.PNG, 100)

    private fun encode(image: RgbImage, format: Bitmap.CompressFormat, quality: Int): ByteArray {
        val bmp = toBitmap(image)
        val bos = ByteArrayOutputStream(image.width * image.height / 2)
        bmp.compress(format, quality, bos)
        bmp.recycle()
        return bos.toByteArray()
    }

    override fun decode(bytes: ByteArray): RgbImage {
        val opts = BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888 }
        val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts) ?: error("image decode failed")
        return fromBitmap(bmp).also { bmp.recycle() }
    }

    fun toBitmap(image: RgbImage): Bitmap {
        val bmp = Bitmap.createBitmap(image.width, image.height, Bitmap.Config.ARGB_8888)
        bmp.setPixels(image.pixels, 0, image.width, 0, 0, image.width, image.height)
        return bmp
    }

    fun fromBitmap(bmp: Bitmap): RgbImage {
        val img = RgbImage(bmp.width, bmp.height)
        bmp.getPixels(img.pixels, 0, bmp.width, 0, 0, bmp.width, bmp.height)
        return img
    }
}
