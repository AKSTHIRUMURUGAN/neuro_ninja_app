package com.neuroninja.app

import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File

class NinjaReceiptOcrModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "NinjaReceiptOcrModule"

  @ReactMethod
  fun recognizeText(imageUri: String, promise: Promise) {
    if (imageUri.isBlank()) {
      promise.reject("E_INVALID_URI", "Image URI cannot be empty")
      return
    }

    try {
      val uri = if (imageUri.startsWith("file://") || imageUri.startsWith("content://")) {
        Uri.parse(imageUri)
      } else {
        Uri.fromFile(File(imageUri))
      }

      val image = InputImage.fromFilePath(reactContext, uri)
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

      recognizer.process(image)
        .addOnSuccessListener { visionText ->
          val linesArray = Arguments.createArray()
          for (block in visionText.textBlocks) {
            for (line in block.lines) {
              linesArray.pushString(line.text)
            }
          }
          val result = Arguments.createMap().apply {
            putString("text", visionText.text)
            putArray("lines", linesArray)
          }
          recognizer.close()
          promise.resolve(result)
        }
        .addOnFailureListener { e ->
          recognizer.close()
          promise.reject("E_OCR_FAILED", e.message ?: "Failed to recognize text", e)
        }
    } catch (e: Exception) {
      promise.reject("E_OCR_INIT", e.message ?: "Unable to read image for OCR", e)
    }
  }
}
