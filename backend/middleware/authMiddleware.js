const jwt = require('jsonwebtoken');
const Admin = require('../models/admin');
const Faculty = require('../models/faculty');
const Student = require('../models/student');
const { AppError } = require('./errorMiddleware');

const MODEL_BY_ROLE = {
  admin: Admin,
  faculty: Faculty,
  student: Student,
};

/**
 * Verify Bearer JWT token and load the authenticated user record.
 * Attaches req.user on success or throws an AppError (401).
 * @param {import('http').IncomingMessage} req
 */
async function authenticate(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please provide a valid Bearer token.', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token is missing.', 401);
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('Server JWT configuration is missing.', 500);
  }

  const decoded = jwt.verify(token, secret);
  const Model = MODEL_BY_ROLE[decoded.role];

  if (!Model || !decoded.id) {
    throw new AppError('Invalid authentication token payload.', 401);
  }

  const user = await Model.findById(decoded.id);
  if (!user) {
    throw new AppError('Account no longer exists or is unauthorized.', 401);
  }

  req.user = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    document: user,
  };
}

module.exports = {
  authenticate,
  MODEL_BY_ROLE,
};
