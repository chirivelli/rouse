const fs = require('fs');
const path = require('path');
const {
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');

const EXTENSION_NAME = 'RouseWidgets';

const WIDGET_INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key>
  <string>Rouse Widgets</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key>
  <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key>
  <string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key>
  <string>$(CURRENT_PROJECT_VERSION)</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.widgetkit-extension</string>
  </dict>
</dict>
</plist>
`;

function withRouseWidgets(config) {
  // Personal development teams don't support remote APNs (aps-environment);
  // Rouse uses local notifications, AlarmKit, and local Live Activities.
  config = withEntitlementsPlist(config, (cfg) => {
    delete cfg.modResults['aps-environment'];
    return cfg;
  });

  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.NSSupportsLiveActivities = true;
    return cfg;
  });

  config = withXcodeProject(config, (cfg) => {
    const projectRoot = cfg.modRequest.projectRoot;
    const iosRoot = cfg.modRequest.platformProjectRoot;
    const bundleId = cfg.ios?.bundleIdentifier || 'com.sathwikc.rouse';
    const extensionBundleId = `${bundleId}.widgets`;
    const xcodeProject = cfg.modResults;

    // 1. Copy Swift sources & Info.plist into ios/RouseWidgets/
    const extDir = path.join(iosRoot, EXTENSION_NAME);
    fs.mkdirSync(extDir, { recursive: true });

    const attrSrc = path.join(
      projectRoot,
      'modules/rouse-native/ios/RouseSnoozeAttributes.swift'
    );
    const widgetSrc = path.join(
      projectRoot,
      'modules/rouse-native/ios/WidgetExtension/RouseSnoozeLiveActivity.swift'
    );

    fs.copyFileSync(attrSrc, path.join(extDir, 'RouseSnoozeAttributes.swift'));
    fs.copyFileSync(widgetSrc, path.join(extDir, 'RouseSnoozeLiveActivity.swift'));
    fs.writeFileSync(path.join(extDir, 'Info.plist'), WIDGET_INFO_PLIST);

    // 2. Skip if target already exists
    if (xcodeProject.pbxTargetByName(EXTENSION_NAME)) {
      return cfg;
    }

    // 3. Add WidgetKit extension target
    const target = xcodeProject.addTarget(
      EXTENSION_NAME,
      'app_extension',
      EXTENSION_NAME,
      extensionBundleId
    );

    // 4. Add PBXGroup with Swift files & Info.plist
    const group = xcodeProject.addPbxGroup(
      [
        'RouseSnoozeAttributes.swift',
        'RouseSnoozeLiveActivity.swift',
        'Info.plist',
      ],
      EXTENSION_NAME,
      EXTENSION_NAME
    );

    const mainGroupId = xcodeProject.getFirstProject().firstProject.mainGroup;
    xcodeProject.addToPbxGroup(group.uuid, mainGroupId);

    // 5. Add Sources build phase for the extension target
    xcodeProject.addBuildPhase(
      [
        `${EXTENSION_NAME}/RouseSnoozeAttributes.swift`,
        `${EXTENSION_NAME}/RouseSnoozeLiveActivity.swift`,
      ],
      'PBXSourcesBuildPhase',
      'Sources',
      target.uuid
    );

    // 6. Add Frameworks build phase (WidgetKit, SwiftUI, ActivityKit)
    xcodeProject.addBuildPhase(
      [],
      'PBXFrameworksBuildPhase',
      'Frameworks',
      target.uuid
    );
    xcodeProject.addFramework('WidgetKit.framework', {
      target: target.uuid,
      link: true,
    });
    xcodeProject.addFramework('SwiftUI.framework', {
      target: target.uuid,
      link: true,
    });
    xcodeProject.addFramework('ActivityKit.framework', {
      target: target.uuid,
      link: true,
    });

    // 7. Configure build settings on the extension target
    const configurations = xcodeProject.pbxXCBuildConfigurationSection();
    const targetConfigListId = target.pbxNativeTarget.buildConfigurationList;
    const configLists = xcodeProject.pbxXCConfigurationList();
    const configList = configLists[targetConfigListId];

    if (configList && configList.buildConfigurations) {
      for (const ref of configList.buildConfigurations) {
        const buildConfig = configurations[ref.value];
        if (!buildConfig || !buildConfig.buildSettings) continue;
        Object.assign(buildConfig.buildSettings, {
          CLANG_ENABLE_MODULES: 'YES',
          CODE_SIGN_STYLE: 'Automatic',
          CURRENT_PROJECT_VERSION: '1',
          GENERATE_INFOPLIST_FILE: 'NO',
          INFOPLIST_FILE: `${EXTENSION_NAME}/Info.plist`,
          IPHONEOS_DEPLOYMENT_TARGET: '16.4',
          LD_RUNPATH_SEARCH_PATHS:
            '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
          MARKETING_VERSION: '1.0',
          PRODUCT_BUNDLE_IDENTIFIER: extensionBundleId,
          PRODUCT_NAME: '"$(TARGET_NAME)"',
          SKIP_INSTALL: 'YES',
          SWIFT_EMIT_LOC_STRINGS: 'YES',
          SWIFT_VERSION: '5.0',
          TARGETED_DEVICE_FAMILY: '"1,2"',
        });
      }
    }

    return cfg;
  });

  return config;
}

module.exports = withRouseWidgets;
