import Header from '@components/Header';
import HorrizontalLine from '@components/HorrizontalLine';
import Checkbox from '@components/inputs/Checkbox';
import FormSlider from '@components/inputs/FormSlider';
import NotificationSettings from '@components/NotificationSettings';
import { getCriticalAlertsVolume, storeCriticalAlertsVolume, useSoundOverride } from '@storage/mmkv';
import colors from '@styles/colors';
import { elements } from '@styles/elements';
import * as PushNotifications from '@utility/pushNotifications';
import * as Application from 'expo-application';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import useAuth from '@/hooks/useAuth';
import { checkPushToken, sendPushToken } from '@/utility/pushNotificationToken';

function Page() {
  const [notificationLoading, setNotificationLoading] = useState('Loading...');
  const [pushEnabled, setPushEnabled] = useState<boolean | null>(null);
  const [expandNotificationSounds, setExpandNotificationSounds] = useState(false);
  const [criticalAlertsVolume, setCriticalAlertsVolume] = useState(() => getCriticalAlertsVolume());
  const { username, server, api, logout } = useAuth();
  const [soundOverride, setSoundOverride] = useSoundOverride();

  useEffect(() => {
    checkPushToken(api).then(
      setPushEnabled,
      () => setNotificationLoading('Unable to connect'),
    );
  }, [api]);

  const onPushToggle = async () => {
    const pushStatus = !pushEnabled;
    await sendPushToken(api, pushStatus);
    setPushEnabled(pushStatus);
  };

  const onSoundOverrideToggle = async () => {
    setSoundOverride(!soundOverride);
  };

  const onNotificationSoundsPress = async () => {
    setExpandNotificationSounds(!expandNotificationSounds);
  };

  const onCriticalAlertSlidingComplete = async (value: number) => {
    setCriticalAlertsVolume(value);
    storeCriticalAlertsVolume(value);
    console.log(value);
  };

  const onRestoreNotificationDefaultsPress = async () => {
    PushNotifications.restoreNotificationDefaults();
    if (router.canGoBack()) {
      router.back();
    }
    else {
      router.replace('/');
    }
  };

  const onSignOutPress = async () => {
    logout();
    router.replace('/');
  };

  const notifications = (
    <>
      <Checkbox
        title="Notifications"
        checked={!!pushEnabled}
        onToggle={onPushToggle}
      />
      {!!pushEnabled && (
        <>
          {Platform.OS === 'android' && (
            <Checkbox
              title="Override critical notification sounds"
              checked={!!soundOverride}
              onToggle={onSoundOverrideToggle}
            />
          )}
          <TouchableOpacity
            style={styles.buttonContainer}
            activeOpacity={0.5}
            onPress={onNotificationSoundsPress}
            testID="expand-notifications"
          >
            <HorrizontalLine title="Notification Sounds" />
            {!expandNotificationSounds && (
              <Text style={[elements.mediumText, { textAlign: 'center' }]}>
                [ Click to expand ]
              </Text>
            )}
          </TouchableOpacity>
          {expandNotificationSounds && (
            <>
              <TouchableOpacity
                style={styles.buttonContainer}
                activeOpacity={0.5}
                onPress={onRestoreNotificationDefaultsPress}
              >
                <Text style={[elements.mediumText, styles.signOutText]}>
                  Restore default notification sounds
                </Text>
              </TouchableOpacity>
              {Platform.OS === 'ios' && (
                <FormSlider
                  title="Critical Alert Volume"
                  value={criticalAlertsVolume}
                  onChange={onCriticalAlertSlidingComplete}
                />
              )}
              <NotificationSettings title="New Callout" channel="callout" />
              <NotificationSettings
                title="Callout 10-22"
                channel="callout-resolved"
              />
              <NotificationSettings
                title="Updates for a Callout"
                channel="log" // callout-log
              />
              <NotificationSettings
                title="Callout Responses: 10-7"
                channel="callout-response-no"
              />
              <NotificationSettings
                title="Callout Responses: 10-8 & 10-19"
                channel="callout-response-yes"
              />
              <NotificationSettings
                title="Announcements"
                channel="announcement"
              />
              <NotificationSettings
                title="Message sent successfully"
                channel="sent"
                allowCritical={false}
              />
            </>
          )}
        </>
      )}
    </>
  );

  return (
    <SafeAreaView style={styles.container}>
      <Header title="Settings" backButton />
      <ScrollView style={styles.scrollView}>
        <View style={styles.userContainer}>
          <Text style={elements.mediumText}>Username</Text>
          <Text style={[elements.mediumText, styles.userText]}>
            {username}
          </Text>
        </View>
        <View style={styles.userContainer}>
          <Text style={elements.mediumText}>Server</Text>
          <Text style={[elements.mediumText, styles.userText]}>{server}</Text>
        </View>
        <View style={styles.userContainer}>
          <Text style={elements.mediumText}>Version</Text>
          <Text style={[elements.mediumText, styles.userText]}>
            {Application.nativeApplicationVersion}
            {' '}
            (
            {Application.nativeBuildVersion}
            )
          </Text>
        </View>
        <HorrizontalLine />
        {(pushEnabled == null)
          ? (<Text style={elements.mediumText}>{notificationLoading}</Text>)
          : notifications}
        <HorrizontalLine />
        <View style={styles.bottomContainer}>
          <TouchableOpacity
            style={styles.signOutButton}
            activeOpacity={0.5}
            onPress={onSignOutPress}
          >
            <Text style={[elements.mediumText, styles.signOutText]}>
              Sign Out
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.secondaryBg,
  },
  scrollView: {
    marginTop: 0,
    flex: 1,
    paddingTop: 0,
    paddingHorizontal: 20,
    backgroundColor: colors.secondaryBg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    flex: 1,
    fontSize: 30,
    fontWeight: '500',
    color: colors.primaryText,
  },
  closeContainer: {
    marginRight: 0,
  },
  userContainer: {
    marginTop: 10,
    flexDirection: 'row',
  },
  userText: {
    color: colors.yellow,
    fontWeight: '800',
    flex: 1,
    textAlign: 'right',
  },
  bottomContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  buttonContainer: {
    flex: 1,
    padding: 20,
  },
  signOutButton: {
    marginBottom: 50,
  },
  signOutText: {
    color: colors.yellow,
    textAlign: 'center',
  },

});

export default Page;
