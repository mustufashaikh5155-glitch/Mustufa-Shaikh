import type {
  Branch,
  DeliveryCoverageResult,
  DeliveryZone,
} from '../types/restaurant';

export const CITY_OPTIONS = [
  'Hyderabad',
  'Karachi',
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Multan',
  'Faisalabad',
  'Peshawar',
] as const;

export const OPERATING_DAYS_OPTIONS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const;

export const PRESET_CITY_AREAS: Record<string, string[]> = {
  Hyderabad: [
    'Latifabad',
    'Autobahn Road',
    'Qasimabad',
    'Saddar',
    'Hirabad',
    'Hala Naka',
  ],
  Karachi: [
    'Clifton',
    'DHA Phase 5',
    'DHA Phase 6',
    'Boat Basin',
    'PECHS',
    'Gulshan-e-Iqbal',
  ],
  Lahore: [
    'Gulberg',
    'Model Town',
    'DHA Phase 3',
    'Johar Town',
    'Bahria Town',
  ],
  Islamabad: [
    'F-6 Markaz',
    'F-7 Markaz',
    'F-10 Markaz',
    'G-11',
    'Blue Area',
  ],
  Rawalpindi: [
    'Saddar',
    'Bahria Town',
    'Chaklala Scheme III',
    'Satellite Town',
  ],
  Multan: [
    'Cantt',
    'Model Town',
    'Gulgasht Colony',
    'Wapda Town',
  ],
  Faisalabad: [
    'Peoples Colony',
    'D Ground',
    'Madina Town',
    'Civil Lines',
  ],
  Peshawar: [
    'Hayatabad',
    'University Town',
    'Saddar',
    'Gulbahar',
  ],
};

interface GeoAnchor {
  city: string;
  area?: string;
  lat: number;
  lng: number;
}

const CITY_ANCHORS: GeoAnchor[] = [
  { city: 'Hyderabad', lat: 25.396, lng: 68.3578 },
  { city: 'Karachi', lat: 24.8607, lng: 67.0011 },
  { city: 'Lahore', lat: 31.5204, lng: 74.3587 },
  { city: 'Islamabad', lat: 33.6844, lng: 73.0479 },
  { city: 'Rawalpindi', lat: 33.5651, lng: 73.0169 },
  { city: 'Multan', lat: 30.1575, lng: 71.5249 },
  { city: 'Faisalabad', lat: 31.4504, lng: 73.135 },
  { city: 'Peshawar', lat: 34.0151, lng: 71.5249 },
];

const AREA_ANCHORS: GeoAnchor[] = [
  // Hyderabad
  { city: 'Hyderabad', area: 'Latifabad', lat: 25.3694, lng: 68.3639 },
  { city: 'Hyderabad', area: 'Autobahn Road', lat: 25.3792, lng: 68.3683 },
  { city: 'Hyderabad', area: 'Qasimabad', lat: 25.3886, lng: 68.3323 },
  { city: 'Hyderabad', area: 'Saddar', lat: 25.396, lng: 68.3578 },
  { city: 'Hyderabad', area: 'Hirabad', lat: 25.4055, lng: 68.3632 },
  { city: 'Hyderabad', area: 'Hala Naka', lat: 25.419, lng: 68.379 },
  // Karachi
  { city: 'Karachi', area: 'Clifton', lat: 24.8138, lng: 67.0299 },
  { city: 'Karachi', area: 'DHA Phase 5', lat: 24.7937, lng: 67.0439 },
  { city: 'Karachi', area: 'DHA Phase 6', lat: 24.7872, lng: 67.0722 },
  { city: 'Karachi', area: 'Boat Basin', lat: 24.8256, lng: 67.0258 },
  { city: 'Karachi', area: 'PECHS', lat: 24.8719, lng: 67.0589 },
  { city: 'Karachi', area: 'Gulshan-e-Iqbal', lat: 24.9204, lng: 67.0944 },
  // Lahore
  { city: 'Lahore', area: 'Gulberg', lat: 31.5112, lng: 74.3511 },
  { city: 'Lahore', area: 'Model Town', lat: 31.4839, lng: 74.3257 },
  { city: 'Lahore', area: 'DHA Phase 3', lat: 31.4744, lng: 74.3746 },
  { city: 'Lahore', area: 'Johar Town', lat: 31.4697, lng: 74.2728 },
  { city: 'Lahore', area: 'Bahria Town', lat: 31.3679, lng: 74.1818 },
  // Islamabad
  { city: 'Islamabad', area: 'F-6 Markaz', lat: 33.7301, lng: 73.0752 },
  { city: 'Islamabad', area: 'F-7 Markaz', lat: 33.7215, lng: 73.0561 },
  { city: 'Islamabad', area: 'F-10 Markaz', lat: 33.6967, lng: 73.0125 },
  { city: 'Islamabad', area: 'G-11', lat: 33.6687, lng: 72.9967 },
  { city: 'Islamabad', area: 'Blue Area', lat: 33.7104, lng: 73.0631 },
];

