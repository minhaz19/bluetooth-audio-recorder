package expo.modules.mediabutton

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.view.KeyEvent
import android.support.v4.media.session.PlaybackStateCompat
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import java.io.File

class MediaButtonService : Service() {

    companion object {
        const val TAG = "MediaButtonService"
        const val CHANNEL_ID = "bt_recorder_channel"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START_LISTENING = "ACTION_START_LISTENING"
        const val ACTION_START_RECORDING = "ACTION_START_RECORDING"
        const val ACTION_TOGGLE_RECORDING = "ACTION_TOGGLE_RECORDING"

        var isRunning = false
        var isCurrentlyRecording = false
        var instance: MediaButtonService? = null
    }

    private var mediaSession: MediaSessionCompat? = null
    private var mediaRecorder: MediaRecorder? = null
    private var currentRecordingFile: File? = null
    private var recordingStartTime: Long = 0
    private var audioFocusRequest: AudioFocusRequest? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        isRunning = true
        createNotificationChannel()
        setupMediaSession()
        Log.d(TAG, "Service created")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        Log.d(TAG, "onStartCommand: action=${intent?.action}")

        // Must call startForeground immediately
        val notification = buildNotification("Listening for Bluetooth media button...")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        when (intent?.action) {
            ACTION_START_RECORDING -> {
                if (!isCurrentlyRecording) {
                    startRecording()
                }
            }
            ACTION_TOGGLE_RECORDING -> {
                toggleRecording()
            }
        }

        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        Log.d(TAG, "Service destroyed")
        if (isCurrentlyRecording) {
            stopRecording()
        }
        mediaSession?.isActive = false
        mediaSession?.release()
        mediaSession = null
        instance = null
        isRunning = false
        super.onDestroy()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "BT Audio Recorder",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows recording status"
                setShowBadge(false)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    private fun setupMediaSession() {
        val mediaButtonReceiver = ComponentName(this, MediaButtonReceiver::class.java)
        mediaSession = MediaSessionCompat(this, TAG, mediaButtonReceiver, null).apply {
            setFlags(
                MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS or
                MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS
            )

            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() {
                    Log.d(TAG, "MediaSession: onPlay")
                    handleMediaButton("play")
                }

                override fun onPause() {
                    Log.d(TAG, "MediaSession: onPause")
                    handleMediaButton("pause")
                }

                override fun onStop() {
                    Log.d(TAG, "MediaSession: onStop")
                    handleMediaButton("stop")
                }

                override fun onMediaButtonEvent(mediaButtonEvent: Intent?): Boolean {
                    val keyEvent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        mediaButtonEvent?.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent::class.java)
                    } else {
                        @Suppress("DEPRECATION")
                        mediaButtonEvent?.getParcelableExtra(Intent.EXTRA_KEY_EVENT) as? KeyEvent
                    }

                    Log.d(TAG, "MediaSession: onMediaButtonEvent keyCode=${keyEvent?.keyCode} action=${keyEvent?.action}")

                    if (keyEvent == null) {
                        return super.onMediaButtonEvent(mediaButtonEvent)
                    }

                    // Only handle ACTION_DOWN to avoid double-triggers
                    if (keyEvent.action != KeyEvent.ACTION_DOWN) {
                        return true
                    }

                    when (keyEvent.keyCode) {
                        KeyEvent.KEYCODE_HEADSETHOOK,         // Middle button on BT earbuds (code 79)
                        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,    // Play/pause toggle (code 85)
                        KeyEvent.KEYCODE_MEDIA_PLAY,          // Dedicated play (code 126)
                        KeyEvent.KEYCODE_MEDIA_PAUSE -> {     // Dedicated pause (code 127)
                            Log.d(TAG, "MediaSession: INTERCEPTED media button keyCode=${keyEvent.keyCode} -> toggling recording")
                            handleMediaButton("toggle")
                            return true  // Consumed
                        }
                    }

                    // For any other key codes, let the default handler deal with it
                    return super.onMediaButtonEvent(mediaButtonEvent)
                }
            })

            // Set an initial PlaybackState so the session accepts media buttons
            setPlaybackState(
                PlaybackStateCompat.Builder()
                    .setActions(
                        PlaybackStateCompat.ACTION_PLAY or
                        PlaybackStateCompat.ACTION_PAUSE or
                        PlaybackStateCompat.ACTION_PLAY_PAUSE or
                        PlaybackStateCompat.ACTION_STOP
                    )
                    .setState(
                        PlaybackStateCompat.STATE_PAUSED,
                        PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN,
                        1f
                    )
                    .build()
            )

            // Set metadata so it shows up properly in BT device
            setMetadata(
                MediaMetadataCompat.Builder()
                    .putString(MediaMetadataCompat.METADATA_KEY_TITLE, "BT Audio Recorder")
                    .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, "Ready to record")
                    .build()
            )

            isActive = true
        }

        Log.d(TAG, "MediaSession set up and active")
        requestFocus()
    }

    fun reactivateSession() {
        mediaSession?.let {
            it.isActive = false
            it.isActive = true
            val state = if (isCurrentlyRecording) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED
            updatePlaybackState(state)
            Log.d(TAG, "MediaSession reactivated with state $state")
        }
        requestFocus()
    }

    private fun requestFocus() {
        val audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest == null) {
                val playbackAttributes = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
                audioFocusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(playbackAttributes)
                    .setAcceptsDelayedFocusGain(true)
                    .setOnAudioFocusChangeListener { focusChange ->
                        Log.d(TAG, "OnAudioFocusChangeListener focusChange: $focusChange")
                        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
                            if (isCurrentlyRecording) {
                                stopRecording()
                            }
                        }
                    }
                    .build()
            }
            audioFocusRequest?.let {
                val result = audioManager.requestAudioFocus(it)
                Log.d(TAG, "Request audio focus result: $result")
            }
        } else {
            @Suppress("DEPRECATION")
            val result = audioManager.requestAudioFocus(
                { focusChange -> Log.d(TAG, "Legacy focusChange: $focusChange") },
                AudioManager.STREAM_MUSIC,
                AudioManager.AUDIOFOCUS_GAIN
            )
            Log.d(TAG, "Legacy request audio focus result: $result")
        }
    }

    private fun handleMediaButton(action: String) {
        Log.d(TAG, "handleMediaButton: $action")

        // Toggle recording on any media button press
        toggleRecording()

        // Emit event to JS if available
        MediaButtonModule.instance?.emitMediaButtonPress(action)
    }

    fun toggleRecording() {
        if (isCurrentlyRecording) {
            stopRecording()
        } else {
            startRecording()
        }
    }

    fun startRecording() {
        if (isCurrentlyRecording) {
            Log.w(TAG, "Already recording, ignoring start request")
            return
        }

        try {
            val outputFile = RecordingStorage.createRecordingFile(this)
            currentRecordingFile = outputFile

            mediaRecorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(this)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }

            mediaRecorder?.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setAudioSamplingRate(44100)
                setAudioEncodingBitRate(128000)
                setAudioChannels(1)
                setOutputFile(outputFile.absolutePath)
                prepare()
                start()
            }

            recordingStartTime = SystemClock.elapsedRealtime()
            isCurrentlyRecording = true

            // Update MediaSession playback state
            updatePlaybackState(PlaybackStateCompat.STATE_PLAYING)

            // Update notification
            updateNotification("🔴 Recording...")

            // Emit to JS
            MediaButtonModule.instance?.emitRecordingStateChange(true, outputFile.absolutePath)

            Log.d(TAG, "Recording started: ${outputFile.absolutePath}")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to start recording", e)
            isCurrentlyRecording = false
            mediaRecorder?.release()
            mediaRecorder = null
            currentRecordingFile?.delete()
            currentRecordingFile = null
        }
    }

    fun stopRecording() {
        if (!isCurrentlyRecording) {
            Log.w(TAG, "Not recording, ignoring stop request")
            return
        }

        val duration = SystemClock.elapsedRealtime() - recordingStartTime
        val filePath = currentRecordingFile?.absolutePath ?: ""

        try {
            mediaRecorder?.apply {
                stop()
                release()
            }
            mediaRecorder = null

            // Save recording metadata
            currentRecordingFile?.let { file ->
                RecordingStorage.saveRecordingMetadata(this, file, duration)
            }

            Log.d(TAG, "Recording stopped: $filePath, duration: ${duration}ms")
        } catch (e: Exception) {
            Log.e(TAG, "Error stopping recording", e)
            mediaRecorder?.release()
            mediaRecorder = null
        }

        isCurrentlyRecording = false
        currentRecordingFile = null
        recordingStartTime = 0

        // Update MediaSession playback state
        updatePlaybackState(PlaybackStateCompat.STATE_STOPPED)

        // Update notification
        updateNotification("Listening for Bluetooth media button...")

        // Emit to JS
        MediaButtonModule.instance?.emitRecordingStateChange(false, filePath, duration)
    }

    private fun updatePlaybackState(state: Int) {
        mediaSession?.setPlaybackState(
            PlaybackStateCompat.Builder()
                .setActions(
                    PlaybackStateCompat.ACTION_PLAY or
                    PlaybackStateCompat.ACTION_PAUSE or
                    PlaybackStateCompat.ACTION_PLAY_PAUSE or
                    PlaybackStateCompat.ACTION_STOP
                )
                .setState(state, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 1f)
                .build()
        )
    }

    private fun buildNotification(text: String): Notification {
        // Create an intent to open the app when notification is tapped
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val pendingIntent = if (launchIntent != null) {
            PendingIntent.getActivity(
                this, 0, launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        } else null

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("BT Audio Recorder")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .apply {
                if (pendingIntent != null) {
                    setContentIntent(pendingIntent)
                }
            }
            .build()
    }

    private fun updateNotification(text: String) {
        val notification = buildNotification(text)
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, notification)
    }
}
