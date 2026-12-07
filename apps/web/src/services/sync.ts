import { api, type BatchAction } from '../lib/api';
import { dbService, QUEUE_KEY } from './db';

const SYNC_INTERVAL_MS = 60 * 1000; // 1 minute
const BATCH_THRESHOLD = 5;

type QueuedAction = BatchAction & {
  opId: string;
  timestamp: number;
};

export interface SyncState {
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
}

type SyncListener = (state: SyncState) => void;

const listeners = new Set<SyncListener>();
let syncState: SyncState = {
  pendingCount: 0,
  isSyncing: false,
  lastSyncedAt: null,
  lastError: null,
};

function notifySyncState(partial?: Partial<SyncState>) {
  if (partial) {
    syncState = { ...syncState, ...partial };
  }
  listeners.forEach((fn) => fn(syncState));
}

export function getSyncState(): SyncState {
  return syncState;
}

export function subscribeSyncState(listener: SyncListener): () => void {
  listeners.add(listener);
  listener(syncState);
  getPendingActionCount()
    .then((count) => {
      if (count !== syncState.pendingCount) {
        notifySyncState({ pendingCount: count });
      }
    })
    .catch(() => {});
  return () => {
    listeners.delete(listener);
  };
}

let opSeq = 0;
function nextOpId(): string {
  opSeq += 1;
  return `${Date.now()}-${opSeq}-${Math.random().toString(36).slice(2, 7)}`;
}

const getQueue = async (): Promise<QueuedAction[]> => {
  return (await dbService.get<QueuedAction[]>(QUEUE_KEY)) || [];
};

// Normalize legacy paths (e.g., "users/uid/accounts") to plain collection name ("accounts")
const normalizeCollection = (col: string): string => {
  const parts = String(col || '').split('/').filter(Boolean);
  return parts[parts.length - 1] || col;
};

// Compaction/Deduplication Logic — always assigns a fresh opId + timestamp on mutation
const compactQueue = (queue: QueuedAction[], newAction: QueuedAction): QueuedAction[] => {
  const normalizedCol = normalizeCollection(newAction.collection);
  const action = { ...newAction, collection: normalizedCol } as QueuedAction;
  const actionData = (action as any).data;
  const targetId = action.type === 'create' ? (action.id || actionData?.id) : action.id;

  if (!targetId) return [...queue, action];

  const existingIndex = queue.findIndex((a) => {
    const aData = (a as any).data;
    const aId = a.type === 'create' ? (a.id || aData?.id) : a.id;
    return normalizeCollection(a.collection) === normalizedCol && aId === targetId;
  });

  if (existingIndex === -1) {
    return [...queue, action];
  }

  const existing = queue[existingIndex];
  const newQueue = [...queue];

  if (existing.type === 'create' && action.type === 'update') {
    newQueue[existingIndex] = {
      ...existing,
      data: { ...(existing.data as any), ...(action.data as any) },
      opId: nextOpId(),
      timestamp: Date.now(),
    };
  } else if (existing.type === 'create' && action.type === 'delete') {
    newQueue.splice(existingIndex, 1);
    return newQueue;
  } else if (existing.type === 'update' && action.type === 'update') {
    newQueue[existingIndex] = {
      ...existing,
      data: { ...(existing.data as any), ...(action.data as any) },
      opId: nextOpId(),
      timestamp: Date.now(),
    };
  } else if (existing.type === 'update' && action.type === 'delete') {
    newQueue[existingIndex] = {
      type: 'delete',
      collection: normalizedCol,
      id: targetId,
      opId: nextOpId(),
      timestamp: Date.now(),
    } as QueuedAction;
  } else {
    newQueue[existingIndex] = action;
  }

  return newQueue;
};

// Concurrency Guard
let isSyncing = false;

export const queueAction = async (
  action: BatchAction,
  options: { autoSync?: boolean } = { autoSync: true },
) => {
  const newAction: QueuedAction = {
    ...action,
    collection: normalizeCollection(action.collection),
    opId: nextOpId(),
    timestamp: Date.now(),
  };

  const updatedQueue = await dbService.update<QueuedAction[]>(QUEUE_KEY, (queue = []) => {
    return compactQueue(queue, newAction);
  });

  notifySyncState({ pendingCount: updatedQueue.length });

  if (options.autoSync && updatedQueue.length >= BATCH_THRESHOLD) {
    syncPendingActions();
  }
};

