export type FreePaymentProviderId =
  | 'lenco'
  | 'flutterwave'
  | 'lipila'
  | 'mtn_momo'
  | 'sandbox';

export type PaymentChannel = 'MTN' | 'Airtel' | 'Zamtel' | 'Card';

export interface FreeGatewayInfo {
  id: Exclude<FreePaymentProviderId, 'sandbox'>;
  name: string;
  tagline: string;
  monthlyFee: string;
  setupFee: string;
  perTransactionFee: string;
  sandboxAccess: string;
  supportedChannels: PaymentChannel[];
  signupUrl: string;
  docsUrl: string;
  envVars: string[];
  kycToGoLive: string;
}

export interface ProviderRuntimeStatus extends FreeGatewayInfo {
  configuredLive: boolean;
  sandboxModeActive: boolean;
}

export interface VerifiedGatewayReceipt {
  reference: string;
  provider: FreePaymentProviderId;
  providerLabel: string;
  mode: 'live' | 'sandbox';
  channel: PaymentChannel;
  amount: number;
  currency: 'ZMW';
  walletOrPhone: string;
  status: 'successful';
  verifiedAt: string;
  receiptSignature: string;
  providerTransactionId?: string;
}

export const FREE_ZAMBIA_PAYMENT_GATEWAYS: FreeGatewayInfo[] = [
  {
    id: 'lenco',
    name: 'Lenco (Broadpay Zambia)',
    tagline: 'Bank of Zambia licensed collections & virtual accounts in ZMW',
    monthlyFee: 'K0 / month',
    setupFee: 'K0 setup',
    perTransactionFee: 'Pay-as-you-go (~1.5%–2.5% per collection)',
    sandboxAccess: 'Free Sandbox API keys via Lenco Dashboard',
    supportedChannels: ['MTN', 'Airtel', 'Zamtel'],
    signupUrl: 'https://lenco.co',
    docsUrl: 'https://api.lenco.co',
    envVars: ['LENCO_API_KEY', 'LENCO_WEBHOOK_SECRET'],
    kycToGoLive: 'Free sandbox; PACRA + ZRA TPIN required for live ZMW settlement',
  },
  {
    id: 'flutterwave',
    name: 'Flutterwave v3 (Zambia)',
    tagline: 'Instant Mobile Money (ZMW) + Visa/Mastercard hosted checkout',
    monthlyFee: 'K0 / month',
    setupFee: 'K0 setup',
    perTransactionFee: '3.0% local MoMo / standard card commission only on success',
    sandboxAccess: 'Free instant test mode (FLWSECK_TEST-...)',
    supportedChannels: ['MTN', 'Airtel', 'Zamtel', 'Card'],
    signupUrl: 'https://dashboard.flutterwave.com/signup',
    docsUrl: 'https://developer.flutterwave.com/docs',
    envVars: ['FLW_SECRET_KEY', 'FLW_SECRET_HASH'],
    kycToGoLive: 'Free sandbox; business registration + bank settlement check for live payouts',
  },
  {
    id: 'lipila',
    name: 'Lipila (Limopay Zambia)',
    tagline: 'Zambia-native MoMo push prompt & payouts API for MTN, Airtel, Zamtel',
    monthlyFee: 'K0 / month',
    setupFee: 'K0 setup',
    perTransactionFee: 'Transaction commission only (no fixed subscription)',
    sandboxAccess: 'Free sandbox keys (lsk_...) on dashboard.lipila.dev',
    supportedChannels: ['MTN', 'Airtel', 'Zamtel'],
    signupUrl: 'https://dashboard.lipila.dev',
    docsUrl: 'https://docs.lipila.dev/docs',
    envVars: ['LIPILA_SECRET_KEY', 'LIPILA_ENV'],
    kycToGoLive: 'Free sandbox; Zambia merchant onboarding for live lpk_ keys',
  },
  {
    id: 'mtn_momo',
    name: 'MTN MoMo Open API',
    tagline: 'Direct MTN Zambia Request-to-Pay & Disbursements without aggregator markup',
    monthlyFee: 'K0 / month',
    setupFee: 'K0 setup',
    perTransactionFee: 'Direct MNO terms (0% third-party aggregator fee)',
    sandboxAccess: '100% free developer portal at momodeveloper.mtn.com',
    supportedChannels: ['MTN'],
    signupUrl: 'https://momodeveloper.mtn.com/',
    docsUrl: 'https://momodeveloper.mtn.com/api-documentation/getting-started',
    envVars: [
      'MTN_MOMO_SUBSCRIPTION_KEY',
      'MTN_MOMO_API_USER',
      'MTN_MOMO_API_KEY',
      'MTN_MOMO_ENV',
    ],
    kycToGoLive: 'Free sandbox; MTN Zambia commercial KYC (PACRA + TPIN) for live production',
  },
];

