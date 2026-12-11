const Faculty = require('../models/faculty');
const Student = require('../models/student');
const { sendSuccess } = require('../utils/responseHandler');
const { ensureEmailUnique } = require('../utils/userLookup');
const { escapeRegex } = require('../utils/requestUtils');
const { AppError } = require('../middleware/errorMiddleware');

const FACULTY_PROTECTED_FIELDS = ['employeeId', 'department', 'role', 'email', 'password'];

/**
 * GET /api/faculty/dashboard
 */
async function getFacultyDashboard(req, res) {
  const [totalStudents, departmentWiseStudents, recentStudents] = await Promise.all([
    Student.countDocuments(),
    Student.aggregate([
      { $group: { _id: '$department', count: { $sum: 1 } } },
      { $project: { _id: 0, department: '$_id', count: 1 } },
      { $sort: { count: -1, department: 1 } },
    ]),
    Student.find().sort({ createdAt: -1 }).limit(5),
  ]);

  return sendSuccess(res, 200, 'Faculty dashboard data retrieved.', {
    dashboard: {
      faculty: req.user.document,
      totalStudents,
      departmentWiseStudents,
      recentStudents,
    },
  });
}

/**
 * GET /api/faculty
 */
async function getAllFaculty(req, res) {
  const { search, department } = req.query || {};
  const filter = {};

  if (search && search.trim()) {
    const safeRegex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: safeRegex }, { employeeId: safeRegex }];
  }

  if (department && department.trim() && department.trim().toLowerCase() !== 'all') {
    filter.department = new RegExp(`^${escapeRegex(department.trim())}$`, 'i');
  }

  const faculty = await Faculty.find(filter).sort({ createdAt: -1 });

  return sendSuccess(res, 200, 'Faculty records retrieved.', {
    count: faculty.length,
    faculty,
  });
}

/**
 * GET /api/faculty/:id
 */
async function getFacultyById(req, res) {
  const faculty = await Faculty.findById(req.params.id);
  if (!faculty) {
    throw new AppError('Faculty member not found.', 404);
  }

  return sendSuccess(res, 200, 'Faculty details retrieved.', { faculty });
}

/**
 * POST /api/faculty
 */
async function createFaculty(req, res) {
  const { name, email, password, employeeId, department, designation, phone } = req.body || {};

  if (!password || typeof password !== 'string' || password.length < 6) {
    throw new AppError('Password is required and must be at least 6 characters.', 400);
  }

  await ensureEmailUnique(email);

  const faculty = await Faculty.create({
    name,
    email,
    password,
    employeeId,
    department,
    designation,
    phone,
    role: 'faculty',
  });

  return sendSuccess(res, 201, 'Faculty member created successfully.', { faculty });
}

/**
 * PUT /api/faculty/:id
 */
async function updateFaculty(req, res) {
  const faculty = await Faculty.findById(req.params.id);
  if (!faculty) {
    throw new AppError('Faculty member not found.', 404);
  }

  const { name, email, password, employeeId, department, designation, phone } = req.body || {};

  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (normalizedEmail !== faculty.email) {
      await ensureEmailUnique(normalizedEmail, faculty._id);
    }
    faculty.email = normalizedEmail;
  }

  if (name !== undefined) faculty.name = name;
  if (employeeId !== undefined) faculty.employeeId = employeeId;
  if (department !== undefined) faculty.department = department;
  if (designation !== undefined) faculty.designation = designation;
  if (phone !== undefined) faculty.phone = phone;

  if (password !== undefined && String(password).trim() !== '') {
    if (String(password).length < 6) {
      throw new AppError('Password must be at least 6 characters.', 400);
    }
    faculty.password = password;
  }

  await faculty.save();

  return sendSuccess(res, 200, 'Faculty member updated successfully.', { faculty });
}

/**
 * DELETE /api/faculty/:id
 */
async function deleteFaculty(req, res) {
  const faculty = await Faculty.findByIdAndDelete(req.params.id);
  if (!faculty) {
    throw new AppError('Faculty member not found.', 404);
  }

  return sendSuccess(res, 200, 'Faculty member deleted successfully.');
}

/**
 * GET /api/faculty/profile
 */
async function getOwnProfile(req, res) {
  return sendSuccess(res, 200, 'Faculty profile retrieved.', {
    faculty: req.user.document,
  });
}

/**
 * PUT /api/faculty/profile
 */
async function updateOwnProfile(req, res) {
  const body = req.body || {};

  for (const field of FACULTY_PROTECTED_FIELDS) {
    if (body[field] !== undefined) {
      throw new AppError(`You are not permitted to modify '${field}'.`, 403);
    }
  }

  const faculty = req.user.document;
  if (body.name !== undefined) faculty.name = body.name;
  if (body.phone !== undefined) faculty.phone = body.phone;
  if (body.designation !== undefined) faculty.designation = body.designation;

  await faculty.save();

  return sendSuccess(res, 200, 'Faculty profile updated successfully.', {
    faculty,
  });
}

module.exports = {
  getFacultyDashboard,
  getAllFaculty,
  getFacultyById,
  createFaculty,
  updateFaculty,
  deleteFaculty,
  getOwnProfile,
  updateOwnProfile,
};
