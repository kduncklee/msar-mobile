import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

interface DirtyScreenGuard {
  allow: () => void;
  restore: () => void;
}

export type ConfirmDismissResult = 'none' | 'prompted' | 'busy';

const dirtyScreenGuards = new Set<DirtyScreenGuard>();
let alertVisible = false;

function showUnsavedChangesAlert(onConfirm: () => void, onCancel?: () => void): boolean {
  if (alertVisible) {
    return false;
  }
  alertVisible = true;
  Alert.alert(
    'Data Changed',
    'Leaving without saving will lose this change. Do you want to proceed?',
    [
      {
        text: 'Cancel',
        style: 'cancel',
        onPress: () => {
          alertVisible = false;
          onCancel?.();
        },
      },
      {
        text: 'Yes',
        onPress: () => {
          alertVisible = false;
          onConfirm();
        },
      },
    ],
    { cancelable: false },
  );
  return true;
}

/**
 * If any mounted screen has unsaved changes, prompts the user before allowing
 * navigation that will dismiss those screens.
 * - `'none'`: no screens are dirty; caller can navigate immediately.
 * - `'prompted'`: alert was shown; caller should wait for `onConfirm`/`onCancel`.
 * - `'busy'`: an alert is already visible; caller should skip without discarding.
 */
export function confirmDiscardUnsavedChanges(
  onConfirm: () => boolean,
  onCancel?: () => void,
): ConfirmDismissResult {
  if (dirtyScreenGuards.size === 0) {
    return 'none';
  }

  const shown = showUnsavedChangesAlert(() => {
    const guards = Array.from(dirtyScreenGuards);
    for (const guard of guards) {
      guard.allow();
    }
    let succeeded = false;
    try {
      succeeded = onConfirm();
    }
    finally {
      if (!succeeded) {
        for (const guard of guards) {
          guard.restore();
        }
      }
    }
  }, onCancel);

  return shown ? 'prompted' : 'busy';
}

export function useBackHandler(pendingChanges: boolean) {
  const [allowRemove, setAllowRemove] = useState(false);
  const restoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldPrevent = pendingChanges && !allowRemove;

  useEffect(() => {
    return () => {
      if (restoreTimerRef.current !== null) {
        clearTimeout(restoreTimerRef.current);
      }
    };
  }, []);

  const disablePrevention = usePreventRemove(shouldPrevent, ({ repeat }) => {
    showUnsavedChangesAlert(() => {
      setAllowRemove(true);
      repeat();
    });
  });

  const allowNavigation = useCallback(() => {
    if (restoreTimerRef.current !== null) {
      clearTimeout(restoreTimerRef.current);
      restoreTimerRef.current = null;
    }
    setAllowRemove(true);
    disablePrevention();
  }, [disablePrevention]);

  const restorePrevention = useCallback(() => {
    if (restoreTimerRef.current !== null) {
      clearTimeout(restoreTimerRef.current);
    }
    // Defer until after allowRemove=true commits so usePreventRemove sees
    // true -> false -> true and re-registers route removal prevention.
    restoreTimerRef.current = setTimeout(() => {
      restoreTimerRef.current = null;
      setAllowRemove(false);
    }, 0);
  }, []);

  useEffect(() => {
    if (!shouldPrevent) {
      return;
    }
    const guard: DirtyScreenGuard = {
      allow: allowNavigation,
      restore: restorePrevention,
    };
    dirtyScreenGuards.add(guard);
    return () => {
      dirtyScreenGuards.delete(guard);
    };
  }, [shouldPrevent, allowNavigation, restorePrevention]);

  return allowNavigation;
}
