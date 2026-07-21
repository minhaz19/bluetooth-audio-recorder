import { requireNativeModule, EventEmitter, Subscription } from 'expo-modules-core';

export interface RecordingInfo {
  filename: string;
  path: string;
  duration: number;  // milliseconds
  timestamp: number; // unix epoch ms
  size: number;      // bytes
}

export interface MediaButtonEvent {
  action: string; // "play" | "pause" | "stop" | "toggle"
}

export interface RecordingStateEvent {
  isRecording: boolean;
  filePath: string;
  duration: number; // milliseconds
}

export interface PlaybackCompleteEvent {
  filePath: string;
}

const MediaButtonModule = requireNativeModule('MediaButtonModule');

const emitter = new EventEmitter(MediaButtonModule);

export function startService(): boolean {
  return MediaButtonModule.startService();
}

export function stopService(): boolean {
  return MediaButtonModule.stopService();
}

export function isServiceRunning(): boolean {
  return MediaButtonModule.isServiceRunning();
}

export function isRecording(): boolean {
  return MediaButtonModule.isRecording();
}

export function startRecording(): boolean {
  return MediaButtonModule.startRecording();
}

export function stopRecording(): boolean {
  return MediaButtonModule.stopRecording();
}

export function getRecordings(): RecordingInfo[] {
  return MediaButtonModule.getRecordings();
}

export function deleteRecording(filename: string): boolean {
  return MediaButtonModule.deleteRecording(filename);
}

export function reactivateMediaSession(): void {
  return MediaButtonModule.reactivateMediaSession();
}

export function getRecordingsDirectory(): string {
  return MediaButtonModule.getRecordingsDirectory();
}

// ─── Native Playback (no MediaSession) ───────────────────

export function playFile(filePath: string): boolean {
  return MediaButtonModule.playFile(filePath);
}

export function pausePlayback(): boolean {
  return MediaButtonModule.pausePlayback();
}

export function resumePlayback(): boolean {
  return MediaButtonModule.resumePlayback();
}

export function stopPlayback(): boolean {
  return MediaButtonModule.stopPlayback();
}

export function isPlayingBack(): boolean {
  return MediaButtonModule.isPlayingBack();
}

export function getPlaybackPath(): string {
  return MediaButtonModule.getPlaybackPath();
}

// ─── Event Listeners ─────────────────────────────────────

export function addMediaButtonListener(
  callback: (event: MediaButtonEvent) => void
): Subscription {
  return emitter.addListener('onMediaButtonPress', callback);
}

export function addRecordingStateListener(
  callback: (event: RecordingStateEvent) => void
): Subscription {
  return emitter.addListener('onRecordingStateChange', callback);
}

export function addPlaybackCompleteListener(
  callback: (event: PlaybackCompleteEvent) => void
): Subscription {
  return emitter.addListener('onPlaybackComplete', callback);
}
