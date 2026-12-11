const jwt = require('jsonwebtoken');

/**
 * Generate a signed JWT for an authenticated user.
 * @param {{ id: string, role: string, email: string }} user
 * @returns {string}
 */
function generateToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured in environment variables.');
  }

  const expiresIn = process.env.JWT_EXPIRES_IN || '1d';

  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      email: user.email,
    },
    secret,
    { expiresIn }
  );
}

module.exports = { generateToken };
