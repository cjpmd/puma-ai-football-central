
import { logger } from '@/lib/logger';
import { format } from 'date-fns';
import { forecastInReach } from '@/lib/phone-rules';
import { supabase } from '@/integrations/supabase/client';

interface WeatherData {
  temp: number;
  description: string;
  icon: string;
  humidity: number;
  windSpeed: number;
  feels_like: number;
}

export class WeatherService {
  static async getCurrentWeather(lat: number, lng: number): Promise<WeatherData | null> {
    try {
      const { data, error } = await supabase.functions.invoke('weather-data', {
        body: { lat, lng }
      });

      if (error) {
        logger.error('Weather API error:', error);
        return null;
      }

      return data;
    } catch (error) {
      logger.error('Error fetching weather data:', error);
      return null;
    }
  }

  /** The forecast for an event, or null when it is over, more than five days off, or nothing came back. */
  static async getWeatherForecast(lat: number, lng: number, date: string, startTime?: string | null): Promise<WeatherData | null> {
    if (!forecastInReach(date, format(new Date(), 'yyyy-MM-dd'))) return null;
    const { data, error } = await supabase.functions.invoke('weather-data', {
      body: { lat, lng, eventDate: new Date(`${date}T${startTime || '12:00'}`).toISOString() }
    });
    if (error || !data || data.error) {
      logger.error('Weather forecast failed:', error ?? data?.error);
      return null;
    }
    return data;
  }
}
