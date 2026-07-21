package expo.modules.mediabutton

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/**
 * Manifest-registered BroadcastReceiver for android.intent.action.MEDIA_BUTTON.
 *
 * Android tracks the last app with an active MediaSession and routes
 * ACTION_MEDIA_BUTTON broadcasts to that app's manifest receiver even after
 * the process is killed. This is the same mechanism music apps use to resume
 * playback after being swiped from Recents.
 *
 * LIMITATION: If the user force-stops the app via Settings → Apps → Force Stop,
 * Android blocks ALL broadcasts (including this one) until the user manually
 * reopens the app. No workaround exists.
 */
class MediaButtonReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "MediaButtonReceiver"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        Log.d(TAG, "onReceive: action=${intent?.action}")

        if (Intent.ACTION_MEDIA_BUTTON != intent?.action) {
            return
        }

        // If the service is already running, forward the intent to it
        // via the MediaSession callback (the session handles dispatch)
        if (MediaButtonService.isRunning) {
            Log.d(TAG, "Service already running, MediaSession will handle the button")
            // The media session callback should handle this automatically
            // But we can also forward it explicitly
            try {
                androidx.media.session.MediaButtonReceiver.handleIntent(
                    MediaButtonService.instance?.let { null } ?: return,
                    intent
                )
            } catch (e: Exception) {
                Log.w(TAG, "Could not forward to existing session, ignoring", e)
            }
            return
        }

        // Service is not running — wake it up.
        // Android grants a short execution window for broadcast receivers
        // to call startForegroundService().
        Log.d(TAG, "Service not running, starting foreground service")
        val serviceIntent = Intent(context, MediaButtonService::class.java).apply {
            action = MediaButtonService.ACTION_TOGGLE_RECORDING
            // Forward the media button key event
            intent.extras?.let { putExtras(it) }
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent)
            } else {
                context.startService(serviceIntent)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to start service from receiver", e)
        }
    }
}
