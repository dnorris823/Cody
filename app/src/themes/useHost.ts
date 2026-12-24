import { useEffect, useState } from "react";

/**
 * The element matching `selector`, followed as the app renders. The shell can
 * mount after the theme does and remount when the session changes, and a
 * page's header comes and goes with the page.
 */
export function useHost(selector: string): Element | null {
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => {
    const find = () => setHost(document.querySelector(selector));
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.getElementById("root") ?? document.body, {
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [selector]);
  return host;
}
