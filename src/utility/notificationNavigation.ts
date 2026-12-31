import type { ConfirmDismissResult } from './backHandler';
import { extractRemoteMessageId } from './iosNotificationDedup';
import { createPersistedIdSet } from './persistedIdSet';

export interface NotificationPayload {
  id?: string | null;
  messageId?: string | null;
  remote?: {
    messageId?: string | null;
  } | null;
  data?: Record<string, unknown> | null;
}

export interface NotificationNavigationTarget {
  pathname: string;
  parentRoutes: string[];
  params?: Record<string, string>;
  calloutId?: string;
}

export interface NavigationRouteNode {
  name: string;
  state?: NavigationStateLike;
}

export interface NavigationStateLike {
  type?: string;
  index?: number;
  routes: NavigationRouteNode[];
}

export interface NotificationNavigationDeps {
  navigate: (target: { pathname: string; params?: Record<string, string> }) => void;
  push: (target: { pathname: string; params?: Record<string, string> }) => void;
  dismissAll: () => void;
  canDismiss: () => boolean;
  getStackRouteNames?: () => string[] | undefined;
  confirmDismiss?: (onConfirm: () => boolean, onCancel?: () => void) => ConfirmDismissResult;
  onRefreshTarget?: (target: NotificationNavigationTarget) => void;
  getStoredIds?: () => string[];
  setStoredIds?: (ids: string[]) => void;
  onError?: (error: unknown) => void;
  maxIds?: number;
}

const PARENT_ROUTES_BY_TARGET: Record<string, string[]> = {
  'view-callout': ['/callout-list'],
};

function isRouteGroupName(name: string): boolean {
  return name.startsWith('(') && name.endsWith(')');
}

export function extractActiveStackRouteNames(rootState?: NavigationStateLike | null): string[] | undefined {
  let state: NavigationStateLike | undefined = rootState ?? undefined;
  let activeStackNames: string[] | undefined;

  while (state && Array.isArray(state.routes) && state.routes.length > 0) {
    const focusedIndex = typeof state.index === 'number'
      ? Math.min(Math.max(state.index, 0), state.routes.length - 1)
      : state.routes.length - 1;

    if (state.type === 'stack') {
      const names = state.routes.slice(0, focusedIndex + 1).map(route => route.name);
      if (!names.some(isRouteGroupName)) {
        activeStackNames = names;
      }
    }

    state = state.routes[focusedIndex]?.state;
  }

  return activeStackNames;
}

function normalizeRouteName(pathname: string): string {
  const trimmed = pathname.replace(/^\/+|\/+$/g, '');
  return trimmed.length === 0 ? 'index' : trimmed;
}

function routeListsEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((name, idx) => name === b[idx]);
}

export function extractNotificationRedirectIds(notification?: NotificationPayload | null): string[] {
  if (!notification || typeof notification !== 'object') {
    return [];
  }
  const candidates = [
    notification.id,
    notification.messageId,
    extractRemoteMessageId(notification),
  ];
  return Array.from(new Set(
    candidates.filter((id): id is string => typeof id === 'string' && id.length > 0),
  ));
}

export function buildNotificationNavigationTarget(
  notification?: NotificationPayload | null,
  fallbackKey?: string,
): NotificationNavigationTarget | null {
  const rawUrl = notification?.data?.url;
  if (typeof rawUrl !== 'string') {
    return null;
  }
  const normalizedUrl = rawUrl.trim().replace(/^\/+|\/+$/g, '');
  if (!normalizedUrl) {
    return null;
  }

  if (normalizedUrl === 'view-callout') {
    const rawId = notification?.data?.id;
    const id = (typeof rawId === 'string' || typeof rawId === 'number')
      ? String(rawId).trim()
      : '';
    if (!/^\d+$/.test(id)) {
      return {
        pathname: '/callout-list',
        parentRoutes: [],
      };
    }

    const rawType = notification?.data?.type;
    const type = typeof rawType === 'string' && rawType.length > 0
      ? rawType
      : undefined;
    const notifKey = extractNotificationRedirectIds(notification)[0] ?? fallbackKey;

    const params: Record<string, string> = { id };
    if (type !== undefined) {
      params.type = type;
    }
    if (notifKey !== undefined) {
      params.notifKey = notifKey;
    }

    return {
      pathname: '/view-callout',
      parentRoutes: PARENT_ROUTES_BY_TARGET['view-callout'],
      params,
      calloutId: id,
    };
  }

  return {
    pathname: normalizedUrl === 'index' ? '/' : `/${normalizedUrl}`,
    parentRoutes: PARENT_ROUTES_BY_TARGET[normalizedUrl] ?? [],
  };
}

