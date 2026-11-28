import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Home,
  MessageCircle,
  CalendarClock,
  Wind,
  Users,
  Compass,
  Award,
  MapPin,
  Search,
  Bell,
  User,
  Navigation,
  X,
  Menu,
} from 'lucide-react';
import type {
  AccessibilitySettings,
  ActiveSession,
  EnvironmentSnapshot,
  LocationCoords,
  NavSection,
  SustainableActivityLog,
  UserLocalWorkspace,
} from './types';
import { apiFetch, ApiError } from './utils/api';
import {
  applyAccessibilityToDom,
  clearWorkspace,
  createDefaultWorkspace,
  loadGlobalAccessibility,
  loadWorkspace,
  saveGlobalAccessibility,
  saveWorkspace,
} from './utils/storage';
import { BotanicalLeafMark } from './components/BotanicalAccents';
import { AuthGate } from './components/AuthGate';
import { SettingsDrawer } from './components/SettingsDrawer';
import { HomeDashboard } from './components/HomeDashboard';
import { AssistantView } from './components/AssistantView';
import { RoutinePlanner } from './components/RoutinePlanner';
import { IndoorCareView } from './components/IndoorCareView';
import { FamilyGuardianView } from './components/FamilyGuardianView';
import { ExploreView } from './components/ExploreView';
import { ImpactDashboard } from './components/ImpactDashboard';

const NAV_ITEMS: Array<{ id: NavSection; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'assistant', label: 'AI Assistant', shortLabel: 'Advisor', icon: MessageCircle },
  { id: 'routine', label: 'My Routine', shortLabel: 'Routine', icon: CalendarClock },
  { id: 'indoor', label: 'Indoor Care', shortLabel: 'Indoor', icon: Wind },
  { id: 'family', label: 'Family', shortLabel: 'Family', icon: Users },
  { id: 'explore', label: 'Explore', shortLabel: 'Explore', icon: Compass },
  { id: 'impact', label: 'My Impact', shortLabel: 'Impact', icon: Award },
];

