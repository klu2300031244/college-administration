const { AppError } = require('./errorMiddleware');

/**
 * Create a role authorization middleware function.
 * @param {...string} allowedRoles
 * @returns {(req: import('http').IncomingMessage) => Promise<void>}
 */
function authorize(...allowedRoles) {
  return async function checkRole(req) {
    if (!req.user) {
      throw new AppError('Authentication required.', 401);
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError('Access denied. You do not have permission to perform this action.', 403);
    }
  };
}

module.exports = { authorize };
