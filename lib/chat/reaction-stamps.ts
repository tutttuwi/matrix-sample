const STORAGE_KEY = "matrix-sample:reaction-stamps";

export const DEFAULT_REACTION_STAMPS = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🙏",
  "👏",
  "🎉",
] as const;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function getReactionStamps(): string[] {
  if (!isBrowser()) {
    return [...DEFAULT_REACTION_STAMPS];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [...DEFAULT_REACTION_STAMPS];
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_REACTION_STAMPS];
    }

    const stamps = parsed.filter(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0,
    );

    return stamps.length > 0 ? stamps : [...DEFAULT_REACTION_STAMPS];
  } catch {
    return [...DEFAULT_REACTION_STAMPS];
  }
}

export function saveReactionStamps(stamps: string[]): void {
  if (!isBrowser()) {
    return;
  }

  const unique = Array.from(
    new Set(stamps.map((stamp) => stamp.trim()).filter(Boolean)),
  );
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
}

export function addReactionStamp(stamp: string): string[] {
  const trimmed = stamp.trim();
  if (!trimmed) {
    return getReactionStamps();
  }

  const next = [...getReactionStamps(), trimmed];
  saveReactionStamps(next);
  return next;
}

export function removeReactionStamp(stamp: string): string[] {
  const next = getReactionStamps().filter((value) => value !== stamp);
  saveReactionStamps(next);
  return next;
}

export function resetReactionStamps(): string[] {
  const next = [...DEFAULT_REACTION_STAMPS];
  saveReactionStamps(next);
  return next;
}
