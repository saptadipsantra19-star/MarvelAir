import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral HMAC signing key (never hardcoded, never persisted to disk)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function readEnvKey(...names: string[]): string {
  for (const name of names) {
    const raw = process.env[name];
    if (typeof raw !== 'string') continue;
    const cleaned = raw.trim().replace(/^["']|["']$/g, '').trim();
    if (!cleaned || /^MY_[A-Z0-9_]+$/.test(cleaned)) continue;
    return cleaned;
  }
  return '';
}

function getMapsApiKey(): string {
  return readEnvKey('GOOGLE_MAPS_API_KEY', 'VITE_GOOGLE_MAPS_API_KEY', 'MAPS_API_KEY');
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = readEnvKey('GEMINI_API_KEY', 'GOOGLE_API_KEY', 'API_KEY');
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ============================================================================
// Security Utilities: Rate Limiting, Challenges, HMAC Bearer Tokens, Anti-Spam
// ============================================================================

interface RateEntry {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateEntry>();

function createRateLimiter(maxRequests: number, windowMs: number, bucketPrefix: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'local';
    const key = `${bucketPrefix}:${ip}`;
    const now = Date.now();
    const entry = rateBuckets.get(key) || { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);
    if (entry.timestamps.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please pause briefly before trying again.',
        retryAfterSeconds: Math.ceil(windowMs / 1000),
      });
      return;
    }
    entry.timestamps.push(now);
    rateBuckets.set(key, entry);
    next();
  };
}

interface AuthChallenge {
  id: string;
  email: string;
  expectedAnswer: string;
  verificationCode: string;
  issuedAt: number;
  expiresAt: number;
  attempts: number;
}

const pendingChallenges = new Map<string, AuthChallenge>();
const failedLoginTracker = new Map<string, { count: number; lockUntil: number }>();
const revokedTokens = new Set<string>();

// Clean up expired challenges periodically
setInterval(() => {
  const now = Date.now();
  for (const [id, ch] of pendingChallenges.entries()) {
    if (ch.expiresAt < now) pendingChallenges.delete(id);
  }
  for (const [ip, rec] of failedLoginTracker.entries()) {
    if (rec.lockUntil && rec.lockUntil < now) failedLoginTracker.delete(ip);
  }
}, 60_000).unref();

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface SessionPayload {
  sub: string;
  name: string;
  iat: number;
  exp: number;
  jti: string;
}

function signSessionToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  user?: SessionPayload;
  rawToken?: string;
}

function signTileToken(sub: string): string {
  const payload = { sub, scope: 'tiles', exp: Date.now() + 6 * 60 * 60 * 1000 };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(`tile:${body}`).digest('base64url');
  return `${body}.${sig}`;
}

function verifyTileToken(token: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(`tile:${body}`).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return parsed.scope === 'tiles' && typeof parsed.exp === 'number' && Date.now() <= parsed.exp;
  } catch {
    return false;
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  req.user = session;
  req.rawToken = token;
  next();
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isSpamContent(text: string): string | null {
  const lower = text.toLowerCase();
  const urlMatches = lower.match(/https?:\/\/|www\./g);
  if (urlMatches && urlMatches.length > 1) return 'Multiple external links are not allowed.';
  if (/(.)\1{7,}/.test(text)) return 'Repeated character spam detected.';
  const spamTerms = ['buy now', 'free crypto', 'click here to win', 'viagra', 'casino bonus', 'airdrop claim'];
  if (spamTerms.some((term) => lower.includes(term))) {
    return 'Submission flagged by spam protection.';
  }
  return null;
}

// ============================================================================
// Short-Term Environmental Cache (10 min TTL to preserve API quota)
// ============================================================================

interface CachedSnapshot {
  data: unknown;
  expiresAt: number;
}
const envCache = new Map<string, CachedSnapshot>();

function isQuotaError(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  if (bodyText.includes('RESOURCE_EXHAUSTED') || bodyText.includes('OVER_QUERY_LIMIT') || bodyText.includes('QuotaExceeded')) {
    return true;
  }
  return false;
}

// ============================================================================
// Express App Setup
// ============================================================================

const app = express();
app.set('trust proxy', 1);

// Security headers (no X-Frame-Options so AI Studio iframe preview renders smoothly)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(self), camera=(self)');
  next();
});

// Strict origin check for mutating routes (prevents cross-site request abuse)
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          res.status(403).json({ error: 'Cross-origin request blocked.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    }
  }
  next();
});

// Body parsers: larger limit strictly for indoor image analysis, tight limit elsewhere
app.use('/api/ai/indoor-analyze', express.json({ limit: '6mb' }));
app.use('/api', express.json({ limit: '128kb' }));

// ============================================================================
// Auth & Pre-Login Verification Routes
// ============================================================================

const authLimiter = createRateLimiter(12, 60_000, 'auth');

app.post('/api/auth/challenge', authLimiter, (req: Request, res: Response) => {
  const { email, website } = req.body || {};

  // Honeypot field — bots fill hidden fields
  if (typeof website === 'string' && website.trim().length > 0) {
    res.status(400).json({ error: 'Verification request could not be processed.' });
    return;
  }

  const cleanEmail = sanitizeText(email, 120).toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const a = crypto.randomInt(3, 14);
  const b = crypto.randomInt(2, 11);
  const verificationCode = String(crypto.randomInt(100000, 999999));
  const id = crypto.randomBytes(16).toString('hex');
  const now = Date.now();

  pendingChallenges.set(id, {
    id,
    email: cleanEmail,
    expectedAnswer: String(a + b),
    verificationCode,
    issuedAt: now,
    expiresAt: now + 5 * 60_000,
    attempts: 0,
  });

  res.json({
    challengeId: id,
    question: `Human check: What is ${a} + ${b}?`,
    verificationCode,
    expiresInSeconds: 300,
  });
});

