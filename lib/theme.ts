export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "matrix-sample-theme";
export const THEME_COOKIE_KEY = THEME_STORAGE_KEY;

export function parseTheme(value: string | null | undefined): Theme | null {
  if (value === "light" || value === "dark") {
    return value;
  }
  return null;
}

export function loadStoredTheme(): Theme | null {
  if (typeof window === "undefined") {
    return null;
  }
  return parseTheme(localStorage.getItem(THEME_STORAGE_KEY));
}

export function saveTheme(theme: Theme): void {
  if (typeof window === "undefined") {
    return;
  }
  localStorage.setItem(THEME_STORAGE_KEY, theme);
  document.cookie = `${THEME_COOKIE_KEY}=${theme}; path=/; max-age=31536000; SameSite=Lax`;
}

export function getSystemTheme(): Theme {
  if (typeof window === "undefined") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function resolveTheme(theme: Theme | null): Theme {
  return theme ?? getSystemTheme();
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
}
