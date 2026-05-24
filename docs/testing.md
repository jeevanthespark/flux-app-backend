# Backend Testing Framework

This document outlines the testing architecture, tools, and execution procedures for the E-Commerce Backend sub-project.

---

## 1. Test Architecture

The backend test suite is composed of unit and integration tests.
- **Test Runner:** Jest
- **Database Isolation:** `mongodb-memory-server` spins up a lightweight, isolated MongoDB instance in-memory for each test run. This ensures tests are completely stateless and do not read/write to your physical development database.
- **Route Testing:** Supertest simulates HTTP requests against the Express routing pipeline without starting the actual HTTP socket listener.
- **Coverage Tooling:** Istanbul (built into Jest) provides coverage reports.

---

## 2. Test Structure

Tests are located in the `tests/` directory and mirror the application directory structure:
```
tests/
├── middleware/          # Midleware pipeline tests (auth, RBAC checks)
├── routes/              # Supertest integration tests for REST routes
└── services/            # Pure logic checks (cart additions, order creation)
```

---

## 3. Running Tests

Execute the following commands from the `backend/` directory:

```bash
# Run all tests
npm test

# Run tests and generate HTML coverage reports
npm test -- --coverage

# Run tests in interactive watch mode
npm run test:watch

# Execute a specific test file
npx jest tests/services/cartService.test.ts
```

---

## 4. Coverage Goals

We target a minimum of **90% coverage** across services, middlewares, and route controllers to guarantee system stability and prevent regressions.
