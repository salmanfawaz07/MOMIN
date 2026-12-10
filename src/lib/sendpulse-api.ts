export type SendPulseConfiguration = {
  apiUser: string;
  apiSecret: string;
  fromEmail: string;
  fromName: string;
};

export type TransactionalEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: { email: string; name?: string };
};

type SendPulseEnvironment = Record<string, string | undefined>;

const SENDPULSE_CONFIGURATION_KEYS = [
  'SENDPULSE_API_USER',
  'SENDPULSE_API_SECRET',
  'SENDPULSE_FROM_EMAIL',
  'SENDPULSE_FROM_NAME',
] as const;

export function missingSendPulseConfiguration(environment: SendPulseEnvironment) {
  return SENDPULSE_CONFIGURATION_KEYS.filter((name) => !environment[name]?.trim());
}

function configuredValue(environment: SendPulseEnvironment, name: (typeof SENDPULSE_CONFIGURATION_KEYS)[number]) {
  const value = environment[name]?.trim();
  if (!value) throw new Error(`Missing server configuration: ${name}.`);
  return value;
}

export function readSendPulseConfiguration(environment: SendPulseEnvironment): SendPulseConfiguration {
  const missing = missingSendPulseConfiguration(environment);
  if (missing.length) throw new Error(`Missing server configuration: ${missing.join(', ')}.`);
  return {
    apiUser: configuredValue(environment, 'SENDPULSE_API_USER'),
    apiSecret: configuredValue(environment, 'SENDPULSE_API_SECRET'),
    fromEmail: configuredValue(environment, 'SENDPULSE_FROM_EMAIL'),
    fromName: configuredValue(environment, 'SENDPULSE_FROM_NAME'),
  };
}

async function responseJson(response: Response, stage: string): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    throw new Error(`SendPulse ${stage} returned an invalid response`);
  }
  throw new Error(`SendPulse ${stage} returned an invalid response`);
}

export async function sendSendPulseEmail(
  configuration: SendPulseConfiguration,
  message: TransactionalEmail,
  fetcher: typeof fetch = fetch,
) {
  const tokenResponse = await fetcher('https://api.sendpulse.com/oauth/access_token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: configuration.apiUser,
      client_secret: configuration.apiSecret,
    }),
    cache: 'no-store',
  });
  if (!tokenResponse.ok) throw new Error(`SendPulse authentication failed (${tokenResponse.status})`);
  const tokenBody = await responseJson(tokenResponse, 'authentication');
  if (typeof tokenBody.access_token !== 'string' || !tokenBody.access_token) {
    throw new Error('SendPulse authentication returned no access token');
  }

  const email: Record<string, unknown> = {
    subject: message.subject,
    from: { name: configuration.fromName, email: configuration.fromEmail },
    to: [{ email: message.to }],
    text: message.text,
    html: Buffer.from(message.html, 'utf8').toString('base64'),
  };
  if (message.replyTo) {
    email.reply_to = {
      name: message.replyTo.name ?? configuration.fromName,
      email: message.replyTo.email,
    };
  }

  const deliveryResponse = await fetcher('https://api.sendpulse.com/smtp/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${tokenBody.access_token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ email }),
    cache: 'no-store',
  });
  if (!deliveryResponse.ok) throw new Error(`SendPulse email request failed (${deliveryResponse.status})`);
  const deliveryBody = await responseJson(deliveryResponse, 'email request');
  if (deliveryBody.result !== true) throw new Error('SendPulse did not accept the email request');
}
