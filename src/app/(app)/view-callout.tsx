import type { calloutResponse } from '@/types/calloutResponse';
import type { tabItem } from '@/types/tabItem';
import CalloutInformationTab from '@components/callouts/CalloutInformationTab';
import CalloutLogTab from '@components/callouts/CalloutLogTab';
import CalloutPersonnelTab from '@components/callouts/CalloutPersonnelTab';
import LogInput from '@components/callouts/LogInput';
import Header from '@components/Header';
import CalloutRespondModal from '@components/modals/CalloutRespondModal';
import TabSelector from '@components/TabSelector/TabSelector';
import * as Sentry from '@sentry/react-native';
import colors from '@styles/colors';
import { elements } from '@styles/elements';
import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import msarEventEmitter from '@utility/msarEventEmitter';
import CalloutFileTab from 'components/callouts/CalloutFileTab';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-root-toast';
import { SafeAreaView } from 'react-native-safe-area-context';
import KeyboardAvoidingCustomView from '@/components/KeyboardAvoidingCustomView';
import useAuth from '@/hooks/useAuth';
import { useCalloutLogMutation } from '@/remote/mutation';
import { calloutLogQueryKey, calloutQueryKey, useCalloutLogInfiniteQuery, useCalloutQuery, useCalloutResponsesAvailableMap } from '@/remote/query';
import { calloutResponseBadge } from '@/types/callout';
import { calloutStatus } from '@/types/enums';
import { calloutResponseSuccessNotification } from '@/utility/pushNotifications';

enum CalloutTabs { INFO, LOG, PERSONNEL, FILES };

function badgeString(badge?: number) {
  if (badge) {
    return `${badge}`;
  }
  return undefined;
}

