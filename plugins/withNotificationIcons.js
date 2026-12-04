const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withAndroidColors, withDangerousMod } = require('expo/config-plugins');

/**
 * Ensures Android expo-notifications uses the NeuroNinja monochrome small icon
 * (ic_notification_ninja) and full-color large icon (ic_notification_logo_color / logo.png)
 * across prebuild and EAS builds.
 */
module.exports = function withNotificationIcons(config) {
  config = withAndroidColors(config, (cfg) => {
    const colors = cfg.modResults.resources.color || [];
    const exists = colors.some((c) => c.$?.name === 'notification_icon_color');
    if (!exists) {
      colors.push({ $: { name: 'notification_icon_color' }, _: '#00E699' });
      cfg.modResults.resources.color = colors;
    }
    return cfg;
  });

  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) return cfg;

    app['meta-data'] = app['meta-data'] || [];
    const upsertMeta = (name, resource) => {
      const existing = app['meta-data'].find((m) => m.$?.['android:name'] === name);
      if (existing) {
        existing.$['android:resource'] = resource;
      } else {
        app['meta-data'].push({
          $: { 'android:name': name, 'android:resource': resource },
        });
      }
    };

    upsertMeta('expo.modules.notifications.default_notification_icon', '@drawable/ic_notification_ninja');
    upsertMeta('expo.modules.notifications.large_notification_icon', '@drawable/ic_notification_logo_color');
    upsertMeta('expo.modules.notifications.default_notification_color', '@color/notification_icon_color');
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const dstDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'drawable-xxhdpi');
      fs.mkdirSync(dstDir, { recursive: true });

      const srcLogo = path.join(projectRoot, 'assets', 'images', 'logo.png');
      const dstLogo = path.join(dstDir, 'ic_notification_logo_color.png');
      if (fs.existsSync(srcLogo)) {
        fs.copyFileSync(srcLogo, dstLogo);
      }

      const srcSmall = path.join(projectRoot, 'assets', 'images', 'notification_icon.png');
      const dstSmall = path.join(dstDir, 'ic_notification_ninja.png');
      if (fs.existsSync(srcSmall)) {
        fs.copyFileSync(srcSmall, dstSmall);
      }
      return cfg;
    },
  ]);

  return config;
};
