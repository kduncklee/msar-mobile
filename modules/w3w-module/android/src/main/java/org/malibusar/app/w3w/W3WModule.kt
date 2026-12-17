package org.malibusar.app.w3w

import android.content.Context
import android.util.Log
import com.what3words.javasdk.Coordinates
import com.what3words.javasdk.IEngine
import com.what3words.javasdk.Language
import com.what3words.javasdk.W3wEngines
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.zip.ZipInputStream

class W3WModule : Module() {
  private var engine: IEngine? = null
  private var initError: String? = null

  private fun computeAssetMd5(context: Context): String {
    val digest = MessageDigest.getInstance("MD5")
    val buffer = ByteArray(8192)
    try {
      context.assets.open(ASSET_ZIP_NAME).use { input ->
        while (true) {
          val read = input.read(buffer)
          if (read <= 0) break
          digest.update(buffer, 0, read)
        }
      }
    } catch (e: FileNotFoundException) {
      val rootAssets = context.assets.list("")?.joinToString(", ") ?: "none"
      throw IllegalStateException(
        "$ASSET_ZIP_NAME not found in APK assets (root assets: $rootAssets)",
        e
      )
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun ensureDataExtracted(context: Context): File {
    val dataDir = File(context.filesDir, DATA_DIR_NAME)
    val licenseFile = File(dataDir, "license.txt")
    val signatureFile = File(dataDir, "license.signature")

    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val previousHash = prefs.getString(PREFS_HASH_KEY, null)
    val currentHash = computeAssetMd5(context)

    if (previousHash == currentHash && licenseFile.isFile && signatureFile.isFile) {
      return dataDir
    }

    Log.d(TAG, "Extracting $ASSET_ZIP_NAME to ${dataDir.absolutePath}...")
    val tmpDir = File(context.filesDir, "${DATA_DIR_NAME}-tmp")
    if (tmpDir.exists()) {
      tmpDir.deleteRecursively()
    }
    tmpDir.mkdirs()

    val canonicalTmpRoot = tmpDir.canonicalPath + File.separator
    val buffer = ByteArray(8192)

    try {
      context.assets.open(ASSET_ZIP_NAME).use { rawStream ->
        ZipInputStream(rawStream).use { zis ->
          var entry = zis.nextEntry
          while (entry != null) {
            if (!entry.isDirectory) {
              val relativePath = entry.name
                .removePrefix("/")
                .removePrefix("$DATA_DIR_NAME/")
              if (relativePath.isNotEmpty()) {
                val outFile = File(tmpDir, relativePath)
                if (!outFile.canonicalPath.startsWith(canonicalTmpRoot)) {
                  throw SecurityException("Blocked zip entry outside target dir: ${entry.name}")
                }
                outFile.parentFile?.mkdirs()
                FileOutputStream(outFile).use { fos ->
                  while (true) {
                    val count = zis.read(buffer)
                    if (count <= 0) break
                    fos.write(buffer, 0, count)
                  }
                }
              }
            }
            zis.closeEntry()
            entry = zis.nextEntry
          }
        }
      }

      val extractedLicense = File(tmpDir, "license.txt")
      if (!extractedLicense.isFile) {
        val entries = tmpDir.list()?.joinToString(", ") ?: "empty"
        throw IllegalStateException(
          "Extracted $ASSET_ZIP_NAME but license.txt is missing (top-level entries: $entries)"
        )
      }

      if (dataDir.exists() && !dataDir.deleteRecursively()) {
        throw IllegalStateException("Failed to clear existing ${dataDir.absolutePath}")
      }
      if (!tmpDir.renameTo(dataDir)) {
        tmpDir.copyRecursively(dataDir, overwrite = true)
        tmpDir.deleteRecursively()
      }

      prefs.edit().putString(PREFS_HASH_KEY, currentHash).apply()
      Log.d(TAG, "Successfully extracted $ASSET_ZIP_NAME to ${dataDir.absolutePath}")
      return dataDir
    } catch (e: Throwable) {
      tmpDir.deleteRecursively()
      throw e
    }
  }

  @Synchronized
  private fun getOrInitEngine(): IEngine {
    engine?.let { return it }

    val context = appContext.reactContext
      ?: throw CodedException("W3WEngineNil", "React context is not available", null)

    return try {
      Log.d(TAG, "Initializing Android What3Words offline engine...")
      val dataDir = ensureDataExtracted(context)
      val instance = W3wEngines.newDeviceEngine(dataDir.absolutePath)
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
    private const val ASSET_ZIP_NAME = "w3w-data.zip"
    private const val DATA_DIR_NAME = "w3w-data"
    private const val PREFS_NAME = "w3w_module_prefs"
    private const val PREFS_HASH_KEY = "w3w_data_md5"
    private val PREFIX_REGEX = Regex("^(?:///|w3w[./]|w3w:)", RegexOption.IGNORE_CASE)
  }
}
