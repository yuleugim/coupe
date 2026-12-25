// The files this page was opened with. Their names change with their content, so
// a new version of Coupe has other names.
const ownFiles = [
  ...document.querySelectorAll('script[src^="/assets/"], link[href^="/assets/"]'),
].map((element) => element.getAttribute("src") ?? element.getAttribute("href")!);

export async function hasNewVersion(files = ownFiles): Promise<boolean> {
  if (files.length === 0) return false;
  try {
    const response = await fetch("/", { cache: "no-store" });
    if (!response.ok) return false;
    const page = await response.text();
    return files.some((file) => !page.includes(file));
  } catch {
    return false;
  }
}

const reloadedKey = "coupe-reloaded";
const reloadAgainAfter = 60_000;

// A page that was open during an update can ask for a part that is gone. Loading
// it again gets the new version. Not over and over, in case that doesn't help.
export function reloadWhenPartIsGone(reload = () => window.location.reload()): () => void {
  const handle = () => {
    try {
      const last = Number(sessionStorage.getItem(reloadedKey));
      if (Date.now() - last < reloadAgainAfter) return;
      sessionStorage.setItem(reloadedKey, String(Date.now()));
    } catch {
      return;
    }
    reload();
  };
  window.addEventListener("vite:preloadError", handle);
  return () => window.removeEventListener("vite:preloadError", handle);
}
