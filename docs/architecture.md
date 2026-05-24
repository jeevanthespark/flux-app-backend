# Backend Architecture & Design

This document details the software architecture, technical stack, data models, error handling, and performance optimizations of the E-Commerce Backend API.

---

## 1. What the App Does
The backend sub-project is a production-ready Express REST API serving the core features of the E-Commerce website:
- **Product & Inventory Management:** Serves product catalogs, handles search/filtering/pagination, and allows admins to track and update stock levels.
- **Cart Management:** Performs cart calculations, item additions, updates, and removals with transactional consistency.
- **Checkout & Order Processing:** Handles order generation, validates user addresses, applies available discount codes, deducts inventory transactionally, and tracks order fulfillment lifecycles.
- **Access Controls:** Protects resources by matching users to their authenticated roles (`normal`, `premium`, `admin`).

---

## 2. Tech Stack

| Category | Technology | Description |
|----------|-----------|-------------|
| **Runtime** | Node.js ≥ 18, TypeScript 5.3 | Secure and strongly-typed JS execution environment |
| **Framework** | Express 4.18 | Minimalist web framework for routing and middleware |
| **Database** | MongoDB 7 (Mongoose 8 ODM) | Schema-based modeling for MongoDB data objects |
| **Authentication** | Azure Entra ID & Local Auth Bypass | Real OAuth JWT checks vs. local token mocks |
| **Observability** | Application Insights & Winston | Live logs, performance telemetry, and metrics |
| **Security** | Helmet & CORS | Header security hardening and resource sharing gates |

---

## 3. Application Design & Architecture

The API follows a strict **Route → Service → Model** layered architecture:

```
┌──────────────────────────────────────────────────────────────┐
│                       Express Server                         │
├──────────────────────────────────────────────────────────────┤
│  Middleware Pipeline                                         │
│  ┌──────────┐ ┌──────────┐ ┌────────────┐ ┌──────────────┐  │
│  │  Helmet   │→│  CORS    │→│  Morgan    │→│ Body Parser  │  │
│  └──────────┘ └──────────┘ └────────────┘ └──────────────┘  │
│       ↓                                                      │
│  ┌────────────────────┐  ┌───────────────┐  ┌────────────┐  │
│  │ Maintenance Mode   │→ │ Auth (Entra/  │→ │   RBAC     │  │
│  │ (Feature Flag)     │  │  Local)       │  │            │  │
│  └────────────────────┘  └───────────────┘  └────────────┘  │
│       ↓                                                      │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  Routes (REST API Layer)                             │    │
│  └──────────────────────────────────────────────────────┘    │
│       ↓                                                      │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  Services (Business Logic Layer)                     │    │
│  └──────────────────────────────────────────────────────┘    │
│       ↓                                                      │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  Models (Mongoose Database Schemas)                  │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
```

- **Routes:** Handle HTTP concerns like URL parameters, parsing, validating payloads via `express-validator`, and constructing HTTP responses.
- **Services:** Contain the pure business logic of the application (e.g., verifying stock, calculating total amounts, applying discounts). They are kept decoupled from Express `req` and `res` objects.
- **Models:** Define schemas, indexes, and validation rules for Mongoose.
- **Middleware:** Cross-cutting concerns like validation, error mapping, telemetry reporting, and role verification.

---

## 4. Data Models

We use Mongoose schemas to represent our database objects:
- **User:** Azure ID (`azureId`), email, display name, role (`normal`/`premium`/`admin`), and block status (`isBlocked`).
- **Product:** Title, description, price, discounted price, category, imageUrl, stock, and active visibility.
- **Cart:** Matches a `userId` to a sub-array of items containing product IDs and quantities.
- **Order:** Tracks the user, items purchased, totals, discount applied, final price, shipping address, and order status (`pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`).
- **Offer:** Stores name, description, discount rules (`percentage`/`fixed`), minimum constraints, validity periods, premium-only flags, and max usage counts.

---

## 5. Performance Optimizations

The following structural optimizations are implemented to ensure fast API responses:
- **Batch Queries:** Rather than querying MongoDB sequentially (N+1 queries) for cart items, the codebase batch-loads records via `Product.find({ _id: { $in: ids } })`.
- **Atomic Cart Mutations:** Cart updates directly return populated data rather than making a separate, downstream lookup query.
- **In-Memory Caching:** Dev tokens and users are cached in a simple JS `Map` to bypass Mongoose operations completely on successive requests.
- **App Config TTL:** Feature flags are cached for 60 seconds (TTL) rather than querying Azure App Configuration on every HTTP request.
- **Lean Mongoose Queries:** `.lean()` is used for read-only database operations to avoid instantiation overhead for full Mongoose Documents.

---

## 6. Error Handling

We use centralized middleware to format errors into standard JSON structures. All async handlers are wrapped to bubble exceptions up to the central handler.
- Standard structure returned on failure:
  ```json
  {
      "error": "Descriptive error message",
      "code": "ERROR_CODE",
      "details": { ... }
  }
  ```
- Custom error subclasses include `BadRequestError` (400), `UnauthorizedError` (401), `ForbiddenError` (403), `NotFoundError` (404), `ValidationError` (422), and `ConflictError` (409).
