const THEME_STORAGE_KEY = 'digital-pill-theme';
const DEFAULT_THEME = 'light';

export function getStoredTheme() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  return savedTheme === 'dark' ? 'dark' : DEFAULT_THEME;
}

export function applyTheme(theme) {
  const root = document.documentElement;
  const resolvedTheme = theme === 'dark' ? 'dark' : DEFAULT_THEME;

  root.dataset.theme = resolvedTheme;
  root.classList.toggle('theme-dark', resolvedTheme === 'dark');
}

export function initializeTheme() {
  applyTheme(getStoredTheme());
}

export function setTheme(theme) {
  const resolvedTheme = theme === 'dark' ? 'dark' : DEFAULT_THEME;
  localStorage.setItem(THEME_STORAGE_KEY, resolvedTheme);
  applyTheme(resolvedTheme);
  window.dispatchEvent(new CustomEvent('themechange', { detail: resolvedTheme }));
}

export function toggleTheme() {
  const nextTheme = getStoredTheme() === 'dark' ? 'light' : 'dark';
  setTheme(nextTheme);
  return nextTheme;
}
