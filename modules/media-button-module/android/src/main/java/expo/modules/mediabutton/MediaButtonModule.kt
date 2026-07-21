package expo.modules.mediabutton

import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.os.Build
import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MediaButtonModule : Module() {

    companion object {
        // Static reference so the service can emit events back to JS
        var instance: MediaButtonModule? = null
    }

    // Native playback using MediaPlayer (no MediaSession created)
    private var mediaPlayer: MediaPlayer? = null
    private var currentPlaybackPath: String? = null

    override fun definition() = ModuleDefinition {
        Name("MediaButtonModule")

        Events("onMediaButtonPress", "onRecordingStateChange", "onPlaybackComplete")

        OnCreate {
            instance = this@MediaButtonModule
        }

        OnDestroy {
            mediaPlayer?.release()
            mediaPlayer = null
            instance = null
        }

        Function("startService") {
            val context = appContext.reactContext ?: return@Function false
            val intent = Intent(context, MediaButtonService::class.java).apply {
                action = MediaButtonService.ACTION_START_LISTENING
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
            true
        }

        Function("stopService") {
            val context = appContext.reactContext ?: return@Function false
            val intent = Intent(context, MediaButtonService::class.java)
            context.stopService(intent)
            true
        }

        Function("isServiceRunning") {
            MediaButtonService.isRunning
        }

        Function("isRecording") {
            MediaButtonService.isCurrentlyRecording
        }

        Function("startRecording") {
            val context = appContext.reactContext ?: return@Function false
            val service = MediaButtonService.instance
            if (service != null) {
                service.startRecording()
                true
            } else {
                // Start service first, then record
                val intent = Intent(context, MediaButtonService::class.java).apply {
                    action = MediaButtonService.ACTION_START_RECORDING
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
                true
            }
        }

        Function("stopRecording") {
            val service = MediaButtonService.instance
            if (service != null) {
                service.stopRecording()
                true
            } else {
                false
            }
        }

        Function("getRecordings") {
            val context = appContext.reactContext ?: return@Function emptyList<Map<String, Any>>()
            RecordingStorage.getRecordings(context)
        }

        Function("deleteRecording") { filename: String ->
            val context = appContext.reactContext ?: return@Function false
            RecordingStorage.deleteRecording(context, filename)
        }

        Function("reactivateMediaSession") {
            MediaButtonService.instance?.reactivateSession()
        }

        Function("getRecordingsDirectory") {
            val context = appContext.reactContext ?: return@Function ""
            RecordingStorage.getRecordingsDir(context).absolutePath
        }

        // ─── Native Playback (no MediaSession) ───────────────────

        Function("playFile") { filePath: String ->
            Log.d("MediaButtonModule", "playFile: $filePath")
            // Stop any existing playback
            mediaPlayer?.let {
                try { it.stop() } catch (_: Exception) {}
                it.release()
            }
            mediaPlayer = null
            currentPlaybackPath = null

            try {
                mediaPlayer = MediaPlayer().apply {
                    setDataSource(filePath)
                    setOnCompletionListener {
                        Log.d("MediaButtonModule", "Playback completed")
                        currentPlaybackPath = null
                        try {
                            sendEvent("onPlaybackComplete", mapOf("filePath" to filePath))
                        } catch (_: Exception) {}
                        it.release()
                        mediaPlayer = null
                    }
                    setOnErrorListener { _, what, extra ->
                        Log.e("MediaButtonModule", "MediaPlayer error: what=$what extra=$extra")
                        currentPlaybackPath = null
                        mediaPlayer?.release()
                        mediaPlayer = null
                        true
                    }
                    prepare()
                    start()
                }
                currentPlaybackPath = filePath
                true
            } catch (e: Exception) {
                Log.e("MediaButtonModule", "Failed to play file", e)
                mediaPlayer?.release()
                mediaPlayer = null
                false
            }
        }

        Function("pausePlayback") {
            mediaPlayer?.let {
                if (it.isPlaying) {
                    it.pause()
                    true
                } else {
                    false
                }
            } ?: false
        }

        Function("resumePlayback") {
            mediaPlayer?.let {
                if (!it.isPlaying) {
                    it.start()
                    true
                } else {
                    false
                }
            } ?: false
        }

        Function("stopPlayback") {
            mediaPlayer?.let {
                try { it.stop() } catch (_: Exception) {}
                it.release()
                mediaPlayer = null
                currentPlaybackPath = null
                true
            } ?: false
        }

        Function("isPlayingBack") {
            mediaPlayer?.isPlaying ?: false
        }

        Function("getPlaybackPath") {
            currentPlaybackPath ?: ""
        }
    }

    fun emitMediaButtonPress(action: String) {
        try {
            sendEvent("onMediaButtonPress", mapOf("action" to action))
        } catch (_: Exception) {
            // JS may not be listening yet
        }
    }

    fun emitRecordingStateChange(isRecording: Boolean, filePath: String? = null, duration: Long = 0) {
        try {
            sendEvent("onRecordingStateChange", mapOf(
                "isRecording" to isRecording,
                "filePath" to (filePath ?: ""),
                "duration" to duration
            ))
        } catch (_: Exception) {
            // JS may not be listening yet
        }
    }
}
