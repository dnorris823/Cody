import { CREDITS, weatherWords } from "../../shared/weather.ts";
import { useWeather } from "../lib/weather.ts";

/** "44° and raining", or nothing. */
export function WeatherWords() {
  const weather = useWeather();
  return weather && <p className="today-weather">{weatherWords(weather)}</p>;
}

/** Open-Meteo asks for this on a page that shows its weather. */
export function WeatherCredit() {
  return (
    useWeather() && (
      <p className="today-credit">
        <a href={CREDITS.weather.url} target="_blank" rel="noreferrer">
          {CREDITS.weather.text}
        </a>
      </p>
    )
  );
}
