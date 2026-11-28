import React, { useState } from 'react';
import {
  Calendar,
  RefreshCw,
  CheckCircle2,
  Circle,
  Bike,
  Clock,
  Leaf,
  Compass,
} from 'lucide-react';
import type {
  DailyRoutinePlan,
  EnvironmentSnapshot,
  LifestylePreferences,
  SustainableActivityLog,
} from '../types';
import { apiFetch, ApiError, getAqiTone } from '../utils/api';

interface RoutinePlannerProps {
  token: string;
  env: EnvironmentSnapshot | null;
  lifestyle: LifestylePreferences;
  plans: DailyRoutinePlan[];
  onSavePlans: (next: DailyRoutinePlan[]) => void;
  onLogImpact: (entry: Omit<SustainableActivityLog, 'id' | 'date'>) => void;
}

const PLAN_DAYS = ['Today', 'Tomorrow', 'This Weekend'] as const;

export function RoutinePlanner({
  token,
  env,
  lifestyle,
  plans,
  onSavePlans,
  onLogImpact,
}: RoutinePlannerProps) {
  const [selectedDay, setSelectedDay] = useState<(typeof PLAN_DAYS)[number]>('Today');
  const [goals, setGoals] = useState('Morning outdoor walk, low-exposure commute, and evening home airing');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggedSwapNotice, setLoggedSwapNotice] = useState<string | null>(null);

  const activePlan = plans.find((p) => p.dateLabel === selectedDay) || plans[0] || null;

  async function handleGenerateRoutine(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const data = await apiFetch<Omit<DailyRoutinePlan, 'id' | 'dateLabel' | 'generatedAt'>>(
        '/api/ai/routine',
        {
          method: 'POST',
          token,
          body: {
            planDateLabel: selectedDay,
            goals,
            lifestyle,
            context: {
              location: env?.location?.name,
              currentAqi: env?.airQuality?.aqi,
              pm25: env?.airQuality?.pm25,
              bestOutdoorWindow: env?.airQuality?.bestOutdoorWindow,
              hourlyForecast: env?.airQuality?.hourlyForecast?.slice(0, 14),
              weather: env?.weather,
            },
          },
        },
      );

      const newPlan: DailyRoutinePlan = {
        id: `plan_${Date.now()}`,
        dateLabel: selectedDay,
        generatedAt: new Date().toISOString(),
        summary: data.summary,
        bestWindowLabel: data.bestWindowLabel,
        blocks: (data.blocks || []).map((b) => ({ ...b, completed: false })),
        travelRecommendation: data.travelRecommendation,
        futureOutlookTips: data.futureOutlookTips || [],
      };

      const filtered = plans.filter((p) => p.dateLabel !== selectedDay);
      onSavePlans([newPlan, ...filtered]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create your routine right now.');
    } finally {
      setLoading(false);
    }
  }

  function toggleBlockDone(planId: string, idx: number) {
    const updated = plans.map((p) => {
      if (p.id !== planId) return p;
      const blocks = p.blocks.map((b, i) => (i === idx ? { ...b, completed: !b.completed } : b));
      return { ...p, blocks };
    });
    onSavePlans(updated);
  }

  function handleCommitTravelSwap(plan: DailyRoutinePlan) {
    onLogImpact({
      title: `Eco commute: ${plan.travelRecommendation.sustainableAlternative}`,
      category: 'transport',
      co2SavedKg: Math.max(0.5, Number(plan.travelRecommendation.estimatedCo2SavedKg || 2.2)),
      greenPoints: 35,
    });
    setLoggedSwapNotice('Logged to My Impact dashboard.');
    setTimeout(() => setLoggedSwapNotice(null), 3500);
  }

  return (
    <div className="space-y-7">
      {/* Header + Generator Controls */}
      <section className="organic-card rounded-3xl p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
              Smart Daily Planner
            </h1>
            <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mt-1">
              Schedule workouts, commutes, and indoor ventilation around cleaner air windows in {env?.location?.name || 'your city'}.
            </p>
          </div>

          {/* Day segmented filter */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEEE5] dark:bg-[#1E2B24]">
            {PLAN_DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedDay === day
                    ? 'bg-white dark:bg-[#2A3D32] text-[#1A241E] dark:text-[#F1F4EC] shadow-xs'
                    : 'text-[#4D5E53] dark:text-[#A6B8AC] hover:text-[#1A241E]'
                }`}
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleGenerateRoutine} className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="routine-goals" className="sr-only">
              Your daily activities or goals
            </label>
            <input
              id="routine-goals"
              type="text"
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              placeholder="Describe your day (e.g., 5km run, school drop-off, office commute)"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC] focus:outline-none focus:ring-2 focus:ring-[#23533A] dark:focus:ring-[#68B388]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Building Plan...' : `Build ${selectedDay} Routine`}</span>
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-3 text-xs text-[#9B222C] dark:text-[#F29BA2]">
            {error}
          </p>
        )}
      </section>

      {!activePlan ? (
        <section className="organic-card rounded-3xl p-10 text-center">
          <Calendar className="w-10 h-10 text-[#23533A] dark:text-[#68B388] mx-auto mb-3 opacity-80" />
          <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-1.5">
            No routine generated yet
          </h2>
          <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] max-w-md mx-auto">
            Enter your plans above and select “Build Today Routine” to organize your schedule around the cleanest forecast hours and low-emission routes.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Timeline Schedule */}
          <section className="lg:col-span-8 organic-card rounded-3xl p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEEE5] dark:border-[#26352C]">
              <div>
                <p className="text-xs text-[#55675C] dark:text-[#9CB0A3]">
                  {activePlan.dateLabel} · Best outdoor window: {activePlan.bestWindowLabel}
                </p>
                <p className="text-sm text-[#1A241E] dark:text-[#F1F4EC] mt-1.5 leading-relaxed">
                  {activePlan.summary}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
              {activePlan.blocks.map((block, idx) => {
                const aqiTone = getAqiTone(block.expectedAqi);
                return (
                  <div key={`${block.time}-${idx}`} className="py-4 first:pt-1 last:pb-1 flex items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => toggleBlockDone(activePlan.id, idx)}
                      className="mt-0.5 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#23533A] dark:text-[#68B388] shrink-0"
                      aria-label={block.completed ? 'Mark incomplete' : 'Mark complete'}
                    >
                      {block.completed ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Circle className="w-5 h-5 opacity-60" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#55675C] dark:text-[#9CB0A3]">
                          <span className="font-mono font-semibold text-[#1A241E] dark:text-[#F1F4EC] tabular-nums">
                            {block.time}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{block.activityType}</span>
                        </div>
                        <span className={`font-mono text-xs font-semibold tabular-nums ${aqiTone.textClass}`}>
                          Est. AQI {Math.round(block.expectedAqi)} · {aqiTone.label}
                        </span>
                      </div>

                      <h3
                        className={`text-base font-semibold mt-1 ${
                          block.completed
                            ? 'line-through text-[#6D7E73] dark:text-[#7E9285]'
                            : 'text-[#1A241E] dark:text-[#F1F4EC]'
                        }`}
                      >
                        {block.title}
                      </h3>

                      <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mt-1 leading-relaxed">
                        {block.guidance}
                      </p>

                      {block.ecoSwap && (
                        <p className="text-xs text-[#23533A] dark:text-[#7AC69B] mt-2 flex items-start gap-1.5">
                          <Leaf className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span>Sustainable tip: {block.ecoSwap}</span>
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Column: Eco Travel & Future Activity Outlook */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="organic-card rounded-3xl p-6">
              <div className="flex items-center gap-2 text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-2">
                <Bike className="w-4 h-4 text-[#23533A] dark:text-[#68B388]" />
                <span>Cleaner Travel Recommendation</span>
              </div>
              <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-2">
                {activePlan.travelRecommendation.sustainableAlternative}
              </h2>
              <p className="text-xs text-[#55675C] dark:text-[#9CB0A3] mb-3">
                Instead of {activePlan.travelRecommendation.primaryMode} · Saves approx.{' '}
                <strong className="font-mono tabular-nums text-[#23533A] dark:text-[#7AC69B]">
                  {Number(activePlan.travelRecommendation.estimatedCo2SavedKg || 0).toFixed(1)} kg CO₂
                </strong>
              </p>
              <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] leading-relaxed mb-4">
                {activePlan.travelRecommendation.routeAdvice}
              </p>

              <button
                type="button"
                onClick={() => handleCommitTravelSwap(activePlan)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#EAF2EC] hover:bg-[#DCEAE0] dark:bg-[#203328] dark:hover:bg-[#284032] text-[#1E4A33] dark:text-[#86CEA5] text-xs font-semibold transition-colors"
              >
                Log This Clean Commute to My Impact
              </button>
              {loggedSwapNotice && (
                <p className="mt-2 text-xs text-[#23533A] dark:text-[#7AC69B] text-center">
                  {loggedSwapNotice}
                </p>
              )}
            </div>

            <div className="organic-card rounded-3xl p-6">
              <div className="flex items-center gap-2 text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-2">
                <Compass className="w-4 h-4 text-[#23533A] dark:text-[#68B388]" />
                <span>Upcoming Days Outlook</span>
              </div>
              <h2 className="font-display text-lg font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-3">
                Pollution-Aware Future Planning
              </h2>
              <ul className="space-y-3 text-sm text-[#4D5E53] dark:text-[#A6B8AC]">
                {activePlan.futureOutlookTips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                    <Clock className="w-4 h-4 text-[#23533A] dark:text-[#68B388] shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
