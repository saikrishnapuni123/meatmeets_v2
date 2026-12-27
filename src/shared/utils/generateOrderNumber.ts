import crypto from 'crypto';
/** For example `MM-20261227-482913`, using the date in India. */
export function generateOrderNumber() {
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return `MM-${date.replace(/-/g, '')}-${crypto.randomInt(100000, 1000000)}`;
}
