export const DEFAULT_INITIAL_ANGLE_DEG = 45;
const EPS = 1e-7;

export interface AngleState {
  angleDeg: number;
  angleRad: number;
  k: number;
  principalDeg: number;
  principalRad: number;
  isAlignedWithBase: boolean;
}

export function normalizeZero(val: number): number {
  return Math.abs(val) < EPS ? 0 : val;
}

export function computeAngleState(rawDeg: number, basePrincipalDeg = DEFAULT_INITIAL_ANGLE_DEG): AngleState {
  const angleDeg = normalizeZero(rawDeg);
  let k = Math.floor((angleDeg + EPS) / 360);
  let principalDeg = angleDeg - k * 360;

  if (principalDeg < 0) {
    principalDeg = 0;
  }
  if (principalDeg >= 360 - EPS) {
    k += 1;
    principalDeg = 0;
  }

  principalDeg = normalizeZero(principalDeg);
  const angleRad = (angleDeg * Math.PI) / 180;
  const principalRad = (principalDeg * Math.PI) / 180;

  // Check circular distance to basePrincipalDeg (handles 0° / 360° wrap cleanly)
  const diff = Math.abs(principalDeg - basePrincipalDeg);
  const circularDiff = Math.min(diff, 360 - diff);
  const isAlignedWithBase = circularDiff < 0.8;

  return {
    angleDeg,
    angleRad,
    k,
    principalDeg,
    principalRad,
    isAlignedWithBase,
  };
}

export function formatDeg(deg: number): string {
  const clean = normalizeZero(deg);
  const rounded = Math.round(clean);
  if (Math.abs(clean - rounded) < 0.05) {
    return `${rounded}°`;
  }
  return `${Number(clean.toFixed(2))}°`;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

/**
 * Formats an angle given in degrees into exact π fraction when applicable (denominators up to 24),
 * or clean decimal radians otherwise.
 */
export function formatRadFromDeg(deg: number): {
  primary: string;
  isPiFraction: boolean;
  decimal: string;
} {
  const cleanDeg = normalizeZero(deg);
  const rad = normalizeZero((cleanDeg * Math.PI) / 180);
  const decimalStr =
    rad === 0 ? '0' : `${Number(rad.toFixed(4))}`;

  if (cleanDeg === 0) {
    return { primary: '0', isPiFraction: true, decimal: '0' };
  }

  const ratio = cleanDeg / 180; // multiple of π
  const sign = ratio < 0 ? '-' : '';
  const absRatio = Math.abs(ratio);
  const denominators = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 18, 20, 24];

  for (const d of denominators) {
    const n = Math.round(absRatio * d);
    if (Math.abs(absRatio - n / d) < 1e-4) {
      if (n === 0) {
        return { primary: '0', isPiFraction: true, decimal: '0' };
      }
      const div = gcd(n, d);
      const sn = n / div;
      const sd = d / div;
      if (sd === 1) {
        return {
          primary: sn === 1 ? `${sign}π` : `${sign}${sn}π`,
          isPiFraction: true,
          decimal: decimalStr,
        };
      }
      return {
        primary: `${sign}${sn === 1 ? '' : sn}π/${sd}`,
        isPiFraction: true,
        decimal: decimalStr,
      };
    }
  }

  return {
    primary: `${decimalStr} rad`,
    isPiFraction: false,
    decimal: decimalStr,
  };
}

