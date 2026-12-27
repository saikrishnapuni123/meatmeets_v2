# MeatMeets API

TypeScript Express backend using MongoDB, phone OTP sign-in, cart, orders, payments, coupons, notifications, and admin APIs.

## Run

```bash
npm install
cp .env.example .env
npm run dev
```

Orders use transactions, so MongoDB must be Atlas or a replica set. Give MeatMeets its own database name in `MONGO_URI`, not one that another app uses. The schema is in [docs/DATABASE.md](docs/DATABASE.md).

`npm test` runs against a separate `meatmeets_test` database on the same server, and empties it.

`npm run orders` lists open orders. `npm run orders -- <order number>` moves one to its next status. Both use the database in `MONGO_URI`.

`npm run admin -- <email>` creates an admin login, or changes its password. It asks for the password.

`npm run seed` adds the starting products and coupon. Don't run it on a live shop: it resets their prices and stock.

## Deploy

Use the `Dockerfile`, and set these on the host:

| Variable | Value |
| --- | --- |
| `MONGO_URI` | The Atlas address, ending in `/meatmeets`. Atlas must also allow the host's IP addresses. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two different random values of 32 characters or more. The server won't start in production without them. |
| `TRUST_PROXY` | How many proxies the host puts in front of the API, usually `1`. |
| `TEST_PHONES`, `TEST_OTP` | The testers' phones and their private 6-digit code. Remove both once SMS works. |
| `TWO_FACTOR_API_KEY` | Leave empty until SMS is approved. Until then only `TEST_PHONES` can sign in. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Leave empty until Razorpay is approved. Cash on delivery works without them. |

The health check is `GET /`.

Base URL: `http://localhost:3000/api`
