# University Canteen Pre-Ordering and Queue Management System
## Development Blueprint, Version 2.2 (Verified Build Baseline)

Status: Final for review. Supersedes Version 2.1. Track B functions were verified against PostgreSQL (Section 24). Open decisions are listed in Section 23 and must be approved before build.
Releases: R1 (MVP, all Must items) and R2 (Should and Could items, built after the pilot).

---

## 0. Document Control and Change Log

This version resolves the conflicts and gaps identified in the review of Version 1.0. Section 21 lists every change.

Summary of the main decisions:

| Decision | Resolution |
|---|---|
| Price changes | Only Admins change prices in R1. Staff price proposals with approval come in R2. Students see only approved prices. |
| Access control | Every staff action is checked against a permission code on the server, not only by role. |
| Stock and availability | Ingredient stock is the single source of truth. Available portions are calculated, not stored. |
| Cash payments | A payments table records every cash and card payment at the counter, linked to an order and to the staff member who recorded it. |
| Duplicate orders | Each checkout carries an idempotency key, and an identical cart in the same slot within 2 minutes is blocked. |
| Wait estimate | Based on stall throughput (prep capacity per 15 minutes) and the portions ahead in the queue. |
| Scope and timeline | R1 is 10 weeks. R2 is 4 weeks after the pilot. Admin features are assigned to R1 or R2 individually. |
| Delivery tracks | Track A is the university system (Spring Boot, MySQL, 10 weeks). Track B is the Namma Canteen hackathon demo (Supabase, one sprint). Track B requirements FR-H01 to FR-H20 cover all ten required functions (Section 25). Both share the same business rules. Section 8.5 explains the split. |
| Requirement IDs | Renumbered sequentially from FR-01 to FR-114. Hackathon-track requirements use FR-H01 to FR-H20. |

---

## 1. Overview

### 1.1 Problem Statement
University students spend long periods waiting in canteen queues, especially during peak hours. Canteen staff struggle to manage incoming orders, track availability, and keep pickups organised. Administrators lack a single view of operations, finances, and staff activity.

### 1.2 Solution
A web platform where students browse menus, pre-order for a chosen pickup slot, receive a unique token, and track their order live. Staff manage the live queue, stock, and counter payments. Administrators monitor all stalls, approve controlled changes, and review reports and reconciliation.

### 1.3 Measurable Objectives

Targets are proposed. They will be validated during the pilot in weeks 11 to 12.

| ID | Objective | Measure | Proposed target |
|---|---|---|---|
| O1 | Reduce counter waiting time | Median wait from arrival to collection for pre-ordered items, compared with a baseline measured in pilot week 0 | 50% reduction |
| O2 | Accurate wait estimates | Share of estimates within plus or minus 5 minutes of actual | At least 80% |
| O3 | No overselling | Concurrency test results | Zero oversold portions |
| O4 | Adoption | Share of peak-hour orders placed in advance | At least 30% by end of pilot |
| O5 | Less food waste | Wastage portions compared with pilot week 0 | 15% reduction |
| O6 | Ease of use | Students who place an order in a usability test without help | At least 90% |

### 1.4 Scope

**In scope, R1 (MVP)**
- Student, Staff, and Admin accounts with two-factor authentication for Admins
- Canteens, stalls, pickup slots, and closures
- Digital menu with dietary tags, allergens, availability, and admin-controlled prices
- Recipe-based inventory with automatic stock deduction
- Pre-ordering, cart, pickup slot selection, duplicate protection, and receipts
- Campus wallet with gateway top-ups, and counter payments recorded by staff
- Unique daily tokens, QR verification, and live order status
- Live staff queue, walk-in orders placed by staff, staff cancellations, and missed-pickup handling
- In-app notifications
- Admin dashboard, stall status board, cross-stall order search, permissions, price history, reconciliation, audit log, and settings
- Basic reports with CSV export
- Accessibility requirements (WCAG 2.1 AA)

**In scope, R2 (after pilot)**
- Staff price proposals with admin approval
- Staff-to-stall assignment, batch updates, prep batches, delayed-order alerts, and priority sorting
- Group orders and reorder
- Feedback summaries, complaints, and announcements
- Forecasting, forecast accuracy, wastage and peak-hour analysis, and PDF reports
- Day-end close-out, staff performance, CSV user import, and scheduled reports
- Push and email notifications and reminders

**Delivery tracks (version 2.1)**
- Track A (university system): this blueprint, Sections 1 to 20.
- Track B (Namma Canteen hackathon demo): Sections 3.15, 8.5, 9.5 and 17.4. Track B demonstrates the core flow and is not for live campus use.

**Out of scope (version 2.1)**
- Home delivery
- Native mobile apps (the web app is mobile-responsive)
- Integration with university ERP or student information systems
- Multi-currency payments
- Automatic supplier ordering
- Tax compliance beyond showing a configurable tax line on receipts
- Refunds to the original card or bank account (refunds go to the wallet or are recorded as cash refunds)
- Languages other than English in R1

---

## 2. Users, Roles, and Permissions

### 2.1 Roles

| Role | Who | Notes |
|---|---|---|
| Student | Students and teachers | Teachers use the student account. |
| Staff | Canteen staff | Actions are limited by permission codes (Section 2.2). Stall assignment is in R2. |
| Admin | System administrators | Requires two-factor authentication. Holds all permissions. |

### 2.2 Permission Codes

Every staff endpoint and screen action is checked against these codes on the server. The role only sets defaults.

| Code | Allows | Default for Staff | Release |
|---|---|---|---|
| ORDER_STATUS | Move orders through the status flow, and verify tokens | Yes | R1 |
| ORDER_ON_BEHALF | Place walk-in or help-desk orders for students | Yes | R1 |
| ORDER_CANCEL | Cancel an order with a reason | Yes | R1 |
| CASH_RECORD | Record cash and card payments at the counter | Yes | R1 |
| AVAILABILITY_TOGGLE | Mark an item sold out or available | Yes | R1 |
| MENU_EDIT | Edit item name, description, image, category, prep time | Yes | R1 |
| STOCK_EDIT | Record deliveries, adjustments, and wastage | Yes | R1 |
| PRICE_EDIT | Change prices directly | No (Admin only in R1) | R1 |
| PRICE_PROPOSE | Propose a price change for approval | Yes | R2 |
| PRICE_APPROVE | Approve or reject price proposals | No | R2 |
| REPORT_VIEW | View reports | Yes (own canteen) | R1 |
| FEEDBACK_VIEW | View ratings and comments | Yes | R1 |
| COMPLAINT_HANDLE | Work on complaints | No | R2 |
| DAY_CLOSE | Submit the day-end close-out | Yes | R2 |
| DAY_REVIEW | Review a day-end close-out | No | R2 |
| USER_MANAGE | Create, suspend, and offboard users | No | R1 |
| SETTINGS_EDIT | Change system settings | No | R1 |
| AUDIT_VIEW | View audit logs | No | R1 |

Rule: a permission can be granted or removed per user. Admins always hold every permission and cannot remove their own AUDIT_VIEW or USER_MANAGE.

---

## 3. Functional Requirements

Priority: M = Must, S = Should, C = Could. Release: R1 or R2.

### 3.1 Accounts and Security

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-01 | Users register with a university email address and verify it with a one-time code. | M | R1 |
| FR-02 | Users log in and log out securely. | M | R1 |
| FR-03 | Users reset a forgotten password by email. | M | R1 |
| FR-04 | Each account has one role: Student, Staff, or Admin. | M | R1 |
| FR-05 | Admins create, edit, suspend, and change the role of accounts. | M | R1 |
| FR-06 | Users update their profile and dietary preferences. | S | R1 |
| FR-07 | Sessions end after 30 minutes of inactivity. | M | R1 |
| FR-08 | An account is locked for 15 minutes after 5 failed login attempts. | M | R1 |
| FR-09 | Admin accounts require two-factor authentication (time-based one-time code). | M | R1 |
| FR-10 | Admins suspend a staff account at once. A suspended account cannot log in, and its active sessions end. | M | R1 |
| FR-11 | Admins offboard a staff account. Access is removed, and its history stays linked for audit. | M | R1 |
| FR-12 | Admins import students and staff from a CSV file, with validation and a summary of successes and errors. | S | R2 |

### 3.2 Canteens, Stalls, and Pickup Slots

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-13 | Admins create canteens with name, location, operating hours, and a daily token limit (default 900). | M | R1 |
| FR-14 | Admins create stalls within a canteen, with category and prep capacity per 15-minute period. | M | R1 |
| FR-15 | Admins create pickup slots for each canteen, with a time and a maximum number of portions. A maximum number of orders is optional. | M | R1 |
| FR-16 | Admins set canteen closures and special hours. Pre-orders are blocked during closures, and the reason is shown to students. | M | R1 |

### 3.3 Menu Management

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-17 | Staff with MENU_EDIT add and edit item details (name, description, image, category, prep minutes). Price is not included here. | M | R1 |
| FR-18 | Staff with AVAILABILITY_TOGGLE mark an item sold out or available. The change is immediate and logged. | M | R1 |
| FR-19 | Admins set and change item prices directly. Changes take effect for orders placed after the change. | M | R1 |
| FR-20 | Staff with PRICE_PROPOSE propose a price change. Only an approver with PRICE_APPROVE can apply it. Students never see a pending price. | S | R2 |
| FR-21 | Every price change, proposed, approved, rejected, or direct, is kept in price history with old value, new value, who made it, who approved it, and when. | M | R1 |
| FR-22 | Each item has a daily portion cap set by staff. | M | R1 |
| FR-23 | Each item has dietary tags (vegetarian, vegan, halal, Jain-friendly) and allergen labels (nuts, dairy, egg, gluten, seafood, and others). | M | R1 |
| FR-24 | Students filter the menu by dietary tags and exclude allergens. | M | R1 |

