import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Layers,
  MapPin,
  ThumbsUp,
  Trophy,
  TreePine,
  Sparkles,
  Check,
  Plus,
} from 'lucide-react';
import type {
  CommunityReport,
  EnvironmentSnapshot,
  GreenChallenge,
  SustainableActivityLog,
} from '../types';
import { apiFetch, ApiError } from '../utils/api';
import { ResilientImage } from './BotanicalAccents';

interface ExploreViewProps {
  token: string;
  tileToken: string;
  mapsApiKey: string;
  env: EnvironmentSnapshot | null;
  userName: string;
  userGreenScore: number;
  reports: CommunityReport[];
  challenges: GreenChallenge[];
  onSaveReports: (next: CommunityReport[]) => void;
  onSaveChallenges: (next: GreenChallenge[]) => void;
  onLogImpact: (entry: Omit<SustainableActivityLog, 'id' | 'date'>) => void;
}

const TRANSPORT_CO2_G_PER_KM: Record<string, { label: string; gPerKm: number; costPerKm: number }> = {
  suv: { label: 'Gasoline SUV', gPerKm: 245, costPerKm: 0.28 },
  sedan: { label: 'Petrol Sedan', gPerKm: 175, costPerKm: 0.21 },
  hybrid: { label: 'Hybrid Car', gPerKm: 105, costPerKm: 0.14 },
  ev: { label: 'Electric Vehicle', gPerKm: 48, costPerKm: 0.08 },
  transit: { label: 'Bus / Metro Transit', gPerKm: 52, costPerKm: 0.09 },
  ebike: { label: 'E-Bike', gPerKm: 14, costPerKm: 0.03 },
  bike_walk: { label: 'Bicycle / Walking', gPerKm: 0, costPerKm: 0.01 },
};

const REPORT_CATEGORY_META: Record<
  CommunityReport['category'],
  { label: string; pinBg: string; pinBorder: string }
> = {
  green_pocket: { label: 'Green Pocket / Clean Park', pinBg: '#23533A', pinBorder: '#153424' },
  traffic_smoke: { label: 'Traffic Exhaust Hotspot', pinBg: '#C23B2B', pinBorder: '#8B2318' },
  construction_dust: { label: 'Construction Dust', pinBg: '#C68218', pinBorder: '#8C590C' },
  burning: { label: 'Smoke / Open Burning', pinBg: '#9F1F29', pinBorder: '#691219' },
  industrial_odor: { label: 'Industrial / Chemical Odor', pinBg: '#8A4F1D', pinBorder: '#5D3311' },
};

export function ExploreView({
  token,
  tileToken,
  mapsApiKey,
  env,
  userName,
  userGreenScore,
  reports,
  challenges,
  onSaveReports,
  onSaveChallenges,
  onLogImpact,
}: ExploreViewProps) {
  const [activeTab, setActiveTab] = useState<'whatif' | 'community'>('whatif');

  return (
    <div className="space-y-6">
      {/* Header + 2-tab switch */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
            Explore Sustainability & Community
          </h1>
          <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mt-1">
            Simulate greener daily habits in the What-If Lab or explore hyperlocal clean-air pockets with neighbors.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEEE5] dark:bg-[#1E2B24]">
          <button
            type="button"
            onClick={() => setActiveTab('whatif')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'whatif'
                ? 'bg-white dark:bg-[#2A3D32] text-[#1A241E] dark:text-[#F1F4EC] shadow-xs'
                : 'text-[#4D5E53] dark:text-[#A6B8AC]'
            }`}
          >
            What-If Sustainability Lab
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('community')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'community'
                ? 'bg-white dark:bg-[#2A3D32] text-[#1A241E] dark:text-[#F1F4EC] shadow-xs'
                : 'text-[#4D5E53] dark:text-[#A6B8AC]'
            }`}
          >
            Community & Green Zone
          </button>
        </div>
      </div>

      {activeTab === 'whatif' ? (
        <WhatIfLab
          token={token}
          cityName={env?.location?.name || 'your city'}
          onLogImpact={onLogImpact}
        />
      ) : (
        <CommunityGreenZone
          token={token}
          tileToken={tileToken}
          mapsApiKey={mapsApiKey}
          env={env}
          userName={userName}
          userGreenScore={userGreenScore}
          reports={reports}
          challenges={challenges}
          onSaveReports={onSaveReports}
          onSaveChallenges={onSaveChallenges}
          onLogImpact={onLogImpact}
        />
      )}
    </div>
  );
}

