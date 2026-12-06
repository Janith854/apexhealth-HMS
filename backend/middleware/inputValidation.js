const plainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
const allowedQueryKeys = new Set([
  'date',
  'department',
  'doctor',
  'limit',
  'page',
  'patientId',
  'search',
  'specialization',
  'status',
]);

const validateSafeValue = (value, depth = 0) => {
  if (depth > 8) {
    return 'Request data is nested too deeply.';
  }
  if (Array.isArray(value)) {
    if (value.length > 100) {
      return 'Request arrays may contain at most 100 items.';
    }
    for (const item of value) {
      const error = validateSafeValue(item, depth + 1);
      if (error) return error;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    if (!plainObject(value)) {
      return 'Request data must contain plain JSON objects.';
    }
    for (const [key, nestedValue] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.') || ['__proto__', 'prototype', 'constructor'].includes(key)) {
        return 'Request contains an invalid field name.';
      }
      const error = validateSafeValue(nestedValue, depth + 1);
      if (error) return error;
    }
    return null;
  }
  if (typeof value === 'string' && value.length > 10000) {
    return 'Request strings may contain at most 10000 characters.';
  }
  return null;
};

const validateInput = (req, res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !plainObject(req.body)) {
    return res.status(400).json({ message: 'Request body must be a JSON object.' });
  }

  const bodyError = validateSafeValue(req.body || {});
  if (bodyError) {
    return res.status(400).json({ message: bodyError });
  }

  for (const [key, value] of Object.entries(req.query)) {
    if (!allowedQueryKeys.has(key)) {
      return res.status(400).json({ message: `Unsupported query parameter: ${key}` });
    }
    if (typeof value !== 'string' || value.length > 1000) {
      return res.status(400).json({ message: 'Query parameters must be single strings of at most 1000 characters.' });
    }
  }
  return next();
};

module.exports = validateInput;