### 3.4 Inventory

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-25 | Staff with STOCK_EDIT add ingredients with unit, current stock, minimum threshold, and supplier. | M | R1 |
| FR-26 | Staff link each menu item to ingredients through a recipe (quantity per portion). | M | R1 |
| FR-27 | Stock is deducted when an order reaches the trigger point set by the admin: Placed, Accepted (default for Track A), or Completed. The change happens in the same transaction as the order change. Track B uses Placed (decision D-2). | M | R1 |
| FR-28 | Each ingredient shows a stock status: Sufficient, Running Low, Low Stock, or Out of Stock. Each status has a text label. | M | R1 |
| FR-29 | Staff are alerted when an ingredient falls below its minimum threshold. | M | R1 |
| FR-30 | An item becomes unavailable automatically when any of its ingredients runs out, or when its daily cap is reached. | M | R1 |
| FR-31 | Staff with STOCK_EDIT record deliveries and manual adjustments, each with a reason. | M | R1 |
| FR-32 | Staff with STOCK_EDIT record wastage with quantity and reason. | M | R1 |
| FR-33 | Every stock movement is recorded in an inventory transaction log. | M | R1 |
| FR-34 | Admins and staff with REPORT_VIEW see reorder suggestions based on recent usage. | S | R2 |

### 3.5 Cart, Pre-Order, and Checkout

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-35 | Students browse menus by stall and category. | M | R1 |
| FR-36 | Students add items to a cart and change quantities. The cart may hold items from several stalls of one canteen. | M | R1 |
| FR-37 | Students add a note to each cart item (for example "less spicy"). | M | R1 |
| FR-38 | Students choose a pickup slot that still has capacity. | M | R1 |
| FR-39 | Checkout re-checks availability, prices, and slot capacity in one transaction. Any change is shown to the student before the order is placed. | M | R1 |
| FR-40 | Each checkout carries an idempotency key. A repeated submission with the same key returns the original order. | M | R1 |
| FR-41 | An identical cart from the same student for the same slot within 2 minutes is blocked with a confirmation prompt. | M | R1 |
| FR-42 | A student may have at most 3 active orders at a time. | M | R1 |
| FR-43 | Each order produces a receipt showing items, prices, tax line (if configured), total, payment method, token, and pickup slot. | M | R1 |
| FR-44 | Students reorder a previous order. Unavailable items are skipped and the student is told which ones. | S | R2 |
| FR-45 | Students create a group order. One organiser creates it, members add their own items, each member's items are a separate sub-order that is paid separately, and all sub-orders share one group token. | S | R2 |

### 3.6 Payments, Wallet, and Cash

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-46 | Students pay for an order with their campus wallet. | M | R1 |
| FR-47 | Students top up the wallet through a payment gateway. Failed top-ups show a clear message. | M | R1 |
| FR-48 | Students choose "Pay at Counter" for an order. Staff with CASH_RECORD record the payment (cash or card) when the order is collected. | M | R1 |
| FR-49 | A payment is recorded in the payments table with method, amount, status (Pending, Paid, Failed, Refunded), recorder, and reference. | M | R1 |
| FR-50 | A gateway payment that is still pending after 5 minutes is marked failed, and its reserved portions are released. | M | R1 |
| FR-51 | A wallet balance never goes below zero. Top-ups cannot exceed the configured maximum balance. | M | R1 |
| FR-52 | When a prepaid order is cancelled (by the student before Preparing, or by staff), the amount is credited to the wallet. Cash refunds at the counter are recorded in the payments table. | M | R1 |
| FR-53 | Every wallet and payment movement is recorded in a transaction history, and is visible to the student for their own account. | M | R1 |
| FR-54 | Admins make manual wallet adjustments only with a reason, and each adjustment is logged. | M | R1 |

### 3.7 Tokens and Order Tracking

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-55 | Each order receives a unique token per canteen per day in the format letter plus three digits (for example A-047). | M | R1 |
| FR-56 | Tokens restart each operating day. Orders are blocked when the canteen's daily token limit is reached, with a message to the student. | M | R1 |
| FR-57 | The token and a QR code are shown on the confirmation screen, the order screen, and the staff queue. | M | R1 |
| FR-58 | Students see live status: Received, Accepted, Preparing, Ready for Pickup, Collected. Cancelled and Missed Pickup are also shown when they apply. | M | R1 |
| FR-59 | Students see their queue position and an estimated wait range (Section 7). | M | R1 |
| FR-60 | Students cancel an order before it reaches Preparing. | M | R1 |
| FR-61 | Students view their order history with status and totals. | M | R1 |

### 3.8 Staff Queue and Counter Operations

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-62 | Staff see incoming orders in a live queue sorted by arrival time. | M | R1 |
| FR-63 | Staff with ORDER_STATUS move an order to the next status with one action. | M | R1 |
| FR-64 | Order notes are shown clearly on each queue card. | M | R1 |
| FR-65 | Each stall shows the number of pending orders and its estimated wait. | M | R1 |
| FR-66 | The queue updates on all open staff screens without a refresh. | M | R1 |
| FR-67 | Staff receive a sound and visual alert for each new order. | M | R1 |
| FR-68 | Staff verify a token by scanning the QR code or typing it. Verification marks the order Collected. | M | R1 |
| FR-69 | Staff with ORDER_ON_BEHALF place walk-in or help-desk orders for students. Payment is by cash, card, or the wallet of an identified student. | M | R1 |
| FR-70 | Staff with ORDER_CANCEL cancel an order with a mandatory reason code and an optional note. Prepaid amounts are refunded as in FR-52. | M | R1 |
| FR-71 | Staff process several orders at once with batch status updates. | S | R2 |
| FR-72 | Orders are grouped into prep batches by stall and pickup slot. | S | R2 |
| FR-73 | Orders are sorted by urgency (pickup slot time) as well as arrival. | S | R2 |
| FR-74 | Staff are alerted when an order passes its estimated ready time. | S | R2 |

### 3.9 Missed Pickups

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-75 | The collection window is 15 minutes after the pickup slot time. | M | R1 |
| FR-76 | A prepaid order not collected by the end of its window moves to Missed Pickup. Portions return to stock only if preparation never started and the item is restock-eligible; otherwise they are logged as wastage. No automatic refund is given in Track A (decision D-1). | M | R1 |
| FR-77 | An unpaid "Pay at Counter" order not collected by the end of its window is cancelled, with no charge. | M | R1 |
| FR-78 | An admin may credit the wallet for a missed order in a documented exception, with a reason logged. | M | R1 |
| FR-79 | Students are notified when an order is marked Missed Pickup, and told how to raise an appeal. | M | R1 |

### 3.10 Notifications

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-80 | Students receive in-app notifications when an order is accepted, ready, cancelled, or missed. | M | R1 |
| FR-81 | Students receive a reminder before their pickup window closes. | S | R2 |
| FR-82 | Students receive a web push or email notification when their order is ready. | S | R2 |

### 3.11 Feedback

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-83 | Students rate a collected order (1 to 5 stars) and may add a comment. | M | R1 |
| FR-84 | Each order can be rated once. | M | R1 |
| FR-85 | Feedback is visible to Staff with FEEDBACK_VIEW and to Admins only. Students cannot see other students' feedback. | M | R1 |
| FR-86 | Ratings are summarised by stall and item. | S | R2 |

### 3.12 Reports and Forecasting

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-87 | Reports show daily orders, revenue by payment method, top-selling items, and busiest 15-minute slots. | M | R1 |
| FR-88 | Reports can be filtered by date range, canteen, and stall, and exported as CSV. | M | R1 |
| FR-89 | A daily reconciliation compares wallet payments, cash and card payments, refunds, and total order value. Differences are flagged. | M | R1 |
| FR-90 | Demand is forecast per item for each recess period, using past orders, day of week, and confirmed pre-orders. | S | R2 |
| FR-91 | Staff enter actual sales and manual overrides for forecasts, so accuracy can be measured. | S | R2 |
| FR-92 | Reports show predicted vs actual portions and wastage cost. | S | R2 |
| FR-93 | Reports can be exported as PDF. | C | R2 |
| FR-94 | Reports are scheduled and sent by email. | C | R2 |

### 3.13 Admin Operations

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-95 | The admin dashboard shows, for all canteens: order counts by status, today's revenue (wallet and cash), stock alerts, missed orders, and open complaints. Each widget links to its detail view. The delayed-order widget is added in R2 with FR-74. | M | R1 |
| FR-96 | The stall status board shows each stall's state (open or closed), queue size, estimated wait, and stock status. | M | R1 |
| FR-97 | Admins search orders across all stalls by token, student, status, stall, and date. | M | R1 |
| FR-98 | Admins manage the permission matrix (Section 2.2). Every change is logged. | M | R1 |
| FR-99 | Admins assign staff to specific stalls. Staff without all-stall access see only their assigned stalls. | S | R2 |
| FR-100 | Admins review staff performance for a period: orders handled, average Accepted-to-Ready time, missed pickups, cancellations, and adjustments. Each figure shows the number of orders behind it. | S | R2 |
| FR-101 | Admins review and approve or reject staff price proposals (FR-20), with a reason for each rejection. | S | R2 |
| FR-102 | Students raise complaints linked to an order or a stall, with category (food quality, hygiene, service, wrong item, payment, other) and an optional photo. | S | R2 |
| FR-103 | Complaints are tickets with status (Open, Assigned, In Progress, Resolved, Closed), priority, assignee, a response thread, and internal notes hidden from students. | S | R2 |
| FR-104 | Admins publish announcements to all users, to students, or to one canteen. | S | R2 |
| FR-105 | Staff submit a day-end close-out (orders, cash, stock, wastage, incidents). An Admin reviews and approves it. A closed day is read-only, and corrections are recorded as adjustments. | S | R2 |
| FR-106 | Every critical action is recorded in the audit log with the actor, time, and details. | M | R1 |
| FR-107 | Audit records are append-only. No user can edit or delete them through the application or the database. They are kept for 3 years. | M | R1 |
| FR-108 | Admins view and filter the audit log by user, action, and date. | M | R1 |
| FR-109 | Admins change system settings: stock deduction trigger, collection window, slot length, daily token limit, maximum wallet balance, and tax rate. | M | R1 |

