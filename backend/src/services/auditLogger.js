export function logAudit(
  db,
  {
    userId = null,
    organizationId = null,
    action,
    entityType,
    entityId = null,
    req = null,
    metadata = {},
  }
) {
  const ip =
    req?.headers?.["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
    req?.ip ||
    req?.socket?.remoteAddress ||
    "127.0.0.1";
  const userAgent = req?.headers?.["user-agent"] || "unknown";

  db.prepare(
    `INSERT INTO audit_logs (
      user_id, organization_id, action, entity_type, entity_id,
      ip_address, user_agent, metadata, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId ?? null,
    organizationId ?? null,
    action,
    entityType,
    entityId != null ? String(entityId) : null,
    ip,
    userAgent,
    JSON.stringify(metadata ?? {}),
    new Date().toISOString()
  );
}

export function auditAccessDenied(db, req, reason, entityType, entityId = null) {
  logAudit(db, {
    userId: req.user?.id ?? null,
    organizationId: req.user?.organization_id ?? null,
    action: "access_denied",
    entityType,
    entityId,
    req,
    metadata: {
      reason,
      method: req.method,
      path: req.originalUrl,
    },
  });
}
