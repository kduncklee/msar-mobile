import type { NotificationNavigationDeps } from '../notificationNavigation';
import {
  buildNotificationNavigationTarget,
  createNotificationNavigationController,
  extractActiveStackRouteNames,
  extractNotificationRedirectIds,
} from '../notificationNavigation';

function createMockRouter(initialStack: string[] = ['index']) {
  const stack = [...initialStack];
  const calls: Array<{ type: string; target?: { pathname: string; params?: Record<string, string> } }> = [];

  const toRouteName = (pathname: string) => {
    const trimmed = pathname.replace(/^\/+/, '');
    return trimmed.length === 0 ? 'index' : trimmed;
  };

  const navigate = jest.fn((target: { pathname: string; params?: Record<string, string> }) => {
    calls.push({ type: 'navigate', target });
    const name = toRouteName(target.pathname);
    if (stack[stack.length - 1] !== name) {
      stack.push(name);
    }
  });

  const push = jest.fn((target: { pathname: string; params?: Record<string, string> }) => {
    calls.push({ type: 'push', target });
    stack.push(toRouteName(target.pathname));
  });

  const dismissAll = jest.fn(() => {
    calls.push({ type: 'dismissAll' });
    stack.splice(1);
  });

  const canDismiss = jest.fn(() => stack.length > 1);
  const getStackRouteNames = jest.fn(() => [...stack]);

  return {
    stack,
    calls,
    deps: {
      navigate,
      push,
      dismissAll,
      canDismiss,
      getStackRouteNames,
    } satisfies Pick<NotificationNavigationDeps, 'navigate' | 'push' | 'dismissAll' | 'canDismiss' | 'getStackRouteNames'>,
    navigate,
    push,
    dismissAll,
    canDismiss,
    getStackRouteNames,
  };
}