### 3.14 Accessibility

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-110 | Every function is usable with the keyboard, with a visible focus indicator. | M | R1 |
| FR-111 | Text can be enlarged to 200% without losing content. | M | R1 |
| FR-112 | Every control has a screen reader label. Status changes are announced through live regions. | M | R1 |
| FR-113 | Colour is never the only way to show a status. Each status also has text or an icon. | M | R1 |
| FR-114 | Students can set text size and reduced motion in their profile. | S | R2 |

Note: FR-110 to FR-114 are the functional form of NFR-10. Section 4 keeps the measurable standard.

---

### 3.15 Track B Additions (Namma Canteen hackathon demo)

These requirements apply to Track B only. Release tag: H (hackathon).

| ID | Requirement | Priority | Release |
|---|---|---|---|
| FR-H01 | Each student account has exactly one ID card record, with a card UID that is shown to the student. The card is simulated in Track B. | M | H |
| FR-H02 | A student taps in at the canteen by entering the card UID and PIN. The server verifies the PIN and records the check-in time. | M | H |
| FR-H03 | The PIN is 4 to 6 digits, set at registration, and stored as a one-way hash. Five wrong PINs in 10 minutes block tap-in for 10 minutes. | M | H |
| FR-H04 | A student freezes the card without a PIN. Unfreezing requires the PIN. A frozen card blocks tap-in and wallet payment immediately. | M | H |
| FR-H05 | Wallet payments debit the balance in the same transaction that creates the order. The balance never goes below zero. | M | H |
| FR-H06 | Payment choices: ID card wallet (debited), UPI/GPay (recorded as a demo payment; no money moves), and cash at counter (recorded by staff). | M | H |
| FR-H07 | When a ready order expires after the 15-minute grace period (or staff run a demo expiry), a wallet payment is refunded 80% and 20% is kept. Snacks return to stock if preparation never started; other items are logged as wastage. Expiry runs once per order. | M | H |
| FR-H08 | Staff can run a demo expiry that skips the grace period. This is allowed only when demo mode is on (decision D-6). | M | H |
| FR-H09 | Order placement, cancellation, expiry, check-in, freeze, unfreeze, and failed PIN attempts are written to the audit log. | M | H |
| FR-H10 | Each canteen issues daily tokens in sequence (NC-001 onward), resets at the start of each day, and stops at 999. | M | H |
| FR-H11 | Staff with MENU_EDIT can mark a packaged snack ready directly from Accepted, without a preparation step. Such an order keeps prep_started = false, so expiry can return its stock (BR-25). | M | H |
| FR-H12 | Admin can add a menu item (name, Tamil name, category, restock flag, price, starting stock) and edit its details (name, Tamil name, category, restock flag). Prices and stock are changed separately. | M | H |
| FR-H13 | Students see their queue position and an estimated wait for each active order, or "Ready for pickup" when READY. The estimate is labelled as an estimate (4 minutes per active order ahead, plus 3 minutes). Students see only their own orders. | M | H |
| FR-H14 | Admin dashboard shows: today's orders by status, today's revenue by payment method (excluding cancelled), active queue, missed pickups today, items sold out, and low-stock items (5 or fewer). | M | H |
| FR-H15 | Student registration and login with email, password, and a 4 to 6 digit card PIN. Registration creates the student profile, wallet, and ID card record. Login routes each user to the screens for their role. | M | H |
| FR-H16 | Cart and order placement: the student adds items with quantities and notes, and places one order. The server calculates the total, checks stock and lunch check-in, issues the token, and returns the order. A repeated submission creates one order. | M | H |
| FR-H17 | Availability and pricing: staff mark items sold out or available immediately; admin sets prices. Students see the current price and availability without reload. | M | H |
| FR-H18 | Live order queue: staff see all active orders oldest first, with token, student, items, payment method, and status, updated live. | M | H |
| FR-H19 | Order status updates: staff move an order through Received, Accepted, Preparing (or direct to Ready for packaged snacks), Ready, and Collected. Invalid moves are refused. Students see each change live. | M | H |
| FR-H20 | Order history: each student sees their own past and active orders, newest first, with token, total, payment method, and status. No student sees another student's orders. | M | H |

---

## 4. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | Checkout and status updates respond within 2 seconds at the design peak load. |
| NFR-02 | Performance | The menu page loads within 3 seconds on a 4G connection. |
| NFR-03 | Load | Designed for 300 concurrent sessions and 60 checkouts per minute, with 2 times headroom. These are estimates to be confirmed from pilot data. |
| NFR-04 | Availability | 99% uptime during canteen operating hours, measured monthly. |
| NFR-05 | Concurrency | An oversold portion is impossible. Stock and slot capacity are updated inside database transactions with row locks or optimistic version checks. |
| NFR-06 | Reliability | An order accepted by the server is never lost. Clients recover the current status when reconnected. |
| NFR-07 | Security | Passwords are hashed with bcrypt or Argon2. All traffic uses HTTPS with HSTS. |
| NFR-08 | Security | Permission checks run on the server for every request. |
| NFR-09 | Privacy | Only the data needed for orders is stored. Personal data is not shared with third parties. |
| NFR-10 | Accessibility | Meets WCAG 2.1 AA, verified by the test plan in Section 15. |
| NFR-11 | Usability | A student places a pre-order in three taps from the menu, once an item is chosen. |
| NFR-12 | Usability | Staff move an order to its next status in one tap. |
| NFR-13 | Low bandwidth | Pages load on slow campus connections, with compressed images and minimal scripts. |
| NFR-14 | Maintainability | Modular code, documented APIs, and automated tests for business rules. |
| NFR-15 | Auditability | Covered by FR-106 and FR-107. |
| NFR-16 | Browser support | The latest two versions of Chrome, Edge, Firefox, and Safari, plus current mobile browsers. |
| NFR-17 | Language | The R1 interface is in English. The text is stored in resource files so other languages can be added. |

---

## 5. Business Rules

| # | Rule |
|---|---|
| BR-01 | A pre-order must be placed at least 10 minutes before its pickup slot. Help-desk orders placed by staff at the counter are exempt. |
| BR-02 | A pickup slot's capacity is measured in portions. A maximum number of orders is optional. |
| BR-03 | A student may have at most 3 active orders (not Collected, Cancelled, or Missed Pickup). |
| BR-04 | A student may cancel until the order reaches Preparing. After that, only staff can cancel. |
| BR-05 | A staff cancellation requires a reason code. Prepaid amounts are refunded as in FR-52. |
| BR-06 | The collection window is 15 minutes after the pickup slot. |
| BR-07 | After the window, a prepaid order becomes Missed Pickup. An unpaid counter order is cancelled with no charge. |
| BR-08 | Missed prepaid orders are not refunded automatically. An admin may credit the wallet as an exception, with a logged reason. |
| BR-09 | Stock is deducted at the configured trigger point (default Accepted), once per order item per portion. |
| BR-10 | Item availability = manual availability is on AND all recipe ingredients have enough stock AND the daily cap is not reached. |
| BR-11 | Feedback can be submitted only after the order is Collected, once per order. |
| BR-12 | Tokens restart at the start of each operating day. Orders are blocked when the daily token limit is reached. |
| BR-13 | The price is locked when the order is placed. Later price changes apply only to new orders. |
| BR-14 | An approved price change takes effect at approval time. Pending changes are never shown to students. |
| BR-15 | A wallet balance never goes below zero and never exceeds the configured maximum. |
| BR-16 | A pending gateway payment is marked failed after 5 minutes, and its reserved portions are released. |
| BR-17 | An identical cart from the same student for the same slot within 2 minutes is blocked until the student confirms. |
| BR-18 | A closed day cannot be edited. Corrections are recorded as adjustments on the current day. |
| BR-19 | Audit records are append-only and kept for 3 years. On a deletion request, personal fields are replaced with a pseudonymous ID. |
| BR-20 | Stock returns to inventory when an order is cancelled before preparation starts, or when a restock-eligible snack expires before preparation starts. Prepared food is never returned to stock; it is logged as wastage. |
| BR-21 | Reserved portions (pending payment) count toward the pickup slot's capacity until the payment succeeds or the reservation is released after 5 minutes. |
| BR-22 | Track B only: lunch orders require a tap-in at the canteen within the last 3 hours. Snacks and beverages do not. |
| BR-23 | Track B only: an uncollected wallet-paid order is refunded 80% to the wallet and 20% is kept (decision D-1). The refund runs once per order. |
| BR-24 | In Release R1, staff access is canteen-wide within their assigned canteen. Per-stall restriction is added in R2 (FR-99). |
| BR-25 | Track B only: an order can move from Accepted to Ready without a Preparing step only when the item is restock-eligible packaged food (decision D-9). Such an order keeps prep_started = false. |

---

## 6. Order Lifecycle and Token Rules

### 6.1 Status Flow

```
Pending Payment ──→ Received ──→ Accepted ──→ Preparing ──→ Ready for Pickup ──→ Collected
      │                 │            │              │
      ▼                 ▼            ▼              ▼
   Failed           Cancelled    Cancelled    (no student cancel from here)
                                                    │
                    Ready for Pickup ── window ends ──→ Missed Pickup (prepaid)
                    Received/Accepted ── window ends ─→ Cancelled (unpaid counter order)
```

