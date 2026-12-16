import { Connectivity, type NetworkStatus } from "@t3tools/client-runtime/connection";
import * as Effect from "effect/Effect";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";
import type * as Network from "expo-network";
import type { AppStateStatus } from "react-native";

export interface RemovableSubscription {
  readonly remove: () => void;
}

export interface MobileNetworkAdapter {
  readonly isBackground?: () => boolean;
  readonly getNetworkState: () => Promise<Network.NetworkState>;
  readonly addNetworkStateListener: (
    listener: (state: Network.NetworkState) => void,
  ) => RemovableSubscription;
  readonly addAppStateListener: (
    listener: (state: AppStateStatus) => void,
  ) => RemovableSubscription;
}

interface PendingRead {
  readonly order: number;
  readonly promise: Promise<Network.NetworkState>;
  readonly complete: (state: Network.NetworkState) => void;
}

interface PendingForegroundBroadcast {
  readonly order: number;
  readonly targets: Set<(status: NetworkStatus) => void>;
}

function networkStatusFromState(state: Network.NetworkState): NetworkStatus {
  if (state.isConnected === false) {
    return "offline";
  }
  if (state.isConnected === true) {
    return "online";
  }
  return "unknown";
}

export function createMobileNetworkState(adapter: MobileNetworkAdapter) {
  let order = 0;
  let latestResolved: {
    readonly order: number;
    readonly state: Network.NetworkState;
  } | null = null;
  let inFlight: PendingRead | null = null;
  let pendingForeground: PendingForegroundBroadcast | null = null;

  const statusListeners = new Set<(status: NetworkStatus) => void>();
  const stateListeners = new Set<(state: Network.NetworkState) => void>();
  let networkSubscription: RemovableSubscription | null = null;
  let appStateSubscription: RemovableSubscription | null = null;
  let attachingAppState = false;

  // Android occasionally skips the positive edge after Wi-Fi returns. Re-read the
  // native adapter while offline or uncertain and visible. Never poll the T3 server.
  let background = false;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let retryDelay = 2000;
  let retryGeneration = 0;
  function cancelRecovery() {
    retryGeneration++;
    if (retry !== null) clearTimeout(retry);
    retry = null;
    retryDelay = 2000;
  }
  function emitPath(state: Network.NetworkState) {
    for (const listener of Array.from(stateListeners)) {
      if (stateListeners.has(listener)) listener(state);
    }
  }
  function recoverOffline() {
    if (background || retry !== null || statusListeners.size === 0) return;
    const generation = retryGeneration;
    retry = setTimeout(() => {
      retry = null;
      retryDelay = Math.min(15000, retryDelay * 2);
      const read = startOrJoinRead();
      void read.promise.then(
        (state) => {
          if (generation !== retryGeneration || background || statusListeners.size === 0) return;
          if (state.isConnected !== true) {
            recoverOffline();
            return;
          }
          // A newer native event already broadcast its result to both streams.
          if (latestResolved?.order !== read.order || pendingForeground?.order === read.order)
            return;
          cancelRecovery();
          for (const listener of Array.from(statusListeners)) {
            if (statusListeners.has(listener)) listener("online");
          }
          emitPath(state);
        },
        () => {
          if (generation === retryGeneration) recoverOffline();
        },
      );
    }, retryDelay);
  }

  const needsAppStateSubscription = () => statusListeners.size > 0 || inFlight !== null;

  const clearInFlight = () => {
    if (inFlight === null) {
      return;
    }
    inFlight = null;
    syncAppStateSubscription();
  };

  const startOrJoinRead = (): PendingRead => {
    if (inFlight !== null) {
      return inFlight;
    }

    const readOrder = ++order;
    let raw: Promise<Network.NetworkState>;
    try {
      raw = adapter.getNetworkState();
    } catch (error) {
      // Use the same recovery path as rejected promises and timed-out native reads.
      raw = Promise.reject(error);
    }

    // A stalled native read must not block the shared connectivity service or a later wakeup.
    let complete!: (state: Network.NetworkState) => void;
    const promise = new Promise<Network.NetworkState>((resolve, reject) => {
      let done = false;
      const finish = () => {
        if (done) return false;
        done = true;
        clearTimeout(timer);
        if (inFlight?.order === readOrder) clearInFlight();
        return true;
      };
      complete = (state: Network.NetworkState) => {
        if (!finish()) return;
        if (latestResolved !== null && latestResolved.order > readOrder) {
          resolve(latestResolved.state);
          return;
        }
        latestResolved = { order: readOrder, state };
        if (state.isConnected !== true) recoverOffline();
        resolve(state);
      };
      const fail = (error: unknown) => {
        if (!finish()) return;
        if (latestResolved !== null && latestResolved.order > readOrder)
          resolve(latestResolved.state);
        else {
          // A cold start can fail before the first changes subscriber attaches.
          latestResolved = { order: readOrder, state: {} };
          recoverOffline();
          reject(error);
        }
      };
      const timer = setTimeout(() => fail(new Error("Network state read timed out")), 5000);
      void Promise.resolve(raw).then(complete, fail);
    });
    const pending: PendingRead = { order: readOrder, promise, complete };
    inFlight = pending;
    syncAppStateSubscription();
    return pending;
  };

  const readNetworkState = () => startOrJoinRead().promise;

  const syncNetworkSubscription = () => {
    const needed = statusListeners.size > 0 || stateListeners.size > 0;
    if (needed && networkSubscription === null) {
      const subscription = adapter.addNetworkStateListener((state) => {
        const eventOrder = ++order;
        latestResolved = { order: eventOrder, state };
        if (state.isConnected === true) cancelRecovery();
        else recoverOffline();
        pendingForeground = null;
        inFlight?.complete(state);
        const status = networkStatusFromState(state);
        for (const listener of Array.from(statusListeners)) {
          if (statusListeners.has(listener)) {
            listener(status);
          }
        }
        emitPath(state);
      });
      if (statusListeners.size === 0 && stateListeners.size === 0) {
        subscription.remove();
      } else {
        networkSubscription = subscription;
      }
    } else if (!needed && networkSubscription !== null) {
      const subscription = networkSubscription;
      networkSubscription = null;
      clearInFlight();
      subscription.remove();
    }
  };

  const syncAppStateSubscription = () => {
    if (attachingAppState) {
      return;
    }
    const needed = needsAppStateSubscription();
    if (needed && appStateSubscription === null) {
      attachingAppState = true;
      let subscription: RemovableSubscription;
      try {
        subscription = adapter.addAppStateListener((appState) => {
          if (appState === "background") {
            background = true;
            cancelRecovery();
            // Do not reuse a pre-background read after returning to the foreground.
            pendingForeground = null;
            clearInFlight();
            return;
          }
          if (appState !== "active" || statusListeners.size === 0) {
            return;
          }
          background = false;
          cancelRecovery();
          const read = startOrJoinRead();
          if (pendingForeground !== null && pendingForeground.order === read.order) {
            for (const listener of statusListeners) {
              pendingForeground.targets.add(listener);
            }
            return;
          }
          const broadcast: PendingForegroundBroadcast = {
            order: read.order,
            targets: new Set(statusListeners),
          };
          pendingForeground = broadcast;
          void read.promise
            .then((state) => {
              if (pendingForeground !== broadcast) {
                return;
              }
              pendingForeground = null;
              if (latestResolved !== null && latestResolved.order > read.order) {
                return;
              }
              if (state.isConnected === undefined) recoverOffline();
              // The path may have changed without an online/offline transition.
              emitPath(state);
              const status = networkStatusFromState(state);
              for (const listener of broadcast.targets) {
                if (statusListeners.has(listener)) {
                  listener(status);
                }
              }
            })
            .catch(() => {
              if (pendingForeground === broadcast) {
                pendingForeground = null;
                recoverOffline();
              }
            });
        });
      } finally {
        attachingAppState = false;
      }
      if (!needsAppStateSubscription()) {
        subscription.remove();
      } else {
        appStateSubscription = subscription;
      }
    } else if (!needed && appStateSubscription !== null) {
      const subscription = appStateSubscription;
      appStateSubscription = null;
      pendingForeground = null;
      subscription.remove();
    }
  };

  const subscribeStatus = (listener: (status: NetworkStatus) => void) => {
    if (statusListeners.size === 0) background = adapter.isBackground?.() ?? false;
    statusListeners.add(listener);
    if (latestResolved && latestResolved.state.isConnected !== true) recoverOffline();
    syncNetworkSubscription();
    syncAppStateSubscription();
    return () => {
      statusListeners.delete(listener);
      if (statusListeners.size === 0) {
        cancelRecovery();
        pendingForeground = null;
      }
      syncNetworkSubscription();
      syncAppStateSubscription();
    };
  };

  const subscribeState = (listener: (state: Network.NetworkState) => void) => {
    stateListeners.add(listener);
    syncNetworkSubscription();
    return () => {
      stateListeners.delete(listener);
      syncNetworkSubscription();
    };
  };

  const layerConnectivity = Connectivity.layer({
    status: Effect.tryPromise({
      try: readNetworkState,
      catch: () => undefined,
    }).pipe(
      Effect.match({
        onFailure: () => "unknown" as const,
        onSuccess: networkStatusFromState,
      }),
    ),
    changes: Stream.callback((queue) =>
      Effect.acquireRelease(
        Effect.sync(() =>
          subscribeStatus((status) => {
            Queue.offerUnsafe(queue, status);
          }),
        ),
        (unsubscribe) => Effect.sync(unsubscribe),
      ).pipe(Effect.asVoid),
    ),
  });

  /** Wake connections on network path changes; online/offline misses Wi-Fi-to-cellular moves. */
  const networkPathChanges: Stream.Stream<"network-changed"> = Stream.callback((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        let active = true;
        let previous: Network.NetworkStateType | undefined;
        let reachable: boolean | undefined;
        const record = (state: Network.NetworkState) => {
          if (state.isConnected === false) reachable = undefined;
          if (state.isConnected !== true) return;
          // Local hosts may still be reachable throughout an internet outage.
          // Wake the supervisor once on recovery and let its probe decide.
          const moved = previous !== undefined && state.type !== undefined && state.type !== previous;
          if (moved || (reachable === false && state.isInternetReachable === true)) {
            Queue.offerUnsafe(queue, "network-changed");
          }
          previous = state.type ?? previous;
          reachable = state.isInternetReachable ?? (moved ? undefined : reachable);
        };
        const unsubscribe = subscribeState(record);
        // Seed the current type: the listener reports only changes and would miss the first move.
        void readNetworkState()
          .then((state) => {
            if (active && previous === undefined && state.isConnected === true) {
              record(state);
            }
          })
          .catch(() => undefined);
        return () => {
          active = false;
          unsubscribe();
        };
      }),
      (close) => Effect.sync(close),
    ).pipe(Effect.asVoid),
  );

  return {
    layerConnectivity,
    networkPathChanges,
    readNetworkState,
  };
}
