import { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  StatusBar,
  Animated,
  Alert,
  SafeAreaView,
  Platform,
} from 'react-native';
import { usePermissions } from './hooks/usePermissions';
import { useRecorder } from './hooks/useRecorder';
import {
  playFile,
  pausePlayback,
  resumePlayback,
  stopPlayback,
  isPlayingBack,
  addPlaybackCompleteListener,
} from './native/mediaButton';
import type { RecordingInfo } from './native/mediaButton';

// ─── Helpers ──────────────────────────────────────────────
function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  const month = date.toLocaleString('default', { month: 'short' });
  const day = date.getDate();
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${month} ${day}, ${hours}:${minutes}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

// ─── Pulse Animation Component ───────────────────────────
function PulseRing({ isRecording }: { isRecording: boolean }) {
  const scale1 = useRef(new Animated.Value(1)).current;
  const opacity1 = useRef(new Animated.Value(0.6)).current;
  const scale2 = useRef(new Animated.Value(1)).current;
  const opacity2 = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    if (isRecording) {
      const pulse1 = Animated.loop(
        Animated.parallel([
          Animated.timing(scale1, {
            toValue: 1.8,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(opacity1, {
            toValue: 0,
            duration: 1500,
            useNativeDriver: true,
          }),
        ])
      );
      const pulse2 = Animated.loop(
        Animated.sequence([
          Animated.delay(500),
          Animated.parallel([
            Animated.timing(scale2, {
              toValue: 1.6,
              duration: 1500,
              useNativeDriver: true,
            }),
            Animated.timing(opacity2, {
              toValue: 0,
              duration: 1500,
              useNativeDriver: true,
            }),
          ]),
        ])
      );
      pulse1.start();
      pulse2.start();
      return () => {
        pulse1.stop();
        pulse2.stop();
        scale1.setValue(1);
        opacity1.setValue(0.6);
        scale2.setValue(1);
        opacity2.setValue(0.4);
      };
    } else {
      scale1.setValue(1);
      opacity1.setValue(0);
      scale2.setValue(1);
      opacity2.setValue(0);
    }
  }, [isRecording]);

  return (
    <>
      <Animated.View
        style={[
          styles.pulseRing,
          { transform: [{ scale: scale1 }], opacity: opacity1 },
        ]}
      />
      <Animated.View
        style={[
          styles.pulseRing,
          styles.pulseRing2,
          { transform: [{ scale: scale2 }], opacity: opacity2 },
        ]}
      />
    </>
  );
}