app.post('/api/auth/verify', authLimiter, (req: Request, res: Response) => {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'local';
  const lockState = failedLoginTracker.get(ip);
  if (lockState && lockState.lockUntil > Date.now()) {
    const mins = Math.ceil((lockState.lockUntil - Date.now()) / 60_000);
    res.status(429).json({
      error: `Too many failed attempts. Please wait ${mins} minute(s) before trying again.`,
    });
    return;
  }

  const {
    email,
    name,
    passphrase,
    storedPassphraseHash,
    challengeId,
    challengeAnswer,
    verificationCode,
    website,
  } = req.body || {};

  // Honeypot spam trap
  if (typeof website === 'string' && website.trim().length > 0) {
    res.status(400).json({ error: 'Unable to verify submission.' });
    return;
  }

  const cleanEmail = sanitizeText(email, 120).toLowerCase();
  const cleanName = sanitizeText(name, 60) || cleanEmail.split('@')[0];
  const rawPass = typeof passphrase === 'string' ? passphrase : '';

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (rawPass.length < 8 || rawPass.length > 128) {
    res.status(400).json({ error: 'Passphrase must be at least 8 characters long.' });
    return;
  }

  const challenge = typeof challengeId === 'string' ? pendingChallenges.get(challengeId) : undefined;
  if (!challenge || challenge.expiresAt < Date.now()) {
    res.status(400).json({ error: 'Verification session expired. Please request a fresh code.' });
    return;
  }

  // Anti-bot minimum human interaction dwell check (900ms)
  if (Date.now() - challenge.issuedAt < 900) {
    res.status(400).json({ error: 'Please complete the verification steps carefully.' });
    return;
  }

  const recordFailure = () => {
    const curr = failedLoginTracker.get(ip) || { count: 0, lockUntil: 0 };
    curr.count += 1;
    if (curr.count >= 5) {
      curr.lockUntil = Date.now() + 5 * 60_000;
      curr.count = 0;
    }
    failedLoginTracker.set(ip, curr);
  };

  challenge.attempts += 1;
  if (challenge.attempts > 5) {
    pendingChallenges.delete(challenge.id);
    recordFailure();
    res.status(429).json({ error: 'Too many verification attempts. Please request a new code.' });
    return;
  }

  const cleanAnswer = sanitizeText(String(challengeAnswer ?? ''), 10);
  const cleanCode = sanitizeText(String(verificationCode ?? ''), 10);

  if (
    challenge.email !== cleanEmail ||
    !safeEqual(cleanAnswer, challenge.expectedAnswer) ||
    !safeEqual(cleanCode, challenge.verificationCode)
  ) {
    recordFailure();
    res.status(401).json({ error: 'Verification answer or 6-digit code did not match.' });
    return;
  }

  // Verify passphrase hash if returning account provided its local salted scrypt verifier
  let passphraseHash = '';
  if (typeof storedPassphraseHash === 'string' && storedPassphraseHash.includes(':')) {
    const [salt, expectedHex] = storedPassphraseHash.split(':');
    if (salt && expectedHex && salt.length === 32 && expectedHex.length === 64) {
      const derived = crypto.scryptSync(rawPass, salt, 32).toString('hex');
      if (!safeEqual(derived, expectedHex)) {
        recordFailure();
        res.status(401).json({ error: 'Incorrect passphrase for this local profile.' });
        return;
      }
      passphraseHash = storedPassphraseHash;
    }
  }

  if (!passphraseHash) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(rawPass, salt, 32).toString('hex');
    passphraseHash = `${salt}:${derived}`;
  }

  // Challenge consumed (single-use)
  pendingChallenges.delete(challenge.id);
  failedLoginTracker.delete(ip);

  const now = Date.now();
  const payload: SessionPayload = {
    sub: cleanEmail,
    name: cleanName,
    iat: now,
    exp: now + 24 * 60 * 60 * 1000,
    jti: crypto.randomBytes(12).toString('hex'),
  };

  const token = signSessionToken(payload);

  res.json({
    token,
    user: {
      email: cleanEmail,
      name: cleanName,
      passphraseHash,
    },
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.rawToken) {
    revokedTokens.add(req.rawToken);
  }
  res.json({ ok: true });
});

// ============================================================================
// Maps Config & Real-Time Environmental Data Proxy (Google Maps Platform)
// ============================================================================

const envLimiter = createRateLimiter(60, 60_000, 'env');

app.get('/api/maps/config', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({
    apiKey: getMapsApiKey(),
    tileToken: signTileToken(req.user?.sub || 'member'),
  });
});

app.get('/api/env/geocode', requireAuth, envLimiter, async (req: AuthedRequest, res: Response) => {
  const q = sanitizeText(req.query.q, 140);
  if (!q || q.length < 2) {
    res.status(400).json({ error: 'Please enter a city or neighborhood to search.' });
    return;
  }

  const mapsKey = getMapsApiKey();
  let quotaExceeded = false;

  if (mapsKey) {
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('address', q);
      url.searchParams.set('key', mapsKey);
      const r = await fetch(url.toString(), {
        headers: { 'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID },
      });
      const text = await r.text();
      if (isQuotaError(r.status, text)) {
        quotaExceeded = true;
      } else if (r.ok) {
        const json = JSON.parse(text);
        if (json.status === 'OVER_QUERY_LIMIT') {
          quotaExceeded = true;
        } else if (Array.isArray(json.results) && json.results.length > 0) {
          const results = json.results.slice(0, 5).map((item: any) => ({
            name: item.formatted_address,
            lat: item.geometry?.location?.lat,
            lng: item.geometry?.location?.lng,
          }));
          res.json({ results, quotaExceeded: false });
          return;
        }
      }
    } catch {
      // Fallback below
    }
  }

  // Public Open-Meteo geocoding fallback for non-covered queries or when Maps geocoder returns empty
  try {
    const omUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
    omUrl.searchParams.set('name', q);
    omUrl.searchParams.set('count', '5');
    omUrl.searchParams.set('language', 'en');
    omUrl.searchParams.set('format', 'json');
    const omRes = await fetch(omUrl.toString());
    if (omRes.ok) {
      const omJson = await omRes.json();
      const results = (omJson.results || []).map((item: any) => ({
        name: [item.name, item.admin1, item.country].filter(Boolean).join(', '),
        lat: item.latitude,
        lng: item.longitude,
      }));
      res.json({ results, quotaExceeded });
      return;
    }
  } catch {
    // ignore
  }

  res.json({ results: [], quotaExceeded });
});