function Page() {
  const { id, title, type, notifKey } = useLocalSearchParams<{ id: string; title?: string; type?: string; notifKey?: string }>();
  const { api } = useAuth();
  const calloutResponseMap = useCalloutResponsesAvailableMap();
  const scrollViewRef = useRef(null);

  const defaultTab: number = type === 'log' ? CalloutTabs.LOG : CalloutTabs.INFO;
  const tabNavigationKey = `${id ?? ''}:${type ?? ''}:${notifKey ?? ''}`;
  const [tabSelection, setTabSelection] = useState({ key: tabNavigationKey, tab: defaultTab });
  const currentTab = tabSelection.key === tabNavigationKey ? tabSelection.tab : defaultTab;
  const [modalState, setModalState] = useState({ id, visible: false });
  const modalVisible = modalState.id === id ? modalState.visible : false;
  const [draftLogMessage, setDraftLogMessage] = useState({ id, text: '' });
  const logMessageText = draftLogMessage.id === id ? draftLogMessage.text : '';

  const idInt: number = Number.parseInt(id);

  const queryClient = useQueryClient();
  const calloutQuery = useCalloutQuery(id);

  const calloutResponseKey = ['calloutResponse', idInt];
  const calloutResponseMutation = useMutation({
    mutationFn: (variables: calloutResponse) => api.apiRespondToCallout(variables.idInt, variables.text),
    mutationKey: calloutResponseKey,
    onSuccess: (_result, variables, _context) => {
      msarEventEmitter.emit('refreshCallout', { id: idInt });
      calloutResponseSuccessNotification(variables.text);
    },
    onError: (error, _variables, _context) => {
      Sentry.captureException(error);
      Toast.show(`Unable to set status: ${error.message}`, {
        duration: Toast.durations.LONG,
      });
    },
    retry: 26, // 10 minutes (6 in first minute, then 30s each)
  });
  const calloutResponseMutationState = useMutationState({
    // this mutation key needs to match the mutation key of the given mutation (see above)
    filters: { mutationKey: calloutResponseKey, status: 'pending' },
    select: mutation => mutation.state.variables as calloutResponse,
  });

  const calloutLogMutation = useCalloutLogMutation(idInt);

  const callout = calloutQuery.data;
  const headerTitle = callout ? callout.title : (title ?? '');
  const logBadge = badgeString(callout?.log_count);
  const fileBadge = badgeString(callout?.files?.length);
  const personnelBadge = calloutResponseBadge(callout, calloutResponseMap);
  const calloutTimestamp = callout?.created_at;
  const isActive = callout?.status === calloutStatus.ACTIVE;
  const isResolved = callout?.status === calloutStatus.RESOLVED;
  const headerBackground = isResolved ? colors.green : colors.primaryBg;

  console.log('view-callout modalVisible =', modalVisible);

  const respondButtonText = (calloutResponseMutationState.length
    ? (`Sending response ${calloutResponseMutationState[0].text}`)
    : (callout && callout.my_response ? `Responded ${callout.my_response}` : 'Respond'));

  const tabs: Array<tabItem> = Array.from({ length: 4 });
  tabs[CalloutTabs.INFO] = {
    title: 'Info',
  };
  tabs[CalloutTabs.LOG] = {
    title: 'Log',
    badge: logBadge,
    badgeColor: colors.red,
  };
  tabs[CalloutTabs.FILES] = {
    title: 'Files',
    badge: fileBadge,
    badgeColor: colors.red,
  };
  tabs[CalloutTabs.PERSONNEL] = {
    title: 'Response',
    badge: personnelBadge,
    badgeColor: colors.green,
  };

  useEffect(() => {
    StatusBar.setBarStyle('light-content');
  }, []);

  const refreshCallout = useCallback(() => {
    console.log('refreshCallout');
    queryClient.invalidateQueries({ queryKey: calloutQueryKey(idInt) });
    queryClient.invalidateQueries({ queryKey: calloutLogQueryKey(idInt) });
  }, [idInt, queryClient]);

  useEffect(() => {
    const refreshReceived = (_data: unknown) => {
      refreshCallout();
    };
    msarEventEmitter.on('refreshCallout', refreshReceived);

    return () => {
      msarEventEmitter.off('refreshCallout', refreshReceived);
    };
  }, [refreshCallout]);

  const tabChanged = (index: number) => {
    setTabSelection({ key: tabNavigationKey, tab: index });
    refreshCallout();
  };

  const responseSelected = (response: string) => {
    console.log('selected response', response);
    submitCalloutResponse(response);
    setModalState({ id, visible: false });
  };

  const submitCalloutResponse = async (responseString: string) => {
    const idInt: number = Number.parseInt(id);
    calloutResponseMutation.mutate(
      {
        idInt,
        text: responseString,
      },
    );
  };

  const onLogMessageTextChanged = (text: string) => {
    setDraftLogMessage({ id, text });
  };

  const submitLogMessage = async () => {
    calloutLogMutation.mutate({ message: logMessageText, key: Math.random().toString(36).slice(2) }, {
      onSuccess: () => {
        // Additionally refresh the callout data to update badge.
        queryClient.invalidateQueries({ queryKey: calloutQueryKey(idInt) });
      },

    });
    setDraftLogMessage({ id, text: '' });
  };

  return (
    <>
      <SafeAreaView style={styles.container}>
        <Header title={headerTitle} background={headerBackground} backButton timestamp={calloutTimestamp} />
        {!!callout
          && (
            <>
              <TabSelector tabs={tabs} selected={currentTab} onTabChange={tabChanged} />
              <KeyboardAvoidingCustomView>
                <View style={styles.contentContainer}>
                  {currentTab === CalloutTabs.INFO
                    && (
                      <ScrollView
                        key={`info-${idInt}`}
                        ref={scrollViewRef}
                        style={styles.scrollView}
                      >
                        <CalloutInformationTab
                          callout={callout}
                        />
                      </ScrollView>
                    )}
                  {currentTab === CalloutTabs.LOG
                    && (
                      <CalloutLogTab
                        key={`log-${idInt}`}
                        id={idInt}
                        useInfiniteQueryFn={useCalloutLogInfiniteQuery}
                      />
                    )}
                  {currentTab === CalloutTabs.FILES
                    && <CalloutFileTab key={`files-${idInt}`} callout={callout} />}
                  {currentTab === CalloutTabs.PERSONNEL
                    && (
                      <ScrollView
                        key={`personnel-${idInt}`}
                        ref={scrollViewRef}
                        style={styles.scrollView}
                      >
                        <CalloutPersonnelTab callout={callout} />
                      </ScrollView>
                    )}
                  {currentTab === CalloutTabs.INFO && isActive
                    && (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={[elements.capsuleButton, styles.respondCalloutButton]}
                        onPress={() => setModalState({ id, visible: true })}
                      >
                        <Text style={[elements.whiteButtonText, { fontSize: 18 }]}>{ respondButtonText }</Text>
                      </TouchableOpacity>
                    )}
                  {currentTab === CalloutTabs.LOG
                    && (
                      <LogInput
                        onTextChange={onLogMessageTextChanged}
                        text={logMessageText}
                        onSendPress={submitLogMessage}
                      />
                    )}
                </View>
              </KeyboardAvoidingCustomView>
            </>
          )}
      </SafeAreaView>
      <CalloutRespondModal
        modalVisible={modalVisible}
        onSelect={responseSelected}
        onCancel={() => setModalState({ id, visible: false })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primaryBg,
  },
  contentContainer: {
    flex: 1,
  },
  scrollView: {
    marginTop: 0,
    flex: 1,
    paddingTop: 10,
  },
  respondCalloutButton: {
    margin: 20,
    height: 60,
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});

export default Page;
