import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import dotenv from "dotenv";
import {
  FREE_ZAMBIA_PAYMENT_GATEWAYS,
  FreePaymentProviderId,
  PaymentChannel,
  getProviderLabel,
  resolveServerPlanAmountZmw,
  validatePaymentInitiationInput,
} from "./src/lib/paymentGateway";

dotenv.config();

const GEMINI_PRIMARY_MODEL = "gemini-4-hydrogen";
const GEMINI_FALLBACK_MODEL = "gemini-3.1-flash-lite";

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

function createAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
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
      const isDailyQuota = /PerDay|GenerateRequestsPerDay/i.test(msg);
      const isTransient =
        !isDailyQuota &&
        (status === 503 || status === 502 || status === 429 || /unavailable|temporarily/i.test(msg));
      if (!isTransient || attempt === maxAttempts - 1) {
        throw err;
      }
      const delayMs = 450 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function runGeminiWithQuotaFallback<T>(
  runner: (model: string, isFallback: boolean) => Promise<T>
): Promise<{ result: T; modelUsed: string }> {
  const usePrimaryFirst = Date.now() >= primaryQuotaCooldownUntil;
  if (usePrimaryFirst) {
    try {
      const result = await callWithRetry(() => runner(GEMINI_PRIMARY_MODEL, false), 2);
      return { result, modelUsed: GEMINI_PRIMARY_MODEL };
    } catch (err: any) {
      if (!isQuotaOrRateLimitError(err)) {
        throw err;
      }
      primaryQuotaCooldownUntil = Date.now() + 5 * 60_000;
      console.warn(
        `Gemini primary model (${GEMINI_PRIMARY_MODEL}) reached rate/quota limit; falling back to ${GEMINI_FALLBACK_MODEL}.`
      );
    }
  }

  const fallbackResult = await callWithRetry(() => runner(GEMINI_FALLBACK_MODEL, true), 2);
  return { result: fallbackResult, modelUsed: GEMINI_FALLBACK_MODEL };
}

