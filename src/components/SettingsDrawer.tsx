import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Moon,
  Sun,
  LogOut,
  Trash2,
  Download,
  Volume2,
  Eye,
  Sliders,
} from 'lucide-react';
import type {
  AccessibilitySettings,
  ActiveSession,
  LifestylePreferences,
  UserLocalWorkspace,
} from '../types';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  session: ActiveSession;
  workspace: UserLocalWorkspace;
  onUpdateAccessibility: (next: AccessibilitySettings) => void;
  onUpdateLifestyle: (next: LifestylePreferences) => void;
  onClearLocalData: () => void;
  onSignOut: () => void;
}

export function SettingsDrawer({
  open,
  onClose,
  session,
  workspace,
  onUpdateAccessibility,
  onUpdateLifestyle,
  onClearLocalData,
  onSignOut,
}: SettingsDrawerProps) {
  const { accessibility, lifestyle } = workspace;

  function handleExportData() {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marvel-air-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Profile and Settings"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-[#FAF9F5] dark:bg-transparent dark-glass-surface border-l border-[#E4E6DC] dark:border-white/15 shadow-2xl flex flex-col"
          >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E4E6DC] dark:border-white/12 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC] truncate">
              {session.name}
            </h2>
            <p className="text-xs text-[#55675C] dark:text-[#9CB0A3] truncate">{session.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#4D5E53] dark:text-[#A6B8AC] hover:bg-[#ECEEE5] dark:hover:bg-white/10 transition-colors"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-7">
          {/* Appearance & Display */}
          <section aria-labelledby="settings-appearance">
            <h3
              id="settings-appearance"
              className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC] flex items-center gap-2 mb-3"
            >
              <Eye className="w-4 h-4 text-[#23533A] dark:text-[#68B388]" />
              <span>Display & Accessibility</span>
            </h3>

            {/* Theme toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#ECEEE5] dark:bg-white/6 dark:border dark:border-white/10 mb-4">
              <button
                type="button"
                onClick={() => onUpdateAccessibility({ ...accessibility, theme: 'light' })}
                className={`min-h-[42px] rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                  accessibility.theme === 'light'
                    ? 'bg-white text-[#1A241E] shadow-xs'
                    : 'text-[#4D5E53] dark:text-[#A6B8AC]'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>Normal Mode</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateAccessibility({ ...accessibility, theme: 'dark' })}
                className={`min-h-[42px] rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                  accessibility.theme === 'dark'
                    ? 'bg-[#2B3E33] text-white shadow-xs'
                    : 'text-[#4D5E53] dark:text-[#A6B8AC]'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>Dark Mode</span>
              </button>
            </div>

            {/* Font size */}
            <div className="mb-4">
              <p className="text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-2">
                Text Size
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['standard', 'Standard'],
                    ['large', 'Large'],
                    ['xlarge', 'Extra Large'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateAccessibility({ ...accessibility, fontSize: val })}
                    className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                      accessibility.fontSize === val
                        ? 'bg-[#23533A] text-white border-[#23533A] dark:bg-[#68B388] dark:text-[#111814] dark:border-[#68B388]'
                        : 'bg-white dark:bg-[#18221D] text-[#35463B] dark:text-[#CFDCD3] border-[#E4E6DC] dark:border-[#2B3B32]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggle switches */}
            <div className="space-y-2.5">
              <ToggleRow
                label="High Contrast Borders & Text"
                description="Strengthens visual contrast for bright daylight or low-vision reading."
                checked={accessibility.highContrast}
                onChange={(v) => onUpdateAccessibility({ ...accessibility, highContrast: v })}
              />
              <ToggleRow
                label="Reduced Motion"
                description="Minimizes transitions and movement across charts and drawers."
                checked={accessibility.reducedMotion}
                onChange={(v) => onUpdateAccessibility({ ...accessibility, reducedMotion: v })}
              />
              <ToggleRow
                label="Reading-Friendly Spacing"
                description="Increases letter spacing and line height for comfortable scanning."
                checked={accessibility.dyslexiaSpacing}
                onChange={(v) => onUpdateAccessibility({ ...accessibility, dyslexiaSpacing: v })}
              />
              <ToggleRow
                label="Auto-Read Advisor Replies"
                description="Automatically reads Air Quality Advisor guidance aloud."
                icon={<Volume2 className="w-3.5 h-3.5" />}
                checked={accessibility.voiceAutoRead}
                onChange={(v) => onUpdateAccessibility({ ...accessibility, voiceAutoRead: v })}
              />
            </div>
          </section>

          <hr className="border-[#E4E6DC] dark:border-[#2B3B32]" />

          {/* Lifestyle Preferences (Background Engine) */}
          <section aria-labelledby="settings-lifestyle">
            <h3
              id="settings-lifestyle"
              className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC] flex items-center gap-2 mb-3"
            >
              <Sliders className="w-4 h-4 text-[#23533A] dark:text-[#68B388]" />
              <span>Lifestyle & Alert Preferences</span>
            </h3>

            <div className="space-y-4">
              <div>
                <label htmlFor="pref-commute" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1.5">
                  Primary Commute Mode
                </label>
                <select
                  id="pref-commute"
                  value={lifestyle.commuteMode}
                  onChange={(e) =>
                    onUpdateLifestyle({
                      ...lifestyle,
                      commuteMode: e.target.value as LifestylePreferences['commuteMode'],
                    })
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#18221D] border border-[#DCE0D3] dark:border-[#2B3B32] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
                >
                  <option value="car">Personal Car</option>
                  <option value="transit">Public Transit</option>
                  <option value="bike">Bicycle / E-Bike</option>
                  <option value="walk">Walking</option>
                  <option value="remote">Work from Home</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pref-km" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1.5">
                    Daily Distance (km)
                  </label>
                  <input
                    id="pref-km"
                    type="number"
                    min={0}
                    max={250}
                    value={lifestyle.dailyCommuteKm}
                    onChange={(e) =>
                      onUpdateLifestyle({
                        ...lifestyle,
                        dailyCommuteKm: Math.max(0, Math.min(250, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#18221D] border border-[#DCE0D3] dark:border-[#2B3B32] text-sm font-mono tabular-nums text-[#1A241E] dark:text-[#F1F4EC]"
                  />
                </div>

                <div>
                  <label htmlFor="pref-threshold" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1.5">
                    AQI Alert Level
                  </label>
                  <input
                    id="pref-threshold"
                    type="number"
                    min={25}
                    max={300}
                    step={5}
                    value={lifestyle.alertThresholdAqi}
                    onChange={(e) =>
                      onUpdateLifestyle({
                        ...lifestyle,
                        alertThresholdAqi: Math.max(25, Math.min(300, Number(e.target.value) || 100)),
                      })
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#18221D] border border-[#DCE0D3] dark:border-[#2B3B32] text-sm font-mono tabular-nums text-[#1A241E] dark:text-[#F1F4EC]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pref-exercise" className="block text-xs font-medium text-[#4D5E53] dark:text-[#A6B8AC] mb-1.5">
                  Preferred Exercise Time
                </label>
                <select
                  id="pref-exercise"
                  value={lifestyle.outdoorExercise}
                  onChange={(e) =>
                    onUpdateLifestyle({
                      ...lifestyle,
                      outdoorExercise: e.target.value as LifestylePreferences['outdoorExercise'],
                    })
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#18221D] border border-[#DCE0D3] dark:border-[#2B3B32] text-sm text-[#1A241E] dark:text-[#F1F4EC]"
                >
                  <option value="morning">Early Morning</option>
                  <option value="midday">Midday</option>
                  <option value="evening">Evening</option>
                  <option value="indoor">Mostly Indoors</option>
                </select>
              </div>

              <ToggleRow
                label="Home HEPA Air Purifier"
                description="Tailors ventilation and indoor care advice around your filtration setup."
                checked={lifestyle.hasPurifier}
                onChange={(v) => onUpdateLifestyle({ ...lifestyle, hasPurifier: v })}
              />
            </div>
          </section>

          <hr className="border-[#E4E6DC] dark:border-[#2B3B32]" />

          {/* Local Storage Data Controls */}
          <section className="space-y-2.5">
            <p className="text-xs text-[#55675C] dark:text-[#9CB0A3]">
              All profiles, routines, assessments, and logs are saved locally on this browser.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportData}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE0D3] dark:border-[#2B3B32] bg-white dark:bg-[#18221D] text-xs font-medium text-[#2A3B31] dark:text-[#D5E1D9] hover:border-[#23533A] flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Export Backup</span>
              </button>
              <button
                type="button"
                onClick={onClearLocalData}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E8C5C8] dark:border-[#5D2A2F] bg-[#FCF2F3] dark:bg-[#2F181A] text-xs font-medium text-[#9B222C] dark:text-[#F29BA2] hover:opacity-90 flex items-center gap-2 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                <span>Reset Local Data</span>
              </button>
            </div>
          </section>
        </div>

        {/* Footer Sign Out */}
        <div className="px-6 py-4 border-t border-[#E4E6DC] dark:border-[#2B3B32]">
          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#23533A] hover:bg-[#1B422D] dark:bg-[#68B388] dark:hover:bg-[#7BC198] text-white dark:text-[#111814] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  icon,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  icon?: React.ReactNode;
}) {
  return (
    <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-white dark:bg-white/5 dark:backdrop-blur-md border border-[#E4E6DC] dark:border-white/12 cursor-pointer">
      <div className="min-w-0">
        <div className="text-sm font-medium text-[#1A241E] dark:text-[#F1F4EC] flex items-center gap-1.5">
          {icon}
          <span>{label}</span>
        </div>
        <p className="text-xs text-[#5A6C60] dark:text-[#96A99D] mt-0.5 leading-snug">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-11 h-6 rounded-full transition-colors mt-0.5 ${
          checked ? 'bg-[#23533A] dark:bg-[#68B388]' : 'bg-[#CDD3C7] dark:bg-[#324339]'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white dark:bg-[#111814] shadow-xs transition-transform ${
            checked ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  );
}
