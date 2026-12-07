import crypto from 'node:crypto';

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY || 'novara_sandbox_paystack_secret';
const IS_LIVE = Boolean(process.env.PAYSTACK_SECRET_KEY);

export function verifyPaystackSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  if (!signatureHeader) return false;
  const expected = crypto.createHmac('sha512', PAYSTACK_SECRET).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signatureHeader, 'hex'));
  } catch {
    return false;
  }
}

export function signSandboxWebhook(payload: unknown): string {
  return crypto.createHmac('sha512', PAYSTACK_SECRET).update(JSON.stringify(payload)).digest('hex');
}

export async function initializeCheckout(params: {
  email: string;
  amountNgn: number;
  reference: string;
  callbackUrl?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ authorizationUrl: string; reference: string; mode: 'live' | 'sandbox' }> {
  if (IS_LIVE) {
    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: params.email,
        amount: Math.round(params.amountNgn * 100), // kobo
        reference: params.reference,
        ...(params.callbackUrl ? { callback_url: params.callbackUrl } : {}),
        metadata: params.metadata
      })
    });
    const json = (await res.json()) as { status: boolean; data?: { authorization_url: string; reference: string }; message?: string };
    if (!json.status || !json.data) {
      throw new Error(json.message || 'Paystack initialization failed');
    }
    return { authorizationUrl: json.data.authorization_url, reference: json.data.reference, mode: 'live' };
  }

  return {
    authorizationUrl: `https://checkout.paystack.com/sandbox/${params.reference}`,
    reference: params.reference,
    mode: 'sandbox'
  };
}

export async function verifyTransaction(reference: string): Promise<{
  verified: boolean;
  reference: string;
  amountNgn: number;
  channel: string;
  mode: 'live' | 'sandbox';
}> {
  if (IS_LIVE) {
    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` }
    });
    const json = (await res.json()) as {
      status: boolean;
      data?: { status?: string; amount?: number; channel?: string; reference?: string };
      message?: string;
    };
    if (!json.status || !json.data || json.data.status !== 'success') {
      throw new Error(json.message || 'Paystack payment not yet verified');
    }
    return {
      verified: true,
      reference: json.data.reference || reference,
      amountNgn: Math.round(Number(json.data.amount || 0) / 100),
      channel: json.data.channel || 'card',
      mode: 'live'
    };
  }

  return {
    verified: true,
    reference,
    amountNgn: 0,
    channel: 'card',
    mode: 'sandbox'
  };
}

export async function resolveBankAccount(params: {
  accountNumber: string;
  bankCode: string;
}): Promise<{ accountNumber: string; accountName: string; bankCode: string; verified: boolean }> {
  if (!/^\d{10}$/.test(params.accountNumber)) {
    throw new Error('Nigerian NUBAN account number must be 10 digits');
  }
  if (IS_LIVE) {
    const res = await fetch(
      `https://api.paystack.co/bank/resolve?account_number=${params.accountNumber}&bank_code=${params.bankCode}`,
      { headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` } }
    );
    const json = (await res.json()) as { status: boolean; data?: { account_name: string }; message?: string };
    if (!json.status || !json.data) throw new Error(json.message || 'Bank resolution failed');
    return { accountNumber: params.accountNumber, accountName: json.data.account_name, bankCode: params.bankCode, verified: true };
  }
  return {
    accountNumber: params.accountNumber,
    accountName: `VERIFIED ACCOUNT (${params.accountNumber.slice(-4)})`,
    bankCode: params.bankCode,
    verified: true
  };
}
