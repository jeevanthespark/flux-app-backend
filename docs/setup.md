# Backend Setup & Configuration

This guide helps you configure your environment variables and set up the backend REST API locally.

---

## 1. Prerequisites

Before starting, ensure you have:
- **Node.js** ≥ 18.0.0
- **Docker** and **Docker Compose** (if using containerized development)
- **MongoDB** v7+ (if running bare-metal on your host machine)

---

## 2. Local Development Setup

### Option A: Running with Docker (Recommended)
You can run the backend and its MongoDB dependencies inside a containerized setup. Navigate to the `backend/` directory:

```bash
# Build and start the production-like containers (Backend + MongoDB + Mongo-Express)
docker compose up --build

# Run the containers in background
docker compose up -d

# Check live logs
docker compose logs -f
```

The containerized backend will bind to **http://localhost:5000**.
The Docker Compose orchestration maps the MongoDB database and Mongo Express dashboard to your host.

### Option B: Running Locally (Bare-Metal)
If you prefer running directly on your host machine:

```bash
# 1. Install dependencies
npm install

# 2. Duplicate env template
cp .env.example .env

# 3. Configure env variables (ensure local MONGODB_URI is set)
# Make sure MONGODB_URI=mongodb://localhost:27017/ecommerce
# and AUTH_MODE=local

# 4. Start your local MongoDB database
mongod --dbpath /path/to/data

# 5. Start the development server (runs ts-node-dev with hot reloading)
npm run dev
```

---

## 3. Environment Variables

Create a `.env` file at the root of the `backend/` directory. Here are the variables you can configure:

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `5000` | Port for the Express server to listen on. |
| `NODE_ENV` | No | `development` | Environment mode (`development`, `production`, `test`). |
| `AUTH_MODE` | **Yes** | `local` | `local` for dev authentication bypass; `azure` for production Entra ID check. |
| `MONGODB_URI` | **Yes** | — | MongoDB connection string (e.g., `mongodb://localhost:27017/ecommerce`). |
| `CORS_ORIGIN` | No | `http://localhost:3000` | Whitelisted origins for requests. |
| `AZURE_TENANT_ID` | Yes (in Azure mode) | — | Azure Entra ID Tenant ID. |
| `AZURE_CLIENT_ID` | Yes (in Azure mode) | — | Backend API application registration Client ID. |
| `AZURE_CLIENT_SECRET` | Yes (in Azure mode) | — | Backend application secret. |
| `JWT_AUDIENCE` | Yes (in Azure mode) | — | Expected audience scope (`api://{client-id}`). |
| `APPINSIGHTS_CONNECTION_STRING` | No | — | Application Insights instrumentation key for production. |
| `AZURE_APPCONFIG_CONNECTION_STRING` | No | — | Connection string for Azure App Configuration. |

> **Note:** In local mode (`AUTH_MODE=local`), all Azure-related parameters (Entra ID, App Configuration, Application Insights) are safely ignored, preventing networking timeouts.
