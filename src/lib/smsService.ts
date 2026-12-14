import { API_BASE_URL } from './apiBase';

interface SendDecisionSmsParams {
  toPhone: string;
  toName: string;
  refId: string;
  itemLabel: string;
  status: string;
  kind: 'application' | 'request' | 'report';
  pipelineStage?: string;
  nextStage?: string | null;
  isFundingLanded?: boolean;
}

/**
 * Strips everything except leading '+' and digits so free-text phone fields
 * ("0977 123 456", "+260-97-712-3456") still resolve to a usable MSISDN.
 */
function normalizePhone(raw: string): string {
  const trimmed = (raw || '').trim();
  const plus = trimmed.startsWith('+') ? '+' : '';
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return '';
  // Local Zambian numbers (0XXXXXXXXX) -> +260XXXXXXXXX
  if (!plus && digits.length === 10 && digits.startsWith('0')) {
    return `+260${digits.slice(1)}`;
  }
  if (!plus && digits.startsWith('260')) {
    return `+${digits}`;
  }
  return `${plus}${digits}`;
}

/**
 * Sends an SMS via the backend /api/sms/send endpoint (server.ts), which
 * talks to the configured SMS gateway (Africa's Talking by default — see
 * README for setup). Mirrors sendDecisionEmail's shape so the two can be
 * fired together whenever a submission's stage or status changes.
 *
 * Never throws — a failed/unconfigured SMS gateway should never block the
 * admin action or the decision email that goes alongside it.
 */
export async function sendDecisionSms({
  toPhone,
  toName,
  refId,
  itemLabel,
  status,
  kind,
  pipelineStage,
  nextStage,
  isFundingLanded,
}: SendDecisionSmsParams): Promise<boolean> {
  const phone = normalizePhone(toPhone);
  if (!phone) return false;

  const label =
    kind === 'application' ? 'application' :
    kind === 'request' ? 'project request' :
    'report';

  let message = `CDF Tracker: Hello ${toName || 'Citizen'}, your ${label} (${refId}) is now at "${pipelineStage || status}".`;
  if (isFundingLanded && pipelineStage) {
    message = `CDF Tracker: Funding release landed for ${refId} (${pipelineStage})!${nextStage ? ` Next: ${nextStage}.` : ''}`;
  } else if (status === 'Rejected') {
    message = `CDF Tracker: Hello ${toName || 'Citizen'}, your ${label} "${itemLabel}" (${refId}) was NOT approved this cycle.`;
  } else if (pipelineStage && kind !== 'report') {
    message = `CDF Tracker: ${refId} moved to "${pipelineStage}".${nextStage ? ` Next stage: ${nextStage}.` : ''}`;
  } else if (status === 'Approved') {
    message = `CDF Tracker: Good news ${toName || 'Citizen'}! Your ${label} "${itemLabel}" (${refId}) has been APPROVED.`;
  }
  // Keep it inside a single SMS segment where possible.
  if (message.length > 160) message = message.slice(0, 157) + '...';

  try {
    const res = await fetch(`${API_BASE_URL}/api/sms/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toPhone: phone, message }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.warn('SMS send failed:', data);
      return false;
    }
    console.log('SMS queued:', data);
    return true;
  } catch (err) {
    console.warn('SMS send error (non-blocking):', err);
    return false;
  }
}