describe('notificationNavigation', () => {
  let consoleLogSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
  });

  it('extracts unique notification IDs across Notifee, RNFB, and iOS remote payloads', () => {
    expect(extractNotificationRedirectIds(undefined)).toEqual([]);
    expect(extractNotificationRedirectIds({ id: 'notif-1' })).toEqual(['notif-1']);
    expect(extractNotificationRedirectIds({ messageId: 'msg-1' })).toEqual(['msg-1']);
    expect(extractNotificationRedirectIds({
      id: 'ios-local-1',
      remote: { messageId: 'fcm-1' },
    })).toEqual(['ios-local-1', 'fcm-1']);
    expect(extractNotificationRedirectIds({
      id: 'same-id',
      messageId: 'same-id',
    })).toEqual(['same-id']);
  });

  it('extracts active stack route names and ignores unhydrated group wrappers', () => {
    expect(extractActiveStackRouteNames(undefined)).toBeUndefined();
    expect(extractActiveStackRouteNames({
      type: 'stack',
      index: 0,
      routes: [{ name: '(app)' }],
    })).toBeUndefined();

    expect(extractActiveStackRouteNames({
      type: 'stack',
      index: 0,
      routes: [
        {
          name: '(app)',
          state: {
            type: 'stack',
            index: 1,
            routes: [
              { name: 'index' },
              { name: 'callout-list' },
              { name: 'view-callout' }, // preloaded beyond index
            ],
          },
        },
      ],
    })).toEqual(['index', 'callout-list']);
  });

  it('builds absolute routes and parent hierarchy for view-callout and other urls', () => {
    expect(buildNotificationNavigationTarget({
      id: 'n-1',
      data: { url: 'view-callout', id: '42', type: 'log' },
    })).toEqual({
      pathname: '/view-callout',
      parentRoutes: ['/callout-list'],
      params: { id: '42', type: 'log', notifKey: 'n-1' },
      calloutId: '42',
    });

    expect(buildNotificationNavigationTarget({
      id: 'n-2',
      data: { url: '/view-callout', id: 99 },
    })).toEqual({
      pathname: '/view-callout',
      parentRoutes: ['/callout-list'],
      params: { id: '99', notifKey: 'n-2' },
      calloutId: '99',
    });

    expect(buildNotificationNavigationTarget({
      id: 'n-missing-id',
      data: { url: 'view-callout' },
    })).toEqual({
      pathname: '/callout-list',
      parentRoutes: [],
    });

    expect(buildNotificationNavigationTarget({
      id: 'n-invalid-id',
      data: { url: '/view-callout/', id: 'abc' },
    })).toEqual({
      pathname: '/callout-list',
      parentRoutes: [],
    });

    expect(buildNotificationNavigationTarget({
      id: 'n-trailing-slash',
      data: { url: '/view-callout/', id: '55' },
    })).toEqual({
      pathname: '/view-callout',
      parentRoutes: ['/callout-list'],
      params: { id: '55', notifKey: 'n-trailing-slash' },
      calloutId: '55',
    });

    expect(buildNotificationNavigationTarget({
      id: 'n-3',
      data: { url: 'chat/' },
    })).toEqual({
      pathname: '/chat',
      parentRoutes: [],
    });

    expect(buildNotificationNavigationTarget({
      id: 'n-index',
      data: { url: 'index' },
    })).toEqual({
      pathname: '/',
      parentRoutes: [],
    });

    expect(buildNotificationNavigationTarget({
      id: 'n-4',
      data: { title: 'Sent', body: 'ok' },
    })).toBeNull();
  });

  it('queues notifications received before app is ready and builds callout hierarchy on cold start', () => {
    const mockRouter = createMockRouter(['index']);
    const onRefreshTarget = jest.fn();
    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      onRefreshTarget,
    });

    const notification = {
      id: 'cold-start-1',
      data: { url: 'view-callout', id: '123', type: 'log' },
    };

    // Background event fires before AuthProvider/Stack is mounted
    expect(controller.handleNotification(notification)).toBe(false);
    expect(mockRouter.calls).toEqual([]);
    expect(controller.hasPendingNotification()).toBe(true);

    // AppLayout mounts while signed in
    controller.setReady(true);
    expect(controller.hasPendingNotification()).toBe(false);
    expect(mockRouter.dismissAll).not.toHaveBeenCalled();
    expect(mockRouter.calls).toEqual([
      { type: 'push', target: { pathname: '/callout-list' } },
      { type: 'push', target: { pathname: '/view-callout', params: { id: '123', type: 'log', notifKey: 'cold-start-1' } } },
    ]);
    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);
    expect(onRefreshTarget).toHaveBeenCalledTimes(1);
    expect(onRefreshTarget).toHaveBeenCalledWith(expect.objectContaining({
      pathname: '/view-callout',
      calloutId: '123',
    }));

    // Duplicate delivery from getInitialNotification() or delayed HeadlessTask is ignored
    expect(controller.handleNotification(notification)).toBe(false);
    expect(mockRouter.calls).toHaveLength(2);
  });

  it('falls back to callout-list when view-callout notification has no id', () => {
    const mockRouter = createMockRouter(['index']);
    const onRefreshTarget = jest.fn();
    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      onRefreshTarget,
    });
    controller.setReady(true);

    expect(controller.handleNotification({
      id: 'missing-id-1',
      data: { url: 'view-callout' },
    })).toBe(true);

    expect(mockRouter.stack).toEqual(['index', 'callout-list']);
    expect(onRefreshTarget).toHaveBeenCalledWith({
      pathname: '/callout-list',
      parentRoutes: [],
    });
  });

  it('pushes view-callout directly when already on callout-list without dismissing', () => {
    const mockRouter = createMockRouter(['index', 'callout-list']);
    const controller = createNotificationNavigationController(mockRouter.deps);
    controller.setReady(true);

    expect(controller.handleNotification({
      id: 'from-list-1',
      data: { url: 'view-callout', id: '77' },
    })).toBe(true);

    expect(mockRouter.dismissAll).not.toHaveBeenCalled();
    expect(mockRouter.calls).toEqual([
      { type: 'push', target: { pathname: '/view-callout', params: { id: '77', notifKey: 'from-list-1' } } },
    ]);
    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);
  });

  it('updates view-callout in place when stack already matches index -> callout-list -> view-callout', () => {
    const mockRouter = createMockRouter(['index', 'callout-list', 'view-callout']);
    const onRefreshTarget = jest.fn();
    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      onRefreshTarget,
    });
    controller.setReady(true);

    expect(controller.handleNotification({
      id: 'in-place-1',
      data: { url: 'view-callout', id: '77', type: 'log' },
    })).toBe(true);

    expect(mockRouter.dismissAll).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.navigate).toHaveBeenCalledTimes(1);
    expect(mockRouter.navigate).toHaveBeenCalledWith({
      pathname: '/view-callout',
      params: { id: '77', type: 'log', notifKey: 'in-place-1' },
    });
    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);
    expect(onRefreshTarget).toHaveBeenCalledWith(expect.objectContaining({
      pathname: '/view-callout',
      calloutId: '77',
    }));
  });

  it('resets unrelated screens to build clean hierarchy and refreshes chat targets', () => {
    const mockRouter = createMockRouter(['index', 'roster']);
    const onRefreshTarget = jest.fn();
    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      onRefreshTarget,
    });
    controller.setReady(true);

    expect(controller.handleNotification({
      id: 'from-roster-1',
      data: { url: 'view-callout', id: '10', type: 'log' },
    })).toBe(true);

    expect(mockRouter.calls).toEqual([
      { type: 'dismissAll' },
      { type: 'push', target: { pathname: '/callout-list' } },
      { type: 'push', target: { pathname: '/view-callout', params: { id: '10', type: 'log', notifKey: 'from-roster-1' } } },
    ]);
    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);

    // Now tap a chat notification -> resets to index -> chat and triggers chat refresh
    mockRouter.calls.length = 0;
    expect(controller.handleNotification({
      id: 'chat-notif-1',
      data: { url: 'chat' },
    })).toBe(true);
    expect(mockRouter.calls).toEqual([
      { type: 'dismissAll' },
      { type: 'push', target: { pathname: '/chat' } },
    ]);
    expect(mockRouter.stack).toEqual(['index', 'chat']);
    expect(onRefreshTarget).toHaveBeenLastCalledWith({
      pathname: '/chat',
      parentRoutes: [],
    });

    // Tapping another chat notification while on index -> chat updates in place and refreshes
    mockRouter.calls.length = 0;
    expect(controller.handleNotification({
      id: 'chat-notif-2',
      data: { url: 'chat' },
    })).toBe(true);
    expect(mockRouter.calls).toEqual([
      { type: 'navigate', target: { pathname: '/chat' } },
    ]);
    expect(mockRouter.stack).toEqual(['index', 'chat']);
    expect(onRefreshTarget).toHaveBeenLastCalledWith({
      pathname: '/chat',
      parentRoutes: [],
    });
  });

  it('waits for confirmation before dismissing dirty edit screens and blocks duplicate re-entrant deliveries', () => {
    const mockRouter = createMockRouter(['index', 'callout-list', 'view-callout', 'edit-callout']);
    const onRefreshTarget = jest.fn();
    let pendingConfirm: (() => boolean) | undefined;
    let pendingCancel: (() => void) | undefined;

    const confirmDismiss = jest.fn((onConfirm: () => boolean, onCancel?: () => void) => {
      pendingConfirm = onConfirm;
      pendingCancel = onCancel;
      return 'prompted' as const;
    });

    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      confirmDismiss,
      onRefreshTarget,
    });
    controller.setReady(true);

    const firstNotification = {
      id: 'dirty-cancel-1',
      data: { url: 'view-callout', id: '200', type: 'log' },
    };

    // Tap notification while editing -> no dismiss or push happens before user decides
    expect(controller.handleNotification(firstNotification)).toBe(false);
    // Duplicate delivery (e.g. AppState active -> getInitialNotification) while alert is open is ignored
    expect(controller.handleNotification(firstNotification)).toBe(false);
    expect(confirmDismiss).toHaveBeenCalledTimes(1);
    expect(mockRouter.calls).toEqual([]);
    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout', 'edit-callout']);

    // User cancels -> stack untouched and notification marked handled so it won't re-prompt
    pendingCancel?.();
    expect(mockRouter.calls).toEqual([]);
    expect(controller.isHandled('dirty-cancel-1')).toBe(true);

    // New notification arrives and user confirms -> clean reset to target hierarchy
    const secondNotification = {
      id: 'dirty-confirm-2',
      data: { url: 'view-callout', id: '201', type: 'log' },
    };
    expect(controller.handleNotification(secondNotification)).toBe(false);
    expect(controller.handleNotification(secondNotification)).toBe(false);
    expect(confirmDismiss).toHaveBeenCalledTimes(2);
    expect(mockRouter.calls).toEqual([]);

    expect(pendingConfirm?.()).toBe(true);
    expect(mockRouter.calls).toEqual([
      { type: 'dismissAll' },
      { type: 'push', target: { pathname: '/callout-list' } },
      { type: 'push', target: { pathname: '/view-callout', params: { id: '201', type: 'log', notifKey: 'dirty-confirm-2' } } },
    ]);
    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);
    expect(onRefreshTarget).toHaveBeenCalledWith(expect.objectContaining({
      pathname: '/view-callout',
      calloutId: '201',
    }));
    expect(controller.isHandled('dirty-confirm-2')).toBe(true);
  });

  it('does not swallow notifications when confirmDismiss reports busy', () => {
    const mockRouter = createMockRouter(['index', 'callout-list', 'view-callout', 'edit-callout']);
    let busy = true;
    const confirmDismiss = jest.fn(() => (busy ? 'busy' as const : 'none' as const));
    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      confirmDismiss,
    });
    controller.setReady(true);

    const notification = { id: 'busy-1', data: { url: 'chat' } };
    expect(controller.handleNotification(notification)).toBe(false);
    expect(controller.isHandled('busy-1')).toBe(false);
    expect(mockRouter.calls).toEqual([]);

    // Once the other alert closes, the notification can still be processed
    busy = false;
    expect(controller.handleNotification(notification)).toBe(true);
    expect(controller.isHandled('busy-1')).toBe(true);
    expect(mockRouter.stack).toEqual(['index', 'chat']);
  });

  it('aborts pending confirmation and clears queued notification if signed out', () => {
    const mockRouter = createMockRouter(['index', 'callout-list', 'view-callout', 'edit-callout']);
    let pendingConfirm: (() => boolean) | undefined;
    const confirmDismiss = jest.fn((onConfirm: () => boolean) => {
      pendingConfirm = onConfirm;
      return 'prompted' as const;
    });
    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      confirmDismiss,
    });
    controller.setReady(true);

    expect(controller.handleNotification({ id: 'logout-confirm-1', data: { url: 'chat' } })).toBe(false);
    // User signs out while alert is open
    controller.setReady(false);
    expect(pendingConfirm?.()).toBe(false);
    expect(mockRouter.calls).toEqual([]);
    expect(controller.hasPendingNotification()).toBe(false);
  });

  it('deduplicates cold-start getInitialNotification followed by delayed Android onBackgroundEvent', () => {
    const mockRouter = createMockRouter(['index']);
    const controller = createNotificationNavigationController(mockRouter.deps);
    controller.setReady(true);

    const notification = {
      id: 'android-notif-42',
      data: { url: 'chat' },
    };

    // getInitialNotification runs immediately when signed in
    expect(controller.handleNotification(notification)).toBe(true);
    // 500ms later Notifee HeadlessTask drains the queued PRESS event for the same notification
    expect(controller.handleNotification(notification)).toBe(false);
    expect(mockRouter.calls).toEqual([
      { type: 'push', target: { pathname: '/chat' } },
    ]);
    expect(mockRouter.stack).toEqual(['index', 'chat']);
  });

  it('deduplicates across Notifee id and FCM messageId on iOS', () => {
    const mockRouter = createMockRouter(['index']);
    const controller = createNotificationNavigationController(mockRouter.deps);
    controller.setReady(true);

    expect(controller.handleNotification({
      id: 'apns-uuid-1',
      remote: { messageId: 'fcm-msg-99' },
      data: { url: 'view-callout', id: '7' },
    })).toBe(true);

    // Same notification arriving from messaging().getInitialNotification / onNotificationOpenedApp
    expect(controller.handleNotification({
      messageId: 'fcm-msg-99',
      data: { url: 'view-callout', id: '7' },
    })).toBe(false);

    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);
    expect(mockRouter.calls).toHaveLength(2);
  });

  it('persists handled IDs across sessions so stale Android launch intents are not replayed', () => {
    let stored: string[] = [];
    const firstRouter = createMockRouter(['index']);
    const firstSession = createNotificationNavigationController({
      ...firstRouter.deps,
      getStoredIds: () => stored,
      setStoredIds: (ids) => {
        stored = ids;
      },
    });
    firstSession.setReady(true);

    const notification = {
      id: 'persisted-notif-1',
      data: { url: 'view-callout', id: '55' },
    };
    expect(firstSession.handleNotification(notification)).toBe(true);
    expect(firstRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);

    // App restarts from Recents with the original notification still on Activity.getIntent()
    const secondRouter = createMockRouter(['index']);
    const secondSession = createNotificationNavigationController({
      ...secondRouter.deps,
      getStoredIds: () => stored,
      setStoredIds: (ids) => {
        stored = ids;
      },
    });
    secondSession.setReady(true);
    expect(secondSession.handleNotification(notification)).toBe(false);
    expect(secondRouter.calls).toEqual([]);
  });

  it('keeps the latest notification if multiple arrive before ready and handles distinct notifications', () => {
    const mockRouter = createMockRouter(['index']);
    const controller = createNotificationNavigationController(mockRouter.deps);

    controller.handleNotification({ id: 'old-1', data: { url: 'chat' } });
    controller.handleNotification({ id: 'new-2', data: { url: 'view-callout', id: '88', type: 'log' } });

    controller.setReady(true);
    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);
    expect(mockRouter.calls).toEqual([
      { type: 'push', target: { pathname: '/callout-list' } },
      { type: 'push', target: { pathname: '/view-callout', params: { id: '88', type: 'log', notifKey: 'new-2' } } },
    ]);

    // Subsequent distinct notification for the same callout updates in place (with new notifKey)
    expect(controller.handleNotification({
      id: 'new-3',
      data: { url: 'view-callout', id: '88', type: 'log' },
    })).toBe(true);
    expect(mockRouter.navigate).toHaveBeenCalledTimes(1);
    expect(mockRouter.navigate).toHaveBeenLastCalledWith({
      pathname: '/view-callout',
      params: { id: '88', type: 'log', notifKey: 'new-3' },
    });
    expect(mockRouter.stack).toEqual(['index', 'callout-list', 'view-callout']);
  });

  it('does not mark notification as handled if navigation throws', () => {
    const onError = jest.fn();
    let shouldThrow = true;
    const mockRouter = createMockRouter(['index']);
    const push = jest.fn((target: { pathname: string; params?: Record<string, string> }) => {
      if (shouldThrow) {
        throw new Error('router not ready');
      }
      mockRouter.push(target);
    });
    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      push,
      onError,
    });
    controller.setReady(true);

    const notification = { id: 'retry-1', data: { url: 'chat' } };
    expect(controller.handleNotification(notification)).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(controller.isHandled('retry-1')).toBe(false);

    shouldThrow = false;
    expect(controller.handleNotification(notification)).toBe(true);
    expect(controller.isHandled('retry-1')).toBe(true);
    expect(mockRouter.stack).toEqual(['index', 'chat']);
  });

  it('clears in-flight state if confirmDismiss throws synchronously', () => {
    const onError = jest.fn();
    let shouldThrow = true;
    const mockRouter = createMockRouter(['index', 'callout-list', 'view-callout', 'edit-callout']);
    const confirmDismiss = jest.fn((onConfirm: () => boolean) => {
      if (shouldThrow) {
        throw new Error('alert failed');
      }
      onConfirm();
      return 'prompted' as const;
    });

    const controller = createNotificationNavigationController({
      ...mockRouter.deps,
      confirmDismiss,
      onError,
    });
    controller.setReady(true);

    const notification = { id: 'confirm-throw-1', data: { url: 'chat' } };
    expect(controller.handleNotification(notification)).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(controller.isHandled('confirm-throw-1')).toBe(false);

    // Subsequent delivery must not be wedged by the prior thrown confirmation
    shouldThrow = false;
    expect(controller.handleNotification(notification)).toBe(false);
    expect(controller.isHandled('confirm-throw-1')).toBe(true);
    expect(mockRouter.stack).toEqual(['index', 'chat']);
  });
});
