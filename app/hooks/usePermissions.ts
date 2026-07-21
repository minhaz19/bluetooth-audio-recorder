import { useEffect, useState, useCallback } from 'react';
import { Platform, PermissionsAndroid, Alert, Linking } from 'react-native';

export interface PermissionState {
  microphone: boolean;
  bluetooth: boolean;
  allGranted: boolean;
  loading: boolean;
}

export function usePermissions() {
  const [permissions, setPermissions] = useState<PermissionState>({
    microphone: false,
    bluetooth: false,
    allGranted: false,
    loading: true,
  });

  const requestPermissions = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setPermissions({ microphone: true, bluetooth: true, allGranted: true, loading: false });
      return;
    }

    try {
      const permissionsToRequest: string[] = [
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      ];

      // BLUETOOTH_CONNECT is required on API 31+
      if (Platform.Version >= 31) {
        permissionsToRequest.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
      }

      const results = await PermissionsAndroid.requestMultiple(
        permissionsToRequest as any
      );

      const micGranted =
        results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
        PermissionsAndroid.RESULTS.GRANTED;

      const btGranted =
        Platform.Version < 31 ||
        results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] ===
          PermissionsAndroid.RESULTS.GRANTED;

      setPermissions({
        microphone: micGranted,
        bluetooth: btGranted,
        allGranted: micGranted && btGranted,
        loading: false,
      });

      if (!micGranted) {
        Alert.alert(
          'Microphone Permission Required',
          'This app needs microphone access to record audio. Please grant the permission in Settings.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]
        );
      }
    } catch (error) {
      console.error('Permission request error:', error);
      setPermissions((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    requestPermissions();
  }, [requestPermissions]);

  const openBatteryOptimizationSettings = useCallback(async () => {
    if (Platform.OS !== 'android') return;

    try {
      // Try to open battery optimization settings directly
      const intent = `package:${Platform.select({ android: 'com.btaudiorecorder.app' })}`;
      await Linking.sendIntent('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', [
        { key: 'data', value: intent },
      ]).catch(() => {
        // Fallback: open general battery settings
        Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => {
          // Last resort: open app settings
          Linking.openSettings();
        });
      });
    } catch {
      Linking.openSettings();
    }
  }, []);

  return {
    permissions,
    requestPermissions,
    openBatteryOptimizationSettings,
  };
}