// ============================================================================
// Sub-Feature 1: What-If Sustainability Lab
// ============================================================================

function WhatIfLab({
  token,
  cityName,
  onLogImpact,
}: {
  token: string;
  cityName: string;
  onLogImpact: (entry: Omit<SustainableActivityLog, 'id' | 'date'>) => void;
}) {
  const [currentMode, setCurrentMode] = useState('sedan');
  const [altMode, setAltMode] = useState('transit');
  const [dailyKm, setDailyKm] = useState(18);
  const [daysPerWeek, setDaysPerWeek] = useState(5);
  const [energyHabit, setEnergyHabit] = useState<'none' | 'natural_vent' | 'clean_grid'>('natural_vent');
  const [homeCookingSwap, setHomeCookingSwap] = useState(true);

  const [explanation, setExplanation] = useState<{
    headline: string;
    personalBenefit: string;
    neighborhoodAirBenefit: string;
    firstStepThisWeek: string;
  } | null>(null);
  const [loadingExplain, setLoadingExplain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [committed, setCommitted] = useState(false);

  const metrics = useMemo(() => {
    const annualKm = dailyKm * daysPerWeek * 48;
    const beforeTransportKg = (annualKm * TRANSPORT_CO2_G_PER_KM[currentMode].gPerKm) / 1000;
    const afterTransportKg = (annualKm * TRANSPORT_CO2_G_PER_KM[altMode].gPerKm) / 1000;

    const beforeHomeKg = 920;
    const energyReduction = energyHabit === 'clean_grid' ? 380 : energyHabit === 'natural_vent' ? 190 : 0;
    const cookingReduction = homeCookingSwap ? 130 : 0;
    const afterHomeKg = Math.max(200, beforeHomeKg - energyReduction - cookingReduction);

    const totalBeforeKg = Math.round(beforeTransportKg + beforeHomeKg);
    const totalAfterKg = Math.round(afterTransportKg + afterHomeKg);
    const savedKg = Math.max(0, totalBeforeKg - totalAfterKg);
    const pctReduction = totalBeforeKg > 0 ? Math.round((savedKg / totalBeforeKg) * 100) : 0;
    const treesEquivalent = Number((savedKg / 21.7).toFixed(1));
    const annualDollarSavings = Math.max(
      0,
      Math.round(
        annualKm *
          (TRANSPORT_CO2_G_PER_KM[currentMode].costPerKm -
            TRANSPORT_CO2_G_PER_KM[altMode].costPerKm),
      ),
    );

    return {
      beforeTransportKg: Math.round(beforeTransportKg),
      afterTransportKg: Math.round(afterTransportKg),
      beforeHomeKg,
      afterHomeKg,
      totalBeforeKg,
      totalAfterKg,
      savedKg,
      pctReduction,
      treesEquivalent,
      annualDollarSavings,
    };
  }, [currentMode, altMode, dailyKm, daysPerWeek, energyHabit, homeCookingSwap]);

  const chartData = [
    { name: 'Current Routine', Transport: metrics.beforeTransportKg, Home: metrics.beforeHomeKg },
    { name: 'Sustainable Switch', Transport: metrics.afterTransportKg, Home: metrics.afterHomeKg },
  ];

  async function handleExplain() {
    setLoadingExplain(true);
    setError(null);
    try {
      const data = await apiFetch<{
        headline: string;
        personalBenefit: string;
        neighborhoodAirBenefit: string;
        firstStepThisWeek: string;
      }>('/api/ai/what-if', {
        method: 'POST',
        token,
        body: {
          cityName,
          scenario: {
            currentMode: TRANSPORT_CO2_G_PER_KM[currentMode].label,
            alternativeMode: TRANSPORT_CO2_G_PER_KM[altMode].label,
            dailyKm,
            daysPerWeek,
            energyHabit,
            homeCookingSwap,
          },
          calculations: metrics,
        },
      });
      setExplanation(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to generate explanation right now.');
    } finally {
      setLoadingExplain(false);
    }
  }

  function handleCommitToImpact() {
    const dailySaving = Number((metrics.savedKg / (daysPerWeek * 48 || 1)).toFixed(1));
    onLogImpact({
      title: `Switched commute: ${TRANSPORT_CO2_G_PER_KM[currentMode].label} → ${TRANSPORT_CO2_G_PER_KM[altMode].label}`,
      category: 'transport',
      co2SavedKg: Math.max(0.6, dailySaving),
      greenPoints: 40,
    });
    setCommitted(true);
    setTimeout(() => setCommitted(false), 3500);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Controls Column */}
      <section className="lg:col-span-5 organic-card rounded-3xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
            Compare Your Lifestyle Choices
          </h2>
          <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-1">
            Adjust transport and household habits to see estimated annual CO₂ reductions.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="wf-current" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
              Current Travel Mode
            </label>
            <select
              id="wf-current"
              value={currentMode}
              onChange={(e) => setCurrentMode(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
            >
              {Object.entries(TRANSPORT_CO2_G_PER_KM).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="wf-alt" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
              Sustainable Alternative
            </label>
            <select
              id="wf-alt"
              value={altMode}
              onChange={(e) => setAltMode(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
            >
              {Object.entries(TRANSPORT_CO2_G_PER_KM).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="wf-km" className="font-medium text-[#4D5E53] dark:text-[#A6B8AC]">
              Daily Round-Trip Distance
            </label>
            <span className="font-mono font-semibold tabular-nums text-[#1A241E] dark:text-[#F1F4EC]">
              {dailyKm} km
            </span>
          </div>
          <input
            id="wf-km"
            type="range"
            min={2}
            max={80}
            value={dailyKm}
            onChange={(e) => setDailyKm(Number(e.target.value))}
            className="w-full accent-[#23533A] dark:accent-[#68B388]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="wf-days" className="font-medium text-[#4D5E53] dark:text-[#A6B8AC]">
              Commute Days per Week
            </label>
            <span className="font-mono font-semibold tabular-nums text-[#1A241E] dark:text-[#F1F4EC]">
              {daysPerWeek} days
            </span>
          </div>
          <input
            id="wf-days"
            type="range"
            min={1}
            max={7}
            value={daysPerWeek}
            onChange={(e) => setDaysPerWeek(Number(e.target.value))}
            className="w-full accent-[#23533A] dark:accent-[#68B388]"
          />
        </div>

        <div>
          <label htmlFor="wf-energy" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
            Home Cooling & Energy Habit
          </label>
          <select
            id="wf-energy"
            value={energyHabit}
            onChange={(e) => setEnergyHabit(e.target.value as 'none' | 'natural_vent' | 'clean_grid')}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
          >
            <option value="none">No home energy change</option>
            <option value="natural_vent">Natural clean-window ventilation instead of AC</option>
            <option value="clean_grid">Green electricity plan + smart thermostat</option>
          </select>
        </div>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF9F5] dark:bg-[#131C17] border border-[#DCE0D3] dark:border-[#2F4137] cursor-pointer text-sm">
          <span className="text-[#1A241E] dark:text-[#F1F4EC]">
            Cleaner kitchen cooking (induction / vented hood)
          </span>
          <input
            type="checkbox"
            checked={homeCookingSwap}
            onChange={(e) => setHomeCookingSwap(e.target.checked)}
            className="w-4 h-4 accent-[#23533A]"
          />
        </label>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleExplain}
            disabled={loadingExplain}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loadingExplain ? 'Analyzing Impact...' : 'Explain Benefits'}</span>
          </button>

          <button
            type="button"
            onClick={handleCommitToImpact}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#23533A] dark:border-[#68B388] text-[#23533A] dark:text-[#7AC69B] font-semibold text-xs inline-flex items-center justify-center gap-1.5 hover:bg-[#EAF2EC] dark:hover:bg-[#1E3126] transition-colors whitespace-nowrap"
          >
            {committed ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{committed ? 'Saved to My Impact' : 'Commit Today'}</span>
          </button>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#9B222C] dark:text-[#F29BA2]">
            {error}
          </p>
        )}
      </section>

      {/* Results & Chart Column */}
      <div className="lg:col-span-7 space-y-6">
        <section className="organic-card rounded-3xl p-6 sm:p-7">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pb-6 border-b border-[#ECEEE5] dark:border-[#26352C]">
            <div>
              <p className="text-xs text-[#55675C] dark:text-[#9CB0A3]">Estimated CO₂ Avoided</p>
              <div className="font-mono text-3xl font-semibold tabular-nums text-[#23533A] dark:text-[#7AC69B] mt-1">
                {metrics.savedKg.toLocaleString()} <span className="text-sm font-normal">kg/yr</span>
              </div>
              <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
                {metrics.pctReduction}% footprint reduction
              </p>
            </div>

            <div>
              <p className="text-xs text-[#55675C] dark:text-[#9CB0A3]">Tree Absorption Equivalent</p>
              <div className="font-mono text-3xl font-semibold tabular-nums text-[#1A241E] dark:text-[#F1F4EC] mt-1">
                {metrics.treesEquivalent} <span className="text-sm font-normal">trees</span>
              </div>
              <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
                Mature urban trees per year
              </p>
            </div>

            <div>
              <p className="text-xs text-[#55675C] dark:text-[#9CB0A3]">Est. Commute Savings</p>
              <div className="font-mono text-3xl font-semibold tabular-nums text-[#1A241E] dark:text-[#F1F4EC] mt-1">
                ${metrics.annualDollarSavings.toLocaleString()}
              </div>
              <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
                Fuel & operating difference
              </p>
            </div>
          </div>

          <div className="pt-5">
            <h3 className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-3">
              Before vs. After Annual Emissions (kg CO₂)
            </h3>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(115, 134, 121, 0.18)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#63756A' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#63756A' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #DCE0D3',
                      backgroundColor: '#FFFFFF',
                      color: '#1A241E',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="Transport" stackId="a" fill="#23533A" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="Home" stackId="a" fill="#7FB896" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {explanation && (
          <section className="organic-card rounded-3xl p-6 space-y-4">
            <h3 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
              {explanation.headline}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed text-[#4D5E53] dark:text-[#A6B8AC]">
              <div>
                <strong className="block text-[#1A241E] dark:text-[#F1F4EC] mb-1">Personal Health Benefit</strong>
                {explanation.personalBenefit}
              </div>
              <div>
                <strong className="block text-[#1A241E] dark:text-[#F1F4EC] mb-1">Neighborhood Air Benefit</strong>
                {explanation.neighborhoodAirBenefit}
              </div>
              <div>
                <strong className="block text-[#1A241E] dark:text-[#F1F4EC] mb-1">Easiest First Step</strong>
                {explanation.firstStepThisWeek}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Sub-Feature 2: Community & Green Zone (Interactive Google Map + Reports + Challenges)
// ============================================================================

function AirQualityHeatmapOverlay({
  enabled,
  mapType,
  tileToken,
}: {
  enabled: boolean;
  mapType: string;
  tileToken: string;
}) {
  const map = useMap();

  useEffect(() => {
    const gmaps = (window as any).google?.maps;
    if (!map || !enabled || !tileToken || !gmaps) return;

    const overlay = new gmaps.ImageMapType({
      getTileUrl(coord: { x: number; y: number }, zoom: number) {
        if (zoom < 0 || zoom > 16) return null;
        const numTiles = 1 << zoom;
        if (coord.y < 0 || coord.y >= numTiles) return null;
        const x = ((coord.x % numTiles) + numTiles) % numTiles;
        return `/api/env/heatmap/${encodeURIComponent(mapType)}/${zoom}/${x}/${coord.y}?tk=${encodeURIComponent(tileToken)}`;
      },
      tileSize: new gmaps.Size(256, 256),
      maxZoom: 16,
      minZoom: 0,
      name: 'Air Quality',
      opacity: 0.52,
    });

    map.overlayMapTypes.insertAt(0, overlay);
    return () => {
      const idx = map.overlayMapTypes.getArray().indexOf(overlay);
      if (idx !== -1) map.overlayMapTypes.removeAt(idx);
    };
  }, [map, enabled, mapType, tileToken]);

  return null;
}

function CommunityGreenZone({
  token,
  tileToken,
  mapsApiKey,
  env,
  userName,
  userGreenScore,
  reports,
  challenges,
  onSaveReports,
  onSaveChallenges,
  onLogImpact,
}: {
  token: string;
  tileToken: string;
  mapsApiKey: string;
  env: EnvironmentSnapshot | null;
  userName: string;
  userGreenScore: number;
  reports: CommunityReport[];
  challenges: GreenChallenge[];
  onSaveReports: (next: CommunityReport[]) => void;
  onSaveChallenges: (next: GreenChallenge[]) => void;
  onLogImpact: (entry: Omit<SustainableActivityLog, 'id' | 'date'>) => void;
}) {
  const center = useMemo(
    () => ({
      lat: env?.location?.lat ?? 37.7749,
      lng: env?.location?.lng ?? -122.4194,
    }),
    [env?.location?.lat, env?.location?.lng],
  );

  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapType, setHeatmapType] = useState<'US_AQI' | 'UAQI_RED_GREEN' | 'PM25_INDIGO_PERSIAN'>('US_AQI');
  const [selectedReport, setSelectedReport] = useState<CommunityReport | null>(null);
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Community report form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<CommunityReport['category']>('green_pocket');
  const [severity, setSeverity] = useState<CommunityReport['severity']>('low');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    setReportError(null);
    setSubmitting(true);

    const targetLat = pinCoords?.lat ?? Number((center.lat + (Math.random() - 0.5) * 0.018).toFixed(5));
    const targetLng = pinCoords?.lng ?? Number((center.lng + (Math.random() - 0.5) * 0.018).toFixed(5));

    try {
      const res = await apiFetch<{
        approved: boolean;
        report: Omit<CommunityReport, 'upvotes'>;
      }>('/api/community/validate-report', {
        method: 'POST',
        token,
        body: {
          title,
          description,
          category,
          severity,
          lat: targetLat,
          lng: targetLng,
          website: honeypot,
        },
      });

      const created: CommunityReport = {
        ...res.report,
        upvotes: 1,
      };
      onSaveReports([created, ...reports]);
      onLogImpact({
        title: `Community observation: ${created.title}`,
        category: 'community',
        co2SavedKg: 0.5,
        greenPoints: 25,
      });
      setTitle('');
      setDescription('');
      setPinCoords(null);
    } catch (err) {
      setReportError(err instanceof ApiError ? err.message : 'Unable to submit observation.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleUpvote(id: string) {
    onSaveReports(reports.map((r) => (r.id === id ? { ...r, upvotes: r.upvotes + 1 } : r)));
  }

  function handleChallengeAction(id: string) {
    const next = challenges.map((ch) => {
      if (ch.id !== id) return ch;
      if (!ch.joined) return { ...ch, joined: true };
      if (ch.completedDays >= ch.targetDays) return ch;
      const updatedDays = ch.completedDays + 1;
      onLogImpact({
        title: `Challenge check-in: ${ch.title}`,
        category: 'community',
        co2SavedKg: ch.co2PerDayKg,
        greenPoints: Math.round(ch.points / ch.targetDays),
      });
      return { ...ch, completedDays: updatedDays };
    });
    onSaveChallenges(next);
  }

  const leaderboard = useMemo(() => {
    const base = [
      { name: 'Nadia K.', neighborhood: 'Parkside', score: 640, isUser: false },
      { name: 'Priya S.', neighborhood: 'Greenway North', score: 520, isUser: false },
      { name: 'Marcus T.', neighborhood: 'Civic Walk', score: 410, isUser: false },
      { name: 'Daniel R.', neighborhood: 'Oak Terrace', score: 295, isUser: false },
      {
        name: `${userName} (You)`,
        neighborhood: env?.location?.name?.split(',')[0] || 'Local Area',
        score: userGreenScore,
        isUser: true,
      },
    ];
    return base.sort((a, b) => b.score - a.score);
  }, [userName, userGreenScore, env?.location?.name]);

  return (
    <div className="space-y-6">
      {/* Interactive Hyperlocal Pollution Map */}
      <section className="organic-card rounded-3xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#ECEEE5] dark:border-[#26352C] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
              Hyperlocal Air & Green Zone Map
            </h2>
            <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
              Tap anywhere on the map to drop a pin for a new local air observation or inspect community markers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHeatmap((v) => !v)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                showHeatmap
                  ? 'bg-[#23533A] text-white border-[#23533A] dark:bg-[#68B388] dark:text-[#111814] dark:border-[#68B388]'
                  : 'bg-white dark:bg-[#18221D] text-[#35463B] dark:text-[#D1DDD5] border-[#DCE0D3] dark:border-[#2F4137]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>AQI Heatmap: {showHeatmap ? 'On' : 'Off'}</span>
            </button>

            {showHeatmap && (
              <select
                aria-label="Heatmap layer type"
                value={heatmapType}
                onChange={(e) => setHeatmapType(e.target.value as any)}
                className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#18221D] border border-[#DCE0D3] dark:border-[#2F4137] text-xs text-[#1A241E] dark:text-[#F1F4EC]"
              >
                <option value="US_AQI">US AQI Layer</option>
                <option value="UAQI_RED_GREEN">Universal AQI</option>
                <option value="PM25_INDIGO_PERSIAN">PM2.5 Density</option>
              </select>
            )}
          </div>
        </div>

        {/* Explicit Map Container Height (CF2) */}
        <div className="w-full h-[380px] sm:h-[430px] relative bg-[#EEF2EB] dark:bg-[#16211B]">
          {mapsApiKey ? (
            <APIProvider apiKey={mapsApiKey} language="en" region="US" libraries={['marker']}>
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={center}
                center={center}
                defaultZoom={12}
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                onClick={(ev) => {
                  const latLng = ev.detail?.latLng;
                  if (latLng) {
                    setPinCoords({ lat: Number(latLng.lat.toFixed(5)), lng: Number(latLng.lng.toFixed(5)) });
                  }
                }}
              >
                <AirQualityHeatmapOverlay
                  enabled={showHeatmap}
                  mapType={heatmapType}
                  tileToken={tileToken}
                />

                {/* Current Location Marker */}
                <AdvancedMarker position={center} title={env?.location?.name || 'Your Location'}>
                  <Pin background="#23533A" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.15} />
                </AdvancedMarker>

                {/* Pending Pin Drop Marker */}
                {pinCoords && (
                  <AdvancedMarker position={pinCoords} title="Selected report location">
                    <Pin background="#3E7C59" borderColor="#1A241E" glyphColor="#FFFFFF" />
                  </AdvancedMarker>
                )}

                {/* Community Report Markers */}
                {reports.map((rep) => {
                  const meta = REPORT_CATEGORY_META[rep.category];
                  return (
                    <AdvancedMarker
                      key={rep.id}
                      position={{ lat: rep.lat, lng: rep.lng }}
                      title={rep.title}
                      onClick={() => setSelectedReport(rep)}
                    >
                      <Pin
                        background={meta.pinBg}
                        borderColor={meta.pinBorder}
                        glyphColor="#FFFFFF"
                      />
                    </AdvancedMarker>
                  );
                })}

                {selectedReport && (
                  <InfoWindow
                    position={{ lat: selectedReport.lat, lng: selectedReport.lng }}
                    onCloseClick={() => setSelectedReport(null)}
                    maxWidth={260}
                  >
                    <div className="p-1 text-[#1A241E]">
                      <div className="text-[11px] font-semibold text-[#23533A]">
                        {REPORT_CATEGORY_META[selectedReport.category].label}
                      </div>
                      <div className="text-sm font-semibold mt-0.5">{selectedReport.title}</div>
                      <p className="text-xs text-[#4D5E53] mt-1 leading-snug">
                        {selectedReport.description}
                      </p>
                      <div className="text-[11px] text-[#617367] mt-1.5">
                        Reported by {selectedReport.author}
                      </div>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>
          ) : (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center">
              <MapPin className="w-8 h-8 text-[#23533A] dark:text-[#68B388] mb-2" />
              <p className="text-sm font-medium text-[#1A241E] dark:text-[#F1F4EC]">
                Interactive map ready once Maps key is active
              </p>
              <p className="text-xs text-[#55675C] dark:text-[#9CB0A3] mt-1 max-w-sm">
                Community observations and neighborhood hotspot listings remain available below.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Report Submission + Neighborhood Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmitReport} className="lg:col-span-5 organic-card rounded-3xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
              Share a Local Air Observation
            </h2>
            <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
              {pinCoords
                ? `Pinned on map (${pinCoords.lat}, ${pinCoords.lng})`
                : 'Click the map above to pin an exact spot, or report near your current area.'}
            </p>
          </div>

          <div className="hidden" aria-hidden="true">
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="rep-title" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
              Observation Headline
            </label>
            <input
              id="rep-title"
              type="text"
              required
              minLength={4}
              maxLength={90}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Breezy shaded walkway along River Park"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rep-cat" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Category
              </label>
              <select
                id="rep-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as CommunityReport['category'])}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              >
                {Object.entries(REPORT_CATEGORY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rep-sev" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Impact Level
              </label>
              <select
                id="rep-sev"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as CommunityReport['severity'])}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              >
                <option value="low">Low / Clean Pocket</option>
                <option value="moderate">Moderate Hotspot</option>
                <option value="high">High / Avoid Area</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rep-desc" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
              Short Description
            </label>
            <textarea
              id="rep-desc"
              rows={3}
              required
              minLength={10}
              maxLength={420}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share what walkers, cyclists, or families nearby should know..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
            />
          </div>

          {reportError && (
            <p role="alert" className="text-xs text-[#9B222C] dark:text-[#F29BA2]">
              {reportError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm transition-colors disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Post Local Observation'}
          </button>
        </form>

        {/* Recent Neighborhood Reports */}
        <section className="lg:col-span-7 organic-card rounded-3xl p-6">
          <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-4">
            Neighborhood Hotspots & Green Pockets
          </h2>
          <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
            {reports.map((rep) => (
              <div key={rep.id} className="py-4 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-[#55675C] dark:text-[#9CB0A3]">
                    {REPORT_CATEGORY_META[rep.category].label} · {rep.author} ·{' '}
                    {new Date(rep.createdAt).toLocaleDateString()}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedReport(rep)}
                    className="text-left text-base font-semibold text-[#1A241E] dark:text-[#F1F4EC] hover:text-[#23533A] dark:hover:text-[#7AC69B] mt-0.5"
                  >
                    {rep.title}
                  </button>
                  <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mt-1 leading-relaxed">
                    {rep.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleUpvote(rep.id)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE0D3] dark:border-[#2F4137] bg-[#FAF9F5] dark:bg-[#131C17] text-xs font-mono font-semibold tabular-nums text-[#2A3B31] dark:text-[#DDE7E0] hover:border-[#23533A] inline-flex items-center gap-1.5 shrink-0"
                  aria-label={`Confirm observation ${rep.title}`}
                >
                  <ThumbsUp className="w-3.5 h-3.5 text-[#23533A] dark:text-[#68B388]" />
                  <span>{rep.upvotes}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Green Action Challenges & Community Rankings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 organic-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <TreePine className="w-5 h-5 text-[#23533A] dark:text-[#68B388]" />
            <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
              Green Action Challenges
            </h2>
          </div>

          <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
            {challenges.map((ch) => {
              const pct = Math.min(100, Math.round((ch.completedDays / ch.targetDays) * 100));
              const done = ch.completedDays >= ch.targetDays;
              return (
                <div key={ch.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                        {ch.title}
                      </h3>
                      <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5 leading-relaxed">
                        {ch.description}
                      </p>
                      <p className="text-xs text-[#55675C] dark:text-[#9CB0A3] font-mono tabular-nums mt-1">
                        {ch.completedDays}/{ch.targetDays} days · +{ch.points} green pts · {ch.co2PerDayKg} kg CO₂/day
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={done}
                      onClick={() => handleChallengeAction(ch.id)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        done
                          ? 'bg-[#EAF2EC] dark:bg-[#1E3126] text-[#23533A] dark:text-[#7AC69B]'
                          : ch.joined
                            ? 'bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:text-[#111814] text-white'
                            : 'border border-[#23533A] dark:border-[#68B388] text-[#23533A] dark:text-[#7AC69B]'
                      }`}
                    >
                      {done ? 'Completed' : ch.joined ? 'Log Today' : 'Join Challenge'}
                    </button>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[#ECEEE5] dark:bg-[#23322A] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#23533A] dark:bg-[#68B388] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="lg:col-span-5 flex flex-col gap-5">
          <div className="organic-card rounded-3xl p-6 flex-1">
            <div className="flex items-center gap-2 mb-4">
              <Trophy className="w-5 h-5 text-[#23533A] dark:text-[#68B388]" />
              <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                Community Sustainability Rankings
              </h2>
            </div>

            <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
              {leaderboard.map((row, index) => (
                <div
                  key={row.name}
                  className={`py-3 flex items-center justify-between gap-3 ${
                    row.isUser ? 'font-semibold text-[#23533A] dark:text-[#7AC69B]' : 'text-[#1A241E] dark:text-[#F1F4EC]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs tabular-nums w-5 text-[#617367] dark:text-[#95A99C]">
                      0{index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm truncate">{row.name}</div>
                      <div className="text-xs font-normal text-[#55675C] dark:text-[#9CB0A3] truncate">
                        {row.neighborhood}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-sm tabular-nums shrink-0">{row.score} pts</span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative rounded-3xl overflow-hidden organic-card min-h-[168px]">
            <ResilientImage
              src="/src/assets/images/green_urban_park_1795876817370.jpg"
              alt="Sunlit tree-lined urban green corridor with cyclist and wooden bench"
              fallbackTitle="Urban Green Corridor"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#16291E]/85 via-[#16291E]/35 to-transparent" />
            <div className="relative z-10 p-5 h-full flex flex-col justify-end text-white">
              <p className="text-xs text-[#D5E9DC]">Local Environmental Awareness</p>
              <p className="font-display text-lg font-semibold leading-snug mt-0.5">
                Tree-lined paths can reduce street-level particulate exposure by up to 25%.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
