import { useLook } from "./LookProvider.tsx";
import type { PrintName } from "./touches.ts";

/** The theme's small picture for an empty list, or nothing in a theme without them. */
export function SmallPrint({ name, n }: { name: PrintName; n?: number }) {
  const { touches, theme, mode } = useLook();
  const { Print } = touches;
  return Print ? (
    <Print theme={theme} mode={mode} name={name} {...(n !== undefined && { n })} />
  ) : null;
}

/** The theme's picture in a page's header. The theme knows which page it is. */
export function HeadPrint() {
  const { touches, theme, mode } = useLook();
  const { HeadPrint: Print } = touches;
  return Print ? <Print theme={theme} mode={mode} /> : null;
}
