import { Schema, model } from 'mongoose';

/** Item photos added in the admin app. Kept here because the host's own disk is wiped on restart. */
const PhotoSchema = new Schema({
  data: { type: Buffer, required: true },
  type: { type: String, required: true },
});
export const Photo = model('Photo', PhotoSchema);