| Status | Meaning | Changed by |
|---|---|---|
| Pending Payment | Waiting for gateway confirmation | System |
| Received | Paid or counter-pay chosen; token issued | System |
| Accepted | Staff confirmed the order; stock deducted (default) | Staff |
| Preparing | Kitchen started | Staff |
| Ready for Pickup | Food ready at the counter | Staff |
| Collected | Student collected the order; counter payment recorded if needed | Staff (token verification) |
| Cancelled | Cancelled by student or staff, with reason and refund rules applied | Student or Staff |
| Missed Pickup | Prepaid order not collected within the window | System, then Staff action |
| Failed | Gateway payment not completed in 5 minutes | System |

### 6.2 Token Format

- Format: canteen code plus three digits. The code is 1 or 2 letters, assigned by the admin when the canteen is created, and unique across the system. Examples: A-047 (Track A) and NC-047 (Track B). Decision D-7 confirms the final format.
- Starts at 001 each operating day for each canteen.
- Unique on (canteen_id, token_date, token_number).
- Capacity: 999 tokens per canteen per day. The daily limit (default 900) is set below this to leave headroom.
- QR code encodes a signed value containing the canteen, date, and token, and is checked on the server.

---

## 7. Queue Wait Estimation

Definitions:
- throughput(stall) = prep_capacity_per_period / 15 portions per minute
- ahead_portions = total portions of orders at the same stall in Received, Accepted, or Preparing, whose pickup slot is at or before the new order's slot
- item_prep = longest prep_minutes among the new order's items

Calculation:

```
queue_minutes   = ceil(ahead_portions / throughput(stall))
estimated_wait  = queue_minutes + item_prep
range_low       = round_to_5(estimated_wait * 0.8)
range_high      = round_to_5(estimated_wait * 1.2)
```

Display: "about 10 to 15 minutes", always labelled as an estimate.

Recalculation: when an order is placed, accepted, cancelled, or completed.

Calibration: after the pilot, adjust the 0.8 and 1.2 factors until objective O2 is met.

---

## 8. System Architecture

### 8.1 High-Level Architecture

```
┌──────────────────────┐     HTTPS / REST      ┌──────────────────────────┐
│  React Web App       │ ────────────────────→ │  Spring Boot API         │
│  Student · Staff ·   │ ←── WebSocket STOMP ─ │  Services · Security     │
│  Admin screens       │                       └────────────┬─────────────┘
└──────────────────────┘                                    │ JPA
                                              ┌─────────────▼─────────────┐
                                              │  MySQL 8                  │
                                              └───────────────────────────┘
External: Payment gateway · SMTP email · Web push service (R2)
```

### 8.2 Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18+, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query |
| Live updates | WebSocket with STOMP |
| Backend | Java 17+, Spring Boot 3, Spring Web, Spring Data JPA, Spring Security |
| Authentication | JWT access tokens (15 minutes) with refresh tokens; TOTP for Admins |
| Database | MySQL 8, with Flyway migrations |
| Payments | Payment gateway SDK (choose one for your region, for example Razorpay or Stripe) |
| Email | SMTP service |
| Push (R2) | Web Push with a service worker |
| Testing | JUnit 5, Mockito, Testcontainers; Vitest, React Testing Library, Playwright; axe-core |
| API docs | OpenAPI with Swagger UI |
| Containers | Docker and Docker Compose |
| Version control | Git, one branch per feature, pull request review |

Track A uses the stack above. Track B uses the Supabase stack in Section 8.5. Within each track, keep one stack for the whole project.

### 8.3 Backend Modules

```
com.canteen
├── auth           Registration, login, JWT, password reset, lockout, TOTP
├── user           Profiles, roles, permissions, suspension, offboarding, CSV import
├── canteen        Canteens, stalls, pickup slots, closures, settings
├── menu           Items, tags, allergens, availability, price rules, price history
├── inventory      Ingredients, recipes, stock, transactions, wastage, alerts
├── order          Cart, checkout, idempotency, duplicate guard, status flow, receipts
├── token          Token generation, daily limit, QR signing and verification
├── queue          Queue, wait estimation, prep batches (R2)
├── payment        Wallet, gateway, counter payments, refunds, reconciliation
├── notification   In-app, email, web push (R2)
├── feedback       Ratings and comments
├── complaint      Tickets, threads, assignment (R2)
├── announcement   Publishing and targeting (R2)
├── forecast       Demand estimates, overrides, accuracy (R2)
├── report         Sales, wastage, feedback, reconciliation, exports, schedules
├── admin          Dashboard, stall status, order search, performance (R2), day-end close-out (R2)
└── audit          Append-only audit log
```

### 8.4 Frontend Modules

```
src/
├── app/                 Routes, layout, providers, role guards
├── features/
│   ├── auth/            Login, registration, OTP, password reset, TOTP
│   ├── student/         Menu, cart, checkout, receipt, tracking, orders, wallet, feedback, complaints (R2), profile
│   ├── staff/           Queue, token verify, walk-in order, cash, cancel, inventory, menu, missed pickups, reports
│   └── admin/           Dashboard, stall board, order search, permissions, approvals (R2), complaints (R2), closures, announcements (R2), reconciliation, day-end (R2), settings, audit
├── components/          Buttons, cards, badges, dialogs, tables, status chips
├── hooks/               Realtime subscription, auth, permission checks
├── services/            API client with idempotency keys
├── types/               Shared TypeScript types
└── styles/              Theme tokens, accessibility utilities
```

---

### 8.5 Delivery Tracks

| Item | Track A: University system | Track B: Namma Canteen hackathon demo |
|---|---|---|
| Purpose | Full product for the university | Working demo of the core flow in one sprint |
| Frontend | React 18+, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, STOMP | React, Vite, Tailwind CSS, Supabase JS client, Supabase Realtime |
| Backend | Spring Boot 3, Spring Security, JWT | Supabase: Postgres, Auth, Row Level Security, SQL functions |
| Database | MySQL 8, Flyway | Supabase Postgres |
| Live updates | STOMP over WebSocket | Supabase Realtime (postgres_changes) |
| Access control | Spring Security and permission codes (Section 2.2) | Row Level Security and role checks inside SQL functions |
| Money | Payment gateway (decision D-8) | Simulated wallet; UPI/GPay recorded as demo; cash recorded at counter |
| ID card | Not in scope for R1 | Simulated card UID with 4 to 6 digit PIN, tap-in, freeze and unfreeze |
| Timeline | 10 weeks plus pilot | One sprint plus rehearsal (Section 17.4) |
| Production use | Yes, after the pilot | No. Demo only. |

Rules for both tracks:
- Business rules, status flow, token rules and screen purposes are the same in both tracks, except where Section 23 records a Track B-only decision.
- In Track B, clients never write to tables directly. Every write goes through a database function that checks the role and the business rules.
- The frontend data layer is separate from the screens, so Track B Supabase calls can later be replaced by Track A REST and STOMP calls without rewriting the screens.

---

## 9. Database Design

### 9.1 Core Tables (R1)

| Table | Key columns | Notes |
|---|---|---|
| users | id, name, email (unique), password_hash, role, status, dietary_preferences, mfa_enabled, created_at | Email must match a university domain. Pseudonymised on deletion. |
| user_mfa | user_id (PK, FK), totp_secret_encrypted, enabled_at | Admins only |
| login_attempts | user_id, failed_count, locked_until | Account lockout (FR-08) |
| permissions | id, code (unique), description | Catalogue in Section 2.2 |
| role_permissions | role, permission_id | Default permissions per role |
| user_permissions | user_id, permission_id, granted (bool), granted_by, granted_at | Per-user overrides |
| canteens | id, name, location, operating_start, operating_end, daily_token_limit, is_active | |
| stalls | id, canteen_id (FK), name, category, prep_capacity_per_period, is_active | |
| pickup_slots | id, canteen_id (FK), slot_time, max_portions, max_orders (nullable), is_active | Capacity in portions (BR-02) |
| canteen_closures | id, canteen_id (nullable = all), start_at, end_at, reason | FR-16 |
| menu_items | id, stall_id (FK), name, description, image_url, category, price, prep_minutes, daily_cap, manual_available, version | No stored remaining count; availability is calculated (BR-10) |
| dietary_tags | id, name | |
| allergens | id, name | |
| menu_item_tags | menu_item_id, tag_id | |
| menu_item_allergens | menu_item_id, allergen_id | |
| price_history | id, menu_item_id, old_price, new_price, changed_by, approved_by (nullable), effective_at, source (Direct, Proposal) | FR-21 |
| ingredients | id, name, unit, current_stock, min_threshold, supplier, version, updated_at | Single source of stock truth |
| recipes | menu_item_id, ingredient_id, quantity_per_portion | Composite key |
| inventory_transactions | id, ingredient_id, type (Order Deduction, Delivery, Adjustment, Wastage), delta, reason, actor_id, order_id (nullable), created_at | FR-33 |
| wastage_records | id, date, menu_item_id, portions, estimated_cost, reason, actor_id | |
| pickup_slot_usage | slot_id, date, portions_booked, version | Locked during checkout (NFR-05) |
| orders | id, user_id (FK, nullable for walk-in without account), canteen_id, pickup_slot_id, status, payment_method (Wallet, Pay at Counter), payment_status, total, tax_amount, idempotency_key (unique), created_by, on_behalf (bool), group_order_id (nullable), cancel_reason_code, cancel_note, version, created_at, updated_at | |
| order_items | id, order_id (FK), menu_item_id, quantity, unit_price, notes | Price locked (BR-13) |
| order_tokens | canteen_id, token_date, token_number, order_id (FK, unique) | Unique (canteen_id, token_date, token_number) |
| order_status_history | id, order_id (FK), status, actor_id, reason_code, changed_at | |
| payments | id, order_id (FK), method (Wallet, Gateway, Cash, Card at Counter), amount, status (Pending, Paid, Failed, Refunded), gateway_reference, recorded_by, created_at | FR-49 |
| wallets | user_id (PK, FK), balance, version | BR-15 |
| wallet_transactions | id, user_id, type (Top-up, Payment, Refund, Adjustment), amount, reference, reason, actor_id, created_at | FR-53 |
| reservations | id, order_id, slot_id, portions, expires_at | Pending payment holds (BR-16) |
| feedback | id, order_id (FK, unique), user_id, rating (1 to 5), comment, created_at | BR-11 |
| notifications | id, user_id, type, message, is_read, created_at | |
| reconciliation_results | id, canteen_id, business_date, wallet_total, cash_total, card_total, refund_total, order_total, difference, status, created_at | FR-89 |
| system_settings | key (PK), value, updated_by, updated_at | FR-109 |
| audit_logs | id, actor_id (pseudonymous), action, entity, entity_id, details (JSON), created_at | Insert and select only for the application user (FR-107) |

