const mongoose = require('mongoose');
const { EMAIL_REGEX, PHONE_REGEX, configureUserSchema } = require('../utils/modelHelpers');

const facultySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Faculty name is required.'],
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
    employeeId: {
      type: String,
      required: [true, 'Employee ID is required.'],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [30, 'Employee ID cannot exceed 30 characters.'],
    },
    department: {
      type: String,
      required: [true, 'Department is required.'],
      trim: true,
      maxlength: [80, 'Department cannot exceed 80 characters.'],
    },
    designation: {
      type: String,
      required: [true, 'Designation is required.'],
      trim: true,
      maxlength: [80, 'Designation cannot exceed 80 characters.'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required.'],
      trim: true,
      match: [PHONE_REGEX, 'Please provide a valid phone number.'],
    },
    role: {
      type: String,
      enum: ['faculty'],
      default: 'faculty',
      immutable: true,
    },
  },
  {
    timestamps: true,
  }
);

facultySchema.index({ department: 1 });
configureUserSchema(facultySchema);

module.exports = mongoose.model('Faculty', facultySchema);
