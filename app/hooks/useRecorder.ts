import { useState, useEffect, useCallback, useRef } from 'react';
import {
  startService,
  stopService,
  isRecording as nativeIsRecording,
  startRecording as nativeStartRecording,
  stopRecording as nativeStopRecording,
  getRecordings as nativeGetRecordings,
  deleteRecording as nativeDeleteRecording,
  addMediaButtonListener,
  addRecordingStateListener,
  RecordingInfo,
} from '../native/mediaButton';

export interface RecorderState {
  isRecording: boolean;
  currentDuration: number; // seconds
  recordings: RecordingInfo[];
  serviceRunning: boolean;
}

export function useRecorder(permissionsGranted: boolean) {
  const [state, setState] = useState<RecorderState>({
    isRecording: false,
    currentDuration: 0,
    recordings: [],
    serviceRunning: false,
  });

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);

  // Load recordings from native storage
  const loadRecordings = useCallback(() => {
    try {
      const recordings = nativeGetRecordings();
      setState((prev) => ({ ...prev, recordings }));
    } catch (error) {
      console.error('Failed to load recordings:', error);
    }
  }, []);

  // Start duration timer
  const startTimer = useCallback(() => {
    startTimeRef.current = Date.now();
    timerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setState((prev) => ({ ...prev, currentDuration: elapsed }));
    }, 200); // Update slightly faster than 1s for smoother UI
  }, []);

  // Stop duration timer
  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setState((prev) => ({ ...prev, currentDuration: 0 }));
  }, []);

  // Toggle recording (manual button)
  const toggleRecording = useCallback(() => {
    try {
      if (state.isRecording) {
        nativeStopRecording();
        setState((prev) => ({ ...prev, isRecording: false }));
        stopTimer();
        // Reload recordings after a brief delay to let native save metadata
        setTimeout(loadRecordings, 500);
      } else {
        nativeStartRecording();
        setState((prev) => ({ ...prev, isRecording: true }));
        startTimer();
      }
    } catch (error) {
      console.error('Failed to toggle recording:', error);
    }
  }, [state.isRecording, startTimer, stopTimer, loadRecordings]);

  // Delete a recording
  const deleteRecordingByFilename = useCallback(
    (filename: string) => {
      try {
        nativeDeleteRecording(filename);
        loadRecordings();
      } catch (error) {
        console.error('Failed to delete recording:', error);
      }
    },
    [loadRecordings]
  );

  // Initialize service and listeners
  useEffect(() => {
    if (!permissionsGranted) return;

    // Start the foreground service
    try {
      startService();
      setState((prev) => ({ ...prev, serviceRunning: true }));
    } catch (error) {
      console.error('Failed to start service:', error);
    }

    // Check initial recording state
    try {
      const recording = nativeIsRecording();
      if (recording) {
        setState((prev) => ({ ...prev, isRecording: true }));
        startTimer();
      }
    } catch (error) {
      console.error('Failed to check recording state:', error);
    }

    // Load existing recordings
    loadRecordings();

    // Listen for media button events from native
    const mediaButtonSub = addMediaButtonListener((event) => {
      console.log('Media button pressed:', event.action);
      // The native service handles the actual toggle,
      // we just need to check the updated state
      try {
        const recording = nativeIsRecording();
        setState((prev) => ({ ...prev, isRecording: recording }));
        if (recording) {
          startTimer();
        } else {
          stopTimer();
          setTimeout(loadRecordings, 500);
        }
      } catch (error) {
        console.error('Failed to check recording state after media button:', error);
      }
    });

    // Listen for recording state changes from native
    const recordingStateSub = addRecordingStateListener((event) => {
      console.log('Recording state changed:', event);
      setState((prev) => ({ ...prev, isRecording: event.isRecording }));
      if (event.isRecording) {
        startTimer();
      } else {
        stopTimer();
        setTimeout(loadRecordings, 500);
      }
    });

    return () => {
      mediaButtonSub.remove();
      recordingStateSub.remove();
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      // Don't stop the service on unmount — it needs to keep running
    };
  }, [permissionsGranted, loadRecordings, startTimer, stopTimer]);

  return {
    ...state,
    toggleRecording,
    deleteRecording: deleteRecordingByFilename,
    loadRecordings,
  };
}
