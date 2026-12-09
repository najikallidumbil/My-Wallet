import NetInfo, { NetInfoState } from '@react-native-community/netinfo';

let currentIsOnline = true;
const listeners = new Set<(isOnline: boolean) => void>();

// Subscribe immediately to NetInfo
NetInfo.addEventListener((state: NetInfoState) => {
  const isConnected = Boolean(state.isConnected && state.isInternetReachable !== false);
  if (currentIsOnline !== isConnected) {
    currentIsOnline = isConnected;
    listeners.forEach((listener) => {
      try {
        listener(isConnected);
      } catch (e) {
        console.warn('[NetworkMonitor] listener error:', e);
      }
    });
  }
});

/**
 * Check if the device is currently online and has reachable internet.
 */
export async function isNetworkAvailable(): Promise<boolean> {
  try {
    const state = await NetInfo.fetch();
    const isConnected = Boolean(state.isConnected && state.isInternetReachable !== false);
    currentIsOnline = isConnected;
    return isConnected;
  } catch (err) {
    console.warn('[NetworkMonitor] Error checking connectivity:', err);
    return false;
  }
}

/**
 * Returns current cached network status synchronously.
 */
export function isOnlineSync(): boolean {
  return currentIsOnline;
}

/**
 * Subscribe to network connectivity transitions (offline -> online, online -> offline).
 */
export function subscribeToNetworkChanges(callback: (isOnline: boolean) => void): () => void {
  listeners.add(callback);
  callback(currentIsOnline);
  return () => {
    listeners.delete(callback);
  };
}
