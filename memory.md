# BT Audio Recorder — Progress / Memory

> This file tracks what has been done so far. Use it when switching sessions
> so you don't have to re-explain the project.

---

## Project Overview
- **What**: React Native Expo (SDK 57, bare workflow) app for Android
- **Purpose**: Record audio triggered by Bluetooth headset play/pause button (AVRCP)
- **Key requirement**: Must work in ALL app states — foreground, backgrounded/locked, and fully killed

## Completed ✅

### 1. Project Scaffold
- Initialized Expo project with `create-expo-app` (blank-typescript template)
- Installed: `expo-audio`, `expo-file-system`, `expo-dev-client`, `expo-build-properties`
- Configured `app.json` with:
  - Android package: `com.btaudiorecorder.app`
  - Permissions: RECORD_AUDIO, FOREGROUND_SERVICE, FOREGROUND_SERVICE_MICROPHONE, BLUETOOTH_CONNECT
  - Plugins: expo-audio (with microphonePermission), expo-build-properties (compileSdk 36, targetSdk 35, minSdk 26), custom withMediaButton plugin

### 2. Custom Native Module: `media-button-module`
- **`expo-module.config.json`** — Registers MediaButtonModule for autolinking
- **`build.gradle`** — Dependencies: `androidx.media:media:1.7.0`, `androidx.core:core-ktx`
- **`AndroidManifest.xml`** — Declares service (foregroundServiceType=microphone) and receiver (MEDIA_BUTTON)
- **`MediaButtonModule.kt`** — Expo module with events (onMediaButtonPress, onRecordingStateChange) and functions (startService, stopService, startRecording, stopRecording, getRecordings, deleteRecording)
- **`MediaButtonService.kt`** — Foreground service with:
  - MediaSessionCompat (active, handles play/pause/stop callbacks)
  - Native MediaRecorder (M4A/AAC, 44100Hz, 128kbps, mono)
  - Foreground notification with recording status
  - START_STICKY for persistence
- **`MediaButtonReceiver.kt`** — Manifest-registered BroadcastReceiver that wakes the app from killed state
- **`RecordingStorage.kt`** — File storage + JSON metadata management
- **`index.ts`** — TypeScript bridge with typed functions and event listeners

### 3. Config Plugin
- **`plugins/withMediaButton.js`** — Injects FOREGROUND_SERVICE, FOREGROUND_SERVICE_MICROPHONE, BLUETOOTH_CONNECT, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS permissions

### 4. React Native UI & Hooks
- **`usePermissions.ts`** — Runtime permission requests (microphone, Bluetooth) + battery optimization settings launcher
- **`useRecorder.ts`** — Recording state hook (listens to native events, manages timer, recordings list)
- **`native/mediaButton.ts`** — Re-export wrapper for clean imports
- **`app/App.tsx`** — Single-screen dark UI with:
  - Header with status badge
  - Large record button with pulse animation
  - Live timer display
  - Battery optimization warning banner
  - Recordings list with playback, delete, metadata display

### 5. Documentation
- **`README.md`** — Documents force-stop limitation, OEM battery caveat, Android-only scope
- **`memory.md`** — This file

## Architecture Decisions
1. **Native MediaRecorder** (not expo-audio) for recording — because recording must work when JS is not running (killed state)
2. **MediaSessionCompat** (not Media3) — better fit for media-button-only listener pattern without a real player
3. **Foreground service** is the source of truth for recording state; JS reflects it
4. **M4A (AAC)** format, stored in app's internal filesDir

## Build Status
- [x] `npx expo prebuild --clean` — ✅ Success
- [x] `./gradlew assembleDebug` — ✅ BUILD SUCCESSFUL (compileSdk bumped 35→36 to satisfy androidx transitive deps)
- [ ] Testing on physical device with Bluetooth headset

## Note
- Initial build failed with compileSdk 35 because `androidx.browser:1.9.0` and `androidx.core-ktx:1.17.0` require compileSdk 36. Fixed by bumping `compileSdkVersion` to 36 in app.json.

## Tech Details
- Expo SDK: 57
- React Native: 0.86.0
- React: 19.2.3
- Target/Compile SDK: 35
- Min SDK: 26
- Kotlin (via expo-modules-core)