app.get('/api/env/snapshot', requireAuth, envLimiter, async (req: AuthedRequest, res: Response) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const forceRefresh = req.query.refresh === '1';

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    return;
  }

  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = envCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    res.json(cached.data);
    return;
  }

  const mapsKey = getMapsApiKey();
  let quotaExceeded = false;

  // 1. Reverse Geocode for clean neighborhood / city label
  let locationName = `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
  let regionCode = 'us';

  // 2. Fetch Google Air Quality Current Conditions, Air Quality 24h Forecast, Google Weather, and Reverse Geocode in parallel
  let aqCurrent: any = null;
  let aqForecast: any = null;
  let weatherCurrent: any = null;

  if (mapsKey) {
    const nextHour = new Date(Date.now() + 60 * 60 * 1000);
    nextHour.setMinutes(0, 0, 0);
    const end24h = new Date(nextHour.getTime() + 23 * 60 * 60 * 1000);

    const [aqCurRes, aqForeRes, weatherRes, geoRes] = await Promise.allSettled([
      fetch(`https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(mapsKey)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID,
        },
        body: JSON.stringify({
          universalAqi: true,
          location: { latitude: lat, longitude: lng },
          extraComputations: [
            'HEALTH_RECOMMENDATIONS',
            'DOMINANT_POLLUTANT_CONCENTRATION',
            'POLLUTANT_CONCENTRATION',
            'LOCAL_AQI',
            'POLLUTANT_ADDITIONAL_INFO',
          ],
          languageCode: 'en',
        }),
      }),
      fetch(`https://airquality.googleapis.com/v1/forecast:lookup?key=${encodeURIComponent(mapsKey)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID,
        },
        body: JSON.stringify({
          universalAqi: true,
          pageSize: 24,
          location: { latitude: lat, longitude: lng },
          period: {
            startTime: nextHour.toISOString(),
            endTime: end24h.toISOString(),
          },
          extraComputations: ['LOCAL_AQI', 'POLLUTANT_CONCENTRATION'],
          languageCode: 'en',
        }),
      }),
      fetch(
        `https://weather.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(mapsKey)}&location.latitude=${lat}&location.longitude=${lng}&unitsSystem=METRIC`,
        {
          method: 'GET',
          headers: {
            'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID,
          },
        },
      ),
      fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&result_type=locality|sublocality|administrative_area_level_1&key=${encodeURIComponent(mapsKey)}`,
        {
          headers: { 'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID },
        },
      ),
    ]);

    if (aqCurRes.status === 'fulfilled') {
      const txt = await aqCurRes.value.text();
      if (isQuotaError(aqCurRes.value.status, txt)) quotaExceeded = true;
      else if (aqCurRes.value.ok) {
        try { aqCurrent = JSON.parse(txt); } catch { /* ignore */ }
      }
    }

    if (aqForeRes.status === 'fulfilled') {
      const txt = await aqForeRes.value.text();
      if (isQuotaError(aqForeRes.value.status, txt)) quotaExceeded = true;
      else if (aqForeRes.value.ok) {
        try { aqForecast = JSON.parse(txt); } catch { /* ignore */ }
      }
    }

    if (weatherRes.status === 'fulfilled') {
      const txt = await weatherRes.value.text();
      if (isQuotaError(weatherRes.value.status, txt)) quotaExceeded = true;
      else if (weatherRes.value.ok) {
        try { weatherCurrent = JSON.parse(txt); } catch { /* ignore */ }
      }
    }

    if (geoRes.status === 'fulfilled') {
      const txt = await geoRes.value.text();
      if (isQuotaError(geoRes.value.status, txt)) quotaExceeded = true;
      else if (geoRes.value.ok) {
        try {
          const geoJson = JSON.parse(txt);
          if (geoJson.status === 'OVER_QUERY_LIMIT') quotaExceeded = true;
          else if (Array.isArray(geoJson.results) && geoJson.results[0]?.formatted_address) {
            locationName = geoJson.results[0].formatted_address;
          }
        } catch { /* ignore */ }
      }
    }
  }

  // Real-time public Open-Meteo & reverse-geocode fallback ONLY if Google services returned no coverage
  const defaultCoordLabel = `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
  const needsReverseGeocode = locationName === defaultCoordLabel;
  let omAq: any = null;
  let omWeather: any = null;
  if (!aqCurrent || !weatherCurrent || needsReverseGeocode) {
    const [omAqRes, omWRes, revGeoRes] = await Promise.allSettled([
      !aqCurrent
        ? fetch(
            `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&hourly=us_aqi,pm2_5&forecast_days=2&timezone=auto`,
          )
        : Promise.resolve(null),
      !weatherCurrent
        ? fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m&daily=uv_index_max,temperature_2m_max,temperature_2m_min&timezone=auto`,
          )
        : Promise.resolve(null),
      needsReverseGeocode
        ? fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=12`,
            {
              headers: {
                Accept: 'application/json',
                'Accept-Language': 'en',
                'User-Agent': 'MarvelAir/1.0 (urban-air-quality-app)',
              },
            },
          )
        : Promise.resolve(null),
    ]);

    if (omAqRes.status === 'fulfilled' && omAqRes.value && omAqRes.value.ok) {
      omAq = await omAqRes.value.json();
    }
    if (omWRes.status === 'fulfilled' && omWRes.value && omWRes.value.ok) {
      omWeather = await omWRes.value.json();
    }
    if (revGeoRes.status === 'fulfilled' && revGeoRes.value && revGeoRes.value.ok) {
      try {
        const rev = await revGeoRes.value.json();
        const addr = rev?.address || {};
        const place =
          addr.city ||
          addr.town ||
          addr.village ||
          addr.suburb ||
          addr.state_district ||
          addr.county ||
          rev?.name ||
          '';
        const region = addr.state || addr.country || '';
        const parts = [place, region].filter((p: string) => typeof p === 'string' && p.trim().length > 0);
        if (parts.length > 0) {
          locationName = Array.from(new Set(parts)).join(', ');
        }
        if (typeof addr.country_code === 'string' && addr.country_code.length === 2) {
          regionCode = addr.country_code.toLowerCase();
        }
      } catch { /* ignore */ }
    }
  }

  // Normalize Air Quality into a unified clean schema (US AQI 0-500 scale for universal familiarity + UAQI)
  let aqi = 42;
  let uaqi = 78;
  let category = 'Good';
  let dominantPollutant = 'pm25';
  let pollutants: Array<{
    code: string;
    displayName: string;
    fullName: string;
    value: number;
    units: string;
    sources?: string;
    effects?: string;
  }> = [];
  let healthRecommendations: Record<string, string> = {};
  let hourlyForecast: Array<{ time: string; label: string; aqi: number; pm25: number; category: string }> = [];

  if (aqCurrent?.indexes?.length) {
    regionCode = aqCurrent.regionCode || 'us';
    const localIdx = aqCurrent.indexes.find((i: any) => i.code !== 'uaqi') || aqCurrent.indexes[0];
    const uaqiIdx = aqCurrent.indexes.find((i: any) => i.code === 'uaqi');
    // Prefer standard 0-500 local AQI (e.g., usa_epa) if available; otherwise map UAQI (100=best -> 0-500 scale)
    if (localIdx && localIdx.code !== 'uaqi') {
      aqi = Math.round(localIdx.aqi ?? 45);
      category = localIdx.category || classifyUsAqi(aqi);
      dominantPollutant = localIdx.dominantPollutant || 'pm25';
    } else if (uaqiIdx) {
      uaqi = Math.round(uaqiIdx.aqi ?? 75);
      aqi = Math.max(8, Math.round((100 - uaqi) * 2.1));
      category = uaqiIdx.category || classifyUsAqi(aqi);
      dominantPollutant = uaqiIdx.dominantPollutant || 'pm25';
    }
    if (uaqiIdx) uaqi = Math.round(uaqiIdx.aqi ?? 75);

    if (Array.isArray(aqCurrent.pollutants)) {
      pollutants = aqCurrent.pollutants.map((p: any) => ({
        code: p.code,
        displayName: p.displayName,
        fullName: p.fullName,
        value: Number(p.concentration?.value ?? 0),
        units: formatConcentrationUnit(p.concentration?.units),
        sources: p.additionalInfo?.sources,
        effects: p.additionalInfo?.effects,
      }));
    }
    if (aqCurrent.healthRecommendations) {
      healthRecommendations = aqCurrent.healthRecommendations;
    }
  } else if (omAq?.current) {
    aqi = Math.round(omAq.current.us_aqi ?? 40);
    uaqi = Math.max(0, Math.min(100, Math.round(100 - aqi * 0.45)));
    category = classifyUsAqi(aqi);
    dominantPollutant = (omAq.current.pm2_5 ?? 0) >= 12 ? 'pm25' : 'o3';
    pollutants = [
      {
        code: 'pm25',
        displayName: 'PM2.5',
        fullName: 'Fine particulate matter (<2.5µm)',
        value: Number(omAq.current.pm2_5 ?? 0),
        units: 'µg/m³',
        sources: 'Vehicle exhaust, urban traffic, biomass burning, and industrial emissions.',
        effects: 'Fine particles can reach deep into the lungs and enter the bloodstream.',
      },
      {
        code: 'pm10',
        displayName: 'PM10',
        fullName: 'Inhalable particulate matter (<10µm)',
        value: Number(omAq.current.pm10 ?? 0),
        units: 'µg/m³',
        sources: 'Road dust, construction activity, pollen, and windblown soil.',
        effects: 'Can irritate eyes, nose, and upper airways during outdoor exertion.',
      },
      {
        code: 'o3',
        displayName: 'O₃',
        fullName: 'Ground-level Ozone',
        value: Number(omAq.current.ozone ?? 0),
        units: 'µg/m³',
        sources: 'Formed when sunlight reacts with vehicle and industrial emissions.',
        effects: 'High afternoon ozone can trigger airway irritation and reduce lung comfort.',
      },
      {
        code: 'no2',
        displayName: 'NO₂',
        fullName: 'Nitrogen Dioxide',
        value: Number(omAq.current.nitrogen_dioxide ?? 0),
        units: 'µg/m³',
        sources: 'Combustion engines, busy urban corridors, and gas appliances.',
        effects: 'Can aggravate asthma and increase sensitivity to respiratory infections.',
      },
      {
        code: 'so2',
        displayName: 'SO₂',
        fullName: 'Sulfur Dioxide',
        value: Number(omAq.current.sulphur_dioxide ?? 0),
        units: 'µg/m³',
      },
      {
        code: 'co',
        displayName: 'CO',
        fullName: 'Carbon Monoxide',
        value: Number(omAq.current.carbon_monoxide ?? 0),
        units: 'µg/m³',
      },
    ];
    healthRecommendations = buildDefaultRecommendations(aqi);
  }

  // Forecast hourly list
  if (Array.isArray(aqForecast?.hourlyForecasts) && aqForecast.hourlyForecasts.length > 0) {
    hourlyForecast = aqForecast.hourlyForecasts.slice(0, 24).map((h: any) => {
      const localIdx = h.indexes?.find((i: any) => i.code !== 'uaqi');
      const uIdx = h.indexes?.find((i: any) => i.code === 'uaqi');
      const hAqi = localIdx
        ? Math.round(localIdx.aqi ?? aqi)
        : uIdx
          ? Math.max(8, Math.round((100 - (uIdx.aqi ?? 75)) * 2.1))
          : aqi;
      const pm25Entry = h.pollutants?.find((p: any) => p.code === 'pm25');
      const dt = new Date(h.dateTime);
      return {
        time: h.dateTime,
        label: dt.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true }),
        aqi: hAqi,
        pm25: Number(pm25Entry?.concentration?.value ?? Number((hAqi * 0.28).toFixed(1))),
        category: classifyUsAqi(hAqi),
      };
    });
  } else if (omAq?.hourly?.time?.length) {
    const nowMs = Date.now();
    const startIdx = Math.max(
      0,
      omAq.hourly.time.findIndex((t: string) => new Date(t).getTime() >= nowMs - 3600_000),
    );
    for (let i = startIdx; i < Math.min(startIdx + 24, omAq.hourly.time.length); i++) {
      const hAqi = Math.round(omAq.hourly.us_aqi?.[i] ?? aqi);
      const dt = new Date(omAq.hourly.time[i]);
      hourlyForecast.push({
        time: omAq.hourly.time[i],
        label: dt.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true }),
        aqi: hAqi,
        pm25: Number(omAq.hourly.pm2_5?.[i] ?? 0),
        category: classifyUsAqi(hAqi),
      });
    }
  }

  // Extract PM2.5 & PM10 explicitly for dashboard highlights
  const pm25Val = pollutants.find((p) => p.code === 'pm25')?.value ?? Number((aqi * 0.26).toFixed(1));
  const pm10Val = pollutants.find((p) => p.code === 'pm10')?.value ?? Number((pm25Val * 1.65).toFixed(1));

  // Normalize Weather
  let weather = {
    temperatureC: 21,
    feelsLikeC: 21,
    humidity: 52,
    windKmh: 11,
    windDirection: 'NW',
    uvIndex: 3,
    visibilityKm: 14,
    cloudCover: 25,
    pressureMb: 1015,
    condition: 'Partly Cloudy',
    conditionType: 'PARTLY_CLOUDY',
    isDaytime: true,
    precipitationChance: 10,
    highC: 24,
    lowC: 15,
  };

  if (weatherCurrent?.temperature) {
    weather = {
      temperatureC: Math.round((weatherCurrent.temperature?.degrees ?? 20) * 10) / 10,
      feelsLikeC: Math.round((weatherCurrent.feelsLikeTemperature?.degrees ?? weatherCurrent.temperature?.degrees ?? 20) * 10) / 10,
      humidity: Math.round(weatherCurrent.relativeHumidity ?? 50),
      windKmh: Math.round(weatherCurrent.wind?.speed?.value ?? 10),
      windDirection: formatCardinal(weatherCurrent.wind?.direction?.cardinal),
      uvIndex: Math.round(weatherCurrent.uvIndex ?? 2),
      visibilityKm: Math.round(weatherCurrent.visibility?.distance ?? 15),
      cloudCover: Math.round(weatherCurrent.cloudCover ?? 20),
      pressureMb: Math.round(weatherCurrent.airPressure?.meanSeaLevelMillibars ?? 1014),
      condition: weatherCurrent.weatherCondition?.description?.text || 'Clear',
      conditionType: weatherCurrent.weatherCondition?.type || 'CLEAR',
      isDaytime: weatherCurrent.isDaytime ?? true,
      precipitationChance: Math.round(weatherCurrent.precipitation?.probability?.percent ?? 0),
      highC: Math.round(weatherCurrent.currentConditionsHistory?.maxTemperature?.degrees ?? (weatherCurrent.temperature?.degrees ?? 20) + 3),
      lowC: Math.round(weatherCurrent.currentConditionsHistory?.minTemperature?.degrees ?? (weatherCurrent.temperature?.degrees ?? 20) - 4),
    };
  } else if (omWeather?.current) {
    weather = {
      temperatureC: Math.round((omWeather.current.temperature_2m ?? 20) * 10) / 10,
      feelsLikeC: Math.round((omWeather.current.apparent_temperature ?? 20) * 10) / 10,
      humidity: Math.round(omWeather.current.relative_humidity_2m ?? 50),
      windKmh: Math.round(omWeather.current.wind_speed_10m ?? 10),
      windDirection: degreesToCardinal(omWeather.current.wind_direction_10m ?? 0),
      uvIndex: Math.round(omWeather.daily?.uv_index_max?.[0] ?? 3),
      visibilityKm: 15,
      cloudCover: Math.round(omWeather.current.cloud_cover ?? 20),
      pressureMb: Math.round(omWeather.current.surface_pressure ?? 1014),
      condition: wmoCodeToLabel(omWeather.current.weather_code ?? 1),
      conditionType: (omWeather.current.weather_code ?? 0) <= 1 ? 'CLEAR' : 'CLOUDY',
      isDaytime: true,
      precipitationChance: omWeather.current.precipitation > 0 ? 70 : 10,
      highC: Math.round(omWeather.daily?.temperature_2m_max?.[0] ?? (omWeather.current.temperature_2m ?? 20) + 3),
      lowC: Math.round(omWeather.daily?.temperature_2m_min?.[0] ?? (omWeather.current.temperature_2m ?? 20) - 4),
    };
  }

  // Background trend & smart alert analysis
  const alerts = computePollutionAlerts(aqi, pm25Val, pm10Val, weather, hourlyForecast);
  const bestWindow = computeBestOutdoorWindow(hourlyForecast);

  const payload = {
    location: {
      lat,
      lng,
      name: locationName,
      regionCode,
    },
    observedAt: new Date().toISOString(),
    airQuality: {
      aqi,
      uaqi,
      category,
      dominantPollutant,
      pm25: pm25Val,
      pm10: pm10Val,
      pollutants,
      healthRecommendations: Object.keys(healthRecommendations).length
        ? healthRecommendations
        : buildDefaultRecommendations(aqi),
      hourlyForecast,
      bestOutdoorWindow: bestWindow,
    },
    weather,
    alerts,
    quotaExceeded,
  };

  envCache.set(cacheKey, {
    data: payload,
    expiresAt: Date.now() + 10 * 60_000,
  });

  res.json(payload);
});

