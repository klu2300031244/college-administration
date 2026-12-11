const studentController = require('../controller/studentController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const studentRoutes = [
  {
    method: 'GET',
    pattern: /^\/api\/student\/profile$/,
    paramNames: [],
    middlewares: [authenticate, authorize('student')],
    handler: studentController.getOwnProfile,
  },
  {
    method: 'PUT',
    pattern: /^\/api\/student\/profile$/,
    paramNames: [],
    middlewares: [authenticate, authorize('student')],
    handler: studentController.updateOwnProfile,
  },
  {
    method: 'GET',
    pattern: /^\/api\/students$/,
    paramNames: [],
    middlewares: [authenticate, authorize('admin', 'faculty')],
    handler: studentController.getAllStudents,
  },
  {
    method: 'POST',
    pattern: /^\/api\/students$/,
    paramNames: [],
    middlewares: [authenticate, authorize('admin')],
    handler: studentController.createStudent,
  },
  {
    method: 'GET',
    pattern: /^\/api\/students\/([^/]+)$/,
    paramNames: ['id'],
    middlewares: [authenticate, authorize('admin', 'faculty', 'student')],
    handler: studentController.getStudentById,
  },
  {
    method: 'PUT',
    pattern: /^\/api\/students\/([^/]+)$/,
    paramNames: ['id'],
    middlewares: [authenticate, authorize('admin')],
    handler: studentController.updateStudent,
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/students\/([^/]+)$/,
    paramNames: ['id'],
    middlewares: [authenticate, authorize('admin')],
    handler: studentController.deleteStudent,
  },
];

module.exports = studentRoutes;
