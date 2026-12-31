/**
 * Bounded, lazily hydrated string ID set backed by optional persistence hooks.
 *
 * Keeps insertion order and evicts the oldest entries once `maxIds` is exceeded.
 * Used to deduplicate handled notifications and notification redirects across
 * app restarts without growing storage unboundedly.
 */

const DEFAULT_MAX_IDS = 200;

export interface PersistedIdSetDeps {
  getStoredIds?: () => string[];
  setStoredIds?: (ids: string[]) => void;
  maxIds?: number;
  label?: string;
}

export function createPersistedIdSet({
  getStoredIds,
  setStoredIds,
  maxIds = DEFAULT_MAX_IDS,
  label = 'IDs',
}: PersistedIdSetDeps = {}) {
  let hydrated = false;
  const ids = new Set<string>();

  function trim() {
    while (ids.size > maxIds) {
      const oldest = ids.values().next().value;
      if (oldest === undefined) {
        break;
      }
      ids.delete(oldest);
    }
  }

  function hydrate() {
    if (hydrated) {
      return;
    }
    hydrated = true;
    if (!getStoredIds) {
      return;
    }
    try {
      for (const id of getStoredIds()) {
        if (typeof id === 'string' && id.length > 0) {
          ids.add(id);
        }
      }
      trim();
    }
    catch (error) {
      console.log(`[PUSH] Failed to hydrate ${label}:`, error);
    }
  }

  function persist() {
    if (!setStoredIds) {
      return;
    }
    try {
      setStoredIds(Array.from(ids));
    }
    catch (error) {
      console.log(`[PUSH] Failed to persist ${label}:`, error);
    }
  }

  function has(id?: string | null): boolean {
    if (!id) {
      return false;
    }
    hydrate();
    return ids.has(id);
  }

  function hasAny(candidates: string | string[] | undefined): boolean {
    if (!candidates) {
      return false;
    }
    const list = Array.isArray(candidates) ? candidates : [candidates];
    if (list.length === 0) {
      return false;
    }
    hydrate();
    return list.some(id => id.length > 0 && ids.has(id));
  }

  function addMany(newIds: Iterable<string | null | undefined>): boolean {
    hydrate();
    let added = false;
    for (const id of newIds) {
      if (typeof id === 'string' && id.length > 0 && !ids.has(id)) {
        ids.add(id);
        added = true;
      }
    }
    if (added) {
      trim();
      persist();
    }
    return added;
  }

  function add(id?: string | null): boolean {
    if (!id) {
      return false;
    }
    return addMany([id]);
  }

  return {
    hydrate,
    has,
    hasAny,
    add,
    addMany,
  };
}
