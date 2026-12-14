# MDR Masalas

Responsive React + TypeScript + Vite storefront concept and admin preview for MDR Ready-to-Cook products.

## Start locally

1. Install Node.js 20 or later and the Firebase CLI.
2. Run `npm install` and `npm run dev` for the web app. Run `npm --prefix functions install` to prepare the backend functions.
3. Register a Firebase **Web App** in the existing project and copy its exact web config into `.env.local` (copy `.env.example` first). Fill in `authDomain`, `appId`, and the App Check reCAPTCHA Enterprise site key. The Android app ID is not valid for this web app.
4. Enable Email/Password in Firebase Authentication, configure reCAPTCHA Enterprise App Check, create Firestore and Storage, then run `firebase deploy` from the project root to deploy rules, functions, and Hosting.
5. Create a customer account, then assign roles from an authorized admin workstation using Application Default Credentials: `node scripts/set-role.cjs <email> admin` or `deliveryPartner` (run from `functions/`). Never add a service account key to this repository or client app.

The supplied Firebase details identify the project and Android app only. The web auth domain and web app ID were not supplied, so Firebase stays disabled until those values are entered. No service account credentials belong in this frontend.

## Current implementation

- Brand colors, typography, responsive storefront, product category filters, product detail views, pincode input, cart drawer, and admin workspace at `/admin`.
- Sixteen editable catalog seed records in `src/data.ts`. Prices, weights, and packaging image URLs are intentionally blank placeholders until official business data is supplied.
- Customer routes: `/cart`, `/checkout`, `/account`, `/orders`, and `/orders/:id` for order tracking. `/delivery-partner` is role-gated when Firebase is connected.
- Products, cart, delivery areas, profile preview, and demo orders persist in browser local storage on this device. Clear the matching `mdr-*` keys to reset the local preview.
- Admin product creation/editing, image URL editing/upload, categories overview, delivery-area setup, order status management, store settings, and dashboard metrics work in local preview mode.
- Firebase Auth supports customer registration/sign-in. Firestore live reads cover products, service areas, public settings, and signed-in orders. Admin product/delivery/settings writes are role-gated. Firebase Storage accepts product image uploads.
- Callable backend functions create orders from Firestore prices and inventory, check serviceability/minimum order values, and manage allowed cancellation and delivery status changes. App Check is enforced on callable functions.
- Firestore and Storage rule templates are under `firebase/`. Before deployment, review and deploy rules, create the first admin role through a trusted Admin SDK process, and configure Firebase Auth providers. Never grant admin by client-side registration.
- Local preview checkout creates demo Cash on Delivery orders. Connected checkout creates COD orders only after an admin enables COD in Settings and configures products and delivery areas. Online card/UPI payment, coupon rules, notifications, delivery slot scheduling, partner assignment, and analytics are not implemented.

The supplied images showed the palette and an admin dashboard preview. Product package images were not present in the workspace, so the storefront uses clearly illustrative package placeholders that admins can replace with official image URLs.
