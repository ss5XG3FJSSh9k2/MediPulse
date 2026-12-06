package expo.modules.imageocr

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.util.Log
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt

class ImageOcrModule : Module() {
  private fun stripFileScheme(path: String): String =
    if (path.startsWith("file://")) path.removePrefix("file://") else path

  private fun decodeAndScale(file: File, maxLongSide: Int): Bitmap {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
      throw CodedException("ERR_IMAGE_OPEN", "Could not decode image: ${file.name}", null)
    }

    var sample = 1
    val longOrig = max(bounds.outWidth, bounds.outHeight)
    while (longOrig / (sample * 2) >= maxLongSide) {
      sample *= 2
    }

    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
    var bmp = BitmapFactory.decodeFile(file.absolutePath, opts)
      ?: throw CodedException("ERR_IMAGE_OPEN", "Could not decode image: ${file.name}", null)

    try {
      val exif = ExifInterface(file.absolutePath)
      val orientation = exif.getAttributeInt(
        ExifInterface.TAG_ORIENTATION,
        ExifInterface.ORIENTATION_NORMAL
      )
      val matrix = Matrix()
      when (orientation) {
        ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
        ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
        ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
        ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.preScale(-1f, 1f)
        ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.preScale(1f, -1f)
        ExifInterface.ORIENTATION_TRANSPOSE -> {
          matrix.preScale(-1f, 1f)
          matrix.postRotate(90f)
        }
        ExifInterface.ORIENTATION_TRANSVERSE -> {
          matrix.preScale(-1f, 1f)
          matrix.postRotate(270f)
        }
      }
      if (!matrix.isIdentity) {
        val rotated = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, matrix, true)
        if (rotated !== bmp) {
          bmp.recycle()
          bmp = rotated
        }
      }
    } catch (_: Exception) {
      // Ignore missing or unreadable EXIF tags.
    }

    val curLong = max(bmp.width, bmp.height)
    if (curLong > maxLongSide) {
      val scale = maxLongSide.toDouble() / curLong.toDouble()
      val w = max(1, (bmp.width * scale).roundToInt())
      val h = max(1, (bmp.height * scale).roundToInt())
      val scaled = Bitmap.createScaledBitmap(bmp, w, h, true)
      if (scaled !== bmp) {
        bmp.recycle()
        bmp = scaled
      }
    }
    return bmp
  }

  override fun definition() = ModuleDefinition {
    Name("ImageOcr")

    AsyncFunction("readImage") { path: String ->
      val cleanPath = stripFileScheme(path)
      val file = File(cleanPath)
      if (!file.exists()) {
        throw CodedException("ERR_IMAGE_OPEN", "Image file not found: $cleanPath", null)
      }

      var bmp: Bitmap? = null
      try {
        val start = System.currentTimeMillis()
        bmp = try {
          decodeAndScale(file, 2000)
        } catch (e: CodedException) {
          throw e
        } catch (e: Exception) {
          throw CodedException("ERR_IMAGE_OPEN", "Failed to open image ${file.name}: ${e.message}", e)
        }

        val visionText = try {
          val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
          val image = InputImage.fromBitmap(bmp, 0)
          Tasks.await(recognizer.process(image))
        } catch (t: Throwable) {
          Log.e("ImageOcr", "OCR failed on ${file.name}", t)
          throw CodedException("ERR_OCR", "OCR failed on ${file.name}: ${t.message}", t)
        }
        val ms = (System.currentTimeMillis() - start).toInt()

        val rawLines = mutableListOf<Map<String, Any>>()
        for (block in visionText.textBlocks) {
          for (line in block.lines) {
            val box = line.boundingBox
            rawLines.add(
              mapOf(
                "text" to line.text,
                "top" to (box?.top ?: 0),
                "left" to (box?.left ?: 0),
                "width" to (box?.width() ?: 0),
                "height" to (box?.height() ?: 0)
              )
            )
          }
        }
        rawLines.sortWith(compareBy({ it["top"] as Int }, { it["left"] as Int }))

        mapOf(
          "text" to visionText.text,
          "width" to bmp.width,
          "height" to bmp.height,
          "ms" to ms,
          "lines" to rawLines
        )
      } finally {
        try { bmp?.recycle() } catch (_: Exception) {}
      }
    }
  }
}