// ─── Recording Item Component ─────────────────────────────
function RecordingItem({
  item,
  onPlay,
  onDelete,
  isPlaying,
}: {
  item: RecordingInfo;
  onPlay: () => void;
  onDelete: () => void;
  isPlaying: boolean;
}) {
  return (
    <View style={styles.recordingItem}>
      <TouchableOpacity
        style={styles.recordingPlayBtn}
        onPress={onPlay}
        activeOpacity={0.7}
      >
        <Text style={styles.recordingPlayIcon}>{isPlaying ? '⏸' : '▶'}</Text>
      </TouchableOpacity>
      <View style={styles.recordingInfo}>
        <Text style={styles.recordingName} numberOfLines={1}>
          {item.filename}
        </Text>
        <View style={styles.recordingMeta}>
          <Text style={styles.recordingMetaText}>
            {formatDuration(item.duration)}
          </Text>
          <Text style={styles.recordingDot}>•</Text>
          <Text style={styles.recordingMetaText}>
            {formatFileSize(item.size)}
          </Text>
          <Text style={styles.recordingDot}>•</Text>
          <Text style={styles.recordingMetaText}>
            {formatTimestamp(item.timestamp)}
          </Text>
        </View>
      </View>
      <TouchableOpacity
        style={styles.deleteBtn}
        onPress={onDelete}
        activeOpacity={0.7}
      >
        <Text style={styles.deleteIcon}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── Main App Component ──────────────────────────────────
export default function App() {
  const { permissions, openBatteryOptimizationSettings } = usePermissions();
  const {
    isRecording,
    currentDuration,
    recordings,
    toggleRecording,
    deleteRecording,
    loadRecordings,
  } = useRecorder(permissions.allGranted);

  const [playingFile, setPlayingFile] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Listen for native playback completion
  useEffect(() => {
    const sub = addPlaybackCompleteListener((_event) => {
      setIsPlaying(false);
      setPlayingFile(null);
    });
    return () => sub.remove();
  }, []);

  const handlePlay = useCallback(
    (recording: RecordingInfo) => {
      try {
        if (playingFile === recording.path) {
          // Toggle pause/play on same file
          if (isPlaying) {
            pausePlayback();
            setIsPlaying(false);
          } else {
            resumePlayback();
            setIsPlaying(true);
          }
        } else {
          // Stop any current playback, then play the new file
          stopPlayback();
          const success = playFile(recording.path);
          if (success) {
            setPlayingFile(recording.path);
            setIsPlaying(true);
          }
        }
      } catch (e) {
        console.error('Playback error:', e);
        setIsPlaying(false);
      }
    },
    [playingFile, isPlaying]
  );

  const handleDelete = useCallback(
    (recording: RecordingInfo) => {
      Alert.alert(
        'Delete Recording',
        `Delete "${recording.filename}"?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              if (playingFile === recording.path) {
                stopPlayback();
                setPlayingFile(null);
                setIsPlaying(false);
              }
              deleteRecording(recording.filename);
            },
          },
        ]
      );
    },
    [playingFile, deleteRecording]
  );

  const recordBtnScale = useRef(new Animated.Value(1)).current;

  const handleRecordPress = useCallback(() => {
    Animated.sequence([
      Animated.timing(recordBtnScale, {
        toValue: 0.9,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.timing(recordBtnScale, {
        toValue: 1,
        duration: 80,
        useNativeDriver: true,
      }),
    ]).start();
    toggleRecording();
  }, [toggleRecording, recordBtnScale]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0a0a0f" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>BT Audio Recorder</Text>
        <View style={styles.statusBadge}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: permissions.allGranted ? '#00d97e' : '#ff4d4d' },
            ]}
          />
          <Text style={styles.statusText}>
            {permissions.loading
              ? 'Checking...'
              : permissions.allGranted
                ? 'Ready'
                : 'Permissions needed'}
          </Text>
        </View>
      </View>

      {/* Record Section */}
      <View style={styles.recordSection}>
        {/* Status Text */}
        <Text style={styles.recordingStatus}>
          {isRecording ? 'Recording' : 'Tap to Record'}
        </Text>

        {/* Timer */}
        <Text style={styles.timer}>
          {isRecording
            ? formatDuration(currentDuration * 1000)
            : '00:00'}
        </Text>

        {/* Record Button with Pulse */}
        <View style={styles.recordBtnContainer}>
          <PulseRing isRecording={isRecording} />
          <Animated.View style={{ transform: [{ scale: recordBtnScale }] }}>
            <TouchableOpacity
              style={[
                styles.recordBtn,
                isRecording && styles.recordBtnActive,
              ]}
              onPress={handleRecordPress}
              activeOpacity={0.8}
              disabled={!permissions.allGranted}
            >
              <View
                style={[
                  styles.recordBtnInner,
                  isRecording && styles.recordBtnInnerActive,
                ]}
              />
            </TouchableOpacity>
          </Animated.View>
        </View>

        <Text style={styles.recordHint}>
          {isRecording
            ? 'Press BT button or tap to stop'
            : 'Press BT media button or tap to start'}
        </Text>
      </View>

      {/* Battery Optimization Banner */}
      <View style={styles.banner}>
        <View style={styles.bannerContent}>
          <Text style={styles.bannerIcon}>⚡</Text>
          <Text style={styles.bannerText}>
            For best reliability, disable battery optimization for this app
          </Text>
        </View>
        <TouchableOpacity
          style={styles.bannerBtn}
          onPress={openBatteryOptimizationSettings}
          activeOpacity={0.7}
        >
          <Text style={styles.bannerBtnText}>Open Settings</Text>
        </TouchableOpacity>
      </View>

      {/* Recordings List */}
      <View style={styles.recordingsSection}>
        <View style={styles.recordingsHeader}>
          <Text style={styles.recordingsTitle}>Recordings</Text>
          <Text style={styles.recordingsCount}>{recordings.length}</Text>
        </View>

        {recordings.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🎙️</Text>
            <Text style={styles.emptyText}>No recordings yet</Text>
            <Text style={styles.emptySubtext}>
              Press your Bluetooth headset button or tap the record button above
            </Text>
          </View>
        ) : (
          <FlatList
            data={recordings}
            keyExtractor={(item) => item.filename}
            renderItem={({ item }) => (
              <RecordingItem
                item={item}
                onPlay={() => handlePlay(item)}
                onDelete={() => handleDelete(item)}
                isPlaying={playingFile === item.path && isPlaying}
              />
            )}
            style={styles.recordingsList}
            contentContainerStyle={styles.recordingsListContent}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0f',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight! + 12 : 12,
    paddingBottom: 12,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
  },

  // Record Section
  recordSection: {
    alignItems: 'center',
    paddingVertical: 28,
  },
  recordingStatus: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginBottom: 8,
  },
  timer: {
    fontSize: 48,
    fontWeight: '200',
    color: '#ffffff',
    fontVariant: ['tabular-nums'],
    letterSpacing: 2,
    marginBottom: 28,
  },
  recordBtnContainer: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  pulseRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#ff3b5c',
  },
  pulseRing2: {
    backgroundColor: '#ff3b5c',
  },
  recordBtn: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordBtnActive: {
    borderColor: '#ff3b5c',
    backgroundColor: 'rgba(255,59,92,0.15)',
  },
  recordBtnInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ff3b5c',
  },
  recordBtnInnerActive: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#ff3b5c',
  },
  recordHint: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'center',
  },

  // Banner
  banner: {
    marginHorizontal: 16,
    backgroundColor: 'rgba(255,170,0,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,170,0,0.15)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  bannerIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  bannerText: {
    fontSize: 12,
    color: 'rgba(255,170,0,0.9)',
    flex: 1,
    lineHeight: 16,
  },
  bannerBtn: {
    backgroundColor: 'rgba(255,170,0,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  bannerBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffaa00',
  },

  // Recordings
  recordingsSection: {
    flex: 1,
    paddingHorizontal: 16,
  },
  recordingsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  recordingsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
  },
  recordingsCount: {
    marginLeft: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.5)',
    overflow: 'hidden',
  },
  recordingsList: {
    flex: 1,
  },
  recordingsListContent: {
    paddingBottom: 24,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.4)',
    marginBottom: 4,
  },
  emptySubtext: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.25)',
    textAlign: 'center',
    paddingHorizontal: 40,
    lineHeight: 18,
  },

  // Recording Item
  recordingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  recordingPlayBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  recordingPlayIcon: {
    fontSize: 14,
    color: '#ffffff',
  },
  recordingInfo: {
    flex: 1,
  },
  recordingName: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)',
    marginBottom: 3,
  },
  recordingMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recordingMetaText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.35)',
  },
  recordingDot: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.2)',
    marginHorizontal: 5,
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIcon: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.3)',
  },
});
