const RETURN_TO_KEY = "matrix-sample-return-to";

export function saveMatrixReturnTo(path: string): void {
  sessionStorage.setItem(RETURN_TO_KEY, path);
}

export function consumeMatrixReturnTo(fallback = "/chat"): string {
  const value = sessionStorage.getItem(RETURN_TO_KEY);
  sessionStorage.removeItem(RETURN_TO_KEY);
  return value && value.startsWith("/") ? value : fallback;
}