export function formatFormulaParts(state: AngleState): {
  principalDegText: string;
  principalRadText: string;
  turnsDegText: string | null;
  turnsRadText: string | null;
  totalDegText: string;
  totalRadText: string;
} {
  const principalDegText = formatDeg(state.principalDeg);
  const principalRadText = formatRadFromDeg(state.principalDeg).primary;
  const totalDegText = formatDeg(state.angleDeg);
  const totalRadText = formatRadFromDeg(state.angleDeg).primary;

  if (state.k === 0) {
    return {
      principalDegText,
      principalRadText,
      turnsDegText: null,
      turnsRadText: null,
      totalDegText,
      totalRadText,
    };
  }

  if (state.k === 1) {
    return {
      principalDegText,
      principalRadText,
      turnsDegText: '+ 360°',
      turnsRadText: '+ 2π',
      totalDegText,
      totalRadText,
    };
  }

  if (state.k > 1) {
    return {
      principalDegText,
      principalRadText,
      turnsDegText: `+ ${state.k}(360°)`,
      turnsRadText: `+ ${state.k}(2π)`,
      totalDegText,
      totalRadText,
    };
  }

  const absK = Math.abs(state.k);
  return {
    principalDegText,
    principalRadText,
    turnsDegText: absK === 1 ? '- 360°' : `- ${absK}(360°)`,
    turnsRadText: absK === 1 ? '- 2π' : `- ${absK}(2π)`,
    totalDegText,
    totalRadText,
  };
}

export function formatTurnLabelArabic(k: number): string {
  if (k === 0) return 'عند البداية';
  if (k === 1) return 'بعد دورة كاملة';
  if (k === 2) return 'بعد دورتين';
  if (k === 3) return 'بعد ثلاث دورات';
  if (k >= 4 && k <= 10) return `بعد ${k} دورات`;
  if (k > 10) return `بعد ${k} دورة`;
  if (k === -1) return 'بعد طرح دورة كاملة';
  if (k === -2) return 'بعد طرح دورتين';
  const absK = Math.abs(k);
  if (absK >= 3 && absK <= 10) return `بعد طرح ${absK} دورات`;
  return `بعد طرح ${absK} دورة`;
}

function normalizeArabicDigits(input: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  return input
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/[−–]/g, '-')
    .trim();
}

/**
 * Parses teacher input in either degrees or radians (supports decimals, fractions, and π/pi notation).
 * Returns angle in degrees or null if invalid.
 */
export function parseTeacherAngleInput(
  rawInput: string,
  unit: 'deg' | 'rad'
): number | null {
  const cleaned = normalizeArabicDigits(rawInput).replace(/\s+/g, '');
  if (!cleaned) return null;

  if (unit === 'deg') {
    if (cleaned.includes('/')) {
      const parts = cleaned.split('/');
      if (parts.length !== 2) return null;
      const num = Number(parts[0]);
      const den = Number(parts[1]);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
      return num / den;
    }
    const val = Number(cleaned);
    return Number.isFinite(val) ? val : null;
  }

  // Radian mode: handle π or pi expressions like π/4, -7π/2, 8.75π, 2pi, or pure numeric radians like 66
  const lower = cleaned.toLowerCase();
  const hasPi = lower.includes('π') || lower.includes('pi');

  if (!hasPi) {
    if (lower.includes('/')) {
      const parts = lower.split('/');
      if (parts.length !== 2) return null;
      const num = Number(parts[0]);
      const den = Number(parts[1]);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
      return ((num / den) * 180) / Math.PI;
    }
    const radVal = Number(lower);
    if (!Number.isFinite(radVal)) return null;
    return (radVal * 180) / Math.PI;
  }

  // Parse aπ/b or aπ
  const normalizedPi = lower.replace(/pi/g, 'π');
  const slashParts = normalizedPi.split('/');
  if (slashParts.length > 2) return null;

  const numerRaw = slashParts[0];
  const denomRaw = slashParts[1];

  // Must contain π in numerator (or handle simple forms)
  if (!numerRaw.includes('π')) return null;

  const coeffStr = numerRaw.replace(/π/g, '');
  let coeff = 1;
  if (coeffStr === '' || coeffStr === '+') {
    coeff = 1;
  } else if (coeffStr === '-') {
    coeff = -1;
  } else {
    const parsedCoeff = Number(coeffStr);
    if (!Number.isFinite(parsedCoeff)) return null;
    coeff = parsedCoeff;
  }

  let denom = 1;
  if (denomRaw !== undefined) {
    const parsedDen = Number(denomRaw);
    if (!Number.isFinite(parsedDen) || parsedDen === 0) return null;
    denom = parsedDen;
  }

  const rad = (coeff * Math.PI) / denom;
  return (rad * 180) / Math.PI;
}
