const bcrypt = require('bcryptjs');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

/**
 * Apply shared password hashing hook, password comparison method,
 * and JSON serialization sanitization to a Mongoose user schema.
 * @param {import('mongoose').Schema} schema
 */
function configureUserSchema(schema) {
  schema.pre('save', async function hashPassword(next) {
    if (!this.isModified('password')) {
      return next();
    }

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  });

  schema.methods.comparePassword = function comparePassword(candidatePassword) {
    if (!candidatePassword || !this.password) {
      return Promise.resolve(false);
    }
    return bcrypt.compare(candidatePassword, this.password);
  };

  schema.set('toJSON', {
    transform(_doc, ret) {
      delete ret.password;
      delete ret.__v;
      return ret;
    },
  });

  schema.set('toObject', {
    transform(_doc, ret) {
      delete ret.password;
      delete ret.__v;
      return ret;
    },
  });
}

module.exports = {
  EMAIL_REGEX,
  PHONE_REGEX,
  configureUserSchema,
};
