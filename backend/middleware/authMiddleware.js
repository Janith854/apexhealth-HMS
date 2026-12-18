const jwt = require('jsonwebtoken');
const User = require('../models/user');

// Verify JWT token and ensure user is still active
const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorized: No token provided.' });
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('role isActive').lean();

    if (!user) {
      return res.status(401).json({ message: 'Not authorized: User no longer exists.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ message: 'Account has been deactivated. Please contact Admin.' });
    }

    req.user = { id: decoded.id, role: user.role };
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Not authorized: Invalid or expired token.' });
    }
    return next(error);
  }
};

// Role-based access control
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied: Role '${req.user?.role}' is not permitted to perform this action.`,
      });
    }
    return next();
  };
};

module.exports = { protect, authorizeRoles };
