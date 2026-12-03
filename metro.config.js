/* eslint-disable ts/no-require-imports */
const {
  withExpoSerializers,
} = require('@expo/metro-config/build/serializer/withExpoSerializers');
const { createSentryMetroSerializer } = require('@sentry/react-native/metro');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.serializer = {
  ...config.serializer,
  customSerializer: createSentryMetroSerializer(),
};

module.exports = withExpoSerializers(config);
