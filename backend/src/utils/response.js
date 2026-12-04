export class AppError extends Error {
  constructor(status, message, errors = {}) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export function sendSuccess(
  res,
  { status = 200, message = "Success", data = null, meta = {} } = {}
) {
  return res.status(status).json({
    success: true,
    message,
    data,
    meta,
  });
}

export function sendError(
  res,
  { status = 400, message = "Request failed", errors = {}, meta = {} } = {}
) {
  return res.status(status).json({
    success: false,
    message,
    data: null,
    meta,
    errors,
  });
}

export function parseJsonSafe(str, fallback = {}) {
  if (typeof str !== "string") return str ?? fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function serializeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    organization_id: user.organization_id ?? null,
    role: user.role,
    is_active: Boolean(user.is_active),
    created_at: user.created_at,
  };
}

export function serializeOrganizationFull(org) {
  if (!org) return null;
  return {
    id: org.id,
    name: org.name,
    type: org.type,
    registration_number: org.registration_number,
    country: org.country,
    city: org.city,
    contact_email: org.contact_email,
    description: org.description,
    status: org.status,
    created_at: org.created_at,
  };
}

export function serializeOrganizationPublic(org) {
  if (!org) return null;
  return {
    id: org.id,
    name: org.name,
    type: org.type,
    city: org.city,
    status: org.status,
  };
}

export function serializeDatasetFull(ds) {
  if (!ds) return null;
  return {
    id: ds.id,
    organization_id: ds.organization_id,
    name: ds.name,
    description: ds.description,
    domain: ds.domain,
    record_count: ds.record_count,
    schema_metadata: parseJsonSafe(ds.schema_metadata, []),
    data_period_start: ds.data_period_start,
    data_period_end: ds.data_period_end,
    access_level: ds.access_level,
    status: ds.status,
    last_refreshed_at: ds.last_refreshed_at,
  };
}

export function serializeDatasetCatalog(ds, orgName) {
  const schema = parseJsonSafe(ds.schema_metadata, []);
  const columnNames = Array.isArray(schema)
    ? schema.map((col) => (typeof col === "string" ? col : col?.name)).filter(Boolean)
    : [];

  return {
    id: ds.id,
    organization_id: ds.organization_id,
    organization_name: orgName,
    name: ds.name,
    domain: ds.domain,
    record_count: ds.record_count,
    data_period_start: ds.data_period_start,
    data_period_end: ds.data_period_end,
    access_level: ds.access_level,
    status: ds.status,
    columns: columnNames,
  };
}
