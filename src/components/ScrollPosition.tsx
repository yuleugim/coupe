import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { getPanelRecipeId } from "../lib/recipePanel";
import { pageWasReopened, readScrollPositions, saveScrollPositions } from "../lib/scrollPositions";

// Opens each page at its top, and goes back to where a page was left. The browser
// can't do this itself, because it scrolls before the page has loaded its content.
export function ScrollPosition() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef<Record<string, number> | null>(null);
  positions.current ??= readScrollPositions();
  const isFirstPage = useRef(true);
  const key = `${location.pathname} ${location.key}`;

  useLayoutEffect(() => {
    window.history.scrollRestoration = "manual";
    const save = () => saveScrollPositions(positions.current!);
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, []);

  useLayoutEffect(() => {
    const saved = positions.current!;
    const canRestore = isFirstPage.current ? pageWasReopened() : navigationType === "POP";
    isFirstPage.current = false;

    // Where the page still has to scroll to, once it is long enough.
    let target: number | null = null;
    if (canRestore) {
      target = saved[key] ?? 0;
    } else if (getPanelRecipeId(location.state)) {
      // The recipe panel opens over the page, which stays where it is.
      saved[key] = window.scrollY;
    } else {
      target = 0;
    }

    function scrollToTarget() {
      if (target === null) return;
      window.scrollTo(0, target);
      if (Math.abs(window.scrollY - target) <= 1) {
        saved[key] = target;
        target = null;
      }
    }
    function stopScrolling() {
      target = null;
    }
    function remember() {
      if (target === null) saved[key] = window.scrollY;
    }

    scrollToTarget();
    const observer = new ResizeObserver(scrollToTarget);
    observer.observe(document.body);
    const userActions = ["wheel", "touchstart", "pointerdown", "keydown"];
    userActions.forEach((name) => window.addEventListener(name, stopScrolling, { passive: true }));
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      observer.disconnect();
      userActions.forEach((name) => window.removeEventListener(name, stopScrolling));
      window.removeEventListener("scroll", remember);
    };
    // Only a new place in the history moves the page.
  }, [key]);

  return null;
}
