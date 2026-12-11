/* eslint-disable ts/no-require-imports */
const fs = require('node:fs');
const path = require('node:path');
const { IOSConfig, withAppBuildGradle, withDangerousMod, withPlugins, withXcodeProject } = require('@expo/config-plugins');

const SRC_ZIP = path.resolve(__dirname, '../w3w/w3w-data.zip');
const ANDROID_AAR_DEP = 'implementation files("../../modules/w3w-module/android/libs/what3words.aar")';

function withW3wAndroid(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const assetsDir = path.join(config.modRequest.projectRoot, 'android/app/src/main/assets');
      const targetZip = path.join(assetsDir, 'w3w-data.zip');

      if (!fs.existsSync(assetsDir)) {
        fs.mkdirSync(assetsDir, { recursive: true });
      }

      if (fs.existsSync(SRC_ZIP)) {
        fs.copyFileSync(SRC_ZIP, targetZip);
        console.log(`[w3w-expo-plugin] Injected Android asset: ${targetZip}`);
      }
      else {
        console.warn(`[w3w-expo-plugin] w3w-data.zip not found at ${SRC_ZIP}`);
      }

      return config;
    },
  ]);
}

function withW3wIos(config) {
  return withXcodeProject(config, (config) => {
    const projectRoot = config.modRequest.projectRoot;
    const projectName = IOSConfig.XcodeUtils.getProjectName(projectRoot);
    const iosDir = IOSConfig.Paths.getSourceRoot(projectRoot);
    const targetZip = path.join(iosDir, 'w3w-data.zip');

    if (!fs.existsSync(iosDir)) {
      fs.mkdirSync(iosDir, { recursive: true });
    }

    if (fs.existsSync(SRC_ZIP)) {
      fs.copyFileSync(SRC_ZIP, targetZip);
      const resourcePath = `${projectName}/w3w-data.zip`;
      if (!config.modResults.hasFile(resourcePath)) {
        config.modResults = IOSConfig.XcodeUtils.addResourceFileToGroup({
          filepath: resourcePath,
          groupName: projectName,
          project: config.modResults,
          isBuildFile: true,
        });
      }
      console.log(`[w3w-expo-plugin] Injected iOS bundle resource: ${targetZip}`);
    }
    else {
      console.warn(`[w3w-expo-plugin] w3w-data.zip not found at ${SRC_ZIP}`);
    }

    return config;
  });
}

function withW3wAndroidGradle(config) {
  return withAppBuildGradle(config, (config) => {
    const aarPath = path.resolve(config.modRequest.projectRoot, 'modules/w3w-module/android/libs/what3words.aar');
    if (!fs.existsSync(aarPath)) {
      console.warn(`[w3w-expo-plugin] what3words.aar not found at ${aarPath}`);
      return config;
    }

    if (!config.modResults.contents.includes(ANDROID_AAR_DEP)) {
      config.modResults.contents = config.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${ANDROID_AAR_DEP}`,
      );
      console.log('[w3w-expo-plugin] Injected Android what3words.aar dependency');
    }

    return config;
  });
}

function withW3wPlugin(config) {
  return withPlugins(config, [withW3wAndroid, withW3wAndroidGradle, withW3wIos]);
}

module.exports = withW3wPlugin;
