/**
 * Universal barcode/QR utilities for Arogya-Vahini.
 * - Pure TypeScript ISO/IEC 15417 Code 128 Set B encoder for 1D laser/CCD/camera scanners.
 * - Safe payload parser that extracts referral tokens or patient IDs from any QR/barcode string.
 */

// Official Code 128 bar/space module width patterns (indices 0..106).
// Each pattern 0..105 sums to 11 modules; Stop (106) sums to 13 modules.
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', // 0-9
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', // 10-19
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', // 20-29
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 30-39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', // 40-49
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', // 50-59
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', // 60-69
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 70-79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', // 80-89
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', // 90-99
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112', // 100-106 (104=Start B, 106=Stop)
];

const START_CODE_B = 104;
const STOP_CODE = 106;

/**
 * Encodes printable ASCII text (char codes 32..126) into an alternating bar/space module width array
 * using Code 128 Set B with Mod-103 checksum and Stop pattern.
 */
export function encodeCode128B(text: string): number[] | null {
  if (!text) return null;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 32 || code > 126) {
      return null;
    }
  }

  const values: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < text.length; i++) {
    const val = text.charCodeAt(i) - 32;
    values.push(val);
    checksum += val * (i + 1);
  }

  values.push(checksum % 103);
  values.push(STOP_CODE);

  const modules: number[] = [];
  for (const val of values) {
    const pattern = CODE128_PATTERNS[val];
    if (!pattern) return null;
    for (let i = 0; i < pattern.length; i++) {
      modules.push(Number(pattern[i]));
    }
  }
  return modules;
}

export function formatReferralBarcode(token: string): string {
  return `AV-${token.slice(0, 12).toUpperCase()}`;
}

export function formatPatientBarcode(id: string): string {
  return `PAT-${id.slice(0, 12).toUpperCase()}`;
}

export interface ResolvedScanTarget {
  type: 'referral' | 'patient';
  code: string;
  path: string;
}

const SAFE_TOKEN_RE = /^[a-zA-Z0-9-]{4,64}$/;

function sanitizeCode(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (!cleaned || cleaned.includes('..') || !SAFE_TOKEN_RE.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function resolvePathString(pathOrSearch: string): ResolvedScanTarget | null {
  const trimmed = pathOrSearch.trim();
  const refMatch = trimmed.match(/\/referrals\/([^/?#]+)/i);
  if (refMatch && refMatch[1]) {
    const code = sanitizeCode(decodeURIComponent(refMatch[1]));
    if (code) {
      return {
        type: 'referral',
        code,
        path: `/referrals/${encodeURIComponent(code)}`,
      };
    }
  }

  const patMatch = trimmed.match(/\/patients\/([^/?#]+)/i);
  if (patMatch && patMatch[1]) {
    const code = sanitizeCode(decodeURIComponent(patMatch[1]));
    if (code) {
      return {
        type: 'patient',
        code,
        path: `/patients/${encodeURIComponent(code)}`,
      };
    }
  }

  return null;
}

/**
 * Parses any scanned QR code or 1D/2D barcode payload into a validated internal route:
 * - Full URLs (`https://.../referrals/<token>` or `/patients/<id>`)
 * - URLs with `?token=` or `?patient=` query parameters
 * - Relative paths (`/referrals/<token>`, `/patients/<id>`)
 * - JSON objects containing `url`, `token`, or `patientId`
 * - Prefixed barcodes (`AV-...`, `PAT-...`, `REF:...`, `PAT:...`)
 * - Raw UUIDs or short prefix codes (`#a1b2c3d4...`)
 */
export function resolveScannedCode(rawInput: string): ResolvedScanTarget | null {
  const input = rawInput.trim();
  if (!input) return null;

  // Reject dangerous URI schemes
  if (/^(javascript|data|vbscript|file):/i.test(input)) {
    return null;
  }

  // 1. JSON payload support
  if (input.startsWith('{') && input.endsWith('}')) {
    try {
      const parsed = JSON.parse(input) as Record<string, unknown>;
      if (typeof parsed.url === 'string') {
        const fromUrl = resolveScannedCode(parsed.url);
        if (fromUrl) return fromUrl;
      }
      if (typeof parsed.token === 'string') {
        const fromToken = resolveScannedCode(parsed.token);
        if (fromToken) return fromToken;
      }
      if (typeof parsed.patientId === 'string') {
        const code = sanitizeCode(parsed.patientId);
        if (code) {
          return { type: 'patient', code, path: `/patients/${encodeURIComponent(code)}` };
        }
      }
    } catch {
      // Fall through to standard parsing
    }
  }

  // 2. Full http(s) URL
  if (/^https?:\/\//i.test(input)) {
    try {
      const url = new URL(input);
      const fromPath = resolvePathString(url.pathname);
      if (fromPath) return fromPath;

      // Also support hash-based routes if ever used
      if (url.hash) {
        const fromHash = resolvePathString(url.hash.replace(/^#/, ''));
        if (fromHash) return fromHash;
      }

      const tokenParam = url.searchParams.get('token') || url.searchParams.get('ref');
      if (tokenParam) {
        const code = sanitizeCode(tokenParam);
        if (code) {
          return { type: 'referral', code, path: `/referrals/${encodeURIComponent(code)}` };
        }
      }

      const patientParam = url.searchParams.get('patient') || url.searchParams.get('patientId');
      if (patientParam) {
        const code = sanitizeCode(patientParam);
        if (code) {
          return { type: 'patient', code, path: `/patients/${encodeURIComponent(code)}` };
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  // 3. Relative path (/referrals/... or /patients/...)
  if (input.startsWith('/')) {
    return resolvePathString(input);
  }

  // 4. Prefixed Patient Barcode (PAT-... or PAT:...)
  const patPrefix = input.match(/^PAT[-:](.+)$/i);
  if (patPrefix && patPrefix[1]) {
    const code = sanitizeCode(patPrefix[1]);
    if (code) {
      return {
        type: 'patient',
        code,
        path: `/patients/${encodeURIComponent(code)}`,
      };
    }
  }

  // 5. Prefixed Referral Barcode (AV-... or REF-... or REF:...)
  const refPrefix = input.match(/^(?:AV|REF)[-:](.+)$/i);
  if (refPrefix && refPrefix[1]) {
    const normalized = input.toUpperCase().startsWith('AV-') ? input.toUpperCase() : refPrefix[1];
    const code = sanitizeCode(normalized);
    if (code) {
      return {
        type: 'referral',
        code,
        path: `/referrals/${encodeURIComponent(code)}`,
      };
    }
  }

  // 6. Plain UUID or token prefix (strip optional leading #)
  const plain = sanitizeCode(input);
  if (plain) {
    return {
      type: 'referral',
      code: plain,
      path: `/referrals/${encodeURIComponent(plain)}`,
    };
  }

  return null;
}
