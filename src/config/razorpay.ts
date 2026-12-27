import Razorpay from 'razorpay';
import { env } from './env';
import { AppError } from '../shared/errors/AppError';

/** Throws when the keys are missing, so a payment is never checked against a default secret. */
export function razorpayConfig() {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret } = env;
  if (!keyId || !keySecret)
    throw new AppError(503, 'Online payment is not available', 'PAYMENT_NOT_CONFIGURED');
  return { keyId, keySecret, client: new Razorpay({ key_id: keyId, key_secret: keySecret }) };
}
