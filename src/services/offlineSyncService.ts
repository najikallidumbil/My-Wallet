import { Platform, AppState, AppStateStatus } from 'react-native';
import Constants from 'expo-constants';
import * as TaskManager from 'expo-task-manager';
import {
  getPendingSyncQueue,
  updateSyncQueueStatus,
  getPendingSyncCount,
  getDatabase,
} from '../lib/database/sqlite';
import { isNetworkAvailable, subscribeToNetworkChanges } from '../lib/network/networkMonitor';
import { getSupabaseClient } from '../lib/supabase';
import {
  cloudSaveTransaction,
  cloudDeleteTransaction,
  cloudSaveKhataRecord,
  cloudDeleteKhataRecord,
  cloudSavePerson,
  cloudDeletePerson,
  cloudSaveAccount,
  cloudDeleteAccount,
  cloudSaveCategory,
} from './cloudSync';

export const BACKGROUND_SYNC_TASK_NAME = 'MY_WALLET_BACKGROUND_SYNC_TASK';

const isExpoGo =
  Constants.appOwnership === 'expo' ||
  Constants.executionEnvironment === 'storeClient';

// Define background task at module top-level (required by expo-task-manager)
if (Platform.OS !== 'web' && !isExpoGo) {
  try {
    if (!TaskManager.isTaskDefined(BACKGROUND_SYNC_TASK_NAME)) {
      TaskManager.defineTask(BACKGROUND_SYNC_TASK_NAME, async () => {
        try {
          const result = await drainSyncQueue();
          // BackgroundFetchResult: NewData = 2, NoData = 1, Failed = 3
          return result.synced > 0 ? 2 : 1;
        } catch (err) {
          console.error('[BackgroundSync] Background task error:', err);
          return 3;
        }
      });
    }
  } catch (e) {
    console.log('[BackgroundSync] Task definition skipped:', e);
  }
}

let isSyncRunning = false;
let pendingDrainRequested = false;
let activeUserId: string | null = null;
const syncStatusListeners = new Set<(status: 'idle' | 'syncing' | 'synced' | 'offline' | 'error', pendingCount: number) => void>();

/**
 * Set current active authenticated user for sync operations
 */
export function setActiveSyncUser(userId: string | null) {
  activeUserId = userId;
}

/**
 * Subscribe to sync lifecycle status updates
 */
export function subscribeToSyncStatus(
  callback: (status: 'idle' | 'syncing' | 'synced' | 'offline' | 'error', pendingCount: number) => void
): () => void {
  syncStatusListeners.add(callback);
  return () => {
    syncStatusListeners.delete(callback);
  };
}

function notifySyncStatus(status: 'idle' | 'syncing' | 'synced' | 'offline' | 'error', pendingCount: number) {
  syncStatusListeners.forEach((listener) => {
    try {
      listener(status, pendingCount);
    } catch (e) {
      console.warn('[OfflineSync] Status listener error:', e);
    }
  });
}

/**
 * Table dependency order for foreign key safety:
 * Parents (accounts, categories, people) must be synced BEFORE children (transactions, transfers, khata).
 */
const TABLE_PRIORITY: Record<string, number> = {
  accounts: 1,
  categories: 2,
  subcategories: 3,
  khata_people: 4,
  budgets: 5,
  account_transfers: 6,
  transactions: 7,
  khata_transactions: 8,
};

/**
 * Core queue processor: Drains pending mutations from SQLite and uploads to Supabase.
 * Safe, idempotent, non-blocking. Never throws an unhandled exception.
 */