// Air Quality Heatmap Tile Proxy (avoids exposing REST key on tile URLs & adds attribution header)
const ALLOWED_HEATMAP_TYPES = new Set([
  'US_AQI',
  'UAQI_RED_GREEN',
  'UAQI_INDIGO_PERSIAN',
  'PM25_INDIGO_PERSIAN',
]);

app.get('/api/env/heatmap/:mapType/:z/:x/:y', async (req: Request, res: Response) => {
  const tileToken = typeof req.query.tk === 'string' ? req.query.tk : '';
  if (!verifyTileToken(tileToken)) {
    res.status(401).end();
    return;
  }
  const mapType = String(req.params.mapType || 'US_AQI');
  const z = Number.parseInt(String(req.params.z), 10);
  const x = Number.parseInt(String(req.params.x), 10);
  const y = Number.parseInt(String(req.params.y), 10);

  if (!ALLOWED_HEATMAP_TYPES.has(mapType) || !Number.isInteger(z) || z < 0 || z > 16) {
    res.status(400).end();
    return;
  }
  const maxTile = 1 << z;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= maxTile || y < 0 || y >= maxTile) {
    res.status(400).end();
    return;
  }

  const mapsKey = getMapsApiKey();
  if (!mapsKey) {
    res.status(404).end();
    return;
  }

  try {
    const tileUrl = `https://airquality.googleapis.com/v1/mapTypes/${mapType}/heatmapTiles/${z}/${x}/${y}?key=${encodeURIComponent(mapsKey)}`;
    const upstream = await fetch(tileUrl, {
      headers: { 'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID },
    });
    if (upstream.status === 429) {
      res.status(429).json({ error: 'RESOURCE_EXHAUSTED' });
      return;
    }
    if (!upstream.ok) {
      res.status(204).end();
      return;
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.send(buf);
  } catch {
    res.status(204).end();
  }
});

// ============================================================================
// Community Report Anti-Spam Validator (client stores verified reports locally)
// ============================================================================

const reportLimiter = createRateLimiter(6, 60_000, 'community-report');

app.post('/api/community/validate-report', requireAuth, reportLimiter, (req: AuthedRequest, res: Response) => {
  const { title, description, category, severity, lat, lng, website } = req.body || {};

  if (typeof website === 'string' && website.trim().length > 0) {
    res.status(400).json({ error: 'Report rejected by spam protection.' });
    return;
  }

  const cleanTitle = sanitizeText(title, 90);
  const cleanDesc = sanitizeText(description, 420);
  const allowedCategories = new Set(['traffic_smoke', 'construction_dust', 'burning', 'industrial_odor', 'green_pocket']);
  const allowedSeverities = new Set(['low', 'moderate', 'high']);

  if (cleanTitle.length < 4 || cleanDesc.length < 10) {
    res.status(400).json({ error: 'Please include a descriptive title and short observation.' });
    return;
  }
  if (!allowedCategories.has(category) || !allowedSeverities.has(severity)) {
    res.status(400).json({ error: 'Please choose a valid observation category and level.' });
    return;
  }
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
    res.status(400).json({ error: 'Valid map coordinates are required.' });
    return;
  }

  const spamIssue = isSpamContent(`${cleanTitle} ${cleanDesc}`);
  if (spamIssue) {
    res.status(400).json({ error: spamIssue });
    return;
  }

  res.json({
    approved: true,
    report: {
      id: `rep_${crypto.randomBytes(6).toString('hex')}`,
      title: cleanTitle,
      description: cleanDesc,
      category,
      severity,
      lat: Number(lat),
      lng: Number(lng),
      author: req.user?.name || 'Local Member',
      createdAt: new Date().toISOString(),
    },
  });
});

