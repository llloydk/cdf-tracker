import emailjs from '@emailjs/browser';

// Public EmailJS configuration (client fallback when server relay has no SMTP/Resend key)
export const EJS_CONFIG = {
  publicKey: 'adyboht6l9p8svkgW',
  serviceId: 'service_oes5mtu',
  templateId: 'template_o5plcyg',
  adminEmail: 'kabandak3@gmail.com',
};

if (typeof window !== 'undefined' && typeof emailjs?.init === 'function') {
  try {
    emailjs.init({ publicKey: EJS_CONFIG.publicKey });
  } catch {
    // Ignore init failures in non-browser/test environments
  }
}

export interface EmailSendResult {
  ok: boolean;
  provider: 'smtp' | 'resend' | 'emailjs-server' | 'emailjs-browser' | 'none';
  status?: number;
  error?: string;
}

export interface EmailValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export function validateEmailAddress(raw: string | undefined | null): EmailValidationResult {
  const input = String(raw ?? '');
  if (/[\r\n\0]/.test(input)) {
    return { valid: false, normalized: '', error: 'Email contains invalid header characters.' };
  }
  const normalized = input.trim();
  if (!normalized || normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    return { valid: false, normalized: '', error: 'Please provide a valid recipient email address.' };
  }
  return { valid: true, normalized };
}

