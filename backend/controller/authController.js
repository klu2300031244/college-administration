const { generateToken } = require('../utils/generateToken');
const { sendSuccess } = require('../utils/responseHandler');
const { findUserByEmail } = require('../utils/userLookup');
const { MODEL_BY_ROLE } = require('../middleware/authMiddleware');
const { AppError } = require('../middleware/errorMiddleware');

/**
 * POST /api/auth/login
 */
async function login(req, res) {
  const { email, password } = req.body || {};

  if (!email || typeof email !== 'string' || !email.trim()) {
    throw new AppError('Email address is required.', 400);
  }

  if (!password || typeof password !== 'string') {
    throw new AppError('Password is required.', 400);
  }

  const user = await findUserByEmail(email, { includePassword: true });
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = generateToken({
    id: user._id.toString(),
    role: user.role,
    email: user.email,
  });

  return sendSuccess(res, 200, 'Login successful.', {
    token,
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res) {
  return sendSuccess(res, 200, 'Authenticated user retrieved.', {
    user: req.user.document,
  });
}

/**
 * POST /api/auth/change-password
 */
async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body || {};

  if (!currentPassword || typeof currentPassword !== 'string') {
    throw new AppError('Current password is required.', 400);
  }

  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    throw new AppError('New password must be at least 6 characters long.', 400);
  }

  if (currentPassword === newPassword) {
    throw new AppError('New password must be different from your current password.', 400);
  }

  const Model = MODEL_BY_ROLE[req.user.role];
  const user = await Model.findById(req.user.id).select('+password');
  if (!user) {
    throw new AppError('User account not found.', 404);
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    throw new AppError('Current password is incorrect.', 401);
  }

  user.password = newPassword;
  await user.save();

  return sendSuccess(res, 200, 'Password changed successfully.');
}

module.exports = {
  login,
  getMe,
  changePassword,
};
