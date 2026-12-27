import { connectDatabase } from './config/database';
import { Order } from './models/Order.model';
import { adminService } from './modules/admin/admin.service';
import { ADMIN_NEXT_STATUS } from './shared/constants/orderStatuses';

/** Stands in for an admin screen: lists open orders, or moves one to its next status. See README. */
async function main(orderNumber?: string) {
  await connectDatabase();
  if (orderNumber) {
    const order = await Order.findOne({ orderNumber }).orFail(new Error('No such order'));
    const next = ADMIN_NEXT_STATUS[order.status];
    if (!next) throw new Error(`${orderNumber} is ${order.status}, so there is no next step`);
    const { status } = await adminService.updateOrderStatus(order.id, { status: next });
    return console.log(`${orderNumber}: ${order.status} → ${status}`);
  }
  const open = await Order.find({ status: { $nin: ['pending', 'delivered'] } }).sort({ createdAt: 1 });
  if (!open.length) console.log('No open orders');
  for (const o of open) {
    const items = o.items.map((i) => `${i.quantity} × ${i.name} ${i.label}`).join(', ');
    console.log(`${o.orderNumber}  ${o.status}  ₹${o.total / 100} ${o.paymentMethod}  ${items}`);
    console.log(`  ${o.address.recipientName}, ${o.address.phone}, ${o.address.addressLine1}, ${o.address.city} ${o.address.pincode}`);
  }
}
main(process.argv[2]).then(
  () => process.exit(0),
  (e) => {
    console.error(e.message);
    process.exit(1);
  },
);
