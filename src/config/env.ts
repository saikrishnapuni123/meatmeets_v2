import dotenv from 'dotenv';
import { z } from 'zod';
dotenv.config();
const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(3000),
  /** How many proxies the host puts in front of the API. Rate limits need it to see each customer's own IP. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  MONGO_URI: z.string(),
  JWT_ACCESS_SECRET: z.string(),
  JWT_REFRESH_SECRET: z.string(),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  AWS_REGION: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_S3_BUCKET: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  TWO_FACTOR_API_KEY: z.string().optional(),
  TWO_FACTOR_TEMPLATE: z.string().optional(),
  /** Until SMS works: these phones (comma separated) sign in with TEST_OTP and get no SMS. */
  TEST_PHONES: z
    .string()
    .default('')
    .transform((s) => s.split(',').map((p) => p.trim()).filter(Boolean))
    .pipe(z.array(z.string().regex(/^\+[1-9]\d{9,14}$/, 'Use the format +919876543210'))),
  TEST_OTP: z.string().regex(/^(\d{6})?$/, 'Use 6 digits').default(''),
}).superRefine((e, ctx) => {
  const fail = (path: string, message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
  if (e.TEST_PHONES.length && !e.TEST_OTP) fail('TEST_OTP', 'Needed when TEST_PHONES is set');
  if (e.NODE_ENV !== 'production') return;
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const)
    if (e[key].length < 32) fail(key, 'Use a random value of 32 characters or more');
  if (e.JWT_ACCESS_SECRET === e.JWT_REFRESH_SECRET)
    fail('JWT_REFRESH_SECRET', 'Must differ from JWT_ACCESS_SECRET');
});
export const env = schema.parse(process.env);
