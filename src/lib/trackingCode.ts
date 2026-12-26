const CROCKFORD_CHARS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates a deterministic, collision-resistant unique Tracking Code Number
 * for any record ID (e.g. "APP-001" -> "TRK-APP-001-7F3K", "REQ-010" -> "TRK-REQ-010-A5WP").
 * Calling this on an existing TRK-... value returns it normalized without double-prefixing.
 */
export function generateTrackingCode(rawId: string): string {
  const clean = (rawId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!clean) return 'TRK-UNKNOWN-0000';
  if (/^TRK-[A-Z0-9_-]+-[0-9A-HJ-NP-Z]{4}$/.test(clean)) {
    return clean;
  }
  let hash = 0x811c9dc5;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  let suffix = '';
  let val = hash;
  for (let i = 0; i < 4; i++) {
    suffix = CROCKFORD_CHARS[val % CROCKFORD_CHARS.length] + suffix;
    val = Math.floor(val / CROCKFORD_CHARS.length);
  }
  return `TRK-${clean}-${suffix}`;
}

export function getRecordTrackingCode(id: string, explicitTrackingCode?: string): string {
  const trimmed = (explicitTrackingCode || '').trim().toUpperCase();
  if (trimmed) return trimmed;
  return generateTrackingCode(id);
}

