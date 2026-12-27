/** A whole number of paise. Rupee decimals are rejected. */
export const paise = {
  type: Number,
  min: 0,
  validate: {
    validator: (v: number | null) => v == null || Number.isInteger(v),
    message: '{PATH} must be a whole number of paise',
  },
};
