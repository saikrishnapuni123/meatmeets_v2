import mongoose from 'mongoose';
import { Address } from '../../models/Address.model';
import { Cart } from '../../models/Cart.model';
import { Notification } from '../../models/Notification.model';
import { OTP } from '../../models/OTP.model';
import { Order } from '../../models/Order.model';
import { RefreshToken } from '../../models/RefreshToken.model';
import { User } from '../../models/User.model';
import { ValidationError } from '../../shared/errors/ValidationError';
export const userService = {
  me: (id: string) => User.findById(id),
  update: (id: string, { name, email, avatar }: any) =>
    User.findByIdAndUpdate(id, { name, email, avatar }, { new: true }),
  /** Deletes everything personal. Past orders stay for the shop's accounts, without who or where. */
  remove: (id: string) =>
    mongoose.connection.transaction(async (session) => {
      const open = { userId: id, status: { $in: ['confirmed', 'packed', 'out_for_delivery'] } };
      if (await Order.exists(open).session(session))
        throw new ValidationError(
          'You have an order on the way. You can delete your account after it is delivered.',
        );
      const user = await User.findByIdAndDelete(id, { session });
      await Address.deleteMany({ userId: id }, { session });
      await Cart.deleteMany({ userId: id }, { session });
      await Notification.deleteMany({ userId: id }, { session });
      await RefreshToken.deleteMany({ userId: id }, { session });
      if (user) await OTP.deleteMany({ phone: user.phone }, { session });
      const personal = ['recipientName', 'phone', 'addressLine1', 'addressLine2', 'landmark', 'latitude', 'longitude'];
      await Order.updateMany(
        { userId: id },
        { $unset: { notes: 1, ...Object.fromEntries(personal.map((f) => [`address.${f}`, 1])) } },
        { session },
      );
    }),
  fcm: (id: string, fcmToken: string) =>
    User.findByIdAndUpdate(id, { $addToSet: { fcmTokens: fcmToken } }, { new: true }),
};