function sendGeminiError(res: express.Response, err: any, fallbackMessage: string) {
  const status = Number(err?.status || err?.code || 500);
  const httpStatus = status >= 400 && status < 600 ? status : isQuotaOrRateLimitError(err) ? 429 : 500;
  let message = typeof err?.message === "string" && err.message.trim() ? err.message.trim() : fallbackMessage;

  if (message.startsWith("{")) {
    try {
      const parsed = JSON.parse(message);
      const inner = parsed?.error?.message || parsed?.message;
      if (typeof inner === "string" && inner.trim()) {
        message = inner.trim();
      }
    } catch {
      // keep message as string
    }
  }

  if (httpStatus === 429 || isQuotaOrRateLimitError(err)) {
    message =
      "Live Gemini free-tier quota has been reached for this key. Verified live registry analysis is displayed cleanly below; check Settings > Secrets to use a higher-quota or billing-enabled API key.";
  } else if (message.length > 220) {
    message = message.split("\n")[0].slice(0, 220);
  }

  console.warn("Gemini API response notice:", httpStatus, message);
  res.status(httpStatus).json({
    ok: false,
    code: httpStatus === 429 ? "RESOURCE_EXHAUSTED" : httpStatus === 403 ? "PERMISSION_DENIED" : "GEMINI_API_ERROR",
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
  app.use(express.json({ limit: "5mb" }));

  // Ensure uploads directory exists for announcement & document attachments
  const uploadsDir = path.join(process.cwd(), "uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });

  // Health check
  app.get("/api/health", (_req, res) =>
    res.json({
      status: "ok",
      model: GEMINI_PRIMARY_MODEL,
      fallbackModel: GEMINI_FALLBACK_MODEL,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    })
  );

  // ── UPLOAD ANY FILE (VIDEO, PDF, EXCEL, IMAGE, DOCS — UP TO 50MB) ──────────
  app.post(
    "/api/uploads",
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

  // ── 1. MULTI-TURN AI CHAT ENDPOINT ─────────────────────────────────────────
  app.post("/api/gemini/chat", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable live Gemini 4 responses.",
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

You are the CDF Intelligent Advisor powered by Gemini 4. Help citizens and administrators analyze live Zambia CDF data accurately, explain CDF Act rules, check project/constituency/province performance, and answer follow-up questions in conversation.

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
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: String(m.text).slice(0, 3000) }],
      }));

    try {
      const { result: response, modelUsed } = await runGeminiWithQuotaFallback(async (model, isFallback) => {
        const chat = ai.chats.create({
          model,
          history: sanitizedHistory,
          config: {
            systemInstruction,
            ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          },
        });
        return chat.sendMessage({ message: String(message || "").trim() });
      });
      res.json({ ok: true, model: modelUsed, text: response.text || "" });
    } catch (error: any) {
      sendGeminiError(res, error, "Failed to generate chat response from Gemini.");
    }
  });

  // ── 2. STRUCTURED AI ANALYTICS & CUSTOM REPRESENTATION ENDPOINT ────────────
  app.post("/api/gemini/analytics-query", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable live Gemini 4 analytical synthesis.",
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
Analyze the user's question and produce a crisp, executive-grade, strictly factual analytical interpretation tailored to the representation format requested (${requestedFormat}).
Every single ZMW amount, percentage, count, province, sector, constituency, or project cited in your output MUST match the VERIFIED COMPUTED REPORT and FULL VERIFIED PORTFOLIO SNAPSHOT above.`;

    const cacheKey = `analytics:${String(query).trim().toLowerCase()}:${requestedFormat}:${verifiedReport?.scopeLabel || ""}`;
    const cached = getCachedAiResponse(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    try {
      const { result: response, modelUsed } = await runGeminiWithQuotaFallback((model, isFallback) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              "You are the Lead Public Finance Data Analyst for Zambia's CDF Portal. Return strictly factual structured JSON grounded verbatim on the verified numbers supplied. Never fabricate numbers.",
            ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }),
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                recommendedFormat: {
                  type: Type.STRING,
                  description: "Best representation format among: table, ranking, summary, metrics, audit",
                },
                headline: {
                  type: Type.STRING,
                  description: "Concise, authoritative analytical headline summarizing the exact finding.",
                },
                narrativeSummary: {
                  type: Type.STRING,
                  description: "2-4 sentence data-grounded explanation referencing exact verified ZMW figures, percentages, and counts.",
                },
                keyFindings: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "3-5 crisp, verified analytical findings with exact numbers.",
                },
                recommendations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "2-4 actionable governance or financial recommendations grounded in the data.",
                },
                followUpPrompts: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "3 concise follow-up analytics questions the user can click next.",
                },
              },
              required: ["recommendedFormat", "headline", "narrativeSummary", "keyFindings", "recommendations", "followUpPrompts"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || "{}").trim());
      const payload = { ok: true, model: modelUsed, analysis: parsed };
      setCachedAiResponse(cacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      sendGeminiError(res, error, "Failed to run custom AI analytics query.");
    }
  });

  // ── 3. AI STRATEGIC INSIGHTS BRIEFING ENDPOINT ────────────────────────────
  app.post("/api/gemini/insights", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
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
      const { result: response, modelUsed } = await runGeminiWithQuotaFallback((model, isFallback) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              "You are a senior CDF performance analyst for Zambia's Ministry of Finance. Be factual, quantitative, and action-oriented.",
            ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }),
          },
        })
      );
      res.json({ ok: true, model: modelUsed, text: response.text || "" });
    } catch (error: any) {
      sendGeminiError(res, error, "Failed to generate strategic CDF audit.");
    }
  });

  // ── 4. REQUEST VIABILITY ANALYSIS ENDPOINT ────────────────────────────────
  app.post("/api/gemini/request-analysis", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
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
      const { result: response, modelUsed } = await runGeminiWithQuotaFallback((model, isFallback) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              "You are an experienced CDFC technical appraisal officer in Zambia. Be factual, cite exact project IDs and ZMW figures, and avoid generic boilerplate.",
            ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }),
          },
        })
      );
      const payload = { ok: true, model: modelUsed, text: response.text || "" };
      setCachedAiResponse(reqCacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      sendGeminiError(res, error, "Failed to analyze community request.");
    }
  });

  // ── 5. FORENSIC ANOMALY & ANTI-FRAUD DETECTION ENDPOINT ───────────────────
  app.post("/api/gemini/anomaly-detection", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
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

Produce a prioritized forensic audit briefing (JSON) citing ONLY real IDs, NRCs, constituencies, and ZMW numbers present in the data.`;

    const anomalyCacheKey = `anomaly:${projects.length}:${reports.length}:${applications.length}:${deterministicFindings.length}`;
    const cachedAnomaly = getCachedAiResponse(anomalyCacheKey);
    if (cachedAnomaly) return res.json(cachedAnomaly);

    try {
      const { result: response, modelUsed } = await runGeminiWithQuotaFallback((model, isFallback) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              "You are a forensic auditor at the ACC of Zambia. Cite exact IDs, NRCs, constituencies, and ZMW figures strictly from the provided records.",
            ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }),
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                executiveSummary: { type: Type.STRING },
                findings: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      severity: { type: Type.STRING, description: "critical, high, or medium" },
                      category: { type: Type.STRING },
                      itemLabel: { type: Type.STRING },
                      constituency: { type: Type.STRING },
                      flag: { type: Type.STRING },
                      action: { type: Type.STRING },
                    },
                    required: ["severity", "category", "itemLabel", "constituency", "flag", "action"],
                  },
                },
              },
              required: ["executiveSummary", "findings"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || "{}").trim());
      const payload = { ok: true, model: modelUsed, ...parsed };
      setCachedAiResponse(anomalyCacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      sendGeminiError(res, error, "Failed to execute forensic anomaly detection.");
    }
  });

  // ── 6. SUPPORT APPLICATION EVALUATION ENDPOINT ────────────────────────────
  app.post("/api/gemini/app-analysis", async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      return res.status(503).json({
        ok: false,
        code: "GEMINI_KEY_MISSING",
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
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
      const { result: response, modelUsed } = await runGeminiWithQuotaFallback((model, isFallback) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              "You are the CDF Empowerment Sub-Committee secretary in Zambia. Be factual, cite exact NRC/amount checks, and write in plain actionable prose.",
            ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }),
          },
        })
      );
      const text = (response.text || "")
        .replace(/#+\s*/g, "")
        .replace(/\*\*/g, "")
        .trim();
      const payload = { ok: true, model: modelUsed, text };
      setCachedAiResponse(appCacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      sendGeminiError(res, error, "Failed to evaluate empowerment application.");
    }
  });

  // ── 7. ZAMBIAN LOCAL LANGUAGE TRANSLATION ENDPOINT ────────────────────────
  app.post("/api/gemini/translate", async (req, res) => {
    const { targetLanguage = "en", languageName = "English", items = [] } = req.body || {};
    const safeItems: Array<{ id: string; text: string }> = (Array.isArray(items) ? items : [])
      .filter((item: any) => item && typeof item.id === "string" && typeof item.text === "string" && item.text.trim().length > 0)
      .slice(0, 60)
      .map((item: any) => ({ id: item.id, text: item.text.trim().slice(0, 180) }));

    if (!safeItems.length || targetLanguage === "en") {
      return res.json({ ok: true, targetLanguage, translations: safeItems });
    }

    const ai = createAiClient();
    if (!ai) {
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

ITEMS TO TRANSLATE:
${JSON.stringify(safeItems)}`;

    try {
      const { result: response, modelUsed } = await runGeminiWithQuotaFallback((model, isFallback) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              "You are a fluent Zambian multilingual translator specializing in Bemba (Icibemba), Nyanja (Chinyanja), Tonga (Chitonga), Lozi (Silozi), Lunda (Chilunda), Luvale (Chiluvale), and Kaonde (Kikaonde). Return exact JSON matching the schema.",
            ...(isFallback ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                translations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      text: { type: Type.STRING },
                    },
                    required: ["id", "text"],
                  },
                },
              },
              required: ["translations"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text || "{}").trim());
      const payload = {
        ok: true,
        model: modelUsed,
        targetLanguage,
        translations: Array.isArray(parsed.translations) ? parsed.translations : safeItems,
      };
      setCachedAiResponse(cacheKey, payload, 600_000);
      res.json(payload);
    } catch (error: any) {
      sendGeminiError(res, error, "Failed to translate project titles.");
    }
  });

  // ── 8. SMS ALERT ENDPOINT ──────────────────────────────────────────────────
  // Sends a text message to a citizen (e.g. when their request/application/report
  // status changes). Uses Africa's Talking if AT_USERNAME + AT_API_KEY are set
  // (see .env.example). Without those configured, it logs the message and
  // returns a simulated success so the feature is fully demoable offline.
  app.post("/api/sms/send", async (req, res) => {
    const { toPhone, message } = req.body || {};
    if (!toPhone || !message) {
      return res.status(400).json({ ok: false, error: "toPhone and message are required" });
    }

    const AT_USERNAME = process.env.AT_USERNAME;
    const AT_API_KEY = process.env.AT_API_KEY;
    const AT_SENDER_ID = process.env.AT_SENDER_ID || "";

    if (!AT_USERNAME || !AT_API_KEY) {
      console.log(`[SMS SIMULATED — configure AT_USERNAME/AT_API_KEY to send for real] To: ${toPhone} | ${message}`);
      return res.json({ ok: true, simulated: true, to: toPhone });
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

  app.post("/api/payments/initiate", async (req, res) => {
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
    console.log(`CDF Tracker Server running on http://localhost:${PORT}`);
  });
}

startServer();