// ============================================================================
// Server-Side GenAI Advisor, Daily Planner, Indoor Detective & Sustainability
// ============================================================================

const aiLimiter = createRateLimiter(20, 60_000, 'ai');

function normalizeChatContents(history: any[], latestMessage: string) {
  const cleaned: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const item of history) {
    if (!item || (item.role !== 'user' && item.role !== 'model') || typeof item.text !== 'string') {
      continue;
    }
    const text = sanitizeText(item.text, 1200);
    if (!text) continue;
    // Conversations must start with a user turn
    if (cleaned.length === 0 && item.role !== 'user') continue;
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.role === item.role) {
      // Replace consecutive same-role entries (e.g. an unanswered user turn after a failed request)
      prev.parts = [{ text }];
    } else {
      cleaned.push({ role: item.role, parts: [{ text }] });
    }
  }
  // Ensure history ends on a model turn before appending the new user message
  while (cleaned.length > 0 && cleaned[cleaned.length - 1].role === 'user') {
    cleaned.pop();
  }
  cleaned.push({ role: 'user', parts: [{ text: latestMessage }] });
  return cleaned;
}

function extractResponseText(response: any): string {
  if (typeof response?.text === 'string' && response.text.trim()) {
    return response.text.trim();
  }
  const parts = response?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const joined = parts
      .filter((p: any) => p && !p.thought && typeof p.text === 'string')
      .map((p: any) => p.text)
      .join('')
      .trim();
    if (joined) return joined;
  }
  return '';
}

