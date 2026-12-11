const facultyController = require('../controller/facultyController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const facultyRoutes = [
  {
    method: 'GET',
    pattern: /^\/api\/faculty\/dashboard$/,
    paramNames: [],
    middlewares: [authenticate, authorize('faculty')],
    handler: facultyController.getFacultyDashboard,
  },
  {
    method: 'GET',
    pattern: /^\/api\/faculty\/profile$/,
    paramNames: [],
    middlewares: [authenticate, authorize('faculty')],
    handler: facultyController.getOwnProfile,
  },
  {
    method: 'PUT',
    pattern: /^\/api\/faculty\/profile$/,
    paramNames: [],
    middlewares: [authenticate, authorize('faculty')],
    handler: facultyController.updateOwnProfile,
  },
  {
    method: 'GET',
    pattern: /^\/api\/faculty$/,
    paramNames: [],
    middlewares: [authenticate, authorize('admin', 'faculty', 'student')],
    handler: facultyController.getAllFaculty,
  },
  {
    method: 'POST',
    pattern: /^\/api\/faculty$/,
    paramNames: [],
    middlewares: [authenticate, authorize('admin')],
    handler: facultyController.createFaculty,
  },
  {
    method: 'GET',
    pattern: /^\/api\/faculty\/([^/]+)$/,
    paramNames: ['id'],
    middlewares: [authenticate, authorize('admin', 'faculty', 'student')],
    handler: facultyController.getFacultyById,
  },
  {
    method: 'PUT',
    pattern: /^\/api\/faculty\/([^/]+)$/,
    paramNames: ['id'],
    middlewares: [authenticate, authorize('admin')],
    handler: facultyController.updateFaculty,
  },
  {
    method: 'DELETE',
    pattern: /^\/api\/faculty\/([^/]+)$/,
    paramNames: ['id'],
    middlewares: [authenticate, authorize('admin')],
    handler: facultyController.deleteFaculty,
  },
];

module.exports = facultyRoutes;
