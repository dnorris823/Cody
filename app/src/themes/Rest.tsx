import { useLook } from "./LookProvider.tsx";

/** The theme's picture for a list with nothing left on it, or nothing. The page's words go under it. */
export function Rest() {
  const { touches, mode, theme } = useLook();
  return touches.Rest ? <touches.Rest theme={theme} mode={mode} /> : null;
}
