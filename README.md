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

Base URL: `http://localhost:3000/api`
