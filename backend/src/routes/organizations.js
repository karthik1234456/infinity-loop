import bcrypt from "bcryptjs";
import express from "express";
import { z } from "zod";
import { getDb } from "../db/database.js";
import {
  assertSameOrgOrAdmin,
  isConsortiumAdmin,
  requireAuth,
  requireRole,
} from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { auditAccessDenied, logAudit } from "../services/auditLogger.js";
import {
  AppError,
  sendSuccess,
  serializeOrganizationFull,
  serializeOrganizationPublic,
  serializeUser,
} from "../utils/response.js";

const router = express.Router();

const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(160),
  type: z.enum(["bank", "hospital"]),
  registration_number: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(80).default("India"),
  city: z.string().trim().min(2).max(80),
  contact_email: z.string().trim().email(),
  description: z.string().trim().max(500).optional().default(""),
});

const updateOrgSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  country: z.string().trim().min(2).max(80).optional(),
  contact_email: z.string().trim().email().optional(),
  description: z.string().trim().max(500).optional(),
});

const statusSchema = z.object({
  status: z.enum(["active", "suspended"]),
});

const assignOrCreateUserSchema = z.object({
  user_id: z.number().int().positive().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  password: z.string().min(8).max(128).optional(),
  role: z
    .enum(["consortium_admin", "org_admin", "analyst", "auditor"])
    .default("analyst"),
});

router.get("/", requireAuth, (req, res) => {
  const db = getDb();
  const orgs = db.prepare("SELECT * FROM organizations ORDER BY id ASC").all();

  if (isConsortiumAdmin(req.user)) {
    return sendSuccess(res, {
      message: "Organizations retrieved.",
      data: orgs.map(serializeOrganizationFull),
      meta: { total: orgs.length },
    });
  }

  const formatted = orgs
    .filter((o) => o.id === req.user.organization_id || o.status === "active")
    .map((o) =>
      o.id === req.user.organization_id
        ? { ...serializeOrganizationFull(o), is_own: true }
        : { ...serializeOrganizationPublic(o), is_own: false }
    );

  return sendSuccess(res, {
    message: "Organization directory retrieved.",
    data: formatted,
    meta: { total: formatted.length },
  });
});

