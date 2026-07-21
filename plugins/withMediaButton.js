const { withAndroidManifest, withInfoPlist } = require('@expo/config-plugins');

/**
 * Config plugin to add necessary permissions and manifest entries
 * for the Bluetooth media button recording service.
 *
 * Adds:
 * - FOREGROUND_SERVICE permission
 * - FOREGROUND_SERVICE_MICROPHONE permission (required API 34+)
 * - BLUETOOTH_CONNECT permission (required API 31+)
 * - REQUEST_IGNORE_BATTERY_OPTIMIZATIONS permission
 */
const withMediaButton = (config) => {
  config = withAndroidManifest(config, async (config) => {
    const androidManifest = config.modResults;
    const manifest = androidManifest.manifest;

    // Ensure uses-permission array exists
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }

    const permissions = manifest['uses-permission'];

    const requiredPermissions = [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.BLUETOOTH_CONNECT',
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      'android.permission.RECEIVE_BOOT_COMPLETED',
    ];

    for (const perm of requiredPermissions) {
      const exists = permissions.some(
        (p) => p.$?.['android:name'] === perm
      );
      if (!exists) {
        permissions.push({
          $: { 'android:name': perm },
        });
      }
    }

    // Remove expo-audio's AudioControlsService so it doesn't steal
    // media button events from our MediaSession with its own session.
    // We do this by adding the service element with tools:node="remove",
    // which tells the manifest merger to delete it during the build.
    const mainApplication = manifest.application?.[0];
    if (mainApplication) {
      if (!mainApplication.service) {
        mainApplication.service = [];
      }
      
      // Check if we already added it to prevent duplicates
      const hasRemoveService = mainApplication.service.some(
        (svc) => svc.$?.['android:name'] === 'expo.modules.audio.service.AudioControlsService' && svc.$?.['tools:node'] === 'remove'
      );
      
      if (!hasRemoveService) {
        mainApplication.service.push({
          $: {
            'android:name': 'expo.modules.audio.service.AudioControlsService',
            'tools:node': 'remove',
          },
        });
      }

      // Ensure the tools namespace is added to the root <manifest> tag
      if (!manifest.$) {
        manifest.$ = {};
      }
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }

    return config;
  });

  return config;
};

module.exports = withMediaButton;
