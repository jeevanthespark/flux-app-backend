# Backend Authentication, Identity & RBAC

This document details the authentication strategies, role models, and route protection rules enforced by the backend API.

---

## 1. Authentication Modes

The backend supports two authentication modes toggled via the `AUTH_MODE` environment variable.

### Local Development Mode (`AUTH_MODE=local`)
In local mode, the application runs fully offline with no connection to Azure needed:
- The backend interceptor expects an Authorization header in the format `Bearer dev-{role}` (e.g., `Bearer dev-admin`).
- On incoming requests, the local auth handler creates a mock user inside MongoDB on the fly (e.g. `dev-admin@local.dev`).
- Dev users are cached inside an in-memory `Map` to avoid database queries on subsequent calls.
- Role switching is immediate by sending a different bearer token.

### Azure Entra ID Mode (`AUTH_MODE=azure`)
In production, the backend validates JWTs signed by Azure Entra ID:
1. Validates the signature using keys obtained from the public Azure JWKS endpoint: `https://login.microsoftonline.com/{tenant-id}/discovery/v2.0/keys`.
2. Validates parameters such as expiry (`exp`), issuer (`iss`), and audience (`aud`).
3. Extracts the unique `oid` (Object ID) and `preferred_username` to identify the user.
4. Automatically synchronizes the user profile in MongoDB (`syncUserFromToken`), generating a user record on their first successful sign-in.

---

## 2. Role-Based Access Control (RBAC)

The application enforces hierarchical roles using custom middleware:

| Role | Permissions |
|------|-------------|
| `normal` | Can query products, edit their own cart, and place/cancel orders. |
| `premium` | All normal privileges plus access to exclusive membership offers. |
| `admin` | Full control over inventory, user blocking, changing user roles, editing products, and updating order fulfillment states. |

### RBAC Middlewares
Enforced in route configurations (`src/routes/`):
- `validateToken`: Rejects requests missing valid authentication.
- `checkNotBlocked`: Blocks users whose Mongoose user record has `isBlocked: true`.
- `requireAdmin`: Validates that the active token belongs to an `admin`.
- `requirePremiumOrAdmin`: Permits access only to `premium` and `admin` roles.
- `requireOwnerOrAdmin(id)` Matches request params or body identifiers to ensure the authenticated user owns the resource, or has an `admin` role.
