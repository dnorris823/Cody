import { useEffect } from "react";

// The one touch the app asks for by name. The engine plays it, so this only
// passes the word on. Everything else is in black-mesa-v2/, loaded when needed.

export const CASCADE_EVENT = "cody:black-mesa-cascade";

/** The rare surprise: the test goes wrong, the power drops, the lights come back. */
export function ResonanceCascade() {
  useEffect(() => {
    window.dispatchEvent(new Event(CASCADE_EVENT));
  }, []);
  return null;
}
