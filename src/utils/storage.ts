import type {
  AccessibilitySettings,
  UserAccountRecord,
  UserLocalWorkspace,
} from '../types';

const ACCOUNTS_KEY = 'verdant_air_accounts_v1';
const GLOBAL_A11Y_KEY = 'verdant_air_a11y_v1';

export const DEFAULT_ACCESSIBILITY: AccessibilitySettings = {
  theme: 'light',
  fontSize: 'standard',
  highContrast: false,
  reducedMotion: false,
  dyslexiaSpacing: false,
  voiceAutoRead: false,
};

export function createDefaultWorkspace(): UserLocalWorkspace {
  const today = new Date();
  const fmt = (daysAgo: number) => {
    const d = new Date(today.getTime() - daysAgo * 86400_000);
    return d.toISOString().slice(0, 10);
  };

  return {
    location: {
      lat: 37.7749,
      lng: -122.4194,
      name: 'San Francisco, CA',
      regionCode: 'us',
    },
    accessibility: loadGlobalAccessibility(),
    lifestyle: {
      commuteMode: 'transit',
      dailyCommuteKm: 14,
      outdoorExercise: 'morning',
      alertThresholdAqi: 100,
      homeType: 'apartment',
      hasPurifier: false,
    },
    chatHistory: [],
    routinePlans: [],
    indoorAssessments: [],
    familyMembers: [
      {
        id: 'fam-1',
        name: 'Maya',
        ageGroup: 'child',
        age: 7,
        sensitivities: ['Seasonal pollen'],
        dailyRoutineNote: 'Walks to school at 8:00 AM and outdoor playground at 3:30 PM',
      },
      {
        id: 'fam-2',
        name: 'David',
        ageGroup: 'adult',
        age: 38,
        sensitivities: [],
        dailyRoutineNote: 'Morning outdoor jogger and daily bicycle commuter',
      },
      {
        id: 'fam-3',
        name: 'Eleanor',
        ageGroup: 'elderly',
        age: 71,
        sensitivities: ['Mild asthma', 'Sensitive to fine dust'],
        dailyRoutineNote: 'Enjoys morning gardening and neighborhood walks',
      },
    ],
    familyBrief: null,
    communityReports: [
      {
        id: 'seed-rep-1',
        title: 'Tree-lined creek trail feeling crisp',
        description: 'Shaded greenway corridor has noticeably cooler breeze and low dust compared to the avenue.',
        category: 'green_pocket',
        severity: 'low',
        lat: 37.7694,
        lng: -122.4862,
        author: 'Nadia K.',
        createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
        upvotes: 14,
      },
      {
        id: 'seed-rep-2',
        title: 'Midday resurfacing dust near transit hub',
        description: 'Road paving crew raising visible coarse dust along two blocks; cyclists may want the side street.',
        category: 'construction_dust',
        severity: 'moderate',
        lat: 37.7845,
        lng: -122.4075,
        author: 'Marcus T.',
        createdAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
        upvotes: 9,
      },
      {
        id: 'seed-rep-3',
        title: 'Heavy evening delivery idling corridor',
        description: 'Congested delivery lane near warehouse district with noticeable diesel smell around 5–6 PM.',
        category: 'traffic_smoke',
        severity: 'high',
        lat: 37.7615,
        lng: -122.4012,
        author: 'Priya S.',
        createdAt: new Date(Date.now() - 9 * 3600_000).toISOString(),
        upvotes: 17,
      },
    ],
    challenges: [
      {
        id: 'chal-carfree',
        title: '5-Day Clean Commute Week',
        description: 'Swap solo car trips for walking, cycling, or public transit on five days this month.',
        targetDays: 5,
        completedDays: 3,
        co2PerDayKg: 3.2,
        points: 150,
        joined: true,
      },
      {
        id: 'chal-vent',
        title: 'Clean-Window Cross Ventilation',
        description: 'Air out your home strictly during the day’s lowest AQI forecast hour for 7 days.',
        targetDays: 7,
        completedDays: 4,
        co2PerDayKg: 0.9,
        points: 110,
        joined: true,
      },
      {
        id: 'chal-plants',
        title: 'Green Corner Refresh',
        description: 'Tend indoor foliage, wipe dust from leaves, and switch to low-VOC natural cleaners.',
        targetDays: 4,
        completedDays: 1,
        co2PerDayKg: 0.6,
        points: 90,
        joined: false,
      },
      {
        id: 'chal-local',
        title: 'Neighborhood Air Steward',
        description: 'Share two local green pocket or dust hotspot observations to help neighbors route safely.',
        targetDays: 2,
        completedDays: 1,
        co2PerDayKg: 1.4,
        points: 120,
        joined: true,
      },
    ],
    activityLogs: [
      { id: 'act-1', title: 'Cycled to work along park lane', category: 'transport', co2SavedKg: 3.4, greenPoints: 45, date: fmt(0) },
      { id: 'act-2', title: 'Natural morning cross-ventilation (no AC)', category: 'energy', co2SavedKg: 1.8, greenPoints: 25, date: fmt(1) },
      { id: 'act-3', title: 'Took light rail instead of solo drive', category: 'transport', co2SavedKg: 2.9, greenPoints: 38, date: fmt(3) },
      { id: 'act-4', title: 'Cooked with exhaust hood & induction', category: 'indoor', co2SavedKg: 1.1, greenPoints: 20, date: fmt(5) },
      { id: 'act-5', title: 'Walked local errands on green corridor', category: 'transport', co2SavedKg: 2.1, greenPoints: 30, date: fmt(8) },
      { id: 'act-6', title: 'Shared neighborhood green zone update', category: 'community', co2SavedKg: 0.8, greenPoints: 35, date: fmt(12) },
    ],
  };
}

