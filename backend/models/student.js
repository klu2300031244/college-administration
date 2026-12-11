const mongoose = require('mongoose');
const { EMAIL_REGEX, PHONE_REGEX, configureUserSchema } = require('../utils/modelHelpers');

const studentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Student name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [100, 'Name cannot exceed 100 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, 'Please provide a valid email address.'],
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      minlength: [6, 'Password must be at least 6 characters.'],
      select: false,
    },
    rollNumber: {
      type: String,
      required: [true, 'Roll number is required.'],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [30, 'Roll number cannot exceed 30 characters.'],
    },
    department: {
      type: String,
      required: [true, 'Department is required.'],
      trim: true,
      maxlength: [80, 'Department cannot exceed 80 characters.'],
    },
    year: {
      type: Number,
      required: [true, 'Academic year is required.'],
      min: [1, 'Year must be between 1 and 6.'],
      max: [6, 'Year must be between 1 and 6.'],
      validate: {
        validator: Number.isInteger,
        message: 'Year must be a whole number.',
      },
    },
    semester: {
      type: Number,
      required: [true, 'Semester is required.'],
      min: [1, 'Semester must be between 1 and 12.'],
      max: [12, 'Semester must be between 1 and 12.'],
      validate: {
        validator: Number.isInteger,
        message: 'Semester must be a whole number.',
      },
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required.'],
      trim: true,
      match: [PHONE_REGEX, 'Please provide a valid phone number.'],
    },
    address: {
      type: String,
      required: [true, 'Address is required.'],
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters.'],
    },
    role: {
      type: String,
      enum: ['student'],
      default: 'student',
      immutable: true,
    },
  },
  {
    timestamps: true,
  }
);

studentSchema.index({ department: 1, year: 1 });
configureUserSchema(studentSchema);

module.exports = mongoose.model('Student', studentSchema);
