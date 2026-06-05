const POSIX_TIMEZONES = {
  UTC: 'UTC0',
  WET_WEST: 'WET0WEST,M3.5.0/1,M10.5.0',
  CET_CEST: 'CET-1CEST,M3.5.0/2,M10.5.0/3',
  EET_EEST: 'EET-2EEST,M3.5.0/3,M10.5.0/4',
  MSK: 'MSK-3',
  GST: 'GST-4',
  PKT: 'PKT-5',
  IST: 'IST-5:30',
  BDT: 'BDT-6',
  ICT: 'ICT-7',
  CST_CHINA: 'CST-8',
  JST: 'JST-9',
  KST: 'KST-9',
  AEST_AEDT: 'AEST-10AEDT,M10.1.0/2,M4.1.0/3',
  ACST_ACDT: 'ACST-9:30ACDT,M10.1.0/2,M4.1.0/3',
  AWST: 'AWST-8',
  NZST_NZDT: 'NZST-12NZDT,M9.5.0/2,M4.1.0/3',
  EST_EDT: 'EST5EDT,M3.2.0/2,M11.1.0/2',
  CST_CDT: 'CST6CDT,M3.2.0/2,M11.1.0/2',
  MST_MDT: 'MST7MDT,M3.2.0/2,M11.1.0/2',
  MST_ARIZONA: 'MST7',
  PST_PDT: 'PST8PDT,M3.2.0/2,M11.1.0/2',
  AKST_AKDT: 'AKST9AKDT,M3.2.0/2,M11.1.0/2',
  HST: 'HST10',
  AST_ADT: 'AST4ADT,M3.2.0/2,M11.1.0/2',
  BRT: 'BRT3',
  ART: 'ART3',
  WAT: 'WAT-1',
  EAT: 'EAT-3',
  SAST: 'SAST-2',
  AEST: 'AEST-10',
  COT: 'COT5',
  PET: 'PET5',
  CST_MX: 'CST6',
};

