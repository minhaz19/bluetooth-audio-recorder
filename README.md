# BT Audio Recorder

A React Native Expo app (Android only) that records audio when you press the play/pause (or middle) button on **any** generic Bluetooth headset or earbuds (AVRCP media button). Works in all app states: foreground, backgrounded/screen-off, and fully killed.

## Tech Stack

- **Expo SDK 57** (bare workflow, custom dev client)
- **TypeScript**
- **Native MediaPlayer** (Kotlin) for playback — directly inside native module to prevent competing `MediaSession` instances
- **Native MediaRecorder** (Kotlin) for recording — runs in foreground service, works even when JS is not running
- **Custom Expo Module** (`modules/media-button-module`) wrapping `MediaSessionCompat` + foreground service + manifest `BroadcastReceiver` + native playback

## How It Works

### Bluetooth Media Button → Recording

The app uses Android's `MediaSessionCompat` API to intercept AVRCP media button presses from any Bluetooth headset:

| App State | Mechanism |
|---|---|
| **Foreground** (screen on) | MediaSession callback directly in the foreground service |
| **Backgrounded** (screen off/locked) | Same foreground service keeps running, MediaSession stays active |
| **Killed** (swiped from recents) | Manifest-registered `BroadcastReceiver` receives `ACTION_MEDIA_BUTTON`, starts foreground service |

### Multi-Headset Button Support

Different Bluetooth devices (such as Realme Buds Wireless 3, TWS earbuds, neckbands) send different key codes on middle button click:
- `KEYCODE_HEADSETHOOK` (79)
- `KEYCODE_MEDIA_PLAY_PAUSE` (85)
- `KEYCODE_MEDIA_PLAY` (126)
- `KEYCODE_MEDIA_PAUSE` (127)

The custom service explicitly intercepts raw `KeyEvent.ACTION_DOWN` events for all these key codes to ensure reliable toggle triggers across all headset brands.

### Recording Engine & Native Playback

- **Recording**: Uses Android's native `MediaRecorder` API running inside the foreground service. When the app is killed, the JS runtime is not available, but native service handles recording independently.
- **Playback**: Uses native `MediaPlayer` inside `MediaButtonModule` instead of external media libraries (like `expo-audio`). External media player libraries initialize Media3 `MediaSession` objects that permanently steal AVRCP button routing. Using lightweight native `MediaPlayer` ensures audio playback works cleanly without losing hardware button recording triggers.

## Getting Started

### Prerequisites

- Node.js 18+
- Android SDK (API 36 compile SDK)
- A physical Android device with Bluetooth (emulators don't support BT AVRCP)

### Install & Run

```bash
# Install dependencies
npm install

# Generate native project files
npx expo prebuild --clean

# Run on connected Android device
npx expo run:android
```

> **Note**: This app requires a custom dev client and will NOT work in Expo Go.

## Permissions

| Permission | Purpose | Required API |
|---|---|---|
| `RECORD_AUDIO` | Microphone access | All |
| `FOREGROUND_SERVICE` | Keep service running | 28+ |
| `FOREGROUND_SERVICE_MICROPHONE` | Mic from foreground service | 34+ |
| `BLUETOOTH_CONNECT` | BT device interaction | 31+ |
| `RECEIVE_BOOT_COMPLETED` | Service auto-restart | 26+ |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Battery optimization prompt | 23+ |

## ⚠️ Known Limitations

### Force Stop Blocks Everything

If the user **force-stops** the app via Settings → Apps → Force Stop, Android blocks **all** broadcasts to the app (including `ACTION_MEDIA_BUTTON`). The Bluetooth button will NOT work until the user manually opens the app again. **No workaround exists** — this is by Android design.

### OEM Battery Managers

Many Android OEMs (Xiaomi/MIUI, Oppo/ColorOS, Vivo, Samsung to a lesser extent) aggressively kill background services and drop/delay broadcasts regardless of correct implementation. Mitigations:

1. The app shows a persistent banner prompting the user to disable battery optimization
2. Users should also:
   - Add the app to "autostart" list (Xiaomi, Oppo, Vivo)
   - Disable "adaptive battery" restrictions for this app
   - Lock the app in recents (swipe down on the app card)

These steps are **best-effort per OEM** and not guaranteed to work on all devices.

### Android Only

**iOS is explicitly out of scope** for this version. iOS does not support the same background/killed-state media button interception pattern.

## Project Structure

```
├── App.tsx                        # Root entry (re-exports app/App.tsx)
├── app/
│   ├── App.tsx                    # Main single screen UI
│   ├── hooks/
│   │   ├── useRecorder.ts         # Recording state management
│   │   └── usePermissions.ts      # Runtime permissions
│   └── native/
│       └── mediaButton.ts         # JS bridge wrapper
├── modules/
│   └── media-button-module/
│       ├── expo-module.config.json # Module registration
│       ├── index.ts               # TypeScript interface & playback bindings
│       └── android/
│           ├── build.gradle       # Dependencies (androidx.media)
│           └── src/main/
│               ├── AndroidManifest.xml
│               └── java/expo/modules/mediabutton/
│                   ├── MediaButtonModule.kt   # Expo module definition + MediaPlayer
│                   ├── MediaButtonService.kt  # Foreground service + MediaSessionCompat
│                   ├── MediaButtonReceiver.kt # Manifest broadcast receiver
│                   └── RecordingStorage.kt    # File + metadata management
├── plugins/
│   └── withMediaButton.js         # Config plugin for manifest entries & service overrides
└── app.json                       # Expo config
```

## Audio Format

Recordings are saved as **M4A (AAC)** files:
- Sample rate: 44100 Hz
- Bit rate: 128 kbps
- Channels: Mono
- Location: App internal storage (`recordings/` directory)

## License

MIT
