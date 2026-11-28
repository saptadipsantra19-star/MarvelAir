import React, { useState } from 'react';
import {
  Users,
  Plus,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  HeartPulse,
  X,
} from 'lucide-react';
import type { EnvironmentSnapshot, FamilyBrief, FamilyMember } from '../types';
import { apiFetch, ApiError, getAqiTone } from '../utils/api';

interface FamilyGuardianViewProps {
  token: string;
  env: EnvironmentSnapshot | null;
  members: FamilyMember[];
  brief: FamilyBrief | null;
  onSaveMembers: (next: FamilyMember[]) => void;
  onSaveBrief: (next: FamilyBrief | null) => void;
}

const SENSITIVITY_OPTIONS = [
  'Mild asthma',
  'Seasonal pollen',
  'Sensitive to fine dust',
  'Heart sensitivity',
  'Expectant parent',
  'Outdoor athlete',
];

export function FamilyGuardianView({
  token,
  env,
  members,
  brief,
  onSaveMembers,
  onSaveBrief,
}: FamilyGuardianViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [ageGroup, setAgeGroup] = useState<'child' | 'adult' | 'elderly'>('child');
  const [age, setAge] = useState('9');
  const [sensitivities, setSensitivities] = useState<string[]>([]);
  const [routineNote, setRoutineNote] = useState('');

  const [loadingBrief, setLoadingBrief] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aqi = env?.airQuality?.aqi ?? 45;
  const tone = getAqiTone(aqi);
  const hasSensitiveMember = members.some(
    (m) => m.ageGroup !== 'adult' || m.sensitivities.length > 0,
  );

  function toggleSensitivity(label: string) {
    setSensitivities((prev) =>
      prev.includes(label) ? prev.filter((s) => s !== label) : [...prev, label],
    );
  }

  function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const newMember: FamilyMember = {
      id: `fam_${Date.now()}`,
      name: name.trim(),
      ageGroup,
      age: Math.max(0, Math.min(115, Number(age) || 30)),
      sensitivities,
      dailyRoutineNote: routineNote.trim() || 'Everyday neighborhood activities',
    };
    onSaveMembers([...members, newMember]);
    setName('');
    setAge('30');
    setAgeGroup('adult');
    setSensitivities([]);
    setRoutineNote('');
    setShowAdd(false);
  }

  function handleRemoveMember(id: string) {
    onSaveMembers(members.filter((m) => m.id !== id));
  }

  async function handleRefreshBrief() {
    if (members.length === 0) return;
    setLoadingBrief(true);
    setError(null);
    try {
      const data = await apiFetch<Omit<FamilyBrief, 'generatedAt'>>('/api/ai/family-brief', {
        method: 'POST',
        token,
        body: {
          members,
          outdoorContext: {
            location: env?.location?.name,
            aqi: env?.airQuality?.aqi,
            category: env?.airQuality?.category,
            pm25: env?.airQuality?.pm25,
            pm10: env?.airQuality?.pm10,
            dominantPollutant: env?.airQuality?.dominantPollutant,
            weather: env?.weather,
          },
        },
      });
      onSaveBrief({
        ...data,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to refresh family guidance right now.');
    } finally {
      setLoadingBrief(false);
    }
  }

  function getBaselineAdvice(member: FamilyMember): {
    status: string;
    limit: string;
    tip: string;
  } {
    const recs = env?.airQuality?.healthRecommendations || {};
    const sensitive = member.sensitivities.length > 0;

    if (member.ageGroup === 'child') {
      return {
        status: aqi <= 50 ? 'Safe for Play' : aqi <= 100 ? 'Park-Preferred' : 'Limit Outdoors',
        limit: aqi <= 50 ? 'No outdoor restrictions' : aqi <= 100 ? 'Up to 60 mins away from traffic' : 'Short outdoor breaks only',
        tip:
          recs.children ||
          (aqi <= 60
            ? 'Fresh conditions for school walks and playground activity.'
            : 'Choose shaded parks away from main roadways for afternoon play.'),
      };
    }

    if (member.ageGroup === 'elderly') {
      return {
        status: aqi <= 45 ? 'Comfortable' : aqi <= 95 ? 'Gentle Pace' : 'Stay Indoors',
        limit: aqi <= 45 ? 'Regular walks are fine' : aqi <= 95 ? 'Morning strolls preferred' : 'Indoor filtered air recommended',
        tip:
          recs.elderly ||
          (aqi <= 55
            ? 'Comfortable air for gardening and leisurely walks.'
            : 'Keep walks short during cleaner morning hours and keep windows closed near busy streets.'),
      };
    }

    return {
      status: aqi <= (sensitive ? 55 : 85) ? 'Clear' : aqi <= 125 ? 'Moderate Caution' : 'Protective Mode',
      limit: aqi <= 75 ? 'Normal commute & workouts' : aqi <= 120 ? 'Avoid prolonged roadside jogging' : 'Shift strenuous workouts indoors',
      tip:
        (sensitive ? recs.lungDiseasePopulation : recs.generalPopulation) ||
        'Follow cleaner morning or evening windows for outdoor workouts.',
    };
  }

  return (
    <div className="space-y-7">
      {/* Household Air Safety Overview */}
      <section className="organic-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] flex items-center gap-2 mb-1">
              <span>Family Safety Guardian</span>
              <span aria-hidden="true">·</span>
              <span>{members.length} household {members.length === 1 ? 'profile' : 'profiles'}</span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
              {brief?.householdHeadline ||
                (aqi > 100
                  ? 'Protective air precautions active for your household'
                  : hasSensitiveMember && aqi > 60
                    ? 'Gentle precautions recommended for sensitive family members'
                    : 'Comfortable air quality across your household today')}
            </h1>
            <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mt-2 leading-relaxed">
              Current readings in {env?.location?.name || 'your area'}:{' '}
              <strong className={`font-mono tabular-nums ${tone.textClass}`}>AQI {aqi} ({tone.label})</strong> · PM2.5{' '}
              <span className="font-mono tabular-nums">{env?.airQuality?.pm25?.toFixed(1) ?? '—'} µg/m³</span> · UV{' '}
              <span className="font-mono tabular-nums">{env?.weather?.uvIndex ?? '—'}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRefreshBrief}
              disabled={loadingBrief || members.length === 0}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loadingBrief ? 'animate-spin' : ''}`} />
              <span>{loadingBrief ? 'Updating Brief...' : 'Personalize Daily Brief'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE0D3] dark:border-[#2F4137] bg-white dark:bg-[#18221D] text-xs font-semibold text-[#1A241E] dark:text-[#F1F4EC] hover:border-[#23533A] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {showAdd ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showAdd ? 'Cancel' : 'Add Member'}</span>
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs text-[#9B222C] dark:text-[#F29BA2]">
            {error}
          </p>
        )}

        {/* Family-wide alert banner when AQI elevated */}
        {aqi > 85 && (
          <div className="mt-5 pt-4 border-t border-[#ECEEE5] dark:border-[#26352C] flex items-start gap-3 text-sm text-[#9B4713] dark:text-[#F4A171]">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <p>
              <strong>Family-Wide Alert:</strong> Particulate levels are elevated. Remind children and older relatives to stay away from congested street edges and keep living-room windows closed until {env?.airQuality?.bestOutdoorWindow || 'air clears'}.
            </p>
          </div>
        )}
      </section>

      {/* Add Member Drawer Form */}
      {showAdd && (
        <form onSubmit={handleAddMember} className="organic-card rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
            Add a Family Member Profile
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="fam-name" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Name
              </label>
              <input
                id="fam-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Leo"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              />
            </div>

            <div>
              <label htmlFor="fam-group" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Life Stage
              </label>
              <select
                id="fam-group"
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value as 'child' | 'adult' | 'elderly')}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              >
                <option value="child">Child</option>
                <option value="adult">Adult</option>
                <option value="elderly">Elderly / Senior</option>
              </select>
            </div>

            <div>
              <label htmlFor="fam-age" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Age
              </label>
              <input
                id="fam-age"
                type="number"
                min={0}
                max={115}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm font-mono tabular-nums text-[#1A241E] dark:text-[#F1F4EC]"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-2">
              Respiratory or Activity Sensitivities (Select any that apply)
            </p>
            <div className="flex flex-wrap gap-2">
              {SENSITIVITY_OPTIONS.map((opt) => {
                const active = sensitivities.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => toggleSensitivity(opt)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#23533A] text-white border-[#23533A] dark:bg-[#68B388] dark:text-[#111814] dark:border-[#68B388]'
                        : 'bg-[#FAF9F5] dark:bg-[#131C17] text-[#35463B] dark:text-[#D1DDD5] border-[#DCE0D3] dark:border-[#2F4137]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="fam-note" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
              Daily Outdoor Routine Note
            </label>
            <input
              id="fam-note"
              type="text"
              value={routineNote}
              onChange={(e) => setRoutineNote(e.target.value)}
              placeholder="e.g., Walks to school at 8 AM, soccer practice at 4 PM"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm"
            >
              Save Family Member
            </button>
          </div>
        </form>
      )}

      {/* Family Members Grid */}
      {members.length === 0 ? (
        <section className="organic-card rounded-3xl p-10 text-center">
          <Users className="w-10 h-10 text-[#23533A] dark:text-[#68B388] mx-auto mb-3 opacity-80" />
          <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-1">
            Add your household members
          </h2>
          <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] mb-5 max-w-md mx-auto">
            Create profiles for children, adults, and seniors to view tailored outdoor limits and respiratory precautions on one calm dashboard.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#23533A] text-white dark:bg-[#68B388] dark:text-[#111814] font-semibold text-sm"
          >
            Add First Profile
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {members.map((member) => {
            const customAdvice = brief?.memberAdvice?.find((a) => a.memberId === member.id);
            const baseline = getBaselineAdvice(member);
            const statusText = customAdvice?.riskStatus || baseline.status;
            const limitText = customAdvice?.outdoorLimit || baseline.limit;
            const tipText = customAdvice?.actionTip || baseline.tip;

            return (
              <article
                key={member.id}
                className="organic-card rounded-3xl p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#55675C] dark:text-[#9CB0A3] capitalize">
                        {member.ageGroup === 'elderly' ? 'Senior' : member.ageGroup} · Age {member.age}
                      </p>
                      <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                        {member.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.id)}
                      className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-[#788A7E] hover:text-[#9B222C] transition-colors"
                      aria-label={`Remove ${member.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {member.sensitivities.length > 0 && (
                    <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-2 flex items-start gap-1.5">
                      <HeartPulse className="w-3.5 h-3.5 text-[#23533A] dark:text-[#68B388] shrink-0 mt-0.5" />
                      <span>{member.sensitivities.join(' · ')}</span>
                    </p>
                  )}

                  <div className="mt-4 pt-4 border-t border-[#ECEEE5] dark:border-[#26352C] space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#55675C] dark:text-[#9CB0A3]">Today’s status</span>
                      <span className="font-semibold text-[#23533A] dark:text-[#7AC69B] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{statusText}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#55675C] dark:text-[#9CB0A3]">Outdoor window</span>
                      <span className="font-medium text-[#1A241E] dark:text-[#F1F4EC] text-right">
                        {limitText}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-[#35463B] dark:text-[#D5E1D9] leading-relaxed">
                    {tipText}
                  </p>
                </div>

                <p className="text-xs text-[#617367] dark:text-[#8DA194] pt-3 border-t border-[#ECEEE5] dark:border-[#26352C]">
                  Routine: {member.dailyRoutineNote}
                </p>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
