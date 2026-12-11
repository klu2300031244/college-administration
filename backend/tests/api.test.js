const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { createServer } = require('../server');
const { seedAdmin, seedSampleRecords } = require('../seed/adminSeed');
const Admin = require('../models/admin');
const Faculty = require('../models/faculty');
const Student = require('../models/student');

function httpRequest(port, method, urlPath, { body = null, token = null } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    let payloadStr = null;

    if (body !== null) {
      payloadStr = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payloadStr);
    }

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: urlPath,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch (_err) {
            json = { raw };
          }
          resolve({ status: res.statusCode, headers: res.headers, body: json });
        });
      }
    );

    req.on('error', reject);
    if (payloadStr) req.write(payloadStr);
    req.end();
  });
}

async function runTests() {
  const testDbUri =
    process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/college_admin_test';

  await mongoose.connect(testDbUri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  // Ensure indexes are built before duplicate tests
  await Promise.all([Admin.syncIndexes(), Faculty.syncIndexes(), Student.syncIndexes()]);

  // Seed data & verify idempotency
  await seedAdmin();
  await seedSampleRecords();
  await seedAdmin(); // second call must not fail or duplicate
  const adminCount = await Admin.countDocuments({ email: 'admin@college.edu' });
  assert.equal(adminCount, 1, 'Admin seed should not create duplicates');

  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  }

  try {
    // 1. CORS & Health
    await test('CORS preflight returns 204 with Access-Control-Allow-Origin', async () => {
      const res = await httpRequest(port, 'OPTIONS', '/api/auth/login');
      assert.equal(res.status, 204);
      assert.ok(res.headers['access-control-allow-origin']);
    });

    // 2. Authentication Tests
    let adminToken;
    let facultyToken;
    let studentToken;
    let studentId;
    let otherStudentId;

    await test('Valid admin login succeeds and never exposes password', async () => {
      const res = await httpRequest(port, 'POST', '/api/auth/login', {
        body: { email: 'admin@college.edu', password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.token);
      assert.equal(res.body.user.role, 'admin');
      assert.equal(res.body.user.password, undefined);
      adminToken = res.body.token;
    });

    await test('Valid faculty login succeeds', async () => {
      const res = await httpRequest(port, 'POST', '/api/auth/login', {
        body: { email: 'eleanor.vance@college.edu', password: process.env.SEED_DEFAULT_PASSWORD || 'Faculty@123' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.user.role, 'faculty');
      facultyToken = res.body.token;
    });

    await test('Valid student login succeeds', async () => {
      const res = await httpRequest(port, 'POST', '/api/auth/login', {
        body: { email: 'aarav.sharma@college.edu', password: process.env.SEED_DEFAULT_PASSWORD || 'Student@123' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.user.role, 'student');
      studentToken = res.body.token;
      studentId = res.body.user.id;
    });

    await test('Invalid email returns 401', async () => {
      const res = await httpRequest(port, 'POST', '/api/auth/login', {
        body: { email: 'nonexistent@college.edu', password: 'Password123' },
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });

    await test('Invalid password returns 401', async () => {
      const res = await httpRequest(port, 'POST', '/api/auth/login', {
        body: { email: 'admin@college.edu', password: 'WrongPassword!' },
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });

    await test('Missing JWT returns 401', async () => {
      const res = await httpRequest(port, 'GET', '/api/auth/me');
      assert.equal(res.status, 401);
    });

    await test('Expired JWT returns 401', async () => {
      const expiredToken = jwt.sign(
        { id: studentId, role: 'student', email: 'aarav.sharma@college.edu' },
        process.env.JWT_SECRET,
        { expiresIn: -10 }
      );
      const res = await httpRequest(port, 'GET', '/api/auth/me', { token: expiredToken });
      assert.equal(res.status, 401);
    });

    // 3. Password stored as bcrypt hash in DB
    await test('Passwords are stored as bcrypt hashes in MongoDB', async () => {
      const adminDoc = await Admin.findOne({ email: 'admin@college.edu' }).select('+password');
      assert.ok(adminDoc.password.startsWith('$2'));
      assert.notEqual(adminDoc.password, 'Admin@123');
    });

    // 4. CRUD Testing - Students & DB verification
    let createdStudentId;
    await test('Admin creates a student and record is persisted in MongoDB', async () => {
      const res = await httpRequest(port, 'POST', '/api/students', {
        token: adminToken,
        body: {
          name: 'Elena Rostova',
          email: 'elena.rostova@college.edu',
          password: 'Password@123',
          rollNumber: 'CS2025099',
          department: 'Computer Science',
          year: 1,
          semester: 2,
          phone: '+1 555-9001',
          address: '101 Scholars Lane',
        },
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.student.password, undefined);
      createdStudentId = res.body.student._id;

      const dbDoc = await Student.findById(createdStudentId).select('+password');
      assert.ok(dbDoc);
      assert.equal(dbDoc.rollNumber, 'CS2025099');
      assert.ok(dbDoc.password.startsWith('$2'));
    });

    await test('Duplicate student email and rollNumber are rejected with 409', async () => {
      const dupEmailRes = await httpRequest(port, 'POST', '/api/students', {
        token: adminToken,
        body: {
          name: 'Dup Email',
          email: 'elena.rostova@college.edu',
          password: 'Password@123',
          rollNumber: 'CS2025999',
          department: 'Computer Science',
          year: 1,
          semester: 1,
          phone: '+1 555-9002',
          address: 'Test Ave',
        },
      });
      assert.equal(dupEmailRes.status, 409);

      const dupRollRes = await httpRequest(port, 'POST', '/api/students', {
        token: adminToken,
        body: {
          name: 'Dup Roll',
          email: 'unique.student@college.edu',
          password: 'Password@123',
          rollNumber: 'CS2025099',
          department: 'Computer Science',
          year: 1,
          semester: 1,
          phone: '+1 555-9003',
          address: 'Test Ave',
        },
      });
      assert.equal(dupRollRes.status, 409);
    });

    await test('Admin retrieves, searches, and filters students', async () => {
      const listRes = await httpRequest(
        port,
        'GET',
        '/api/students?search=Elena&department=Computer%20Science&year=1',
        { token: adminToken }
      );
      assert.equal(listRes.status, 200);
      assert.equal(listRes.body.students.length, 1);
      assert.equal(listRes.body.students[0].rollNumber, 'CS2025099');

      const other = await Student.findOne({ rollNumber: 'CS2023014' });
      otherStudentId = other._id.toString();
    });

    await test('Admin updates student and MongoDB reflects update', async () => {
      const res = await httpRequest(port, 'PUT', `/api/students/${createdStudentId}`, {
        token: adminToken,
        body: { semester: 3, year: 2 },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.student.year, 2);
      assert.equal(res.body.student.semester, 3);

      const dbDoc = await Student.findById(createdStudentId);
      assert.equal(dbDoc.year, 2);
    });

    // 5. CRUD Testing - Faculty
    let createdFacultyId;
    await test('Admin creates, retrieves, updates, and deletes faculty', async () => {
      const createRes = await httpRequest(port, 'POST', '/api/faculty', {
        token: adminToken,
        body: {
          name: 'Dr. Alan Turing',
          email: 'alan.turing@college.edu',
          password: 'Faculty@123',
          employeeId: 'FAC-CS-900',
          department: 'Computer Science',
          designation: 'Distinguished Professor',
          phone: '+1 555-8888',
        },
      });
      assert.equal(createRes.status, 201);
      createdFacultyId = createRes.body.faculty._id;

      const searchRes = await httpRequest(port, 'GET', '/api/faculty?search=FAC-CS-900', {
        token: adminToken,
      });
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.faculty.length, 1);

      const updateRes = await httpRequest(port, 'PUT', `/api/faculty/${createdFacultyId}`, {
        token: adminToken,
        body: { designation: 'Dean of Computing' },
      });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.body.faculty.designation, 'Dean of Computing');

      const delRes = await httpRequest(port, 'DELETE', `/api/faculty/${createdFacultyId}`, {
        token: adminToken,
      });
      assert.equal(delRes.status, 200);
      const deletedDoc = await Faculty.findById(createdFacultyId);
      assert.equal(deletedDoc, null);
    });

    // 6. Authorization Tests
    await test('Student cannot access admin APIs or other student records', async () => {
      const dashRes = await httpRequest(port, 'GET', '/api/admin/dashboard', { token: studentToken });
      assert.equal(dashRes.status, 403);

      const listRes = await httpRequest(port, 'GET', '/api/students', { token: studentToken });
      assert.equal(listRes.status, 403);

      const otherRes = await httpRequest(port, 'GET', `/api/students/${otherStudentId}`, {
        token: studentToken,
      });
      assert.equal(otherRes.status, 403);

      const ownRes = await httpRequest(port, 'GET', `/api/students/${studentId}`, {
        token: studentToken,
      });
      assert.equal(ownRes.status, 200);
    });

    await test('Student cannot modify protected academic records', async () => {
      const res = await httpRequest(port, 'PUT', '/api/student/profile', {
        token: studentToken,
        body: { year: 4, rollNumber: 'HACK999' },
      });
      assert.equal(res.status, 403);

      const validRes = await httpRequest(port, 'PUT', '/api/student/profile', {
        token: studentToken,
        body: { phone: '+1 555-7777' },
      });
      assert.equal(validRes.status, 200);
      assert.equal(validRes.body.student.phone, '+1 555-7777');
    });

    await test('Faculty cannot delete students, create/delete faculty, or access admin APIs', async () => {
      const delStuRes = await httpRequest(port, 'DELETE', `/api/students/${createdStudentId}`, {
        token: facultyToken,
      });
      assert.equal(delStuRes.status, 403);

      const addFacRes = await httpRequest(port, 'POST', '/api/faculty', {
        token: facultyToken,
        body: {
          name: 'Unauthorized',
          email: 'unauth@college.edu',
          password: 'Password@123',
          employeeId: 'FAC-999',
          department: 'Math',
          designation: 'Lecturer',
          phone: '+1 555-0000',
        },
      });
      assert.equal(addFacRes.status, 403);

      const adminRes = await httpRequest(port, 'GET', '/api/admin/dashboard', {
        token: facultyToken,
      });
      assert.equal(adminRes.status, 403);
    });

    // 7. Delete student & verify MongoDB removal
    await test('Admin deletes student and record is removed from MongoDB', async () => {
      const res = await httpRequest(port, 'DELETE', `/api/students/${createdStudentId}`, {
        token: adminToken,
      });
      assert.equal(res.status, 200);
      const dbDoc = await Student.findById(createdStudentId);
      assert.equal(dbDoc, null);
    });

    // 8. Admin Dashboard Aggregation
    await test('Admin dashboard returns accurate counts and department aggregation', async () => {
      const res = await httpRequest(port, 'GET', '/api/admin/dashboard', { token: adminToken });
      assert.equal(res.status, 200);
      assert.equal(res.body.dashboard.totalStudents, 4);
      assert.equal(res.body.dashboard.totalFaculty, 3);
      assert.ok(Array.isArray(res.body.dashboard.departmentWiseStudents));
      assert.ok(res.body.dashboard.recentStudents.length > 0);
    });

    // 9. Change Password flow
    await test('Authenticated user can change password and log in with new password', async () => {
      const changeRes = await httpRequest(port, 'POST', '/api/auth/change-password', {
        token: studentToken,
        body: {
          currentPassword: process.env.SEED_DEFAULT_PASSWORD || 'Student@123',
          newPassword: 'NewStudent@456',
        },
      });
      assert.equal(changeRes.status, 200);

      const loginNewRes = await httpRequest(port, 'POST', '/api/auth/login', {
        body: { email: 'aarav.sharma@college.edu', password: 'NewStudent@456' },
      });
      assert.equal(loginNewRes.status, 200);
    });

    console.log(`\nAll ${passed} integration tests passed successfully!`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
}

runTests().catch((err) => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