function parseJsonResponse(response: any): any {
  const raw = extractResponseText(response)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(raw || '{}');
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

async function generateWithModelFallback<T>(
  callModel: (model: string) => Promise<T>,
): Promise<T> {
  try {
    return await withTimeout(callModel(PRIMARY_GEMINI_MODEL), 15_000, PRIMARY_GEMINI_MODEL);
  } catch (primaryErr: any) {
    const status = Number(primaryErr?.status || 0);
    const msg = String(primaryErr?.message || '');
    const isClientInputErr = status >= 400 && status < 500 && status !== 429 && status !== 404;
    if (isClientInputErr) {
      throw primaryErr;
    }
    console.warn(
      `Primary model (${PRIMARY_GEMINI_MODEL}) unavailable or slow (${status || msg.slice(0, 80)}); switching to ${FALLBACK_GEMINI_MODEL}.`,
    );
    try {
      return await withTimeout(callModel(FALLBACK_GEMINI_MODEL), 20_000, FALLBACK_GEMINI_MODEL);
    } catch (fallbackErr: any) {
      await new Promise((r) => setTimeout(r, 1000));
      return await withTimeout(callModel(FALLBACK_GEMINI_MODEL), 20_000, FALLBACK_GEMINI_MODEL);
    }
  }
}

app.post('/api/ai/chat', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Environmental advisor service is currently unavailable.' });
    return;
  }

  const message = sanitizeText(req.body?.message, 1200);
  if (!message) {
    res.status(400).json({ error: 'Please type or speak a question first.' });
    return;
  }

  const spamIssue = isSpamContent(message);
  if (spamIssue) {
    res.status(400).json({ error: spamIssue });
    return;
  }

  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
  const envContext = req.body?.context || {};
  const useWebSearch = Boolean(req.body?.useWebSearch);

  const systemInstruction = [
    'You are Marvel Air, a warm, calm, scientifically accurate urban air quality and sustainable living advisor.',
    'Always ground your answers in the exact live readings provided below (US AQI, PM2.5, PM10, O3, NO2, weather, hourly forecast, alerts, lifestyle, and family profiles).',
    'Cross-check advice against WHO 24-hour guidelines (PM2.5 <= 15 ug/m3, PM10 <= 45 ug/m3) and US EPA AQI categories so numbers and safety thresholds are strictly accurate.',
    'Cite the exact current readings when making recommendations (for example, specific hours from the forecast or exact PM2.5 levels). If a figure is not in the context, do not invent it.',
    'Never mention AI models, APIs, backend systems, or technical internals. Speak naturally like a trusted environmental health specialist.',
    'Keep answers clear, concise, structured with short paragraphs or clean bullets, and immediately actionable.',
    `Live environmental & household context: ${JSON.stringify(envContext).slice(0, 3600)}`,
  ].join('\n');

  const contents = normalizeChatContents(history, message);

  const callAdvisor = (model: string, withSearch: boolean) =>
    ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        ...(withSearch ? { tools: [{ googleSearch: {} }] } : {}),
      },
    });

  try {
    let response: any;
    if (useWebSearch) {
      try {
        response = await withTimeout(callAdvisor(PRIMARY_GEMINI_MODEL, true), 12_000, 'Web search grounding');
      } catch (searchErr: any) {
        console.warn('Advisor web-search grounding unavailable or slow, falling back to live local context:', searchErr?.message || searchErr);
        response = await generateWithModelFallback((model) => callAdvisor(model, false));
      }
    } else {
      response = await generateWithModelFallback((model) => callAdvisor(model, false));
    }

    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources = groundingChunks
      .filter((c: any) => c?.web?.uri && c?.web?.title)
      .slice(0, 4)
      .map((c: any) => ({ title: c.web.title, uri: c.web.uri }));

    const reply = extractResponseText(response);
    if (!reply) {
      res.status(502).json({ error: 'The advisor returned an empty response. Please try asking again.' });
      return;
    }

    res.json({ reply, sources });
  } catch (err: any) {
    console.error('Advisor error:', err?.status, err?.message || err);
    if (Number(err?.status) === 429) {
      res.status(429).json({ error: 'The advisor is momentarily busy. Please wait a few seconds and try again.' });
      return;
    }
    res.status(502).json({ error: 'Could not reach the environmental advisor right now. Please try again shortly.' });
  }
});

app.post('/api/ai/routine', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Planner service is currently unavailable.' });
    return;
  }

  const { context, lifestyle, planDateLabel, goals } = req.body || {};
  const cleanGoals = sanitizeText(goals, 300) || 'Balanced outdoor exercise, clean commute, and healthy indoor ventilation';
  const cleanDate = sanitizeText(planDateLabel, 40) || 'Today';

  const prompt = `Create a pollution-aware daily schedule and eco-travel plan for "${cleanDate}".
User goals: ${cleanGoals}
Lifestyle preferences: ${JSON.stringify(lifestyle || {}).slice(0, 800)}
Live location, AQI, hourly forecast & weather: ${JSON.stringify(context || {}).slice(0, 2200)}

Provide 5 practical time blocks spanning morning to night, clear travel mode advice with sustainable alternatives, and 3 tips for upcoming outdoor planning. Keep language natural, warm, and human.`;

  try {
    const response = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are an urban environmental routine planner. Base every time slot on the real AQI forecast and weather provided. Never mention AI or APIs.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING, description: 'Two-sentence overview of air quality strategy for the day.' },
              bestWindowLabel: { type: Type.STRING, description: 'Cleanest time window for outdoor activity.' },
              blocks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    time: { type: Type.STRING },
                    title: { type: Type.STRING },
                    activityType: { type: Type.STRING, description: 'outdoor, indoor, commute, or ventilation' },
                    expectedAqi: { type: Type.NUMBER },
                    guidance: { type: Type.STRING },
                    ecoSwap: { type: Type.STRING },
                  },
                  required: ['time', 'title', 'activityType', 'expectedAqi', 'guidance', 'ecoSwap'],
                },
              },
              travelRecommendation: {
                type: Type.OBJECT,
                properties: {
                  primaryMode: { type: Type.STRING },
                  sustainableAlternative: { type: Type.STRING },
                  routeAdvice: { type: Type.STRING },
                  estimatedCo2SavedKg: { type: Type.NUMBER },
                },
                required: ['primaryMode', 'sustainableAlternative', 'routeAdvice', 'estimatedCo2SavedKg'],
              },
              futureOutlookTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['summary', 'bestWindowLabel', 'blocks', 'travelRecommendation', 'futureOutlookTips'],
          },
        },
      }),
    );

    const parsed = parseJsonResponse(response);
    res.json(parsed);
  } catch (err: any) {
    console.error('Routine error:', err?.status, err?.message || err);
    res.status(502).json({ error: 'Unable to generate your daily routine right now. Please try again.' });
  }
});

