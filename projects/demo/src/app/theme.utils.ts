/** Modo claro y oscuro: cambia el tema de PrimeNG, que angular.json compila en un fichero para cada uno. */

const DARK_MODE_STORAGE_KEY = "widget-generator.dark-mode";
const THEME_LINK_ID = "app-theme";

/** True si la última vez se dejó puesto el modo oscuro. */
export function loadDarkMode(): boolean {
  try {
    return localStorage.getItem(DARK_MODE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveDarkMode(isDark: boolean): void {
  try {
    localStorage.setItem(DARK_MODE_STORAGE_KEY, String(isDark));
  } catch {
    /* sin localStorage: no se recuerda */
  }
}

/** Pone el tema. Va el primero del <head>, para que los estilos de la aplicación manden sobre los suyos. */
export function applyTheme(isDark: boolean): void {
  let link = document.getElementById(THEME_LINK_ID) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.id = THEME_LINK_ID;
    link.rel = "stylesheet";
    document.head.prepend(link);
  }
  link.href = isDark ? "theme-dark.css" : "theme-light.css";
  document.documentElement.classList.toggle("app-dark", isDark);
}
