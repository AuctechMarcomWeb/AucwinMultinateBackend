import { HttpError } from "../utils/http.js";

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  console.error(`[${req.method} ${req.originalUrl}]`, err?.message || err);

  // Known HTTP errors (thrown via bad(), forbidden(), notFound())
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      statusCode: err.status,
      success: false,
      message: err.message,
      code: err.code,
      data: null,
    });
  }

  // Mongoose validation error
  if (err?.name === "ValidationError") {
    const first = Object.values(err.errors)[0];
    console.error(
      "[ValidationError details]",
      JSON.stringify({
        path: first?.path,
        kind: first?.kind,
        value: first?.value,
        allPaths: Object.keys(err.errors),
      }),
    );
    const msg =
      first?.kind === "enum"
        ? `Invalid value for ${first.path}`
        : first?.message || "Invalid data";
    return res.status(400).json({
      statusCode: 400,
      success: false,
      message: msg,
      code: "validation",
      data: null,
    });
  }

  // Mongoose cast error (bad ObjectId)
  if (err?.name === "CastError") {
    console.error(
      "[CastError details]",
      JSON.stringify({
        path: err.path,
        kind: err.kind,
        value: err.value,
        reason: err.reason?.message,
      }),
    );
    return res.status(400).json({
      statusCode: 400,
      success: false,
      message: `Invalid value for ${err.path}`,
      code: "validation",
      data: null,
    });
  }

  // Duplicate key
  if (err?.code === 11000)
    return res.status(409).json({
      statusCode: 409,
      success: false,
      message: "A record with these details already exists.",
      code: "duplicate",
      data: null,
    });

  // Multer file size
  if (err?.code === "LIMIT_FILE_SIZE")
    return res.status(413).json({
      statusCode: 413,
      success: false,
      message: "File is too large.",
      code: "too_large",
      data: null,
    });

  // JSON parse error
  if (err?.type === "entity.parse.failed")
    return res.status(400).json({
      statusCode: 400,
      success: false,
      message: "Invalid JSON",
      code: "bad_json",
      data: null,
    });

  // Default 500
  const status = err?.statusCode || err?.status || 500;
  return res.status(typeof status === "number" ? status : 500).json({
    statusCode: status,
    success: false,
    message: err?.message || "Internal Server Error",
    data: null,
  });
};
