export type NavSection =
  | 'home'
  | 'assistant'
  | 'routine'
  | 'indoor'
  | 'family'
  | 'explore'
  | 'impact';

export interface AccessibilitySettings {
  theme: 'light' | 'dark';
  fontSize: 'standard' | 'large' | 'xlarge';
  highContrast: boolean;
  reducedMotion: boolean;
  dyslexiaSpacing: boolean;
  voiceAutoRead: boolean;
}

export interface LifestylePreferences {
  commuteMode: 'car' | 'transit' | 'bike' | 'walk' | 'remote';
  dailyCommuteKm: number;
  outdoorExercise: 'morning' | 'midday' | 'evening' | 'indoor';
  alertThresholdAqi: number;
  homeType: 'apartment' | 'house' | 'studio';
  hasPurifier: boolean;
}

export interface UserAccountRecord {
  email: string;
  name: string;
  passphraseHash: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface ActiveSession {
  token: string; // Stored strictly in React memory, never persisted to localStorage
  email: string;
  name: string;
}

export interface LocationCoords {
  lat: number;
  lng: number;
  name: string;
  regionCode?: string;
}

export interface PollutantMetric {
  code: string;
  displayName: string;
  fullName: string;
  value: number;
  units: string;
  sources?: string;
  effects?: string;
}

export interface HourlyForecastPoint {
  time: string;
  label: string;
  aqi: number;
  pm25: number;
  category: string;
}

export interface PollutionAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
}

export interface EnvironmentSnapshot {
  location: LocationCoords;
  observedAt: string;
  airQuality: {
    aqi: number;
    uaqi: number;
    category: string;
    dominantPollutant: string;
    pm25: number;
    pm10: number;
    pollutants: PollutantMetric[];
    healthRecommendations: Record<string, string>;
    hourlyForecast: HourlyForecastPoint[];
    bestOutdoorWindow: string;
  };
  weather: {
    temperatureC: number;
    feelsLikeC: number;
    humidity: number;
    windKmh: number;
    windDirection: string;
    uvIndex: number;
    visibilityKm: number;
    cloudCover: number;
    pressureMb: number;
    condition: string;
    conditionType: string;
    isDaytime: boolean;
    precipitationChance: number;
    highC: number;
    lowC: number;
  };
  alerts: PollutionAlert[];
  quotaExceeded?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  sources?: Array<{ title: string; uri: string }>;
}

export interface RoutineBlock {
  time: string;
  title: string;
  activityType: 'outdoor' | 'indoor' | 'commute' | 'ventilation' | string;
  expectedAqi: number;
  guidance: string;
  ecoSwap: string;
  completed?: boolean;
}

export interface DailyRoutinePlan {
  id: string;
  dateLabel: string;
  generatedAt: string;
  summary: string;
  bestWindowLabel: string;
  blocks: RoutineBlock[];
  travelRecommendation: {
    primaryMode: string;
    sustainableAlternative: string;
    routeAdvice: string;
    estimatedCo2SavedKg: number;
  };
  futureOutlookTips: string[];
}

export interface IndoorAssessmentResult {
  id: string;
  roomName: string;
  roomType: string;
  analyzedAt: string;
  hasPhoto: boolean;
  indoorScore: number;
  rating: string;
  summary: string;
  detectedSources: Array<{
    source: string;
    riskLevel: string;
    detail: string;
  }>;
  ventilationAdvice: string;
  purifierRecommendation: string;
  quickActions: string[];
  recommendedPlants: string[];
}

export interface FamilyMember {
  id: string;
  name: string;
  ageGroup: 'child' | 'adult' | 'elderly';
  age: number;
  sensitivities: string[];
  dailyRoutineNote: string;
}

export interface FamilyBrief {
  generatedAt: string;
  householdHeadline: string;
  householdLevel: string;
  memberAdvice: Array<{
    memberId: string;
    riskStatus: string;
    outdoorLimit: string;
    actionTip: string;
  }>;
}

export interface CommunityReport {
  id: string;
  title: string;
  description: string;
  category: 'traffic_smoke' | 'construction_dust' | 'burning' | 'industrial_odor' | 'green_pocket';
  severity: 'low' | 'moderate' | 'high';
  lat: number;
  lng: number;
  author: string;
  createdAt: string;
  upvotes: number;
}

export interface GreenChallenge {
  id: string;
  title: string;
  description: string;
  targetDays: number;
  completedDays: number;
  co2PerDayKg: number;
  points: number;
  joined: boolean;
}

export interface SustainableActivityLog {
  id: string;
  title: string;
  category: 'transport' | 'energy' | 'indoor' | 'community';
  co2SavedKg: number;
  greenPoints: number;
  date: string;
}

export interface UserLocalWorkspace {
  location: LocationCoords;
  accessibility: AccessibilitySettings;
  lifestyle: LifestylePreferences;
  chatHistory: ChatMessage[];
  routinePlans: DailyRoutinePlan[];
  indoorAssessments: IndoorAssessmentResult[];
  familyMembers: FamilyMember[];
  familyBrief: FamilyBrief | null;
  communityReports: CommunityReport[];
  challenges: GreenChallenge[];
  activityLogs: SustainableActivityLog[];
}
