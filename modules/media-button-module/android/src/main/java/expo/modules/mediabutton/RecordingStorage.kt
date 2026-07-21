package expo.modules.mediabutton

import android.content.Context
import android.media.MediaMetadataRetriever
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Handles storage and metadata for audio recordings.
 * Recordings are saved as M4A (AAC) files in the app's internal files directory.
 */
object RecordingStorage {

    private const val TAG = "RecordingStorage"
    private const val RECORDINGS_DIR = "recordings"
    private const val METADATA_FILE = "recordings_metadata.json"

    fun getRecordingsDir(context: Context): File {
        val dir = File(context.filesDir, RECORDINGS_DIR)
        if (!dir.exists()) {
            dir.mkdirs()
        }
        return dir
    }

    fun createRecordingFile(context: Context): File {
        val dir = getRecordingsDir(context)
        val timestamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        return File(dir, "recording_${timestamp}.m4a")
    }

    fun saveRecordingMetadata(context: Context, file: File, durationMs: Long) {
        try {
            // Try to get actual duration from the file
            val actualDuration = getFileDuration(file) ?: durationMs

            val metadata = JSONObject().apply {
                put("filename", file.name)
                put("path", file.absolutePath)
                put("duration", actualDuration)
                put("timestamp", System.currentTimeMillis())
                put("size", file.length())
            }

            val allMetadata = loadMetadataArray(context)
            allMetadata.put(metadata)
            saveMetadataArray(context, allMetadata)

            Log.d(TAG, "Saved metadata for ${file.name}, duration: ${actualDuration}ms")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to save recording metadata", e)
        }
    }

    fun getRecordings(context: Context): List<Map<String, Any>> {
        val recordings = mutableListOf<Map<String, Any>>()
        try {
            val allMetadata = loadMetadataArray(context)
            for (i in allMetadata.length() - 1 downTo 0) {
                val item = allMetadata.getJSONObject(i)
                val file = File(item.getString("path"))
                if (file.exists()) {
                    recordings.add(mapOf(
                        "filename" to item.getString("filename"),
                        "path" to item.getString("path"),
                        "duration" to item.getLong("duration"),
                        "timestamp" to item.getLong("timestamp"),
                        "size" to item.getLong("size")
                    ))
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to load recordings", e)
        }
        return recordings
    }

    fun deleteRecording(context: Context, filename: String): Boolean {
        try {
            val dir = getRecordingsDir(context)
            val file = File(dir, filename)
            if (file.exists()) {
                file.delete()
            }

            // Remove from metadata
            val allMetadata = loadMetadataArray(context)
            val newMetadata = JSONArray()
            for (i in 0 until allMetadata.length()) {
                val item = allMetadata.getJSONObject(i)
                if (item.getString("filename") != filename) {
                    newMetadata.put(item)
                }
            }
            saveMetadataArray(context, newMetadata)
            return true
        } catch (e: Exception) {
            Log.e(TAG, "Failed to delete recording", e)
            return false
        }
    }

    private fun getFileDuration(file: File): Long? {
        return try {
            val retriever = MediaMetadataRetriever()
            retriever.setDataSource(file.absolutePath)
            val durationStr = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)
            retriever.release()
            durationStr?.toLongOrNull()
        } catch (e: Exception) {
            Log.w(TAG, "Could not extract duration from file", e)
            null
        }
    }

    private fun loadMetadataArray(context: Context): JSONArray {
        val file = File(context.filesDir, METADATA_FILE)
        return if (file.exists()) {
            try {
                JSONArray(file.readText())
            } catch (e: Exception) {
                JSONArray()
            }
        } else {
            JSONArray()
        }
    }

    private fun saveMetadataArray(context: Context, array: JSONArray) {
        val file = File(context.filesDir, METADATA_FILE)
        file.writeText(array.toString())
    }
}
