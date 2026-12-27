import { Link } from "react-router";
import { CREDITS, weatherWords } from "../../shared/weather.ts";
import { useDevice } from "../lib/devicePlace.ts";
import { useDaysWeather, useTodayWords, useWeather, useWeatherPlace } from "../lib/weather.ts";
import { placeWords, shortPlace, wasThere } from "../weather/deviceWords.ts";

/** "44° and raining. Until 6 PM, 0.4 in more", or nothing. It says where on a device with its own
    weather. A tap opens the page about it. */
export function WeatherWords() {
  const weather = useWeather();
  const today = useTodayWords();
  const place = useWeatherPlace();
  const device = useDevice();
  const before = wasThere(place, device);
  return (
    weather && (
      <p className="today-weather">
        <Link to="/weather">
          {weatherWords(weather)}
          {shortPlace(place, device)}
          {today && `. ${today}`}
        </Link>
        {before && <small>{before}</small>}
      </p>
    )
  );
}

/**
 * Open-Meteo asks for this on a page that shows its weather. On a device with its own weather
 * it also says where, because the marks on the days don't.
 */
export function WeatherCredit() {
  const now = useWeather();
  const days = useDaysWeather();
  const place = useWeatherPlace();
  const device = useDevice();
  return (
    (now || days.size > 0) && (
      <p className="today-credit">
        {device.on && place && <span className="muted">{placeWords(place, device)}. </span>}
        <a href={CREDITS.weather.url} target="_blank" rel="noreferrer">
          {CREDITS.weather.text}
        </a>
      </p>
    )
  );
}
