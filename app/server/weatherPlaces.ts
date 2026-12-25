// The mountains and the tide stations a family picked for the weather page. They say where a
// family goes, so they live in the database and nowhere else.

import type { PlaceKind } from "../shared/forecast.ts";
import { MOST_PLACES } from "../shared/forecast.ts";
import { guardWrite } from "../shared/neverStore.ts";
import { rounded } from "../shared/weather.ts";
import { type Db, transaction } from "./db.ts";
import { type Actor, NotFoundError, recordChange } from "./repo.ts";

export interface SavedPlace {
  id: number;
  kind: PlaceKind;
  name: string;
  region: string | null;
  latitude: number;
  longitude: number;
  /** Feet. */
  elevation: number | null;
  /** The number NOAA gives a tide station. */
  station: string | null;
  zone: string;
}

export class PlaceError extends Error {
  override name = "PlaceError";
}

const COLUMNS = "id, kind, name, region, latitude, longitude, elevation, station, zone";

export const listPlaces = (db: Db): SavedPlace[] =>
  db
    .prepare(`SELECT ${COLUMNS} FROM weather_places ORDER BY kind, id`)
    .all()
    .map((row) => ({ ...row }) as unknown as SavedPlace);

export function addPlace(db: Db, actor: Actor, place: Omit<SavedPlace, "id">): void {
  guardWrite(place.name, place.region ?? "", place.station ?? "", place.zone);
  transaction(db, () => {
    const all = listPlaces(db);
    const [latitude, longitude] = [rounded(place.latitude), rounded(place.longitude)];
    const same = all.some((p) =>
      place.station
        ? p.station === place.station
        : p.name === place.name && p.latitude === latitude && p.longitude === longitude,
    );
    if (same) throw new PlaceError(`${place.name} is on the page already.`);
    if (all.length >= MOST_PLACES) {
      throw new PlaceError(`The page has room for ${MOST_PLACES} places. Remove one first.`);
    }
    db.prepare(
      `INSERT INTO weather_places (kind, name, region, latitude, longitude, elevation, station, zone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      place.kind,
      place.name,
      place.region,
      latitude,
      longitude,
      place.elevation,
      place.station,
      place.zone,
    );
    recordChange(db, actor, {
      entity: "setting",
      entityId: null,
      action: "update",
      summary: `Added to the weather page: ${place.name}`,
    });
  });
}

export function removePlace(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const place = listPlaces(db).find((p) => p.id === id);
    if (!place) throw new NotFoundError("That place isn't on the weather page.");
    db.prepare("DELETE FROM weather_places WHERE id = ?").run(id);
    recordChange(db, actor, {
      entity: "setting",
      entityId: null,
      action: "update",
      summary: `Taken off the weather page: ${place.name}`,
    });
  });
}