export const getPendingActionCount = async (): Promise<number> => {
  return (await getQueue()).length;
};

export const syncPendingActions = async () => {
  if (isSyncing) return;
  isSyncing = true;
  notifySyncState({ isSyncing: true });

  try {
    const snapshot = await getQueue();
    if (snapshot.length === 0) {
      notifySyncState({ pendingCount: 0, lastError: null });
      return;
    }

    const actions: BatchAction[] = snapshot.map(
      ({ timestamp: _ts, opId: _opId, ...rest }) => rest as BatchAction,
    );
    await api.syncBatch(actions);

    // Only remove entries whose exact opId & timestamp were in the synced snapshot,
    // preserving any edits/additions made while the network request was in flight.
    const syncedOps = new Map<string, number>();
    snapshot.forEach((item) => {
      if (item.opId) syncedOps.set(item.opId, item.timestamp);
    });

    const remaining = await dbService.update<QueuedAction[]>(QUEUE_KEY, (current = []) => {
      return current.filter((item) => {
        if (!item.opId) return false;
        return syncedOps.get(item.opId) !== item.timestamp;
      });
    });

    notifySyncState({
      pendingCount: remaining.length,
      lastSyncedAt: Date.now(),
      lastError: null,
    });

    // If new actions arrived mid-flight, flush them too
    if (remaining.length >= BATCH_THRESHOLD) {
      isSyncing = false;
      notifySyncState({ isSyncing: false });
      await syncPendingActions();
      return;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao sincronizar';
    console.error('Sync failed:', error);
    notifySyncState({ lastError: message });
  } finally {
    isSyncing = false;
    notifySyncState({ isSyncing: false });
  }
};

export const fetchUserData = async () => {
  try {
    const remoteData = await api.sync();

    const rawData = {
      accounts: remoteData.accounts || [],
      snapshots: remoteData.snapshots || [],
      fixedItems: remoteData.fixedItems || [],
      transactions: remoteData.transactions || [],
      categories: remoteData.categories || [],
      settings: remoteData.settings || { id: 'general', mainCurrency: 'BRL' },
    };

    // Replay Pending Actions (Optimistic Consistency on Reload)
    const queue = await getQueue();
    if (queue.length > 0) {
      queue.forEach((action) => {
        const collectionKey = normalizeCollection(action.collection);

        if (collectionKey === 'settings') {
          if (action.type === 'create' || action.type === 'update') {
            rawData.settings = { ...rawData.settings, ...(action.data as any) };
          }
          return;
        }

        if (Array.isArray(rawData[collectionKey as keyof typeof rawData])) {
          const list = rawData[collectionKey as keyof typeof rawData] as any[];

          if (action.type === 'create') {
            if (!list.find((i) => i.id === (action.data as any).id)) {
              list.push(action.data);
            }
          } else if (action.type === 'update') {
            const index = list.findIndex((i) => i.id === action.id);
            if (index !== -1) {
              list[index] = { ...list[index], ...(action.data as any) };
            }
          } else if (action.type === 'delete') {
            const index = list.findIndex((i) => i.id === action.id);
            if (index !== -1) {
              list.splice(index, 1);
            }
          }
        }
      });
    }

    notifySyncState({
      pendingCount: queue.length,
      lastSyncedAt: Date.now(),
      lastError: null,
    });

    return rawData;
  } catch (error) {
    console.error('Error fetching user data:', error);
    throw error;
  }
};

// HMR-safe scheduler using window
const getWindow = () => window as any;

export const startSyncScheduler = () => {
  const w = getWindow();
  if (w._syncInterval) return;

  w._syncInterval = setInterval(() => {
    syncPendingActions();
  }, SYNC_INTERVAL_MS);
};

export const stopSyncScheduler = () => {
  const w = getWindow();
  if (w._syncInterval) {
    clearInterval(w._syncInterval);
    w._syncInterval = null;
  }
};
