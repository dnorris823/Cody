import { Link } from "react-router";
import { CREDITS, weatherWords } from "../../shared/weather.ts";
import { useDaysWeather, useWeather } from "../lib/weather.ts";

/** "44° and raining", or nothing. A tap opens the page about it. */
export function WeatherWords() {
  const weather = useWeather();
  return (
    weather && (
      <p className="today-weather">
        <Link to="/weather">{weatherWords(weather)}</Link>
      </p>
    )
  );
}

/** Open-Meteo asks for this on a page that shows its weather. */
export function WeatherCredit() {
  const now = useWeather();
  const days = useDaysWeather();
  return (
    (now || days.size > 0) && (
      <p className="today-credit">
        <a href={CREDITS.weather.url} target="_blank" rel="noreferrer">
          {CREDITS.weather.text}
        </a>
      </p>
    )
  );
}
