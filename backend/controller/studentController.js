const Student = require('../models/student');
const { sendSuccess } = require('../utils/responseHandler');
const { ensureEmailUnique } = require('../utils/userLookup');
const { escapeRegex } = require('../utils/requestUtils');
const { AppError } = require('../middleware/errorMiddleware');

const STUDENT_PROTECTED_FIELDS = [
  'rollNumber',
  'department',
  'year',
  'semester',
  'role',
  'email',
  'password',
];

/**
 * GET /api/students
 */
async function getAllStudents(req, res) {
  const { search, department, year } = req.query || {};
  const filter = {};

  if (search && search.trim()) {
    const safeRegex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: safeRegex }, { rollNumber: safeRegex }];
  }

  if (department && department.trim() && department.trim().toLowerCase() !== 'all') {
    filter.department = new RegExp(`^${escapeRegex(department.trim())}$`, 'i');
  }

  if (year !== undefined && String(year).trim() !== '' && String(year).trim().toLowerCase() !== 'all') {
    const parsedYear = Number(year);
    if (!Number.isInteger(parsedYear) || parsedYear < 1 || parsedYear > 6) {
      throw new AppError('Year filter must be an integer between 1 and 6.', 400);
    }
    filter.year = parsedYear;
  }

  const students = await Student.find(filter).sort({ createdAt: -1 });

  return sendSuccess(res, 200, 'Student records retrieved.', {
    count: students.length,
    students,
  });
}

/**
 * GET /api/students/:id
 */
async function getStudentById(req, res) {
  if (req.user.role === 'student' && req.user.id !== req.params.id) {
    throw new AppError('Access denied. Students cannot view other students\' private records.', 403);
  }

  const student = await Student.findById(req.params.id);
  if (!student) {
    throw new AppError('Student record not found.', 404);
  }

  return sendSuccess(res, 200, 'Student details retrieved.', { student });
}

/**
 * POST /api/students
 */
async function createStudent(req, res) {
  const { name, email, password, rollNumber, department, year, semester, phone, address } =
    req.body || {};

  if (!password || typeof password !== 'string' || password.length < 6) {
    throw new AppError('Password is required and must be at least 6 characters.', 400);
  }

  await ensureEmailUnique(email);

  const student = await Student.create({
    name,
    email,
    password,
    rollNumber,
    department,
    year: year !== undefined ? Number(year) : undefined,
    semester: semester !== undefined ? Number(semester) : undefined,
    phone,
    address,
    role: 'student',
  });

  return sendSuccess(res, 201, 'Student created successfully.', { student });
}

/**
 * PUT /api/students/:id
 */
async function updateStudent(req, res) {
  const student = await Student.findById(req.params.id);
  if (!student) {
    throw new AppError('Student record not found.', 404);
  }

  const { name, email, password, rollNumber, department, year, semester, phone, address } =
    req.body || {};

  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (normalizedEmail !== student.email) {
      await ensureEmailUnique(normalizedEmail, student._id);
    }
    student.email = normalizedEmail;
  }

  if (name !== undefined) student.name = name;
  if (rollNumber !== undefined) student.rollNumber = rollNumber;
  if (department !== undefined) student.department = department;
  if (year !== undefined) student.year = Number(year);
  if (semester !== undefined) student.semester = Number(semester);
  if (phone !== undefined) student.phone = phone;
  if (address !== undefined) student.address = address;

  if (password !== undefined && String(password).trim() !== '') {
    if (String(password).length < 6) {
      throw new AppError('Password must be at least 6 characters.', 400);
    }
    student.password = password;
  }

  await student.save();

  return sendSuccess(res, 200, 'Student updated successfully.', { student });
}

/**
 * DELETE /api/students/:id
 */
async function deleteStudent(req, res) {
  const student = await Student.findByIdAndDelete(req.params.id);
  if (!student) {
    throw new AppError('Student record not found.', 404);
  }

  return sendSuccess(res, 200, 'Student deleted successfully.');
}

/**
 * GET /api/student/profile
 */
async function getOwnProfile(req, res) {
  return sendSuccess(res, 200, 'Student profile retrieved.', {
    student: req.user.document,
  });
}

/**
 * PUT /api/student/profile
 */
async function updateOwnProfile(req, res) {
  const body = req.body || {};

  for (const field of STUDENT_PROTECTED_FIELDS) {
    if (body[field] !== undefined) {
      throw new AppError(`You are not permitted to modify protected field '${field}'.`, 403);
    }
  }

  const student = req.user.document;
  if (body.name !== undefined) student.name = body.name;
  if (body.phone !== undefined) student.phone = body.phone;
  if (body.address !== undefined) student.address = body.address;

  await student.save();

  return sendSuccess(res, 200, 'Student profile updated successfully.', {
    student,
  });
}

module.exports = {
  getAllStudents,
  getStudentById,
  createStudent,
  updateStudent,
  deleteStudent,
  getOwnProfile,
  updateOwnProfile,
};
