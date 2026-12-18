# 🍽️ Namma Canteen
### University Canteen Pre-Ordering and Queue Management System

Namma Canteen is a smart university canteen management platform designed to simplify food ordering, reduce waiting time, improve canteen operations, and provide a better experience for students, staff, and administrators.

The platform allows students to browse menus, order food in advance, receive digital tokens, track order status, and make payments through supported payment methods. Canteen staff can manage incoming orders and food availability, while administrators can monitor operations through a centralized dashboard.

---

## 📌 Project Overview

Traditional university canteens often face problems such as:

- Long queues during peak hours.
- Delays in food preparation and collection.
- Difficulty managing orders manually.
- Lack of real-time food availability information.
- Food wastage due to missed pickups.
- Difficulty tracking daily sales and canteen performance.

Namma Canteen addresses these challenges through a centralized digital ordering and management system.

## 🎯 Project Objectives

- Reduce student waiting time.
- Enable advance food ordering.
- Generate automatic digital order tokens.
- Provide real-time order tracking.
- Simplify canteen staff operations.
- Improve stock and wastage management.
- Provide administrators with operational insights.
- Support secure user authentication and role-based access.

## 👥 User Roles

### 1. Student
- Register and log in.
- Browse canteen menus.
- View food prices and availability.
- Add food items to cart.
- Place orders in advance.
- Receive digital order tokens.
- Track live order status.
- View order history.
- Access digital wallet and payment options.
- Receive notifications.

### 2. Canteen Staff
- View incoming orders.
- Accept and manage orders.
- Update food preparation status.
- Manage walk-in orders.
- Verify order collection.
- Update food availability.
- Manage stock and wastage.
- Handle missed pickups.

### 3. Administrator
- Manage students and staff permissions.
- Monitor canteen operations.
- View dashboard statistics.
- Monitor orders and payments.
- Track inventory and wastage.
- View sales reports.
- Monitor audit logs.
- Manage canteens, stalls, and menu operations.

## ✨ Key Features

| Feature | Description |
|---|---|
| User Authentication | Secure registration and login |
| Digital Menu | View food items, prices, and availability |
| Pre-Ordering | Place orders before reaching the counter |
| Digital Tokens | Automatic unique order token generation |
| Live Queue | Monitor active orders |
| Order Tracking | Track preparation and collection status |
| Digital Wallet | Manage student wallet transactions |
| Payment Management | Wallet, demo UPI, and counter cash workflows |
| QR Verification | Verify order collection |
| Stock Management | Track available food stock |
| Wastage Management | Record food wastage |
| Missed Pickups | Manage uncollected orders |
| Notifications | Receive important order updates |
| Admin Dashboard | Monitor canteen performance |
| Reports | View operational and financial information |
| Audit Logs | Maintain records of important activities |

## 🛠️ Technology Stack

### Track B — Current Development / Demonstration

- Frontend: React.js
- Programming Language: TypeScript
- Build Tool: Vite
- Styling: Tailwind CSS
- Backend: Supabase
- Database: PostgreSQL
- Authentication: Supabase Auth
- Database Security: Row Level Security (RLS)
- Real-time Updates: Supabase Realtime
- Database Functions: PostgreSQL functions
- Version Control: Git and GitHub

### Track A — Future Full University Deployment

- Backend: Java 17+
- Framework: Spring Boot 3
- Security: Spring Security and JWT
- Database: MySQL 8
- ORM: Spring Data JPA
- Database Migration: Flyway
- Real-time Communication: WebSocket with STOMP

Track A and Track B are separate implementation paths. Track B is the current demonstration implementation, while Track A represents the future full-scale university deployment architecture.

## 🔄 Order Workflow

1. Student logs in.
2. Student browses the menu.
3. Student adds items to the cart.
4. Student selects a payment method.
5. System validates and places the order.
6. System generates a unique order token.
7. Staff receives the order.
8. Staff accepts and prepares the order.
9. Staff updates the order to Ready.
10. Student receives a notification.
11. Student collects the order.
12. Staff verifies collection.

### Order Statuses

- Received
- Accepted
- Preparing
- Ready
- Collected
- Cancelled
- Missed Pickup
- Failed
- Pending Payment

## 🏗️ System Architecture

The application follows a modular architecture:

```text
Namma Canteen
      |
      v
React Frontend
      |
      v
Frontend Service Layer
      |
      v
Supabase Backend
      |
      +---- Authentication
      |
      +---- PostgreSQL Database
      |
      +---- Database Functions
      |
      +---- Row Level Security
      |
      +---- Realtime Services
```

The frontend service layer is designed to keep application screens independent of the backend provider, supporting future migration to the Track A architecture.

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm
- Git
- GitHub account
- Supabase project for live backend integration

### Installation

Clone the repository:

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

Navigate into the project:

```bash
cd namma-canteen
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Build the application:

```bash
npm run build
```

Run the development server using the URL shown in your terminal.

### Environment Configuration

Create a `.env.local` file in the project root and configure the required Supabase values:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Never commit private service-role keys, database passwords, or other secrets to GitHub.

## 🔐 Security

Security is an important part of Namma Canteen.

- Role-based access control.
- Secure authentication.
- Database-level Row Level Security.
- Server-side validation of important transactions.
- Secure wallet transaction processing.
- Protection against duplicate payment operations.
- Audit logging for critical activities.
- Secure order collection verification.

## 📊 Development Roadmap

| Phase | Development |
|---|---|
| Phase 0 | Project inspection and backup |
| Phase 1 | Database and backend foundation |
| Phase 2 | Authentication and user management |
| Phase 3 | Menu, cart, and ordering |
| Phase 4 | Tokens, queue, and order tracking |
| Phase 5 | Wallet, payments, and staff operations |
| Phase 6 | Admin dashboard and reports |
| Phase 7 | Integration, testing, and deployment |

## 🧪 Testing

The project requires testing of:

- Registration and login.
- Role-based permissions.
- Menu and availability updates.
- Order placement.
- Token generation.
- Wallet transactions.
- Staff order management.
- Missed pickup handling.
- QR verification.
- Realtime updates.
- Admin reports.
- Security and database policies.

Live integration and deployment testing must be completed before production use.

## 🔮 Future Enhancements

- Real payment gateway integration.
- Advanced demand forecasting.
- Ingredient-level inventory management.
- Smart food recommendations.
- Advanced analytics.
- Multi-campus support.
- Mobile application.
- Advanced queue prediction.
- Automated stock replenishment.

## 📁 Project Structure

The exact structure depends on the current implementation.

```text
namma-canteen/
│
├── public/
├── src/
│   ├── components/
│   ├── pages/
│   ├── layouts/
│   ├── services/
│   ├── hooks/
│   ├── context/
│   ├── types/
│   └── assets/
│
├── supabase/
│   ├── migrations/
│   └── functions/
│
├── .env.example
├── .gitignore
├── package.json
├── index.html
├── tsconfig.json
├── vite.config.ts
└── README.md
```

This is an illustrative structure. Actual folders and files may differ.

## 👨‍💻 Project Information

**Project Name:** Namma Canteen

**Project Category:** University Canteen Management System

**Project Type:** Web Application

**Primary Users:** Students, Canteen Staff, Administrators

**Current Development Track:** Track B

**Future Architecture:** Track A

## 📄 License

The licensing terms for this project have not yet been specified. All rights remain with the project owner until a license is selected.

---

### Namma Canteen

**Order Smart. Skip the Queue. Enjoy Your Food.**
