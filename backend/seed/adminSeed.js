const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { connectDB } = require('../config/db');
const Admin = require('../models/admin');
const Faculty = require('../models/faculty');
const Student = require('../models/student');

const DEFAULT_ADMIN = {
  name: 'College Administrator',
  email: 'admin@college.edu',
  password: 'Admin@123',
  role: 'admin',
};

const SAMPLE_FACULTY = [
  {
    name: 'Dr. Eleanor Vance',
    email: 'eleanor.vance@college.edu',
    password: process.env.SEED_DEFAULT_PASSWORD || 'Faculty@123',
    employeeId: 'FAC-CS-101',
    department: 'Computer Science',
    designation: 'Professor & Head',
    phone: '+1 555-0141',
  },
  {
    name: 'Prof. Marcus Sterling',
    email: 'marcus.sterling@college.edu',
    password: process.env.SEED_DEFAULT_PASSWORD || 'Faculty@123',
    employeeId: 'FAC-EE-102',
    department: 'Electrical Engineering',
    designation: 'Associate Professor',
    phone: '+1 555-0142',
  },
  {
    name: 'Dr. Priya Nair',
    email: 'priya.nair@college.edu',
    password: process.env.SEED_DEFAULT_PASSWORD || 'Faculty@123',
    employeeId: 'FAC-ME-103',
    department: 'Mechanical Engineering',
    designation: 'Assistant Professor',
    phone: '+1 555-0143',
  },
];

const SAMPLE_STUDENTS = [
  {
    name: 'Aarav Sharma',
    email: 'aarav.sharma@college.edu',
    password: process.env.SEED_DEFAULT_PASSWORD || 'Student@123',
    rollNumber: 'CS2024001',
    department: 'Computer Science',
    year: 2,
    semester: 4,
    phone: '+1 555-0201',
    address: '42 Oakridge Avenue, Academic Enclave',
  },
  {
    name: 'Sophia Chen',
    email: 'sophia.chen@college.edu',
    password: process.env.SEED_DEFAULT_PASSWORD || 'Student@123',
    rollNumber: 'CS2023014',
    department: 'Computer Science',
    year: 3,
    semester: 6,
    phone: '+1 555-0202',
    address: '118 Maple Court, West Campus',
  },
  {
    name: 'Liam OConnor',
    email: 'liam.oconnor@college.edu',
    password: process.env.SEED_DEFAULT_PASSWORD || 'Student@123',
    rollNumber: 'EE2025008',
    department: 'Electrical Engineering',
    year: 1,
    semester: 2,
    phone: '+1 555-0203',
    address: '75 Pinecrest Hall, North Residence',
  },
  {
    name: 'Maya Patel',
    email: 'maya.patel@college.edu',
    password: process.env.SEED_DEFAULT_PASSWORD || 'Student@123',
    rollNumber: 'ME2022019',
    department: 'Mechanical Engineering',
    year: 4,
    semester: 8,
    phone: '+1 555-0204',
    address: '19 Cedar Boulevard, South Block',
  },
];

async function seedAdmin() {
  const existingAdmin = await Admin.findOne({ email: DEFAULT_ADMIN.email });
  if (existingAdmin) {
    console.log(`Admin already exists (${existingAdmin.email}). Skipping duplicate creation.`);
    return;
  }

  await Admin.create(DEFAULT_ADMIN);
  console.log(`Seeded initial admin: ${DEFAULT_ADMIN.email}`);
}

async function seedSampleRecords() {
  for (const member of SAMPLE_FACULTY) {
    const exists = await Faculty.findOne({
      $or: [{ email: member.email }, { employeeId: member.employeeId }],
    });
    if (!exists) {
      await Faculty.create(member);
      console.log(`Seeded sample faculty: ${member.name} (${member.employeeId})`);
    } else {
      console.log(`Faculty already exists (${member.email}). Skipping.`);
    }
  }

  for (const student of SAMPLE_STUDENTS) {
    const exists = await Student.findOne({
      $or: [{ email: student.email }, { rollNumber: student.rollNumber }],
    });
    if (!exists) {
      await Student.create(student);
      console.log(`Seeded sample student: ${student.name} (${student.rollNumber})`);
    } else {
      console.log(`Student already exists (${student.email}). Skipping.`);
    }
  }
}

async function runSeed() {
  try {
    await connectDB();
    await seedAdmin();

    if (!process.argv.includes('--admin-only')) {
      await seedSampleRecords();
    }

    console.log('Database seeding completed successfully.');
  } catch (error) {
    console.error('Database seeding failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

if (require.main === module) {
  runSeed();
}

module.exports = {
  seedAdmin,
  seedSampleRecords,
  DEFAULT_ADMIN,
  SAMPLE_FACULTY,
  SAMPLE_STUDENTS,
};
