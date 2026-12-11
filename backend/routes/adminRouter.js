const adminController = require('../controller/adminController');
const { authenticate } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const adminOnly = [authenticate, authorize('admin')];

const adminRoutes = [
  {
    method: 'GET',
    pattern: /^\/api\/admin\/dashboard$/,
    paramNames: [],
    middlewares: adminOnly,
    handler: adminController.getDashboard,
  },
  {
    method: 'GET',
    pattern: /^\/api\/admin\/profile$/,
    paramNames: [],
    middlewares: adminOnly,
    handler: adminController.getProfile,
  },
  {
    method: 'PUT',
    pattern: /^\/api\/admin\/profile$/,
    paramNames: [],
    middlewares: adminOnly,
    handler: adminController.updateProfile,
  },
];

module.exports = adminRoutes;