### 9.2 Additional Tables (R2)

| Table | Key columns | Notes |
|---|---|---|
| menu_change_requests | id, menu_item_id, old_price, new_price, requested_by, status (Pending, Approved, Rejected), reviewed_by, review_note, created_at, reviewed_at | FR-20, FR-101 |
| staff_stall_assignments | user_id, stall_id | FR-99 |
| prep_batches | id, stall_id, slot_id, date, status | FR-72 |
| group_orders | id, organiser_id, group_token, created_at | FR-45 |
| group_order_members | group_order_id, user_id, order_id | Each member's sub-order |
| complaints | id, user_id, order_id (nullable), stall_id, category, description, photo_url, priority, status, assignee_id, created_at, closed_at | FR-102, FR-103 |
| complaint_messages | id, complaint_id, author_id, message, is_internal, created_at | |
| announcements | id, title, message, target_type, target_id, published_by, published_at, expires_at | FR-104 |
| day_closes | id, canteen_id, business_date, summary_json, submitted_by, reviewed_by, status, closed_at | FR-105 |
| forecast_overrides | id, menu_item_id, date, recess, override_portions, actual_sold, recorded_by | FR-91 |
| report_schedules | id, report_type, frequency, format, recipients, created_by, is_active | FR-94 |

### 9.3 Indexes

- orders (canteen_id, status, created_at)
- orders (user_id, created_at)
- order_tokens (canteen_id, token_date)
- menu_items (stall_id, manual_available)
- payments (order_id)
- audit_logs (created_at), (actor_id)

### 9.4 Integrity Rules

- Stock deduction, slot usage updates, and order status changes run in one transaction.
- The application database user has no UPDATE or DELETE rights on audit_logs.
- Every table with concurrent updates has a version column for optimistic locking.

### 9.5 Track B Data Mapping

| Track A table | Track B table | Difference |
|---|---|---|
| users | profiles (linked to auth.users) | Authentication is handled by Supabase Auth |
| wallets, wallet_transactions | wallets, wallet_ledger | Ledger rows carry an idempotency key |
| (none) | id_cards, card_pins | PIN hash is never readable by clients |
| menu_items | menu_items | Stock is stored directly on the item (no recipes in Track B) |
| orders, order_items, order_tokens | orders, order_items, token_counters | Token counter is atomic per day |
| wastage_records | wastage_records | Same meaning |
| audit_logs | audit_logs | Clients can read only admin-visible rows |

Track B omits recipes, pickup-slot tables, feedback and reports. These are Track A items.

---

## 10. API Specification

Prefix: /api/v1. JSON responses. Errors use the format {code, message, details}. Every POST that creates an order requires an Idempotency-Key header.

Access column: "Public", "Auth" (any signed-in user), "Owner" (the student who owns the record), "Perm:CODE" (permission code required), or "Admin".

### 10.1 Authentication

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | /auth/register | Create account (sends verification code) | Public |
| POST | /auth/verify-email | Verify email code | Public |
| POST | /auth/login | Log in (returns tokens; Admins also need TOTP) | Public |
| POST | /auth/totp/verify | Verify TOTP for Admins | Public (after password) |
| POST | /auth/refresh | Refresh access token | Auth |
| POST | /auth/logout | End session | Auth |
| POST | /auth/forgot-password | Send reset email | Public |
| POST | /auth/reset-password | Set new password | Public |

### 10.2 Canteens, Stalls, Slots, Closures

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | /canteens | List canteens | Auth |
| POST | /canteens | Create canteen | Admin |
| PATCH | /canteens/{id} | Update canteen and token limit | Admin |
| GET | /canteens/{id}/stalls | List stalls | Auth |
| POST | /stalls | Create stall | Admin |
| PATCH | /stalls/{id} | Update stall (capacity, active) | Admin |
| GET | /canteens/{id}/pickup-slots?date= | Slots with remaining capacity | Auth |
| POST | /pickup-slots | Create slot | Admin |
| GET/POST | /canteens/{id}/closures | List or add closure | Auth (read), Admin (write) |

### 10.3 Menu and Pricing

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | /menu?canteenId=&stallId=&diet=&excludeAllergens= | Menu with calculated availability | Auth |
| POST | /menu-items | Create item | Perm:MENU_EDIT |
| PATCH | /menu-items/{id} | Edit details | Perm:MENU_EDIT |
| PATCH | /menu-items/{id}/availability | Toggle sold out or available | Perm:AVAILABILITY_TOGGLE |
| PATCH | /menu-items/{id}/price | Change price directly | Perm:PRICE_EDIT |
| GET | /menu-items/{id}/price-history | Price history | Perm:REPORT_VIEW or Admin |
| POST | /menu-items/{id}/price-proposals | Propose price (R2) | Perm:PRICE_PROPOSE |
| GET | /menu-changes?status= | Pending proposals (R2) | Perm:PRICE_APPROVE |
| POST | /menu-changes/{id}/approve | Approve proposal (R2) | Perm:PRICE_APPROVE |
| POST | /menu-changes/{id}/reject | Reject with reason (R2) | Perm:PRICE_APPROVE |

### 10.4 Inventory

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | /ingredients | Stock and status | Perm:STOCK_EDIT or Perm:REPORT_VIEW |
| POST | /ingredients | Add ingredient | Perm:STOCK_EDIT |
| POST | /ingredients/{id}/adjust | Delivery, adjustment, or wastage (with reason) | Perm:STOCK_EDIT |
| GET | /ingredients/{id}/transactions | Stock history | Perm:STOCK_EDIT |
| PUT | /menu-items/{id}/recipe | Set recipe | Perm:MENU_EDIT |

### 10.5 Cart, Checkout, Orders

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | /cart | Current cart with re-validated prices | Owner |
| PUT | /cart | Replace cart items | Owner |
| POST | /orders | Checkout (idempotent; checks slot and stock in one transaction) | Owner |
| GET | /orders/me | Order history | Owner |
| GET | /orders/{id} | Order details and status | Owner or Perm:ORDER_STATUS |
| GET | /orders/{id}/receipt | Receipt | Owner or Perm:ORDER_STATUS |
| POST | /orders/{id}/cancel | Student cancel before Preparing | Owner |
| POST | /orders/{id}/reorder | Create cart from previous order (R2) | Owner |
| POST | /group-orders | Create group and token (R2) | Owner |

### 10.6 Staff Counter and Queue

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | /staff/queue?canteenId= | Live queue | Perm:ORDER_STATUS |
| PATCH | /staff/orders/{id}/status | Move to next status | Perm:ORDER_STATUS |
| POST | /staff/orders/batch-status | Batch update (R2) | Perm:ORDER_STATUS |
| POST | /staff/orders | Walk-in or help-desk order | Perm:ORDER_ON_BEHALF |
| POST | /staff/orders/{id}/cancel | Cancel with reason code | Perm:ORDER_CANCEL |
| POST | /staff/tokens/verify | Verify token or QR; marks Collected | Perm:ORDER_STATUS |
| POST | /staff/payments | Record cash or card payment | Perm:CASH_RECORD |
| GET | /staff/missed-pickups | Missed pickup list | Perm:ORDER_STATUS |
| POST | /staff/missed-pickups/{id}/resolve | Release to stock or log wastage | Perm:ORDER_STATUS |
| GET | /staff/prep-batches | Prep batches (R2) | Perm:ORDER_STATUS |

### 10.7 Wallet and Payments

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | /wallet | Balance and history | Owner |
| POST | /wallet/top-ups | Start gateway top-up | Owner |
| POST | /payments/webhook | Gateway callback (signature verified) | Gateway |
| POST | /admin/wallets/{userId}/adjust | Manual adjustment with reason (FR-54) | Admin |

### 10.8 Feedback, Complaints, Announcements

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | /feedback | Rate a collected order (once) | Owner |
| GET | /feedback?stallId= | Ratings and comments | Perm:FEEDBACK_VIEW |
| GET/POST | /complaints | List own or submit (R2) | Owner (create, own list) |
| GET | /admin/complaints?status=&priority= | Complaint queue (R2) | Perm:COMPLAINT_HANDLE |
| PATCH | /admin/complaints/{id} | Assign, prioritise, close (R2) | Perm:COMPLAINT_HANDLE |
| POST | /complaints/{id}/messages | Reply or internal note (R2) | Owner (reply), Perm:COMPLAINT_HANDLE (internal) |
| GET | /announcements | Announcements for the user | Auth |
| POST | /admin/announcements | Publish (R2) | Admin |

### 10.9 Reports and Forecast

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | /reports/sales?from=&to=&canteenId=&stallId= | Sales report | Perm:REPORT_VIEW |
| GET | /reports/wastage | Wastage report | Perm:REPORT_VIEW |
| GET | /reports/export?type=csv | CSV export | Perm:REPORT_VIEW |
| GET | /reports/peak-hours | Peak-hour analysis (R2) | Perm:REPORT_VIEW |
| GET | /reports/reconciliation?canteenId=&date= | Daily reconciliation | Admin |
| GET | /forecast?date=&recess= | Demand estimates (R2) | Perm:REPORT_VIEW |
| POST | /forecast/overrides | Override or actual sales (R2) | Perm:REPORT_VIEW |

