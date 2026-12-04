import jwt from "jsonwebtoken";
import { config } from "../config/index.js";
import { getDb } from "../db/database.js";
import { auditAccessDenied } from "../services/auditLogger.js";
import { AppError } from "../utils/response.js";

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      organization_id: user.organization_id ?? null,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export function tryDecodeToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
}

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return next(new AppError(401, "Authentication required."));
  }

  const token = header.slice(7).trim();
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(new AppError(401, "Invalid or expired authentication token."));
  }

  const db = getDb();
  const user = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(payload.sub);

  if (!user || !user.is_active) {
    return next(new AppError(401, "User account is inactive or missing."));
  }

  let org = null;
  if (user.organization_id) {
    org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(user.organization_id);
    if (!org || org.status !== "active") {
      return next(
        new AppError(403, "Your organization is suspended or unavailable.")
      );
    }
  }

  req.user = user;
  req.org = org;
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, "Authentication required."));
    }
    if (!allowedRoles.includes(req.user.role)) {
      auditAccessDenied(
        getDb(),
        req,
        `Role '${req.user.role}' lacks permission`,
        "route",
        req.originalUrl
      );
      return next(
        new AppError(403, "Forbidden: insufficient role permissions.")
      );
    }
    return next();
  };
}

export function isConsortiumAdmin(user) {
  return user?.role === "consortium_admin";
}

export function assertSameOrgOrAdmin(db, req, targetOrgId, entityType, entityId = null) {
  if (isConsortiumAdmin(req.user)) {
    return;
  }
  if (!req.user?.organization_id || Number(req.user.organization_id) !== Number(targetOrgId)) {
    auditAccessDenied(
      db,
      req,
      "Cross-organization access denied",
      entityType,
      entityId
    );
    throw new AppError(403, "Forbidden: cross-organization access denied.");
  }
}