const DISALLOWED_LOCATION_LABELS = new Set([
  'other',
  'others',
  'other city',
  'other cities',
  'other area',
  'other areas',
  'custom',
  'unknown',
  'n/a',
  'none',
  'test',
  'fake',
]);

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeAreaDisplay(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function normalizeAreaKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isDisallowedLocationLabel(value: string): boolean {
  const norm = normalizeText(value);
  if (!norm) return true;
  if (DISALLOWED_LOCATION_LABELS.has(norm)) return true;
  if (norm.startsWith('current location') || norm.startsWith('gps pin')) return true;
  return false;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatTime12h(time24: string): string {
  const match = time24.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return time24;
  const h24 = Number(match[1]);
  const mins = match[2];
  if (!Number.isFinite(h24) || h24 < 0 || h24 > 23) return time24;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${period}`;
}

export function formatOperatingDaysLabel(days: string[]): string {
  const clean = days.filter((d) =>
    (OPERATING_DAYS_OPTIONS as readonly string[]).includes(d),
  );
  if (clean.length === 0) return 'Mon–Sun';
  if (clean.length === 7) return 'Mon–Sun';
  if (clean.length === 6 && !clean.includes('Mon')) {
    return 'Tue–Sun';
  }
  if (
    clean.length === 5 &&
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].every((d) => clean.includes(d))
  ) {
    return 'Mon–Fri';
  }
  return clean.join(', ');
}

export function formatBranchHoursSummary(
  openingTime: string,
  closingTime: string,
  operatingDays: string[],
  fallbackHours?: string,
): string {
  if (!openingTime.trim() || !closingTime.trim()) {
    return fallbackHours?.trim() || 'Mon–Sun · 12:00 PM – 1:00 AM';
  }
  const dayLabel = formatOperatingDaysLabel(operatingDays);
  return `${dayLabel} · ${formatTime12h(openingTime)} – ${formatTime12h(closingTime)}`;
}

export function resolveBranchZones(
  branch: Pick<Branch, 'deliveryZones' | 'deliveryAreas' | 'areaDeliveryFees'>,
): DeliveryZone[] {
  if (Array.isArray(branch.deliveryZones) && branch.deliveryZones.length > 0) {
    const seen = new Set<string>();
    const zones: DeliveryZone[] = [];
    for (let idx = 0; idx < branch.deliveryZones.length; idx++) {
      const z = branch.deliveryZones[idx];
      if (!z || typeof z.name !== 'string') continue;
      const cleanName = normalizeAreaDisplay(z.name);
      const key = normalizeAreaKey(cleanName);
      if (!cleanName || !key || isDisallowedLocationLabel(cleanName) || seen.has(key)) {
        continue;
      }
      seen.add(key);
      zones.push({
        id: z.id || `zone-${idx + 1}`,
        name: cleanName,
        deliveryFee: Math.max(0, Number(z.deliveryFee) || 0),
        enabled: z.enabled !== false,
      });
    }
    return zones;
  }
  const seen = new Set<string>();
  const zones: DeliveryZone[] = [];
  for (const area of branch.deliveryAreas ?? []) {
    const clean = normalizeAreaDisplay(area);
    const key = normalizeAreaKey(clean);
    if (!clean || !key || isDisallowedLocationLabel(clean) || seen.has(key)) continue;
    seen.add(key);
    const feeEntry = Object.entries(branch.areaDeliveryFees ?? {}).find(
      ([k]) => normalizeAreaKey(k) === key,
    );
    zones.push({
      id: `zone-${zones.length + 1}`,
      name: clean,
      deliveryFee: feeEntry ? Math.max(0, Number(feeEntry[1]) || 0) : 0,
      enabled: true,
    });
  }
  return zones;
}

export function getEnabledBranchDeliveryAreas(branch: Branch): string[] {
  return resolveBranchZones(branch)
    .filter((z) => z.enabled !== false)
    .map((z) => z.name);
}

export function getAvailableCities(branches: Branch[] = []): string[] {
  const seen = new Set<string>();
  const cities: string[] = [];

  for (const branch of branches) {
    if (branch.isActive === false || !branch.deliveryEnabled) continue;
    if (getEnabledBranchDeliveryAreas(branch).length === 0) continue;
    const clean = branch.city.trim();
    const key = normalizeText(clean);
    if (!clean || isDisallowedLocationLabel(clean) || seen.has(key)) continue;
    seen.add(key);
    cities.push(clean);
  }

  return cities;
}

export function isValidPakistaniCity(city: string, branches: Branch[] = []): boolean {
  const norm = normalizeText(city);
  if (!norm || isDisallowedLocationLabel(city)) return false;
  return getAvailableCities(branches).some((c) => normalizeText(c) === norm);
}

export function getAreasForCity(city: string, branches: Branch[] = []): string[] {
  const normalizedCity = normalizeText(city);
  if (!normalizedCity || isDisallowedLocationLabel(city)) return [];

  const dynamicAreas = branches
    .filter(
      (b) =>
        b.isActive !== false &&
        b.deliveryEnabled &&
        normalizeText(b.city) === normalizedCity,
    )
    .flatMap((b) => getEnabledBranchDeliveryAreas(b));

  const seen = new Set<string>();
  const merged: string[] = [];

  for (const area of dynamicAreas) {
    const clean = normalizeAreaDisplay(area);
    const key = normalizeAreaKey(clean);
    if (clean && key && !isDisallowedLocationLabel(clean) && !seen.has(key)) {
      seen.add(key);
      merged.push(clean);
    }
  }

  return merged;
}

export function isValidLocationSelection(
  city: string,
  area: string,
  branches: Branch[] = [],
): boolean {
  if (!isValidPakistaniCity(city, branches)) return false;
  const normAreaKey = normalizeAreaKey(area);
  if (!normAreaKey || isDisallowedLocationLabel(area)) return false;
  return getAreasForCity(city, branches).some(
    (a) => normalizeAreaKey(a) === normAreaKey,
  );
}

function resolveTargetCoords(
  normCity: string,
  normAreaKey: string,
  customerCoords?: { lat: number; lng: number },
): { lat: number; lng: number } | undefined {
  if (
    customerCoords &&
    Number.isFinite(customerCoords.lat) &&
    Number.isFinite(customerCoords.lng)
  ) {
    return customerCoords;
  }
  const areaAnchor = AREA_ANCHORS.find(
    (a) =>
      normalizeText(a.city) === normCity &&
      a.area &&
      normalizeAreaKey(a.area) === normAreaKey,
  );
  if (areaAnchor) return { lat: areaAnchor.lat, lng: areaAnchor.lng };
  return undefined;
}

export function checkDeliveryCoverage(
  displayCity: string,
  displayArea: string,
  branches: Branch[],
  customerCoords?: { lat: number; lng: number },
): DeliveryCoverageResult {
  const normCity = normalizeText(displayCity);
  const normAreaKey = normalizeAreaKey(displayArea);

  const cityBranches = branches
    .filter((b) => b.isActive !== false && normalizeText(b.city) === normCity)
    .sort((a, b) => {
      const pDiff =
        (a.priority ?? (a.isPrimary ? 1 : 2)) - (b.priority ?? (b.isPrimary ? 1 : 2));
      if (pDiff !== 0) return pDiff;
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return (a.estimatedDeliveryMins || 35) - (b.estimatedDeliveryMins || 35);
    });

  if (
    !normCity ||
    !normAreaKey ||
    isDisallowedLocationLabel(displayCity) ||
    isDisallowedLocationLabel(displayArea)
  ) {
    return {
      isCovered: false,
      matchingBranches: [],
      cityBranches,
      estimatedMinutes: null,
    };
  }

  const rawMatches = cityBranches.filter((branch) => {
    if (branch.isActive === false || !branch.deliveryEnabled) return false;
    const activeAreas = getEnabledBranchDeliveryAreas(branch);
    return activeAreas.some(
      (coveredArea) => normalizeAreaKey(coveredArea) === normAreaKey,
    );
  });

  const targetCoords = resolveTargetCoords(normCity, normAreaKey, customerCoords);

  const matchingBranches = [...rawMatches].sort((a, b) => {
    if (
      targetCoords &&
      typeof a.lat === 'number' &&
      typeof a.lng === 'number' &&
      typeof b.lat === 'number' &&
      typeof b.lng === 'number'
    ) {
      const distA = haversineKm(targetCoords.lat, targetCoords.lng, a.lat, a.lng);
      const distB = haversineKm(targetCoords.lat, targetCoords.lng, b.lat, b.lng);
      if (Math.abs(distA - distB) > 0.25) {
        return distA - distB;
      }
    }
    const pDiff =
      (a.priority ?? (a.isPrimary ? 1 : 2)) - (b.priority ?? (b.isPrimary ? 1 : 2));
    if (pDiff !== 0) return pDiff;
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return (a.estimatedDeliveryMins || 35) - (b.estimatedDeliveryMins || 35);
  });

  const estimatedMinutes =
    matchingBranches.length > 0
      ? matchingBranches[0].estimatedDeliveryMins || 35
      : null;

  return {
    isCovered: matchingBranches.length > 0,
    matchingBranches,
    cityBranches,
    estimatedMinutes,
  };
}

export function matchCoordinatesToLocation(
  lat: number,
  lng: number,
  branches: Branch[] = [],
): { city: string; area: string } | null {
  const activeDeliveryBranches = branches.filter(
    (b) =>
      b.isActive !== false &&
      b.deliveryEnabled &&
      getEnabledBranchDeliveryAreas(b).length > 0,
  );

  // First try matching directly against active delivery-enabled branch coordinates
  let closestBranchCity: string | null = null;
  let minBranchKm = Infinity;
  for (const branch of activeDeliveryBranches) {
    if (
      typeof branch.lat !== 'number' ||
      typeof branch.lng !== 'number' ||
      !Number.isFinite(branch.lat) ||
      !Number.isFinite(branch.lng)
    ) {
      continue;
    }
    const dist = haversineKm(lat, lng, branch.lat, branch.lng);
    if (dist < minBranchKm) {
      minBranchKm = dist;
      closestBranchCity = branch.city.trim();
    }
  }

  let matchedCity =
    closestBranchCity && minBranchKm <= 45 ? closestBranchCity : null;

  // Fallback to city anchor lookup restricted to cities that currently have active delivery branches
  if (!matchedCity) {
    const activeCityKeys = new Set(
      activeDeliveryBranches.map((b) => normalizeText(b.city)),
    );
    let closestCity: GeoAnchor | null = null;
    let minCityKm = Infinity;

    for (const anchor of CITY_ANCHORS) {
      if (branches.length > 0 && !activeCityKeys.has(normalizeText(anchor.city))) {
        continue;
      }
      const dist = haversineKm(lat, lng, anchor.lat, anchor.lng);
      if (dist < minCityKm) {
        minCityKm = dist;
        closestCity = anchor;
      }
    }

    if (closestCity && minCityKm <= 45) {
      matchedCity = closestCity.city;
    }
  }

  if (!matchedCity) {
    return null;
  }

  const cityAreas =
    branches.length > 0 ? getAreasForCity(matchedCity, branches) : [];
  const activeAreaKeys = new Set(cityAreas.map((a) => normalizeAreaKey(a)));

  const cityAreaAnchors = AREA_ANCHORS.filter(
    (a) =>
      normalizeText(a.city) === normalizeText(matchedCity) &&
      (branches.length === 0 || (a.area && activeAreaKeys.has(normalizeAreaKey(a.area)))),
  );
  let closestArea: GeoAnchor | null = null;
  let minAreaKm = Infinity;
  for (const anchor of cityAreaAnchors) {
    const dist = haversineKm(lat, lng, anchor.lat, anchor.lng);
    if (dist < minAreaKm) {
      minAreaKm = dist;
      closestArea = anchor;
    }
  }

  if (closestArea?.area && minAreaKm <= 12) {
    const canonicalArea =
      cityAreas.find(
        (a) => normalizeAreaKey(a) === normalizeAreaKey(closestArea!.area!),
      ) ?? closestArea.area;
    return {
      city: matchedCity,
      area: canonicalArea,
    };
  }

  return {
    city: matchedCity,
    area: '',
  };
}
