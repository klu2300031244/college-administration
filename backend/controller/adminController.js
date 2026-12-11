const Student = require('../models/student');
const Faculty = require('../models/faculty');
const { sendSuccess } = require('../utils/responseHandler');
const { ensureEmailUnique } = require('../utils/userLookup');
const { AppError } = require('../middleware/errorMiddleware');

/**
 * GET /api/admin/dashboard
 */
async function getDashboard(_req, res) {
  const [totalStudents, totalFaculty, departmentWiseStudents, recentStudents, recentFaculty] =
    await Promise.all([
      Student.countDocuments(),
      Faculty.countDocuments(),
      Student.aggregate([
        { $group: { _id: '$department', count: { $sum: 1 } } },
        { $project: { _id: 0, department: '$_id', count: 1 } },
        { $sort: { count: -1, department: 1 } },
      ]),
      Student.find().sort({ createdAt: -1 }).limit(5),
      Faculty.find().sort({ createdAt: -1 }).limit(5),
    ]);

  return sendSuccess(res, 200, 'Admin dashboard data retrieved.', {
    dashboard: {
      totalStudents,
      totalFaculty,
      departmentWiseStudents,
      recentStudents,
      recentFaculty,
    },
  });
}

/**
 * GET /api/admin/profile
 */
async function getProfile(req, res) {
  return sendSuccess(res, 200, 'Admin profile retrieved.', {
    profile: req.user.document,
  });
}

/**
 * PUT /api/admin/profile
 */
async function updateProfile(req, res) {
  const { name, email, role, password } = req.body || {};

  if (role !== undefined || password !== undefined) {
    throw new AppError('Role or password cannot be modified from this endpoint.', 400);
  }

  const admin = req.user.document;

  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) {
      throw new AppError('Admin name cannot be empty.', 400);
    }
    admin.name = name.trim();
  }

  if (email !== undefined) {
    if (typeof email !== 'string' || !email.trim()) {
      throw new AppError('Email address cannot be empty.', 400);
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail !== admin.email) {
      await ensureEmailUnique(normalizedEmail, admin._id);
      admin.email = normalizedEmail;
    }
  }

  await admin.save();

  return sendSuccess(res, 200, 'Admin profile updated successfully.', {
    profile: admin,
  });
}

module.exports = {
  getDashboard,
  getProfile,
  updateProfile,
};