// Minimal mapping for supported local-time setup. Extend only when firmware gains support.
const IANA_TO_POSIX_MAP = {
  'Etc/UTC': POSIX_TIMEZONES.UTC,
  UTC: POSIX_TIMEZONES.UTC,

  // Europe
  'Europe/Zagreb': POSIX_TIMEZONES.CET_CEST,
  'Europe/Belgrade': POSIX_TIMEZONES.CET_CEST,
  'Europe/Sarajevo': POSIX_TIMEZONES.CET_CEST,
  'Europe/Ljubljana': POSIX_TIMEZONES.CET_CEST,
  'Europe/Skopje': POSIX_TIMEZONES.CET_CEST,
  'Europe/Vienna': POSIX_TIMEZONES.CET_CEST,
  'Europe/Berlin': POSIX_TIMEZONES.CET_CEST,
  'Europe/Paris': POSIX_TIMEZONES.CET_CEST,
  'Europe/Madrid': POSIX_TIMEZONES.CET_CEST,
  'Europe/Rome': POSIX_TIMEZONES.CET_CEST,
  'Europe/Warsaw': POSIX_TIMEZONES.CET_CEST,
  'Europe/Prague': POSIX_TIMEZONES.CET_CEST,
  'Europe/Bratislava': POSIX_TIMEZONES.CET_CEST,
  'Europe/Brussels': POSIX_TIMEZONES.CET_CEST,
  'Europe/Luxembourg': POSIX_TIMEZONES.CET_CEST,
  'Europe/Amsterdam': POSIX_TIMEZONES.CET_CEST,
  'Europe/Malta': POSIX_TIMEZONES.CET_CEST,
  'Europe/Budapest': POSIX_TIMEZONES.CET_CEST,
  'Europe/Stockholm': POSIX_TIMEZONES.CET_CEST,
  'Europe/Copenhagen': POSIX_TIMEZONES.CET_CEST,
  'Europe/Lisbon': POSIX_TIMEZONES.WET_WEST,
  'Europe/London': POSIX_TIMEZONES.WET_WEST,
  'Europe/Dublin': POSIX_TIMEZONES.WET_WEST,
  'Europe/Helsinki': POSIX_TIMEZONES.EET_EEST,
  'Europe/Athens': POSIX_TIMEZONES.EET_EEST,
  'Europe/Bucharest': POSIX_TIMEZONES.EET_EEST,
  'Europe/Sofia': POSIX_TIMEZONES.EET_EEST,
  'Asia/Nicosia': POSIX_TIMEZONES.EET_EEST,
  'Europe/Kyiv': POSIX_TIMEZONES.EET_EEST,
  'Europe/Riga': POSIX_TIMEZONES.EET_EEST,
  'Europe/Vilnius': POSIX_TIMEZONES.EET_EEST,
  'Europe/Tallinn': POSIX_TIMEZONES.EET_EEST,
  'Europe/Moscow': POSIX_TIMEZONES.MSK,

  // Nearby major non-EU cities
  'Europe/Zurich': POSIX_TIMEZONES.CET_CEST,
  'Europe/Oslo': POSIX_TIMEZONES.CET_CEST,
  'Europe/Tirane': POSIX_TIMEZONES.CET_CEST,
  'Europe/Podgorica': POSIX_TIMEZONES.CET_CEST,

  // Americas
  'America/New_York': POSIX_TIMEZONES.EST_EDT,
  'America/Toronto': POSIX_TIMEZONES.EST_EDT,
  'America/Detroit': POSIX_TIMEZONES.EST_EDT,
  'America/Chicago': POSIX_TIMEZONES.CST_CDT,
  'America/Winnipeg': POSIX_TIMEZONES.CST_CDT,
  'America/Denver': POSIX_TIMEZONES.MST_MDT,
  'America/Edmonton': POSIX_TIMEZONES.MST_MDT,
  'America/Phoenix': POSIX_TIMEZONES.MST_ARIZONA,
  'America/Los_Angeles': POSIX_TIMEZONES.PST_PDT,
  'America/Vancouver': POSIX_TIMEZONES.PST_PDT,
  'America/Anchorage': POSIX_TIMEZONES.AKST_AKDT,
  'Pacific/Honolulu': POSIX_TIMEZONES.HST,
  'America/Halifax': POSIX_TIMEZONES.AST_ADT,
  'America/Sao_Paulo': POSIX_TIMEZONES.BRT,
  'America/Argentina/Buenos_Aires': POSIX_TIMEZONES.ART,
  'America/Bogota': POSIX_TIMEZONES.COT,
  'America/Lima': POSIX_TIMEZONES.PET,
  'America/Mexico_City': POSIX_TIMEZONES.CST_MX,

  // Africa
  'Africa/Lagos': POSIX_TIMEZONES.WAT,
  'Africa/Johannesburg': POSIX_TIMEZONES.SAST,
  'Africa/Cairo': POSIX_TIMEZONES.EET_EEST,
  'Africa/Nairobi': POSIX_TIMEZONES.EAT,

  // Middle East / Asia
  'Asia/Dubai': POSIX_TIMEZONES.GST,
  'Asia/Karachi': POSIX_TIMEZONES.PKT,
  'Asia/Kolkata': POSIX_TIMEZONES.IST,
  'Asia/Dhaka': POSIX_TIMEZONES.BDT,
  'Asia/Bangkok': POSIX_TIMEZONES.ICT,
  'Asia/Jakarta': POSIX_TIMEZONES.ICT,
  'Asia/Shanghai': POSIX_TIMEZONES.CST_CHINA,
  'Asia/Hong_Kong': POSIX_TIMEZONES.CST_CHINA,
  'Asia/Singapore': POSIX_TIMEZONES.CST_CHINA,
  'Asia/Tokyo': POSIX_TIMEZONES.JST,
  'Asia/Seoul': POSIX_TIMEZONES.KST,

  // Oceania
  'Australia/Sydney': POSIX_TIMEZONES.AEST_AEDT,
  'Australia/Melbourne': POSIX_TIMEZONES.AEST_AEDT,
  'Australia/Brisbane': POSIX_TIMEZONES.AEST,
  'Australia/Adelaide': POSIX_TIMEZONES.ACST_ACDT,
  'Australia/Perth': POSIX_TIMEZONES.AWST,
  'Pacific/Auckland': POSIX_TIMEZONES.NZST_NZDT,
};

export const SUPPORTED_LOCAL_TIMEZONES = Object.freeze(Object.keys(IANA_TO_POSIX_MAP));
export const DEFAULT_LOCAL_TIMEZONE = 'Europe/Zagreb';
export const DEFAULT_LOCAL_POSIX = POSIX_TIMEZONES.CET_CEST;
const POSIX_TO_IANA_MAP = Object.freeze(
  Object.entries(IANA_TO_POSIX_MAP).reduce((acc, [iana, posix]) => {
    if (!acc[posix]) {
      acc[posix] = iana;
    }
    return acc;
  }, {})
);

export function mapIanaToPosix(ianaTimezone) {
  if (typeof ianaTimezone !== 'string') return '';
  const normalized = ianaTimezone.trim();
  if (!normalized) return '';
  return IANA_TO_POSIX_MAP[normalized] || '';
}

export function mapPosixToIana(posixTimezone) {
  if (typeof posixTimezone !== 'string') return '';
  const normalized = posixTimezone.trim();
  if (!normalized) return '';
  return POSIX_TO_IANA_MAP[normalized] || '';
}

export function resolvePreferredLocalTimezone() {
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (typeof browserTimezone !== 'string') return DEFAULT_LOCAL_TIMEZONE;
  const normalized = browserTimezone.trim();
  if (!normalized) return DEFAULT_LOCAL_TIMEZONE;
  return SUPPORTED_LOCAL_TIMEZONES.includes(normalized) ? normalized : DEFAULT_LOCAL_TIMEZONE;
}

export function isKnownPosixTimezone(posixTz) {
  if (typeof posixTz !== 'string') return false;
  const normalized = posixTz.trim();
  if (!normalized) return false;
  return Object.values(POSIX_TIMEZONES).includes(normalized);
}