// Re-export everything from the native module for cleaner imports
export {
  startService,
  stopService,
  isServiceRunning,
  isRecording,
  startRecording,
  stopRecording,
  getRecordings,
  deleteRecording,
  reactivateMediaSession,
  getRecordingsDirectory,
  // Native playback (no MediaSession)
  playFile,
  pausePlayback,
  resumePlayback,
  stopPlayback,
  isPlayingBack,
  getPlaybackPath,
  addMediaButtonListener,
  addRecordingStateListener,
  addPlaybackCompleteListener,
} from '../../modules/media-button-module';

export type {
  RecordingInfo,
  MediaButtonEvent,
  RecordingStateEvent,
  PlaybackCompleteEvent,
} from '../../modules/media-button-module';