### 10.10 Admin

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | /admin/dashboard?canteenId= | Dashboard widgets, including stall status board | Admin |
| GET | /admin/orders/search?token=&status=&stallId=&from=&to= | Cross-stall search | Admin |
| GET | /admin/users?search= | List users | Admin |
| POST | /admin/users | Create user | Admin |
| PATCH | /admin/users/{id} | Edit role or details | Admin |
| POST | /admin/users/{id}/suspend | Suspend | Admin |
| POST | /admin/users/{id}/offboard | Offboard (R1) | Admin |
| POST | /admin/users/import | CSV import (R2) | Admin |
| GET | /admin/permissions/roles/{role} | Default permissions | Admin |
| PUT | /admin/users/{id}/permissions | Per-user overrides | Admin |
| PUT | /admin/users/{id}/stalls | Stall assignment (R2) | Admin |
| GET | /admin/staff-performance?from=&to= | Performance (R2) | Admin |
| GET/PUT | /admin/settings | System settings | Admin |
| GET | /admin/audit-logs?user=&action=&from=&to= | Audit log | Perm:AUDIT_VIEW |
| POST | /admin/day-close | Submit close-out (R2) | Perm:DAY_CLOSE |
| POST | /admin/day-close/{id}/approve | Approve close-out (R2) | Perm:DAY_REVIEW |
| GET/POST | /admin/report-schedules | Scheduled reports (R2) | Admin |

Note: there is one stall status endpoint, /admin/dashboard with view=stalls. The earlier separate /admin/stalls/status endpoint has been removed.

---

## 11. Real-Time Events (WebSocket)

| Topic | Event | Recipients | Payload |
|---|---|---|---|
| /topic/queue/{canteenId} | queue.updated | Staff with ORDER_STATUS | Queue summary, new or changed order |
| /topic/stalls/{canteenId} | stall.status | Admins and staff of that canteen | Queue size, estimated wait, stock status |
| /topic/orders/{orderId} | order.status_changed | Owner | Status, token, queue position, wait range |
| /topic/menu/{canteenId} | menu.changed | All students | Item, availability, approved price |
| /topic/stock/{canteenId} | stock.alert | Staff with STOCK_EDIT, Admins | Ingredient, status |
| /topic/dashboard | dashboard.updated | Admins | Widget counts and totals |
| /user/queue/notifications | notification.new | Individual user | Message and type |

---

## 12. Screens and Navigation

### 12.1 Student

| # | Screen | Key elements | Requirements | Release |
|---|---|---|---|---|
| S1 | Login and register | Email, password, verification code, forgot password | FR-01 to FR-03 | R1 |
| S2 | Home | Open canteens, closure notices, live queue, quick reorder | FR-16, FR-59 | R1 |
| S3 | Menu | Stall tabs, item cards, prices, tags, allergen icons, filters | FR-23, FR-24, FR-35 | R1 |
| S4 | Item detail | Description, tags, allergens, quantity, notes, add to cart | FR-37 | R1 |
| S5 | Cart | Items, quantities, notes, total, slot picker | FR-36, FR-38 | R1 |
| S6 | Checkout | Payment (wallet or counter), re-validation messages, place order | FR-39, FR-46, FR-48 | R1 |
| S7 | Confirmation and receipt | Token, QR, slot, collection window, receipt | FR-43, FR-55, FR-57 | R1 |
| S8 | Live tracking | Status timeline, queue position, wait range, cancel | FR-58 to FR-60 | R1 |
| S9 | My orders | Active and past orders, receipts | FR-61 | R1 |
| S10 | Wallet | Balance, top-up, history | FR-47, FR-53 | R1 |
| S11 | Feedback | Stars, comment, submit once | FR-83, FR-84 | R1 |
| S12 | Profile | Details and dietary preferences (R1); text size and reduced motion (R2) | FR-06, FR-114 | R1 / R2 |
| S13 | Group order | Organiser creates group, members add items | FR-45 | R2 |
| S14 | Complaint | Category, order link, description, photo | FR-102, FR-103 | R2 |
| S15 | Announcements | List of announcements | FR-104 | R2 |

### 12.2 Staff (screens shown according to permissions)

| # | Screen | Key elements | Requirements | Release |
|---|---|---|---|---|
| T1 | Queue dashboard | Pending orders, estimated wait, stock alerts for this stall | FR-65, FR-29 | R1 |
| T2 | Live queue | Cards sorted by arrival, token, items, notes, one-tap status | FR-62 to FR-64, FR-66, FR-67 | R1 |
| T3 | Token verify | Scan QR or type token; mark Collected | FR-68 | R1 |
| T4 | Walk-in order | Pick items, slot, payment (cash, card, or student wallet) | FR-69 | R1 |
| T5 | Counter payments | Record cash or card against an order; cash refunds | FR-48, FR-49, FR-52 | R1 |
| T6 | Cancel order | Reason code, note, confirmation | FR-70 | R1 |
| T7 | Missed pickups | List; release to stock or log wastage | FR-76, FR-77 | R1 |
| T8 | Menu | Edit details, availability toggle, daily cap, recipe link | FR-17, FR-18, FR-22, FR-26 | R1 |
| T9 | Inventory | Stock list with status, deliveries, adjustments, wastage, history | FR-25, FR-28, FR-31, FR-32 | R1 |
| T10 | Reports | Date filter, sales, top items, peak slots, CSV | FR-87, FR-88 | R1 |
| T11 | Feedback | Ratings and comments summary | FR-86 | R2 |
| T12 | Price proposals | Propose a price change and see its status | FR-20 | R2 |
| T13 | Prep batches | Batches by stall and slot, batch actions | FR-71, FR-72 | R2 |
| T14 | Forecast | Predicted portions, overrides, actual sales | FR-90, FR-91 | R2 |
| T15 | Day-end close-out | Summary and submission | FR-105 | R2 |

### 12.3 Admin (includes all staff screens)

| # | Screen | Key elements | Requirements | Release |
|---|---|---|---|---|
| A1 | Dashboard | Order counts, revenue (wallet and cash), stock alerts, missed orders, open complaints (delayed orders in R2) | FR-95 | R1 |
| A2 | Stall status board | One card per stall: open or closed, queue, wait, stock | FR-96 | R1 |
| A3 | Order search | Search by token, student, status, stall, date | FR-97 | R1 |
| A4 | Users | List, create, edit role, suspend, offboard | FR-05, FR-10, FR-11 | R1 |
| A5 | Permissions | Role defaults, per-user toggles, stall assignment | FR-98, FR-99 | R1 (stall assignment R2) |
| A6 | Canteens, stalls, slots, closures | Create and edit; closures calendar | FR-13 to FR-16 | R1 |
| A7 | Prices and history | Direct price edit, price history | FR-19, FR-21 | R1 |
| A8 | Price approvals | Pending proposals, approve, reject with reason | FR-101 | R2 |
| A9 | Reconciliation | Daily totals by payment method, flagged differences | FR-89 | R1 |
| A10 | Reports | Sales, peak hours, wastage, schedules | FR-87, FR-88, FR-100, FR-94 | R1 (peak hours and schedules R2) |
| A11 | Staff performance | Figures with order counts | FR-100 | R2 |
| A12 | Complaints | Queue, assignment, thread, internal notes, close | FR-103 | R2 |
| A13 | Announcements | Compose, target, publish | FR-104 | R2 |
| A14 | Day-end review | Submitted close-outs, approve | FR-105 | R2 |
| A15 | Settings | Stock trigger, collection window, slot length, token limit, wallet cap, tax rate | FR-109 | R1 |
| A16 | Audit log | Filter and view | FR-106, FR-108 | R1 |

### 12.4 Navigation

- Student: bottom navigation on mobile (Home, Menu, Cart, Orders, Profile); sidebar on desktop.
- Staff: top navigation with Queue, Verify, Walk-in, Missed, Menu, Inventory, Reports. Items are hidden when the user lacks the permission.
- Admin: sidebar with Dashboard, Stalls, Orders, Users and Permissions, Prices, Reconciliation, Reports, Complaints, Announcements, Day-end, Settings, Audit.
- Shared status bar: canteen name, current recess, and connection state (live or reconnecting).

---

## 13. UI/UX Guidelines

1. Design system: our own colour tokens, type scale, spacing, and components. No copied designs.
2. Status colours always appear with text or an icon: Received (blue), Accepted (indigo), Preparing (amber), Ready (green), Collected (grey), Cancelled or Missed (red), Failed (red with label).
3. Stock colours always appear with a label: Sufficient (green), Running Low (amber), Low Stock (orange), Out of Stock (red).
4. Token display: large, high-contrast token on the confirmation, tracking, and counter screens.
5. Mobile first at 360 px width, then scale up.
6. Touch targets at least 44 by 44 px.
7. Every action shows a clear success or error message.
8. Empty states explain what to do next.
9. Loading states: skeleton screens for lists, progress indicator for payments.
10. Price changes shown to students are always the approved price.
11. Screens for actions the user is not permitted to use are hidden, and the server still rejects them.

---

## 14. Security, Privacy, and Data Retention

| Area | Measure |
|---|---|
| Passwords | Bcrypt or Argon2; minimum 8 characters; lockout after 5 failures (FR-08) |
| Admin access | TOTP two-factor authentication (FR-09) |
| Transport | HTTPS only; HSTS |
| Tokens | Access tokens last 15 minutes; refresh tokens stored securely and revocable |
| Authorisation | Permission check on every request; ownership checks for students' data |
| Input | Server-side validation; parameterised queries |
| Payments | No card data stored; gateway webhooks verified by signature; payment reference only |
| Idempotency | Idempotency keys on order creation and payments |
| Rate limiting | Login, OTP, checkout, and token verification |
| Audit | Append-only, enforced by database permissions (FR-107) |
| Logs | Actions logged; passwords, tokens, and payment secrets never logged |
| Retention | Orders and payments are kept for the university's financial retention period, set in system settings. Audit logs are kept for 3 years. |
| Deletion requests | Personal fields are replaced with a pseudonymous ID. Financial and audit records are kept as required (BR-19). |
| Dependencies | Automated dependency scanning in CI |

