const DAY = 24 * 60 * 60 * 1000;
const IST = 5.5 * 60 * 60 * 1000;

/** The next Sunday in India, at noon. An order placed on a Sunday goes out the Sunday after. */
export function nextDeliveryDate(now = Date.now()) {
  const today = new Date(now + IST);
  const midnight = Math.floor(today.getTime() / DAY) * DAY;
  return new Date(midnight + (7 - today.getUTCDay()) * DAY + DAY / 2 - IST);
}
