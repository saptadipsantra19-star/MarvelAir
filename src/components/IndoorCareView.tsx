import React, { useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Wind,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Leaf,
  Trash2,
} from 'lucide-react';
import type { EnvironmentSnapshot, IndoorAssessmentResult } from '../types';
import { apiFetch, ApiError } from '../utils/api';
import { ResilientImage } from './BotanicalAccents';

interface IndoorCareViewProps {
  token: string;
  env: EnvironmentSnapshot | null;
  assessments: IndoorAssessmentResult[];
  onSaveAssessments: (next: IndoorAssessmentResult[]) => void;
}

export function IndoorCareView({
  token,
  env,
  assessments,
  onSaveAssessments,
}: IndoorCareViewProps) {
  const [roomName, setRoomName] = useState('Main Kitchen & Dining');
  const [roomType, setRoomType] = useState('Kitchen');
  const [cookingFuel, setCookingFuel] = useState('Gas stove');
  const [ventilation, setVentilation] = useState('One window + range hood');
  const [humidityFeel, setHumidityFeel] = useState('Balanced');
  const [hasPurifier, setHasPurifier] = useState(false);
  const [notes, setNotes] = useState('');

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string>('image/jpeg');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(assessments[0]?.id || null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeResult = assessments.find((a) => a.id === selectedId) || assessments[0] || null;
  const outdoorAqi = env?.airQuality?.aqi ?? 45;

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Please choose a photo smaller than 4 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setPhotoPreview(dataUrl);
      setPhotoBase64(base64);
      setPhotoMime(file.type);
    };
    reader.readAsDataURL(file);
  }

  async function handleRunDetective(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const data = await apiFetch<
        Omit<IndoorAssessmentResult, 'id' | 'roomName' | 'roomType' | 'analyzedAt' | 'hasPhoto'>
      >('/api/ai/indoor-analyze', {
        method: 'POST',
        token,
        body: {
          imageBase64: photoBase64 || undefined,
          mimeType: photoBase64 ? photoMime : undefined,
          roomProfile: {
            roomName: roomName.trim() || roomType,
            roomType,
            cookingFuel,
            ventilation,
            humidityFeel,
            hasPurifier,
            notes: notes.trim(),
          },
          outdoorContext: {
            city: env?.location?.name,
            aqi: env?.airQuality?.aqi,
            pm25: env?.airQuality?.pm25,
            humidity: env?.weather?.humidity,
            temperatureC: env?.weather?.temperatureC,
          },
        },
      });

      const record: IndoorAssessmentResult = {
        id: `ind_${Date.now()}`,
        roomName: roomName.trim() || roomType,
        roomType,
        analyzedAt: new Date().toISOString(),
        hasPhoto: Boolean(photoBase64),
        ...data,
      };

      const nextList = [record, ...assessments].slice(0, 12);
      onSaveAssessments(nextList);
      setSelectedId(record.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to analyze this room right now.');
    } finally {
      setLoading(false);
    }
  }

  function handleDeleteAssessment(id: string) {
    const next = assessments.filter((a) => a.id !== id);
    onSaveAssessments(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id || null);
    }
  }

  return (
    <div className="space-y-7">
      {/* Banner Header */}
      <section className="organic-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
            Smart Indoor Pollution Detective
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-2">
            Indoor Air Care & Room Assessment
          </h1>
          <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] leading-relaxed mb-5">
            Upload a photograph of your kitchen, bedroom, or living space—or describe your room—to uncover hidden household pollution sources and get ventilation and purifier recommendations matched to today’s outdoor air.
          </p>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-4 border-t border-[#ECEEE5] dark:border-[#26352C] text-xs">
            <div>
              <span className="text-[#55675C] dark:text-[#9CB0A3]">Outdoor AQI right now: </span>
              <strong className="font-mono tabular-nums text-[#1A241E] dark:text-[#F1F4EC]">
                {outdoorAqi}
              </strong>
            </div>
            <div>
              <span className="text-[#55675C] dark:text-[#9CB0A3]">Window guidance: </span>
              <strong className="text-[#23533A] dark:text-[#7AC69B]">
                {outdoorAqi <= 65
                  ? 'Safe to cross-ventilate 15–20 mins'
                  : outdoorAqi <= 105
                    ? 'Ventilate briefly during off-peak traffic'
                    : 'Keep windows sealed; run HEPA filtration'}
              </strong>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[210px]">
          <ResilientImage
            src="/src/assets/images/indoor_living_plants_1795876819051.jpg"
            alt="Sunlit room with monstera, snake plant, and peace lily beside an open window"
            fallbackTitle="Indoor Sanctuary"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Room Photo & Questionnaire Form */}
        <form onSubmit={handleRunDetective} className="lg:col-span-5 organic-card rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
            Inspect a Room or Kitchen
          </h2>

          {/* Photo upload drop area */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            {photoPreview ? (
              <div className="relative rounded-2xl overflow-hidden border border-[#DCE0D3] dark:border-[#2F4137]">
                <img
                  src={photoPreview}
                  alt="Selected room for indoor air inspection"
                  className="w-full h-44 object-cover"
                />
                <div className="p-2.5 bg-[#FAF9F5] dark:bg-[#131C17] flex items-center justify-between gap-2">
                  <span className="text-xs text-[#4D5E53] dark:text-[#A6B8AC]">
                    Photo ready for inspection
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoPreview(null);
                      setPhotoBase64(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-xs font-medium text-[#9B222C] dark:text-[#F29BA2] hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[124px] rounded-2xl border border-dashed border-[#B9C5BC] dark:border-[#394D41] bg-[#FAF9F5] dark:bg-[#131C17] hover:border-[#23533A] dark:hover:border-[#68B388] p-4 flex flex-col items-center justify-center gap-2 transition-colors text-center"
              >
                <div className="flex items-center gap-2 text-[#23533A] dark:text-[#68B388]">
                  <Camera className="w-5 h-5" />
                  <Upload className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-[#1A241E] dark:text-[#F1F4EC]">
                  Upload Room or Kitchen Photo
                </span>
                <span className="text-xs text-[#5A6C60] dark:text-[#95A99C]">
                  Optional · JPEG, PNG, or WebP (max 4 MB)
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ind-name" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Room Name
              </label>
              <input
                id="ind-name"
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              />
            </div>

            <div>
              <label htmlFor="ind-type" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Space Type
              </label>
              <select
                id="ind-type"
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              >
                <option value="Kitchen">Kitchen</option>
                <option value="Living Room">Living Room</option>
                <option value="Bedroom">Bedroom</option>
                <option value="Home Office">Home Office</option>
                <option value="Nursery">Nursery / Kids Room</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ind-fuel" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Cooking / Heating Source
              </label>
              <select
                id="ind-fuel"
                value={cookingFuel}
                onChange={(e) => setCookingFuel(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              >
                <option value="Gas stove">Gas stove / burner</option>
                <option value="Induction / Electric">Induction / Electric</option>
                <option value="Wood / Incense / Candles">Candles / Incense / Fireplace</option>
                <option value="None in this room">None in this room</option>
              </select>
            </div>

            <div>
              <label htmlFor="ind-vent" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Ventilation Setup
              </label>
              <select
                id="ind-vent"
                value={ventilation}
                onChange={(e) => setVentilation(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              >
                <option value="Cross-ventilation (2+ windows)">Cross-ventilation (2+ windows)</option>
                <option value="One window + range hood">One window + range hood</option>
                <option value="Single window only">Single window only</option>
                <option value="Closed / AC recirculation">Mostly closed / AC only</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ind-hum" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
                Indoor Feel
              </label>
              <select
                id="ind-hum"
                value={humidityFeel}
                onChange={(e) => setHumidityFeel(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
              >
                <option value="Balanced">Balanced & dry</option>
                <option value="Damp or musty">Damp / steamy / musty</option>
                <option value="Dry & dusty">Dry & noticeably dusty</option>
                <option value="Stuffy odors">Stuffy or lingering cooking smell</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] flex items-center justify-between cursor-pointer text-sm">
                <span className="text-[#1A241E] dark:text-[#F1F4EC]">Air Purifier</span>
                <input
                  type="checkbox"
                  checked={hasPurifier}
                  onChange={(e) => setHasPurifier(e.target.checked)}
                  className="w-4 h-4 accent-[#23533A]"
                />
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="ind-notes" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1">
              Extra Notes (Optional)
            </label>
            <textarea
              id="ind-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Heavy carpets, pets, faces a main street, recent painting..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#111814] border border-[#DCE0D3] dark:border-[#2F4137] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-[#9B222C] dark:text-[#F29BA2]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Analyzing Room Air...' : 'Run Indoor Air Assessment'}</span>
          </button>
        </form>

        {/* Right: Assessment Results + Saved Rooms */}
        <div className="lg:col-span-7 space-y-5">
          {activeResult ? (
            <section className="organic-card rounded-3xl p-6 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#ECEEE5] dark:border-[#26352C]">
                <div>
                  <p className="text-xs text-[#55675C] dark:text-[#9CB0A3]">
                    {activeResult.roomType} · {activeResult.hasPhoto ? 'Photo + Profile Inspection' : 'Room Profile Inspection'}
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mt-0.5">
                    {activeResult.roomName}
                  </h2>
                </div>
                <div className="text-right">
                  <div className="font-mono text-4xl font-semibold tabular-nums text-[#23533A] dark:text-[#7AC69B]">
                    {Math.round(activeResult.indoorScore)}
                    <span className="text-base font-normal text-[#55675C] dark:text-[#9CB0A3]">/100</span>
                  </div>
                  <div className="text-xs font-semibold text-[#23533A] dark:text-[#7AC69B]">
                    {activeResult.rating}
                  </div>
                </div>
              </div>

              <p className="text-sm text-[#2E3F35] dark:text-[#D5E1D9] leading-relaxed">
                {activeResult.summary}
              </p>

              {/* Detected Pollution Sources */}
              <div>
                <h3 className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-3">
                  Identified Household Pollution Sources
                </h3>
                <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
                  {activeResult.detectedSources.map((src, i) => (
                    <div key={i} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                      <AlertCircle
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          src.riskLevel === 'Elevated'
                            ? 'text-[#B4232E] dark:text-[#F48790]'
                            : src.riskLevel === 'Moderate'
                              ? 'text-[#B26E0E] dark:text-[#F0C265]'
                              : 'text-[#23533A] dark:text-[#68B388]'
                        }`}
                      />
                      <div>
                        <div className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                          {src.source}{' '}
                          <span className="text-xs font-normal text-[#55675C] dark:text-[#9CB0A3]">
                            · {src.riskLevel} risk
                          </span>
                        </div>
                        <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5 leading-relaxed">
                          {src.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Ventilation & Purifier Recommendations */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#ECEEE5] dark:border-[#26352C]">
                <div>
                  <h3 className="text-xs font-semibold text-[#1A241E] dark:text-[#F1F4EC] flex items-center gap-1.5 mb-1.5">
                    <Wind className="w-4 h-4 text-[#23533A] dark:text-[#68B388]" />
                    <span>Ventilation Guidance</span>
                  </h3>
                  <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] leading-relaxed">
                    {activeResult.ventilationAdvice}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#1A241E] dark:text-[#F1F4EC] flex items-center gap-1.5 mb-1.5">
                    <Sparkles className="w-4 h-4 text-[#23533A] dark:text-[#68B388]" />
                    <span>Purifier Recommendation</span>
                  </h3>
                  <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] leading-relaxed">
                    {activeResult.purifierRecommendation}
                  </p>
                </div>
              </div>

              {/* Quick Actions & Botanical Plants */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#ECEEE5] dark:border-[#26352C]">
                <div>
                  <h3 className="text-xs font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-2">
                    Practical Improvements
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#4D5E53] dark:text-[#A6B8AC]">
                    {activeResult.quickActions.map((act, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#23533A] dark:text-[#68B388] shrink-0 mt-0.5" />
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-2">
                    Well-Suited Indoor Plants
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#4D5E53] dark:text-[#A6B8AC]">
                    {activeResult.recommendedPlants.map((pl, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Leaf className="w-3.5 h-3.5 text-[#23533A] dark:text-[#68B388] shrink-0 mt-0.5" />
                        <span>{pl}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ) : (
            <section className="organic-card rounded-3xl p-10 text-center">
              <Leaf className="w-10 h-10 text-[#23533A] dark:text-[#68B388] mx-auto mb-3 opacity-80" />
              <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-1.5">
                Ready to inspect your indoor air
              </h2>
              <p className="text-sm text-[#4D5E53] dark:text-[#A6B8AC] max-w-md mx-auto">
                Add a photo of your kitchen or room on the left—or complete the quick space profile—to receive a detailed indoor air report.
              </p>
            </section>
          )}

          {/* Saved Room History */}
          {assessments.length > 0 && (
            <section className="organic-card rounded-3xl p-5">
              <h3 className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC] mb-3">
                Saved Room Inspections ({assessments.length})
              </h3>
              <div className="divide-y divide-[#ECEEE5] dark:divide-[#26352C]">
                {assessments.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="flex-1 text-left min-w-0 py-1"
                    >
                      <div className="text-sm font-medium text-[#1A241E] dark:text-[#F1F4EC] truncate">
                        {item.roomName}
                      </div>
                      <div className="text-xs text-[#55675C] dark:text-[#9CB0A3]">
                        {item.roomType} · Score {Math.round(item.indoorScore)}/100 ·{' '}
                        {new Date(item.analyzedAt).toLocaleDateString()}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAssessment(item.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#6A7C71] hover:text-[#9B222C] transition-colors"
                      aria-label={`Delete ${item.roomName} assessment`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
