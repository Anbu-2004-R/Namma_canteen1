# Namma Canteen — UI & Motion Guide

## Design Tokens

Defined in `src/index.css` via Tailwind CSS v4 `@theme` and preserved across all student, staff, and admin workspaces:

- **Typography (2+1 system)**
  - Display headings (`h1`–`h4`): `Plus Jakarta Sans` (`--font-display`, `-0.02em` tracking)
  - Body & UI copy: `DM Sans` (`--font-sans`)
  - Tokens, prices, timestamps, IDs: `IBM Plex Mono` (`--font-mono`, `tabular-nums`)
- **Warm neutral surfaces**
  - Canvas: `#faf9f6` (`bg-canvas`)
  - Card surface: `#ffffff` (`bg-surface`)
  - Subtle band: `#f3f2ee` (`bg-surface-subtle`)
  - Hairline border: `#e5e2dc` (`border-line`), strong `#cfcbc2` (`border-line-strong`)
  - Ink: `#1a1816` (`text-ink`), secondary `#4e4a44`, muted `#66615a`
- **Brand & action accents**
  - Brand amber/orange: `#c24e0c` (`bg-brand`), hover `#9f3f08`, soft `#fff4ed`
  - Primary action blue: `#1d4ed8` (`bg-action`), hover `#1e40af`, soft `#eff6ff`
  - Semantic status tones (WCAG AA compliant): `success` (`#15803d`), `info` (`#1d4ed8`), `indigo` (`#4338ca`), `warning` (`#9a4d08`), `low-stock` (`#b44309`), `danger` (`#b91c1c`)
- **Elevation**: single-elevation card shadow (`--shadow-card`) and drawer shadow (`--shadow-drawer`).

## Layout & Responsive Breakpoints

- **Desktop shell width**: `StudentLayout`, `SidebarShell`, `AuthLayout`, and `WorkspaceOverviewPage` use `max-w-[1440px]` with responsive horizontal padding (`px-4 sm:px-6 lg:px-10`).
- **Student workspace**: 3-zone sticky top bar (brand mark, navigation links, cart drawer trigger & account link), adaptive menu grid (`1` col mobile → `2` sm → `3` lg → `4` xl on `StudentMenuPage`), and slide-over `CartDrawer`.
- **Staff & Admin workspaces**: persistent desktop sidebar + top utility bar with live notification badge and sign-out button; on mobile (`< lg`), collapses into an animated `SlideDrawer`. `StaffLiveQueuePage` expands to `xl:grid-cols-3` on wide screens.
- **Visual discipline**: zero static pill chips on metadata, no `border-l-4` accent stripes, no decorative pulsing dots, semantic status indicators (`OrderStatusIndicator`, `PaymentStatusIndicator`, `StockStatusIndicator`), and tabular numerals on all KPIs and tables.
- **Auth & honesty**: unauthenticated visitors can browse public routes (`/`, `/student`, `/student/menu`, `/student/queue-forecast`, `/student/cart`, `/login`, `/register`). Private routes redirect cleanly to `/login?returnTo=...&role=...`. Wrong-role visitors receive an explicit access-restricted view. UPI/GPay and campus wallet payments remain clearly labeled as Track B demo payments with no real money transfer.

## Motion System (`motion/react`)

All motion primitives live in `src/components/motion.tsx` and are wrapped globally in `<MotionConfig reducedMotion="user">` inside `src/App.tsx`. Only compositor-friendly properties (`transform`, `opacity`) are animated.

| Primitive / Component | Behavior | Timing & Easing |
|---|---|---|
| `MOTION_EASE` | Shared cubic-bezier `[0.22, 1, 0.36, 1]` | — |
| `PageTransition` | Subtle route enter (`y: 6 -> 0`, `opacity: 0 -> 1`) | `0.22s` |
| `FadeIn` | Section entrance (`y: 8 -> 0`, optional delay) | `0.26s` |
| `StaggerList` / `StaggerItem` | Coordinated card/row reveal | `0.04s` stagger |
| `AnimatedNumber` | Smooth numeric roll-up for KPI values in `StatCard` | `0.45s` |
| `SlideDrawer` | Animated backdrop + slide-in panel (left sidebar, right `CartDrawer`) | `0.24s` |
| `Modal` | `AnimatePresence` fade + slight scale (`0.97 -> 1`) | `0.18s` |
| `ToastViewport` | `AnimatePresence` slide-in/out stacked notifications | `0.2s` |
| `Button` | Tactile press feedback (`active:scale-[0.98]`) | Instant |
| `OrderTimeline` | Animated progress bar fill and step indicators | `0.3s` |
| `TokenQrPass` | Crisp reveal with signed `TOKEN|SIGNATURE` display | `0.24s` |
| `Skeleton` / `PageSkeleton` | Subtle loading placeholders during initial workspace sync | Shimmer |
| Live queue highlight | Brief ring highlight on newly arrived `recentOrderIds` | Auto-cleared |

When the operating system enables `prefers-reduced-motion: reduce`, both `<MotionConfig reducedMotion="user">` and the CSS media query in `src/index.css` collapse animations and transitions automatically.
