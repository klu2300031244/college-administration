const authController = require('../controller/authController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const authRoutes = [
  {
    method: 'POST',
    pattern: /^\/api\/auth\/login$/,
    paramNames: [],
    middlewares: [],
    handler: authController.login,
  },
  {
    method: 'GET',
    pattern: /^\/api\/auth\/me$/,
    paramNames: [],
    middlewares: [authenticate, authorize('admin', 'faculty', 'student')],
    handler: authController.getMe,
  },
  {
    method: 'POST',
    pattern: /^\/api\/auth\/change-password$/,
    paramNames: [],
    middlewares: [authenticate, authorize('admin', 'faculty', 'student')],
    handler: authController.changePassword,
  },
];

module.exports = authRoutes;