router.post(
  "/",
  requireAuth,
  requireRole("consortium_admin"),
  validateBody(createOrgSchema),
  (req, res) => {
    const db = getDb();
    const body = req.validated;

    const dup = db
      .prepare("SELECT id FROM organizations WHERE registration_number = ?")
      .get(body.registration_number);
    if (dup) {
      throw new AppError(422, "Validation failed.", {
        registration_number: ["Registration number already exists."],
      });
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO organizations (
          name, type, registration_number, country, city, contact_email, description, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
      )
      .run(
        body.name,
        body.type,
        body.registration_number,
        body.country,
        body.city,
        body.contact_email,
        body.description,
        now
      );

    const created = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(result.lastInsertRowid);

    logAudit(db, {
      userId: req.user.id,
      organizationId: created.id,
      action: "organization_created",
      entityType: "organization",
      entityId: created.id,
      req,
      metadata: { name: created.name, type: created.type },
    });

    return sendSuccess(res, {
      status: 201,
      message: "Organization created.",
      data: serializeOrganizationFull(created),
    });
  }
);

router.get("/:id", requireAuth, (req, res) => {
  const db = getDb();
  const org = db
    .prepare("SELECT * FROM organizations WHERE id = ?")
    .get(req.params.id);

  if (!org) {
    throw new AppError(404, "Organization not found.");
  }

  assertSameOrgOrAdmin(db, req, org.id, "organization", org.id);

  return sendSuccess(res, {
    message: "Organization details retrieved.",
    data: serializeOrganizationFull(org),
  });
});

router.put(
  "/:id",
  requireAuth,
  requireRole("consortium_admin", "org_admin"),
  validateBody(updateOrgSchema),
  (req, res) => {
    const db = getDb();
    const org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(req.params.id);

    if (!org) {
      throw new AppError(404, "Organization not found.");
    }

    assertSameOrgOrAdmin(db, req, org.id, "organization", org.id);

    const patch = req.validated;
    db.prepare(
      `UPDATE organizations
       SET name = ?, city = ?, country = ?, contact_email = ?, description = ?
       WHERE id = ?`
    ).run(
      patch.name ?? org.name,
      patch.city ?? org.city,
      patch.country ?? org.country,
      patch.contact_email ?? org.contact_email,
      patch.description ?? org.description,
      org.id
    );

    const updated = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(org.id);

    logAudit(db, {
      userId: req.user.id,
      organizationId: org.id,
      action: "organization_updated",
      entityType: "organization",
      entityId: org.id,
      req,
    });

    return sendSuccess(res, {
      message: "Organization updated.",
      data: serializeOrganizationFull(updated),
    });
  }
);

router.get(
  "/:id/users",
  requireAuth,
  requireRole("consortium_admin", "org_admin"),
  (req, res) => {
    const db = getDb();
    const org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(req.params.id);

    if (!org) {
      throw new AppError(404, "Organization not found.");
    }

    assertSameOrgOrAdmin(db, req, org.id, "organization", org.id);

    const users = db
      .prepare("SELECT * FROM users WHERE organization_id = ? ORDER BY id ASC")
      .all(org.id);

    return sendSuccess(res, {
      message: "Organization users retrieved.",
      data: users.map(serializeUser),
      meta: { total: users.length },
    });
  }
);

router.post(
  "/:id/users",
  requireAuth,
  requireRole("consortium_admin", "org_admin"),
  validateBody(assignOrCreateUserSchema),
  (req, res) => {
    const db = getDb();
    const org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(req.params.id);

    if (!org) {
      throw new AppError(404, "Organization not found.");
    }

    assertSameOrgOrAdmin(db, req, org.id, "organization", org.id);

    const body = req.validated;
    if (body.role === "consortium_admin" && !isConsortiumAdmin(req.user)) {
      auditAccessDenied(
        db,
        req,
        "org_admin attempted to assign consortium_admin role",
        "user"
      );
      throw new AppError(403, "Only consortium_admin can assign consortium_admin role.");
    }

    if (body.user_id) {
      const targetUser = db
        .prepare("SELECT * FROM users WHERE id = ?")
        .get(body.user_id);
      if (!targetUser) {
        throw new AppError(404, "User not found.");
      }
      db.prepare("UPDATE users SET organization_id = ?, role = ? WHERE id = ?").run(
        org.id,
        body.role,
        targetUser.id
      );
      const updated = db
        .prepare("SELECT * FROM users WHERE id = ?")
        .get(targetUser.id);
      logAudit(db, {
        userId: req.user.id,
        organizationId: org.id,
        action: "org_user_assigned",
        entityType: "user",
        entityId: updated.id,
        req,
      });
      return sendSuccess(res, {
        status: 201,
        message: "User assigned to organization.",
        data: serializeUser(updated),
      });
    }

    if (!body.name || !body.email || !body.password) {
      throw new AppError(422, "Validation failed.", {
        email: ["Provide user_id OR name, email, and password."],
      });
    }

    const dup = db
      .prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)")
      .get(body.email);
    if (dup) {
      throw new AppError(422, "Validation failed.", {
        email: ["Email address is already in use."],
      });
    }

    const hash = bcrypt.hashSync(body.password, 10);
    const result = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, organization_id, role, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        body.name,
        body.email.toLowerCase(),
        hash,
        org.id,
        body.role,
        new Date().toISOString()
      );

    const created = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(result.lastInsertRowid);

    logAudit(db, {
      userId: req.user.id,
      organizationId: org.id,
      action: "org_user_created",
      entityType: "user",
      entityId: created.id,
      req,
    });

    return sendSuccess(res, {
      status: 201,
      message: "User created in organization.",
      data: serializeUser(created),
    });
  }
);

router.patch(
  "/:id/status",
  requireAuth,
  requireRole("consortium_admin"),
  validateBody(statusSchema),
  (req, res) => {
    const db = getDb();
    const org = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(req.params.id);

    if (!org) {
      throw new AppError(404, "Organization not found.");
    }

    db.prepare("UPDATE organizations SET status = ? WHERE id = ?").run(
      req.validated.status,
      org.id
    );
    const updated = db
      .prepare("SELECT * FROM organizations WHERE id = ?")
      .get(org.id);

    logAudit(db, {
      userId: req.user.id,
      organizationId: org.id,
      action: "organization_status_updated",
      entityType: "organization",
      entityId: org.id,
      req,
      metadata: { status: req.validated.status },
    });

    return sendSuccess(res, {
      message: "Organization status updated.",
      data: serializeOrganizationFull(updated),
    });
  }
);

export default router;
