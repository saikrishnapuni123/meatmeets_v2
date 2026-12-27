# MeatMeets database schema (v1)

MongoDB (Atlas), accessed through Mongoose. The models in `src/models` follow this schema.

## Scope decisions

| Decision | Choice |
|---|---|
| Stores | One store, one stock count per product size (variant) |
| Payment | Cash on delivery and online (Razorpay) |
| Sign-in | Phone OTP only (no Google, no passwords) |
| Delivery | Store staff deliver; an admin updates order status by hand. No rider tracking. |
| Not in v1 | Order cancellation, refunds, wishlist, ratings/reviews, delivery slots, multiple stores, live tracking |

## Conventions

- **Money** is an integer in **paise** (₹600 = `60000`). Never store rupee decimals.
- **Weight** is an integer in **grams**.
- Every collection has `createdAt` / `updatedAt` (Mongoose `timestamps`) unless noted.
- Anything copied onto an order (address, product name, price) is a **snapshot**: it must not change when the source changes later.
- Prices and discounts are **always recomputed on the server** from current products and coupons. The cart never stores a price.

## Collections

14 collections. Removed from the old code: `inventories` (stock moves onto product variants) and `orderitems` (items are embedded in the order).

### users
| Field | Type | Notes |
|---|---|---|
| phone | string | required, unique. E.164, e.g. `+919876543210` |
| name | string | max 100 |
| email | string | optional, profile only (not used to sign in) |
| avatar | string | image URL |
| isActive | boolean | default true. An admin can block a user. |
| fcmTokens | string[] | push tokens, one per device |

Removed: `googleId`, `isVerified` (an OTP sign-in always verifies the phone), `defaultAddressId` (duplicated `addresses.isDefault`).

### otps
| Field | Type | Notes |
|---|---|---|
| phone | string | required |
| sessionId | string | 2Factor session ID, or `mock-…` in development |
| attempts | number | default 0. Reject after 5 wrong tries. |
| isUsed | boolean | default false |
| expiresAt | date | TTL index: MongoDB deletes the document at this time |

Index: `{ phone: 1, createdAt: -1 }`. No `updatedAt`.

### refreshtokens
| Field | Type | Notes |
|---|---|---|
| userId | ObjectId → users | required |
| tokenHash | string | unique. SHA-256 of the token; the raw token is never stored. |
| deviceInfo | string | |
| revokedAt | date | set on logout or when the token is replaced |
| expiresAt | date | TTL index |

The token is **rotated** on every refresh: the old one is revoked and a new one issued.

### addresses
| Field | Type | Notes |
|---|---|---|
| userId | ObjectId → users | required |
| label | `Home` \| `Work` \| `Other` | default `Home` |
| recipientName | string | required |
| phone | string | required |
| addressLine1 | string | required (renamed from `line1` to match the app) |
| addressLine2 | string | |
| landmark | string | |
| city, state | string | required |
| pincode | string | required, 6 digits, must be in `settings.serviceablePincodes` |
| latitude, longitude | number | optional |
| isDefault | boolean | at most one per user |

Index: `{ userId: 1 }`.

### categories
| Field | Type | Notes |
|---|---|---|
| name | string | required, unique |
| slug | string | required, unique |
| description, image | string | |
| sortOrder | number | default 0 |
| isActive | boolean | default true |

### products
| Field | Type | Notes |
|---|---|---|
| categoryId | ObjectId → categories | required |
| name | string | required |
| slug | string | required, unique |
| description | string | |
| images | string[] | first image is the main one |
| badge | string | optional label, e.g. `Tender Cut` |
| variants | Variant[] | at least one (renamed from `weightVariants`) |
| nutritionalInfo | { calories, protein, fat, carbohydrates } | per 100 g |
| tags | string[] | used by search |
| isFeatured | boolean | default false |
| isActive | boolean | default true. Products are hidden, never deleted. |

**Variant** (embedded, one per pack size):

| Field | Type | Notes |
|---|---|---|
| sku | string | required, unique across all products |
| label | string | e.g. `500g` |
| weightGrams | number | required |
| price | number | paise, required |
| compareAtPrice | number | paise, optional "was" price |
| stockQty | number | min 0. Reduced when an order is confirmed. Product edits must not overwrite it. |
| isAvailable | boolean | default true. Lets the admin pause one size. |

Indexes: `{ 'variants.sku': 1 }` unique, `{ categoryId: 1, isActive: 1 }`, text index on `name`, `description`, `tags`.

Removed: `freshnessTags` (merged into `tags`), `metaTitle`, `metaDescription` (web SEO; not used by the app).

### carts
| Field | Type | Notes |
|---|---|---|
| userId | ObjectId → users | unique |
| items | { productId, sku, quantity }[] | quantity 1–20. No name or price is stored. |
| couponCode | string | optional. The discount is recomputed every time the cart is read. |

### coupons
| Field | Type | Notes |
|---|---|---|
| code | string | required, unique, uppercase |
| description | string | |
| type | `percentage` \| `fixed` | required |
| value | number | percent (1–100) or paise |
| minOrderValue | number | paise, default 0 |
| maxDiscount | number | paise, caps percentage coupons |
| usageLimit | number | total uses allowed; empty = unlimited |
| usedCount | number | default 0. Increased when an order is confirmed. |
| perUserLimit | number | default 1. Checked by counting the user's orders with this code, except `pending` ones. |
| firstOrderOnly | boolean | default false |
| startsAt, expiresAt | date | |
| isActive | boolean | default true |

