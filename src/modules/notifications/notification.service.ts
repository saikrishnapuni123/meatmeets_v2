import { Notification } from '../../models/Notification.model';
import { pagination } from '../../shared/utils/pagination';
export const notificationService = {
  async list(userId: string, q: any) {
    const { page, limit, skip } = pagination(q.page, q.limit);
    const filter: any = { userId };
    if (q.isRead !== undefined) filter.readAt = q.isRead === 'true' ? { $ne: null } : null;
    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
    const total = await Notification.countDocuments(filter);
    return { notifications, meta: { page, limit, total } };
  },
  read: (userId: string, id: string) =>
    Notification.findOneAndUpdate(
      { _id: id, userId },
      { readAt: new Date() },
      { new: true },
    ),
  readAll: (userId: string) =>
    Notification.updateMany({ userId, readAt: null }, { readAt: new Date() }),
  remove: (userId: string, id: string) => Notification.deleteOne({ _id: id, userId }),
};