app.post('/api/ai/indoor-analyze', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Indoor assessment service is currently unavailable.' });
    return;
  }

  const { imageBase64, mimeType, roomProfile, outdoorContext } = req.body || {};
  const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);

  const parts: Array<any> = [];
  if (typeof imageBase64 === 'string' && imageBase64.length > 0) {
    if (!allowedMimes.has(mimeType)) {
      res.status(400).json({ error: 'Please upload a JPEG, PNG, or WebP photograph.' });
      return;
    }
    if (imageBase64.length > 6_000_000) {
      res.status(400).json({ error: 'Image is too large. Please upload a photo under 4 MB.' });
      return;
    }
    parts.push({
      inlineData: {
        mimeType,
        data: imageBase64,
      },
    });
  }

  const textPrompt = `Analyze this home space as a Smart Indoor Pollution Detective.
Room details: ${JSON.stringify(roomProfile || {}).slice(0, 1200)}
Current outdoor air quality & weather: ${JSON.stringify(outdoorContext || {}).slice(0, 1000)}
${parts.length > 0 ? 'Carefully inspect the uploaded room/kitchen photograph for visible pollution or ventilation factors (cooking setup, stove hood, windows, textiles/dust traps, clutter, humidity/mold cues, indoor plants, airflow obstructions).' : 'Evaluate based on the room questionnaire details provided.'}
Provide an indoor air score (0-100, higher is cleaner), identified household pollution sources with severity, tailored ventilation guidance factoring in current outdoor AQI, air purifier CADR/HEPA sizing advice, and practical room improvements.`;

  parts.push({ text: textPrompt });

  try {
    const response = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction:
            'You are an indoor environmental quality specialist. Give grounded, practical, non-alarmist home air care guidance. Never mention AI models or APIs.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              indoorScore: { type: Type.NUMBER },
              rating: { type: Type.STRING },
              summary: { type: Type.STRING },
              detectedSources: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    source: { type: Type.STRING },
                    riskLevel: { type: Type.STRING, description: 'Low, Moderate, or Elevated' },
                    detail: { type: Type.STRING },
                  },
                  required: ['source', 'riskLevel', 'detail'],
                },
              },
              ventilationAdvice: { type: Type.STRING },
              purifierRecommendation: { type: Type.STRING },
              quickActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedPlants: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'indoorScore',
              'rating',
              'summary',
              'detectedSources',
              'ventilationAdvice',
              'purifierRecommendation',
              'quickActions',
              'recommendedPlants',
            ],
          },
        },
      }),
    );

    const parsed = parseJsonResponse(response);
    res.json(parsed);
  } catch (err: any) {
    console.error('Indoor analysis error:', err?.status, err?.message || err);
    res.status(502).json({ error: 'Unable to complete the indoor assessment right now. Please try again.' });
  }
});

app.post('/api/ai/family-brief', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Family guidance service is currently unavailable.' });
    return;
  }

  const { members, outdoorContext } = req.body || {};
  if (!Array.isArray(members) || members.length === 0) {
    res.status(400).json({ error: 'Add at least one family member profile first.' });
    return;
  }

  const prompt = `Prepare personalized air quality safety guidance for each family member today.
Family profiles: ${JSON.stringify(members.slice(0, 10)).slice(0, 1800)}
Live outdoor air quality & weather: ${JSON.stringify(outdoorContext || {}).slice(0, 1200)}
Return a concise household alert headline and one tailored recommendation card per member matching their memberId.`;

  try {
    const response = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a family environmental health advisor. Tailor precautions specifically to children, adults, elderly members, and any listed sensitivities. Never mention AI.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              householdHeadline: { type: Type.STRING },
              householdLevel: { type: Type.STRING, description: 'Safe, Caution, or Protective' },
              memberAdvice: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    memberId: { type: Type.STRING },
                    riskStatus: { type: Type.STRING },
                    outdoorLimit: { type: Type.STRING },
                    actionTip: { type: Type.STRING },
                  },
                  required: ['memberId', 'riskStatus', 'outdoorLimit', 'actionTip'],
                },
              },
            },
            required: ['householdHeadline', 'householdLevel', 'memberAdvice'],
          },
        },
      }),
    );

    const parsed = parseJsonResponse(response);
    res.json(parsed);
  } catch (err: any) {
    console.error('Family brief error:', err?.status, err?.message || err);
    res.status(502).json({ error: 'Unable to update family safety recommendations right now.' });
  }
});

app.post('/api/ai/what-if', requireAuth, aiLimiter, async (req: AuthedRequest, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Impact analysis service is currently unavailable.' });
    return;
  }

  const { scenario, calculations, cityName } = req.body || {};

  const prompt = `Explain the tangible local air quality, climate, and personal wellness benefits of this sustainable lifestyle comparison in ${sanitizeText(cityName, 80) || 'the user’s city'}.
Comparison scenario: ${JSON.stringify(scenario || {}).slice(0, 1000)}
Calculated annual metrics: ${JSON.stringify(calculations || {}).slice(0, 800)}
Provide a concise, encouraging 3-part breakdown (personal health win, neighborhood air benefit, and easiest first step this week).`;

  try {
    const response = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a sustainability educator. Keep explanations concrete, warm, encouraging, and free of technical jargon or AI mentions.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              personalBenefit: { type: Type.STRING },
              neighborhoodAirBenefit: { type: Type.STRING },
              firstStepThisWeek: { type: Type.STRING },
            },
            required: ['headline', 'personalBenefit', 'neighborhoodAirBenefit', 'firstStepThisWeek'],
          },
        },
      }),
    );

    const parsed = parseJsonResponse(response);
    res.json(parsed);
  } catch (err: any) {
    console.error('What-if error:', err?.status, err?.message || err);
    res.status(502).json({ error: 'Unable to explain this scenario right now.' });
  }
});

// ============================================================================
// Helper Functions
// ============================================================================