export function normalizeAlnum(val?: string): string {
  return (val || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function normalizePhoneDigitsSearch(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('260') && digits.length >= 12) return digits.slice(3);
  if (digits.startsWith('0') && digits.length >= 10) return digits.slice(1);
  return digits;
}

/**
 * Normalizes a citizen/admin tracking search string:
 * - Extracts `?track=...` / `?ref=...` or `/dashboard/...` if a full QR URL was pasted
 * - Strips wrapping quotes/brackets, whitespace, and pasted labels like `CODE:`, `REF:`, `ID:`, `TRACK:`, `NRC:`, `TPIN:`
 */
export function normalizeTrackingSearchQuery(rawQuery: string): string {
  let trimmed = (rawQuery || '').trim().replace(/^["'`(<[]+|["'`>\])]+$/g, '');
  if (!trimmed) return '';

  // Strip common labels copied from verification passes, emails, or SMS confirmations
  trimmed = trimmed
    .replace(/^(?:tracking\s*(?:code|no|number|#)|code|ref(?:erence)?(?:\s*id)?|id|track|nrc(?:\s*no)?|tpin)\s*[:#\-]?\s+/i, '')
    .trim();

  if (/^https?:\/\//i.test(trimmed) || /[?&](track|ref)=/i.test(trimmed) || /\/dashboard\/[^/?#]+/i.test(trimmed)) {
    try {
      const urlObj = new URL(trimmed.startsWith('http') ? trimmed : `https://placeholder.local${trimmed.startsWith('/') ? '' : '/'}${trimmed}`);
      const trackParam = (urlObj.searchParams.get('track') || urlObj.searchParams.get('ref') || '').trim();
      if (trackParam.length >= 3) return trackParam;
      const pathMatch = urlObj.pathname.replace(/\/+$/, '').match(/\/dashboard\/([^/?#]+)$/i);
      if (pathMatch && pathMatch[1]) {
        return decodeURIComponent(pathMatch[1]).trim();
      }
    } catch {
      const qMatch = trimmed.match(/[?&](?:track|ref)=([^&#\s]+)/i);
      if (qMatch && qMatch[1]) {
        try {
          return decodeURIComponent(qMatch[1]).trim();
        } catch {
          return qMatch[1].trim();
        }
      }
    }
  }

  return trimmed;
}

export interface RecordSearchFields {
  id?: string;
  trackingCode?: string;
  extraIds?: Array<string | undefined>;
  nrc?: string;
  phone?: string;
  email?: string;
  tpin?: string;
  textFields?: Array<string | undefined>;
}

/**
 * Universal search matcher across Tracking Codes (canonical `TRK-REQ-010-A5WP`, legacy `TRK-REQ-010`,
 * or raw ID `REQ-010`), QR deep-link URLs, NRCs (with or without slashes), ZRA TPINs, phones, emails,
 * and general text fields.
 */
export function matchesRecordSearch(rawQuery: string, fields: RecordSearchFields): boolean {
  const normalizedQuery = normalizeTrackingSearchQuery(rawQuery);
  const qLower = normalizedQuery.toLowerCase();
  if (!qLower) return true;

  const qAlnum = normalizeAlnum(normalizedQuery);
  const qPhone = normalizePhoneDigitsSearch(normalizedQuery);

  const idCandidates: string[] = [];
  if (fields.id) {
    const cleanId = fields.id.trim();
    if (cleanId) {
      idCandidates.push(cleanId);
      idCandidates.push(getRecordTrackingCode(cleanId, fields.trackingCode));
      if (!cleanId.toUpperCase().startsWith('TRK-')) {
        idCandidates.push(`TRK-${cleanId}`);
      }
    }
  }
  if (fields.trackingCode) idCandidates.push(fields.trackingCode.trim());
  if (fields.extraIds) {
    for (const extra of fields.extraIds) {
      if (extra && extra.trim()) {
        const cleanExtra = extra.trim();
        idCandidates.push(cleanExtra);
        idCandidates.push(getRecordTrackingCode(cleanExtra));
        if (!cleanExtra.toUpperCase().startsWith('TRK-')) {
          idCandidates.push(`TRK-${cleanExtra}`);
        }
      }
    }
  }

  const isTokenBoundaryMatch = (haystack: string, needle: string): boolean => {
    let idx = haystack.indexOf(needle);
    while (idx !== -1) {
      const before = idx === 0 ? '' : haystack[idx - 1];
      if (idx === 0 || before === '-' || before === '_' || before === '/') {
        return true;
      }
      idx = haystack.indexOf(needle, idx + 1);
    }
    return false;
  };

  for (const candidate of idCandidates) {
    const candLower = candidate.toLowerCase();
    if (candLower === qLower || isTokenBoundaryMatch(candLower, qLower)) return true;
    if (qAlnum.length >= 3) {
      const candAlnum = normalizeAlnum(candidate);
      if (
        candAlnum === qAlnum ||
        candAlnum.startsWith(qAlnum) ||
        candAlnum.startsWith(`trk${qAlnum}`)
      ) {
        return true;
      }
    }
  }

  // Handle searching `TRK-REQ-010-XXXX` even if the suffix hash was copied from another prefix or partial form:
  // If query is `TRK-<CORE>-<4CHARS>` and <CORE> matches `fields.id` or `extraIds` AND canonical code matches:
  const trkFullMatch = qLower.match(/^trk-([a-z0-9_-]+)-[0-9a-hj-np-z]{4}$/i);
  if (trkFullMatch) {
    const core = trkFullMatch[1];
    for (const rawCandidate of [fields.id, ...(fields.extraIds || [])]) {
      if (!rawCandidate) continue;
      if (
        rawCandidate.trim().toLowerCase() === core &&
        getRecordTrackingCode(rawCandidate, fields.trackingCode).toLowerCase() === qLower
      ) {
        return true;
      }
    }
  }

  if (fields.nrc) {
    const nrcLower = fields.nrc.trim().toLowerCase();
    if (nrcLower === qLower || nrcLower.includes(qLower)) return true;
    if (qAlnum.length >= 4 && normalizeAlnum(fields.nrc).includes(qAlnum)) return true;
  }

  if (fields.tpin) {
    const tpinLower = fields.tpin.trim().toLowerCase();
    if (tpinLower === qLower || tpinLower.includes(qLower)) return true;
    if (qAlnum.length >= 4 && normalizeAlnum(fields.tpin).includes(qAlnum)) return true;
  }

  if (fields.email) {
    const emailLower = fields.email.trim().toLowerCase();
    if (emailLower === qLower || (qLower.length >= 3 && emailLower.includes(qLower))) return true;
  }

  if (fields.phone) {
    const phoneRaw = fields.phone.replace(/\s+/g, '').toLowerCase();
    if (phoneRaw.includes(qLower.replace(/\s+/g, ''))) return true;
    if (qPhone.length >= 3 && normalizePhoneDigitsSearch(fields.phone).includes(qPhone)) return true;
  }

  if (fields.textFields) {
    for (const txt of fields.textFields) {
      if (txt && txt.toLowerCase().includes(qLower)) return true;
    }
  }

  return false;
}

export interface SmartExtractedEntities {
  trackingCodes: string[];
  referenceIds: string[];
  nrc: string | null;
  tpin: string | null;
  email: string | null;
  phone: string | null;
  receiptNo: string | null;
  amountZmw: number | null;
  suggestedQuery: string;
}

export function formatZambianNrc(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9) {
    return `${digits.slice(0, 6)}/${digits.slice(6, 8)}/${digits.slice(8, 9)}`;
  }
  const slashMatch = raw.match(/\b(\d{5,6})\s*[/\-\s]\s*(\d{2})\s*[/\-\s]\s*(\d)\b/);
  if (slashMatch) {
    return `${slashMatch[1]}/${slashMatch[2]}/${slashMatch[3]}`;
  }
  return raw.trim() || null;
}

/**
 * Deterministically extracts Zambian CDF Tracking Codes, Ref IDs, NRC numbers,
 * TPINs, mobile phone numbers, emails, and receipt references from any pasted QR link,
 * SMS confirmation, or OCR text.
 */
export function extractSmartTrackingEntities(rawText: string): SmartExtractedEntities {
  const text = (rawText || '').trim();
  const trackingCodes: string[] = [];
  const referenceIds: string[] = [];
  const seenTrk = new Set<string>();
  const seenRef = new Set<string>();

  const pushTrk = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (clean.length >= 6 && !seenTrk.has(clean)) {
      seenTrk.add(clean);
      trackingCodes.push(clean);
    }
  };
  const pushRef = (ref: string) => {
    const clean = ref.trim().toUpperCase();
    if (clean.length >= 3 && !seenRef.has(clean)) {
      seenRef.add(clean);
      referenceIds.push(clean);
    }
  };

  // 1. URL track/ref/dashboard extraction
  const urlMatches = text.match(/https?:\/\/[^\s"'<>]+|\/dashboard\/[^\s"'<>]+/gi) || [];
  for (const u of urlMatches) {
    const extracted = normalizeTrackingSearchQuery(u);
    if (/^TRK-/i.test(extracted)) pushTrk(extracted);
    else if (/^[A-Z]{2,5}-?\d{2,}/i.test(extracted)) pushRef(extracted);
  }

  // 2. Explicit TRK-... tracking codes
  const trkMatches = text.match(/\bTRK-[A-Z0-9_-]{3,}(?:-[0-9A-HJ-NP-Z]{4})?\b/gi) || [];
  for (const m of trkMatches) pushTrk(m);

  // Extract underlying record IDs from any matched TRK-<CORE>-<HASH4> or TRK-<CORE> codes
  for (const code of trackingCodes) {
    const coreWithSuffix = code.match(/^TRK-([A-Z0-9_-]+)-[0-9A-HJ-NP-Z]{4}$/i);
    if (coreWithSuffix?.[1]) {
      pushRef(coreWithSuffix[1]);
    } else {
      const corePlain = code.match(/^TRK-([A-Z0-9_-]{3,})$/i);
      if (corePlain?.[1]) pushRef(corePlain[1]);
    }
  }

  // 3. Record IDs (APP-001, REQ-010, RPT-003, BID-..., LOAN-..., GRT-..., BUR-..., P001, PRQ-..., PV-...)
  const textWithoutTrk = text.replace(/\bTRK-[A-Z0-9_-]{3,}(?:-[0-9A-HJ-NP-Z]{4})?\b/gi, ' ');
  const refMatches =
    textWithoutTrk.match(/\b(?:APP|REQ|RPT|BID|LOAN|GRT|BUR|PRQ|SEP|PV|CB|WFL|WDC|IPC|SUP)-[A-Z0-9-]{2,}\b|\bP\d{3,4}\b/gi) || [];
  for (const m of refMatches) pushRef(m);

  // 4. Zambian NRC (XXXXXX/XX/X or spaced/hyphenated 6-2-1 digits)
  let nrc: string | null = null;
  const nrcMatch = text.match(/\b\d{5,6}\s*[/\-\s]\s*\d{2}\s*[/\-\s]\s*\d\b/);
  if (nrcMatch) {
    nrc = formatZambianNrc(nrcMatch[0]);
  } else {
    const labeledNrc = text.match(/(?:NRC|National\s*Registration(?:\s*Card)?)[:\s#-]*(\d{9})/i);
    if (labeledNrc) nrc = formatZambianNrc(labeledNrc[1]);
  }

  // 5. ZRA TPIN (10 digits typically starting with 10 or 20)
  let tpin: string | null = null;
  const tpinLabeled = text.match(/(?:TPIN|Tax\s*Payer)[:\s#-]*(\d{10})\b/i);
  const tpinGeneric = text.match(/\b[12]0\d{8}\b/);
  if (tpinLabeled) tpin = tpinLabeled[1];
  else if (tpinGeneric) tpin = tpinGeneric[0];

  // 6. Email
  const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const email = emailMatch ? emailMatch[0].trim() : null;

  // 7. Phone (Zambian +260 / 097 / 096 / 095 / 077 / 076 / 057 etc.)
  let phone: string | null = null;
  const phoneMatch = text.match(/(?:^|[^\d])((?:\+?260[\s-]?|0)[579](?:[\s-]?\d){8})\b/);
  if (phoneMatch?.[1]) {
    phone = phoneMatch[1].replace(/[\s-]+/g, '');
  }

  // 8. Receipt / Invoice Number
  let receiptNo: string | null = null;
  const receiptMatch = text.match(/\b(?:INV|RCT|RV|GRZ-RV|KVTC|REC)-[A-Z0-9-]{2,}\b/i);
  if (receiptMatch) receiptNo = receiptMatch[0].toUpperCase();

  // 9. Amount in ZMW / K
  let amountZmw: number | null = null;
  const amtMatches = [...text.matchAll(/(?:ZMW|K)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi)];
  if (amtMatches.length > 0) {
    const nums = amtMatches
      .map((m) => Number(m[1].replace(/,/g, '')))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length > 0) {
      amountZmw = Math.max(...nums);
    }
  }

  const suggestedQuery =
    trackingCodes[0] ||
    referenceIds[0] ||
    nrc ||
    tpin ||
    email ||
    phone ||
    receiptNo ||
    normalizeTrackingSearchQuery(text);

  return {
    trackingCodes,
    referenceIds,
    nrc,
    tpin,
    email,
    phone,
    receiptNo,
    amountZmw,
    suggestedQuery,
  };
}
