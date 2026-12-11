const http = require('http');
const path = require('path');
const { URL } = require('url');

require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const { connectDB } = require('./config/db');
const authRoutes = require('./routes/authRouter');
const adminRoutes = require('./routes/adminRouter');
const facultyRoutes = require('./routes/facultyRouter');
const studentRoutes = require('./routes/studentRouter');
const { applyCorsHeaders, parseJsonBody } = require('./utils/requestUtils');
const { sendSuccess, sendError } = require('./utils/responseHandler');
const { handleError } = require('./middleware/errorMiddleware');

const ALL_ROUTES = [...authRoutes, ...adminRoutes, ...facultyRoutes, ...studentRoutes];

/**
 * Normalize request pathname by stripping trailing slash (except root '/').
 * @param {string} pathname
 * @returns {string}
 */
function normalizePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

/**
 * Find matching route definition and extract URL path parameters.
 * @param {string} method
 * @param {string} pathname
 */
function findRoute(method, pathname) {
  for (const route of ALL_ROUTES) {
    if (route.method !== method) {
      continue;
    }

    const match = pathname.match(route.pattern);
    if (match) {
      const params = {};
      route.paramNames.forEach((name, index) => {
        params[name] = decodeURIComponent(match[index + 1]);
      });
      return { route, params };
    }
  }
  return null;
}

/**
 * Main HTTP request listener implementing the pure Node.js request pipeline.
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse} res
 */
async function requestListener(req, res) {
  applyCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = normalizePath(parsedUrl.pathname);

    req.query = Object.fromEntries(parsedUrl.searchParams.entries());
    req.params = {};

    if (req.method === 'GET' && pathname === '/api/health') {
      return sendSuccess(res, 200, 'College Administration API is running.');
    }

    const matched = findRoute(req.method, pathname);
    if (!matched) {
      return sendError(res, 404, `Route not found: ${req.method} ${pathname}`);
    }

    req.params = matched.params;

    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      req.body = await parseJsonBody(req);
    } else {
      req.body = {};
    }

    for (const middleware of matched.route.middlewares) {
      await middleware(req, res);
    }

    await matched.route.handler(req, res);
  } catch (error) {
    handleError(res, error);
  }
}

function createServer() {
  return http.createServer(requestListener);
}

async function startServer() {
  try {
    await connectDB();
    const port = Number(process.env.PORT) || 5000;
    const server = createServer();

    server.listen(port, () => {
      console.log(`Server running on http://127.0.0.1:${port}`);
    });

    return server;
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createServer,
  startServer,
  requestListener,
};