function resolveEmailApiBase(): string {
  try {
    const rawBase = String((import.meta as any)?.env?.VITE_API_BASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    if (!rawBase || rawBase.includes('your-app-xxxxx.run.app')) return '';
    return rawBase;
  } catch {
    return '';
  }
}

function sanitizeHeaderField(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export interface EmailRelayPayload {
  toEmail: string;
  toName: string;
  subject: string;
  message: string;
  purpose: string;
  otp: string;
}

export function buildEmailDeliveryPayload(params: {
  toEmail: string;
  toName?: string;
  subject: string;
  message: string;
  purpose?: string;
  otp?: string;
}): EmailRelayPayload {
  const toName = sanitizeHeaderField(params.toName || 'Recipient', 120) || 'Recipient';
  const subject = sanitizeHeaderField(params.subject, 200);
  const message = String(params.message ?? '').replace(/\0/g, '').trim().slice(0, 12_000);
  const purpose = sanitizeHeaderField(params.purpose || subject, 200) || subject;
  const otp = String(params.otp ?? message).replace(/\0/g, '').trim().slice(0, 12_000);
  return {
    toEmail: params.toEmail.trim(),
    toName,
    subject,
    message,
    purpose,
    otp,
  };
}

async function dispatchEmailWithRelay(payload: EmailRelayPayload): Promise<EmailSendResult> {
  const validation = validateEmailAddress(payload.toEmail);
  if (!validation.valid) {
    return {
      ok: false,
      provider: 'none',
      status: 400,
      error: validation.error,
    };
  }

  const normalizedPayload: EmailRelayPayload = {
    ...payload,
    toEmail: validation.normalized,
  };

  let serverError = '';
  const apiBase = resolveEmailApiBase();

  if (typeof fetch === 'function') {
    try {
      const resp = await fetch(`${apiBase}/api/email/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalizedPayload),
      });
      const data: any = await resp.json().catch(() => ({}));
      if (resp.ok && data?.ok) {
        return {
          ok: true,
          provider: data.provider || 'emailjs-server',
          status: data.status || resp.status,
        };
      }
      serverError =
        typeof data?.error === 'string' && data.error.trim()
          ? data.error.trim()
          : `Server email relay returned HTTP ${resp.status}`;
    } catch (err: any) {
      serverError = err?.message || 'Could not reach server email relay';
    }
  }

  if (typeof window !== 'undefined' && typeof emailjs?.send === 'function') {
    try {
      const templateParams = {
        to_email: normalizedPayload.toEmail,
        email: normalizedPayload.toEmail,
        user_email: normalizedPayload.toEmail,
        to_name: normalizedPayload.toName,
        user_name: normalizedPayload.toName,
        otp: normalizedPayload.otp,
        code: normalizedPayload.otp,
        otp_code: normalizedPayload.otp,
        verification_code: normalizedPayload.otp,
        subject: normalizedPayload.subject,
        purpose: normalizedPayload.purpose,
        message: normalizedPayload.message,
        body: normalizedPayload.message,
        from_name: 'CDF Fund Tracker',
      };
      const response = await emailjs.send(
        EJS_CONFIG.serviceId,
        EJS_CONFIG.templateId,
        templateParams
      );
      return {
        ok: true,
        provider: 'emailjs-browser',
        status: response?.status || 200,
      };
    } catch (browserErr: any) {
      const browserMsg =
        browserErr?.text || browserErr?.message || 'Browser EmailJS delivery failed';
      const combined = [serverError, browserMsg].filter(Boolean).join(' | ');
      console.error('Email delivery failed:', combined);
      return {
        ok: false,
        provider: 'emailjs-browser',
        status: Number(browserErr?.status || 502),
        error: combined,
      };
    }
  }

  return {
    ok: false,
    provider: 'emailjs-server',
    status: 502,
    error: serverError || 'Email delivery failed.',
  };
}

interface SendOtpParams {
  toEmail: string;
  toName: string;
  otp: string;
  purpose: 'Admin Login' | 'Citizen Registration' | 'Citizen Login';
}

export async function sendOtpEmailDetailed({
  toEmail,
  toName,
  otp,
  purpose,
}: SendOtpParams): Promise<EmailSendResult> {
  const message = `Your verification code is ${otp}. This code is valid for 10 minutes. Please do not share it with anyone.`;
  const payload = buildEmailDeliveryPayload({
    toEmail,
    toName,
    subject: `Your ${purpose} OTP Code - Zambia CDF Tracker`,
    purpose,
    message,
    otp,
  });
  return dispatchEmailWithRelay(payload);
}

/**
 * Sends a verification OTP email via server SMTP / Resend / EmailJS relay with browser fallback.
 */
export async function sendOtpEmail(params: SendOtpParams): Promise<boolean> {
  const res = await sendOtpEmailDetailed(params);
  return res.ok;
}

interface SendReportParams {
  reportId: string;
  constituency: string;
  type: string;
  project: string;
  amount: string;
  contact: string;
  desc: string;
}

export interface SendDecisionParams {
  toEmail: string;
  toName: string;
  refId: string;
  itemLabel: string;
  status: string;
  kind: 'application' | 'request' | 'report';
  category?: string;
  pipelineStage?: string;
  nextStage?: string | null;
  nextAdminTab?: string | null;
  isFundingLanded?: boolean;
  adminNote?: string;
  isIntakeDecision?: boolean;
}

export function buildDecisionEmailCopy({
  toName,
  refId,
  itemLabel,
  status,
  kind,
  category,
  pipelineStage,
  nextStage,
  nextAdminTab,
  isFundingLanded,
  adminNote,
  isIntakeDecision,
}: Omit<SendDecisionParams, 'toEmail'>): { headline: string; fullMessage: string } {
  let headline = '';
  let body = '';

  const label =
    kind === 'application'
      ? `${category || ''} application`.trim()
      : kind === 'request'
      ? 'community project request'
      : 'whistleblower report';

  const trimmedNote = adminNote?.trim();
  const stageNote = pipelineStage ? ` Current stage: ${pipelineStage}.` : '';
  const nextNote =
    nextStage && nextAdminTab
      ? ` Next stage following: ${nextStage} (handled by ${nextAdminTab}).`
      : nextAdminTab
        ? ` Forwarded to ${nextAdminTab} for departmental processing.`
        : '';

  if (isFundingLanded && pipelineStage && !isIntakeDecision) {
    headline = `Funding Released & Landed for your ${label} [${refId}]`;
    body = `Great news! Your ${label} "${itemLabel}" (Ref: ${refId}) has reached "${pipelineStage}" — funding release has finally landed!${nextNote}`;
  } else if (
    pipelineStage &&
    !isIntakeDecision &&
    status !== 'Rejected' &&
    kind !== 'report'
  ) {
    headline = `Stage Update (${pipelineStage}) for your ${label} [${refId}]`;
    body = `Your ${label} "${itemLabel}" (Ref: ${refId}) has progressed to stage "${pipelineStage}".${nextNote}`;
  } else {
    switch (status) {
      case 'Approved':
        headline = `Your ${label} has been APPROVED ✅`;
        body = `Good news! Your ${label} "${itemLabel}" (Ref: ${refId}) has been reviewed and APPROVED by the Constituency Development Fund administration.${
          nextAdminTab
            ? ` It has now been forwarded to the ${nextAdminTab} department (${pipelineStage || 'Stage 2'}) to process appraisal, procurement, and fund release.`
            : `${stageNote}${nextNote}`
        }`;
        break;
      case 'Rejected':
        headline = `Your ${label} has been REJECTED ❌`;
        body = `We regret to inform you that your ${label} "${itemLabel}" (Ref: ${refId}) has been reviewed and REJECTED by the Constituency Development Fund administration.${
          trimmedNote ? '' : ' You may re-apply in the next cycle with additional supporting information.'
        }`;
        break;
      case 'Under Review':
      case 'Under review':
        headline = `Your ${label} is now UNDER REVIEW 🔍`;
        body = `Your ${label} "${itemLabel}" (Ref: ${refId}) is currently UNDER REVIEW by the Constituency Development Fund administration.${stageNote}${nextNote}`;
        break;
      case 'Escalated to ACC':
        headline = `Your report has been ESCALATED TO THE ACC 🚨`;
        body = `Your whistleblower report (Ref: ${refId}) has been ESCALATED to the Anti-Corruption Commission (ACC) for further investigation. Thank you for helping protect public funds.`;
        break;
      case 'Closed':
        headline = `Your report has been CLOSED`;
        body = `Your whistleblower report (Ref: ${refId}) has been marked as CLOSED by the administration.`;
        break;
      default:
        headline = `Update on your ${label} [${refId}]`;
        body = `Your ${label} "${itemLabel}" (Ref: ${refId}) has been updated to status: ${status}.${stageNote}${nextNote}`;
    }
  }

  const noteLine = trimmedNote ? `\nAdmin Decision Note: ${trimmedNote}` : '';
  const deptLine =
    status !== 'Rejected' && nextAdminTab
      ? `\nResponsible Department: ${nextAdminTab}`
      : '';
  const stageLine = pipelineStage ? `\nCurrent Stage: ${pipelineStage}` : '';

  const fullMessage =
    `Dear ${toName || 'Applicant'},\n\n${body}\n\nDecision: ${status}\nReference: ${refId}${stageLine}${deptLine}${noteLine}\n\nIf you have any questions, please visit your nearest CDF office or check the live Status Lookup using your Reference ID or NRC.\n\n— CDF Fund Tracker\nZambia Constituency Development Fund`;

  return { headline, fullMessage };
}

export async function sendDecisionEmailDetailed(
  params: SendDecisionParams
): Promise<EmailSendResult> {
  const { toEmail, toName, refId } = params;
  const validation = validateEmailAddress(toEmail);
  if (!validation.valid) {
    return {
      ok: false,
      provider: 'none',
      status: 400,
      error: validation.error,
    };
  }

  const { headline, fullMessage } = buildDecisionEmailCopy(params);
  const payload = buildEmailDeliveryPayload({
    toEmail: validation.normalized,
    toName: toName || 'Applicant',
    subject: `${headline} [${refId}]`,
    purpose: headline,
    message: fullMessage,
    otp: fullMessage,
  });

  return dispatchEmailWithRelay(payload);
}

/**
 * Emails the applicant / requester / reporter when an admin issues an intake
 * Approved/Rejected email decision or updates a departmental stage.
 */
export async function sendDecisionEmail(params: SendDecisionParams): Promise<boolean> {
  const res = await sendDecisionEmailDetailed(params);
  return res.ok;
}

export async function sendReportNotificationDetailed(
  params: SendReportParams
): Promise<EmailSendResult> {
  const message =
    `A new report has been submitted.\n\n` +
    `Report ID: ${params.reportId}\n` +
    `Constituency: ${params.constituency}\n` +
    `Type: ${params.type}\n` +
    `Project: ${params.project}\n` +
    `Estimated Amount: ${params.amount}\n` +
    `Contact Info: ${params.contact}\n` +
    `Description:\n${params.desc}`;

  const payload = buildEmailDeliveryPayload({
    toEmail: EJS_CONFIG.adminEmail,
    toName: 'Administrator',
    subject: `New Corruption Report [${params.reportId}] Submitted`,
    purpose: `Whistleblower Report ${params.reportId}`,
    message,
    otp: params.reportId,
  });

  return dispatchEmailWithRelay(payload);
}

/**
 * Sends an email notification to the administrator when a corruption report is submitted.
 */
export async function sendReportNotification(params: SendReportParams): Promise<boolean> {
  const res = await sendReportNotificationDetailed(params);
  return res.ok;
}
