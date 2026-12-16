# Glimmer Tree storefront

A responsive single-product storefront with selectable bundles, per-unit lens options, a persistent cart, cents-based pricing, promo codes, checkout validation, demo payment outcomes, idempotency protection, order records, and a webhook placeholder.

## Run locally
1. Install Node.js 18+.
2. Open this folder in VS Code / terminal.
3. Run `npm install`
4. Run `npm start`
5. Visit http://localhost:3000

## Demo checkout
Add a bundle, open the bag, optionally apply `HOLIDAY10` (10% off, $50 minimum) or `TREE5` ($5 off, $30 minimum), then continue to checkout. Demo mode is enabled by default. Choose success, declined, or validation error to test the flow. No card number or CVV is collected.

## Architecture
- `public/index.html`: semantic storefront markup, cart drawer and checkout/receipt views.
- `public/styles.css`: mobile-first responsive styling.
- `public/app.js`: bundle selector, lens metadata, cart/localStorage, promo calculations, gallery, reviews, FAQ, checkout client.
- `server.js`: authoritative catalog and price recalculation, address/email validation, promo validation, idempotency key, order state, demo outcomes and webhook placeholder.

## Pricing rules
All prices are integer cents. Bundle prices are $34.99 / $62.98 / $86.07, compared with $49 / $98 / $147. Bundle savings are calculated from compare-at minus bundle price. Shipping is currently free and tax is zero as a demo placeholder; configure your tax and shipping rules before selling. Promo codes are applied server-side after validation. The browser displays an estimate but the server recalculates from the catalog.

## Real payment integration — required before launch
The demo flow marks a successful demo checkout as `PAID`; it does not collect money. For production, replace the live placeholder with Stripe PaymentIntents or PayPal Orders:
1. Create the provider payment/order on the server using the server-calculated total.
2. Return only the provider client secret / approval URL needed by the provider's hosted or tokenized UI.
3. Collect card details only inside the provider's secure hosted fields / SDK. Never send PAN/CVV to this app server or store them.
4. Verify provider webhook signatures on `/api/webhooks/payment-confirmation`.
5. Move orders through `PENDING_PAYMENT`, `PAID`, `FAILED`, `CANCELLED`, `REFUNDED` only after trusted provider events.
6. Persist orders and idempotency keys in a database (the included in-memory maps reset when the server restarts). Use a unique database constraint on idempotency keys.

The included endpoint intentionally does not pretend that a live payment provider is connected. Do not enable live selling until a provider, webhook signature verification, database persistence, tax, privacy, shipping and refund policies are configured.
