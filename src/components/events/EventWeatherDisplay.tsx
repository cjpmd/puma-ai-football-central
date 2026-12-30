import React, { useEffect, useState } from 'react';
import { Thermometer, Wind, Droplets } from 'lucide-react';
import { WeatherService } from '@/services/weatherService';

interface WeatherData {
  temp: number;
  description: string;
  icon: string;
  humidity: number;
  windSpeed: number;
  feels_like?: number;
}

interface EventWeatherDisplayProps {
  lat?: number | null;
  lng?: number | null;
  eventDate: string;
  startTime?: string | null | undefined;
}

export const EventWeatherDisplay: React.FC<EventWeatherDisplayProps> = ({
  lat,
  lng,
  eventDate,
  startTime
}) => {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!lat || !lng) return;
    let gone = false;
    setLoading(true);
    WeatherService.getWeatherForecast(lat, lng, eventDate, startTime)
      .catch(() => null)
      .then((found) => {
        if (gone) return;
        setWeather(found);
        setLoading(false);
      });
    return () => { gone = true; };
  }, [lat, lng, eventDate, startTime]);

  if (!lat || !lng) return null;
  
  if (loading) {
    return (
      <div className="flex items-center gap-3 p-3 bg-primary/10 dark:bg-primary/15 rounded-lg">
        <span className="text-xs text-muted-foreground">Loading weather...</span>
      </div>
    );
  }

  if (!weather) return null;

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <img 
        src={`https://openweathermap.org/img/wn/${weather.icon}.png`}
        alt={weather.description}
        className="w-6 h-6 -ml-1"
      />
      <span className="font-medium text-foreground">{Math.round(weather.temp)}°C</span>
      <span className="capitalize">{weather.description}</span>
      <span className="text-xs">•</span>
      <Wind className="h-3 w-3" />
      <span>{Math.round(weather.windSpeed)} m/s</span>
    </div>
  );
};
