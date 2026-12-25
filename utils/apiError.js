export const apiError = (res, statusCode, success, message) =>
  res.status(statusCode).json({ success, message });
