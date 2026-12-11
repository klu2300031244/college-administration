/**
 * Send a standardized JSON HTTP response.
 * @param {import('http').ServerResponse} res
 * @param {number} statusCode
 * @param {object} payload
 */
function sendJSON(res, statusCode, payload) {
  if (res.writableEnded) {
    return;
  }

  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * Send a success JSON response.
 * @param {import('http').ServerResponse} res
 * @param {number} statusCode
 * @param {string} message
 * @param {object} [data]
 */
function sendSuccess(res, statusCode = 200, message = 'Success', data = {}) {
  return sendJSON(res, statusCode, {
    success: true,
    message,
    ...data,
  });
}

/**
 * Send an error JSON response.
 * @param {import('http').ServerResponse} res
 * @param {number} statusCode
 * @param {string} message
 * @param {Array<string>} [errors]
 */
function sendError(res, statusCode = 500, message = 'Internal Server Error', errors = null) {
  const payload = {
    success: false,
    message,
  };

  if (errors && errors.length > 0) {
    payload.errors = errors;
  }

  return sendJSON(res, statusCode, payload);
}

module.exports = {
  sendJSON,
  sendSuccess,
  sendError,
};