export function resolveServerPlanAmountZmw(plan: unknown): number | null {
  if (plan === 'monthly') return 50;
  if (plan === 'yearly') return 500;
  return null;
}

export function normalizeZambianPhone(raw: string): {
  valid: boolean;
  local: string;
  e164: string;
  error?: string;
} {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  let local = '';
  if (digits.length === 10 && digits.startsWith('0')) {
    local = digits;
  } else if (digits.length === 12 && digits.startsWith('260')) {
    local = `0${digits.slice(3)}`;
  } else if (digits.length === 9 && /^[79][567]/.test(digits)) {
    local = `0${digits}`;
  } else {
    return {
      valid: false,
      local: '',
      e164: '',
      error: 'Enter a valid Zambian mobile number (e.g. 0961234567, 0971234567, or 0951234567).',
    };
  }

  if (!/^0(95|96|97|75|76|77)\d{7}$/.test(local)) {
    return {
      valid: false,
      local: '',
      e164: '',
      error: 'Number prefix must belong to MTN (096/076), Airtel (097/077), or Zamtel (095/075).',
    };
  }

  return {
    valid: true,
    local,
    e164: `260${local.slice(1)}`,
  };
}

export function detectZambianNetwork(
  phone: string
): 'MTN' | 'Airtel' | 'Zamtel' | null {
  const norm = normalizeZambianPhone(phone);
  if (!norm.valid) return null;
  const prefix = norm.local.slice(0, 3);
  if (prefix === '096' || prefix === '076') return 'MTN';
  if (prefix === '097' || prefix === '077') return 'Airtel';
  if (prefix === '095' || prefix === '075') return 'Zamtel';
  return null;
}

export function validatePaymentInitiationInput(input: {
  plan?: unknown;
  channel?: unknown;
  provider?: unknown;
  phone?: string;
  email?: string;
}): {
  valid: boolean;
  errors: string[];
  amount: number | null;
  channel: PaymentChannel | null;
  normalizedPhone: string;
  e164Phone: string;
} {
  const errors: string[] = [];
  const amount = resolveServerPlanAmountZmw(input.plan);
  if (amount === null) {
    errors.push('Select either Monthly (K50 ZMW) or Yearly (K500 ZMW) membership.');
  }

  const validChannels: PaymentChannel[] = ['MTN', 'Airtel', 'Zamtel', 'Card'];
  const channel = validChannels.includes(input.channel as PaymentChannel)
    ? (input.channel as PaymentChannel)
    : null;
  if (!channel) {
    errors.push('Choose a valid payment channel (MTN, Airtel, Zamtel, or Card).');
  }

  const validProviders = new Set([
    'auto',
    'lenco',
    'flutterwave',
    'lipila',
    'mtn_momo',
    'sandbox',
  ]);
  if (input.provider && !validProviders.has(String(input.provider))) {
    errors.push('Unsupported payment gateway selected.');
  }

  let normalizedPhone = '';
  let e164Phone = '';
  if (channel && channel !== 'Card') {
    const phoneCheck = normalizeZambianPhone(input.phone || '');
    if (!phoneCheck.valid) {
      errors.push(phoneCheck.error || 'Valid Zambian mobile money number required.');
    } else {
      normalizedPhone = phoneCheck.local;
      e164Phone = phoneCheck.e164;
    }
  } else if (channel === 'Card') {
    const email = String(input.email || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push('Enter a valid email address for Card payment receipt and hosted checkout.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    amount,
    channel,
    normalizedPhone,
    e164Phone,
  };
}

export function getProviderLabel(provider: FreePaymentProviderId): string {
  switch (provider) {
    case 'lenco':
      return 'Lenco (Broadpay Zambia)';
    case 'flutterwave':
      return 'Flutterwave v3';
    case 'lipila':
      return 'Lipila (Limopay Zambia)';
    case 'mtn_momo':
      return 'MTN MoMo Open API';
    default:
      return 'Zero-Cost Portal Sandbox Gateway';
  }
}
