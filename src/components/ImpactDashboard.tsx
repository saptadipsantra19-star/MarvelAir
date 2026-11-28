import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Award, Leaf, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import type { SustainableActivityLog } from '../types';

interface ImpactDashboardProps {
  logs: SustainableActivityLog[];
  onLogActivity: (entry: Omit<SustainableActivityLog, 'id' | 'date'>) => void;
  onDeleteLog: (id: string) => void;
}

const QUICK_ACTIVITIES: Array<Omit<SustainableActivityLog, 'id' | 'date'>> = [
  { title: 'Cycled or walked instead of driving', category: 'transport', co2SavedKg: 3.1, greenPoints: 40 },
  { title: 'Used public transit for daily commute', category: 'transport', co2SavedKg: 2.4, greenPoints: 30 },
  { title: 'Aired home naturally during clean AQI window', category: 'energy', co2SavedKg: 1.5, greenPoints: 22 },
  { title: 'Cooked with exhaust ventilation & lid on', category: 'indoor', co2SavedKg: 0.9, greenPoints: 18 },
  { title: 'Tended indoor air-purifying plants', category: 'indoor', co2SavedKg: 0.6, greenPoints: 15 },
];

export function ImpactDashboard({
  logs,
  onLogActivity,
  onDeleteLog,
}: ImpactDashboardProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SustainableActivityLog['category']>('transport');
  const [co2SavedKg, setCo2SavedKg] = useState('2.0');

  const totals = useMemo(() => {
    const co2 = logs.reduce((sum, l) => sum + Number(l.co2SavedKg || 0), 0);
    const score = logs.reduce((sum, l) => sum + Number(l.greenPoints || 0), 0);
    const transportCount = logs.filter((l) => l.category === 'transport').length;
    const indoorCount = logs.filter((l) => l.category === 'indoor').length;
    const communityCount = logs.filter((l) => l.category === 'community').length;
    return {
      co2: Number(co2.toFixed(1)),
      score,
      count: logs.length,
      trees: Number((co2 / 21.7).toFixed(2)),
      transportCount,
      indoorCount,
      communityCount,
    };
  }, [logs]);

  const progressData = useMemo(() => {
    const byWeek: Record<string, { label: string; co2: number; points: number }> = {};
    const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
    for (const item of sorted) {
      const dt = new Date(`${item.date}T00:00:00`);
      const label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      if (!byWeek[label]) byWeek[label] = { label, co2: 0, points: 0 };
      byWeek[label].co2 = Number((byWeek[label].co2 + item.co2SavedKg).toFixed(1));
      byWeek[label].points += item.greenPoints;
    }
    return Object.values(byWeek).slice(-10);
  }, [logs]);

  const badges = useMemo(
    () => [
      {
        id: 'b-first',
        title: 'Fresh Start',
        requirement: 'Log 3 sustainable actions',
        unlocked: totals.count >= 3,
        progress: `${Math.min(3, totals.count)}/3`,
      },
      {
        id: 'b-commute',
        title: 'Clean Commuter',
        requirement: 'Log 3 low-emission commutes',
        unlocked: totals.transportCount >= 3,
        progress: `${Math.min(3, totals.transportCount)}/3`,
      },
      {
        id: 'b-co2',
        title: '10 kg Carbon Saver',
        requirement: 'Avoid 10 kg of CO₂ emissions',
        unlocked: totals.co2 >= 10,
        progress: `${Math.min(10, totals.co2).toFixed(1)}/10 kg`,
      },
      {
        id: 'b-indoor',
        title: 'Indoor Air Steward',
        requirement: 'Complete 2 indoor air care habits',
        unlocked: totals.indoorCount >= 2,
        progress: `${Math.min(2, totals.indoorCount)}/2`,
      },
      {
        id: 'b-community',
        title: 'Neighborhood Voice',
        requirement: 'Contribute 2 community actions',
        unlocked: totals.communityCount >= 2,
        progress: `${Math.min(2, totals.communityCount)}/2`,
      },
      {
        id: 'b-score',
        title: 'Canopy Champion',
        requirement: 'Reach 300 Personal Green Score',
        unlocked: totals.score >= 300,
        progress: `${Math.min(300, totals.score)}/300 pts`,
      },
    ],
    [totals],
  );

  function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const co2 = Math.max(0.1, Math.min(100, Number(co2SavedKg) || 1));
    onLogActivity({
      title: clean,
      category,
      co2SavedKg: co2,
      greenPoints: Math.max(10, Math.round(co2 * 14)),
    });
    setTitle('');
    setCo2SavedKg('2.0');
  }

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
          My Personal Sustainability Impact
        </h1>
        <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mt-1">
          Track everyday sustainable choices, estimated CO₂ avoided, and monthly environmental milestones.
        </p>
      </div>

      {/* Top KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="organic-card rounded-2xl p-5">
          <div className="text-xs text-[#55675C] dark:text-[#9CB0A3]">Personal Green Score</div>
          <div className="font-mono text-3xl font-semibold tabular-nums text-[#23533A] dark:text-[#7AC69B] mt-1">
            {totals.score}
          </div>
          <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-1">
            Earned from verified daily habits
          </p>
        </div>

        <div className="organic-card rounded-2xl p-5">
          <div className="text-xs text-[#55675C] dark:text-[#9CB0A3]">Estimated CO₂ Avoided</div>
          <div className="font-mono text-3xl font-semibold tabular-nums text-[#1A241E] dark:text-[#F1F4EC] mt-1">
            {totals.co2} <span className="text-sm font-normal">kg</span>
          </div>
          <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-1">
            Approx. {totals.trees} tree-years absorbed
          </p>
        </div>

        <div className="organic-card rounded-2xl p-5">
          <div className="text-xs text-[#55675C] dark:text-[#9CB0A3]">Logged Green Actions</div>
          <div className="font-mono text-3xl font-semibold tabular-nums text-[#1A241E] dark:text-[#F1F4EC] mt-1">
            {totals.count}
          </div>
          <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-1">
            Saved locally on your device
          </p>
        </div>

        <div className="organic-card rounded-2xl p-5">
          <div className="text-xs text-[#55675C] dark:text-[#9CB0A3]">Achievement Badges</div>
          <div className="font-mono text-3xl font-semibold tabular-nums text-[#1A241E] dark:text-[#F1F4EC] mt-1">
            {badges.filter((b) => b.unlocked).length}/{badges.length}
          </div>
          <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-1">
            Milestones unlocked
          </p>
        </div>
      </section>

      {/* Progress Chart + Quick Logger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 organic-card rounded-3xl p-6">
          <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-1">
            Environmental Progress
          </h2>
          <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mb-5">
            Estimated CO₂ emissions avoided (kg) across recent logged dates
          </p>

          <div className="h-64 w-full">
            {progressData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={progressData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(115, 134, 121, 0.18)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#63756A' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#63756A' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #DCE0D3',
                      backgroundColor: '#FFFFFF',
                      color: '#1A241E',
                      fontSize: 12,
                    }}
                    formatter={(val: any) => [`${val} kg CO₂`, 'Avoided']}
                  />
                  <Bar dataKey="co2" fill="#23533A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[#55675C] dark:text-[#9CB0A3]">
                Log your first sustainable activity to track monthly progress.
              </div>
            )}
          </div>
        </section>

        {/* Log Activity Form */}
        <section className="lg:col-span-5 organic-card rounded-3xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
              Log a Sustainable Action
            </h2>
            <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5">
              Tap a quick habit or enter your own eco-friendly action.
            </p>
          </div>

          <div className="space-y-2">
            {QUICK_ACTIVITIES.map((q) => (
              <button
                key={q.title}
                type="button"
                onClick={() => onLogActivity(q)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#131C17] border border-[#E4E6DC] dark:border-[#2B3B32] hover:border-[#23533A] dark:hover:border-[#68B388] text-left flex items-center justify-between gap-3 transition-colors"
              >
                <span className="text-xs font-medium text-[#1A241E] dark:text-[#F1F4EC] truncate">
                  {q.title}
                </span>
                <span className="font-mono text-xs text-[#23533A] dark:text-[#7AC69B] shrink-0 tabular-nums">
                  +{q.co2SavedKg} kg
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={handleAddCustom} className="pt-4 border-t border-[#ECEEE5] dark:border-[#26352C] space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Custom action (e.g., Carpooled to market)"
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SustainableActivityLog['category'])}
                className="min-h-[44px] px-3 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              >
                <option value="transport">Transport</option>
                <option value="energy">Home Energy</option>
                <option value="indoor">Indoor Care</option>
                <option value="community">Community</option>
              </select>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="100"
                value={co2SavedKg}
                onChange={(e) => setCo2SavedKg(e.target.value)}
                aria-label="Estimated CO2 saved in kg"
                className="min-h-[44px] px-3 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm font-mono tabular-nums text-[#1A241E] dark:text-[#F1F4EC]"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Record Custom Action</span>
            </button>
          </form>
        </section>
      </div>

      {/* Achievement Badges */}
      <section className="organic-card rounded-3xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Award className="w-5 h-5 text-[#23533A] dark:text-[#68B388]" />
          <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
            Achievement Badges
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`rounded-2xl p-4 border transition-colors ${
                b.unlocked
                  ? 'bg-[#EFF6F1] dark:bg-[#1A2D23] border-[#C5DEC9] dark:border-[#2E5440]'
                  : 'bg-[#FAF9F5] dark:bg-[#141D18] border-[#E4E6DC] dark:border-[#27362E] opacity-80'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC] flex items-center gap-1.5">
                  {b.unlocked ? (
                    <CheckCircle2 className="w-4 h-4 text-[#23533A] dark:text-[#7AC69B]" />
                  ) : (
                    <Leaf className="w-4 h-4 text-[#7D8F83]" />
                  )}
                  <span>{b.title}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-[#4D5E53] dark:text-[#A6B8AC]">
                  {b.progress}
                </span>
              </div>
              <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC]">{b.requirement}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Activity Ledger */}
      <section className="organic-card rounded-3xl p-6">
        <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-4">
          Recent Activity Log
        </h2>
        <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
          {logs.map((entry) => (
            <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#1A241E] dark:text-[#F1F4EC] truncate">
                  {entry.title}
                </div>
                <div className="text-xs text-[#55675C] dark:text-[#9CB0A3] capitalize">
                  {entry.category} · {entry.date}
                </div>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-semibold text-[#23533A] dark:text-[#7AC69B]">
                    -{entry.co2SavedKg.toFixed(1)} kg CO₂
                  </div>
                  <div className="text-[11px] text-[#55675C] dark:text-[#9CB0A3]">
                    +{entry.greenPoints} pts
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteLog(entry.id)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#788A7E] hover:text-[#9B222C]"
                  aria-label={`Delete ${entry.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
