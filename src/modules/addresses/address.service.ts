import { Address } from '../../models/Address.model';
import { User } from '../../models/User.model';
import { getSettings, isServiceable } from '../../models/Settings.model';
import { NotFoundError } from '../../shared/errors/NotFoundError';
import { ValidationError } from '../../shared/errors/ValidationError';

async function assertServiceable(pincode?: string) {
  if (pincode && !isServiceable(await getSettings(), pincode))
    throw new ValidationError(`We don't deliver to ${pincode} yet`);
}
/** An address saved without a phone number gets the customer's own. */
const phoneFor = async (userId: string, phone?: string) =>
  phone?.trim() || (await User.findById(userId))?.phone;
const clearDefault = (userId: string) => Address.updateMany({ userId }, { isDefault: false });

export const addressService = {
  list: (userId: string) => Address.find({ userId }),
  async create(userId: string, body: any) {
    await assertServiceable(body.pincode);
    const address = new Address({
      ...body,
      phone: await phoneFor(userId, body.phone),
      userId,
    });
    await address.validate();
    if (address.isDefault) await clearDefault(userId);
    return address.save();
  },
  get: (userId: string, id: string) => Address.findOne({ _id: id, userId }),
  async update(userId: string, id: string, { userId: _, ...body }: any) {
    await assertServiceable(body.pincode);
    const address = await Address.findOne({ _id: id, userId });
    if (!address) throw new NotFoundError('Address not found');
    if (body.phone !== undefined) body.phone = await phoneFor(userId, body.phone);
    address.set(body);
    await address.validate();
    if (body.isDefault) await clearDefault(userId);
    // The clear above may have unset this address, so write the flag explicitly.
    if (body.isDefault) address.markModified('isDefault');
    return address.save();
  },
  remove: (userId: string, id: string) => Address.deleteOne({ _id: id, userId }),
  async setDefault(userId: string, id: string) {
    const address = await Address.findOne({ _id: id, userId });
    if (!address) throw new NotFoundError('Address not found');
    await clearDefault(userId);
    return Address.findByIdAndUpdate(id, { isDefault: true }, { new: true });
  },
};
