import emailjs from '@emailjs/browser';

// EmailJS Configuration provided by the user
export const EJS_CONFIG = {
  publicKey: 'adyboht6l9p8svkgW',
  serviceId: 'service_oes5mtu',
  templateId: 'template_o5plcyg',
  adminEmail: 'kabandak3@gmail.com'
};

// Initialize EmailJS with the public key
emailjs.init({
  publicKey: EJS_CONFIG.publicKey,
});

interface SendOtpParams {
  toEmail: string;
  toName: string;
  otp: string;
  purpose: 'Admin Login' | 'Citizen Registration' | 'Citizen Login';
}

/**
 * Sends a verification OTP email using EmailJS.
 * Maps multiple common parameter keys to ensure compatibility with various template designs.
 */
export async function sendOtpEmail({ toEmail, toName, otp, purpose }: SendOtpParams): Promise<boolean> {
  const templateParams = {
    // Recipient fields
    to_email: toEmail,
    email: toEmail,
    user_email: toEmail,
    to_name: toName,
    user_name: toName,
    
    // OTP fields
    otp: otp,
    code: otp,
    otp_code: otp,
    verification_code: otp,
    
    // Subject and general message fields
    subject: `Your ${purpose} OTP Code - Zambia CDF Tracker`,
    purpose: purpose,
    message: `Your verification code is ${otp}. This code is valid for 10 minutes. Please do not share it with anyone.`,
    body: `Your verification code is ${otp}. This code is valid for 10 minutes. Please do not share it with anyone.`,
  };

  try {
    const response = await emailjs.send(
      EJS_CONFIG.serviceId,
      EJS_CONFIG.templateId,
      templateParams
    );
    console.log('EmailJS Success:', response.status, response.text);
    return true;
  } catch (error) {
    console.error('EmailJS Error:', error);
    return false;
  }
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
  category?: string; // for applications: Grant / Bursary / Agricultural Support / Empowerment Loan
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

/**
 * Emails the applicant / requester / reporter when an admin issues an intake
 * Approved/Rejected email decision or updates a departmental stage.
 */
export async function sendDecisionEmail(params: SendDecisionParams): Promise<boolean> {
  const { toEmail, toName, refId } = params;
  if (!toEmail || !toEmail.trim()) return false;

  const { headline, fullMessage } = buildDecisionEmailCopy(params);

  // Mirror the OTP email params so any EmailJS template placeholder renders the decision cleanly.
  const templateParams = {
    to_email: toEmail,
    email: toEmail,
    user_email: toEmail,
    to_name: toName || 'Applicant',
    user_name: toName || 'Applicant',
    otp: fullMessage,
    code: fullMessage,
    otp_code: fullMessage,
    verification_code: fullMessage,
    subject: `${headline} [${refId}]`,
    purpose: headline,
    message: fullMessage,
    body: fullMessage,
    from_name: 'CDF Fund Tracker',
  };

  try {
    const response = await emailjs.send(
      EJS_CONFIG.serviceId,
      EJS_CONFIG.templateId,
      templateParams
    );
    console.log('EmailJS Decision Email Success:', response.status, response.text);
    return true;
  } catch (error) {
    console.error('EmailJS Decision Email Error:', error);
    return false;
  }
}

/**
 * Sends an email notification to the administrator when a corruption report is submitted.
 */
export async function sendReportNotification(params: SendReportParams): Promise<boolean> {
  const templateParams = {
    to_email: EJS_CONFIG.adminEmail,
    to_name: 'Administrator',
    subject: `🚨 New Corruption Report [${params.reportId}] Submitted`,
    message: `A new report has been submitted.\n\n` +
             `Report ID: ${params.reportId}\n` +
             `Constituency: ${params.constituency}\n` +
             `Type: ${params.type}\n` +
             `Project: ${params.project}\n` +
             `Estimated Amount: ${params.amount}\n` +
             `Contact Info: ${params.contact}\n` +
             `Description:\n${params.desc}`,
    // Alternate field names for flexibility
    email: EJS_CONFIG.adminEmail,
    otp: params.reportId, // Fallback if template expects an 'otp' placeholder
  };

  try {
    const response = await emailjs.send(
      EJS_CONFIG.serviceId,
      EJS_CONFIG.templateId,
      templateParams
    );
    console.log('EmailJS Report Notification Success:', response.status, response.text);
    return true;
  } catch (error) {
    console.error('EmailJS Report Notification Error:', error);
    return false;
  }
}
