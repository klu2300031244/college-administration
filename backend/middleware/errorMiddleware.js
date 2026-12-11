const { sendError } = require('../utils/responseHandler');

class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} statusCode
   * @param {Array<string>} [errors]
   */
  constructor(message, statusCode = 500, errors = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
  }
}

/**
 * Centralized error handler for HTTP routes and middleware.
 * @param {import('http').ServerResponse} res
 * @param {Error} error
 */
function handleError(res, error) {
  if (error instanceof AppError) {
    return sendError(res, error.statusCode, error.message, error.errors);
  }

  if (error.name === 'ValidationError') {
    const messages = Object.values(error.errors).map((item) => item.message);
    return sendError(res, 400, messages[0] || 'Validation failed.', messages);
  }

  if (error.name === 'CastError') {
    return sendError(res, 400, `Invalid ${error.path || 'identifier'} format.`);
  }

  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern || error.keyValue || {})[0] || 'field';
    const labelMap = {
      email: 'Email address',
      rollNumber: 'Roll number',
      employeeId: 'Employee ID',
    };
    const label = labelMap[field] || field;
    return sendError(res, 409, `${label} already exists.`);
  }

  if (error.name === 'TokenExpiredError') {
    return sendError(res, 401, 'Authentication token has expired. Please log in again.');
  }

  if (error.name === 'JsonWebTokenError' || error.name === 'NotBeforeError') {
    return sendError(res, 401, 'Invalid authentication token.');
  }

  if (error.isBodyParseError) {
    return sendError(res, error.statusCode || 400, error.message);
  }

  console.error('Unhandled server error:', error);
  return sendError(res, 500, 'An unexpected internal server error occurred.');
}

module.exports = {
  AppError,
  handleError,
};
