const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

const ALLOWED_LOCAL_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

/**
 * Apply CORS headers for local frontend origins (Live Server, localhost, file://).
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse} res
 */
function applyCorsHeaders(req, res) {
  const origin = req.headers.origin;

  if (!origin || origin === 'null' || ALLOWED_LOCAL_ORIGIN_REGEX.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin && origin !== 'null' ? origin : '*');
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5500');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
}

/**
 * Parse a JSON request body from an IncomingMessage stream.
 * @param {import('http').IncomingMessage} req
 * @returns {Promise<object>}
 */
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) {
        return;
      }

      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        const err = new Error('Request payload exceeds maximum allowed size of 1MB.');
        err.isBodyParseError = true;
        err.statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }

      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) {
        return;
      }

      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }

      if (contentType && !contentType.toLowerCase().includes('application/json')) {
        const err = new Error('Unsupported Content-Type. Expected application/json.');
        err.isBodyParseError = true;
        err.statusCode = 415;
        reject(err);
        return;
      }

      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('Request body must be a JSON object.');
          err.isBodyParseError = true;
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch (_parseErr) {
        const err = new Error('Malformed JSON in request body.');
        err.isBodyParseError = true;
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (streamErr) => {
      if (!settled) {
        settled = true;
        reject(streamErr);
      }
    });
  });
}

/**
 * Escape special regex characters for safe case-insensitive search queries.
 * @param {string} value
 * @returns {string}
 */
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  applyCorsHeaders,
  parseJsonBody,
  escapeRegex,
};
