export class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} statusCode
   */
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found`
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  // Handle PostgreSQL unique constraint or foreign key errors gracefully
  if (err && err.code === '23505') {
    return res.status(409).json({ error: 'Duplicate record violates a unique constraint' });
  }
  if (err && err.code === '23503') {
    return res.status(400).json({ error: 'Referenced record does not exist' });
  }

  console.error('[FreshMart API Error]', err);
  return res.status(500).json({ error: 'Internal server error' });
}
