# E-Commerce Backend API

A production-ready Node.js/Express REST API for e-commerce, built with TypeScript and MongoDB. Integrates with Azure Entra ID for authentication, Azure Application Insights for monitoring, and Azure App Configuration for feature flags.

---

## 📖 Project Documentation

Detailed guides and manuals are organized inside the [docs/](./docs/) directory:

- 🧱 **[Architecture & Design](./docs/architecture.md)** — What the app does, tech stack detail, routing layers, data models, error handling, and performance optimizations.
- ⚙️ **[Setup & Configuration](./docs/setup.md)** — Prerequisites, local environment variables, setup instructions (Docker vs bare-metal).
- 🔑 **[Authentication & Roles](./docs/auth.md)** — In-depth look at local dev auth mocks, production Azure Entra ID validation, and RBAC rules.
- 🧪 **[Testing Manual](./docs/testing.md)** — Test runner overview, Jest setup, in-memory MongoDB servers, and test execution details.

---

## 🛠️ Quick Start

### 1. Prerequisite Checks
Ensure you have Node.js (≥18.0.0) installed and a local MongoDB instance running, or use Docker Compose.

### 2. Fast Local Run (Bare-Metal)
```bash
# 1. Install dependencies
npm install

# 2. Configure variables
cp .env.example .env

# 3. Spin up development server
npm run dev
```
The server will start at **http://localhost:5000**.

### 3. Run Tests
```bash
npm test
```

---

## 📂 Project Structure

```
backend/
├── docs/               # Modular markdown documentation
├── src/
│   ├── app.ts          # Express app configurations
│   ├── server.ts       # Server listener and DB hooks
│   ├── config/         # DB, app insights, feature flags
│   ├── middleware/     # RBAC, errorHandler, authentication
│   ├── models/         # Mongoose schemas
│   ├── routes/         # REST endpoints
│   ├── services/       # Pure business logic services
│   └── utils/          # Logger implementation
├── tests/              # Jest test suites
├── Dockerfile          # Production multi-stage Docker build
├── Dockerfile.dev      # Hot-reload Docker build
├── package.json
└── tsconfig.json
```
