import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import nodemailer from "nodemailer";
import { GoogleGenAI } from "@google/genai";
import {
  FREE_ZAMBIA_PAYMENT_GATEWAYS,
  FreePaymentProviderId,
  PaymentChannel,
  getProviderLabel,
  resolveServerPlanAmountZmw,
  validatePaymentInitiationInput,
} from "./src/lib/paymentGateway";
import {
  AdminLoginChallengeManager,
  LoginLockoutTracker,
  OtpChallengeManager,
  SessionPayload,
  SessionTokenManager,
  createRateLimiter,
  createRequireAuthMiddleware,
  createRestrictiveCorsMiddleware,
  evaluateRenderAdminSession,
  extractBearerToken,
  findRenderAdminByCredentials,
  loadRenderAdminAccounts,
  maskEmail,
  securityHeadersMiddleware,
  toPublicRenderDirectoryEntry,
  verifyFirebaseIdToken,
  verifySecretConstantTime,
} from "./src/server/security";

dotenv.config();

function sanitizeGeminiModelId(raw: string | undefined): string {
  const candidate = String(raw || "").trim();
  const isDeprecated = /^(?:gemini-1\.5|gemini-2\.0|gemini-pro)/i.test(candidate);
  if (!isDeprecated && /^gemini-[a-z0-9._-]{1,40}$/i.test(candidate)) {
    return candidate;
  }
  return "gemini-helium";
}

let primaryQuotaCooldownUntil = 0;

interface CachedResponseEntry {
  expiresAt: number;
  payload: any;
}
const aiResponseCache = new Map<string, CachedResponseEntry>();

function getCachedAiResponse(key: string): any | null {
  const hit = aiResponseCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    aiResponseCache.delete(key);
    return null;
  }
  return hit.payload;
}

function setCachedAiResponse(key: string, payload: any, ttlMs = 120_000) {
  if (aiResponseCache.size >= 60) {
    const oldestKey = aiResponseCache.keys().next().value;
    if (oldestKey) aiResponseCache.delete(oldestKey);
  }
  aiResponseCache.set(key, { expiresAt: Date.now() + ttlMs, payload });
}

function isQuotaOrRateLimitError(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || "");
  return status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit|Too Many Requests/i.test(msg);
}

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || "")
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .trim();
}

function getActiveGeminiModel(): string {
  return sanitizeGeminiModelId(process.env.GEMINI_MODEL);
}

function getFallbackGeminiModel(primary: string): string {
  return primary === "gemini-3.5-flash-lite" ? "gemini-helium" : "gemini-3.5-flash-lite";
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function sanitizeUpstreamAiMessage(raw: string): string {
  return String(raw || "")
    .replace(/AIza[A-Za-z0-9_-]{10,}/g, "[redacted]")
    .replace(/xai-[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
}

function extractJsonObject(raw: string): any {
  const cleaned = String(raw || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!cleaned) return {};
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("AI response was not valid JSON.");
  }
}

async function callGeminiOnce(params: {
  model: string;
  input: any;
  systemInstruction?: string;
  jsonMode?: boolean;
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
}): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    const err: any = new Error("GEMINI_API_KEY is not configured.");
    err.status = 503;
    throw err;
  }

  const request: any = {
    model: params.model,
    input: params.input,
    store: false,
  };
  if (params.systemInstruction) {
    request.system_instruction = params.systemInstruction;
  }
  if (params.thinkingLevel) {
    request.generation_config = { thinking_level: params.thinkingLevel };
  }
  if (params.jsonMode) {
    request.response_format = { type: "text", mime_type: "application/json" };
  }

  const interaction = await ai.interactions.create(request);
  return String(interaction.output_text ?? "");
}

async function callWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || err?.code || 0);
      const msg = String(err?.message || "");
      const isTransient =
        status === 503 || status === 502 || status === 504 || status === 429 || /unavailable|temporarily/i.test(msg);
      if (!isTransient || attempt === maxAttempts - 1) {
        throw err;
      }
      const delayMs = 450 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function runGeminiWithFallback(params: {
  input: any;
  systemInstruction?: string;
  jsonMode?: boolean;
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
}): Promise<{ text: string; modelUsed: string }> {
  const primary = getActiveGeminiModel();
  const fallback = getFallbackGeminiModel(primary);
  const usePrimaryFirst = Date.now() >= primaryQuotaCooldownUntil;

  if (usePrimaryFirst) {
    try {
      const text = await callWithRetry(() => callGeminiOnce({ model: primary, ...params }), 2);
      return { text, modelUsed: primary };
    } catch (err: any) {
      const status = Number(err?.status || err?.code || 0);
      if (!isQuotaOrRateLimitError(err) && status !== 404) {
        throw err;
      }
      if (isQuotaOrRateLimitError(err)) {
        primaryQuotaCooldownUntil = Date.now() + 5 * 60_000;
      }
      console.warn(`Gemini primary model (${primary}) failed (${status || "limit"}); trying ${fallback}.`);
    }
  }

  const text = await callWithRetry(() => callGeminiOnce({ model: fallback, ...params }), 2);
  return { text, modelUsed: fallback };
}

function sendAiError(res: express.Response, err: any, fallbackMessage: string) {
  const status = Number(err?.status || err?.code || 500);
  const httpStatus = status >= 400 && status < 600 ? status : isQuotaOrRateLimitError(err) ? 429 : 500;
  const rawMessage = sanitizeUpstreamAiMessage(
    typeof err?.message === "string" && err.message.trim() ? err.message.trim() : fallbackMessage
  );
  let message = rawMessage || fallbackMessage;
  let code = "GEMINI_API_ERROR";

  if (httpStatus === 429 || isQuotaOrRateLimitError(err)) {
    code = "RESOURCE_EXHAUSTED";
    message =
      "Gemini rate limit or free-tier quota reached temporarily. Please wait a moment and try again, or attach a billing-enabled key in Settings > Secrets.";
  } else if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    /API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(rawMessage)
  ) {
    code = /API_KEY_INVALID|API key not valid/i.test(rawMessage) ? "API_KEY_INVALID" : "PERMISSION_DENIED";
    message =
      "Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in your server environment settings (or Settings > Secrets).";
  } else if (message.length > 220) {
    message = message.split("\n")[0].slice(0, 220);
  }

  console.warn("Gemini API response notice:", httpStatus, code, message);
  res.status(httpStatus).json({
    ok: false,
    code,
    error: message,
  });
}

// ============================================================
//  ZAMBIA CDF KNOWLEDGE BASE
//  Injected into every AI system prompt so all endpoints
//  share accurate domain understanding of Zambia's CDF.
// ============================================================
const CDF_KNOWLEDGE_BASE = `
=== ZAMBIA CDF KNOWLEDGE BASE (Authoritative Reference) ===

--- WHAT IS THE CDF? ---
The Constituency Development Fund (CDF) is a Government of Zambia programme allocating public funds directly to Zambia's parliamentary constituencies under the Constituency Development Fund Act No. 11 of 2018. It supports community infrastructure, local empowerment grants, bursaries, and agricultural support.

--- ALLOCATION HISTORY & LIVE REGISTRY RULE ---
- Historical annual allocations rose from K1.6M (2022) to K25.7M (2023), K30.4M (2024), and expanded under Constitution (Amendment) Act No. 13 of 2025.
- IMPORTANT DATA RULE: Always cite the exact constituency count, allocation totals, budgets, disbursements, and percentages from the LIVE DATABASE SNAPSHOT / VERIFIED ANALYTICS SUMMARY provided below rather than guessing or recalling static numbers.

--- WHO RELEASES & MANAGES CDF FUNDS? ---
1. Ministry of Finance and National Planning — approves and releases annual tranches
2. Constituency Development Fund Committee (CDFC) — chaired by the Member of Parliament (MP) with Ward Councillors, District Planning/Finance Officers, civil society, and faith representatives
3. District Commissioner's Office / Local Authority — coordinates procurement and accounting
Funds flow: Treasury -> Ministry of Finance -> District/Local Authority Accounts -> CDFC Project Accounts -> Verified Contractors.

--- ELIGIBLE CATEGORIES & EMPOWERMENT WINDOWS ---
- Eligible Infrastructure: Education (classrooms, desks, labs), Health (clinics, health posts, staff housing), Water & Sanitation (boreholes, reticulation), Roads (feeder roads, culverts, bridges), Agriculture (irrigation, storage sheds), Youth & Sports, Energy/Solar, ICT.
- Ineligible: Recurrent salaries, partisan political activities, personal vehicles, unapproved recurrent expenses.
- Empowerment Windows (NRC required for all applicants):
  1. Grants: K5,000–K50,000 typical benchmark for youth, women, and disability-led enterprises/clubs.
  2. Bursaries: Secondary boarding and skills/tertiary tuition & boarding support.
  3. Agricultural Support: Seeds, fertiliser, and small-scale irrigation tools.

--- ACCOUNTABILITY & ANTI-CORRUPTION ---
Common red flags: ghost projects, stalled funded projects, over-budget variation orders, missing daily expenditure logs/receipts, inflated contracts, and duplicate NRC empowerment claims.
Citizens can escalate corruption evidence via this portal or to the Anti-Corruption Commission (ACC toll-free: 0800 302 302, SMS 4747).
`;

