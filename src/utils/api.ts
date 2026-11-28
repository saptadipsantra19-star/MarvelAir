export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    token?: string;
    body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'MarvelAir',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || 'Unexpected response format' };
  }

  // Tier 2 GMP Quota Defense: detect 429 or RESOURCE_EXHAUSTED from Maps/Air Quality/Weather proxies
  if (
    response.status === 429 &&
    (json?.error === 'RESOURCE_EXHAUSTED' || json?.quotaExceeded)
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  if (json?.quotaExceeded === true) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }

  if (!response.ok) {
    throw new ApiError(json?.error || `Request failed (${response.status})`, response.status);
  }

  return json as T;
}

export function getAqiTone(aqi: number): {
  label: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  hex: string;
} {
  if (aqi <= 50) {
    return {
      label: 'Good',
      textClass: 'text-[#1E6341] dark:text-[#7AD1A0]',
      bgClass: 'bg-[#E9F5EE] dark:bg-[#193326]',
      borderClass: 'border-[#C6E5D4] dark:border-[#2B5740]',
      hex: '#2E7D52',
    };
  }
  if (aqi <= 100) {
    return {
      label: 'Moderate',
      textClass: 'text-[#8A5A0A] dark:text-[#F0C265]',
      bgClass: 'bg-[#FDF5E3] dark:bg-[#332714]',
      borderClass: 'border-[#EED7A5] dark:border-[#5C441E]',
      hex: '#C48318',
    };
  }
  if (aqi <= 150) {
    return {
      label: 'Sensitive Groups',
      textClass: 'text-[#A64611] dark:text-[#F49A6A]',
      bgClass: 'bg-[#FDEEE6] dark:bg-[#381E13]',
      borderClass: 'border-[#F3C4AE] dark:border-[#63331F]',
      hex: '#D45E21',
    };
  }
  return {
    label: aqi <= 200 ? 'Unhealthy' : 'Very Unhealthy',
    textClass: 'text-[#9F1F29] dark:text-[#F48790]',
    bgClass: 'bg-[#FCEAEA] dark:bg-[#3A161A]',
    borderClass: 'border-[#F1BFC3] dark:border-[#6B252C]',
    hex: '#C22B38',
  };
}
