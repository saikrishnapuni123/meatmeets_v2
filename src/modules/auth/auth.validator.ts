import { z } from 'zod';
const phone = z.string().regex(/^\+[1-9]\d{9,14}$/, 'Use the format +919876543210');
export const sendOtpSchema = z.object({ body: z.object({ phone }) });
export const verifyOtpSchema = z.object({ body: z.object({ phone, otp: z.string().length(6) }) });