async function startServer() {
  const app = express();
  const PORT = 3000;
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(securityHeadersMiddleware());
  app.use(createRestrictiveCorsMiddleware(PORT));
  app.use(express.json({ limit: "15mb" }));

  // Initialize server-side Render-preloaded auth & mandatory 2FA challenge services
  const loadFirebaseProjectId = (): string => {
    const envPid = String(process.env.FIREBASE_PROJECT_ID || "").trim();
    if (envPid) return envPid;
    try {
      const cfgPath = path.join(process.cwd(), "firebase-applet-config.json");
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as { projectId?: string };
        return String(parsed?.projectId || "").trim();
      }
    } catch {
      // Ignore unreadable config file
    }
    return "";
  };
  const firebaseProjectId = loadFirebaseProjectId();
  const tokenManager = new SessionTokenManager();
  const loginChallengeManager = new AdminLoginChallengeManager();
  const otpManager = new OtpChallengeManager();
  const loginLockout = new LoginLockoutTracker(5, 15 * 60_000, 15 * 60_000);
  const isSessionStillActive = (session: SessionPayload) => {
    return evaluateRenderAdminSession(session, loadRenderAdminAccounts());
  };
  const requireAnyAuth = createRequireAuthMiddleware(tokenManager, undefined, isSessionStillActive);
  const requireAdminOnly = createRequireAuthMiddleware(tokenManager, ["Admin"], isSessionStillActive);
  const requireNationalAdminOnly: express.RequestHandler = (req, res, next) => {
    requireAdminOnly(req, res, () => {
      const session = (req as any).authSession as SessionPayload | undefined;
      if (!session || session.role !== "Admin" || session.constituency) {
        return res.status(403).json({
          ok: false,
          code: "FORBIDDEN",
          error: "National Administrator access is required for this action.",
        });
      }
      return next();
    });
  };

  const authRateLimit = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 60,
    message: "Too many attempts. Please wait a moment and try again.",
  });
  const otpRequestRateLimit = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 30,
    message: "Too many verification code requests. Please wait a moment and try again.",
  });
  const emailRateLimit = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 25,
    message: "Email relay limit reached temporarily. Please try again later.",
  });
  const uploadRateLimit = createRateLimiter({
    windowMs: 10 * 60_000,
    max: 40,
    message: "Upload rate limit reached. Please wait a moment before uploading again.",
  });
  const aiRateLimit = createRateLimiter({
    windowMs: 5 * 60_000,
    max: 45,
    message: "AI request limit reached temporarily. Please try again shortly.",
  });
  const smsRateLimit = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 20,
    message: "SMS notification limit reached temporarily.",
  });
  const paymentRateLimit = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 20,
    message: "Too many payment attempts. Please wait before retrying.",
  });

  // Ensure uploads directory exists for announcement & document attachments
  const uploadsDir = path.join(process.cwd(), "uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });

  // Health check
  app.get("/api/health", (_req, res) => {
    const geminiReady = Boolean(getGeminiApiKey());
    const activeModel = getActiveGeminiModel();
    return res.json({
      status: "ok",
      aiProvider: "gemini",
      model: activeModel,
      fallbackModel: getFallbackGeminiModel(activeModel),
      geminiConfigured: geminiReady,
    });
  });

  // ── EMAIL DELIVERY STATUS & MULTI-PROVIDER SERVER RELAY ──────────────────
  const sanitizeEmailHeaderValue = (val: unknown, maxLen: number): string =>
    String(val ?? "")
      .replace(/[\r\n\0]+/g, " ")
      .trim()
      .slice(0, maxLen);

  const isValidRelayEmail = (email: string): boolean =>
    Boolean(
      email &&
        email.length <= 254 &&
        !/[\r\n\0]/.test(email) &&
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
    );

  let cachedSmtpTransporter: ReturnType<typeof nodemailer.createTransport> | null = null;
  let cachedSmtpConfigKey = "";
  let smtpCooldownUntil = 0;

  const sendServerEmailRelay = async (params: {
    toEmail: string;
    toName?: string;
    subject: string;
    message: string;
    purpose?: string;
    otp?: string;
  }): Promise<{ ok: boolean; provider: string; status: number; message?: string; error?: string }> => {
    const rawToEmail = String(params.toEmail ?? "").trim();
    if (/[\r\n\0]/.test(rawToEmail) || !isValidRelayEmail(rawToEmail)) {
      return {
        ok: false,
        provider: "none",
        status: 400,
        error: "A valid recipient email address is required.",
      };
    }

    const toName = sanitizeEmailHeaderValue(params.toName || "Recipient", 120) || "Recipient";
    const subject = sanitizeEmailHeaderValue(params.subject, 200);
    const message = String(params.message ?? "").replace(/\0/g, "").trim().slice(0, 12_000);
    const purpose = sanitizeEmailHeaderValue(params.purpose || subject, 200) || subject;
    const otpField = String(params.otp ?? message).replace(/\0/g, "").trim().slice(0, 12_000);

    if (!subject || !message) {
      return {
        ok: false,
        provider: "none",
        status: 400,
        error: "Email subject and message body are required.",
      };
    }

    const errors: string[] = [];

    // 1. Custom SMTP via Nodemailer (pooled + short timeout + 3-min fast-fail cooldown so blocked SMTP never slows down OTP)
    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.trim();
    const nowMs = Date.now();
    if (smtpHost && smtpUser && smtpPass && nowMs >= smtpCooldownUntil) {
      try {
        const port = Number(process.env.SMTP_PORT || 587);
        const resolvedPort = Number.isFinite(port) && port > 0 ? port : 587;
        const secure =
          String(process.env.SMTP_SECURE || "").trim().toLowerCase() === "true" ||
          resolvedPort === 465;
        const cfgKey = `${smtpHost}:${resolvedPort}:${secure}:${smtpUser}`;
        if (!cachedSmtpTransporter || cachedSmtpConfigKey !== cfgKey) {
          cachedSmtpTransporter = nodemailer.createTransport({
            pool: true,
            maxConnections: 2,
            host: smtpHost,
            port: resolvedPort,
            secure,
            auth: { user: smtpUser, pass: smtpPass },
            connectionTimeout: 4_500,
            greetingTimeout: 4_500,
            socketTimeout: 6_000,
          });
          cachedSmtpConfigKey = cfgKey;
        }
        const fromAddr = sanitizeEmailHeaderValue(
          process.env.SMTP_FROM || smtpUser,
          254
        );
        await cachedSmtpTransporter.sendMail({
          from: fromAddr,
          to: rawToEmail,
          subject,
          text: message,
        });
        return {
          ok: true,
          provider: "smtp",
          status: 200,
          message: `Email delivered via SMTP to ${maskEmail(rawToEmail)}.`,
        };
      } catch (smtpErr: any) {
        smtpCooldownUntil = Date.now() + 3 * 60_000;
        cachedSmtpTransporter = null;
        cachedSmtpConfigKey = "";
        errors.push(`SMTP: ${smtpErr?.message || "delivery failed"}`);
        console.warn("[Email] SMTP delivery failed; cooling down for 3 min and falling back:", smtpErr?.message || smtpErr);
      }
    }

    // 2. Resend REST API when RESEND_API_KEY is configured
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
      try {
        const resendFrom = sanitizeEmailHeaderValue(
          process.env.RESEND_FROM ||
            process.env.SMTP_FROM ||
            "Zambia CDF Tracker <onboarding@resend.dev>",
          254
        );
        const resendResp = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [rawToEmail],
            subject,
            text: message,
          }),
          signal: AbortSignal.timeout(7_000),
        });
        if (resendResp.ok) {
          return {
            ok: true,
            provider: "resend",
            status: resendResp.status,
            message: `Email delivered via Resend to ${maskEmail(rawToEmail)}.`,
          };
        }
        const errText = await resendResp.text().catch(() => "");
        errors.push(`Resend HTTP ${resendResp.status}${errText ? `: ${errText.slice(0, 140)}` : ""}`);
      } catch (resendErr: any) {
        errors.push(`Resend: ${resendErr?.message || "network error"}`);
      }
    }

    // 3. Server-side EmailJS REST relay (works even when client-side iframe/adblockers block EmailJS)
    const ejsServiceId = process.env.EMAILJS_SERVICE_ID?.trim() || "service_oes5mtu";
    const ejsTemplateId = process.env.EMAILJS_TEMPLATE_ID?.trim() || "template_o5plcyg";
    const ejsPublicKey = process.env.EMAILJS_PUBLIC_KEY?.trim() || "adyboht6l9p8svkgW";
    const relayOrigin = `http://localhost:${PORT}`;

    try {
      const ejsResp = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: relayOrigin,
        },
        body: JSON.stringify({
          service_id: ejsServiceId,
          template_id: ejsTemplateId,
          user_id: ejsPublicKey,
          template_params: {
            to_email: rawToEmail,
            email: rawToEmail,
            user_email: rawToEmail,
            to_name: toName,
            user_name: toName,
            otp: otpField,
            code: otpField,
            otp_code: otpField,
            verification_code: otpField,
            subject,
            purpose,
            message,
            body: message,
            from_name: "CDF Fund Tracker",
          },
        }),
        signal: AbortSignal.timeout(7_000),
      });
      const ejsText = await ejsResp.text().catch(() => "");
      if (ejsResp.ok) {
        return {
          ok: true,
          provider: "emailjs-server",
          status: ejsResp.status,
          message: `Email queued via relay to ${maskEmail(rawToEmail)}.`,
        };
      }
      errors.push(`EmailJS HTTP ${ejsResp.status}${ejsText ? `: ${ejsText.slice(0, 140)}` : ""}`);
    } catch (ejsErr: any) {
      errors.push(`EmailJS relay: ${ejsErr?.message || "network error"}`);
    }

    return {
      ok: false,
      provider: "none",
      status: 502,
      error: errors.join(" | ") || "Email delivery failed. Configure SMTP or Resend secrets in Settings > Secrets.",
    };
  };

  app.get("/api/email/status", (_req, res) => {
    const smtpConfigured = Boolean(
      process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASS?.trim()
    );
    const resendConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
    const activeProvider = smtpConfigured
      ? "smtp"
      : resendConfigured
        ? "resend"
        : "emailjs-server";
    return res.json({
      ok: true,
      smtpConfigured,
      resendConfigured,
      emailjsFallbackAvailable: true,
      activeProvider,
    });
  });

  app.post("/api/email/send", emailRateLimit, async (req, res) => {
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const result = await sendServerEmailRelay({
        toEmail: body.toEmail,
        toName: body.toName,
        subject: body.subject,
        message: body.message,
        purpose: body.purpose,
        otp: body.otp,
      });
      return res.status(result.ok ? 200 : result.status || 502).json(result);
    } catch (err: any) {
      console.error("Email relay error:", err);
      return res.status(500).json({
        ok: false,
        provider: "none",
        error: "Unexpected email relay error.",
      });
    }
  });

  // ── RENDER-PRELOADED ADMIN 2FA AUTHENTICATION (NO SETUP, NO RESET, NO IN-APP EDITS) ──
  // All National and Constituency Admin accounts are configured strictly in Render env vars.
  app.use("/api/auth", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });

  app.get("/api/auth/status", (_req, res) => {
    const accounts = loadRenderAdminAccounts();
    const nationalReady = accounts.some((a) => a.role === "Admin" && a.status === "ready");
    const constituencyReadyCount = accounts.filter(
      (a) => a.role === "Constituency Admin" && a.status === "ready"
    ).length;
    const emailReady = Boolean(
      (process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASS?.trim()) ||
        process.env.RESEND_API_KEY?.trim()
    );
    return res.json({
      ok: true,
      mode: "render-preloaded-2fa",
      nationalConfigured: nationalReady,
      constituencyReadyCount,
      emailDeliveryReady: emailReady,
    });
  });

  const makeAdmin2faOtpPurpose = (role: string, constituency?: string) => {
    const cleanConst = String(constituency || "")
      .trim()
      .toLowerCase()
      .replace(/\bconstituency\b/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    return `admin-2fa:${role}:${cleanConst || "national"}`;
  };

  // Step 1: Verify preloaded Render username/email + password (+ constituency for Constituency Admin),
  // then immediately send a mandatory 6-digit OTP to that exact preloaded email.
  app.post("/api/auth/admin/login/start", authRateLimit, async (req, res) => {
    try {
      const requestedRole = req.body?.role === "Constituency Admin" ? "Constituency Admin" : "Admin";
      const identifier = String(req.body?.identifier || req.body?.username || "").trim();
      const password = String(req.body?.password || "");
      const constituency = String(req.body?.constituency || "").trim();

      const cleanId = identifier.toLowerCase();
      if (!cleanId || !password) {
        return res.status(400).json({
          ok: false,
          error: "Enter your username or email and password.",
        });
      }
      if (requestedRole === "Constituency Admin" && !constituency) {
        return res.status(400).json({
          ok: false,
          error: "Select your assigned constituency.",
        });
      }

      const lockoutKey = `admin2fa:${requestedRole}:${constituency.toLowerCase()}:${cleanId}`;
      const lockState = loginLockout.checkLocked(lockoutKey);
      if (lockState.locked) {
        res.setHeader("Retry-After", String(lockState.retryAfterSeconds));
        return res.status(429).json({
          ok: false,
          code: "ACCOUNT_LOCKED",
          error: "Too many attempts. Please try again later.",
        });
      }

      const accounts = loadRenderAdminAccounts();
      const lookup = findRenderAdminByCredentials(accounts, requestedRole, identifier, password, constituency);
      if (lookup.ok === false) {
        if (lookup.code === "NOT_READY") {
          console.warn(
            `[Auth] Admin sign-in blocked (role=${requestedRole}): matched entry is missing password or email in environment configuration.`
          );
        }
        const fail = loginLockout.recordFailure(lockoutKey);
        return res.status(401).json({
          ok: false,
          code: "INVALID_CREDENTIALS",
          error: fail.locked
            ? "Too many attempts. Please try again later."
            : "Invalid credentials.",
        });
      }

      loginLockout.reset(lockoutKey);
      const acct = lookup.record;
      const otpPurpose = makeAdmin2faOtpPurpose(acct.role, acct.constituency);
      const otpRes = otpManager.issue(acct.email, otpPurpose, {
        cooldownMs: 20_000,
        ttlMs: 10 * 60_000,
      });
      if (otpRes.ok === false) {
        res.setHeader("Retry-After", String(otpRes.retryAfterSeconds));
        return res.status(429).json({ ok: false, error: otpRes.error, retryAfterSeconds: otpRes.retryAfterSeconds });
      }

      const emailRes = await sendServerEmailRelay({
        toEmail: acct.email,
        toName: acct.name,
        subject:
          acct.role === "Admin"
            ? "Zambia CDF Tracker — National Admin Verification Code"
            : `Zambia CDF Tracker — ${acct.constituency} Admin Verification Code`,
        purpose: acct.role === "Admin" ? "National Admin Sign-In" : "Constituency Admin Sign-In",
        otp: otpRes.code,
        message: `Hello ${acct.name},\n\nYour single-use verification code to finish signing in to the Zambia CDF Tracker is: ${otpRes.code}\n\nThis code expires in 10 minutes. Do not share it.`,
      });

      if (!emailRes.ok) {
        otpManager.invalidate(acct.email, otpPurpose);
        return res.status(503).json({
          ok: false,
          code: "EMAIL_UNAVAILABLE",
          error: "Could not send verification code right now. Please try again later.",
        });
      }

      const challenge = loginChallengeManager.issue(
        {
          role: acct.role,
          username: acct.displayUsername,
          name: acct.name,
          email: acct.email,
          constituency: acct.constituency,
          credFingerprint: lookup.fingerprint,
        },
        10 * 60
      );

      return res.json({
        ok: true,
        challengeToken: challenge.token,
        expiresInSeconds: challenge.expiresInSeconds,
        maskedEmail: maskEmail(acct.email),
        role: acct.role,
        constituency: acct.constituency || "",
        message: `Verification code sent to ${maskEmail(acct.email)}.`,
      });
    } catch (err) {
      console.error("[Auth] Admin 2FA start error:", err instanceof Error ? err.message : err);
      return res.status(500).json({ ok: false, error: "Could not start administrator sign-in." });
    }
  });

  // Resend mandatory OTP strictly to the email bound inside the verified Step 1 challenge token
  app.post("/api/auth/admin/login/resend", otpRequestRateLimit, async (req, res) => {
    try {
      const challengeToken = String(req.body?.challengeToken || "").trim();
      const challenge = loginChallengeManager.verify(challengeToken);
      if (!challenge) {
        return res.status(401).json({
          ok: false,
          code: "CHALLENGE_EXPIRED",
          error: "Your sign-in step expired. Please enter your credentials again.",
        });
      }

      const accounts = loadRenderAdminAccounts();
      const liveCheck = evaluateRenderAdminSession(
        {
          iss: "zambia-cdf-tracker-auth",
          sub: challenge.username,
          role: challenge.role,
          name: challenge.name,
          email: challenge.email,
          constituency: challenge.constituency,
          credFingerprint: challenge.credFingerprint,
          jti: "resend-check",
          iat: 0,
          exp: Math.floor(Date.now() / 1000) + 60,
        },
        accounts
      );
      if (!liveCheck.active) {
        return res.status(401).json({
          ok: false,
          code: "code" in liveCheck ? liveCheck.code : "CREDENTIALS_CHANGED",
          error: "error" in liveCheck ? liveCheck.error : "Credentials changed. Please sign in again.",
        });
      }

      const otpPurpose = makeAdmin2faOtpPurpose(challenge.role, challenge.constituency);
      const otpRes = otpManager.issue(challenge.email, otpPurpose, {
        cooldownMs: 20_000,
        ttlMs: 10 * 60_000,
      });
      if (otpRes.ok === false) {
        res.setHeader("Retry-After", String(otpRes.retryAfterSeconds));
        return res.status(429).json({ ok: false, error: otpRes.error, retryAfterSeconds: otpRes.retryAfterSeconds });
      }

      const emailRes = await sendServerEmailRelay({
        toEmail: challenge.email,
        toName: challenge.name,
        subject:
          challenge.role === "Admin"
            ? "Zambia CDF Tracker — National Admin Verification Code"
            : `Zambia CDF Tracker — ${challenge.constituency} Admin Verification Code`,
        purpose: challenge.role === "Admin" ? "National Admin Sign-In" : "Constituency Admin Sign-In",
        otp: otpRes.code,
        message: `Hello ${challenge.name},\n\nYour new single-use verification code is: ${otpRes.code}\n\nThis code expires in 10 minutes. Do not share it.`,
      });
      if (!emailRes.ok) {
        otpManager.invalidate(challenge.email, otpPurpose);
        return res.status(503).json({
          ok: false,
          code: "EMAIL_UNAVAILABLE",
          error: "Could not resend verification email right now.",
        });
      }

      return res.json({
        ok: true,
        expiresInSeconds: otpRes.expiresInSeconds,
        message: `New verification code sent to ${maskEmail(challenge.email)}.`,
      });
    } catch {
      return res.status(500).json({ ok: false, error: "Could not resend verification code." });
    }
  });

  // Step 2: Verify 6-digit email OTP + re-validate live Render record fingerprint + issue session token
  app.post("/api/auth/admin/login/verify", authRateLimit, (req, res) => {
    try {
      const challengeToken = String(req.body?.challengeToken || "").trim();
      const code = String(req.body?.code || "").trim();
      const challenge = loginChallengeManager.verify(challengeToken);
      if (!challenge) {
        return res.status(401).json({
          ok: false,
          code: "CHALLENGE_EXPIRED",
          error: "Your sign-in step expired. Please enter your credentials again.",
        });
      }

      const accounts = loadRenderAdminAccounts();
      const liveCheck = evaluateRenderAdminSession(
        {
          iss: "zambia-cdf-tracker-auth",
          sub: challenge.username,
          role: challenge.role,
          name: challenge.name,
          email: challenge.email,
          constituency: challenge.constituency,
          credFingerprint: challenge.credFingerprint,
          jti: "verify-check",
          iat: 0,
          exp: Math.floor(Date.now() / 1000) + 60,
        },
        accounts
      );
      if (!liveCheck.active) {
        loginChallengeManager.markConsumed(challenge);
        return res.status(401).json({
          ok: false,
          code: "code" in liveCheck ? liveCheck.code : "CREDENTIALS_CHANGED",
          error: "error" in liveCheck ? liveCheck.error : "Credentials changed. Please sign in again.",
        });
      }

      const otpPurpose = makeAdmin2faOtpPurpose(challenge.role, challenge.constituency);
      const verified = otpManager.verify(challenge.email, otpPurpose, code);
      if (verified.ok === false) {
        if (verified.locked) {
          loginChallengeManager.markConsumed(challenge);
        }
        return res.status(401).json({
          ok: false,
          code: verified.locked ? "OTP_LOCKED" : "INVALID_OTP",
          error: verified.locked
            ? "Too many attempts. Please sign in again."
            : "Invalid or expired verification code.",
          locked: verified.locked,
        });
      }

      loginChallengeManager.markConsumed(challenge);
      const user = {
        username: challenge.username,
        role: challenge.role,
        name: challenge.name,
        email: challenge.email,
        ...(challenge.constituency ? { constituency: challenge.constituency } : {}),
      };
      const { token, payload } = tokenManager.issue({
        sub: user.username,
        role: user.role,
        name: user.name,
        email: user.email,
        ...(user.constituency ? { constituency: user.constituency } : {}),
        credFingerprint: challenge.credFingerprint,
      });

      return res.json({
        ok: true,
        token,
        expiresAt: payload.exp * 1000,
        user,
      });
    } catch {
      return res.status(500).json({ ok: false, error: "Could not verify sign-in code." });
    }
  });

  // Read-only Render directory — strictly National Administrator ONLY (never exposes passwords/hashes)
  app.get("/api/auth/admin/directory", requireNationalAdminOnly, (_req, res) => {
    const accounts = loadRenderAdminAccounts().map(toPublicRenderDirectoryEntry);
    return res.json({
      ok: true,
      source: "render",
      readOnly: true,
      accounts,
    });
  });

  // ── CITIZEN REGISTRATION OTP & PREMIUM VERIFICATION (ACCOUNTS STORED IN FIREBASE) ──
  // Citizens register and sign in permanently via Firebase Auth + Cloud Firestore so
  // credentials survive Render restarts forever.
  app.post("/api/auth/citizen/register/request-otp", otpRequestRateLimit, async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const name = String(req.body?.name || "").trim().slice(0, 80);
    const password = String(req.body?.password || "");
    if (!name || !isValidRelayEmail(email) || password.length < 8) {
      return res.status(400).json({
        ok: false,
        error: "Name, valid email, and a password of at least 8 characters are required.",
      });
    }

    const challenge = otpManager.issue(email, "citizen-register", {
      cooldownMs: 30_000,
      ttlMs: 10 * 60_000,
    });
    if (challenge.ok === false) {
      res.setHeader("Retry-After", String(challenge.retryAfterSeconds));
      return res.status(429).json({ ok: false, error: challenge.error });
    }

    const emailRes = await sendServerEmailRelay({
      toEmail: email,
      toName: name,
      subject: "Zambia CDF Tracker — Registration Verification Code",
      purpose: "Citizen Registration",
      otp: challenge.code,
      message: `Hello ${name},\n\nYour verification code to complete registration on the Zambia CDF Tracker is: ${challenge.code}\n\nThis code expires in 10 minutes.`,
    });

    if (!emailRes.ok) {
      return res.status(503).json({
        ok: false,
        error: "Email delivery is currently unavailable. Please try again shortly.",
      });
    }

    return res.json({
      ok: true,
      provider: emailRes.provider,
      expiresInSeconds: challenge.expiresInSeconds,
      message: `Verification code sent to ${maskEmail(email)}. Check your inbox or spam folder.`,
    });
  });

  app.post("/api/auth/citizen/register/verify", authRateLimit, async (req, res) => {
    try {
      const email = String(req.body?.email || "").trim().toLowerCase();
      const name = String(req.body?.name || "").trim().slice(0, 80);
      const code = String(req.body?.code || "").trim();
      const receipt = req.body?.receipt;

      if (!name || !isValidRelayEmail(email) || !code) {
        return res.status(400).json({ ok: false, error: "All required verification fields must be provided." });
      }

      const verified = otpManager.verify(email, "citizen-register", code);
      if (verified.ok === false) {
        return res.status(401).json({ ok: false, error: verified.error, locked: verified.locked });
      }

      let premiumGranted = false;
      let paymentMeta: Record<string, string> = {};
      if (receipt && typeof receipt === "object") {
        const validPlanAmount =
          Number(receipt.amount) === resolveServerPlanAmountZmw("monthly") ||
          Number(receipt.amount) === resolveServerPlanAmountZmw("yearly");
        const isHmacValid =
          validPlanAmount &&
          verifyReceiptHmac(
            {
              reference: String(receipt.reference || ""),
              provider: String(receipt.provider || ""),
              amount: Number(receipt.amount || 0),
              currency: String(receipt.currency || "ZMW"),
              verifiedAt: String(receipt.verifiedAt || ""),
            },
            String(receipt.receiptSignature || "")
          );
        if (isHmacValid) {
          premiumGranted = true;
          paymentMeta = {
            paymentProvider: String(receipt.provider || "").slice(0, 64),
            paymentChannel: String(receipt.channel || "").slice(0, 64),
            paymentMode: receipt.mode === "live" ? "live" : "sandbox",
            paymentVerifiedAt: String(receipt.verifiedAt || "").slice(0, 64),
          };
        }
      }

      return res.json({
        ok: true,
        emailVerified: true,
        premiumGranted,
        paymentMeta,
      });
    } catch (err) {
      console.error("[Auth] Citizen registration verify error:", err instanceof Error ? err.message : err);
      return res.status(500).json({ ok: false, error: "Could not verify registration code." });
    }
  });

  app.post("/api/auth/citizen/upgrade-premium", authRateLimit, async (req, res) => {
    const bearer = extractBearerToken(req);
    const firebaseUser = await verifyFirebaseIdToken(bearer, firebaseProjectId);
    if (!firebaseUser) {
      return res.status(401).json({
        ok: false,
        code: "SESSION_EXPIRED",
        error: "Please sign in to your citizen account first.",
      });
    }

    const accessCode = String(req.body?.accessCode || "").trim();
    const receipt = req.body?.receipt;
    const configuredAccessCode = (process.env.PREMIUM_ACCESS_CODE || "").trim();

    let authorized = false;
    let paymentMeta: Record<string, string> = {};
    if (configuredAccessCode && accessCode && verifySecretConstantTime(accessCode, configuredAccessCode)) {
      authorized = true;
    } else if (receipt && typeof receipt === "object") {
      const validPlanAmount =
        Number(receipt.amount) === resolveServerPlanAmountZmw("monthly") ||
        Number(receipt.amount) === resolveServerPlanAmountZmw("yearly");
      authorized =
        validPlanAmount &&
        verifyReceiptHmac(
          {
            reference: String(receipt.reference || ""),
            provider: String(receipt.provider || ""),
            amount: Number(receipt.amount || 0),
            currency: String(receipt.currency || "ZMW"),
            verifiedAt: String(receipt.verifiedAt || ""),
          },
          String(receipt.receiptSignature || "")
        );
      if (authorized) {
        paymentMeta = {
          paymentProvider: String(receipt.provider || "").slice(0, 64),
          paymentChannel: String(receipt.channel || "").slice(0, 64),
          paymentMode: receipt.mode === "live" ? "live" : "sandbox",
          paymentVerifiedAt: String(receipt.verifiedAt || "").slice(0, 64),
        };
      }
    }

    if (!authorized) {
      return res.status(403).json({
        ok: false,
        error: "Invalid access code or unverifiable payment receipt.",
      });
    }

    return res.json({
      ok: true,
      uid: firebaseUser.uid,
      premium: true,
      paymentMeta,
    });
  });

  app.get("/api/auth/me", (req, res) => {
    const token = extractBearerToken(req);
    const session = tokenManager.verify(token);
    if (!session) {
      return res.status(401).json({
        ok: false,
        code: "SESSION_EXPIRED",
        error: "Your sign-in session expired. Please sign in again.",
      });
    }
    const status = isSessionStillActive(session);
    if (!status.active) {
      return res.status(401).json({
        ok: false,
        code: "code" in status ? status.code : "UNAUTHORIZED",
        error: "error" in status ? status.error : "Your sign-in session is no longer active. Please sign in again.",
      });
    }
    return res.json({ ok: true, session });
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = extractBearerToken(req);
    if (token) tokenManager.revoke(token);
    return res.json({ ok: true });
  });

  // ── UPLOAD ANY FILE (VIDEO, PDF, EXCEL, IMAGE, DOCS — UP TO 50MB) ──────────
  const BLOCKED_UPLOAD_EXTENSIONS = new Set([
    ".exe", ".sh", ".bash", ".bat", ".cmd", ".ps1", ".php", ".phtml", ".msi", ".dll", ".com", ".scr",
  ]);
  app.post(
    "/api/uploads",
    uploadRateLimit,
    express.raw({ limit: "50mb", type: "*/*" }),
    async (req, res) => {
      try {
        const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
        if (!buffer || buffer.length === 0) {
          return res.status(400).json({ ok: false, error: "Empty file upload." });
        }

        const rawNameHeader = String(req.headers["x-file-name"] || "attachment");
        let originalName = "attachment";
        try {
          originalName = decodeURIComponent(rawNameHeader);
        } catch {
          originalName = rawNameHeader;
        }
        originalName = path.basename(originalName).replace(/[\r\n"]/g, "_").slice(0, 180) || "attachment";

        const rawMime = String(req.headers["x-file-type"] || "application/octet-stream")
          .split(";")[0]
          .trim()
          .slice(0, 120) || "application/octet-stream";

        const extMatch = /\.([a-zA-Z0-9]{1,12})$/.exec(originalName);
        const safeExt = extMatch ? `.${extMatch[1].toLowerCase()}` : "";
        if (BLOCKED_UPLOAD_EXTENSIONS.has(safeExt)) {
          return res.status(400).json({
            ok: false,
            error: "Executable file types are blocked for portal security.",
          });
        }
        const storedName = `att-${Date.now().toString(36)}-${crypto.randomBytes(5).toString("hex")}${safeExt}`;
        const destPath = path.join(uploadsDir, storedName);

        await fs.promises.writeFile(destPath, buffer);

        const id = "ATT-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomBytes(2).toString("hex").toUpperCase();
        return res.status(201).json({
          ok: true,
          id,
          name: originalName,
          type: rawMime,
          size: buffer.length,
          url: `/api/uploads/${encodeURIComponent(storedName)}`,
          uploadedAt: new Date().toISOString(),
        });
      } catch (err: any) {
        console.error("Upload error:", err);
        return res.status(500).json({ ok: false, error: err?.message || "File upload failed." });
      }
    }
  );

  app.get("/api/uploads/:filename", (req, res) => {
    const safeName = path.basename(String(req.params.filename || ""));
    if (!safeName || safeName === "." || safeName === "..") {
      return res.status(400).json({ ok: false, error: "Invalid filename." });
    }
    const targetPath = path.resolve(uploadsDir, safeName);
    if (!targetPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(targetPath)) {
      return res.status(404).json({ ok: false, error: "File not found." });
    }

    res.setHeader("X-Content-Type-Options", "nosniff");
    const forceDownload = req.query.download === "1";
    const lower = safeName.toLowerCase();
    const isActiveDoc = /\.(html?|svg|xhtml|js|mjs|xml)$/.test(lower);
    if (forceDownload || isActiveDoc) {
      const downloadName = String(req.query.name || safeName).replace(/[\r\n"]/g, "_");
      res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
    }
    return res.sendFile(targetPath);
  });

  // ── 1. MULTI-TURN AI CHAT ENDPOINT (Google Gemini) ────────────────────────
  app.post("/api/gemini/chat", aiRateLimit, async (req, res) => {
    if (!getGeminiApiKey()) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in your server environment settings.",
      });
    }

    const { message = "", history = [], context = {}, analyticsSnapshot = null, uiContext = {} } = req.body || {};
    const projects: any[] = Array.isArray(context.projects) ? context.projects : [];
    const reports: any[] = Array.isArray(context.reports) ? context.reports : [];
    const requests: any[] = Array.isArray(context.requests) ? context.requests : [];
    const applications: any[] = Array.isArray(context.applications) ? context.applications : [];
    const summary = context.summary || analyticsSnapshot?.summary || null;

    const totalBudget = summary?.totalProjectBudget ?? projects.reduce((s, p) => s + (Number(p.budget) || 0), 0);
    const totalSpent = summary?.totalDisbursed ?? projects.reduce((s, p) => s + (Number(p.spent) || 0), 0);
    const utilizationPct = summary?.disbursementRatioPct ?? (totalBudget ? Number(((totalSpent / totalBudget) * 100).toFixed(1)) : 0);
    const formatZMW = (n: number) => "K" + Math.round(Number(n) || 0).toLocaleString();

    const verifiedSnapshot = `
=== VERIFIED LIVE REGISTRY SUMMARY (AUTHORITATIVE FIGURES — DO NOT ALTER OR RE-SUM) ===
Scope: ${uiContext?.constScope ? `Constituency Admin (${uiContext.constScope})` : "National Portfolio"} | Active View: ${uiContext?.activeTab || "projects"} | User Role: ${uiContext?.userRole || "Citizen"}
Constituencies in Scope: ${summary?.constituenciesCount ?? "N/A"} | Total CDF Allocation: ${summary ? formatZMW(summary.totalConstituencyAllocation) : "N/A"} | Remaining Allocation: ${summary ? formatZMW(summary.totalAllocationRemaining) : "N/A"}
Projects: ${summary?.projectsCount ?? projects.length} total (${summary?.completeCount ?? 0} complete, ${summary?.ongoingCount ?? 0} ongoing, ${summary?.stalledCount ?? 0} stalled, ${summary?.plannedCount ?? 0} planned)
Project Budgets: ${formatZMW(totalBudget)} | Total Disbursed: ${formatZMW(totalSpent)} | Disbursement Ratio: ${utilizationPct}%
Avg Project Transparency: ${summary?.avgProjectTransparencyPct ?? "N/A"}% | Avg Constituency Transparency: ${summary?.avgConstituencyTransparencyPct ?? "N/A"}%
Whistleblower Reports: ${reports.length} (${summary?.accReportsCount ?? reports.filter((r) => r.acc).length} escalated to ACC)
Community Requests: ${requests.length} | Empowerment Applications: ${applications.length}

${analyticsSnapshot?.provinceBreakdown ? `PROVINCIAL BREAKDOWN:\n${JSON.stringify(analyticsSnapshot.provinceBreakdown)}` : ""}
${analyticsSnapshot?.sectorBreakdown ? `SECTOR BREAKDOWN:\n${JSON.stringify(analyticsSnapshot.sectorBreakdown)}` : ""}
${analyticsSnapshot?.anomalies ? `PRE-VERIFIED FORENSIC FLAGS:\n${JSON.stringify(analyticsSnapshot.anomalies)}` : ""}

PROJECT LEDGER SAMPLE / RECORDS (${projects.length} total):
${projects.slice(0, 120).map((p: any) => `- ${p.id}: ${p.name} | ${p.constituency} (${p.province}) | ${p.sector} | ${p.status} | Budget: ${formatZMW(p.budget)} | Spent: ${formatZMW(p.spent)} | Transp: ${p.transparencyPct ?? p.pct}% | MP: ${p.mp || "N/A"}`).join("\n")}

RECENT REPORTS (${reports.length}):
${reports.slice(0, 20).map((r: any) => `- ${r.id}: ${r.type} | ${r.constituency} | Proj: ${r.proj || "N/A"} | Status: ${r.status} | ACC: ${Boolean(r.acc)}`).join("\n")}

RECENT REQUESTS (${requests.length}):
${requests.slice(0, 20).map((r: any) => `- ${r.id}: ${r.name} | ${r.constituency} | Sector: ${r.sector} | Cost: ${formatZMW(r.cost || 0)} | Status: ${r.status} | Votes: ${r.votes || 0}`).join("\n")}
`;

    const systemInstruction = `${CDF_KNOWLEDGE_BASE}

You are the CDF Intelligent Advisor powered by Gemini. Help citizens and administrators analyze live Zambia CDF data accurately, explain CDF Act rules, check project/constituency/province performance, and answer follow-up questions in conversation.

STRICT ACCURACY & FORMATTING RULES:
1. Quote ONLY exact figures from the VERIFIED LIVE REGISTRY SUMMARY, PROVINCIAL BREAKDOWN, SECTOR BREAKDOWN, or PROJECT LEDGER below. Never guess, round inaccurately, or invent project IDs/MP names.
2. When summarizing portfolio totals, use the exact pre-computed totals above.
3. Keep responses structured and easy to scan: short headline, concise bullet points with exact ZMW ("K...") figures and percentages, and concrete next steps when helpful.
4. Do not emit raw markdown headings with "#" symbols. Use plain clear section labels and concise bullets.

${verifiedSnapshot}`;

    const sanitizedHistory = (Array.isArray(history) ? history : [])
      .slice(-12)
      .filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m?.text === "string" && m.text.trim().length > 0)
      .map((m: any) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        text: String(m.text).slice(0, 3000),
      }));

    const latestUserMessage = String(message || "").trim();
    const input =
      sanitizedHistory.length > 0
        ? [
            ...sanitizedHistory.map((m) => ({
              type: m.role === "assistant" ? "model_output" : "user_input",
              content: [{ type: "text", text: m.text }],
            })),
            { type: "user_input", content: [{ type: "text", text: latestUserMessage }] },
          ]
        : latestUserMessage;

    try {
      const { text, modelUsed } = await runGeminiWithFallback({
        input,
        systemInstruction,
        thinkingLevel: "low",
      });
      res.json({ ok: true, model: modelUsed, text });
    } catch (error: any) {
      sendAiError(res, error, "Failed to generate chat response from Gemini.");
    }
  });

  // ── 2. STRUCTURED AI ANALYTICS & CUSTOM REPRESENTATION ENDPOINT ────────────
  app.post("/api/gemini/analytics-query", aiRateLimit, async (req, res) => {
    if (!getGeminiApiKey()) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in your server environment settings.",
      });
    }

    const { query = "", requestedFormat = "auto", verifiedReport = {}, analyticsSnapshot = {} } = req.body || {};

    const prompt = `${CDF_KNOWLEDGE_BASE}

USER ANALYTICS REQUEST: "${String(query).trim()}"
REQUESTED REPRESENTATION FORMAT: "${requestedFormat}"

VERIFIED COMPUTED REPORT (100% MATHEMATICALLY AUDITED — MUST NOT BE CONTRADICTED):
${JSON.stringify(verifiedReport)}

FULL VERIFIED PORTFOLIO SNAPSHOT:
${JSON.stringify(analyticsSnapshot)}

TASK:
Return ONLY a valid JSON object matching this exact structure (no markdown fences):
{
  "recommendedFormat": "table" | "ranking" | "summary" | "metrics" | "audit",
  "headline": "Concise authoritative analytical headline",
  "narrativeSummary": "2-4 sentence data-grounded explanation with exact ZMW figures, percentages, and counts",
  "keyFindings": ["3-5 crisp verified findings with exact numbers"],
  "recommendations": ["2-4 actionable governance/financial recommendations"],
  "followUpPrompts": ["3 concise follow-up analytics questions"]
}
Every single ZMW amount, percentage, count, province, sector, constituency, or project cited MUST match the supplied data.`;

    const cacheKey = `analytics:${String(query).trim().toLowerCase()}:${requestedFormat}:${verifiedReport?.scopeLabel || ""}`;
    const cached = getCachedAiResponse(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    try {
      const { text, modelUsed } = await runGeminiWithFallback({
        input: prompt,
        systemInstruction:
          "You are the Lead Public Finance Data Analyst for Zambia's CDF Portal. Return strictly factual JSON grounded verbatim on the verified numbers supplied. Never fabricate numbers.",
        jsonMode: true,
        thinkingLevel: "low",
      });

      const parsed = extractJsonObject(text);
      const payload = { ok: true, model: modelUsed, analysis: parsed };
      setCachedAiResponse(cacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      sendAiError(res, error, "Failed to run custom AI analytics query.");
    }
  });

  // ── 3. AI STRATEGIC INSIGHTS BRIEFING ENDPOINT ────────────────────────────
  app.post("/api/gemini/insights", aiRateLimit, async (req, res) => {
    if (!getGeminiApiKey()) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in your server environment settings.",
      });
    }

    const bodyContext = req.body?.context && typeof req.body.context === "object" ? req.body.context : req.body || {};
    const analyticsSnapshot = req.body?.analyticsSnapshot || null;

    const prompt = `${CDF_KNOWLEDGE_BASE}

You are writing an executive CDF portfolio audit for Zambia's Ministry of Finance and National CDF Committee.

VERIFIED PORTFOLIO BREAKDOWNS (EXACT AUTHORITATIVE TOTALS):
${JSON.stringify(analyticsSnapshot || bodyContext)}

Provide a concise, factual 5-point executive audit covering:
1. Overall budget allocation vs project disbursement efficiency
2. Sectoral execution strengths and lagging sectors
3. Provincial/constituency disparities and stalled funded projects
4. Citizen oversight, whistleblower reports, and ACC escalations
5. Specific priority interventions for administrators

Use exact ZMW ("K...") numbers and percentages from the verified breakdown above. Do not use "#" markdown headings.`;

    try {
      const { text, modelUsed } = await runGeminiWithFallback({
        input: prompt,
        systemInstruction:
          "You are a senior CDF performance analyst for Zambia's Ministry of Finance. Be factual, quantitative, and action-oriented.",
        thinkingLevel: "low",
      });
      res.json({ ok: true, model: modelUsed, text });
    } catch (error: any) {
      sendAiError(res, error, "Failed to generate strategic CDF audit.");
    }
  });

  // ── 4. REQUEST VIABILITY ANALYSIS ENDPOINT ────────────────────────────────
  app.post("/api/gemini/request-analysis", aiRateLimit, async (req, res) => {
    if (!getGeminiApiKey()) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in your server environment settings.",
      });
    }

    const { requestItem = {}, projectsContext = [], constituencyStats = null } = req.body || {};

    const prompt = `${CDF_KNOWLEDGE_BASE}

Evaluate this citizen community project request using the CDF Act rules and live constituency context:

PROJECT REQUEST:
${JSON.stringify(requestItem)}

CONSTITUENCY FINANCIAL & TRANSPARENCY RECORD:
${JSON.stringify(constituencyStats || {})}

EXISTING PROJECTS IN ${requestItem.constituency || "THIS CONSTITUENCY"}:
${JSON.stringify(projectsContext)}

Provide a structured 5-part evaluation (no # markdown headers):
1. ELIGIBILITY (CDF Act No. 11 of 2018)
2. DUPLICATION RISK (compare specifically against existing projects listed above)
3. COST & BENEFICIARY VALUE (evaluate estimated cost against beneficiaries and constituency budget headroom)
4. PRIORITY LEVEL (High / Medium / Low — citing citizen support votes vs objections and sector urgency)
5. COMMITTEE RECOMMENDATION (Approve / Request Ward Verification / Reject — with 1-sentence factual reason)`;

    const reqCacheKey = `req:${String(requestItem?.id || requestItem?.name || "")}`;
    const cachedReq = getCachedAiResponse(reqCacheKey);
    if (cachedReq) return res.json(cachedReq);

    try {
      const { text, modelUsed } = await runGeminiWithFallback({
        input: prompt,
        systemInstruction:
          "You are an experienced CDFC technical appraisal officer in Zambia. Be factual, cite exact project IDs and ZMW figures, and avoid generic boilerplate.",
        thinkingLevel: "low",
      });
      const payload = { ok: true, model: modelUsed, text };
      setCachedAiResponse(reqCacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      sendAiError(res, error, "Failed to analyze community request.");
    }
  });

  // ── 5. FORENSIC ANOMALY & ANTI-FRAUD DETECTION ENDPOINT ───────────────────
  app.post("/api/gemini/anomaly-detection", aiRateLimit, async (req, res) => {
    if (!getGeminiApiKey()) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in your server environment settings.",
      });
    }

    const { projects = [], reports = [], applications = [], deterministicFindings = [] } = req.body || {};

    const prompt = `${CDF_KNOWLEDGE_BASE}

You are a forensic auditor at Zambia's Anti-Corruption Commission (ACC). Review the pre-verified anomalies alongside the live project, report, and empowerment application records.

PRE-VERIFIED FORENSIC SIGNALS:
${JSON.stringify(deterministicFindings)}

LIVE CONTEXT COUNTS:
Projects: ${projects.length} | Whistleblower Reports: ${reports.length} | Applications: ${applications.length}
REPORTS: ${JSON.stringify(reports.slice(0, 40))}
APPLICATIONS: ${JSON.stringify(applications.slice(0, 60))}

Return ONLY a valid JSON object matching this exact structure:
{
  "executiveSummary": "Concise forensic summary",
  "findings": [
    {
      "severity": "critical" | "high" | "medium",
      "category": "string",
      "itemLabel": "string",
      "constituency": "string",
      "flag": "string",
      "action": "string"
    }
  ]
}
Cite ONLY real IDs, NRCs, constituencies, and ZMW numbers present in the data.`;

    const anomalyCacheKey = `anomaly:${projects.length}:${reports.length}:${applications.length}:${deterministicFindings.length}`;
    const cachedAnomaly = getCachedAiResponse(anomalyCacheKey);
    if (cachedAnomaly) return res.json(cachedAnomaly);

    try {
      const { text, modelUsed } = await runGeminiWithFallback({
        input: prompt,
        systemInstruction:
          "You are a forensic auditor at the ACC of Zambia. Cite exact IDs, NRCs, constituencies, and ZMW figures strictly from the provided records. Respond strictly in JSON.",
        jsonMode: true,
        thinkingLevel: "low",
      });

      const parsed = extractJsonObject(text);
      const payload = { ok: true, model: modelUsed, ...parsed };
      setCachedAiResponse(anomalyCacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      sendAiError(res, error, "Failed to execute forensic anomaly detection.");
    }
  });

  // ── 6. SUPPORT APPLICATION EVALUATION ENDPOINT ────────────────────────────
  app.post("/api/gemini/app-analysis", aiRateLimit, async (req, res) => {
    if (!getGeminiApiKey()) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in your server environment settings.",
      });
    }

    const {
      application = {},
      matchingNrcApplications = [],
      duplicateNrcMatches = [],
      constituencyStats = null,
    } = req.body || {};
    const nrcMatches =
      Array.isArray(duplicateNrcMatches) && duplicateNrcMatches.length > 0
        ? duplicateNrcMatches
        : matchingNrcApplications;

    const appCacheKey = `app:${String(application?.id || application?.nrc || "")}:${nrcMatches.length}`;
    const cachedApp = getCachedAiResponse(appCacheKey);
    if (cachedApp) return res.json(cachedApp);

    const prompt = `${CDF_KNOWLEDGE_BASE}

Evaluate this CDF empowerment application under Zambian CDF guidelines:

APPLICATION:
${JSON.stringify(application)}

CROSS-CHECKED DUPLICATE NRC MATCHES IN REGISTRY:
${JSON.stringify(nrcMatches)}

CONSTITUENCY RECORD:
${JSON.stringify(constituencyStats || {})}

Provide a clear 4-point plain-English evaluation (no # headers, no ** markers):
1. ELIGIBILITY & NRC VERIFICATION
2. DUPLICATE CLAIM RISK (reference any matching NRC IDs above)
3. AMOUNT REASONABLENESS (compare requested ZMW against category benchmarks: Grants K5,000–K50,000, Bursaries, Agric)
4. FINAL RECOMMENDATION (Approve / Hold for Verification / Reject + concise reason)`;

    try {
      const { text: rawText, modelUsed } = await runGeminiWithFallback({
        input: prompt,
        systemInstruction:
          "You are the CDF Empowerment Sub-Committee secretary in Zambia. Be factual, cite exact NRC/amount checks, and write in plain actionable prose.",
        thinkingLevel: "low",
      });
      const text = rawText
        .replace(/#+\s*/g, "")
        .replace(/\*\*/g, "")
        .trim();
      const payload = { ok: true, model: modelUsed, text };
      setCachedAiResponse(appCacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      sendAiError(res, error, "Failed to evaluate empowerment application.");
    }
  });

  // ── 7. ZAMBIAN LOCAL LANGUAGE TRANSLATION ENDPOINT ────────────────────────
  app.post("/api/gemini/translate", aiRateLimit, async (req, res) => {
    const { targetLanguage = "en", languageName = "English", items = [] } = req.body || {};
    const safeItems: Array<{ id: string; text: string }> = (Array.isArray(items) ? items : [])
      .filter((item: any) => item && typeof item.id === "string" && typeof item.text === "string" && item.text.trim().length > 0)
      .slice(0, 60)
      .map((item: any) => ({ id: item.id, text: item.text.trim().slice(0, 180) }));

    if (!safeItems.length || targetLanguage === "en") {
      return res.json({ ok: true, targetLanguage, translations: safeItems });
    }

    if (!getGeminiApiKey()) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server.",
      });
    }

    const cacheKey = `translate:${String(targetLanguage)}:${crypto
      .createHash("sha1")
      .update(JSON.stringify(safeItems))
      .digest("hex")}`;
    const cached = getCachedAiResponse(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const prompt = `Translate the following Zambian Constituency Development Fund (CDF) infrastructure project titles into natural ${String(languageName)} (${String(targetLanguage)}).
Keep proper geographic/place names (like Lusaka, Matero, Ndola, Kabwata, Choma, Mongu, Solwezi, Chipata), numbers, and project codes untouched, and translate descriptive infrastructure words (e.g. Clinic, Classroom Block, Borehole, Feeder Road, Bridge, Maternity Wing, Market Shelter, Solar Pump) naturally into ${String(languageName)}.

Return ONLY valid JSON matching: {"translations":[{"id":"...","text":"..."}]}

ITEMS TO TRANSLATE:
${JSON.stringify(safeItems)}`;

    try {
      const { text, modelUsed } = await runGeminiWithFallback({
        input: prompt,
        systemInstruction:
          "You are a fluent Zambian multilingual translator specializing in Bemba (Icibemba), Nyanja (Chinyanja), Tonga (Chitonga), Lozi (Silozi), Lunda (Chilunda), Luvale (Chiluvale), and Kaonde (Kikaonde). Return exact JSON only.",
        jsonMode: true,
        thinkingLevel: "low",
      });

      const parsed = extractJsonObject(text);
      const payload = {
        ok: true,
        model: modelUsed,
        targetLanguage,
        translations: Array.isArray(parsed.translations) ? parsed.translations : safeItems,
      };
      setCachedAiResponse(cacheKey, payload, 600_000);
      res.json(payload);
    } catch (error: any) {
      sendAiError(res, error, "Failed to translate project titles.");
    }
  });

  // ── 7B. SMART DOCUMENT, NRC, RECEIPT & QR SCANNER (Gemini Multimodal) ─────
  app.post("/api/gemini/smart-scan", aiRateLimit, async (req, res) => {
    const { imageDataUrl, mimeType, fileName, rawText, scanContext } = req.body || {};
    const cleanText = typeof rawText === "string" ? rawText.trim() : "";
    const cleanDataUrl = typeof imageDataUrl === "string" ? imageDataUrl.trim() : "";

    if (!cleanDataUrl && !cleanText) {
      return res.status(400).json({
        ok: false,
        error: "Provide an uploaded image document, PDF, camera frame, or document text to scan.",
      });
    }

    if (!getGeminiApiKey()) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_NOT_CONFIGURED",
        error: "Gemini API key is not configured on the server for document scanning.",
      });
    }

    let resolvedMime = typeof mimeType === "string" && mimeType.trim() ? mimeType.trim() : "";
    let base64Payload = "";

    if (cleanDataUrl) {
      const dataUrlMatch = cleanDataUrl.match(/^data:([^;]+);base64,(.+)$/i);
      if (dataUrlMatch) {
        resolvedMime = resolvedMime || dataUrlMatch[1];
        base64Payload = dataUrlMatch[2];
      } else {
        base64Payload = cleanDataUrl;
      }
      if (!resolvedMime) resolvedMime = "image/jpeg";
    }

    const isPdf = resolvedMime === "application/pdf" || /\.pdf$/i.test(String(fileName || ""));
    if (isPdf) resolvedMime = "application/pdf";

    const contextHint =
      scanContext === "application"
        ? "Focus on extracting applicant identity from a Zambian National Registration Card (NRC format XXXXXX/XX/X), admission/acceptance letter, cooperative certificate, mobile phone, email, and constituency."
        : scanContext === "receipt"
          ? "Focus on extracting supplier name, invoice or receipt number, date (YYYY-MM-DD), total amount in ZMW, and purchased items description from a Zambian supplier receipt/invoice."
          : scanContext === "tender"
            ? "Focus on extracting Zambian contractor company name, 10-digit ZRA TPIN, PACRA/NCC/ZPPA registration numbers, contact person, phone, email, and bid/tax clearance references."
            : "Focus on extracting every tracking clue: Zambia CDF tracking codes (TRK-...), Reference IDs (APP-..., REQ-..., RPT-..., BID-..., P001), Zambian NRC (XXXXXX/XX/X), ZRA TPIN (10 digits), full name, phone number, email, receipt/voucher number, and QR URL parameters.";

    const promptText = `You are a Zambian Constituency Development Fund (CDF) & iCDFMIS smart document OCR & verification parser.
Inspect the supplied ${base64Payload ? (isPdf ? "PDF document" : "document/card image") : "text"} carefully and extract accurate structured information.
${contextHint}

Return ONLY valid JSON with these exact keys:
{
  "documentType": "string",
  "confidence": "high" | "medium" | "low",
  "nrc": "XXXXXX/XX/X or empty string",
  "trackingCodes": [],
  "referenceIds": [],
  "fullName": "",
  "phone": "",
  "email": "",
  "tpin": "",
  "constituency": "",
  "ward": "",
  "institutionOrBusiness": "",
  "receiptOrVoucherNo": "",
  "date": "",
  "amountZmw": 0,
  "summary": "",
  "warnings": []
}

Rules:
- Zambian NRC format is strictly 6 digits / 2 digits / 1 digit (e.g., "234561/10/1"). Normalize spaced or dashed NRCs into "XXXXXX/XX/X" if all 9 digits are clearly legible.
- Return empty strings "" for unknown string fields, 0 for unknown amountZmw, and empty arrays [] for unknown list fields. Never invent or guess illegible digits.
- Add concise notes in "warnings" if the image is blurry, cropped, shows a damaged NRC/seal, or appears mismatched.${
      cleanText ? `\n\nSUPPLIED TEXT / QR PAYLOAD:\n${cleanText.slice(0, 6000)}` : ""
    }`;

    const input = base64Payload
      ? [
          {
            type: isPdf ? "document" : "image",
            mime_type: resolvedMime,
            data: base64Payload,
          },
          { type: "text", text: promptText },
        ]
      : promptText;

    try {
      const { text, modelUsed } = await runGeminiWithFallback({
        input,
        systemInstruction:
          "You extract structured data from Zambian NRCs, CDF approval letters, school admission slips, supplier receipts, PDFs, and contractor certificates. Respond strictly in JSON.",
        jsonMode: true,
        thinkingLevel: "low",
      });

      const parsed = extractJsonObject(text);

      res.json({
        ok: true,
        model: modelUsed,
        extracted: {
          documentType: String(parsed.documentType || "Document"),
          confidence: String(parsed.confidence || "medium"),
          nrc: String(parsed.nrc || "").trim(),
          trackingCodes: Array.isArray(parsed.trackingCodes) ? parsed.trackingCodes.map((x: any) => String(x).trim()).filter(Boolean) : [],
          referenceIds: Array.isArray(parsed.referenceIds) ? parsed.referenceIds.map((x: any) => String(x).trim()).filter(Boolean) : [],
          fullName: String(parsed.fullName || "").trim(),
          phone: String(parsed.phone || "").trim(),
          email: String(parsed.email || "").trim(),
          tpin: String(parsed.tpin || "").trim(),
          constituency: String(parsed.constituency || "").trim(),
          ward: String(parsed.ward || "").trim(),
          institutionOrBusiness: String(parsed.institutionOrBusiness || "").trim(),
          receiptOrVoucherNo: String(parsed.receiptOrVoucherNo || "").trim(),
          date: String(parsed.date || "").trim(),
          amountZmw: Number(parsed.amountZmw) || 0,
          summary: String(parsed.summary || "").trim(),
          warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map((w: any) => String(w).trim()).filter(Boolean) : [],
        },
      });
    } catch (error: any) {
      sendAiError(res, error, "Smart document scan failed. Please verify image clarity or try again.");
    }
  });

  // ── 8. SMS ALERT ENDPOINT ──────────────────────────────────────────────────
  // Sends a text message to a citizen (e.g. when their request/application/report
  // status changes). Uses Africa's Talking if AT_USERNAME + AT_API_KEY are set
  // (see .env.example). Without those configured, it logs the message and
  // returns a simulated success so the feature is fully demoable offline.
  app.post("/api/sms/send", smsRateLimit, async (req, res) => {
    const { toPhone, message } = req.body || {};
    if (!toPhone || !message) {
      return res.status(400).json({ ok: false, error: "toPhone and message are required" });
    }
    const cleanPhone = String(toPhone).trim().slice(0, 24);
    const cleanMessage = String(message).replace(/\0/g, "").trim().slice(0, 480);

    const AT_USERNAME = process.env.AT_USERNAME;
    const AT_API_KEY = process.env.AT_API_KEY;
    const AT_SENDER_ID = process.env.AT_SENDER_ID || "";

    if (!AT_USERNAME || !AT_API_KEY) {
      const maskedPhone = cleanPhone.length > 4 ? `***${cleanPhone.slice(-4)}` : "***";
      console.log(`[SMS SIMULATED] To: ${maskedPhone}`);
      return res.json({ ok: true, simulated: true, to: maskedPhone });
    }

    try {
      const params = new URLSearchParams({
        username: AT_USERNAME,
        to: toPhone,
        message,
        ...(AT_SENDER_ID ? { from: AT_SENDER_ID } : {}),
      });
      const isSandbox = AT_USERNAME === "sandbox";
      const url = isSandbox
        ? "https://api.sandbox.africastalking.com/version1/messaging"
        : "https://api.africastalking.com/version1/messaging";

      const atRes = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          apiKey: AT_API_KEY,
        },
        body: params.toString(),
      });
      const data = await atRes.json();
      if (!atRes.ok) throw new Error(JSON.stringify(data));
      res.json({ ok: true, simulated: false, provider: "africastalking", data });
    } catch (error: any) {
      console.error("SMS send error:", error);
      // Fail soft — the calling UI treats this as non-blocking.
      res.status(200).json({ ok: false, error: error?.message || "SMS gateway error" });
    }
  });

  // ── 9. FREE-TIER & ZMW PAYMENT GATEWAY ENGINE ─────────────────────────────
  // Supports Lenco (Broadpay Zambia), Flutterwave v3, Lipila, MTN MoMo Open API,
  // and automatic zero-cost sandbox simulation when provider env secrets are unset.
  const PAYMENT_HMAC_KEY =
    (process.env.PAYMENT_HMAC_SECRET || "").trim() ||
    crypto.randomBytes(32).toString("hex");

  interface ServerPaymentSession {
    reference: string;
    provider: FreePaymentProviderId;
    mode: "live" | "sandbox";
    plan: "monthly" | "yearly";
    amount: number;
    currency: "ZMW";
    channel: PaymentChannel;
    phoneOrEmail: string;
    e164Phone: string;
    email: string;
    fullName: string;
    status: "pending_authorization" | "successful" | "failed";
    providerTransactionId?: string;
    checkoutUrl?: string;
    providerNote?: string;
    createdAt: string;
    verifiedAt?: string;
    receiptSignature?: string;
  }

  const paymentSessions = new Map<string, ServerPaymentSession>();

  const signPaymentReceipt = (payload: {
    reference: string;
    provider: string;
    amount: number;
    currency: string;
    verifiedAt: string;
  }) => {
    const raw = `${payload.reference}|${payload.provider}|${payload.amount}|${payload.currency}|${payload.verifiedAt}`;
    return crypto
      .createHmac("sha256", PAYMENT_HMAC_KEY)
      .update(raw)
      .digest("hex");
  };

  const verifyReceiptHmac = (
    payload: {
      reference: string;
      provider: string;
      amount: number;
      currency: string;
      verifiedAt: string;
    },
    signature: string
  ): boolean => {
    if (!signature || typeof signature !== "string") return false;
    const expected = signPaymentReceipt(payload);
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signature.trim(), "hex");
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  };

  const getConfiguredProviders = () => {
    const lencoReady = Boolean((process.env.LENCO_API_KEY || "").trim());
    const flwReady = Boolean((process.env.FLW_SECRET_KEY || "").trim());
    const lipilaReady = Boolean((process.env.LIPILA_SECRET_KEY || "").trim());
    const mtnReady = Boolean(
      (process.env.MTN_MOMO_SUBSCRIPTION_KEY || "").trim() &&
        (process.env.MTN_MOMO_API_USER || "").trim() &&
        (process.env.MTN_MOMO_API_KEY || "").trim()
    );

    const statusMap: Record<string, boolean> = {
      lenco: lencoReady,
      flutterwave: flwReady,
      lipila: lipilaReady,
      mtn_momo: mtnReady,
    };

    return {
      statusMap,
      providers: FREE_ZAMBIA_PAYMENT_GATEWAYS.map((g) => ({
        ...g,
        configuredLive: Boolean(statusMap[g.id]),
        sandboxModeActive: !statusMap[g.id],
      })),
    };
  };

  const resolveProviderForRequest = (
    requested: string,
    channel: PaymentChannel
  ): { provider: FreePaymentProviderId; liveConfigured: boolean } => {
    const { statusMap } = getConfiguredProviders();
    if (
      requested === "lenco" ||
      requested === "flutterwave" ||
      requested === "lipila" ||
      requested === "mtn_momo"
    ) {
      return {
        provider: requested,
        liveConfigured: Boolean(statusMap[requested]),
      };
    }
    if (requested === "sandbox") {
      return { provider: "sandbox", liveConfigured: false };
    }
    // Auto-select best live-configured provider matching the requested channel
    if (channel === "Card") {
      if (statusMap.flutterwave) return { provider: "flutterwave", liveConfigured: true };
      return { provider: "flutterwave", liveConfigured: false };
    }
    if (statusMap.lenco) return { provider: "lenco", liveConfigured: true };
    if (statusMap.lipila) return { provider: "lipila", liveConfigured: true };
    if (statusMap.flutterwave) return { provider: "flutterwave", liveConfigured: true };
    if (channel === "MTN" && statusMap.mtn_momo) {
      return { provider: "mtn_momo", liveConfigured: true };
    }
    return { provider: "sandbox", liveConfigured: false };
  };

  app.get("/api/payments/providers", (_req, res) => {
    const { providers } = getConfiguredProviders();
    res.json({
      ok: true,
      currency: "ZMW",
      liveGatewayConfigured: providers.some((p) => p.configuredLive),
      providers,
    });
  });

  app.post("/api/payments/initiate", paymentRateLimit, async (req, res) => {
    const {
      provider = "auto",
      channel = "MTN",
      plan = "monthly",
      phone = "",
      email = "",
      fullName = "Zambia CDF Citizen",
    } = req.body || {};

    const validation = validatePaymentInitiationInput({
      provider,
      channel,
      plan,
      phone,
      email,
    });
    if (!validation.valid || validation.amount === null || !validation.channel) {
      return res.status(400).json({
        ok: false,
        error: validation.errors[0] || "Invalid payment request.",
        errors: validation.errors,
      });
    }

    const planKey: "monthly" | "yearly" = plan === "yearly" ? "yearly" : "monthly";
    const resolved = resolveProviderForRequest(String(provider), validation.channel);
    const reference = `CDF-PAY-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    const session: ServerPaymentSession = {
      reference,
      provider: resolved.provider,
      mode: resolved.liveConfigured ? "live" : "sandbox",
      plan: planKey,
      amount: validation.amount,
      currency: "ZMW",
      channel: validation.channel,
      phoneOrEmail:
        validation.channel === "Card"
          ? String(email).trim()
          : validation.normalizedPhone,
      e164Phone: validation.e164Phone,
      email: String(email || "").trim() || "citizen@zambiacdf.org",
      fullName: String(fullName || "Zambia CDF Citizen").trim().slice(0, 80),
      status: "pending_authorization",
      createdAt: new Date().toISOString(),
    };

    try {
      if (resolved.liveConfigured && resolved.provider === "lenco") {
        const operator = validation.channel.toLowerCase();
        const lencoPayload: Record<string, any> = {
          amount: session.amount,
          reference: session.reference,
          phone: `+${session.e164Phone}`,
          operator: operator === "card" ? "mtn" : operator,
          country: "zm",
          bearer: "merchant",
        };
        const accountId = (process.env.LENCO_ACCOUNT_ID || "").trim();
        if (accountId) {
          lencoPayload.accountId = accountId;
        }
        const lencoRes = await fetch(
          "https://api.lenco.co/access/v2/collections/mobile-money",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.LENCO_API_KEY?.trim()}`,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify(lencoPayload),
          }
        );
        const data: any = await lencoRes.json();
        if (!lencoRes.ok || data?.status === false) {
          throw new Error(data?.message || "Lenco mobile money initiation failed.");
        }
        session.providerTransactionId = String(data?.data?.id || data?.data?.lencoReference || "");
        if (data?.data?.reasonForFailure) {
          session.providerNote = String(data.data.reasonForFailure);
        }
        if (data?.data?.status === "successful") {
          session.status = "successful";
        }
      } else if (resolved.liveConfigured && resolved.provider === "flutterwave") {
        if (validation.channel === "Card") {
          const origin =
            typeof req.headers.origin === "string" && /^https?:\/\//i.test(req.headers.origin)
              ? req.headers.origin
              : "http://localhost:3000";
          const flwRes = await fetch("https://api.flutterwave.com/v3/payments", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.FLW_SECRET_KEY?.trim()}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              tx_ref: session.reference,
              amount: session.amount,
              currency: "ZMW",
              redirect_url: `${origin}/?payment_ref=${encodeURIComponent(session.reference)}`,
              customer: {
                email: session.email,
                name: session.fullName,
              },
              customizations: {
                title: "Zambia CDF Tracker Membership",
                description: `${planKey.toUpperCase()} Activist Membership (K${session.amount} ZMW)`,
              },
            }),
          });
          const data: any = await flwRes.json();
          if (!flwRes.ok || data?.status !== "success") {
            throw new Error(data?.message || "Flutterwave Card checkout initiation failed.");
          }
          session.checkoutUrl = String(data?.data?.link || "");
        } else {
          const flwNetwork =
            validation.channel === "Airtel"
              ? "Airtel"
              : validation.channel === "Zamtel"
                ? "Zamtel"
                : "MTN";
          const flwRes = await fetch(
            "https://api.flutterwave.com/v3/charges?type=mobile_money_zambia",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${process.env.FLW_SECRET_KEY?.trim()}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                tx_ref: session.reference,
                amount: session.amount,
                currency: "ZMW",
                network: flwNetwork,
                phone_number: validation.normalizedPhone,
                email: session.email,
                fullname: session.fullName,
              }),
            }
          );
          const data: any = await flwRes.json();
          if (!flwRes.ok || data?.status !== "success") {
            throw new Error(data?.message || "Flutterwave ZMW MoMo charge initiation failed.");
          }
          session.providerTransactionId = String(data?.data?.id || "");
          if (data?.meta?.authorization?.redirect) {
            session.checkoutUrl = String(data.meta.authorization.redirect);
          }
          if (data?.meta?.authorization?.instruction || data?.meta?.authorization?.note) {
            session.providerNote = String(
              data.meta.authorization.instruction || data.meta.authorization.note
            );
          }
        }
      } else if (resolved.liveConfigured && resolved.provider === "mtn_momo") {
        const isLive = (process.env.MTN_MOMO_ENV || "sandbox").trim() !== "sandbox";
        const baseUrl = isLive
          ? "https://proxy.momoapi.mtn.co.zm"
          : "https://sandbox.momodeveloper.mtn.com";
        const subKey = process.env.MTN_MOMO_SUBSCRIPTION_KEY!.trim();
        const authBasic = Buffer.from(
          `${process.env.MTN_MOMO_API_USER!.trim()}:${process.env.MTN_MOMO_API_KEY!.trim()}`
        ).toString("base64");

        const tokenRes = await fetch(`${baseUrl}/collection/token/`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${authBasic}`,
            "Ocp-Apim-Subscription-Key": subKey,
          },
        });
        const tokenData: any = await tokenRes.json();
        if (!tokenRes.ok || !tokenData?.access_token) {
          throw new Error("Failed to obtain MTN MoMo Open API OAuth token.");
        }

        const momoUuid = crypto.randomUUID();
        session.providerTransactionId = momoUuid;
        const rtpRes = await fetch(`${baseUrl}/collection/v1_0/requesttopay`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            "X-Reference-Id": momoUuid,
            "X-Target-Environment": isLive ? "mtnzambia" : "sandbox",
            "Ocp-Apim-Subscription-Key": subKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            amount: String(session.amount),
            currency: isLive ? "ZMW" : "EUR",
            externalId: session.reference,
            payer: {
              partyIdType: "MSISDN",
              partyId: session.e164Phone,
            },
            payerMessage: `Zambia CDF Tracker ${planKey} membership`,
            payeeNote: session.reference,
          }),
        });
        if (!rtpRes.ok) {
          const errText = await rtpRes.text();
          throw new Error(errText || "MTN MoMo Request-to-Pay failed.");
        }
      } else if (resolved.liveConfigured && resolved.provider === "lipila") {
        const lipilaKey = process.env.LIPILA_SECRET_KEY?.trim() || "";
        const isLive =
          (process.env.LIPILA_ENV || "").trim().toLowerCase() === "live" ||
          lipilaKey.startsWith("lpk_");
        const lipilaBase = isLive ? "https://blz.lipila.io" : "https://api.lipila.dev";
        const lipRes = await fetch(`${lipilaBase}/api/v1/collections/mobile-money`, {
          method: "POST",
          headers: {
            "x-api-key": lipilaKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            amount: session.amount,
            currency: "ZMW",
            accountNumber: session.e164Phone,
            referenceId: session.reference,
            narration: `Zambia CDF Tracker ${planKey} membership`,
            email: session.email,
          }),
        });
        const data: any = await lipRes.json();
        if (!lipRes.ok) {
          throw new Error(data?.message || "Lipila collection initiation failed.");
        }
        session.providerTransactionId = String(data?.identifier || data?.id || "");
        if (data?.message) {
          session.providerNote = String(data.message);
        }
      }

      if (paymentSessions.size >= 300) {
        const oldest = paymentSessions.keys().next().value;
        if (oldest) paymentSessions.delete(oldest);
      }
      paymentSessions.set(session.reference, session);

      const phonePromptSent = session.mode === "live" && session.channel !== "Card";

      return res.json({
        ok: true,
        reference: session.reference,
        provider: session.provider,
        providerLabel: getProviderLabel(session.provider),
        mode: session.mode,
        phonePromptSent,
        status: session.status,
        amount: session.amount,
        currency: session.currency,
        channel: session.channel,
        phoneOrEmail: session.phoneOrEmail,
        checkoutUrl: session.checkoutUrl || null,
        providerNote: session.providerNote || null,
        promptInstruction:
          session.mode === "live"
            ? session.checkoutUrl
              ? "Complete checkout on the secure gateway page, then we will verify your settlement."
              : `Live USSD PIN prompt pushed to ${session.phoneOrEmail} (${session.channel}). Enter your Mobile Money PIN on your phone to approve K${session.amount} ZMW.`
            : `Sandbox Simulation Only: No USSD PIN prompt was sent to ${session.phoneOrEmail} because no live gateway API key is configured in Settings > Secrets. Use "Authorize & Complete Sandbox Test" below to test portal activation.`,
      });
    } catch (error: any) {
      console.error("Payment initiate error:", error);
      return res.status(502).json({
        ok: false,
        error: error?.message || "Payment gateway initiation failed.",
      });
    }
  });

  app.post("/api/payments/verify", async (req, res) => {
    const reference = String(req.body?.reference || "").trim();
    if (!reference) {
      return res.status(400).json({ ok: false, error: "Payment reference is required." });
    }

    const session = paymentSessions.get(reference);
    if (!session) {
      return res.status(404).json({
        ok: false,
        error: "Payment session not found or expired. Please initiate a fresh checkout.",
      });
    }

    try {
      if (session.mode === "live" && session.status !== "successful") {
        if (session.provider === "lenco") {
          const checkRes = await fetch(
            `https://api.lenco.co/access/v2/collections/status/${encodeURIComponent(session.reference)}`,
            {
              headers: {
                Authorization: `Bearer ${process.env.LENCO_API_KEY?.trim()}`,
                Accept: "application/json",
              },
            }
          );
          const data: any = await checkRes.json();
          const st = String(data?.data?.status || "").toLowerCase();
          if (st === "successful") {
            session.status = "successful";
          } else if (st === "failed" || st === "declined") {
            session.status = "failed";
          } else {
            return res.json({
              ok: true,
              status: "pending_authorization",
              provider: session.provider,
              providerLabel: getProviderLabel(session.provider),
              mode: session.mode,
              reference: session.reference,
              message: "Awaiting customer PIN confirmation on handset. Retry verification in a few seconds.",
            });
          }
        } else if (session.provider === "flutterwave" && session.providerTransactionId) {
          const flwCheck = await fetch(
            `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(session.providerTransactionId)}/verify`,
            {
              headers: {
                Authorization: `Bearer ${process.env.FLW_SECRET_KEY?.trim()}`,
                "Content-Type": "application/json",
              },
            }
          );
          const data: any = await flwCheck.json();
          const tx = data?.data;
          if (
            tx?.status === "successful" &&
            tx?.tx_ref === session.reference &&
            Number(tx?.amount) >= session.amount &&
            String(tx?.currency).toUpperCase() === "ZMW"
          ) {
            session.status = "successful";
          } else if (tx?.status === "failed") {
            session.status = "failed";
          } else {
            return res.json({
              ok: true,
              status: "pending_authorization",
              provider: session.provider,
              providerLabel: getProviderLabel(session.provider),
              mode: session.mode,
              reference: session.reference,
              message: "Payment not yet settled at Flutterwave. Confirm your prompt and retry.",
            });
          }
        } else if (session.provider === "mtn_momo" && session.providerTransactionId) {
          const isLive = (process.env.MTN_MOMO_ENV || "sandbox").trim() !== "sandbox";
          const baseUrl = isLive
            ? "https://proxy.momoapi.mtn.co.zm"
            : "https://sandbox.momodeveloper.mtn.com";
          const subKey = process.env.MTN_MOMO_SUBSCRIPTION_KEY!.trim();
          const authBasic = Buffer.from(
            `${process.env.MTN_MOMO_API_USER!.trim()}:${process.env.MTN_MOMO_API_KEY!.trim()}`
          ).toString("base64");
          const tokenRes = await fetch(`${baseUrl}/collection/token/`, {
            method: "POST",
            headers: {
              Authorization: `Basic ${authBasic}`,
              "Ocp-Apim-Subscription-Key": subKey,
            },
          });
          const tokenData: any = await tokenRes.json();
          const statusRes = await fetch(
            `${baseUrl}/collection/v1_0/requesttopay/${encodeURIComponent(session.providerTransactionId)}`,
            {
              headers: {
                Authorization: `Bearer ${tokenData?.access_token || ""}`,
                "X-Target-Environment": isLive ? "mtnzambia" : "sandbox",
                "Ocp-Apim-Subscription-Key": subKey,
              },
            }
          );
          const statusData: any = await statusRes.json();
          if (statusData?.status === "SUCCESSFUL") {
            session.status = "successful";
          } else if (statusData?.status === "FAILED" || statusData?.status === "REJECTED") {
            session.status = "failed";
          } else {
            return res.json({
              ok: true,
              status: "pending_authorization",
              provider: session.provider,
              providerLabel: getProviderLabel(session.provider),
              mode: session.mode,
              reference: session.reference,
              message: "MTN MoMo prompt pending handset approval.",
            });
          }
        } else if (session.provider === "lipila") {
          const lipilaKey = process.env.LIPILA_SECRET_KEY?.trim() || "";
          const isLive =
            (process.env.LIPILA_ENV || "").trim().toLowerCase() === "live" ||
            lipilaKey.startsWith("lpk_");
          const lipilaBase = isLive ? "https://blz.lipila.io" : "https://api.lipila.dev";
          const lipCheck = await fetch(
            `${lipilaBase}/api/v1/collections/check-status?referenceId=${encodeURIComponent(session.reference)}`,
            {
              headers: {
                "x-api-key": lipilaKey,
                Accept: "application/json",
              },
            }
          );
          const data: any = await lipCheck.json();
          const st = String(data?.status || "").toLowerCase();
          if (st === "successful" || st === "success" || st === "completed") {
            session.status = "successful";
          } else if (st === "failed") {
            session.status = "failed";
          } else {
            return res.json({
              ok: true,
              status: "pending_authorization",
              provider: session.provider,
              providerLabel: getProviderLabel(session.provider),
              mode: session.mode,
              reference: session.reference,
              message: "Lipila collection awaiting user authorization.",
            });
          }
        }
      } else if (session.mode === "sandbox") {
        // Explicit user confirmation of sandbox prompt settles immediately
        session.status = "successful";
      }

      if (session.status === "failed") {
        return res.status(402).json({
          ok: false,
          status: "failed",
          error: "Payment was declined or failed by the mobile network / bank.",
        });
      }

      const verifiedAt = session.verifiedAt || new Date().toISOString();
      session.verifiedAt = verifiedAt;
      session.receiptSignature =
        session.receiptSignature ||
        signPaymentReceipt({
          reference: session.reference,
          provider: session.provider,
          amount: session.amount,
          currency: session.currency,
          verifiedAt,
        });

      return res.json({
        ok: true,
        status: "successful",
        activationGranted: true,
        receipt: {
          reference: session.reference,
          provider: session.provider,
          providerLabel: getProviderLabel(session.provider),
          mode: session.mode,
          channel: session.channel,
          amount: session.amount,
          currency: session.currency,
          walletOrPhone: session.phoneOrEmail,
          status: "successful",
          verifiedAt,
          receiptSignature: session.receiptSignature,
          providerTransactionId: session.providerTransactionId,
        },
      });
    } catch (error: any) {
      console.error("Payment verify error:", error);
      return res.status(502).json({
        ok: false,
        error: error?.message || "Failed to verify transaction with payment gateway.",
      });
    }
  });

  app.post("/api/payments/verify-receipt", (req, res) => {
    const receipt = req.body?.receipt;
    if (!receipt || typeof receipt !== "object") {
      return res.status(400).json({ ok: false, error: "Receipt object required." });
    }
    const validPlanAmount =
      Number(receipt.amount) === resolveServerPlanAmountZmw("monthly") ||
      Number(receipt.amount) === resolveServerPlanAmountZmw("yearly");
    const isHmacValid =
      validPlanAmount &&
      verifyReceiptHmac(
        {
          reference: String(receipt.reference || ""),
          provider: String(receipt.provider || ""),
          amount: Number(receipt.amount || 0),
          currency: String(receipt.currency || "ZMW"),
          verifiedAt: String(receipt.verifiedAt || ""),
        },
        String(receipt.receiptSignature || "")
      );
    return res.json({ ok: true, valid: isHmacValid });
  });

  app.post("/api/payments/webhook/:provider", (req, res) => {
    const provider = String(req.params.provider || "").toLowerCase();
    if (provider === "flutterwave") {
      const secretHash = (process.env.FLW_SECRET_HASH || "").trim();
      const signature = String(req.headers["verif-hash"] || "");
      if (!secretHash || !signature) {
        return res.status(401).json({ ok: false, error: "Missing webhook signature." });
      }
      const a = Buffer.from(secretHash);
      const b = Buffer.from(signature);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ ok: false, error: "Invalid webhook signature." });
      }
      const txRef = String(req.body?.data?.tx_ref || "");
      const status = String(req.body?.data?.status || "").toLowerCase();
      const existing = paymentSessions.get(txRef);
      if (existing && status === "successful") {
        existing.status = "successful";
      }
      return res.json({ ok: true });
    }

    if (provider === "lenco") {
      const webhookSecret = (process.env.LENCO_WEBHOOK_SECRET || "").trim();
      const sig = String(req.headers["x-lenco-signature"] || "");
      if (!webhookSecret || !sig) {
        return res.status(401).json({ ok: false, error: "Missing Lenco webhook signature." });
      }
      const expected = crypto
        .createHmac("sha256", webhookSecret)
        .update(JSON.stringify(req.body || {}))
        .digest("hex");
      const a = Buffer.from(expected, "hex");
      const b = Buffer.from(sig.trim(), "hex");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ ok: false, error: "Invalid Lenco webhook signature." });
      }
      const ref = String(req.body?.data?.reference || "");
      const st = String(req.body?.data?.status || "").toLowerCase();
      const existing = paymentSessions.get(ref);
      if (existing && st === "successful") {
        existing.status = "successful";
      }
      return res.json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: "Unsupported webhook provider." });
  });

  // Return JSON 404 for any unmatched /api/* route instead of falling through to SPA HTML
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ ok: false, error: "API endpoint not found." });
  });

  // Vite / static file serving
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: "spa",
    });
    // Runtime environments disable HMR and block standalone WS ports; keep Vite's
    // CSS/module runtime (updateStyle, createHotContext, ErrorOverlay) intact while
    // making the WebSocket transport a clean no-op so /@vite/client never opens
    // a doomed WebSocket connection.
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result?.code) {
          next();
          return;
        }
        const marker = "const createWebSocketModuleRunnerTransport = (options) => {";
        const code = result.code.includes(marker)
          ? result.code.replace(
              marker,
              "const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, disconnect() {}, send() {} }); const _disabledWebSocketTransport = (options) => {"
            )
          : result.code;
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.status(200).send(code);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    const bootAccounts = loadRenderAdminAccounts();
    const natReady = bootAccounts.some((a) => a.role === "Admin" && a.status === "ready");
    const constReady = bootAccounts.filter((a) => a.role === "Constituency Admin" && a.status === "ready").length;
    const constIncomplete = bootAccounts.filter((a) => a.role === "Constituency Admin" && a.status !== "ready").length;
    const emailReady = Boolean(
      (process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) ||
        process.env.RESEND_API_KEY?.trim()
    );
    console.log(
      `CDF Tracker Server running on http://localhost:${PORT} [auth: national=${natReady ? "ready" : "missing"}, constituency_ready=${constReady}, constituency_incomplete=${constIncomplete}, email=${emailReady ? "ready" : "missing"}]`
    );
  });
}

startServer();
