// What the app says about the weather of a device that has its own place.

import { clockOf } from "../../shared/forecast.ts";
import { nearWords } from "../../shared/weather.ts";
import type { Device, Trouble } from "../lib/devicePlace.ts";
import type { WeatherPlace } from "../lib/weather.ts";

/** "2:10 PM", or "2:10 PM yesterday". The device's own clock. */
function timeOf(at: number): string {
  const clock = clockOf(new Date(at).toISOString(), undefined);
  const today = new Date().toDateString() === new Date(at).toDateString();
  return today ? clock : `${clock} yesterday`;
}

/** The town with its state, and what it has to do with this device. */
export function placeWords(place: WeatherPlace, device: Device): string {
  const near = place.device;
  if (!near) return place.town ? `In ${place.town}, the family's town` : "";
  const town = [near.name, near.region].filter(Boolean).join(", ");
  const was = device.old && device.at !== null ? `was at ${timeOf(device.at)}` : null;
  if (!near.name) return was ? `Where this device ${was}` : "Near this device";
  return `In ${town}, where this device ${was ?? "is"}`;
}

/** To follow "44° and raining". Empty for a device that follows the family's town. */
export function shortPlace(place: WeatherPlace | null, device: Device): string {
  if (!device.on || !place) return "";
  if (!place.device) return place.town ? ` in ${place.town.split(",")[0]}` : "";
  return ` ${nearWords(place.device)}`;
}
/** A line of its own under that, once the place is old. */
export const wasThere = (place: WeatherPlace | null, device: Device): string =>
  place?.device && device.old && device.at !== null
    ? `You were there at ${timeOf(device.at)}.`
    : "";

/** For the setting, where the label says already that it is about this device. */
export function settingWords(place: WeatherPlace, device: Device): string {
  const { name, region } = place.device ?? { name: null, region: null };
  const town = name ? `In ${[name, region].filter(Boolean).join(", ")}` : "Near this device";
  return device.old && device.at !== null ? `${town}, at ${timeOf(device.at)}` : town;
}

/** Why Cody doesn't know where the device is, and what to do. `button` is the one to tap. */
export function troubleWords(trouble: Trouble, button: string): string {
  const tap = `tap "${button}"`;
  if (trouble === "denied") {
    return `This device doesn't let Cody see its location. Allow it in the browser's settings, then ${tap}.`;
  }
  if (trouble === "ask") return `The browser has to ask you again, so ${tap}.`;
  if (trouble === "slow") return `This device didn't answer in 10 seconds. Try again: ${tap}.`;
  if (trouble === "lost") {
    return `This device can't tell where it is. Check that its location is on, then ${tap}.`;
  }
  return "This browser can't tell Cody where it is. The family's town works everywhere.";
}
