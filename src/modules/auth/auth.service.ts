import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { User } from '../../models/User.model';
import { OTP } from '../../models/OTP.model';
import { RefreshToken } from '../../models/RefreshToken.model';
import { AppError } from '../../shared/errors/AppError';
import { UnauthorizedError } from '../../shared/errors/UnauthorizedError';
import { ValidationError } from '../../shared/errors/ValidationError';
import { hashToken } from '../../shared/utils/hashToken';

const MAX_OTP_ATTEMPTS = 5;
const TEST_SESSION = 'test';

/** The fixed code for a phone that gets no SMS: a listed tester, or anyone in local development without SMS. */
function testOtpFor(phone: string) {
  if (env.TEST_PHONES.includes(phone)) return env.TEST_OTP;
  if (env.NODE_ENV !== 'production' && !env.TWO_FACTOR_API_KEY) return '123456';
  return undefined;
}

async function tokens(user: any) {
  const accessToken = jwt.sign({ id: user._id.toString(), role: 'user' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as any,
  });
  const refreshToken = jwt.sign({ id: user._id.toString(), role: 'user' }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as any,
    jwtid: crypto.randomUUID(),
  });
  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });
  return { accessToken, refreshToken };
}
export const authService = {
  async sendOtp(phone: string, type?: 'login' | 'signup') {
    if (type === 'login') {
      const user = await User.findOne({ phone });
      if (!user) {
        throw new ValidationError('User does not exist. Please sign up first.');
      }
    } else if (type === 'signup') {
      const user = await User.findOne({ phone });
      if (user) {
        throw new ValidationError('Phone number already registered. Please log in.');
      }
    }

    if (testOtpFor(phone)) {
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      await OTP.create({ phone, sessionId: TEST_SESSION, expiresAt });
      return { expiresIn: 300 };
    }

    if (!env.TWO_FACTOR_API_KEY)
      throw new AppError(503, 'Sign-in is open to testers only for now', 'SMS_NOT_CONFIGURED');

    const templatePart = env.TWO_FACTOR_TEMPLATE ? `/${env.TWO_FACTOR_TEMPLATE}` : '';
    const cleanedPhone = phone.replace(/\D/g, '');
    const url = `https://2factor.in/API/V1/${env.TWO_FACTOR_API_KEY}/SMS/${cleanedPhone}/AUTOGEN${templatePart}`;

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to send OTP via 2Factor API: Status ${res.status}`);
    }

    const data: any = await res.json();
    if (data.Status !== 'Success') {
      throw new Error(`2Factor API Error: ${data.Details || 'Unknown error'}`);
    }

    const sessionId = data.Details;
    await OTP.create({ phone, sessionId, expiresAt: new Date(Date.now() + 5 * 60 * 1000) });
    return { expiresIn: 300 };
  },
  async verifyOtp(phone: string, otp: string) {
    const rec = await OTP.findOne({ phone, isUsed: false, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 });
    // Counting the try in the same step as the check stops parallel guesses.
    const counted =
      rec &&
      (await OTP.updateOne(
        { _id: rec._id, attempts: { $lt: MAX_OTP_ATTEMPTS } },
        { $inc: { attempts: 1 } },
      ));
    if (!rec || !counted?.modifiedCount) throw new ValidationError('Invalid or expired OTP');

    if (rec.sessionId === TEST_SESSION) {
      if (otp !== testOtpFor(phone)) throw new ValidationError('Invalid or expired OTP');
    } else {
      if (!env.TWO_FACTOR_API_KEY) {
        throw new Error('TWO_FACTOR_API_KEY is not configured');
      }

      const url = `https://2factor.in/API/V1/${env.TWO_FACTOR_API_KEY}/SMS/VERIFY/${rec.sessionId}/${otp}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Failed to verify OTP via 2Factor API: Status ${res.status}`);
      }

      const data: any = await res.json();
      if (data.Status !== 'Success' || data.Details !== 'OTP Matched') {
        throw new ValidationError(data.Details || 'Invalid or expired OTP');
      }
    }

    rec.isUsed = true;
    await rec.save();
    let user = await User.findOne({ phone });
    const isNewUser = !user;
    if (!user) user = await User.create({ phone });
    if (!user.isActive) throw new AppError(403, 'This account is blocked', 'BLOCKED');
    return { ...(await tokens(user)), user: { ...user.toObject(), isNewUser } };
  },
  async refresh(refreshToken: string) {
    const saved = await RefreshToken.findOneAndUpdate(
      { tokenHash: hashToken(refreshToken), revokedAt: null, expiresAt: { $gt: new Date() } },
      { revokedAt: new Date() },
    );
    const user = saved && (await User.findOne({ _id: saved.userId, isActive: true }));
    if (!user) throw new UnauthorizedError('Invalid refresh token');
    return tokens(user);
  },
  async logout(refreshToken: string) {
    await RefreshToken.updateOne(
      { tokenHash: hashToken(refreshToken) },
      { revokedAt: new Date() },
    );
    return true;
  },
};
