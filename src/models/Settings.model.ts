import { Schema, model } from 'mongoose';
import { paise } from './fields';

const SETTINGS_ID = 'store';
const SettingsSchema = new Schema(
  {
    _id: { type: String, default: SETTINGS_ID },
    deliveryFee: { ...paise, default: 5000 },
    freeDeliveryAbove: { ...paise, default: 50000 },
    minOrderValue: { ...paise, default: 0 },
    serviceablePincodes: [String],
    codEnabled: { type: Boolean, default: true },
    codMaxOrderValue: paise,
    isAcceptingOrders: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const Settings = model('Settings', SettingsSchema);

/** The fixed _id keeps this to one document. It is created with defaults on first use. */
export const updateSettings = (changes: Record<string, unknown> = {}) =>
  Settings.findByIdAndUpdate(SETTINGS_ID, changes, {
    new: true,
    upsert: true,
    runValidators: true,
  });
export const getSettings = () => updateSettings();

export const isServiceable = (settings: { serviceablePincodes: string[] }, pincode: string) =>
  !settings.serviceablePincodes.length || settings.serviceablePincodes.includes(pincode);
