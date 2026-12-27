// The radar on the weather page, in words both sides use. server/radar.ts asks for it. An answer
// has no coordinates: the map is lines in a picture's own pixels.

export interface RadarPicture {
  /** Says nothing about the place or the time. */
  id: string;
  /** When the radar saw this. */
  at: string;
}
export type Radar =
  /** The service covers the United States. */
  | { state: "elsewhere" }
  /** Cody couldn't ask, or every picture is too old. */
  | { state: "missing" }
  | {
      state: "here";
      /** The oldest first. */
      pictures: RadarPicture[];
      /** SVG paths, in a square of `RADAR_SIZE`. */
      map: { land: string; lakes: string; borders: string };
      /** The place, in whole percents of the picture. That is about five miles. */
      dot: { x: number; y: number };
    };

/** Each picture is a square this many pixels wide. */
export const RADAR_SIZE = 800;
/** From this age on, the page says how old the newest picture is. */
export const RADAR_OLD_MS = 25 * 60_000;
/** An older picture says nothing about now. */
export const RADAR_GONE_MS = 3 * 60 * 60_000;

/** The pictures that still count. */
export const radarInTime = (radar: Radar, when: number): Radar => {
  if (radar.state !== "here") return radar;
  const pictures = radar.pictures.filter((p) => when - Date.parse(p.at) < RADAR_GONE_MS);
  return pictures.length ? { ...radar, pictures } : { state: "missing" };
};
