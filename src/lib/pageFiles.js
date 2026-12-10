// Every page is its own file, and the file names change with a new deploy. A tab opened before a deploy can ask for a file that is gone.
const RELOADED_KEY = "rupai.pageFileReload";
const RELOAD_GAP_MS = 60 * 1000;

// The browsers word it differently: Chrome and Edge, Firefox, Safari, then Vite for a page's CSS.
const MISSING_FILE = /dynamically imported module|importing a module script failed|unable to preload css/i;

export const isMissingPageFile = (error) => MISSING_FILE.test(error?.message || "");

// True only once a minute per tab, so a file that stays missing cannot reload the page for ever.
function mayReload() {
  if (!navigator.onLine) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY)) || 0;
    if (Date.now() - last < RELOAD_GAP_MS) return false;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

// For the page being opened only, never the background loading: that must not reload a form someone is filling in.
export async function loadPage(load) {
  try {
    return await load();
  } catch (error) {
    if (!isMissingPageFile(error) || !mayReload()) throw error;
    window.location.reload();
    return new Promise(() => {}); // nothing more to show: the browser is reloading
  }
}
