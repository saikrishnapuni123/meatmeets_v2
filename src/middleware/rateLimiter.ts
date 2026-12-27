import rateLimit from 'express-rate-limit';
const message = {
  success: false,
  error: { code: 'TOO_MANY_REQUESTS', message: 'Too many tries. Please wait a few minutes.' },
};
// Counted per IP. Phones on one Wi-Fi or mobile network often share an IP.
export const otpLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message });
/** Counts only failed admin sign-ins, to stop password guessing. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  message,
});
export const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 300, message });