export async function drainSyncQueue(userId?: string): Promise<{ success: boolean; synced: number; remaining: number }> {
  if (isSyncRunning) {
    // Queue another pass so items enqueued mid-sync are never stranded
    pendingDrainRequested = true;
    const pending = await getPendingSyncCount(userId || activeUserId || undefined);
    return { success: true, synced: 0, remaining: pending };
  }

  const effectiveUserId = userId || activeUserId;
  const isOnline = await isNetworkAvailable();
  if (!isOnline) {
    const pending = await getPendingSyncCount(effectiveUserId || undefined);
    notifySyncStatus('offline', pending);
    return { success: false, synced: 0, remaining: pending };
  }

  const client = getSupabaseClient();
  if (!client || !effectiveUserId) {
    const pending = await getPendingSyncCount(effectiveUserId || undefined);
    return { success: false, synced: 0, remaining: pending };
  }

  isSyncRunning = true;
  let syncedCount = 0;

  try {
    do {
      pendingDrainRequested = false;
      const pendingItems = await getPendingSyncQueue(effectiveUserId);
      if (pendingItems.length === 0) {
        break;
      }

      notifySyncStatus('syncing', pendingItems.length);

      // Sort items by table priority so foreign keys exist in Supabase before child records
      pendingItems.sort((a, b) => {
        const pA = TABLE_PRIORITY[a.tableName] || 99;
        const pB = TABLE_PRIORITY[b.tableName] || 99;
        if (pA !== pB) return pA - pB;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });

      for (const item of pendingItems) {
        // Re-verify network is still reachable before each item
        const stillOnline = await isNetworkAvailable();
        if (!stillOnline) {
          await updateSyncQueueStatus(item.id, 'PENDING');
          pendingDrainRequested = false;
          break;
        }

        await updateSyncQueueStatus(item.id, 'SYNCING');
        const targetUserId = item.userId || effectiveUserId;

        try {
          let opSuccess = false;
          let errorMessage = '';

          if (item.tableName === 'transactions') {
            if (item.operation === 'UPSERT') {
              const res = await cloudSaveTransaction(targetUserId, item.payload);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            } else if (item.operation === 'DELETE') {
              const res = await cloudDeleteTransaction(targetUserId, item.recordId);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            }
          } else if (item.tableName === 'khata_transactions') {
            if (item.operation === 'UPSERT') {
              const res = await cloudSaveKhataRecord(targetUserId, item.payload);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            } else if (item.operation === 'DELETE') {
              const res = await cloudDeleteKhataRecord(targetUserId, item.recordId);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            }
          } else if (item.tableName === 'khata_people') {
            if (item.operation === 'UPSERT') {
              const res = await cloudSavePerson(targetUserId, item.payload);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            } else if (item.operation === 'DELETE') {
              const res = await cloudDeletePerson(targetUserId, item.recordId);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            }
          } else if (item.tableName === 'accounts') {
            if (item.operation === 'UPSERT') {
              const res = await cloudSaveAccount(targetUserId, item.payload);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            } else if (item.operation === 'DELETE') {
              const res = await cloudDeleteAccount(targetUserId, item.recordId);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            }
          } else if (item.tableName === 'categories') {
            if (item.operation === 'UPSERT') {
              const res = await cloudSaveCategory(targetUserId, item.payload);
              opSuccess = res.success;
              errorMessage = res.error?.message || '';
            }
          } else {
            // Generic Supabase upsert fallback for other tables (budgets, subcategories, transfers)
            if (item.operation === 'UPSERT') {
              const payloadWithUser = { ...item.payload, user_id: item.payload?.user_id || targetUserId };
              const { error } = await client.from(item.tableName).upsert(payloadWithUser, { onConflict: 'id' });
              opSuccess = !error;
              errorMessage = error?.message || '';
            } else {
              const { error } = await client.from(item.tableName).delete().eq('id', item.recordId);
              opSuccess = !error;
              errorMessage = error?.message || '';
            }
          }

          if (opSuccess) {
            await updateSyncQueueStatus(item.id, 'SYNCED');
            syncedCount++;

            // Mark local record sync_status as SYNCED in SQLite
            const db = getDatabase();
            if (db && item.tableName === 'transactions') {
              await db.runAsync(`UPDATE local_transactions SET sync_status = 'SYNCED', user_id = ? WHERE id = ?;`, [targetUserId, item.recordId]).catch(() => {});
            } else if (db && item.tableName === 'khata_transactions') {
              await db.runAsync(`UPDATE local_credit_debt SET sync_status = 'SYNCED', user_id = ? WHERE id = ?;`, [targetUserId, item.recordId]).catch(() => {});
            }
          } else {
            const isNetErr =
              errorMessage.includes('fetch failed') ||
              errorMessage.includes('Network request failed') ||
              errorMessage.includes('UnknownHostException') ||
              errorMessage.includes('client unavailable');

            if (isNetErr) {
              // Transient network failure: keep PENDING and stop current drain loop
              await updateSyncQueueStatus(item.id, 'PENDING');
              pendingDrainRequested = false;
              break;
            } else {
              // Data or schema error: mark FAILED so we can continue processing others
              console.warn(`[OfflineSync] Sync failed for ${item.tableName}/${item.recordId}:`, errorMessage);
              await updateSyncQueueStatus(item.id, 'FAILED', errorMessage);
            }
          }
        } catch (err: any) {
          console.warn(`[OfflineSync] Error syncing item ${item.id}:`, err);
          await updateSyncQueueStatus(item.id, 'PENDING', err?.message);
          pendingDrainRequested = false;
          break;
        }
      }
    } while (pendingDrainRequested);

    const remaining = await getPendingSyncCount(effectiveUserId);
    if (remaining === 0) {
      notifySyncStatus('synced', 0);
    } else {
      notifySyncStatus('idle', remaining);
    }
    return { success: true, synced: syncedCount, remaining };
  } catch (err) {
    console.error('[OfflineSync] Uncaught queue drain error:', err);
    const remaining = await getPendingSyncCount(effectiveUserId);
    notifySyncStatus('error', remaining);
    return { success: false, synced: syncedCount, remaining };
  } finally {
    isSyncRunning = false;
  }
}

/**
 * Register background fetch task using Expo BackgroundFetch + TaskManager.
 * Runs periodically in background on Android WorkManager (standalone/dev builds only).
 */
export async function registerBackgroundSyncTask(): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo) return;

  try {
    // Load expo-background-fetch lazily only in standalone builds to avoid Expo Go warnings
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const BackgroundFetch = require('expo-background-fetch');
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK_NAME);
    if (!isRegistered && BackgroundFetch?.registerTaskAsync) {
      await BackgroundFetch.registerTaskAsync(BACKGROUND_SYNC_TASK_NAME, {
        minimumInterval: 15 * 60, // 15 minutes (Android standard)
        stopOnTerminate: false,
        startOnBoot: true,
      });
      console.log('[BackgroundSync] Background sync task registered successfully');
    }
  } catch (err) {
    console.log('[BackgroundSync] Background task registration notice:', err);
  }
}

/**
 * Initialize automatic sync triggers:
 * 1. Connectivity change (offline -> online)
 * 2. AppState change (background -> active foreground)
 * 3. Background periodic sync task
 */
export function initializeSyncEngine(userId?: string) {
  if (userId) activeUserId = userId;

  // 1. Trigger sync immediately when network is restored
  subscribeToNetworkChanges((isOnline) => {
    if (isOnline) {
      console.log('[OfflineSync] Internet restored. Triggering automatic sync...');
      drainSyncQueue(activeUserId || undefined);
    }
  });

  // 2. Trigger sync when app returns to foreground
  AppState.addEventListener('change', (nextState: AppStateStatus) => {
    if (nextState === 'active') {
      console.log('[OfflineSync] App resumed to foreground. Triggering sync...');
      drainSyncQueue(activeUserId || undefined);
    }
  });

  // 3. Register native background fetch task
  registerBackgroundSyncTask();
}