Removed: `applicableProductIds`, `applicableCategoryIds` (all coupons apply to the whole cart in v1).

### orders
| Field | Type | Notes |
|---|---|---|
| orderNumber | string | unique, human-readable, e.g. `MM-20261227-482913` |
| userId | ObjectId → users | required |
| items | OrderItem[] | embedded snapshot (see below) |
| address | AddressSnapshot | embedded copy of the address at checkout |
| subtotal | number | paise |
| deliveryFee | number | paise |
| couponCode | string | |
| discount | number | paise |
| total | number | paise = subtotal + deliveryFee − discount. The discount never exceeds the subtotal. |
| paymentMethod | `cod` \| `online` | required |
| paymentStatus | `pending` \| `paid` | |
| status | see the status flow below | |
| statusHistory | { status, note, at, by }[] | `by` is the admin's ID, or empty for system changes |
| notes | string | customer's delivery note |
| deliveredAt | date | |

**OrderItem**: `productId`, `sku`, `name`, `image`, `label`, `weightGrams`, `unitPrice`, `quantity`, `lineTotal`.

**AddressSnapshot**: `recipientName`, `phone`, `addressLine1`, `addressLine2`, `landmark`, `city`, `state`, `pincode`, `latitude`, `longitude`.

Indexes: `{ userId: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }`, `{ orderNumber: 1 }` unique.

**Status flow**

```
pending ──> confirmed ──> packed ──> out_for_delivery ──> delivered
```

- The server moves an order from `pending` to `confirmed`. An admin makes every later move.
- A COD order's `paymentStatus` becomes `paid` when the admin marks it `delivered`.
- `processing` is dropped: it overlapped with `packed`. The app's status stepper needs updating to match.

### payments
One document per Razorpay checkout attempt. COD orders have no payment document.

| Field | Type | Notes |
|---|---|---|
| orderId | ObjectId → orders | required |
| userId | ObjectId → users | required |
| razorpayOrderId | string | unique. Created by the server before checkout opens. |
| razorpayPaymentId | string | unique, sparse. Prevents recording one payment twice. |
| amount | number | paise; must equal `order.total` |
| currency | string | default `INR` |
| method | string | as reported by Razorpay: `upi`, `card`, … |
| status | `created` \| `paid` | |

Index: `{ orderId: 1 }`.

Removed: `razorpaySignature` (checked once, no need to keep) and the untyped `metadata`.

### notifications
| Field | Type | Notes |
|---|---|---|
| userId | ObjectId → users | required |
| type | `order_update` \| `promo` \| `system` | `delivery` merged into `order_update` |
| title | string | required |
| message | string | required (renamed from `body` to match the app) |
| imageUrl | string | |
| orderId | ObjectId → orders | optional, opens the order when tapped |
| readAt | date | empty = unread (replaces `isRead`) |

Index: `{ userId: 1, createdAt: -1 }`. TTL: deleted after 90 days.

### banners
Home screen carousel. `title`, `image`, `actionType` (`product` \| `category` \| `none`), `actionValue`, `sortOrder`, `isActive`, `startsAt`, `endsAt`. Removed `mobileImage` (the app is mobile only) and the `url` action type.

### adminusers
`email` (unique), `passwordHash` (bcrypt), `name`, `role` (`super_admin` \| `admin`), `isActive`, `lastLoginAt`. Removed the unused `permissions` list.

### settings (new, single document)
Store-wide values an admin can change without a code release.

| Field | Type | Notes |
|---|---|---|
| deliveryFee | number | paise. default ₹50 |
| freeDeliveryAbove | number | paise. default ₹500 |
| minOrderValue | number | paise |
| serviceablePincodes | string[] | addresses and orders outside these are refused. An empty list means every pincode is served. |
| codEnabled | boolean | |
| codMaxOrderValue | number | paise. COD is refused above this. |
| isAcceptingOrders | boolean | lets the admin pause the shop |

## Placing an order

1. Load the cart, the address, the current products and the settings.
2. Reject the order if the shop, pincode, stock, minimum value, COD or coupon rules above are not met.
3. Recompute the prices, delivery fee and discount on the server.
4. Create the order as `pending`.
5. Get the payment:
   - **COD:** nothing to do. Confirm the order now.
   - **Online:** create the Razorpay order and a `payments` document. After the customer pays, verify the signature, mark the payment and the order `paid`, then confirm the order.

**Confirming an order** runs in one MongoDB transaction, and only on a `pending` order:

1. Reduce each variant's `stockQty`, only if enough is left.
2. Increase the coupon's `usedCount`, if a coupon was used.
3. Set the order to `confirmed` and empty the cart.

A `pending` order holds no stock, so an abandoned payment needs no cleanup.

## Known gaps in v1

The store handles these cases by hand:

- The customer pays, but the app closes before the server verifies the payment. The order stays `pending`.
- The customer pays, but the last stock sold in the meantime. The order stays `pending` with `paymentStatus: paid`.
- The customer cancels, or refuses the delivery.
