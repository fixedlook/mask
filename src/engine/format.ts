import { Timeframe } from '../types';

export interface TimezoneOption {
  id: string;
  label: string;
  short: string;
}

export const TIMEZONES: TimezoneOption[] = [
  { id: 'UTC', label: 'UTC', short: 'UTC' },
  { id: 'America/New_York', label: 'New York', short: 'NY' },
  { id: 'America/Chicago', label: 'Chicago', short: 'CT' },
  { id: 'America/Los_Angeles', label: 'Los Angeles', short: 'PT' },
  { id: 'Europe/London', label: 'London', short: 'LDN' },
  { id: 'Europe/Berlin', label: 'Berlin', short: 'BER' },
  { id: 'Europe/Rome', label: 'Rome', short: 'ROM' },
  { id: 'Asia/Tokyo', label: 'Tokyo', short: 'TYO' },
  { id: 'Asia/Hong_Kong', label: 'Hong Kong', short: 'HKG' },
  { id: 'Asia/Singapore', label: 'Singapore', short: 'SGP' },
  { id: 'Australia/Sydney', label: 'Sydney', short: 'SYD' },
  { id: 'Etc/GMT+5', label: 'Exchange (CT)', short: 'EX' },
];

const fmtCache = new Map<string, Intl.DateTimeFormat>();

function getFmt(tz: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = tz + JSON.stringify(opts);
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: tz });
    fmtCache.set(key, f);
  }
  return f;
}

const partsCache = new Map<string, Record<string, string>>();

function getParts(ts: number, tz: string): Record<string, string> {
  const key = `${ts}|${tz}`;
  const hit = partsCache.get(key);
  if (hit) return hit;
  const f = getFmt(tz, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts: Record<string, string> = {};
  for (const p of f.formatToParts(new Date(ts * 1000))) parts[p.type] = p.value;
  if (partsCache.size > 20000) partsCache.clear();
  partsCache.set(key, parts);
  return parts;
}

export function formatTimeHHMM(ts: number, tz: string): string {
  const p = getParts(ts, tz);
  return `${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
}

export function formatTimeHHMMSS(ts: number, tz: string): string {
  const p = getParts(ts, tz);
  return `${p.hour === '24' ? '00' : p.hour}:${p.minute}:${p.second}`;
}

export function formatDateMD(ts: number, tz: string): string {
  const p = getParts(ts, tz);
  return `${p.month}/${p.day}`;
}

export function formatDateISO(ts: number, tz: string): string {
  const p = getParts(ts, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

export function formatFullTime(ts: number, tz: string, withSeconds = false): string {
  const p = getParts(ts, tz);
  const hh = p.hour === '24' ? '00' : p.hour;
  return `${p.weekday} ${p.day} ${monthName(p.month)} ${p.year}  ${hh}:${p.minute}${
    withSeconds ? ':' + p.second : ''
  }`;
}

export function formatAxisLabel(ts: number, tz: string, tf: Timeframe, barWidth: number): string {
  const p = getParts(ts, tz);
  const hh = p.hour === '24' ? '00' : p.hour;
  if (tf === '1D') return `${p.day} ${monthName(p.month)}`;
  if (barWidth > 60 && (tf === '1m' || tf === '3m' || tf === '5m')) {
    return `${hh}:${p.minute}:${p.second}`;
  }
  if (tf === '4h' || tf === '1h') {
    // show date at day boundary, else time
    return hh === '00' || hh === '18' ? `${p.day} ${monthName(p.month)}` : `${hh}:${p.minute}`;
  }
  return `${hh}:${p.minute}`;
}

export function formatSessionDate(ts: number, tz: string): string {
  const p = getParts(ts, tz);
  return `${p.weekday}, ${p.day} ${monthName(p.month)} ${p.year}`;
}

export function getDateParts(ts: number, tz: string) {
  const p = getParts(ts, tz);
  return {
    year: parseInt(p.year, 10),
    month: parseInt(p.month, 10),
    day: parseInt(p.day, 10),
    hour: parseInt(p.hour, 10),
    minute: parseInt(p.minute, 10),
  };
}

export function monthName(mm: string): string {
  const names = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  return names[parseInt(mm, 10) - 1] || mm;
}

/** Converts a wall-clock date/time in a given IANA timezone to a UTC unix timestamp (seconds). */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  tz: string
): number {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
  // Determine the offset of the target timezone at that instant
  const dtf = getFmt(tz, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = dtf.formatToParts(new Date(utcGuess));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const asUtc = Date.UTC(
    parseInt(map.year, 10),
    parseInt(map.month, 10) - 1,
    parseInt(map.day, 10),
    parseInt(map.hour === '24' ? '00' : map.hour, 10),
    parseInt(map.minute, 10),
    parseInt(map.second, 10)
  );
  const offset = asUtc - utcGuess;
  return Math.floor((utcGuess - offset) / 1000);
}

/** e.g. "UTC+1", "UTC-5", "UTC" for the given instant in a timezone. */
export function getUtcOffsetLabel(ts: number, tz: string): string {
  try {
    const f = getFmt(tz, { timeZoneName: 'shortOffset', hour: '2-digit', minute: '2-digit', hour12: false });
    const parts = f.formatToParts(new Date(ts * 1000));
    const name = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'UTC';
    const m = name.match(/GMT([+-]\d{1,2}(?::\d{2})?)/);
    if (!m) return 'UTC';
    const raw = m[1];
    const num = raw.includes(':') ? raw : `${raw}`;
    return `UTC${num}`;
  } catch {
    return 'UTC';
  }
}
