import { User } from '../../models/User.model';
export const userService = {
  me: (id: string) => User.findById(id),
  update: (id: string, { name, email, avatar }: any) =>
    User.findByIdAndUpdate(id, { name, email, avatar }, { new: true }),
  fcm: (id: string, fcmToken: string) =>
    User.findByIdAndUpdate(id, { $addToSet: { fcmTokens: fcmToken } }, { new: true }),
};
