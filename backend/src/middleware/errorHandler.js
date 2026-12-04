import { AppError, sendError } from "../utils/response.js";

export function notFoundHandler(_req, res) {
  return sendError(res, {
    status: 404,
    message: "Endpoint not found.",
    errors: {},
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, {
      status: err.status,
      message: err.message,
      errors: err.errors ?? {},
    });
  }

  if (err?.type === "entity.parse.failed") {
    return sendError(res, {
      status: 400,
      message: "Malformed JSON request body.",
      errors: { body: ["Invalid JSON syntax."] },
    });
  }

  const status = Number(err?.status || 500);
  const message =
    status >= 500 ? "Internal server error." : err?.message || "Request failed.";
  if (status >= 500) {
    console.error("[ConsortiumIQ Error]", err);
  }
  return sendError(res, {
    status,
    message,
    errors: {},
  });
}
