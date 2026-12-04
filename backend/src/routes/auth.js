import bcrypt from "bcryptjs";
import express from "express";
import { z } from "zod";
import { getDb } from "../db/database.js";
import {
  requireAuth,
  signAuthToken,
  tryDecodeToken,
} from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { auditAccessDenied, logAudit } from "../services/auditLogger.js";
import {
  AppError,
  sendSuccess,
  serializeOrganizationFull,
  serializeUser,
} from "../utils/response.js";

const router = express.Router();

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email(),
    password: z.string().min(8).max(128),
    password_confirmation: z.string().min(8).max(128),
    organization_id: z.number().int().positive().nullable().optional(),
    role: z
      .enum(["consortium_admin", "org_admin", "analyst", "auditor"])
      .optional(),
  })
  .refine((data) => data.password === data.password_confirmation, {
    message: "Passwords do not match.",
    path: ["password_confirmation"],
  });

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

router.post("/register", validateBody(registerSchema), (req, res) => {
  const db = getDb();
  const { name, email, password, organization_id, role } = req.validated;
  const targetRole = role || "analyst";

  if (targetRole !== "analyst") {
    const decoded = tryDecodeToken(req);
    const requester = decoded
      ? db.prepare("SELECT * FROM users WHERE id = ?").get(decoded.sub)
      : null;

    if (!requester || requester.role !== "consortium_admin") {
      auditAccessDenied(
        db,
        req,
        `Unprivileged user attempted to register role '${targetRole}'`,
        "user",
        email
      );
      throw new AppError(
        403,
        "Only consortium_admin can create privileged roles."
      );
    }
  }

  const existing = db
    .prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)")
    .get(email);
  if (existing) {
    throw new AppError(422, "Validation failed.", {
      email: ["Email address is already registered."],
    });
  }

  let org = null;
  if (organization_id != null) {
    org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(organization_id);
    if (!org) {
      throw new AppError(422, "Validation failed.", {
        organization_id: ["Referenced organization does not exist."],
      });
    }
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const now = new Date().toISOString();

  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, organization_id, role, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    )
    .run(name, email.toLowerCase(), passwordHash, organization_id ?? null, targetRole, now);

  const createdUser = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(result.lastInsertRowid);
  const token = signAuthToken(createdUser);

  logAudit(db, {
    userId: createdUser.id,
    organizationId: createdUser.organization_id,
    action: "register",
    entityType: "user",
    entityId: createdUser.id,
    req,
    metadata: { role: createdUser.role },
  });

  return sendSuccess(res, {
    status: 201,
    message: "User registered successfully.",
    data: {
      user: serializeUser(createdUser),
      organization: serializeOrganizationFull(org),
      token,
    },
  });
});

router.post("/login", validateBody(loginSchema), (req, res) => {
  const db = getDb();
  const { email, password } = req.validated;

  const user = db
    .prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)")
    .get(email);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    logAudit(db, {
      userId: user?.id ?? null,
      organizationId: user?.organization_id ?? null,
      action: "login_failed",
      entityType: "user",
      entityId: email,
      req,
      metadata: { reason: "invalid_credentials" },
    });
    throw new AppError(401, "Invalid email or password.");
  }

  if (!user.is_active) {
    logAudit(db, {
      userId: user.id,
      organizationId: user.organization_id,
      action: "login_failed",
      entityType: "user",
      entityId: user.id,
      req,
      metadata: { reason: "inactive_user" },
    });
    throw new AppError(403, "User account is inactive.");
  }

  let org = null;
  if (user.organization_id) {
    org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(user.organization_id);
    if (!org || org.status !== "active") {
      logAudit(db, {
        userId: user.id,
        organizationId: user.organization_id,
        action: "login_failed",
        entityType: "organization",
        entityId: user.organization_id,
        req,
        metadata: { reason: "suspended_organization" },
      });
      throw new AppError(403, "Organization is suspended.");
    }
  }

  const token = signAuthToken(user);

  logAudit(db, {
    userId: user.id,
    organizationId: user.organization_id,
    action: "login",
    entityType: "user",
    entityId: user.id,
    req,
  });

  return sendSuccess(res, {
    status: 200,
    message: "Authenticated successfully.",
    data: {
      user: serializeUser(user),
      organization: serializeOrganizationFull(org),
      token,
    },
  });
});

router.post("/logout", requireAuth, (req, res) => {
  const db = getDb();
  logAudit(db, {
    userId: req.user.id,
    organizationId: req.user.organization_id,
    action: "logout",
    entityType: "user",
    entityId: req.user.id,
    req,
  });

  return sendSuccess(res, {
    status: 200,
    message: "Logged out successfully.",
    data: null,
  });
});

router.get("/me", requireAuth, (req, res) => {
  return sendSuccess(res, {
    status: 200,
    message: "Current user retrieved.",
    data: {
      user: serializeUser(req.user),
      organization: serializeOrganizationFull(req.org),
    },
  });
});

export default router;
