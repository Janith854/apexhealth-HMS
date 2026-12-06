const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.status = 404;
  next(error);
};

const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  let status = error.status || error.statusCode || 500;
  let message = status >= 500 ? 'Internal server error.' : error.message;

  if (error.type === 'entity.parse.failed' || error instanceof SyntaxError && 'body' in error) {
    status = 400;
    message = 'Request body contains invalid JSON.';
  } else if (error.name === 'ValidationError' || error.name === 'CastError') {
    status = 400;
    message = error.message;
  } else if (error.code === 11000) {
    status = 409;
    message = 'A record with the supplied unique value already exists.';
  }

  if (status >= 500) {
    console.error(error);
  }
  return res.status(status).json({ message });
};

module.exports = { notFound, errorHandler };
