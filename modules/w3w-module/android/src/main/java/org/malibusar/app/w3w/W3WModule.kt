package org.malibusar.app.w3w

import android.util.Log
import com.what3words.javasdk.Coordinates
import com.what3words.javasdk.IEngine
import com.what3words.javasdk.Language
import com.what3words.javasdk.W3wEngines
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class W3WModule : Module() {
  private var engine: IEngine? = null
  private var initError: String? = null

  @Synchronized
  private fun getOrInitEngine(): IEngine {
    engine?.let { return it }

    val context = appContext.reactContext
      ?: throw CodedException("W3WEngineNil", "React context is not available", null)

    return try {
      Log.d(TAG, "Initializing Android What3Words offline engine...")
      val instance = W3wEngines.newDeviceEngine(context)
      engine = instance
      initError = null
      Log.d(TAG, "SUCCESS: What3Words offline device engine initialized!")
      instance
    } catch (e: Throwable) {
      Log.e(TAG, "ERROR initializing What3Words: ${e.message}", e)
      initError = e.message ?: e.toString()
      throw CodedException(
        "W3WEngineNil",
        "What3Words offline engine is not initialized ($initError)",
        e
      )
    }
  }

  override fun definition() = ModuleDefinition {
    Name("W3WModule")

    OnDestroy {
      try {
        engine?.destroy()
      } catch (e: Throwable) {
        Log.w(TAG, "Error destroying What3Words engine: ${e.message}", e)
      }
      engine = null
    }

    AsyncFunction("convertTo3WA") { lat: Double, lon: Double ->
      val sdk = getOrInitEngine()
      try {
        val result = sdk.convertTo3WA(Coordinates(lat, lon), Language("en"))
        if (result.isPresent()) {
          val words = result.get()
          if (words.startsWith("///")) words else "///$words"
        } else {
          null
        }
      } catch (e: Throwable) {
        throw CodedException("W3WConversionError", e.message ?: "convertTo3WA failed", e)
      }
    }

    AsyncFunction("convertToCoordinates") { words: String ->
      val sdk = getOrInitEngine()
      val cleanWords = words
        .replace(PREFIX_REGEX, "")
        .trim()
        .lowercase()

      try {
        val result = sdk.convertToCoordinates(cleanWords)
        if (result.isPresent()) {
          val coords = result.get()
          mapOf(
            "latitude" to coords.lat,
            "longitude" to coords.lng
          )
        } else {
          null
        }
      } catch (e: Throwable) {
        throw CodedException("W3WConversionError", e.message ?: "convertToCoordinates failed", e)
      }
    }
  }

  companion object {
    private const val TAG = "W3WModule"
    private val PREFIX_REGEX = Regex("^(?:///|w3w[./]|w3w:)", RegexOption.IGNORE_CASE)
  }
}