export function loadGlobalAccessibility(): AccessibilitySettings {
  try {
    const raw = localStorage.getItem(GLOBAL_A11Y_KEY);
    if (!raw) return DEFAULT_ACCESSIBILITY;
    return { ...DEFAULT_ACCESSIBILITY, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_ACCESSIBILITY;
  }
}

export function saveGlobalAccessibility(settings: AccessibilitySettings): void {
  try {
    localStorage.setItem(GLOBAL_A11Y_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalAccounts(): Record<string, UserAccountRecord> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalAccount(record: UserAccountRecord): void {
  try {
    const all = loadLocalAccounts();
    all[record.email.toLowerCase()] = record;
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

export function getWorkspaceKey(email: string): string {
  return `verdant_air_ws_${email.toLowerCase().trim()}`;
}

export function loadWorkspace(email: string): UserLocalWorkspace {
  const defaults = createDefaultWorkspace();
  try {
    const raw = localStorage.getItem(getWorkspaceKey(email));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      accessibility: { ...defaults.accessibility, ...(parsed.accessibility || {}) },
      lifestyle: { ...defaults.lifestyle, ...(parsed.lifestyle || {}) },
    };
  } catch {
    return defaults;
  }
}

export function saveWorkspace(email: string, workspace: UserLocalWorkspace): void {
  try {
    localStorage.setItem(getWorkspaceKey(email), JSON.stringify(workspace));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearWorkspace(email: string): void {
  try {
    localStorage.removeItem(getWorkspaceKey(email));
  } catch {
    // Ignore
  }
}

export function applyAccessibilityToDom(settings: AccessibilitySettings): void {
  const root = document.documentElement;
  root.classList.toggle('dark', settings.theme === 'dark');
  root.classList.toggle('a11y-font-lg', settings.fontSize === 'large');
  root.classList.toggle('a11y-font-xl', settings.fontSize === 'xlarge');
  root.classList.toggle('a11y-high-contrast', settings.highContrast);
  root.classList.toggle('a11y-reduced-motion', settings.reducedMotion);
  root.classList.toggle('a11y-dyslexia', settings.dyslexiaSpacing);
}
