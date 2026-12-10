import 'server-only';
import { readSendPulseConfiguration, sendSendPulseEmail, type TransactionalEmail } from '@/lib/sendpulse-api';

export async function sendTransactionalEmail(message: TransactionalEmail) {
  const configuration = readSendPulseConfiguration(process.env);
  await sendSendPulseEmail(configuration, message);
}
