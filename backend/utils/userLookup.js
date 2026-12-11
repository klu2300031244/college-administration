const Admin = require('../models/admin');
const Faculty = require('../models/faculty');
const Student = require('../models/student');
const { AppError } = require('../middleware/errorMiddleware');

const USER_MODELS = [Admin, Faculty, Student];

/**
 * Find a user across Admin, Faculty, and Student collections by email.
 * @param {string} email
 * @param {{ includePassword?: boolean }} [options]
 */
async function findUserByEmail(email, { includePassword = false } = {}) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    return null;
  }

  for (const Model of USER_MODELS) {
    const query = Model.findOne({ email: normalizedEmail });
    if (includePassword) {
      query.select('+password');
    }
    const user = await query;
    if (user) {
      return user;
    }
  }

  return null;
}

/**
 * Ensure an email address is unique across Admin, Faculty, and Student collections.
 * @param {string} email
 * @param {string|null} [excludeId]
 */
async function ensureEmailUnique(email, excludeId = null) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    return;
  }

  for (const Model of USER_MODELS) {
    const existing = await Model.findOne({ email: normalizedEmail }).select('_id');
    if (existing && existing._id.toString() !== String(excludeId || '')) {
      throw new AppError('Email address is already registered in the system.', 409);
    }
  }
}

module.exports = {
  findUserByEmail,
  ensureEmailUnique,
};
