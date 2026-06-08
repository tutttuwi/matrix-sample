"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ClientEvent,
  type MatrixClient,
  SyncState,
} from "matrix-js-sdk";
import { getSsoLoginUrl, exchangeLoginToken } from "@/lib/matrix/auth";
import {
  createMatrixClient,
  sessionFromLogin,
  startMatrixClient,
  stopMatrixClient,
} from "@/lib/matrix/client";
import { initMatrixCrypto } from "@/lib/matrix/crypto";
import { setupDmAutoJoin } from "@/lib/matrix/rooms";
import { saveMatrixReturnTo } from "@/lib/matrix/return-to";
import {
  clearSession,
  cryptoAccountKey,
  loadSession,
  needsCryptoStoreReset,
  saveCryptoAccountKey,
  saveSession,
  type MatrixSession,
} from "@/lib/matrix/session";

type MatrixContextValue = {
  client: MatrixClient | null;
  session: MatrixSession | null;
  isAuthenticated: boolean;
  isReady: boolean;
  isSyncing: boolean;
  isCryptoReady: boolean;
  userId: string | null;
  displayName: string | null;
  login: (returnTo?: string) => Promise<void>;
  completeLogin: (loginToken: string) => Promise<void>;
  logout: () => Promise<void>;
};

const MatrixContext = createContext<MatrixContextValue | null>(null);

export function MatrixProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<MatrixSession | null>(null);
  const [client, setClient] = useState<MatrixClient | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCryptoReady, setIsCryptoReady] = useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const clientRef = useRef<MatrixClient | null>(null);
  const dmAutoJoinCleanupRef = useRef<(() => void) | null>(null);

  const teardownClient = useCallback(() => {
    dmAutoJoinCleanupRef.current?.();
    dmAutoJoinCleanupRef.current = null;
    if (clientRef.current) {
      stopMatrixClient(clientRef.current);
      clientRef.current = null;
    }
    setClient(null);
    setIsSyncing(false);
    setIsCryptoReady(false);
    setDisplayName(null);
  }, []);

  const bootstrapClient = useCallback(
    async (nextSession: MatrixSession) => {
      teardownClient();

      const nextClient = createMatrixClient(nextSession);
      clientRef.current = nextClient;
      setClient(nextClient);
      setSession(nextSession);
      setIsSyncing(true);
      setIsCryptoReady(false);

      try {
        await initMatrixCrypto(nextClient, {
          forceReset: needsCryptoStoreReset(nextSession),
        });
        saveCryptoAccountKey(cryptoAccountKey(nextSession));
        setIsCryptoReady(true);
      } catch (error) {
        console.error("Failed to initialize Matrix E2E crypto", error);
        throw error;
      }

      const onSync = (state: SyncState) => {
        if (state === SyncState.Prepared || state === SyncState.Syncing) {
          setIsSyncing(false);
          setIsReady(true);
        }
      };

      nextClient.on(ClientEvent.Sync, onSync);

      startMatrixClient(nextClient);
      dmAutoJoinCleanupRef.current = setupDmAutoJoin(nextClient);

      try {
        const profile = await nextClient.getProfileInfo(nextSession.userId);
        setDisplayName(profile.displayname ?? nextSession.userId);
      } catch {
        setDisplayName(nextSession.userId);
      }
    },
    [teardownClient],
  );

  useEffect(() => {
    const stored = loadSession();
    let cancelled = false;

    const timer = window.setTimeout(() => {
      if (cancelled) {
        return;
      }
      if (stored) {
        void bootstrapClient(stored);
      } else {
        setIsReady(true);
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      teardownClient();
    };
  }, [bootstrapClient, teardownClient]);

  const login = useCallback(async (returnTo = "/chat") => {
    saveMatrixReturnTo(returnTo);
    const url = await getSsoLoginUrl();
    window.location.href = url;
  }, []);

  const completeLogin = useCallback(
    async (loginToken: string) => {
      const response = await exchangeLoginToken(loginToken);
      const nextSession = sessionFromLogin(response);
      saveSession(nextSession);
      await bootstrapClient(nextSession);
    },
    [bootstrapClient],
  );

  const logout = useCallback(async () => {
    const currentClient = clientRef.current;
    if (currentClient) {
      stopMatrixClient(currentClient);
      try {
        await currentClient.clearStores();
      } catch (error) {
        console.warn("Failed to clear Matrix stores on logout", error);
      }
      clientRef.current = null;
      setClient(null);
      setIsSyncing(false);
      setIsCryptoReady(false);
      setDisplayName(null);
      dmAutoJoinCleanupRef.current?.();
      dmAutoJoinCleanupRef.current = null;
    }
    clearSession();
    setSession(null);
    setIsReady(true);
  }, []);

  const value = useMemo<MatrixContextValue>(
    () => ({
      client,
      session,
      isAuthenticated: Boolean(session && client),
      isReady,
      isSyncing,
      isCryptoReady,
      userId: session?.userId ?? null,
      displayName,
      login,
      completeLogin,
      logout,
    }),
    [
      client,
      session,
      isReady,
      isSyncing,
      isCryptoReady,
      displayName,
      login,
      completeLogin,
      logout,
    ],
  );

  return (
    <MatrixContext.Provider value={value}>{children}</MatrixContext.Provider>
  );
}

export function useMatrix(): MatrixContextValue {
  const context = useContext(MatrixContext);
  if (!context) {
    throw new Error("useMatrix must be used within MatrixProvider");
  }
  return context;
}