export default function App() {
  // Active session token lives strictly in JS memory (never written to localStorage)
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [globalA11y, setGlobalA11y] = useState<AccessibilitySettings>(() => loadGlobalAccessibility());
  const [workspace, setWorkspace] = useState<UserLocalWorkspace>(() => createDefaultWorkspace());
  const [activeNav, setActiveNav] = useState<NavSection>('home');

  // Environmental live snapshot
  const [env, setEnv] = useState<EnvironmentSnapshot | null>(null);
  const [envLoading, setEnvLoading] = useState(false);
  const [envError, setEnvError] = useState<string | null>(null);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '',
  );
  const [tileToken, setTileToken] = useState<string>('');

  // GMP Demo Quota Defense state (top-level so it survives unmounts)
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Overlays / Popovers
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  // Location Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationCoords[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  // Listen for Google Maps Platform quota events globally
  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Apply accessibility classes to <html>
  const effectiveA11y = session ? workspace.accessibility : globalA11y;
  useEffect(() => {
    applyAccessibilityToDom(effectiveA11y);
  }, [effectiveA11y]);

  // Persist workspace to localStorage whenever updated for the signed-in user
  const updateWorkspace = useCallback(
    (updater: (prev: UserLocalWorkspace) => UserLocalWorkspace) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        if (session) {
          saveWorkspace(session.email, next);
        }
        return next;
      });
    },
    [session],
  );

  // Fetch live environmental data from backend proxy
  const fetchEnvironment = useCallback(
    async (coords: { lat: number; lng: number }, token: string, refresh = false) => {
      setEnvLoading(true);
      setEnvError(null);
      try {
        const snap = await apiFetch<EnvironmentSnapshot>(
          `/api/env/snapshot?lat=${encodeURIComponent(coords.lat)}&lng=${encodeURIComponent(coords.lng)}${refresh ? '&refresh=1' : ''}`,
          { token },
        );
        setEnv(snap);
        if (snap.location?.name) {
          updateWorkspace((prev) => ({
            ...prev,
            location: snap.location,
          }));
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setSession(null);
          return;
        }
        setEnvError(err instanceof ApiError ? err.message : 'Unable to fetch real-time local data.');
      } finally {
        setEnvLoading(false);
      }
    },
    [updateWorkspace],
  );

  // Handle successful login
  const handleAuthenticated = useCallback((nextSession: ActiveSession) => {
    const loaded = loadWorkspace(nextSession.email);
    setSession(nextSession);
    setWorkspace(loaded);
    saveGlobalAccessibility(loaded.accessibility);

    // Fetch Maps JS config & scoped tile token + initial live environment
    apiFetch<{ apiKey: string; tileToken?: string }>('/api/maps/config', { token: nextSession.token })
      .then((cfg) => {
        if (cfg.apiKey) setMapsApiKey(cfg.apiKey);
        if (cfg.tileToken) setTileToken(cfg.tileToken);
      })
      .catch(() => {
        // Ignore if fallback key is already set
      });

    fetchEnvironment(loaded.location, nextSession.token);
  }, [fetchEnvironment]);

  async function handleSignOut() {
    if (session) {
      apiFetch('/api/auth/logout', { method: 'POST', token: session.token }).catch(() => {});
    }
    setSettingsOpen(false);
    setSession(null);
    setEnv(null);
  }

  function handleUpdateAccessibility(next: AccessibilitySettings) {
    setGlobalA11y(next);
    saveGlobalAccessibility(next);
    if (session) {
      updateWorkspace((prev) => ({ ...prev, accessibility: next }));
    }
  }

  function handleLogImpact(entry: Omit<SustainableActivityLog, 'id' | 'date'>) {
    const newLog: SustainableActivityLog = {
      ...entry,
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: new Date().toISOString().slice(0, 10),
    };
    updateWorkspace((prev) => ({
      ...prev,
      activityLogs: [newLog, ...prev.activityLogs],
    }));
  }

  async function handleGeocodeSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!session || searchQuery.trim().length < 2) return;
    setSearchingLoc(true);
    setLocError(null);
    try {
      const res = await apiFetch<{ results: LocationCoords[] }>(
        `/api/env/geocode?q=${encodeURIComponent(searchQuery.trim())}`,
        { token: session.token },
      );
      setSearchResults(res.results || []);
      if (!res.results?.length) {
        setLocError('No matching city or neighborhood found. Try another search.');
      }
    } catch (err) {
      setLocError(err instanceof ApiError ? err.message : 'Unable to search locations right now.');
    } finally {
      setSearchingLoc(false);
    }
  }

  function handleUseGpsLocation() {
    if (!session) return;
    if (!navigator.geolocation) {
      setLocError('Browser geolocation is unavailable on this device.');
      return;
    }
    setLocError(null);
    setSearchingLoc(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSearchingLoc(false);
        setLocationModalOpen(false);
        fetchEnvironment(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          session.token,
          true,
        );
      },
      () => {
        setSearchingLoc(false);
        setLocError('Location access was denied. You can search for your city below instead.');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  function selectLocation(loc: LocationCoords) {
    if (!session) return;
    updateWorkspace((prev) => ({ ...prev, location: loc }));
    setLocationModalOpen(false);
    setSearchResults([]);
    setSearchQuery('');
    fetchEnvironment(loc, session.token, true);
  }

  const userGreenScore = useMemo(
    () => workspace.activityLogs.reduce((sum, item) => sum + Number(item.greenPoints || 0), 0),
    [workspace.activityLogs],
  );

  const urgentAlertCount = useMemo(
    () => (env?.alerts || []).filter((a) => a.severity !== 'info').length,
    [env?.alerts],
  );

  // Quota banner rendered at top of viewport whenever GMP quota is reached
  const quotaBanner = gmpQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (!session) {
    return (
      <MotionConfig reducedMotion={effectiveA11y.reducedMotion ? 'always' : 'user'}>
        {quotaBanner}
        <AuthGate
          accessibility={globalA11y}
          onUpdateAccessibility={handleUpdateAccessibility}
          onAuthenticated={handleAuthenticated}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={effectiveA11y.reducedMotion ? 'always' : 'user'}>
    <div className="min-h-screen botanical-canvas text-[#1A241E] dark:text-[#F1F4EC] flex flex-col">
      {quotaBanner}

      <div className="flex-1 flex min-h-0">
        {/* Desktop Botanical Sidebar */}
        <aside className="hidden lg:flex lg:w-64 shrink-0 flex-col justify-between border-r border-[#E4E6DC] dark:border-white/10 bg-[#F7F6F0]/90 dark-glass-bar px-4 py-6 sticky top-0 h-screen">
          <div>
            {/* Brand Wordmark */}
            <button
              type="button"
              onClick={() => setActiveNav('home')}
              className="px-3 mb-7 flex items-center gap-2.5 text-left"
            >
              <BotanicalLeafMark className="w-7 h-7 shrink-0" />
              <span className="font-display text-xl font-semibold tracking-tight text-[#1A241E] dark:text-[#F1F4EC] whitespace-nowrap">
                Marvel Air
              </span>
            </button>

            {/* Primary 7-item Navigation */}
            <nav aria-label="Main navigation" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#23533A] text-white dark:bg-[#68B388] dark:text-[#111814] shadow-xs'
                        : 'text-[#3C4E43] dark:text-[#B9C9BF] hover:bg-[#EAECE3] dark:hover:bg-[#1E2B24]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Quiet Location Summary Footer inside Sidebar */}
          <div className="px-3 pt-4 border-t border-[#E4E6DC] dark:border-[#26352C]">
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="w-full text-left py-2 text-xs text-[#4D5E53] dark:text-[#A6B8AC] hover:text-[#23533A] dark:hover:text-[#7AC69B] transition-colors flex items-center gap-2"
            >
              <MapPin className="w-4 h-4 shrink-0 text-[#23533A] dark:text-[#68B388]" />
              <span className="truncate">{workspace.location.name}</span>
            </button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Compact Top Bar (Mobile <= 56px to stay well below 15% sticky height cap) */}
          <header className="sticky top-0 z-30 h-14 lg:h-16 px-4 sm:px-6 lg:px-8 bg-[#FAF9F5]/90 dark-glass-bar backdrop-blur-md border-b border-[#E4E6DC] dark:border-white/10 flex items-center justify-between gap-4">
            {/* Left: Mobile Brand or Desktop Location Trigger */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveNav('home')}
                className="lg:hidden flex items-center gap-2 shrink-0"
              >
                <BotanicalLeafMark className="w-6 h-6" />
                <span className="font-display text-lg font-semibold text-[#1A241E] dark:text-[#F1F4EC] whitespace-nowrap">
                  Marvel Air
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/80 dark:bg-[#18221D] border border-[#E4E6DC] dark:border-[#2B3B32] hover:border-[#23533A] dark:hover:border-[#68B388] text-xs font-medium text-[#2A3B31] dark:text-[#DDE7E0] flex items-center gap-1.5 min-w-0 max-w-[190px] sm:max-w-[300px] transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[#23533A] dark:text-[#68B388] shrink-0" />
                <span className="truncate">{workspace.location.name}</span>
              </button>
            </div>

            {/* Right: Alerts Popover + Profile Icon */}
            <div className="flex items-center gap-2 shrink-0 relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((v) => !v)}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-white/80 dark:bg-[#18221D] border border-[#E4E6DC] dark:border-[#2B3B32] hover:border-[#23533A] text-[#35463B] dark:text-[#D1DDD5] flex items-center justify-center relative transition-colors"
                aria-label="Pollution notifications"
              >
                <Bell className="w-4 h-4" />
                {urgentAlertCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#B25412] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                    {urgentAlertCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="min-h-[42px] px-3 rounded-xl bg-white/80 dark:bg-[#18221D] border border-[#E4E6DC] dark:border-[#2B3B32] hover:border-[#23533A] text-xs font-semibold text-[#1A241E] dark:text-[#F1F4EC] flex items-center gap-2 transition-colors whitespace-nowrap"
                aria-label="Open profile and accessibility settings"
              >
                <User className="w-4 h-4 text-[#23533A] dark:text-[#68B388]" />
                <span className="hidden sm:inline max-w-[110px] truncate">{session.name}</span>
              </button>

              {/* Smart Notification Popover */}
              <AnimatePresence>
                {alertsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute right-0 top-13 w-80 sm:w-96 rounded-2xl organic-card dark-glass-surface p-4 shadow-xl z-40"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                        Air Quality Notifications
                      </h3>
                      <button
                        type="button"
                        onClick={() => setAlertsOpen(false)}
                        className="p-1 text-[#55675C] hover:text-[#1A241E]"
                        aria-label="Close notifications"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="divide-y divide-[#ECEEE5] dark:divide-white/10 max-h-72 overflow-y-auto">
                      {(env?.alerts || []).map((al) => (
                        <div key={al.id} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="text-xs font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                            {al.title}
                          </div>
                          <p className="text-xs text-[#4D5E53] dark:text-[#A6B8AC] mt-0.5 leading-snug">
                            {al.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </header>

          {/* Page Content Viewport with Smooth Transitions */}
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeNav}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
            {activeNav === 'home' && (
              <HomeDashboard
                env={env}
                loading={envLoading}
                error={envError}
                lifestyle={workspace.lifestyle}
                onRefresh={() => fetchEnvironment(workspace.location, session.token, true)}
                onNavigate={setActiveNav}
              />
            )}

            {activeNav === 'assistant' && (
              <AssistantView
                token={session.token}
                env={env}
                lifestyle={workspace.lifestyle}
                familyMembers={workspace.familyMembers}
                accessibility={workspace.accessibility}
                messages={workspace.chatHistory}
                onUpdateMessages={(chatHistory) =>
                  updateWorkspace((prev) => ({ ...prev, chatHistory }))
                }
              />
            )}

            {activeNav === 'routine' && (
              <RoutinePlanner
                token={session.token}
                env={env}
                lifestyle={workspace.lifestyle}
                plans={workspace.routinePlans}
                onSavePlans={(routinePlans) =>
                  updateWorkspace((prev) => ({ ...prev, routinePlans }))
                }
                onLogImpact={handleLogImpact}
              />
            )}

            {activeNav === 'indoor' && (
              <IndoorCareView
                token={session.token}
                env={env}
                assessments={workspace.indoorAssessments}
                onSaveAssessments={(indoorAssessments) =>
                  updateWorkspace((prev) => ({ ...prev, indoorAssessments }))
                }
              />
            )}

            {activeNav === 'family' && (
              <FamilyGuardianView
                token={session.token}
                env={env}
                members={workspace.familyMembers}
                brief={workspace.familyBrief}
                onSaveMembers={(familyMembers) =>
                  updateWorkspace((prev) => ({ ...prev, familyMembers }))
                }
                onSaveBrief={(familyBrief) =>
                  updateWorkspace((prev) => ({ ...prev, familyBrief }))
                }
              />
            )}

            {activeNav === 'explore' && (
              <ExploreView
                token={session.token}
                tileToken={tileToken}
                mapsApiKey={mapsApiKey}
                env={env}
                userName={session.name}
                userGreenScore={userGreenScore}
                reports={workspace.communityReports}
                challenges={workspace.challenges}
                onSaveReports={(communityReports) =>
                  updateWorkspace((prev) => ({ ...prev, communityReports }))
                }
                onSaveChallenges={(challenges) =>
                  updateWorkspace((prev) => ({ ...prev, challenges }))
                }
                onLogImpact={handleLogImpact}
              />
            )}

            {activeNav === 'impact' && (
              <ImpactDashboard
                logs={workspace.activityLogs}
                onLogActivity={handleLogImpact}
                onDeleteLog={(id) =>
                  updateWorkspace((prev) => ({
                    ...prev,
                    activityLogs: prev.activityLogs.filter((l) => l.id !== id),
                  }))
                }
              />
            )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar (5 ergonomic touch targets >= 48px, frosted dark glass, smooth indicator) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FAF9F5]/95 dark-glass-bar backdrop-blur-xl border-t border-[#E4E6DC] dark:border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-15">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'assistant', label: 'Advisor', icon: MessageCircle },
              { id: 'routine', label: 'Routine', icon: CalendarClock },
              { id: 'explore', label: 'Explore', icon: Compass },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeNav === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.91 }}
                onClick={() => {
                  setActiveNav(tab.id);
                  setMobileMoreOpen(false);
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-[#23533A] dark:text-[#7AD4A2] font-semibold'
                    : 'text-[#5A6C60] dark:text-[#9AB0A3]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobileTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute top-1.5 w-10 h-7 rounded-full bg-[#23533A]/10 dark:bg-[#6DC090]/18"
                  />
                )}
                <Icon className="w-5 h-5 relative z-10" />
                <span className="text-[10px] leading-none relative z-10">{tab.label}</span>
              </motion.button>
            );
          })}

          <motion.button
            type="button"
            whileTap={{ scale: 0.91 }}
            onClick={() => setMobileMoreOpen((v) => !v)}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
              mobileMoreOpen || ['indoor', 'family', 'impact'].includes(activeNav)
                ? 'text-[#23533A] dark:text-[#7AD4A2] font-semibold'
                : 'text-[#5A6C60] dark:text-[#9AB0A3]'
            }`}
          >
            {['indoor', 'family', 'impact'].includes(activeNav) && (
              <motion.span
                layoutId="mobileTabPill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute top-1.5 w-10 h-7 rounded-full bg-[#23533A]/10 dark:bg-[#6DC090]/18"
              />
            )}
            <Menu className="w-5 h-5 relative z-10" />
            <span className="text-[10px] leading-none relative z-10">More</span>
          </motion.button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet for Indoor Care, Family, My Impact */}
      <AnimatePresence>
        {mobileMoreOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-xs flex items-end"
            onClick={() => setMobileMoreOpen(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="w-full rounded-t-3xl bg-[#FAF9F5] dark-glass-surface border-t border-[#E4E6DC] dark:border-white/12 p-5 pb-8 space-y-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-[#CFD5C8] dark:bg-white/25 rounded-full mx-auto mb-4" />
              {(
                [
                  { id: 'indoor', label: 'Indoor Care', desc: 'Room photo & ventilation detective', icon: Wind },
                  { id: 'family', label: 'Family', desc: 'Child, adult & senior air safety', icon: Users },
                  { id: 'impact', label: 'My Impact', desc: 'CO₂ avoided, green score & badges', icon: Award },
                ] as const
              ).map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04, duration: 0.2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-white dark:bg-white/[0.06] border border-[#E4E6DC] dark:border-white/12 flex items-center gap-3.5 text-left"
                  >
                    <Icon className="w-5 h-5 text-[#23533A] dark:text-[#6DC090] shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                        {item.label}
                      </div>
                      <div className="text-xs text-[#55675C] dark:text-[#9CB0A3]">{item.desc}</div>
                    </div>
                  </motion.button>
                );
              })}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Location Picker Modal */}
      <AnimatePresence>
        {locationModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setLocationModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Change location"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#FAF9F5] dark-glass-surface border border-[#E4E6DC] dark:border-white/14 p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold text-[#1A241E] dark:text-[#F1F4EC]">
                  Choose Location
                </h2>
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(false)}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#55675C] hover:bg-[#ECEEE5] dark:hover:bg-white/10"
                  aria-label="Close location picker"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleUseGpsLocation}
                disabled={searchingLoc}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#EAF2EC] hover:bg-[#DCEAE0] dark:bg-[#1F3328]/80 dark:hover:bg-[#273E31] text-[#1E4A33] dark:text-[#86CEA5] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Navigation className="w-4 h-4" />
                <span>Use My Current Location</span>
              </button>

              <form onSubmit={handleGeocodeSearch} className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search city or neighborhood..."
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-white dark:bg-black/30 border border-[#DCE0D3] dark:border-white/15 text-sm text-[#1A241E] dark:text-[#F1F4EC]"
                />
                <button
                  type="submit"
                  disabled={searchingLoc}
                  className="min-h-[46px] px-4 rounded-xl bg-[#23533A] dark:bg-[#6DC090] text-white dark:text-[#0C1611] flex items-center justify-center"
                  aria-label="Search city"
                >
                  <Search className="w-4 h-4" />
                </button>
              </form>

              {locError && (
                <p className="text-xs text-[#9B222C] dark:text-[#F29BA2]">{locError}</p>
              )}

              {searchResults.length > 0 && (
                <div className="divide-y divide-[#ECEEE5] dark:divide-white/10 max-h-56 overflow-y-auto">
                  {searchResults.map((res, idx) => (
                    <button
                      key={`${res.lat}-${res.lng}-${idx}`}
                      type="button"
                      onClick={() => selectLocation(res)}
                      className="w-full py-3 px-2 text-left text-sm text-[#1A241E] dark:text-[#F1F4EC] hover:text-[#23533A] dark:hover:text-[#7AC69B] flex items-center gap-2"
                    >
                      <MapPin className="w-4 h-4 text-[#23533A] dark:text-[#6DC090] shrink-0" />
                      <span className="truncate">{res.name}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#ECEEE5] dark:border-white/10">
                <p className="text-xs text-[#55675C] dark:text-[#9CB0A3] mb-2">Quick cities</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { name: 'San Francisco, CA', lat: 37.7749, lng: -122.4194 },
                    { name: 'London, UK', lat: 51.5072, lng: -0.1276 },
                    { name: 'New Delhi, India', lat: 28.6139, lng: 77.209 },
                    { name: 'Tokyo, Japan', lat: 35.6762, lng: 139.6503 },
                    { name: 'New York, NY', lat: 40.7128, lng: -74.006 },
                  ].map((city) => (
                    <button
                      key={city.name}
                      type="button"
                      onClick={() => selectLocation(city)}
                      className="min-h-[38px] px-3 py-1 rounded-xl bg-white dark:bg-white/[0.06] border border-[#DCE0D3] dark:border-white/12 text-xs text-[#2A3B31] dark:text-[#DDE7E0] hover:border-[#23533A]"
                    >
                      {city.name}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Profile, Lifestyle & Accessibility Settings Drawer */}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        session={session}
        workspace={workspace}
        onUpdateAccessibility={handleUpdateAccessibility}
        onUpdateLifestyle={(lifestyle) =>
          updateWorkspace((prev) => ({ ...prev, lifestyle }))
        }
        onClearLocalData={() => {
          clearWorkspace(session.email);
          const fresh = createDefaultWorkspace();
          setWorkspace(fresh);
          setSettingsOpen(false);
          fetchEnvironment(fresh.location, session.token, true);
        }}
        onSignOut={handleSignOut}
      />
    </div>
    </MotionConfig>
  );
}
