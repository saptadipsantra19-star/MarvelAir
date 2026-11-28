import React, { useState } from 'react';
import {
  Wind,
  Droplets,
  Sun,
  Eye,
  Compass,
  AlertTriangle,
  Info,
  Clock,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  Gauge,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { EnvironmentSnapshot, LifestylePreferences, NavSection } from '../types';
import { getAqiTone } from '../utils/api';
import { LeafBranchCorner, ResilientImage } from './BotanicalAccents';

interface HomeDashboardProps {
  env: EnvironmentSnapshot | null;
  loading: boolean;
  error: string | null;
  lifestyle: LifestylePreferences;
  onRefresh: () => void;
  onNavigate: (section: NavSection) => void;
}

export function HomeDashboard({
  env,
  loading,
  error,
  lifestyle,
  onRefresh,
  onNavigate,
}: HomeDashboardProps) {
  const [expandedPollutant, setExpandedPollutant] = useState<string | null>(null);

  if (loading && !env) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-64 rounded-3xl bg-[#ECEEE5] dark:bg-[#1B2620]" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="h-36 rounded-2xl bg-[#ECEEE5] dark:bg-[#1B2620]" />
          <div className="h-36 rounded-2xl bg-[#ECEEE5] dark:bg-[#1B2620]" />
          <div className="h-36 rounded-2xl bg-[#ECEEE5] dark:bg-[#1B2620]" />
        </div>
        <div className="h-72 rounded-3xl bg-[#ECEEE5] dark:bg-[#1B2620]" />
      </div>
    );
  }

  if (error && !env) {
    return (
      <div className="organic-card rounded-3xl p-8 text-center max-w-lg mx-auto my-12">
        <h2 className="font-display text-2xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-2">
          Could not load local readings
        </h2>
        <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mb-5">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#23533A] text-white dark:bg-[#68B388] dark:text-[#111814] font-medium text-sm inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Try Again</span>
        </button>
      </div>
    );
  }

  if (!env) return null;

  const { airQuality, weather, alerts, location } = env;
  const tone = getAqiTone(airQuality.aqi);
  const aboveUserThreshold = airQuality.aqi >= lifestyle.alertThresholdAqi;

  const chartData = airQuality.hourlyForecast.slice(0, 18).map((pt) => ({
    label: pt.label,
    aqi: pt.aqi,
    pm25: pt.pm25,
  }));

  return (
    <div className="space-y-7">
      {/* Hero Split: Live AQI Primary Anchor + Current Weather */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Dominant AQI Showcase Card */}
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden organic-card flex flex-col justify-between min-h-[280px]">
          <ResilientImage
            src="/src/assets/images/hero_botanical_canopy_1795876817714.jpg"
            alt="Sunlit botanical eucalyptus leaves"
            className="absolute inset-0 w-full h-full object-cover opacity-28 dark:opacity-18"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#FAF9F5]/92 via-[#FAF9F5]/82 to-[#EAF2EC]/78 dark:from-[#16211B]/95 dark:via-[#18241E]/88 dark:to-[#132019]/82" />

          <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-between h-full gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] flex flex-wrap items-center gap-2">
                  <span>{location.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Updated{' '}
                    {new Date(env.observedAt).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mt-1">
                  {airQuality.category}
                </h1>
              </div>

              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/85 dark:bg-[#202D26]/90 border border-[#DCE0D3] dark:border-[#2E4036] text-xs font-medium text-[#2A3B31] dark:text-[#DDE7E0] hover:border-[#23533A] dark:hover:border-[#68B388] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {/* Big AQI Numeral + Summary */}
            <div className="flex flex-col sm:flex-row sm:items-end gap-6">
              <div className="flex items-baseline gap-4">
                <div className={`font-mono text-6xl sm:text-7xl font-semibold tracking-tight tabular-nums leading-none ${tone.textClass}`}>
                  {airQuality.aqi}
                </div>
                <div className="space-y-0.5">
                  <div className={`text-sm font-semibold ${tone.textClass}`}>
                    US AQI · {tone.label}
                  </div>
                  <div className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] font-mono tabular-nums">
                    Universal Index {airQuality.uaqi}/100
                  </div>
                  <div className="text-xs text-[#4D5E53] dark:text-[#A6B8AC]">
                    Primary factor: <strong className="font-semibold text-[#1A241E] dark:text-[#F1F4EC]">{airQuality.dominantPollutant.toUpperCase()}</strong>
                  </div>
                </div>
              </div>

              <div className="sm:ml-auto flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <span>Ask Advisor</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('routine')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/90 dark:bg-[#202D26] border border-[#DCE0D3] dark:border-[#31443A] text-xs font-semibold text-[#1A241E] dark:text-[#F1F4EC] hover:border-[#23533A] dark:hover:border-[#68B388] transition-colors whitespace-nowrap"
                >
                  Plan My Day
                </button>
              </div>
            </div>

            {/* Daily Summary Strip */}
            <div className="pt-4 border-t border-[#DCE0D3]/80 dark:border-[#2B3B32] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-[#2E3F35] dark:text-[#D5E1D9] leading-relaxed max-w-xl">
                {airQuality.healthRecommendations.generalPopulation}
              </p>
              <div className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] flex items-center gap-1.5 shrink-0">
                <Clock className="w-3.5 h-3.5 text-[#23533A] dark:text-[#68B388]" />
                <span>Cleanest window: <strong className="text-[#1A241E] dark:text-[#F1F4EC] font-medium">{airQuality.bestOutdoorWindow}</strong></span>
              </div>
            </div>
          </div>
        </div>

        {/* Weather Overview Card */}
        <div className="lg:col-span-5 relative organic-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between overflow-hidden">
          <LeafBranchCorner className="absolute -bottom-3 -right-3 w-40 h-28 opacity-75" />

          <div className="relative z-10">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC]">Local Weather</p>
                <h2 className="font-display text-2xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                  {weather.condition}
                </h2>
              </div>
              <div className="text-right">
                <div className="font-mono text-4xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] tabular-nums">
                  {Math.round(weather.temperatureC)}°C
                </div>
                <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] font-mono tabular-nums">
                  Feels {Math.round(weather.feelsLikeC)}° · H {weather.highC}° / L {weather.lowC}°
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-5 gap-y-4 pt-4 border-t border-[#ECEEE5] dark:border-[#26352C]">
              <WeatherStat icon={<Droplets className="w-4 h-4" />} label="Humidity" value={`${weather.humidity}%`} />
              <WeatherStat icon={<Wind className="w-4 h-4" />} label="Wind" value={`${weather.windKmh} km/h ${weather.windDirection}`} />
              <WeatherStat icon={<Sun className="w-4 h-4" />} label="UV Index" value={`${weather.uvIndex} ${weather.uvIndex >= 6 ? '(High)' : '(Mild)'}`} />
              <WeatherStat icon={<Eye className="w-4 h-4" />} label="Visibility" value={`${weather.visibilityKm} km`} />
              <WeatherStat icon={<Gauge className="w-4 h-4" />} label="Pressure" value={`${weather.pressureMb} hPa`} />
              <WeatherStat icon={<Compass className="w-4 h-4" />} label="Rain Chance" value={`${weather.precipitationChance}%`} />
            </div>
          </div>

          <p className="relative z-10 mt-5 pt-3 border-t border-[#ECEEE5] dark:border-[#26352C] text-xs text-[#4D5E53] dark:text-[#A6B8AC]">
            {weather.windKmh >= 12
              ? 'Steady airflow is helping disperse urban street emissions.'
              : 'Light breeze today—particulates may linger longer near busy roads.'}
          </p>
        </div>
      </section>

      {/* Core Particulate Metrics Strip (PM2.5, PM10, Cleanest Window, Threshold Status) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="PM2.5 Fine Particles"
          value={airQuality.pm25.toFixed(1)}
          unit="µg/m³"
          detail={airQuality.pm25 <= 15 ? 'Within WHO 24h guideline (≤15)' : 'Above WHO 24h guideline (15 µg/m³)'}
          highlight={airQuality.pm25 > 35}
        />
        <MetricTile
          label="PM10 Coarse Dust"
          value={airQuality.pm10.toFixed(1)}
          unit="µg/m³"
          detail={airQuality.pm10 <= 45 ? 'Within WHO 24h guideline (≤45)' : 'Elevated dust & pollen range'}
          highlight={airQuality.pm10 > 55}
        />
        <MetricTile
          label="Your Alert Threshold"
          value={String(lifestyle.alertThresholdAqi)}
          unit="AQI"
          detail={aboveUserThreshold ? 'Current AQI exceeds your alert level' : 'Currently below your personal threshold'}
          highlight={aboveUserThreshold}
        />
        <MetricTile
          label="Ventilation Outlook"
          value={airQuality.aqi <= 65 ? 'Open' : airQuality.aqi <= 105 ? 'Brief' : 'Filter'}
          unit=""
          detail={
            airQuality.aqi <= 65
              ? 'Natural cross-ventilation is recommended'
              : airQuality.aqi <= 105
                ? 'Ventilate briefly away from traffic hours'
                : 'Keep windows closed & circulate filtered air'
          }
          highlight={airQuality.aqi > 105}
        />
      </section>

      {/* Pollution Alerts + 24-Hour Trend Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 24-Hour Air Quality Trend & Forecast */}
        <div className="lg:col-span-7 organic-card rounded-3xl p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                Hourly Pollution Trend & Forecast
              </h2>
              <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
                Projected AQI trajectory over the coming hours for outdoor timing
              </p>
            </div>
            <span className="text-xs font-mono text-[#4D5E53] dark:text-[#A6B8AC] tabular-nums">
              Next {chartData.length} hrs
            </span>
          </div>

          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="aqiSageFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={tone.hex} stopOpacity={0.32} />
                      <stop offset="95%" stopColor={tone.hex} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(115, 134, 121, 0.18)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#63756A' }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#63756A' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #DCE0D3',
                      backgroundColor: '#FFFFFF',
                      color: '#1A241E',
                      fontSize: 12,
                    }}
                    formatter={(val: any, name: any) => [
                      name === 'aqi' ? `${val} AQI` : `${val} µg/m³`,
                      name === 'aqi' ? 'Projected AQI' : 'PM2.5',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="aqi"
                    stroke={tone.hex}
                    strokeWidth={2.5}
                    fill="url(#aqiSageFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[#5A6C60] dark:text-[#96A99D]">
                Hourly forecast data is temporarily unavailable for this location.
              </div>
            )}
          </div>
        </div>

        {/* Active Pollution Alerts & Daily Advisories */}
        <div className="lg:col-span-5 organic-card rounded-3xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-1">
              Pollution Alerts & Advisories
            </h2>
            <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mb-4">
              Automated guidance based on local particulates, UV, and wind dispersion
            </p>

            <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
              {alerts.map((al) => (
                <div key={al.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                  <div
                    className={`mt-0.5 shrink-0 ${
                      al.severity === 'critical'
                        ? 'text-[#B4232E] dark:text-[#F48790]'
                        : al.severity === 'warning'
                          ? 'text-[#B26E0E] dark:text-[#F0C265]'
                          : 'text-[#23533A] dark:text-[#68B388]'
                    }`}
                  >
                    {al.severity === 'info' ? (
                      <Info className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                      {al.title}
                    </h3>
                    <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-1 leading-relaxed">
                      {al.message}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#ECEEE5] dark:border-[#26352C] flex items-center justify-between gap-2 text-xs">
            <span className="text-[#4D5E53] dark:text-[#A6B8AC]">
              Household guidance for children & seniors
            </span>
            <button
              type="button"
              onClick={() => onNavigate('family')}
              className="font-semibold text-[#23533A] dark:text-[#78C499] hover:underline whitespace-nowrap"
            >
              Open Family →
            </button>
          </div>
        </div>
      </section>

      {/* Detailed Pollutant Breakdown */}
      {airQuality.pollutants.length > 0 && (
        <section className="organic-card rounded-3xl p-6">
          <div className="mb-4">
            <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
              Measured Air Pollutants
            </h2>
            <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
              Select any pollutant to inspect common urban sources and health effects
            </p>
          </div>

          <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
            {airQuality.pollutants.map((p) => {
              const isOpen = expandedPollutant === p.code;
              return (
                <div key={p.code} className="py-3">
                  <button
                    type="button"
                    onClick={() => setExpandedPollutant(isOpen ? null : p.code)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-4 text-left"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                        {p.displayName}
                      </span>
                      <span className="text-xs text-[#55675C] dark:text-[#9CB0A3] ml-2">
                        {p.fullName}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC] tabular-nums">
                        {p.value.toFixed(1)}{' '}
                        <span className="text-xs font-normal text-[#55675C] dark:text-[#9CB0A3]">{p.units}</span>
                      </span>
                      {p.sources || p.effects ? (
                        isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#55675C]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#55675C]" />
                        )
                      ) : null}
                    </div>
                  </button>

                  {isOpen && (p.sources || p.effects) && (
                    <div className="mt-2.5 pl-1 pr-2 pb-1 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#4D5E53] dark:text-[#A6B8AC] leading-relaxed">
                      {p.sources && (
                        <div>
                          <span className="font-semibold text-[#1A241E] dark:text-[#F1F4EC] block mb-0.5">
                            Common Sources
                          </span>
                          {p.sources}
                        </div>
                      )}
                      {p.effects && (
                        <div>
                          <span className="font-semibold text-[#1A241E] dark:text-[#F1F4EC] block mb-0.5">
                            Health Considerations
                          </span>
                          {p.effects}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function WeatherStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="text-[#23533A] dark:text-[#68B388] shrink-0">{icon}</div>
      <div className="min-w-0">
        <div className="text-xs text-[#55675C] dark:text-[#9CB0A3]">{label}</div>
        <div className="text-sm font-semibold font-mono tabular-nums text-[#1A241E] dark:text-[#F1F4EC] truncate">
          {value}
        </div>
      </div>
    </div>
  );
}

function MetricTile({
  label,
  value,
  unit,
  detail,
  highlight,
}: {
  label: string;
  value: string;
  unit: string;
  detail: string;
  highlight?: boolean;
}) {
  return (
    <div className="organic-card rounded-2xl p-5 flex flex-col justify-between gap-2">
      <div className="text-xs font-medium text-[#55675C] dark:text-[#9CB0A3]">{label}</div>
      <div className="flex items-baseline gap-1.5">
        <span
          className={`font-mono text-2xl font-semibold tabular-nums ${
            highlight
              ? 'text-[#B25412] dark:text-[#F49A6A]'
              : 'text-[#1A241E] dark:text-[#F1F4EC]'
          }`}
        >
          {value}
        </span>
        {unit && <span className="text-xs text-[#55675C] dark:text-[#9CB0A3]">{unit}</span>}
      </div>
      <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] leading-snug">{detail}</p>
    </div>
  );
}
