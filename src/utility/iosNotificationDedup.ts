import type { DisplayedNotification } from '@notifee/react-native';
import { createPersistedIdSet } from './persistedIdSet';

export interface IosNotificationDedupDeps {
  getStoredIds: () => string[];
  setStoredIds: (ids: string[]) => void;
  getDisplayedNotifications: () => Promise<DisplayedNotification[]>;
  maxIds?: number;
}

export function extractRemoteMessageId(
  notification?: { remote?: { messageId?: unknown } | null } | null,
): string | undefined {
  const remote = notification?.remote;
  if (remote && typeof remote === 'object' && typeof remote.messageId === 'string' && remote.messageId.length > 0) {
    return remote.messageId;
  }
  return undefined;
}

export function createIosNotificationDeduplicator({
  getStoredIds,
  setStoredIds,
  getDisplayedNotifications,
  maxIds,
}: IosNotificationDedupDeps) {
  const handledIds = createPersistedIdSet({
    getStoredIds,
    setStoredIds,
    maxIds,
    label: 'handled iOS message IDs',
  });
  const inFlightIds = new Set<string>();

  function markHandled(messageId?: string | null) {
    handledIds.add(messageId);
  }

  async function recordDisplayedRemoteNotifications() {
    handledIds.hydrate();
    try {
      const displayed = await getDisplayedNotifications();
      handledIds.addMany(displayed.map(item => extractRemoteMessageId(item.notification)));
    }
    catch (error) {
      // Fail open: never block notifications if querying Notification Center fails.
      console.log('[PUSH] Failed to query displayed iOS notifications:', error);
    }
  }

  async function shouldDisplayForegroundMessage(messageId?: string | null): Promise<boolean> {
    // Fail open when there is no unique message ID.
    if (!messageId) {
      return true;
    }
    if (handledIds.has(messageId) || inFlightIds.has(messageId)) {
      return false;
    }

    inFlightIds.add(messageId);
    try {
      await recordDisplayedRemoteNotifications();
      if (handledIds.has(messageId)) {
        return false;
      }
      handledIds.add(messageId);
      return true;
    }
    finally {
      inFlightIds.delete(messageId);
    }
  }

  return {
    markHandled,
    recordDisplayedRemoteNotifications,
    shouldDisplayForegroundMessage,
  };
}
