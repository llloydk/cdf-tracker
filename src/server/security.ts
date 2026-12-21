import crypto from "crypto";
import fs from "fs";
import path from "path";
import type express from "express";

export type AuthRole = "Admin" | "Officer" | "ACC" | "Constituency Admin" | "Citizen";

export interface SessionPayload {
  iss: string;
  sub: string;
  role: AuthRole;
  name: string;
  email?: string;
  constituency?: string;
  premium?: boolean;
  tokenVersion?: number;
  credFingerprint?: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface StoredAdminAccount {
  username: string; // lowercase normalized
  displayUsername: string;
  name: string;
  role: "Admin" | "Officer" | "ACC" | "Constituency Admin";
  constituency?: string; // assigned constituency (required for Constituency Admin)
  email?: string; // lowercase normalized approved email for OTP login
  otpEnabled?: boolean; // when true and email is set, allows email OTP login for assigned constituency
  disabled?: boolean; // when true, blocks login/OTP and invalidates existing sessions
  tokenVersion?: number; // incremented on password reset / role / scope / status change
  passwordHash: string; // scrypt$N$r$p$salt$hash
  createdAt: string;
  updatedAt?: string;
  activatedAt?: string;
}

export function normalizeConstituencyKeyServer(value: string): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\bconstituency\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface EnvAllowlistEntry {
  constituency: string;
  constituencyKey: string;
  email: string;
}

/**
 * Parses optional server-only CONSTITUENCY_ADMIN_ALLOWLIST env var.
 * Format: "Kabwata:officer1@council.gov.zm,Munali:officer2@council.gov.zm"
 */
export function parseEnvConstituencyAllowlist(raw = process.env.CONSTITUENCY_ADMIN_ALLOWLIST || ""): EnvAllowlistEntry[] {
  const entries: EnvAllowlistEntry[] = [];
  for (const part of String(raw).split(/[,;\n]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx <= 0) continue;
    const constituency = trimmed.slice(0, colonIdx).trim();
    const email = trimmed.slice(colonIdx + 1).trim().toLowerCase();
    const constituencyKey = normalizeConstituencyKeyServer(constituency);
    if (!constituencyKey || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    entries.push({ constituency, constituencyKey, email });
  }
  return entries;
}

export type RenderAdminStatus = "ready" | "needs_email" | "needs_password";

export interface RenderAdminRecord {
  id: string;
  role: "Admin" | "Constituency Admin";
  name: string;
  username: string;
  displayUsername: string;
  constituency?: string;
  constituencyKey?: string;
  email: string;
  password: string;
  status: RenderAdminStatus;
  source: "render";
}

export interface PublicRenderDirectoryEntry {
  id: string;
  role: "Admin" | "Constituency Admin";
  name: string;
  username: string;
  constituency: string;
  email: string;
  status: RenderAdminStatus;
  source: "render";
}

export interface RenderAdminEnvInput {
  adminUsername?: string;
  adminPasscode?: string;
  adminEmail?: string;
  adminName?: string;
  emailAdminTo?: string;
  constituencyAccountsRaw?: string;
  constituencyAllowlistRaw?: string;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Loads National and Constituency Admin accounts strictly from Render environment variables.
 * Format for CONSTITUENCY_ADMIN_ACCOUNTS (comma, semicolon, or newline separated):
 *   Constituency:username:email:password
 * Legacy CONSTITUENCY_ADMIN_ALLOWLIST (Constituency:email) entries appear as read-only
 * "needs_password" rows so they cannot sign in until a username and password are set in Render.
 */
function stripOuterQuotes(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function loadRenderAdminAccounts(env?: RenderAdminEnvInput): RenderAdminRecord[] {
  const accounts: RenderAdminRecord[] = [];

  // 1. National Administrator
  const displayUsername =
    stripOuterQuotes(env?.adminUsername ?? process.env.ADMIN_USERNAME ?? "admin") || "admin";
  const username = displayUsername.toLowerCase();
  const password = stripOuterQuotes(env?.adminPasscode ?? process.env.ADMIN_PASSCODE ?? "");
  const email = stripOuterQuotes(
    env?.adminEmail ?? process.env.ADMIN_EMAIL ?? env?.emailAdminTo ?? process.env.EMAIL_ADMIN_TO ?? ""
  ).toLowerCase();
  const name =
    stripOuterQuotes(env?.adminName ?? process.env.ADMIN_NAME ?? "National Administrator") ||
    "National Administrator";
  const validEmail = SIMPLE_EMAIL_RE.test(email) ? email : "";

  if (password || validEmail) {
    const status: RenderAdminStatus = !password ? "needs_password" : !validEmail ? "needs_email" : "ready";
    accounts.push({
      id: `national:${username}`,
      role: "Admin",
      name,
      username,
      displayUsername,
      email: validEmail,
      password,
      status,
      source: "render",
    });
  }

  // 2. Constituency Administrators (CONSTITUENCY_ADMIN_ACCOUNTS = Constituency:username:email:password)
  const rawAccounts = stripOuterQuotes(
    env?.constituencyAccountsRaw ?? process.env.CONSTITUENCY_ADMIN_ACCOUNTS ?? ""
  );
  const coveredKeys = new Set<string>();
  const seenAccountIds = new Set<string>();

  for (const line of rawAccounts.split(/[,;\n\r]+/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const c1 = trimmed.indexOf(":");
    const c2 = c1 > 0 ? trimmed.indexOf(":", c1 + 1) : -1;
    const c3 = c2 > 0 ? trimmed.indexOf(":", c2 + 1) : -1;
    if (c1 <= 0 || c2 <= c1 + 1 || c3 <= c2 + 1) continue;

    const constituency = trimmed.slice(0, c1).trim();
    const constKey = normalizeConstituencyKeyServer(constituency);
    const dispUser = trimmed.slice(c1 + 1, c2).trim();
    const lowerUser = dispUser.toLowerCase();
    const rawEmail = trimmed.slice(c2 + 1, c3).trim().toLowerCase();
    const acctPassword = trimmed.slice(c3 + 1).trim();
    if (!constKey || !lowerUser) continue;

    const validAcctEmail = SIMPLE_EMAIL_RE.test(rawEmail) ? rawEmail : "";
    const status: RenderAdminStatus = !acctPassword ? "needs_password" : !validAcctEmail ? "needs_email" : "ready";
    const id = `const:${constKey}:${lowerUser}`;
    if (seenAccountIds.has(id)) continue;
    seenAccountIds.add(id);
    if (validAcctEmail) coveredKeys.add(`${constKey}::${validAcctEmail}`);

    accounts.push({
      id,
      role: "Constituency Admin",
      name: `${constituency} Admin`,
      username: lowerUser,
      displayUsername: dispUser,
      constituency,
      constituencyKey: constKey,
      email: validAcctEmail,
      password: acctPassword,
      status,
      source: "render",
    });
  }

  // 3. Legacy read-only allowlist rows (cannot sign in until username & password exist in CONSTITUENCY_ADMIN_ACCOUNTS)
  const rawLegacy = stripOuterQuotes(
    env?.constituencyAllowlistRaw ?? process.env.CONSTITUENCY_ADMIN_ALLOWLIST ?? ""
  );
  for (const entry of parseEnvConstituencyAllowlist(rawLegacy)) {
    const pairKey = `${entry.constituencyKey}::${entry.email}`;
    if (coveredKeys.has(pairKey)) continue;
    coveredKeys.add(pairKey);
    accounts.push({
      id: `legacy:${entry.constituencyKey}:${entry.email}`,
      role: "Constituency Admin",
      name: `${entry.constituency} Admin`,
      username: entry.email,
      displayUsername: entry.email,
      constituency: entry.constituency,
      constituencyKey: entry.constituencyKey,
      email: entry.email,
      password: "",
      status: "needs_password",
      source: "render",
    });
  }

  return accounts;
}

export function computeRenderCredentialFingerprint(record: RenderAdminRecord): string {
  return crypto
    .createHash("sha256")
    .update(
      `v2|${record.role}|${record.constituencyKey || ""}|${record.username.toLowerCase()}|${record.email.toLowerCase()}|${record.password}`,
      "utf8"
    )
    .digest("hex")
    .slice(0, 24);
}

export function toPublicRenderDirectoryEntry(record: RenderAdminRecord): PublicRenderDirectoryEntry {
  return {
    id: record.id,
    role: record.role,
    name: record.name,
    username: record.displayUsername,
    constituency: record.constituency || "",
    email: record.email,
    status: record.status,
    source: "render",
  };
}

export type RenderCredentialLookupResult =
  | { ok: true; record: RenderAdminRecord; fingerprint: string }
  | { ok: false; code: "NOT_READY" | "INVALID_CREDENTIALS"; error: string };

export function findRenderAdminByCredentials(
  accounts: RenderAdminRecord[],
  role: "Admin" | "Constituency Admin",
  identifier: string,
  password: string,
  constituency?: string
): RenderCredentialLookupResult {
  const cleanId = String(identifier || "").trim().toLowerCase();
  const cleanPw = String(password || "");
  if (!cleanId || !cleanPw) {
    return { ok: false, code: "INVALID_CREDENTIALS", error: "Enter your username or email and password." };
  }

  const targetConstKey = role === "Constituency Admin" ? normalizeConstituencyKeyServer(constituency || "") : "";
  if (role === "Constituency Admin" && !targetConstKey) {
    return { ok: false, code: "INVALID_CREDENTIALS", error: "Select your assigned constituency." };
  }

  const candidates = accounts.filter((acct) => {
    if (acct.role !== role) return false;
    if (role === "Constituency Admin" && acct.constituencyKey !== targetConstKey) return false;
    return acct.username === cleanId || (Boolean(acct.email) && acct.email === cleanId);
  });

  if (candidates.length === 0) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      error: "Invalid credentials.",
    };
  }

  // Prefer ready candidates first
  const ordered = [...candidates].sort((a, b) => (a.status === "ready" ? -1 : b.status === "ready" ? 1 : 0));
  const candidate = ordered[0];

  if (candidate.status === "needs_password" || candidate.status === "needs_email") {
    return {
      ok: false,
      code: "NOT_READY",
      error: "Invalid credentials.",
    };
  }
  if (!verifySecretConstantTime(cleanPw, candidate.password)) {
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      error: "Invalid credentials.",
    };
  }

  return {
    ok: true,
    record: candidate,
    fingerprint: computeRenderCredentialFingerprint(candidate),
  };
}

export function evaluateRenderAdminSession(
  session: SessionPayload,
  accounts: RenderAdminRecord[]
): SessionValidationResult {
  if (session.role === "Citizen") return { active: true };
  if (session.role !== "Admin" && session.role !== "Constituency Admin") {
    return {
      active: false,
      code: "ACCOUNT_REMOVED",
      error: "Your session is no longer active. Please sign in again.",
    };
  }

  const subLower = String(session.sub || "").trim().toLowerCase();
  const constKey = session.role === "Constituency Admin" ? normalizeConstituencyKeyServer(session.constituency || "") : "";

  const record = accounts.find((acct) => {
    if (acct.role !== session.role) return false;
    if (session.role === "Constituency Admin" && acct.constituencyKey !== constKey) return false;
    return acct.username === subLower;
  });

  if (!record) {
    return {
      active: false,
      code: "ACCOUNT_REMOVED",
      error: "Your session is no longer active. Please sign in again.",
    };
  }
  if (record.status !== "ready") {
    return {
      active: false,
      code: "ACCOUNT_DISABLED",
      error: "Your session is no longer active. Contact the administrator.",
    };
  }
  const expectedFp = computeRenderCredentialFingerprint(record);
  if (!session.credFingerprint || !verifySecretConstantTime(session.credFingerprint, expectedFp)) {
    return {
      active: false,
      code: "CREDENTIALS_CHANGED",
      error: "Your credentials were updated. Please sign in again.",
    };
  }

  return { active: true };
}

export interface EnvAllowlistOverride {
  constituency: string;
  email?: string;
  otpEnabled: boolean;
  disabled: boolean;
  removed?: boolean;
  tokenVersion: number;
  updatedAt: string;
}

export interface EffectiveAllowlistRecord {
  constituencyKey: string;
  constituency: string;
  email: string;
  otpEnabled: boolean;
  disabled: boolean;
  tokenVersion: number;
  source: "render";
  updatedAt?: string;
}

export function sanitizeAllowlistToken(raw: string): string {
  return String(raw || "")
    .replace(/[,;:\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Merges base CONSTITUENCY_ADMIN_ALLOWLIST env entries with encrypted vault overrides.
 * Vault overrides take immediate precedence so edits, disables, and removals apply instantly
 * without waiting for a Render redeploy.
 */
export function getEffectiveEnvAllowlist(
  vault: AuthVaultData,
  envAllowlistRaw?: string
): EffectiveAllowlistRecord[] {
  const byKey = new Map<string, EffectiveAllowlistRecord>();
  for (const entry of parseEnvConstituencyAllowlist(envAllowlistRaw)) {
    byKey.set(entry.constituencyKey, {
      constituencyKey: entry.constituencyKey,
      constituency: entry.constituency,
      email: entry.email,
      otpEnabled: true,
      disabled: false,
      tokenVersion: 1,
      source: "render",
    });
  }

  const overrides = vault.envAllowlistOverrides || {};
  for (const [key, ov] of Object.entries(overrides)) {
    if (!ov || typeof ov !== "object") continue;
    if (ov.removed) {
      byKey.delete(key);
      continue;
    }
    const cleanConst = sanitizeAllowlistToken(ov.constituency);
    const cleanEmail = sanitizeAllowlistToken(ov.email || "").toLowerCase();
    if (!cleanConst || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      byKey.delete(key);
      continue;
    }
    byKey.set(key, {
      constituencyKey: key,
      constituency: cleanConst,
      email: cleanEmail,
      otpEnabled: ov.otpEnabled !== false,
      disabled: Boolean(ov.disabled),
      tokenVersion: Number(ov.tokenVersion) || 1,
      source: "render",
      updatedAt: ov.updatedAt,
    });
  }

  return Array.from(byKey.values()).sort((a, b) => a.constituency.localeCompare(b.constituency));
}

/**
 * Builds the exact comma-separated CONSTITUENCY_ADMIN_ALLOWLIST string for Render
 * from all active, enabled, OTP-allowed constituency entries (server allowlist + panel accounts).
 */
export function serializeAllowlistForRender(
  vault: AuthVaultData,
  envAllowlistRaw?: string
): string {
  const seenPairs = new Set<string>();
  const parts: string[] = [];
  const pushPair = (rawConst: string, rawEmail: string) => {
    const cleanConst = sanitizeAllowlistToken(rawConst);
    const cleanEmail = sanitizeAllowlistToken(rawEmail).toLowerCase();
    const key = normalizeConstituencyKeyServer(cleanConst);
    if (!cleanConst || !key || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return;
    }
    const dedupe = `${key}::${cleanEmail}`;
    if (seenPairs.has(dedupe)) return;
    seenPairs.add(dedupe);
    parts.push(`${cleanConst}:${cleanEmail}`);
  };

  for (const entry of getEffectiveEnvAllowlist(vault, envAllowlistRaw)) {
    if (!entry.disabled && entry.otpEnabled) {
      pushPair(entry.constituency, entry.email);
    }
  }
  for (const acct of vault.adminAccounts) {
    if (
      acct.role === "Constituency Admin" &&
      !acct.disabled &&
      acct.otpEnabled !== false &&
      acct.constituency &&
      acct.email
    ) {
      pushPair(acct.constituency, acct.email);
    }
  }
  return parts.join(",");
}

export interface AuthorizedConstituencyOtpMatch {
  source: "vault" | "env";
  username: string;
  name: string;
  constituency: string;
  email: string;
  tokenVersion: number;
}

/**
 * Strictly verifies whether an email is pre-authorized for Constituency Admin OTP login
 * on the requested constituency. Unlisted, disabled, or mismatched entries return null.
 */
export function findAuthorizedConstituencyOtpAccount(
  vault: AuthVaultData,
  email: string,
  constituency: string,
  envAllowlistRaw?: string
): AuthorizedConstituencyOtpMatch | null {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const targetKey = normalizeConstituencyKeyServer(constituency);
  if (!cleanEmail || !targetKey) return null;

  const vaultMatch = vault.adminAccounts.find((acct) => {
    if (acct.disabled) return false;
    if (acct.role !== "Constituency Admin") return false;
    if (acct.otpEnabled === false) return false;
    if (!acct.email || acct.email.toLowerCase() !== cleanEmail) return false;
    if (!acct.constituency) return false;
    return normalizeConstituencyKeyServer(acct.constituency) === targetKey;
  });

  if (vaultMatch && vaultMatch.constituency && vaultMatch.email) {
    return {
      source: "vault",
      username: vaultMatch.displayUsername,
      name: vaultMatch.name,
      constituency: vaultMatch.constituency,
      email: vaultMatch.email.toLowerCase(),
      tokenVersion: Number(vaultMatch.tokenVersion) || 1,
    };
  }

  const effectiveEnv = getEffectiveEnvAllowlist(vault, envAllowlistRaw);
  const envMatch = effectiveEnv.find(
    (entry) =>
      !entry.disabled &&
      entry.otpEnabled &&
      entry.email === cleanEmail &&
      entry.constituencyKey === targetKey
  );
  if (envMatch) {
    return {
      source: "env",
      username: envMatch.email,
      name: `${envMatch.constituency} Local Admin`,
      constituency: envMatch.constituency,
      email: envMatch.email,
      tokenVersion: envMatch.tokenVersion,
    };
  }

  return null;
}

export type ConstituencyOtpDiagnosis =
  | { status: "authorized"; match: AuthorizedConstituencyOtpMatch }
  | { status: "disabled"; constituency: string; email: string }
  | { status: "otp_disabled"; constituency: string; email: string }
  | { status: "not_authorized" };

/**
 * Diagnoses a constituency OTP / first-time activation lookup so the server can give
 * clear guidance when an approved email is disabled or has email-code sign-in turned off.
 */
export function diagnoseConstituencyOtpAccount(
  vault: AuthVaultData,
  email: string,
  constituency: string,
  envAllowlistRaw?: string
): ConstituencyOtpDiagnosis {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const targetKey = normalizeConstituencyKeyServer(constituency);
  if (!cleanEmail || !targetKey) return { status: "not_authorized" };

  const authorized = findAuthorizedConstituencyOtpAccount(vault, cleanEmail, constituency, envAllowlistRaw);
  if (authorized) {
    return { status: "authorized", match: authorized };
  }

  const vaultMatch = vault.adminAccounts.find(
    (acct) =>
      acct.role === "Constituency Admin" &&
      Boolean(acct.email && acct.email.toLowerCase() === cleanEmail) &&
      Boolean(acct.constituency && normalizeConstituencyKeyServer(acct.constituency) === targetKey)
  );
  if (vaultMatch && vaultMatch.constituency && vaultMatch.email) {
    if (vaultMatch.disabled) {
      return { status: "disabled", constituency: vaultMatch.constituency, email: vaultMatch.email.toLowerCase() };
    }
    if (vaultMatch.otpEnabled === false) {
      return { status: "otp_disabled", constituency: vaultMatch.constituency, email: vaultMatch.email.toLowerCase() };
    }
  }

  const effectiveEnv = getEffectiveEnvAllowlist(vault, envAllowlistRaw);
  const envMatch = effectiveEnv.find((entry) => entry.email === cleanEmail && entry.constituencyKey === targetKey);
  if (envMatch) {
    if (envMatch.disabled) {
      return { status: "disabled", constituency: envMatch.constituency, email: envMatch.email };
    }
    if (!envMatch.otpEnabled) {
      return { status: "otp_disabled", constituency: envMatch.constituency, email: envMatch.email };
    }
  }

  return { status: "not_authorized" };
}

export type SessionRevocationCode = "ACCOUNT_DISABLED" | "ACCOUNT_REMOVED" | "CREDENTIALS_CHANGED";

export type SessionValidationResult =
  | { active: true }
  | { active: false; code: SessionRevocationCode; error: string };

/**
 * Evaluates whether an already-issued admin/officer session is still active and returns
 * a specific plain-language reason when the account was disabled, removed, or updated.
 */
export function evaluateAdminSessionStatus(
  session: SessionPayload,
  vault: AuthVaultData,
  envConfig?: { envPasscode?: string; envUsername?: string; envAllowlistRaw?: string }
): SessionValidationResult {
  if (session.role === "Citizen") return { active: true };

  const envPasscode = (envConfig?.envPasscode ?? process.env.ADMIN_PASSCODE ?? "").trim();
  const envUsername = (envConfig?.envUsername ?? process.env.ADMIN_USERNAME ?? "admin").trim().toLowerCase();
  if (
    envPasscode &&
    session.role === "Admin" &&
    !session.constituency &&
    session.sub.trim().toLowerCase() === envUsername
  ) {
    return { active: true };
  }

  const subLower = session.sub.trim().toLowerCase();
  const record = vault.adminAccounts.find((a) => a.username === subLower);
  if (record) {
    if (record.disabled) {
      return {
        active: false,
        code: "ACCOUNT_DISABLED",
        error: "Your administrator access has been disabled. Contact the National Administrator.",
      };
    }
    const storedVer = Number(record.tokenVersion) || 1;
    const sessionVer = Number(session.tokenVersion) || 1;
    if (storedVer !== sessionVer) {
      return {
        active: false,
        code: "CREDENTIALS_CHANGED",
        error: "Your access details or password were updated. Please sign in again to continue.",
      };
    }
    if (record.role === "Constituency Admin") {
      if (
        !record.constituency ||
        !session.constituency ||
        normalizeConstituencyKeyServer(record.constituency) !==
          normalizeConstituencyKeyServer(session.constituency)
      ) {
        return {
          active: false,
          code: "CREDENTIALS_CHANGED",
          error: "Your assigned constituency changed. Please sign in again to continue.",
        };
      }
    }
    return { active: true };
  }

  // Env-backed Constituency Admin OTP session
  if (session.role === "Constituency Admin" && session.email && session.constituency) {
    const targetKey = normalizeConstituencyKeyServer(session.constituency);
    const cleanEmail = session.email.trim().toLowerCase();
    const override = vault.envAllowlistOverrides?.[targetKey];
    if (override?.removed) {
      return {
        active: false,
        code: "ACCOUNT_REMOVED",
        error: "This account has been removed from the system. Contact the National Administrator if you need access.",
      };
    }
    if (override?.disabled && (!override.email || override.email.toLowerCase() === cleanEmail)) {
      return {
        active: false,
        code: "ACCOUNT_DISABLED",
        error: "Your administrator access has been disabled. Contact the National Administrator.",
      };
    }
    const diagnosis = diagnoseConstituencyOtpAccount(
      vault,
      cleanEmail,
      session.constituency,
      envConfig?.envAllowlistRaw
    );
    if (diagnosis.status === "disabled") {
      return {
        active: false,
        code: "ACCOUNT_DISABLED",
        error: "Your administrator access has been disabled. Contact the National Administrator.",
      };
    }
    if (diagnosis.status !== "authorized" || diagnosis.match.source !== "env") {
      return {
        active: false,
        code: "ACCOUNT_REMOVED",
        error: "This account has been removed or updated. Contact the National Administrator if you need access.",
      };
    }
    const sessionVer = Number(session.tokenVersion) || 1;
    if (diagnosis.match.tokenVersion !== sessionVer) {
      return {
        active: false,
        code: "CREDENTIALS_CHANGED",
        error: "Your access details were updated. Please sign in again to continue.",
      };
    }
    return { active: true };
  }

  return {
    active: false,
    code: "ACCOUNT_REMOVED",
    error: "This account is no longer active in the system. Contact the National Administrator if you need access.",
  };
}

export interface StoredCitizenAccount {
  email: string; // lowercase normalized
  name: string;
  username: string;
  passwordHash: string; // scrypt$N$r$p$salt$hash
  walletEnc: string; // aes256gcm encrypted
  plan: "monthly" | "yearly";
  amount: number;
  verified: boolean;
  premium: boolean;
  createdAt: string;
  paymentProvider?: string;
  paymentReferenceEnc?: string; // aes256gcm encrypted
  paymentChannel?: string;
  paymentMode?: "live" | "sandbox";
  paymentVerifiedAt?: string;
  paymentSignatureEnc?: string; // aes256gcm encrypted
  watchlistConstituencies: string[];
  watchlistProjectIds: string[];
}

export interface PublicCitizenProfile {
  email: string;
  name: string;
  username: string;
  walletMasked: string;
  wallet: string;
  plan: "monthly" | "yearly";
  amount: number;
  verified: boolean;
  premium: boolean;
  createdAt: string;
  paymentProvider?: string;
  paymentReference?: string;
  paymentChannel?: string;
  paymentMode?: "live" | "sandbox";
  paymentVerifiedAt?: string;
  watchlistConstituencies: string[];
  watchlistProjectIds: string[];
}

export interface AuthVaultData {
  version: number;
  adminAccounts: StoredAdminAccount[];
  citizenAccounts: Record<string, StoredCitizenAccount>;
  envAllowlistOverrides?: Record<string, EnvAllowlistOverride>;
  updatedAt: string;
}

interface OtpChallengeRecord {
  purpose: string;
  saltHex: string;
  codeHashHex: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
  metadata?: Record<string, any>;
}

// ── SCRYPT PARAMETERS (OWASP-recommended strong memory-hard hashing) ──────────
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_SALT_BYTES = 16;

export async function hashPasswordScrypt(password: string): Promise<string> {
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("Password must be a non-empty string.");
  }
  const salt = crypto.randomBytes(SCRYPT_SALT_BYTES);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      password.normalize("NFKC"),
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, buf) => (err ? reject(err) : resolve(buf))
    );
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyPasswordScrypt(password: string, storedHash: string): Promise<boolean> {
  if (typeof password !== "string" || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4];
  const expectedHex = parts[5];
  if (
    !Number.isInteger(N) ||
    N < 1024 ||
    !Number.isInteger(r) ||
    r < 1 ||
    !Number.isInteger(p) ||
    p < 1 ||
    !saltHex ||
    !expectedHex
  ) {
    return false;
  }
  try {
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(expectedHex, "hex");
    if (salt.length < 8 || expected.length < 16) return false;
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(
        password.normalize("NFKC"),
        salt,
        expected.length,
        { N, r, p },
        (err, buf) => (err ? reject(err) : resolve(buf))
      );
    });
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifySecretConstantTime(input: string, expected: string): boolean {
  if (typeof input !== "string" || typeof expected !== "string" || !expected) return false;
  const a = crypto.createHash("sha256").update(input, "utf8").digest();
  const b = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

// ── AES-256-GCM AUTHENTICATED FIELD & VAULT ENCRYPTION ────────────────────────
const DEFAULT_VAULT_DIR = path.join(process.cwd(), "server-data");

function deriveMasterKey(rawSecret: string): Buffer {
  return crypto
    .createHash("sha256")
    .update(`zambia-cdf-tracker:aes256gcm:v1:${rawSecret}`, "utf8")
    .digest();
}

export function loadOrCreateEncryptionKey(vaultDir = DEFAULT_VAULT_DIR): {
  key: Buffer;
  source: "env" | "keyfile";
} {
  const envKey = (process.env.DATA_ENCRYPTION_KEY || "").trim();
  if (envKey.length >= 16) {
    return { key: deriveMasterKey(envKey), source: "env" };
  }
  if (envKey.length > 0 && envKey.length < 16) {
    console.warn(
      "[Security] DATA_ENCRYPTION_KEY is shorter than 16 characters; deriving key with server entropy. Set a 32+ character DATA_ENCRYPTION_KEY in Settings > Secrets."
    );
  }
  fs.mkdirSync(vaultDir, { recursive: true, mode: 0o700 });
  const keyFile = path.join(vaultDir, ".vault.key");
  if (fs.existsSync(keyFile)) {
    const existingHex = fs.readFileSync(keyFile, "utf8").trim();
    if (/^[0-9a-f]{64}$/i.test(existingHex)) {
      return { key: Buffer.from(existingHex, "hex"), source: "keyfile" };
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(keyFile, generated.toString("hex"), { mode: 0o600 });
  console.warn(
    "[Security] Generated local AES-256-GCM vault key (server-data/.vault.key). For production cloud deployments, set DATA_ENCRYPTION_KEY in Settings > Secrets."
  );
  return { key: generated, source: "keyfile" };
}

export function encryptAesGcm(plaintext: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext ?? ""), "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `aes256gcm:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptAesGcm(envelope: string, key: Buffer): string {
  if (!envelope) return "";
  const parts = String(envelope).split(":");
  if (parts.length !== 4 || parts[0] !== "aes256gcm") {
    throw new Error("Invalid encrypted envelope format.");
  }
  const iv = Buffer.from(parts[1], "hex");
  const authTag = Buffer.from(parts[2], "hex");
  const ciphertext = Buffer.from(parts[3], "hex");
  if (iv.length !== 12 || authTag.length !== 16) {
    throw new Error("Malformed encryption parameters.");
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

// ── MASKING HELPERS (prevent accidental PII leakage in UI/logs) ───────────────
export function maskEmail(email: string): string {
  const clean = String(email || "").trim();
  const [local, domain] = clean.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function maskWalletOrPhone(val: string): string {
  const clean = String(val || "").replace(/\s+/g, "");
  if (!clean) return "";
  if (clean.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

// ── ENCRYPTED AUTH VAULT (stored server-side outside public/ and dist/) ───────
export class EncryptedAuthVault {
  private readonly vaultFile: string;
  private readonly key: Buffer;
  public readonly keySource: "env" | "keyfile";

  constructor(options?: { vaultDir?: string; encryptionKey?: Buffer }) {
    const dir = options?.vaultDir || DEFAULT_VAULT_DIR;
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.vaultFile = path.join(dir, "auth-vault.enc.json");
    if (options?.encryptionKey) {
      this.key = options.encryptionKey;
      this.keySource = "env";
    } else {
      const loaded = loadOrCreateEncryptionKey(dir);
      this.key = loaded.key;
      this.keySource = loaded.source;
    }
  }

  public getVaultFilePath(): string {
    return this.vaultFile;
  }

  public read(): AuthVaultData {
    if (!fs.existsSync(this.vaultFile)) {
      return {
        version: 1,
        adminAccounts: [],
        citizenAccounts: {},
        updatedAt: new Date().toISOString(),
      };
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.vaultFile, "utf8"));
      if (typeof raw?.payload !== "string") {
        throw new Error("Vault payload missing.");
      }
      const decrypted = decryptAesGcm(raw.payload, this.key);
      const parsed = JSON.parse(decrypted) as Partial<AuthVaultData>;
      return {
        version: Number(parsed.version) || 1,
        adminAccounts: Array.isArray(parsed.adminAccounts) ? parsed.adminAccounts : [],
        citizenAccounts:
          parsed.citizenAccounts && typeof parsed.citizenAccounts === "object"
            ? parsed.citizenAccounts
            : {},
        envAllowlistOverrides:
          parsed.envAllowlistOverrides && typeof parsed.envAllowlistOverrides === "object"
            ? parsed.envAllowlistOverrides
            : {},
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      };
    } catch (err) {
      console.error("[Security] Failed to decrypt auth vault:", err instanceof Error ? err.message : err);
      throw new Error("Encrypted auth vault could not be decrypted. Verify DATA_ENCRYPTION_KEY.");
    }
  }

  public write(data: AuthVaultData): void {
    const next: AuthVaultData = {
      ...data,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    const envelope = encryptAesGcm(JSON.stringify(next), this.key);
    const wrapped = JSON.stringify(
      {
        cipher: "AES-256-GCM",
        version: 1,
        payload: envelope,
        updatedAt: next.updatedAt,
      },
      null,
      2
    );
    const tmpFile = `${this.vaultFile}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmpFile, wrapped, { mode: 0o600 });
    fs.renameSync(tmpFile, this.vaultFile);
  }

  public encryptSensitiveField(value: string): string {
    return encryptAesGcm(value, this.key);
  }

  public decryptSensitiveField(envelope?: string): string {
    if (!envelope) return "";
    try {
      return decryptAesGcm(envelope, this.key);
    } catch {
      return "";
    }
  }

  public toPublicCitizen(record: StoredCitizenAccount): PublicCitizenProfile {
    const decryptedWallet = this.decryptSensitiveField(record.walletEnc);
    const decryptedRef = this.decryptSensitiveField(record.paymentReferenceEnc);
    return {
      email: record.email,
      name: record.name,
      username: record.username,
      walletMasked: maskWalletOrPhone(decryptedWallet),
      wallet: maskWalletOrPhone(decryptedWallet),
      plan: record.plan,
      amount: record.amount,
      verified: record.verified,
      premium: record.premium,
      createdAt: record.createdAt,
      paymentProvider: record.paymentProvider,
      paymentReference: decryptedRef || undefined,
      paymentChannel: record.paymentChannel,
      paymentMode: record.paymentMode,
      paymentVerifiedAt: record.paymentVerifiedAt,
      watchlistConstituencies: Array.isArray(record.watchlistConstituencies)
        ? record.watchlistConstituencies
        : [],
      watchlistProjectIds: Array.isArray(record.watchlistProjectIds)
        ? record.watchlistProjectIds
        : [],
    };
  }
}

// ── HMAC-SHA256 SIGNED SESSION TOKEN MANAGER ──────────────────────────────────
function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

export class SessionTokenManager {
  private readonly secret: Buffer;
  private readonly revokedJtis = new Map<string, number>();

  constructor(secret?: string) {
    const envSecret = (secret ?? process.env.SESSION_SECRET ?? "").trim();
    if (envSecret.length >= 16) {
      this.secret = crypto
        .createHash("sha256")
        .update(`zambia-cdf-session:${envSecret}`, "utf8")
        .digest();
    } else {
      this.secret = crypto.randomBytes(32);
    }
  }

  private signInput(signingInput: string): Buffer {
    return crypto.createHmac("sha256", this.secret).update(signingInput, "utf8").digest();
  }

  private cleanupRevoked() {
    const nowSec = Math.floor(Date.now() / 1000);
    for (const [jti, exp] of this.revokedJtis.entries()) {
      if (exp <= nowSec) this.revokedJtis.delete(jti);
    }
  }

  public issue(
    claims: {
      sub: string;
      role: AuthRole;
      name: string;
      email?: string;
      constituency?: string;
      premium?: boolean;
      tokenVersion?: number;
      credFingerprint?: string;
    },
    ttlSeconds = 8 * 60 * 60
  ): { token: string; payload: SessionPayload } {
    const nowSec = Math.floor(Date.now() / 1000);
    const payload: SessionPayload = {
      iss: "zambia-cdf-tracker-auth",
      sub: claims.sub,
      role: claims.role,
      name: claims.name,
      ...(claims.email ? { email: claims.email } : {}),
      ...(claims.constituency ? { constituency: claims.constituency } : {}),
      ...(typeof claims.premium === "boolean" ? { premium: claims.premium } : {}),
      ...(typeof claims.tokenVersion === "number" ? { tokenVersion: claims.tokenVersion } : {}),
      ...(claims.credFingerprint ? { credFingerprint: claims.credFingerprint } : {}),
      jti: crypto.randomBytes(16).toString("hex"),
      iat: nowSec,
      exp: nowSec + ttlSeconds,
    };
    const headerPart = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payloadPart = base64UrlEncode(JSON.stringify(payload));
    const signingInput = `${headerPart}.${payloadPart}`;
    const sigPart = base64UrlEncode(this.signInput(signingInput));
    return { token: `${signingInput}.${sigPart}`, payload };
  }

  public verify(token: string | undefined | null): SessionPayload | null {
    if (!token || typeof token !== "string") return null;
    const parts = token.trim().split(".");
    if (parts.length !== 3) return null;
    const [headerPart, payloadPart, sigPart] = parts;
    if (!headerPart || !payloadPart || !sigPart) return null;

    try {
      const expectedSig = base64UrlEncode(this.signInput(`${headerPart}.${payloadPart}`));
      const a = Buffer.from(sigPart, "utf8");
      const b = Buffer.from(expectedSig, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

      const header = JSON.parse(base64UrlDecode(headerPart));
      if (header?.alg !== "HS256" || header?.typ !== "JWT") return null;

      const payload = JSON.parse(base64UrlDecode(payloadPart)) as SessionPayload;
      const nowSec = Math.floor(Date.now() / 1000);
      if (!payload?.sub || !payload?.role || !payload?.jti || typeof payload.exp !== "number") {
        return null;
      }
      if (payload.exp <= nowSec) return null;

      this.cleanupRevoked();
      if (this.revokedJtis.has(payload.jti)) return null;
      return payload;
    } catch {
      return null;
    }
  }

  public revoke(token: string | undefined | null): boolean {
    const verified = this.verify(token);
    if (!verified) return false;
    this.revokedJtis.set(verified.jti, verified.exp);
    return true;
  }
}

export interface ActivationTokenPayload {
  purpose: "admin-activate";
  email: string;
  constituency: string;
  source: "vault" | "env";
  username?: string;
  name?: string;
  jti: string;
  iat: number;
  exp: number;
}

/**
 * Short-lived, single-use HMAC-signed token issued after Step 1 email OTP verification
 * so Step 2 (Set Password) cannot bypass verification or be replayed.
 */
export class ActivationTokenManager {
  private readonly secretKey: Buffer;
  private readonly consumedJtis = new Map<string, number>();

  constructor(secretSource?: string) {
    const raw =
      (secretSource || process.env.SESSION_SECRET || "").trim() ||
      crypto.randomBytes(32).toString("hex");
    this.secretKey = crypto
      .createHash("sha256")
      .update(`zambia-cdf-tracker:activate:v1:${raw}`, "utf8")
      .digest();
  }

  private sign(input: string): Buffer {
    return crypto.createHmac("sha256", this.secretKey).update(input, "utf8").digest();
  }

  private cleanup() {
    const nowSec = Math.floor(Date.now() / 1000);
    for (const [jti, exp] of this.consumedJtis.entries()) {
      if (exp <= nowSec) this.consumedJtis.delete(jti);
    }
  }

  public issue(
    claims: { email: string; constituency: string; source: "vault" | "env"; username?: string; name?: string },
    ttlSeconds = 10 * 60
  ): { token: string; expiresInSeconds: number } {
    this.cleanup();
    const nowSec = Math.floor(Date.now() / 1000);
    const payload: ActivationTokenPayload = {
      purpose: "admin-activate",
      email: claims.email.trim().toLowerCase(),
      constituency: claims.constituency.trim(),
      source: claims.source,
      ...(claims.username ? { username: claims.username } : {}),
      ...(claims.name ? { name: claims.name } : {}),
      jti: crypto.randomBytes(16).toString("hex"),
      iat: nowSec,
      exp: nowSec + ttlSeconds,
    };
    const headerPart = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "ACT" }));
    const payloadPart = base64UrlEncode(JSON.stringify(payload));
    const sigPart = base64UrlEncode(this.sign(`${headerPart}.${payloadPart}`));
    return { token: `${headerPart}.${payloadPart}.${sigPart}`, expiresInSeconds: ttlSeconds };
  }

  public verify(token: string | undefined | null): ActivationTokenPayload | null {
    if (!token || typeof token !== "string") return null;
    const parts = token.trim().split(".");
    if (parts.length !== 3) return null;
    const [headerPart, payloadPart, sigPart] = parts;
    if (!headerPart || !payloadPart || !sigPart) return null;
    try {
      const expectedSig = base64UrlEncode(this.sign(`${headerPart}.${payloadPart}`));
      const a = Buffer.from(sigPart, "utf8");
      const b = Buffer.from(expectedSig, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

      const header = JSON.parse(base64UrlDecode(headerPart));
      if (header?.alg !== "HS256" || header?.typ !== "ACT") return null;

      const payload = JSON.parse(base64UrlDecode(payloadPart)) as ActivationTokenPayload;
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        payload?.purpose !== "admin-activate" ||
        !payload.email ||
        !payload.constituency ||
        !payload.jti ||
        typeof payload.exp !== "number"
      ) {
        return null;
      }
      if (payload.exp <= nowSec) return null;

      this.cleanup();
      if (this.consumedJtis.has(payload.jti)) return null;
      return payload;
    } catch {
      return null;
    }
  }

  public markConsumed(payload: ActivationTokenPayload): void {
    this.cleanup();
    this.consumedJtis.set(payload.jti, payload.exp);
  }

  public consume(token: string | undefined | null): ActivationTokenPayload | null {
    const payload = this.verify(token);
    if (!payload) return null;
    this.markConsumed(payload);
    return payload;
  }
}

export interface AdminLoginChallengePayload {
  purpose: "admin-2fa";
  role: "Admin" | "Constituency Admin";
  username: string;
  name: string;
  email: string;
  constituency?: string;
  credFingerprint: string;
  jti: string;
  iat: number;
  exp: number;
}

/**
 * Short-lived, single-use HMAC-signed challenge token issued ONLY after Step 1 password
 * verification against Render env vars succeeds, binding Step 2 email OTP strictly to that account.
 */
export class AdminLoginChallengeManager {
  private readonly secretKey: Buffer;
  private readonly consumedJtis = new Map<string, number>();

  constructor(secretSource?: string) {
    const raw =
      (secretSource || process.env.SESSION_SECRET || "").trim() ||
      crypto.randomBytes(32).toString("hex");
    this.secretKey = crypto
      .createHash("sha256")
      .update(`zambia-cdf-tracker:admin-2fa:v1:${raw}`, "utf8")
      .digest();
  }

  private sign(input: string): Buffer {
    return crypto.createHmac("sha256", this.secretKey).update(input, "utf8").digest();
  }

  private cleanup() {
    const nowSec = Math.floor(Date.now() / 1000);
    for (const [jti, exp] of this.consumedJtis.entries()) {
      if (exp <= nowSec) this.consumedJtis.delete(jti);
    }
  }

  public issue(
    claims: {
      role: "Admin" | "Constituency Admin";
      username: string;
      name: string;
      email: string;
      constituency?: string;
      credFingerprint: string;
    },
    ttlSeconds = 10 * 60
  ): { token: string; expiresInSeconds: number } {
    this.cleanup();
    const nowSec = Math.floor(Date.now() / 1000);
    const payload: AdminLoginChallengePayload = {
      purpose: "admin-2fa",
      role: claims.role,
      username: claims.username,
      name: claims.name,
      email: claims.email.trim().toLowerCase(),
      ...(claims.constituency ? { constituency: claims.constituency } : {}),
      credFingerprint: claims.credFingerprint,
      jti: crypto.randomBytes(16).toString("hex"),
      iat: nowSec,
      exp: nowSec + ttlSeconds,
    };
    const headerPart = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "MFA" }));
    const payloadPart = base64UrlEncode(JSON.stringify(payload));
    const sigPart = base64UrlEncode(this.sign(`${headerPart}.${payloadPart}`));
    return { token: `${headerPart}.${payloadPart}.${sigPart}`, expiresInSeconds: ttlSeconds };
  }

  public verify(token: string | undefined | null): AdminLoginChallengePayload | null {
    if (!token || typeof token !== "string") return null;
    const parts = token.trim().split(".");
    if (parts.length !== 3) return null;
    const [headerPart, payloadPart, sigPart] = parts;
    if (!headerPart || !payloadPart || !sigPart) return null;
    try {
      const expectedSig = base64UrlEncode(this.sign(`${headerPart}.${payloadPart}`));
      const a = Buffer.from(sigPart, "utf8");
      const b = Buffer.from(expectedSig, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

      const header = JSON.parse(base64UrlDecode(headerPart));
      if (header?.alg !== "HS256" || header?.typ !== "MFA") return null;

      const payload = JSON.parse(base64UrlDecode(payloadPart)) as AdminLoginChallengePayload;
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        payload?.purpose !== "admin-2fa" ||
        !payload.role ||
        !payload.username ||
        !payload.email ||
        !payload.credFingerprint ||
        !payload.jti ||
        typeof payload.exp !== "number"
      ) {
        return null;
      }
      if (payload.exp <= nowSec) return null;

      this.cleanup();
      if (this.consumedJtis.has(payload.jti)) return null;
      return payload;
    } catch {
      return null;
    }
  }

  public markConsumed(payload: AdminLoginChallengePayload): void {
    this.cleanup();
    this.consumedJtis.set(payload.jti, payload.exp);
  }
}

// ── CSPRNG ONE-TIME PASSCODE (OTP) MANAGER ────────────────────────────────────
export class OtpChallengeManager {
  private readonly store = new Map<string, OtpChallengeRecord>();
  private readonly hmacKey = crypto.randomBytes(32);

  private makeKey(identifier: string, purpose: string): string {
    return `${purpose}:${String(identifier || "").trim().toLowerCase()}`;
  }

  private hashCode(code: string, saltHex: string, purpose: string): Buffer {
    return crypto
      .createHmac("sha256", this.hmacKey)
      .update(`${purpose}:${saltHex}:${code}`, "utf8")
      .digest();
  }

  private cleanup() {
    const now = Date.now();
    for (const [k, v] of this.store.entries()) {
      if (v.expiresAt <= now) this.store.delete(k);
    }
  }

  public invalidate(identifier: string, purpose: string): void {
    if (!identifier) return;
    this.store.delete(this.makeKey(identifier, purpose));
  }

  public issue(
    identifier: string,
    purpose: string,
    options?: {
      ttlMs?: number;
      cooldownMs?: number;
      metadata?: Record<string, any>;
    }
  ): { ok: true; code: string; expiresInSeconds: number } | { ok: false; retryAfterSeconds: number; error: string } {
    this.cleanup();
    const mapKey = this.makeKey(identifier, purpose);
    const now = Date.now();
    const cooldownMs = options?.cooldownMs ?? 30_000;
    const ttlMs = options?.ttlMs ?? 10 * 60_000;

    const existing = this.store.get(mapKey);
    if (existing && now - existing.lastSentAt < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - (now - existing.lastSentAt)) / 1000);
      return {
        ok: false,
        retryAfterSeconds: waitSec,
        error: `Please wait ${waitSec} seconds before requesting another verification code.`,
      };
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const saltHex = crypto.randomBytes(16).toString("hex");
    const codeHashHex = this.hashCode(code, saltHex, purpose).toString("hex");

    this.store.set(mapKey, {
      purpose,
      saltHex,
      codeHashHex,
      expiresAt: now + ttlMs,
      attempts: 0,
      lastSentAt: now,
      metadata: options?.metadata,
    });

    return { ok: true, code, expiresInSeconds: Math.floor(ttlMs / 1000) };
  }

  public verify(
    identifier: string,
    purpose: string,
    candidateCode: string,
    options?: { maxAttempts?: number; consumeOnSuccess?: boolean }
  ):
    | { ok: true; metadata?: Record<string, any> }
    | { ok: false; error: string; locked?: boolean } {
    this.cleanup();
    const mapKey = this.makeKey(identifier, purpose);
    const record = this.store.get(mapKey);
    if (!record) {
      return { ok: false, error: "Verification code expired or not requested. Please request a new code." };
    }
    if (record.expiresAt <= Date.now()) {
      this.store.delete(mapKey);
      return { ok: false, error: "Verification code has expired. Please request a new code." };
    }

    const maxAttempts = options?.maxAttempts ?? 5;
    if (record.attempts >= maxAttempts) {
      this.store.delete(mapKey);
      return {
        ok: false,
        locked: true,
        error: "Too many incorrect verification attempts. Please request a fresh code.",
      };
    }

    const cleanCandidate = String(candidateCode ?? "").replace(/\D/g, "");
    if (cleanCandidate.length !== 6) {
      record.attempts += 1;
      return { ok: false, error: "Enter the 6-digit verification code." };
    }

    const expected = Buffer.from(record.codeHashHex, "hex");
    const actual = this.hashCode(cleanCandidate, record.saltHex, purpose);
    const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

    if (!match) {
      record.attempts += 1;
      if (record.attempts >= maxAttempts) {
        this.store.delete(mapKey);
        return {
          ok: false,
          locked: true,
          error: "Maximum attempts reached. Verification code invalidated; request a new code.",
        };
      }
      return {
        ok: false,
        error: `Invalid verification code. ${maxAttempts - record.attempts} attempt(s) remaining.`,
      };
    }

    const meta = record.metadata;
    if (options?.consumeOnSuccess !== false) {
      this.store.delete(mapKey);
    }
    return { ok: true, metadata: meta };
  }
}

// ── BRUTE-FORCE ACCOUNT LOCKOUT TRACKER ───────────────────────────────────────
export class LoginLockoutTracker {
  private readonly records = new Map<string, { failures: number; lockedUntil: number; firstAt: number }>();

  constructor(
    private readonly maxFailures = 5,
    private readonly lockoutMs = 15 * 60_000,
    private readonly windowMs = 15 * 60_000
  ) {}

  public checkLocked(key: string): { locked: boolean; retryAfterSeconds: number } {
    const rec = this.records.get(key.toLowerCase());
    if (!rec) return { locked: false, retryAfterSeconds: 0 };
    const now = Date.now();
    if (rec.lockedUntil > now) {
      return { locked: true, retryAfterSeconds: Math.ceil((rec.lockedUntil - now) / 1000) };
    }
    if (now - rec.firstAt > this.windowMs) {
      this.records.delete(key.toLowerCase());
    }
    return { locked: false, retryAfterSeconds: 0 };
  }

  public recordFailure(key: string): { locked: boolean; remainingAttempts: number } {
    const normalized = key.toLowerCase();
    const now = Date.now();
    const existing = this.records.get(normalized);
    if (!existing || now - existing.firstAt > this.windowMs) {
      this.records.set(normalized, { failures: 1, lockedUntil: 0, firstAt: now });
      return { locked: false, remainingAttempts: Math.max(0, this.maxFailures - 1) };
    }
    existing.failures += 1;
    if (existing.failures >= this.maxFailures) {
      existing.lockedUntil = now + this.lockoutMs;
      return { locked: true, remainingAttempts: 0 };
    }
    return { locked: false, remainingAttempts: Math.max(0, this.maxFailures - existing.failures) };
  }

  public reset(key: string): void {
    this.records.delete(key.toLowerCase());
  }
}

// ── EXPRESS RATE LIMITER MIDDLEWARE ───────────────────────────────────────────
export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message?: string;
  keyGenerator?: (req: express.Request) => string;
}): express.RequestHandler {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return (req, res, next) => {
    const now = Date.now();
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }
    const clientIp =
      (typeof req.headers["x-forwarded-for"] === "string"
        ? req.headers["x-forwarded-for"].split(",")[0].trim()
        : "") ||
      req.ip ||
      req.socket?.remoteAddress ||
      "unknown";
    const key = options.keyGenerator ? options.keyGenerator(req) : `${clientIp}:${req.baseUrl}${req.path}`;
    const entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > options.max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({
        ok: false,
        code: "RATE_LIMITED",
        error: options.message || "Too many requests. Please wait before trying again.",
        retryAfterSeconds: retryAfter,
      });
    }
    return next();
  };
}

// ── SECURITY HEADERS & RESTRICTIVE CORS MIDDLEWARE ────────────────────────────
export function securityHeadersMiddleware(): express.RequestHandler {
  const isProd = process.env.NODE_ENV === "production";
  const cspDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors *",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://unpkg.com https://apis.google.com https://www.gstatic.com https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "connect-src 'self' https: wss:",
    "worker-src 'self' blob:",
    "form-action 'self' https:",
  ].join("; ");

  return (req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), geolocation=(self), microphone=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    res.setHeader("Content-Security-Policy", cspDirectives);
    const isHttps =
      req.secure || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
    if (isProd || isHttps) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    // Note: Intentionally omit X-Frame-Options so AI Studio preview iframe works seamlessly.
    next();
  };
}

export function createRestrictiveCorsMiddleware(port: number): express.RequestHandler {
  const configured = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const appUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  const publicAppUrl = (process.env.VITE_PUBLIC_APP_URL || process.env.PUBLIC_APP_URL || "")
    .trim()
    .replace(/\/+$/, "");
  // Set ALLOWED_ORIGINS or VITE_PUBLIC_APP_URL on Render to your exact Cloudflare Workers/Pages domain.
  const allowedSet = new Set<string>([
    ...configured,
    ...(appUrl ? [appUrl] : []),
    ...(publicAppUrl ? [publicAppUrl] : []),
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
    "http://localhost",
    "https://localhost",
    "capacitor://localhost",
    "https://zambia-cdf-tracker.kabandal386.workers.dev",
    "https://ais-pre-iw33kgityouqvxwqlr5nxc-212864734033.europe-west1.run.app",
    "https://ais-dev-iw33kgityouqvxwqlr5nxc-212864734033.europe-west1.run.app",
  ]);

  const isSameHostOrigin = (origin: string, req: express.Request): boolean => {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const forwardedHost = String(req.headers["x-forwarded-host"] || "")
        .split(",")[0]
        .trim()
        .toLowerCase();
      const directHost = String(req.headers.host || "").trim().toLowerCase();
      return Boolean(
        originHost && ((forwardedHost && originHost === forwardedHost) || (directHost && originHost === directHost))
      );
    } catch {
      return false;
    }
  };

  return (req, res, next) => {
    const origin = typeof req.headers.origin === "string" ? req.headers.origin.replace(/\/+$/, "") : "";
    if (origin && (allowedSet.has(origin) || isSameHostOrigin(origin, req))) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, Accept, Cache-Control, Pragma, X-File-Name, X-File-Type"
      );
      res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return next();
  };
}

export function extractBearerToken(req: express.Request): string | null {
  const authHeader = String(req.headers.authorization || "").trim();
  if (!authHeader.toLowerCase().startsWith("bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

export function createRequireAuthMiddleware(
  tokenManager: SessionTokenManager,
  allowedRoles?: AuthRole[],
  validateSession?: (session: SessionPayload) => boolean | SessionValidationResult
): express.RequestHandler {
  return (req, res, next) => {
    const token = extractBearerToken(req);
    const session = tokenManager.verify(token);
    if (!session) {
      return res.status(401).json({
        ok: false,
        code: "SESSION_EXPIRED",
        error: "Your sign-in session expired. Please sign in again.",
      });
    }
    if (validateSession) {
      const verdict = validateSession(session);
      if (verdict === false) {
        return res.status(401).json({
          ok: false,
          code: "UNAUTHORIZED",
          error: "Valid authentication session required. Please sign in again.",
        });
      }
      if (typeof verdict === "object" && !verdict.active) {
        return res.status(401).json({
          ok: false,
          code: "code" in verdict ? verdict.code : "UNAUTHORIZED",
          error: "error" in verdict ? verdict.error : "Valid authentication session required. Please sign in again.",
        });
      }
    }
    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(session.role)) {
      return res.status(403).json({
        ok: false,
        code: "FORBIDDEN",
        error: "You do not have permission to perform this action.",
      });
    }
    (req as any).authSession = session;
    return next();
  };
}

// ── ZERO-IAM FIREBASE ID TOKEN VERIFIER (for citizen Bearer calls) ────────────
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
  );
  if (!resp.ok) {
    throw new Error(`Could not fetch Firebase signing certificates (HTTP ${resp.status}).`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 6 * 3600) : 3600;
  cachedGoogleCerts = {
    certs,
    expiresAt: now + Math.max(60, ttlSec) * 1000,
  };
  return certs;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export async function verifyFirebaseIdToken(
  idToken: string | undefined | null,
  expectedProjectId: string
): Promise<VerifiedFirebaseToken | null> {
  if (!idToken || typeof idToken !== "string" || !expectedProjectId) return null;
  const parts = idToken.trim().split(".");
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, sigPart] = parts;
  if (!headerPart || !payloadPart || !sigPart) return null;

  try {
    const header = JSON.parse(base64UrlDecode(headerPart)) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || !header.kid) return null;

    const certs = await fetchGoogleSecureTokenCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerPart}.${payloadPart}`, "utf8");
    verifier.end();
    const sigBuf = Buffer.from(sigPart.replace(/-/g, "+").replace(/_/g, "/"), "base64");
    if (!verifier.verify(certPem, sigBuf)) return null;

    const payload = JSON.parse(base64UrlDecode(payloadPart)) as Record<string, any>;
    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIss = `https://securetoken.google.com/${expectedProjectId}`;
    if (payload.iss !== expectedIss) return null;
    if (payload.aud !== expectedProjectId) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;
    if (typeof payload.sub !== "string" || !payload.sub.trim() || payload.sub.length > 128) return null;

    return {
      uid: payload.sub.trim(),
      email: typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "",
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