---

## 15. Testing Plan

| Level | Scope | Tools | Target |
|---|---|---|---|
| Unit | Wait estimation, availability calculation, status rules, wallet rules, token generation, duplicate guard | JUnit 5, Vitest | 80% of business logic |
| Integration | All API endpoints, permission checks, transactions | Testcontainers, Spring Boot Test | Every endpoint in Section 10 |
| Concurrency | Last-portion booking, duplicate checkout, token uniqueness | Multi-threaded tests | Zero oversold portions in 100 parallel requests |
| Component | Forms and key screens | React Testing Library | All R1 screens |
| End-to-end | Student order, staff queue, counter payment, admin reconciliation | Playwright | Four main journeys |
| Accessibility | WCAG 2.1 AA | axe-core, manual screen reader test | Zero critical issues |
| Performance | Design peak load | k6 | 300 sessions, 60 checkouts per minute, responses under 2 seconds |
| Security | Permission bypass attempts, IDOR, input validation | OWASP ZAP, manual review | No high-severity findings |
| Usability | Real students and staff | Test sessions | Objective O6 |

### 15.1 Key Test Scenarios

1. Student places an order; token is issued; staff queue shows it within 2 seconds.
2. Two students buy the last portion at the same time; only one succeeds.
3. Repeated checkout with the same idempotency key creates one order.
4. Identical cart within 2 minutes is blocked until confirmed.
5. Staff move an order through every status; the student sees each change live.
6. Prepaid order not collected within 15 minutes becomes Missed Pickup; staff release its portions.
7. Unpaid counter order not collected is cancelled with no charge.
8. Staff cancel a prepaid order with a reason; the wallet is credited.
9. Gateway payment pending for 5 minutes is marked failed and its portions are released.
10. Ingredient runs out; linked items become unavailable.
11. Staff without PRICE_EDIT attempt a price change through the API; the server refuses it and logs the attempt.
12. A student filters out peanut items; none appear.
13. A student requests another student's order; access is denied.
14. A student rates a collected order once; a second rating is rejected.
15. Admin changes a price; the student sees the new price for orders placed after the change, and the old price on earlier orders.
16. Wallet payment would make the balance negative; it is refused.
17. Closed day cannot be edited; a correction creates an adjustment entry.
18. Audit record cannot be updated or deleted through the application or database user.

---

## 16. Deployment and Operations

| Item | Plan |
|---|---|
| Environments | Development, staging (pilot demo), production |
| Containers | Docker images for the frontend and backend; Docker Compose locally |
| Configuration | Environment variables for database, JWT secret, gateway keys, SMTP settings |
| Database | MySQL with daily backups; restore tested monthly |
| CI/CD | Build and tests on every push; deploy to staging on merge to main |
| Monitoring | Application logs, error alerts, uptime check, database health |
| Demo data | Seed script creates sample canteens, stalls, slots, menu, and users for each role |
| Pilot | One canteen, two stalls, two weeks, with baseline measured in week 0 |

---

## 17. Development Plan

Estimated team size: 4 students. Dates are in weeks from project start.

### 17.1 Release R1 (MVP, all Must items)

| Week | Work | Deliverable |
|---|---|---|
| 1 | Repository, Docker, CI, design tokens, wireframes | Running skeleton apps |
| 2 | Accounts, verification, lockout, TOTP for Admins, permissions table | Login works for all roles |
| 3 | Canteens, stalls, slots, closures, menu, prices, price history, daily caps | Admin can set up a canteen |
| 4 | Ingredients, recipes, stock deduction, availability calculation, alerts | Stock flows through the system |
| 5 | Cart, checkout with idempotency and duplicate guard, wallet, counter payment, reservations | Students can order and pay |
| 6 | Tokens, QR, tracking, wait estimation, WebSocket updates, in-app notifications | Live tracking works |
| 7 | Staff queue, token verification, walk-in orders, cash recording, cancellations, missed pickups | Counter workflow complete |
| 8 | Admin dashboard, stall board, order search, permissions screen, reconciliation, audit log, settings | Admin features complete |
| 9 | Testing, accessibility fixes, security review, performance test | Release candidate |
| 10 | Deployment, user guides, demo data, documentation | R1 release |

### 17.2 Pilot

| Weeks | Work |
|---|---|
| 11 to 12 | Pilot in one canteen. Measure objectives O1 to O6. Calibrate wait estimation. Fix issues. |

### 17.3 Release R2 (Should and Could items)

| Week | Work |
|---|---|
| 13 | Staff price proposals and admin approval; staff-to-stall assignment |
| 14 | Batch updates, prep batches, delayed-order alerts, priority sorting; group orders and reorder |
| 15 | Complaints, announcements, feedback summaries, performance reports, CSV user import |
| 16 | Forecasting, forecast accuracy, peak-hour analysis, day-end close-out, PDF and scheduled reports, push and email notifications |

Milestones:
- M1 (week 2): all roles can log in.
- M2 (week 5): a full order can be placed and paid.
- M3 (week 7): live tracking and counter workflow work end to end.
- M4 (week 10): R1 release candidate passes acceptance.
- M5 (week 12): pilot results reviewed.
- M6 (week 16): R2 complete.

If R1 runs late, cut scope in this order: group orders (already in R2), then PDF exports, then peak-hour analysis. Never cut permissions, audit, idempotency, or stock consistency.

### 17.4 Track B Timeline (Hackathon)

| Step | Duration | Work |
|---|---|---|
| Setup | 20 minutes | Create project, run schema, configure environment |
| Core flow | 60 minutes | Menu, cart, checkout, tokens, staff queue, live updates |
| Card and money | 60 minutes | Tap-in, PIN, freeze, wallet, cash and demo payment |
| Expiry and admin | 45 minutes | No-show rule, stock return, prices, audit log |
| Test and rehearse | 45 minutes | Run the test checklist and the 90-second demo |

Cut order if time runs short: admin price edit, then audit view, then freeze. Never cut check-in, wallet balance protection, or the order transaction.

---

## 18. Team Roles, Risks, and Mitigations

### 18.1 Team

| Role | Responsibilities |
|---|---|
| Project lead | Scope control, requirements, pilot, report |
| Backend developer | APIs, transactions, payments, permissions, audit |
| Frontend developer | Student and staff screens, realtime, accessibility |
| UI/UX and QA | Design system, accessibility, test plans, usability sessions |

### 18.2 Risks

| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| Overselling the last portion | High | Medium | Transactions, row locks or version checks, concurrency tests (NFR-05) |
| Gateway delay or failure | High | Medium | Reservations with 5-minute timeout, webhook verification, clear failure messages |
| Scope too large for the timeline | High | High | Releases R1 and R2, scope cut order in Section 17.3 |
| Wrong recipes give wrong stock | High | Medium | Recipe check in pilot week 0; stock reconciliation at close |
| Students do not adopt | High | Medium | Pilot, three-tap ordering, counter payment option |
| Staff resist the workflow | Medium | Medium | Training; one-tap queue |
| Wait estimates inaccurate | Medium | Medium | Show range; calibrate in pilot (O2) |
| Live updates fail on weak networks | Medium | Medium | Automatic reconnection; state refresh on reload |
| Data loss | High | Low | Daily backups; monthly restore test |
| Accessibility gaps | Medium | Medium | Checks each sprint; testing with disabled students |
| Team member unavailable | Medium | Medium | Shared documentation; pairing on core modules |
| Admin accounts compromised | High | Low | TOTP, lockout, audit, least privilege |

---

## 19. Acceptance Criteria

### 19.1 R1 Acceptance

1. All R1 Must items work end to end.
2. A student registers, pre-orders, pays by wallet or counter, receives a token, tracks status, and collects the order.
3. Staff run the live queue, verify tokens, place walk-in orders, record counter payments, and cancel with reasons.
4. Missed pickups, cancellations, refunds, and closures behave according to Section 5.
5. Stock never goes negative, and the last portion cannot be oversold in concurrency tests.
6. Staff actions outside their permissions are refused by the server and logged.
7. Admins see all stalls and orders on one dashboard, change prices, and complete a daily reconciliation.
8. Audit records cannot be edited or deleted through the application or database user.
9. No critical or high-severity accessibility or security issues remain.
10. The system passes the design peak-load test.
11. Documentation is complete: user guide, admin guide, API documentation, and deployment guide.
12. Pilot results for objectives O1 to O6 are measured and reported.

### 19.2 R2 Acceptance

1. Staff price proposals are approved or rejected by admins, and students never see pending prices.
2. Staff are limited to their assigned stalls when restricted.
3. Group orders produce one token, with each member's sub-order paid separately.
4. Complaints can be submitted, assigned, and closed, with internal notes hidden from students.
5. A day-end close-out can be submitted, approved, and locked.
6. Forecast accuracy and peak-hour reports are available to staff and admins.

---

## 20. Glossary

| Term | Meaning |
|---|---|
| Token | Unique order identifier per canteen per day |
| Pickup slot | Time window chosen for collection, with a portion capacity |
| Collection window | 15 minutes after the slot time |
| Missed Pickup | Prepaid order not collected within the window |
| Recess | Scheduled break when most orders are placed |
| Recipe | Ingredients required for one portion of an item |
| Idempotency key | Client-generated key that ensures a repeated request creates one order |
| Permission code | Named right checked on the server for each staff or admin action |
| Reservation | Temporary hold on portions while a payment is pending |
| Day-end close-out | Daily sign-off of orders, cash, stock, and incidents |

---

## 21. Change Log: Review Findings Resolved

