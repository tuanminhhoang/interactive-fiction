export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err?.code === "P2002") {
    return res.status(409).json({ error: "A record with these values already exists." });
  }

  if (err?.code === "P2025") {
    return res.status(404).json({ error: "Record not found." });
  }

  if (err?.code === "P2003") {
    return res.status(409).json({
      error: "Cannot complete this operation while a related record still references this scene.",
    });
  }
  const status = err?.status ?? err?.statusCode;
  if (Number.isInteger(status) && status >= 400 && status < 500) {
    return res.status(status).json({ error: err.message || "Request failed." });
  }

  console.error(err);
  return res.status(500).json({ error: "Internal server error." });
}