export function createNotificationNavigationController({
  navigate,
  push,
  dismissAll,
  canDismiss,
  getStackRouteNames,
  confirmDismiss,
  onRefreshTarget,
  getStoredIds,
  setStoredIds,
  onError,
  maxIds,
}: NotificationNavigationDeps) {
  let ready = false;
  let sequence = 0;
  let confirmingDismiss = false;
  let pendingNotification: NotificationPayload | null = null;
  const handledIds = createPersistedIdSet({
    getStoredIds,
    setStoredIds,
    maxIds,
    label: 'handled notification redirect IDs',
  });
  const inFlightConfirmationIds = new Set<string>();

  function runSafe(action: () => boolean): boolean {
    try {
      return action();
    }
    catch (error) {
      console.log('[PUSH] Notification redirect failed:', error);
      onError?.(error);
      return false;
    }
  }

  function executeRedirect(target: NotificationNavigationTarget, ids: string[]): boolean {
    return runSafe(() => {
      console.log('[PUSH] Redirecting to', target.pathname, target.params);
      const targetHref = target.params
        ? { pathname: target.pathname, params: target.params }
        : { pathname: target.pathname };
      const targetRouteName = normalizeRouteName(target.pathname);
      const desiredStack = targetRouteName === 'index'
        ? ['index']
        : ['index', ...target.parentRoutes.map(normalizeRouteName), targetRouteName];
      const currentStack = getStackRouteNames?.();

      const completeRedirect = () => {
        onRefreshTarget?.(target);
        handledIds.addMany(ids);
      };

      if (currentStack && routeListsEqual(currentStack, desiredStack)) {
        navigate(targetHref);
        completeRedirect();
        return true;
      }

      if (
        currentStack
        && desiredStack.length > 1
        && routeListsEqual(currentStack, desiredStack.slice(0, -1))
      ) {
        push(targetHref);
        completeRedirect();
        return true;
      }

      const performResetAndPush = () => {
        if (!ready || handledIds.hasAny(ids)) {
          return false;
        }
        if (canDismiss()) {
          dismissAll();
        }
        if (targetRouteName !== 'index') {
          for (const parentRoute of target.parentRoutes) {
            push({ pathname: parentRoute });
          }
          push(targetHref);
        }
        completeRedirect();
        return true;
      };

      if (canDismiss() && confirmDismiss) {
        if (confirmingDismiss) {
          return false;
        }
        confirmingDismiss = true;
        for (const id of ids) {
          inFlightConfirmationIds.add(id);
        }
        const clearInFlight = () => {
          confirmingDismiss = false;
          for (const id of ids) {
            inFlightConfirmationIds.delete(id);
          }
        };

        let result: ConfirmDismissResult;
        try {
          result = confirmDismiss(
            () => {
              clearInFlight();
              return runSafe(performResetAndPush);
            },
            () => {
              clearInFlight();
              handledIds.addMany(ids);
            },
          );
        }
        catch (error) {
          clearInFlight();
          throw error;
        }
        if (result === 'prompted') {
          return false;
        }
        clearInFlight();
        if (result === 'busy') {
          return false;
        }
      }

      return performResetAndPush();
    });
  }

  function handleNotification(notification?: NotificationPayload | null): boolean {
    if (!notification) {
      return false;
    }
    const ids = extractNotificationRedirectIds(notification);
    if (handledIds.hasAny(ids) || ids.some(id => inFlightConfirmationIds.has(id))) {
      console.log('[PUSH] Skipping already-handled notification:', ids);
      return false;
    }

    if (!ready) {
      const target = buildNotificationNavigationTarget(notification);
      if (!target) {
        return false;
      }
      console.log('[PUSH] Queuing notification redirect until app is ready:', target.pathname);
      pendingNotification = notification;
      return false;
    }

    const target = buildNotificationNavigationTarget(notification, String(++sequence));
    if (!target) {
      return false;
    }

    return executeRedirect(target, ids);
  }

  function setReady(isReady: boolean) {
    const wasReady = ready;
    ready = isReady;
    if (!ready && wasReady) {
      pendingNotification = null;
    }
    if (ready && pendingNotification) {
      const queued = pendingNotification;
      pendingNotification = null;
      handleNotification(queued);
    }
  }

  function hasPendingNotification(): boolean {
    return pendingNotification !== null;
  }

  return {
    handleNotification,
    setReady,
    isHandled: handledIds.hasAny,
    hasPendingNotification,
  };
}