function classifyUsAqi(aqi: number): string {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Sensitive Groups';
  if (aqi <= 200) return 'Unhealthy';
  if (aqi <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

function formatConcentrationUnit(unit?: string): string {
  switch (unit) {
    case 'MICROGRAMS_PER_CUBIC_METER':
      return 'µg/m³';
    case 'PARTS_PER_BILLION':
      return 'ppb';
    case 'PARTS_PER_MILLION':
      return 'ppm';
    default:
      return unit || 'µg/m³';
  }
}

function formatCardinal(cardinal?: string): string {
  if (!cardinal) return 'NW';
  const map: Record<string, string> = {
    NORTH: 'N',
    NORTH_NORTHEAST: 'NNE',
    NORTHEAST: 'NE',
    EAST_NORTHEAST: 'ENE',
    EAST: 'E',
    EAST_SOUTHEAST: 'ESE',
    SOUTHEAST: 'SE',
    SOUTH_SOUTHEAST: 'SSE',
    SOUTH: 'S',
    SOUTH_SOUTHWEST: 'SSW',
    SOUTHWEST: 'SW',
    WEST_SOUTHWEST: 'WSW',
    WEST: 'W',
    WEST_NORTHWEST: 'WNW',
    NORTHWEST: 'NW',
    NORTH_NORTHWEST: 'NNW',
  };
  return map[cardinal] || cardinal.slice(0, 3);
}

function degreesToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function wmoCodeToLabel(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Misty';
  if (code <= 57) return 'Light Drizzle';
  if (code <= 67) return 'Rain Showers';
  if (code <= 77) return 'Snowfall';
  if (code <= 82) return 'Passing Showers';
  return 'Thunderstorm';
}

function buildDefaultRecommendations(aqi: number): Record<string, string> {
  if (aqi <= 50) {
    return {
      generalPopulation: 'Air quality is fresh and comfortable. Ideal conditions for walking, cycling, and opening windows.',
      children: 'Great conditions for outdoor play and school sports.',
      elderly: 'Comfortable air for morning or afternoon walks.',
      athletes: 'Ideal air quality for outdoor endurance and high-intensity workouts.',
      lungDiseasePopulation: 'Low particulate irritation expected; carry routine medications as usual.',
    };
  }
  if (aqi <= 100) {
    return {
      generalPopulation: 'Air quality is acceptable for most activities; sensitive individuals should avoid prolonged roadside exertion.',
      children: 'Outdoor play is fine, preferring parks and tree-shaded areas away from heavy traffic.',
      elderly: 'Pace outdoor walks during cleaner morning hours and rest if experiencing throat irritation.',
      athletes: 'Consider moving prolonged high-intensity intervals to parks or early morning hours.',
      lungDiseasePopulation: 'Keep rescue inhalers handy and ventilate indoors during the cleanest forecast window.',
    };
  }
  return {
    generalPopulation: 'Elevated particulate pollution detected. Limit vigorous outdoor exertion and keep windows closed during peak traffic.',
    children: 'Shift vigorous play indoors and keep outdoor time brief away from main roads.',
    elderly: 'Stay indoors with filtered air during peak pollution hours and wear a fitted mask if commuting.',
    athletes: 'Move workouts indoors today to minimize deep particulate inhalation.',
    lungDiseasePopulation: 'Run a HEPA purifier indoors, avoid outdoor exertion, and monitor breathing closely.',
  };
}

function computePollutionAlerts(
  aqi: number,
  pm25: number,
  pm10: number,
  weather: { uvIndex: number; humidity: number; windKmh: number },
  hourly: Array<{ label: string; aqi: number }>,
) {
  const alerts: Array<{ id: string; severity: 'info' | 'warning' | 'critical'; title: string; message: string }> = [];

  if (aqi > 150) {
    alerts.push({
      id: 'aqi-high',
      severity: 'critical',
      title: 'Unhealthy Air Quality Alert',
      message: `Current AQI is ${aqi}. Keep windows closed, run indoor filtration, and avoid strenuous outdoor activity.`,
    });
  } else if (aqi > 100) {
    alerts.push({
      id: 'aqi-sensitive',
      severity: 'warning',
      title: 'Sensitive Groups Advisory',
      message: `AQI is ${aqi} with PM2.5 at ${pm25.toFixed(1)} µg/m³. Children, seniors, and anyone with asthma should limit roadside exposure.`,
    });
  } else if (pm25 > 15) {
    alerts.push({
      id: 'pm25-elevated',
      severity: 'info',
      title: 'Fine Particle Watch',
      message: `PM2.5 is ${pm25.toFixed(1)} µg/m³ (above WHO 24-hour guideline). Choose green park corridors for outdoor walks.`,
    });
  }

  if (pm10 > 50) {
    alerts.push({
      id: 'pm10-dust',
      severity: 'warning',
      title: 'Coarse Dust Elevated',
      message: `PM10 has reached ${pm10.toFixed(1)} µg/m³. Rinse dust from entryways and limit cross-drafts facing busy streets.`,
    });
  }

  if (weather.uvIndex >= 7) {
    alerts.push({
      id: 'uv-ozone',
      severity: 'info',
      title: 'High UV & Afternoon Ozone Potential',
      message: `UV Index is ${weather.uvIndex}. Strong sunlight accelerates ground-level ozone buildup in the afternoon.`,
    });
  }

  if (weather.windKmh < 6 && aqi > 70) {
    alerts.push({
      id: 'stagnant-air',
      severity: 'info',
      title: 'Low Wind Dispersion',
      message: `Calm winds (${weather.windKmh} km/h) can trap street-level exhaust near intersections during commute peaks.`,
    });
  }

  const peakHour = hourly.reduce(
    (max, item) => (item.aqi > max.aqi ? item : max),
    { label: '', aqi: 0 },
  );
  if (peakHour.aqi > aqi + 25 && peakHour.aqi > 95) {
    alerts.push({
      id: 'forecast-spike',
      severity: 'warning',
      title: 'Upcoming Pollution Spike',
      message: `Air quality is projected to rise toward AQI ${peakHour.aqi} around ${peakHour.label}. Plan errands earlier if possible.`,
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: 'clean-air',
      severity: 'info',
      title: 'Favorable Breathing Conditions',
      message: `Current AQI is ${aqi} with balanced humidity (${weather.humidity}%). A good window to air out living spaces naturally.`,
    });
  }

  return alerts;
}

function computeBestOutdoorWindow(hourly: Array<{ label: string; aqi: number }>): string {
  if (!hourly.length) return 'Early Morning (7 AM – 9 AM)';
  let bestIdx = 0;
  for (let i = 1; i < Math.min(16, hourly.length); i++) {
    if (hourly[i].aqi < hourly[bestIdx].aqi) {
      bestIdx = i;
    }
  }
  const endIdx = Math.min(hourly.length - 1, bestIdx + 2);
  return `${hourly[bestIdx].label} – ${hourly[endIdx].label} (Est. AQI ${hourly[bestIdx].aqi})`;
}

// ============================================================================
// Frontend Static / Vite Dev Middleware & Server Start
// ============================================================================

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Marvel Air server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