| # | Finding from review | Resolution in v2.0 |
|---|---|---|
| 1 | FR-14 (immediate price visibility) conflicted with FR-83 (approval) | Admins change prices directly in R1 (FR-19). Staff proposals with approval are R2 (FR-20, FR-101). Pending prices are never shown (BR-14). |
| 2 | API let staff change prices directly | Price endpoints require PRICE_EDIT (Admin only in R1) or PRICE_PROPOSE (R2). |
| 3 | API used role-based access, not permissions | Every staff endpoint lists its permission code (Section 10). |
| 4 | Wait formula used staff count and per-order prep times | Replaced with stall throughput and portions ahead (Section 7). |
| 5 | Stock deduction policy: default and rule disagreed | Trigger point is configurable, default Accepted, applied in one transaction (FR-27, BR-09). |
| 6 | Staff cancellation had no reason requirement | Mandatory reason code (FR-70, BR-05). |
| 7 | Scope omitted admin dashboard and other admin features | Scope in Section 1.4 lists them by release. |
| 8 | Cash recording was missing, but reconciliation depended on it | Payments table and counter payment screen (FR-48, FR-49, T5). |
| 9 | Walk-in and help-desk orders were missing | Added (FR-69, T4). |
| 10 | Duplicate order prevention was missing | Idempotency key and duplicate guard (FR-40, FR-41, BR-17). |
| 11 | Group order could not store members | group_order_members table and sub-orders (FR-45, Section 9.2). |
| 12 | No wallet rules | FR-51, FR-52, BR-15. |
| 13 | Missed-pickup charging policy undefined | FR-76 to FR-78, BR-07, BR-08. |
| 14 | Pickup capacity unit ambiguous | Capacity in portions, orders optional (FR-15, BR-02). |
| 15 | Tax, receipts not covered | Receipt (FR-43), tax line in settings (FR-109), tax compliance out of scope. |
| 16 | Language not defined | English in R1, resource files for later (NFR-17). |
| 17 | Push technology not chosen | Web Push with service worker in R2 (Section 8.2). |
| 18 | Token capacity not checked | 999 per day with daily limit 900 (FR-56, Section 6.2). |
| 19 | Two sources of stock truth | Ingredients are the source; availability is calculated (BR-10). |
| 20 | No version column for locking | Version columns on concurrent tables (Section 9.4). |
| 21 | Audit immutability relied on app rules | Database permissions enforce it (FR-107). |
| 22 | Deletion versus audit retention conflict | Pseudonymisation rule (BR-19, Section 14). |
| 23 | Backend and frontend modules omitted admin features | Added to Sections 8.3 and 8.4. |
| 24 | WebSocket topics omitted admin features | Added dashboard, stall, and stock topics (Section 11). |
| 25 | Duplicate stall status endpoint | Merged into /admin/dashboard (Section 10.10). |
| 26 | Student screens missing complaints and announcements | Added S14 and S15 (R2). |
| 27 | Accessibility not a functional requirement | Added FR-110 to FR-114. |
| 28 | Objectives had no targets | Measurable objectives with baseline and targets (Section 1.3). |
| 29 | Load figure unjustified | Stated as an estimate to confirm in the pilot (NFR-03). |
| 30 | Timeline excluded admin scope | Two releases, R1 in 10 weeks and R2 in 4 weeks, with scope cut order (Section 17). |
| 31 | Requirement IDs had suffixes and gaps | Renumbered sequentially FR-01 to FR-114. |
| 32 | Admin features lacked a priority split | Each item is tagged with its release. |
| 33 | Forecast and reports mixed into the MVP | Forecast and advanced reports moved to R2 (FR-90 to FR-94). |
| 34 | Payment and wallet screens were not separate | Wallet screen S10 and counter screen T5 added. |
| 35 | Requirement count stated as FR-109 | Corrected to FR-114. |
| 36 | S12 release tag did not match FR-114 | S12 split into R1 and R2 parts. |
| 37 | Dashboard showed delayed orders in R1 but delayed alerts are R2 | Delayed widget moved to R2 (FR-95, A1). |
| 38 | Missed-pickup release to stock for cooked food | Restock only if preparation never started and item is restock-eligible (FR-76, BR-20). |
| 39 | Stock reversal on cancellation undefined | BR-20 added. |
| 40 | Reserved portions versus slot capacity undefined | BR-21 added. |
| 41 | Staff scope in R1 undefined | BR-24 added. |
| 42 | Token letter assignment undefined | Admin assigns a 1 or 2 letter code per canteen (Section 6.2). |
| 43 | Stock trigger fixed at Accepted | Configurable: Placed, Accepted, or Completed (FR-27, D-2). |
| 44 | Hackathon build used a different stack and rules | Section 8.5, FR-H01 to FR-H10, BR-22, BR-23, Sections 9.5 and 17.4. |
| 45 | Hackathon no-show rule (80/20) conflicted with FR-76 | Recorded as open decision D-1 with both options. |
| 46 | Demo expiry could skip the grace period in any build | Restricted to demo mode (FR-H08, D-6). |
| 47 | Packaged snacks could never be restocked (status flow forced preparation) | Accepted to Ready allowed for restock-eligible packaged items (FR-H11, BR-25, D-9). |
| 48 | Track B lacked menu add and edit, student queue tracking, and admin KPIs | Added FR-H12, FR-H13, FR-H14. |
| 49 | Demo grace-period skip was not gated in the database | Server refuses forced expiry unless demo_mode is on (FR-H08). Verified. |
| 50 | Track B functions had no automated verification | Behaviour test suite added (Section 24). 20 checks, 0 failures on PostgreSQL 16. |
| 51 | Required functions were covered only indirectly in Track B | Explicit requirements FR-H15 to FR-H20 added; Section 25 maps all ten functions. |

---

## 23. Open Decisions

These decisions need approval from the team before the build starts. The recommended option is listed first.

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D-1 | No-show refund | (a) No automatic refund (Track A FR-76). (b) 80% refund, 20% kept (Track B). | Choose one rule for both tracks and state it in the report. The Track B demo uses (b). |
| D-2 | When stock is deducted | Placed, Accepted, or Completed | Placed for Track B (prevents overselling in the demo). Accepted for Track A unless waste is a concern. |
| D-3 | Grace period start | After pickup slot (Track A) or after READY (Track B) | After READY for prepared food. Apply to both tracks. |
| D-4 | Lunch tap-in requirement | Required (Track B) or not required | Keep for Track B. Decide for Track A. |
| D-5 | Stack per track | Two tracks (Section 8.5) or one track only | Keep both: Track B for the demo, Track A for the report and the long-term product. |
| D-6 | Demo expiry control | Always available, or only in demo mode | Demo mode only. Never in production. |
| D-7 | Token code format | 1 or 2 letter canteen code plus 3 digits | Use the NC-001 style for Track B, and the same format for Track A. |
| D-8 | Payment provider for Track A | Razorpay, Stripe, or other (region dependent) | Choose after confirming the university's payment policy. |
| D-9 | Packaged snacks skip preparation | Required preparation step, or Accepted to Ready allowed for packaged snacks | Decided for Track B: allowed for packaged snacks. Expiry then returns them to stock (BR-20, BR-25). Track A still to decide. |

Known implementation gap (must be fixed before any non-demo use): the database function that expires orders currently lets staff skip the grace period in any environment. FR-H08 requires this to be gated by demo mode (decision D-6).

---

## 24. Verification Record (Track B)

| Item | Result |
|---|---|
| Schema loads with zero errors on PostgreSQL 16 | Pass |
| Schema re-run on an existing database (upgrade) | Pass |
| Behaviour tests (roles, check-in, wallet, stock, idempotency, freeze, status flow, expiry 80/20, restock, demo gating, cancel, queue position, menu management, dashboard, audit access) | 20 pass, 0 fail |
| Token sequence per day | NC-001 to NC-006 in order |
| Client bundle (all screens and imports) | Compiles |
| Browser run of screens against a live Supabase project | Not yet done |
| Realtime updates in a browser | Not yet done |
| Playwright end-to-end and axe-core accessibility | Not yet done |

Test files: `tests/00_supabase_stand_in.sql` (minimal stand-in for Supabase auth and roles) and `tests/01_behaviour_tests.sql`. Run them on a local PostgreSQL only; they are not run against a live Supabase project.

Limits of the verification: the stand-in does not reproduce Supabase's auth service or realtime. The wait estimate is a rule of thumb and has not been calibrated against real waiting times.

---

## 25. Coverage of the Ten Required Functions

| # | Required function | Track A (university) | Track B (Namma Canteen) | Built and tested in Track B |
|---|---|---|---|---|
| 1 | Student registration and login | FR-01 to FR-04, FR-07 | FR-H15, FR-H01 to FR-H03 | Yes (database) |
| 2 | Digital menu management | FR-08 to FR-11, FR-17 | FR-H12, FR-H11 | Yes (database) |
| 3 | Food availability and pricing updates | FR-12 to FR-15, FR-19 | FR-H17 | Yes (database) |
| 4 | Cart and order placement | FR-27 to FR-35 | FR-H16, FR-H05 | Yes (database) |
| 5 | Automatic token generation | FR-43 to FR-45 | FR-H10 | Yes (sequence NC-001 to NC-006) |
| 6 | Live order queue management | FR-50, FR-56 | FR-H18 | Queue query yes; live refresh not yet tested in browser |
| 7 | Order status updates | FR-51, FR-46 | FR-H19 | Yes (database) |
| 8 | Student order tracking | FR-46, FR-47 | FR-H13 | Yes (database) |
| 9 | Order history | FR-49 | FR-H20 | Yes (database, isolation tested) |
| 10 | Canteen admin dashboard | FR-78, FR-78a, FR-78b | FR-H14 | Yes (database) |

Track A requirements are in the build plan for the university system (Sections 1 to 20). Track B requirements are built now and verified in Section 24.
