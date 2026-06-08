const SESSION_KEY = "matrix-sample-session";
const CRYPTO_ACCOUNT_KEY = "matrix-sample-crypto-account";

export type MatrixSession = {
  accessToken: string;
  userId: string;
  deviceId: string;
  homeserverUrl: string;
};

export function cryptoAccountKey(session: MatrixSession): string {
  return `${session.userId}:${session.deviceId}`;
}

export function saveSession(session: MatrixSession): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function loadSession(): MatrixSession | null {
  if (typeof window === "undefined") {
    return null;
  }

  const raw = window.localStorage.getItem(SESSION_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as MatrixSession;
  } catch {
    window.localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export function clearSession(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(SESSION_KEY);
  window.localStorage.removeItem(CRYPTO_ACCOUNT_KEY);
}

export function loadCryptoAccountKey(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window.localStorage.getItem(CRYPTO_ACCOUNT_KEY);
}

export function saveCryptoAccountKey(accountKey: string): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(CRYPTO_ACCOUNT_KEY, accountKey);
}

/** SSO 再ログインなどで device ID が変わった場合、古い crypto ストアを消す必要がある。 */
export function needsCryptoStoreReset(session: MatrixSession): boolean {
  const bound = loadCryptoAccountKey();
  if (!bound) {
    return false;
  }
  return bound !== cryptoAccountKey(session);
}
