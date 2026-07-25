import jwt from 'jsonwebtoken';
import { firebaseAdmin } from '../../config/firebase';
import { env } from '../../config/env';
import { User } from '../../models/User.model';
import { OTP } from '../../models/OTP.model';
import { RefreshToken } from '../../models/RefreshToken.model';

async function tokens(user: any) {
  const accessToken = jwt.sign({ id: user._id.toString(), role: 'user' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as any,
  });
  const refreshToken = jwt.sign({ id: user._id.toString(), role: 'user' }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as any,
  });
  await RefreshToken.create({
    userId: user._id,
    token: refreshToken,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });
  return { accessToken, refreshToken };
}
export const authService = {
  async sendOtp(phone: string, type?: 'login' | 'signup') {
    if (type === 'login') {
      const user = await User.findOne({ phone });
      if (!user) {
        throw new Error('User does not exist. Please sign up first.');
      }
    } else if (type === 'signup') {
      const user = await User.findOne({ phone });
      if (user) {
        throw new Error('Phone number already registered. Please log in.');
      }
    }

    if (process.env.NODE_ENV !== 'production' && !env.TWO_FACTOR_API_KEY) {
      const sessionId = `mock-session-${Math.random().toString(36).substring(2, 11)}`;
      await OTP.create({ phone, sessionId, expiresAt: new Date(Date.now() + 5 * 60 * 1000) });
      return { expiresIn: 300, testOtp: '123456' };
    }

    if (!env.TWO_FACTOR_API_KEY) {
      throw new Error('TWO_FACTOR_API_KEY is not configured');
    }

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
    if (!rec) throw new Error('Invalid or expired OTP');

    if (rec.sessionId.startsWith('mock-')) {
      console.log(`Accepted mock OTP: ${otp} for phone: ${phone}`);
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
        throw new Error(data.Details || 'Invalid or expired OTP');
      }
    }

    rec.isUsed = true;
    await rec.save();
    let user = await User.findOne({ phone });
    const isNewUser = !user;
    if (!user) user = await User.create({ phone, isVerified: true });
    return { ...(await tokens(user)), user: { ...user.toObject(), isNewUser } };
  },
  async googleLogin(input: any) {
    let email = input.email,
      name = input.name,
      avatar = input.avatar,
      googleId = input.googleId;
    if (input.idToken && firebaseAdmin.apps.length) {
      const decoded = await firebaseAdmin.auth().verifyIdToken(input.idToken);
      email = decoded.email;
      name = decoded.name;
      avatar = decoded.picture;
      googleId = decoded.uid;
    }
    if (!email || !googleId) throw new Error('Google email/googleId required');
    let user = await User.findOne({ $or: [{ email }, { googleId }] });
    const isNewUser = !user;
    if (!user) user = await User.create({ email, name, avatar, googleId, isVerified: true });
    return { ...(await tokens(user)), user: { ...user.toObject(), isNewUser } };
  },
  async refresh(refreshToken: string) {
    const saved = await RefreshToken.findOne({
      token: refreshToken,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    });
    if (!saved) throw new Error('Invalid refresh token');
    const accessToken = jwt.sign(
      { id: saved.userId.toString(), role: 'user' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: env.JWT_ACCESS_EXPIRES_IN as any },
    );
    return { accessToken, refreshToken };
  },
  async logout(refreshToken: string) {
    await RefreshToken.updateOne({ token: refreshToken }, { isRevoked: true });
    return true;
  },
};
