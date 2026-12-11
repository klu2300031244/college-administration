(function initApp(global) {
  const api = global.CollegeAPI;

  const state = {
    user: null,
    activeTab: 'overview',
    knownStudentDepts: new Set(),
    knownFacultyDepts: new Set(),
    studentFilters: { search: '', department: '', year: '' },
    facultyFilters: { search: '', department: '' },
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return 'N/A';
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3800);
  }

  function renderLoading(message = 'Loading...') {
    return `
      <div class="loading-box">
        <div class="spinner-dark"></div>
        <span>${escapeHtml(message)}</span>
      </div>
    `;
  }

  /* ==================== MODAL HELPERS ==================== */
  function openModal(title, bodyHtml) {
    const backdrop = document.getElementById('appModalBackdrop');
    const titleEl = document.getElementById('appModalTitle');
    const bodyEl = document.getElementById('appModalBody');
    if (!backdrop || !titleEl || !bodyEl) return;

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    backdrop.classList.remove('hidden');
  }

  function closeModal() {
    const backdrop = document.getElementById('appModalBackdrop');
    if (backdrop) backdrop.classList.add('hidden');
  }

  function openConfirmModal({ title = 'Confirm Deletion', message, confirmLabel = 'Delete', onConfirm }) {
    const backdrop = document.getElementById('confirmModalBackdrop');
    const titleEl = document.getElementById('confirmModalTitle');
    const msgEl = document.getElementById('confirmModalMessage');
    const actionBtn = document.getElementById('confirmActionBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');
    const closeBtn = document.getElementById('confirmModalClose');

    if (!backdrop) return;

    titleEl.textContent = title;
    msgEl.textContent = message;
    actionBtn.textContent = confirmLabel;
    actionBtn.disabled = false;
    backdrop.classList.remove('hidden');

    const cleanup = () => {
      backdrop.classList.add('hidden');
      actionBtn.onclick = null;
      cancelBtn.onclick = null;
      closeBtn.onclick = null;
    };

    cancelBtn.onclick = cleanup;
    closeBtn.onclick = cleanup;
    actionBtn.onclick = async () => {
      actionBtn.disabled = true;
      actionBtn.textContent = 'Processing...';
      try {
        await onConfirm();
        cleanup();
      } catch (err) {
        actionBtn.disabled = false;
        actionBtn.textContent = confirmLabel;
        showToast(err.message || 'Action failed.', 'error');
      }
    };
  }

  /* ==================== LOGIN PAGE ==================== */
  async function initLoginPage() {
    const form = document.getElementById('loginForm');
    if (!form) return;

    const emailInput = document.getElementById('loginEmail');
    const passwordInput = document.getElementById('loginPassword');
    const emailError = document.getElementById('emailError');
    const passwordError = document.getElementById('passwordError');
    const loginAlert = document.getElementById('loginAlert');
    const submitBtn = document.getElementById('loginSubmitBtn');
    const btnSpinner = document.getElementById('loginBtnSpinner');
    const btnText = document.getElementById('loginBtnText');
    const toggleBtn = document.getElementById('togglePasswordBtn');

    const params = new URLSearchParams(global.location.search);
    if (params.get('reason') === 'expired') {
      loginAlert.textContent = 'Your session has expired. Please sign in again.';
      loginAlert.classList.remove('hidden');
    }

    if (api.getToken()) {
      try {
        await api.request('/auth/me', { skipAuthRedirect: true });
        global.location.href = 'dashboard.html';
        return;
      } catch (_err) {
        api.clearSession();
      }
    }

    toggleBtn.addEventListener('click', () => {
      const isPassword = passwordInput.type === 'password';
      passwordInput.type = isPassword ? 'text' : 'password';
      toggleBtn.textContent = isPassword ? 'Hide' : 'Show';
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      emailError.textContent = '';
      passwordError.textContent = '';
      loginAlert.classList.add('hidden');

      const email = emailInput.value.trim();
      const password = passwordInput.value;
      let valid = true;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        emailError.textContent = 'Please enter a valid institutional email address.';
        valid = false;
      }

      if (!password) {
        passwordError.textContent = 'Please enter your password.';
        valid = false;
      }

      if (!valid) return;

      submitBtn.disabled = true;
      btnSpinner.classList.remove('hidden');
      btnText.textContent = 'Signing In...';

      try {
        const result = await api.post(
          '/auth/login',
          { email, password },
          { skipAuthRedirect: true }
        );
        api.setSession(result.token, result.user);
        global.location.href = 'dashboard.html';
      } catch (err) {
        loginAlert.textContent = err.message || 'Login failed. Please verify your credentials.';
        loginAlert.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
        btnSpinner.classList.add('hidden');
        btnText.textContent = 'Sign In';
      }
    });
  }

  /* ==================== DASHBOARD SHELL ==================== */
  const NAV_BY_ROLE = {
    admin: [
      { id: 'overview', label: 'Dashboard Overview' },
      { id: 'students', label: 'Student Management' },
      { id: 'faculty', label: 'Faculty Management' },
      { id: 'profile', label: 'Admin Profile' },
    ],
    faculty: [
      { id: 'overview', label: 'Faculty Dashboard' },
      { id: 'students', label: 'Student Directory' },
      { id: 'profile', label: 'My Profile' },
    ],
    student: [
      { id: 'overview', label: 'Student Overview' },
      { id: 'personal', label: 'Personal Information' },
      { id: 'academic', label: 'Academic Information' },
      { id: 'faculty', label: 'Faculty Directory' },
    ],
  };

  function updateTopbarUser(user) {
    const nameEl = document.getElementById('topbarUserName');
    const emailEl = document.getElementById('topbarUserEmail');
    const badgeEl = document.getElementById('topbarRoleBadge');

    if (nameEl) nameEl.textContent = user.name;
    if (emailEl) emailEl.textContent = user.email;
    if (badgeEl) {
      badgeEl.textContent = user.role;
      badgeEl.className = `role-badge role-${user.role}`;
    }
  }

  function renderSidebar() {
    const navEl = document.getElementById('sidebarNav');
    if (!navEl || !state.user) return;

    const items = NAV_BY_ROLE[state.user.role] || [];
    navEl.innerHTML = items
      .map(
        (item) => `
          <button type="button" class="nav-item ${item.id === state.activeTab ? 'active' : ''}" data-tab="${item.id}">
            <span>${escapeHtml(item.label)}</span>
          </button>
        `
      )
      .join('');

    navEl.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        if (tab) {
          switchTab(tab);
          closeMobileSidebar();
        }
      });
    });
  }

  function closeMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
  }

  async function switchTab(tabId) {
    state.activeTab = tabId;
    const navItems = NAV_BY_ROLE[state.user.role] || [];
    const current = navItems.find((i) => i.id === tabId) || navItems[0];
    document.getElementById('pageTitle').textContent = current ? current.label : 'Dashboard';

    renderSidebar();
    await renderActiveTabContent();
  }

  async function renderActiveTabContent() {
    const container = document.getElementById('dashboardContent');
    container.innerHTML = renderLoading('Loading data from server...');

    try {
      const role = state.user.role;
      const tab = state.activeTab;

      if (role === 'admin') {
        if (tab === 'overview') return await renderAdminOverview(container);
        if (tab === 'students') return await renderStudentsSection(container, { canManage: true });
        if (tab === 'faculty') return await renderFacultySection(container, { canManage: true });
        if (tab === 'profile') return await renderAdminProfile(container);
      } else if (role === 'faculty') {
        if (tab === 'overview') return await renderFacultyOverview(container);
        if (tab === 'students') return await renderStudentsSection(container, { canManage: false });
        if (tab === 'profile') return await renderFacultyProfile(container);
      } else if (role === 'student') {
        if (tab === 'overview') return await renderStudentOverview(container);
        if (tab === 'personal') return await renderStudentPersonal(container);
        if (tab === 'academic') return await renderStudentAcademic(container);
        if (tab === 'faculty') return await renderFacultySection(container, { canManage: false });
      }
    } catch (err) {
      container.innerHTML = `
        <div class="alert alert-error">${escapeHtml(err.message || 'Failed to load view.')}</div>
      `;
    }
  }

  /* ==================== SHARED DEPARTMENT DISTRIBUTION WIDGET ==================== */
  function renderDepartmentDistribution(deptList = [], totalStudents = 0) {
    if (!deptList.length) {
      return '<div class="empty-state">No departmental student records available yet.</div>';
    }

    return deptList
      .map((item) => {
        const pct = totalStudents > 0 ? Math.round((item.count / totalStudents) * 100) : 0;
        return `
          <div class="dept-bar-row">
            <div class="dept-bar-label">
              <span>${escapeHtml(item.department)}</span>
              <span>${item.count} (${pct}%)</span>
            </div>
            <div class="dept-bar-track">
              <div class="dept-bar-fill" style="width: ${pct}%;"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* ==================== ADMIN OVERVIEW ==================== */
  async function renderAdminOverview(container) {
    const { dashboard } = await api.get('/admin/dashboard');
    const deptCount = dashboard.departmentWiseStudents.length;

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Total Students</div>
          <div class="stat-value">${dashboard.totalStudents}</div>
          <div class="stat-caption">Enrolled across all programs</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Faculty</div>
          <div class="stat-value">${dashboard.totalFaculty}</div>
          <div class="stat-caption">Active teaching &amp; academic staff</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Active Departments</div>
          <div class="stat-value">${deptCount}</div>
          <div class="stat-caption">With registered students</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Department-wise Student Distribution</h2>
        </div>
        <div class="card-body">
          ${renderDepartmentDistribution(dashboard.departmentWiseStudents, dashboard.totalStudents)}
        </div>
      </div>

      <div class="dashboard-grid">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Recent Student Registrations</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="viewAllStudentsBtn">Manage Students</button>
          </div>
          <div class="card-body">
            ${
              dashboard.recentStudents.length
                ? `<div class="table-wrapper"><table>
                    <thead><tr><th>Roll No</th><th>Name</th><th>Department</th><th>Joined</th></tr></thead>
                    <tbody>
                      ${dashboard.recentStudents
                        .map(
                          (s) => `<tr>
                            <td><strong>${escapeHtml(s.rollNumber)}</strong></td>
                            <td>${escapeHtml(s.name)}</td>
                            <td>${escapeHtml(s.department)}</td>
                            <td>${formatDate(s.createdAt)}</td>
                          </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table></div>`
                : '<div class="empty-state">No students registered yet.</div>'
            }
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Recent Faculty Registrations</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="viewAllFacultyBtn">Manage Faculty</button>
          </div>
          <div class="card-body">
            ${
              dashboard.recentFaculty.length
                ? `<div class="table-wrapper"><table>
                    <thead><tr><th>Emp ID</th><th>Name</th><th>Department</th><th>Joined</th></tr></thead>
                    <tbody>
                      ${dashboard.recentFaculty
                        .map(
                          (f) => `<tr>
                            <td><strong>${escapeHtml(f.employeeId)}</strong></td>
                            <td>${escapeHtml(f.name)}</td>
                            <td>${escapeHtml(f.department)}</td>
                            <td>${formatDate(f.createdAt)}</td>
                          </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table></div>`
                : '<div class="empty-state">No faculty members registered yet.</div>'
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById('viewAllStudentsBtn')?.addEventListener('click', () => switchTab('students'));
    document.getElementById('viewAllFacultyBtn')?.addEventListener('click', () => switchTab('faculty'));
  }

  /* ==================== FACULTY OVERVIEW ==================== */
  async function renderFacultyOverview(container) {
    const { dashboard } = await api.get('/faculty/dashboard');
    const fac = dashboard.faculty;

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Department</div>
          <div class="stat-value" style="font-size: 1.35rem;">${escapeHtml(fac.department)}</div>
          <div class="stat-caption">${escapeHtml(fac.designation)} (${escapeHtml(fac.employeeId)})</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Students</div>
          <div class="stat-value">${dashboard.totalStudents}</div>
          <div class="stat-caption">Registered in institution directory</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Departments Represented</div>
          <div class="stat-value">${dashboard.departmentWiseStudents.length}</div>
          <div class="stat-caption">Across active student cohorts</div>
        </div>
      </div>

      <div class="dashboard-grid">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Department-wise Student Counts</h2>
          </div>
          <div class="card-body">
            ${renderDepartmentDistribution(dashboard.departmentWiseStudents, dashboard.totalStudents)}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Recent Student Registrations</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="facultyGoStudentsBtn">Open Directory</button>
          </div>
          <div class="card-body">
            ${
              dashboard.recentStudents.length
                ? `<div class="table-wrapper"><table>
                    <thead><tr><th>Roll No</th><th>Name</th><th>Department</th><th>Year</th></tr></thead>
                    <tbody>
                      ${dashboard.recentStudents
                        .map(
                          (s) => `<tr>
                            <td><strong>${escapeHtml(s.rollNumber)}</strong></td>
                            <td>${escapeHtml(s.name)}</td>
                            <td>${escapeHtml(s.department)}</td>
                            <td>Year ${escapeHtml(s.year)}</td>
                          </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table></div>`
                : '<div class="empty-state">No students found.</div>'
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById('facultyGoStudentsBtn')?.addEventListener('click', () => switchTab('students'));
  }

  /* ==================== STUDENT DIRECTORY / MANAGEMENT ==================== */
  async function renderStudentsSection(container, { canManage }) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${canManage ? 'Student Records' : 'Student Directory'}</h2>
          ${canManage ? '<button type="button" id="addStudentBtn" class="btn btn-primary">+ Add Student</button>' : ''}
        </div>
        <div class="card-body">
          <div class="toolbar">
            <input
              type="text"
              id="studentSearchInput"
              class="form-control search-input"
              placeholder="Search by student name or roll number..."
              value="${escapeHtml(state.studentFilters.search)}"
            />
            <select id="studentDeptFilter" class="form-control filter-select">
              <option value="">All Departments</option>
            </select>
            <select id="studentYearFilter" class="form-control filter-select">
              <option value="">All Years</option>
              <option value="1" ${state.studentFilters.year === '1' ? 'selected' : ''}>Year 1</option>
              <option value="2" ${state.studentFilters.year === '2' ? 'selected' : ''}>Year 2</option>
              <option value="3" ${state.studentFilters.year === '3' ? 'selected' : ''}>Year 3</option>
              <option value="4" ${state.studentFilters.year === '4' ? 'selected' : ''}>Year 4</option>
            </select>
            <button type="button" id="studentFilterBtn" class="btn btn-primary">Search</button>
            <button type="button" id="studentResetBtn" class="btn btn-secondary">Reset</button>
          </div>
          <div id="studentsTableContainer">${renderLoading('Loading students...')}</div>
        </div>
      </div>
    `;

    const searchInput = document.getElementById('studentSearchInput');
    const deptSelect = document.getElementById('studentDeptFilter');
    const yearSelect = document.getElementById('studentYearFilter');

    async function loadStudents() {
      const tableBox = document.getElementById('studentsTableContainer');
      tableBox.innerHTML = renderLoading('Fetching students...');

      const { students } = await api.get('/students', {
        search: state.studentFilters.search,
        department: state.studentFilters.department,
        year: state.studentFilters.year,
      });

      students.forEach((s) => {
        if (s.department) state.knownStudentDepts.add(s.department);
      });

      const currentDept = state.studentFilters.department;
      const deptOptions = Array.from(state.knownStudentDepts).sort();
      deptSelect.innerHTML =
        '<option value="">All Departments</option>' +
        deptOptions
          .map(
            (d) =>
              `<option value="${escapeHtml(d)}" ${d === currentDept ? 'selected' : ''}>${escapeHtml(d)}</option>`
          )
          .join('');

      if (!students.length) {
        tableBox.innerHTML = '<div class="empty-state">No student records match your current criteria.</div>';
        return;
      }

      tableBox.innerHTML = `
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Roll Number</th>
                <th>Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Year / Sem</th>
                <th>Phone</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${students
                .map(
                  (s) => `
                    <tr>
                      <td><strong>${escapeHtml(s.rollNumber)}</strong></td>
                      <td>${escapeHtml(s.name)}</td>
                      <td>${escapeHtml(s.email)}</td>
                      <td>${escapeHtml(s.department)}</td>
                      <td>Year ${escapeHtml(s.year)} &bull; Sem ${escapeHtml(s.semester)}</td>
                      <td>${escapeHtml(s.phone)}</td>
                      <td>
                        <div class="actions-cell">
                          <button type="button" class="btn btn-secondary btn-sm js-view-student" data-id="${escapeHtml(s._id)}">View</button>
                          ${
                            canManage
                              ? `<button type="button" class="btn btn-primary btn-sm js-edit-student" data-id="${escapeHtml(s._id)}">Edit</button>
                                 <button type="button" class="btn btn-danger btn-sm js-delete-student" data-id="${escapeHtml(s._id)}" data-name="${escapeHtml(s.name)}">Delete</button>`
                              : ''
                          }
                        </div>
                      </td>
                    </tr>
                  `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      tableBox.querySelectorAll('.js-view-student').forEach((btn) => {
        btn.addEventListener('click', () => handleViewStudent(btn.getAttribute('data-id')));
      });

      if (canManage) {
        tableBox.querySelectorAll('.js-edit-student').forEach((btn) => {
          btn.addEventListener('click', () => handleOpenStudentForm(btn.getAttribute('data-id'), loadStudents));
        });
        tableBox.querySelectorAll('.js-delete-student').forEach((btn) => {
          btn.addEventListener('click', () =>
            handleDeleteStudent(btn.getAttribute('data-id'), btn.getAttribute('data-name'), loadStudents)
          );
        });
      }
    }

    const applyFilters = () => {
      state.studentFilters.search = searchInput.value.trim();
      state.studentFilters.department = deptSelect.value;
      state.studentFilters.year = yearSelect.value;
      loadStudents().catch((err) => showToast(err.message, 'error'));
    };

    document.getElementById('studentFilterBtn').addEventListener('click', applyFilters);
    deptSelect.addEventListener('change', applyFilters);
    yearSelect.addEventListener('change', applyFilters);
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyFilters();
    });

    document.getElementById('studentResetBtn').addEventListener('click', () => {
      state.studentFilters = { search: '', department: '', year: '' };
      searchInput.value = '';
      deptSelect.value = '';
      yearSelect.value = '';
      loadStudents().catch((err) => showToast(err.message, 'error'));
    });

    if (canManage) {
      document.getElementById('addStudentBtn').addEventListener('click', () => {
        handleOpenStudentForm(null, loadStudents);
      });
    }

    await loadStudents();
  }

  async function handleViewStudent(id) {
    try {
      const { student } = await api.get(`/students/${id}`);
      openModal(
        'Student Details',
        `
          <div class="detail-grid">
            <div class="detail-item"><div class="detail-label">Full Name</div><div class="detail-value">${escapeHtml(student.name)}</div></div>
            <div class="detail-item"><div class="detail-label">Roll Number</div><div class="detail-value">${escapeHtml(student.rollNumber)}</div></div>
            <div class="detail-item"><div class="detail-label">Email</div><div class="detail-value">${escapeHtml(student.email)}</div></div>
            <div class="detail-item"><div class="detail-label">Phone</div><div class="detail-value">${escapeHtml(student.phone)}</div></div>
            <div class="detail-item"><div class="detail-label">Department</div><div class="detail-value">${escapeHtml(student.department)}</div></div>
            <div class="detail-item"><div class="detail-label">Year / Semester</div><div class="detail-value">Year ${escapeHtml(student.year)} &bull; Semester ${escapeHtml(student.semester)}</div></div>
            <div class="detail-item full-span"><div class="detail-label">Address</div><div class="detail-value">${escapeHtml(student.address)}</div></div>
            <div class="detail-item"><div class="detail-label">Registered On</div><div class="detail-value">${formatDate(student.createdAt)}</div></div>
            <div class="detail-item"><div class="detail-label">Role</div><div class="detail-value">${escapeHtml(student.role)}</div></div>
          </div>
        `
      );
    } catch (err) {
      showToast(err.message || 'Unable to load student details.', 'error');
    }
  }

  async function handleOpenStudentForm(studentId, onSuccess) {
    let existing = null;
    if (studentId) {
      try {
        const res = await api.get(`/students/${studentId}`);
        existing = res.student;
      } catch (err) {
        showToast(err.message || 'Could not load student record.', 'error');
        return;
      }
    }

    const isEdit = Boolean(existing);
    openModal(
      isEdit ? 'Edit Student Record' : 'Add New Student',
      `
        <div id="studentFormAlert" class="alert alert-error hidden"></div>
        <form id="studentCrudForm">
          <div class="form-grid">
            <div class="form-group">
              <label for="stuName">Full Name *</label>
              <input id="stuName" class="form-control" required value="${escapeHtml(existing?.name || '')}" />
            </div>
            <div class="form-group">
              <label for="stuRoll">Roll Number *</label>
              <input id="stuRoll" class="form-control" required value="${escapeHtml(existing?.rollNumber || '')}" />
            </div>
            <div class="form-group">
              <label for="stuEmail">Email Address *</label>
              <input id="stuEmail" type="email" class="form-control" required value="${escapeHtml(existing?.email || '')}" />
            </div>
            <div class="form-group">
              <label for="stuPassword">${isEdit ? 'New Password (leave blank to keep)' : 'Password *'}</label>
              <input id="stuPassword" type="password" class="form-control" ${isEdit ? '' : 'required'} minlength="6" placeholder="Min. 6 characters" />
            </div>
            <div class="form-group">
              <label for="stuDept">Department *</label>
              <input id="stuDept" class="form-control" required placeholder="e.g. Computer Science" value="${escapeHtml(existing?.department || '')}" />
            </div>
            <div class="form-group">
              <label for="stuPhone">Phone *</label>
              <input id="stuPhone" class="form-control" required value="${escapeHtml(existing?.phone || '')}" />
            </div>
            <div class="form-group">
              <label for="stuYear">Year (1-6) *</label>
              <input id="stuYear" type="number" min="1" max="6" class="form-control" required value="${escapeHtml(existing?.year || 1)}" />
            </div>
            <div class="form-group">
              <label for="stuSem">Semester (1-12) *</label>
              <input id="stuSem" type="number" min="1" max="12" class="form-control" required value="${escapeHtml(existing?.semester || 1)}" />
            </div>
            <div class="form-group full-span">
              <label for="stuAddress">Address *</label>
              <textarea id="stuAddress" class="form-control" rows="2" required>${escapeHtml(existing?.address || '')}</textarea>
            </div>
          </div>
          <div class="modal-footer" style="padding: 1rem 0 0; border-top: 1px solid var(--border); margin-top: 1rem;">
            <button type="button" id="cancelStudentFormBtn" class="btn btn-secondary">Cancel</button>
            <button type="submit" id="saveStudentBtn" class="btn btn-primary">${isEdit ? 'Update Student' : 'Create Student'}</button>
          </div>
        </form>
      `
    );

    document.getElementById('cancelStudentFormBtn').addEventListener('click', closeModal);

    document.getElementById('studentCrudForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById('studentFormAlert');
      const saveBtn = document.getElementById('saveStudentBtn');
      alertBox.classList.add('hidden');

      const payload = {
        name: document.getElementById('stuName').value.trim(),
        rollNumber: document.getElementById('stuRoll').value.trim(),
        email: document.getElementById('stuEmail').value.trim(),
        department: document.getElementById('stuDept').value.trim(),
        phone: document.getElementById('stuPhone').value.trim(),
        year: Number(document.getElementById('stuYear').value),
        semester: Number(document.getElementById('stuSem').value),
        address: document.getElementById('stuAddress').value.trim(),
      };

      const passwordVal = document.getElementById('stuPassword').value;
      if (passwordVal.trim()) {
        payload.password = passwordVal;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      try {
        if (isEdit) {
          await api.put(`/students/${studentId}`, payload);
          showToast('Student updated successfully.');
        } else {
          await api.post('/students', payload);
          showToast('Student added successfully.');
        }
        closeModal();
        await onSuccess();
      } catch (err) {
        alertBox.textContent = err.message || 'Unable to save student.';
        alertBox.classList.remove('hidden');
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? 'Update Student' : 'Create Student';
      }
    });
  }

  function handleDeleteStudent(studentId, studentName, onSuccess) {
    openConfirmModal({
      title: 'Delete Student Record',
      message: `Are you sure you want to permanently delete "${studentName}"? This action cannot be undone.`,
      confirmLabel: 'Delete Student',
      onConfirm: async () => {
        await api.del(`/students/${studentId}`);
        showToast('Student deleted successfully.');
        await onSuccess();
      },
    });
  }

  /* ==================== FACULTY DIRECTORY / MANAGEMENT ==================== */
  async function renderFacultySection(container, { canManage }) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${canManage ? 'Faculty Management' : 'Faculty Directory'}</h2>
          ${canManage ? '<button type="button" id="addFacultyBtn" class="btn btn-primary">+ Add Faculty</button>' : ''}
        </div>
        <div class="card-body">
          <div class="toolbar">
            <input
              type="text"
              id="facultySearchInput"
              class="form-control search-input"
              placeholder="Search by faculty name or employee ID..."
              value="${escapeHtml(state.facultyFilters.search)}"
            />
            <select id="facultyDeptFilter" class="form-control filter-select">
              <option value="">All Departments</option>
            </select>
            <button type="button" id="facultyFilterBtn" class="btn btn-primary">Search</button>
            <button type="button" id="facultyResetBtn" class="btn btn-secondary">Reset</button>
          </div>
          <div id="facultyTableContainer">${renderLoading('Loading faculty records...')}</div>
        </div>
      </div>
    `;

    const searchInput = document.getElementById('facultySearchInput');
    const deptSelect = document.getElementById('facultyDeptFilter');

    async function loadFaculty() {
      const tableBox = document.getElementById('facultyTableContainer');
      tableBox.innerHTML = renderLoading('Fetching faculty...');

      const { faculty } = await api.get('/faculty', {
        search: state.facultyFilters.search,
        department: state.facultyFilters.department,
      });

      faculty.forEach((f) => {
        if (f.department) state.knownFacultyDepts.add(f.department);
      });

      const currentDept = state.facultyFilters.department;
      const deptOptions = Array.from(state.knownFacultyDepts).sort();
      deptSelect.innerHTML =
        '<option value="">All Departments</option>' +
        deptOptions
          .map(
            (d) =>
              `<option value="${escapeHtml(d)}" ${d === currentDept ? 'selected' : ''}>${escapeHtml(d)}</option>`
          )
          .join('');

      if (!faculty.length) {
        tableBox.innerHTML = '<div class="empty-state">No faculty records match your current criteria.</div>';
        return;
      }

      tableBox.innerHTML = `
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Designation</th>
                <th>Phone</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${faculty
                .map(
                  (f) => `
                    <tr>
                      <td><strong>${escapeHtml(f.employeeId)}</strong></td>
                      <td>${escapeHtml(f.name)}</td>
                      <td>${escapeHtml(f.email)}</td>
                      <td>${escapeHtml(f.department)}</td>
                      <td>${escapeHtml(f.designation)}</td>
                      <td>${escapeHtml(f.phone)}</td>
                      <td>
                        <div class="actions-cell">
                          <button type="button" class="btn btn-secondary btn-sm js-view-faculty" data-id="${escapeHtml(f._id)}">View</button>
                          ${
                            canManage
                              ? `<button type="button" class="btn btn-primary btn-sm js-edit-faculty" data-id="${escapeHtml(f._id)}">Edit</button>
                                 <button type="button" class="btn btn-danger btn-sm js-delete-faculty" data-id="${escapeHtml(f._id)}" data-name="${escapeHtml(f.name)}">Delete</button>`
                              : ''
                          }
                        </div>
                      </td>
                    </tr>
                  `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      tableBox.querySelectorAll('.js-view-faculty').forEach((btn) => {
        btn.addEventListener('click', () => handleViewFaculty(btn.getAttribute('data-id')));
      });

      if (canManage) {
        tableBox.querySelectorAll('.js-edit-faculty').forEach((btn) => {
          btn.addEventListener('click', () => handleOpenFacultyForm(btn.getAttribute('data-id'), loadFaculty));
        });
        tableBox.querySelectorAll('.js-delete-faculty').forEach((btn) => {
          btn.addEventListener('click', () =>
            handleDeleteFaculty(btn.getAttribute('data-id'), btn.getAttribute('data-name'), loadFaculty)
          );
        });
      }
    }

    const applyFilters = () => {
      state.facultyFilters.search = searchInput.value.trim();
      state.facultyFilters.department = deptSelect.value;
      loadFaculty().catch((err) => showToast(err.message, 'error'));
    };

    document.getElementById('facultyFilterBtn').addEventListener('click', applyFilters);
    deptSelect.addEventListener('change', applyFilters);
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyFilters();
    });

    document.getElementById('facultyResetBtn').addEventListener('click', () => {
      state.facultyFilters = { search: '', department: '' };
      searchInput.value = '';
      deptSelect.value = '';
      loadFaculty().catch((err) => showToast(err.message, 'error'));
    });

    if (canManage) {
      document.getElementById('addFacultyBtn').addEventListener('click', () => {
        handleOpenFacultyForm(null, loadFaculty);
      });
    }

    await loadFaculty();
  }

  async function handleViewFaculty(id) {
    try {
      const { faculty } = await api.get(`/faculty/${id}`);
      openModal(
        'Faculty Member Details',
        `
          <div class="detail-grid">
            <div class="detail-item"><div class="detail-label">Full Name</div><div class="detail-value">${escapeHtml(faculty.name)}</div></div>
            <div class="detail-item"><div class="detail-label">Employee ID</div><div class="detail-value">${escapeHtml(faculty.employeeId)}</div></div>
            <div class="detail-item"><div class="detail-label">Email</div><div class="detail-value">${escapeHtml(faculty.email)}</div></div>
            <div class="detail-item"><div class="detail-label">Phone</div><div class="detail-value">${escapeHtml(faculty.phone)}</div></div>
            <div class="detail-item"><div class="detail-label">Department</div><div class="detail-value">${escapeHtml(faculty.department)}</div></div>
            <div class="detail-item"><div class="detail-label">Designation</div><div class="detail-value">${escapeHtml(faculty.designation)}</div></div>
            <div class="detail-item"><div class="detail-label">Joined On</div><div class="detail-value">${formatDate(faculty.createdAt)}</div></div>
            <div class="detail-item"><div class="detail-label">Role</div><div class="detail-value">${escapeHtml(faculty.role)}</div></div>
          </div>
        `
      );
    } catch (err) {
      showToast(err.message || 'Unable to load faculty details.', 'error');
    }
  }

  async function handleOpenFacultyForm(facultyId, onSuccess) {
    let existing = null;
    if (facultyId) {
      try {
        const res = await api.get(`/faculty/${facultyId}`);
        existing = res.faculty;
      } catch (err) {
        showToast(err.message || 'Could not load faculty record.', 'error');
        return;
      }
    }

    const isEdit = Boolean(existing);
    openModal(
      isEdit ? 'Edit Faculty Member' : 'Add New Faculty Member',
      `
        <div id="facultyFormAlert" class="alert alert-error hidden"></div>
        <form id="facultyCrudForm">
          <div class="form-grid">
            <div class="form-group">
              <label for="facName">Full Name *</label>
              <input id="facName" class="form-control" required value="${escapeHtml(existing?.name || '')}" />
            </div>
            <div class="form-group">
              <label for="facEmpId">Employee ID *</label>
              <input id="facEmpId" class="form-control" required value="${escapeHtml(existing?.employeeId || '')}" />
            </div>
            <div class="form-group">
              <label for="facEmail">Email Address *</label>
              <input id="facEmail" type="email" class="form-control" required value="${escapeHtml(existing?.email || '')}" />
            </div>
            <div class="form-group">
              <label for="facPassword">${isEdit ? 'New Password (leave blank to keep)' : 'Password *'}</label>
              <input id="facPassword" type="password" class="form-control" ${isEdit ? '' : 'required'} minlength="6" placeholder="Min. 6 characters" />
            </div>
            <div class="form-group">
              <label for="facDept">Department *</label>
              <input id="facDept" class="form-control" required placeholder="e.g. Computer Science" value="${escapeHtml(existing?.department || '')}" />
            </div>
            <div class="form-group">
              <label for="facDesig">Designation *</label>
              <input id="facDesig" class="form-control" required placeholder="e.g. Associate Professor" value="${escapeHtml(existing?.designation || '')}" />
            </div>
            <div class="form-group full-span">
              <label for="facPhone">Phone *</label>
              <input id="facPhone" class="form-control" required value="${escapeHtml(existing?.phone || '')}" />
            </div>
          </div>
          <div class="modal-footer" style="padding: 1rem 0 0; border-top: 1px solid var(--border); margin-top: 1rem;">
            <button type="button" id="cancelFacultyFormBtn" class="btn btn-secondary">Cancel</button>
            <button type="submit" id="saveFacultyBtn" class="btn btn-primary">${isEdit ? 'Update Faculty' : 'Create Faculty'}</button>
          </div>
        </form>
      `
    );

    document.getElementById('cancelFacultyFormBtn').addEventListener('click', closeModal);

    document.getElementById('facultyCrudForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById('facultyFormAlert');
      const saveBtn = document.getElementById('saveFacultyBtn');
      alertBox.classList.add('hidden');

      const payload = {
        name: document.getElementById('facName').value.trim(),
        employeeId: document.getElementById('facEmpId').value.trim(),
        email: document.getElementById('facEmail').value.trim(),
        department: document.getElementById('facDept').value.trim(),
        designation: document.getElementById('facDesig').value.trim(),
        phone: document.getElementById('facPhone').value.trim(),
      };

      const passwordVal = document.getElementById('facPassword').value;
      if (passwordVal.trim()) {
        payload.password = passwordVal;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      try {
        if (isEdit) {
          await api.put(`/faculty/${facultyId}`, payload);
          showToast('Faculty member updated successfully.');
        } else {
          await api.post('/faculty', payload);
          showToast('Faculty member added successfully.');
        }
        closeModal();
        await onSuccess();
      } catch (err) {
        alertBox.textContent = err.message || 'Unable to save faculty member.';
        alertBox.classList.remove('hidden');
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? 'Update Faculty' : 'Create Faculty';
      }
    });
  }

  function handleDeleteFaculty(facultyId, facultyName, onSuccess) {
    openConfirmModal({
      title: 'Delete Faculty Member',
      message: `Are you sure you want to permanently delete "${facultyName}"? This action cannot be undone.`,
      confirmLabel: 'Delete Faculty',
      onConfirm: async () => {
        await api.del(`/faculty/${facultyId}`);
        showToast('Faculty member deleted successfully.');
        await onSuccess();
      },
    });
  }

  /* ==================== CHANGE PASSWORD COMPONENT ==================== */
  function renderChangePasswordCard() {
    return `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Change Password</h2>
        </div>
        <div class="card-body">
          <form id="changePasswordForm">
            <div class="form-grid">
              <div class="form-group">
                <label for="currentPasswordInput">Current Password</label>
                <input id="currentPasswordInput" type="password" class="form-control" required />
              </div>
              <div class="form-group">
                <label for="newPasswordInput">New Password (min 6 chars)</label>
                <input id="newPasswordInput" type="password" class="form-control" minlength="6" required />
              </div>
            </div>
            <div style="margin-top: 1rem;">
              <button type="submit" id="changePwdBtn" class="btn btn-primary">Update Password</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  function bindChangePasswordForm() {
    const form = document.getElementById('changePasswordForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('changePwdBtn');
      const currentPassword = document.getElementById('currentPasswordInput').value;
      const newPassword = document.getElementById('newPasswordInput').value;

      btn.disabled = true;
      btn.textContent = 'Updating...';
      try {
        await api.post('/auth/change-password', { currentPassword, newPassword });
        form.reset();
        showToast('Password updated successfully.');
      } catch (err) {
        showToast(err.message || 'Unable to update password.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Update Password';
      }
    });
  }

  /* ==================== ADMIN PROFILE ==================== */
  async function renderAdminProfile(container) {
    const { profile } = await api.get('/admin/profile');

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Administrator Profile</h2>
          <span class="role-badge role-admin">${escapeHtml(profile.role)}</span>
        </div>
        <div class="card-body">
          <form id="adminProfileForm">
            <div class="form-grid">
              <div class="form-group">
                <label for="adminNameInput">Full Name</label>
                <input id="adminNameInput" class="form-control" required value="${escapeHtml(profile.name)}" />
              </div>
              <div class="form-group">
                <label for="adminEmailInput">Email Address</label>
                <input id="adminEmailInput" type="email" class="form-control" required value="${escapeHtml(profile.email)}" />
              </div>
              <div class="form-group">
                <label>Account Role</label>
                <input class="form-control" readonly value="${escapeHtml(profile.role)}" />
              </div>
              <div class="form-group">
                <label>Member Since</label>
                <input class="form-control" readonly value="${formatDate(profile.createdAt)}" />
              </div>
            </div>
            <div style="margin-top: 1rem;">
              <button type="submit" id="saveAdminProfileBtn" class="btn btn-primary">Save Profile Changes</button>
            </div>
          </form>
        </div>
      </div>
      ${renderChangePasswordCard()}
    `;

    document.getElementById('adminProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('saveAdminProfileBtn');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const res = await api.put('/admin/profile', {
          name: document.getElementById('adminNameInput').value.trim(),
          email: document.getElementById('adminEmailInput').value.trim(),
        });
        state.user.name = res.profile.name;
        state.user.email = res.profile.email;
        api.setSession(api.getToken(), state.user);
        updateTopbarUser(state.user);
        showToast('Admin profile updated successfully.');
      } catch (err) {
        showToast(err.message || 'Failed to update profile.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Profile Changes';
      }
    });

    bindChangePasswordForm();
  }

  /* ==================== FACULTY PROFILE ==================== */
  async function renderFacultyProfile(container) {
    const { faculty } = await api.get('/faculty/profile');

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Faculty Profile</h2>
          <span class="role-badge role-faculty">${escapeHtml(faculty.employeeId)}</span>
        </div>
        <div class="card-body">
          <form id="facultyProfileForm">
            <div class="form-grid">
              <div class="form-group">
                <label for="facProfileName">Full Name (Editable)</label>
                <input id="facProfileName" class="form-control" required value="${escapeHtml(faculty.name)}" />
              </div>
              <div class="form-group">
                <label for="facProfilePhone">Phone Number (Editable)</label>
                <input id="facProfilePhone" class="form-control" required value="${escapeHtml(faculty.phone)}" />
              </div>
              <div class="form-group">
                <label>Email Address</label>
                <input class="form-control" readonly value="${escapeHtml(faculty.email)}" />
              </div>
              <div class="form-group">
                <label>Employee ID</label>
                <input class="form-control" readonly value="${escapeHtml(faculty.employeeId)}" />
              </div>
              <div class="form-group">
                <label>Department</label>
                <input class="form-control" readonly value="${escapeHtml(faculty.department)}" />
              </div>
              <div class="form-group">
                <label>Designation</label>
                <input class="form-control" readonly value="${escapeHtml(faculty.designation)}" />
              </div>
            </div>
            <div style="margin-top: 1rem;">
              <button type="submit" id="saveFacultyProfileBtn" class="btn btn-primary">Save Permitted Details</button>
            </div>
          </form>
        </div>
      </div>
      ${renderChangePasswordCard()}
    `;

    document.getElementById('facultyProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('saveFacultyProfileBtn');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const res = await api.put('/faculty/profile', {
          name: document.getElementById('facProfileName').value.trim(),
          phone: document.getElementById('facProfilePhone').value.trim(),
        });
        state.user.name = res.faculty.name;
        api.setSession(api.getToken(), state.user);
        updateTopbarUser(state.user);
        showToast('Faculty profile updated successfully.');
      } catch (err) {
        showToast(err.message || 'Unable to update profile.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Permitted Details';
      }
    });

    bindChangePasswordForm();
  }

  /* ==================== STUDENT VIEWS ==================== */
  async function renderStudentOverview(container) {
    const { student } = await api.get('/student/profile');

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Roll Number</div>
          <div class="stat-value" style="font-size: 1.5rem;">${escapeHtml(student.rollNumber)}</div>
          <div class="stat-caption">Official Student ID</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Department</div>
          <div class="stat-value" style="font-size: 1.3rem;">${escapeHtml(student.department)}</div>
          <div class="stat-caption">Academic Division</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Current Standing</div>
          <div class="stat-value" style="font-size: 1.5rem;">Year ${escapeHtml(student.year)} &bull; Sem ${escapeHtml(student.semester)}</div>
          <div class="stat-caption">Enrolled Academic Term</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Welcome, ${escapeHtml(student.name)}</h2>
          <button type="button" id="studentEditPersonalBtn" class="btn btn-secondary btn-sm">Update Contact Info</button>
        </div>
        <div class="card-body">
          <div class="detail-grid">
            <div class="detail-item"><div class="detail-label">Institutional Email</div><div class="detail-value">${escapeHtml(student.email)}</div></div>
            <div class="detail-item"><div class="detail-label">Phone Number</div><div class="detail-value">${escapeHtml(student.phone)}</div></div>
            <div class="detail-item full-span"><div class="detail-label">Residential Address</div><div class="detail-value">${escapeHtml(student.address)}</div></div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('studentEditPersonalBtn')?.addEventListener('click', () => switchTab('personal'));
  }

  async function renderStudentPersonal(container) {
    const { student } = await api.get('/student/profile');

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Personal Information</h2>
          <span class="role-badge role-student">${escapeHtml(student.rollNumber)}</span>
        </div>
        <div class="card-body">
          <div class="alert alert-info">
            You may update your contact name, phone number, and address. Academic records can only be updated by an administrator.
          </div>
          <form id="studentPersonalForm">
            <div class="form-grid">
              <div class="form-group">
                <label for="stuPersonalName">Full Name</label>
                <input id="stuPersonalName" class="form-control" required value="${escapeHtml(student.name)}" />
              </div>
              <div class="form-group">
                <label for="stuPersonalPhone">Phone Number</label>
                <input id="stuPersonalPhone" class="form-control" required value="${escapeHtml(student.phone)}" />
              </div>
              <div class="form-group">
                <label>Institutional Email</label>
                <input class="form-control" readonly value="${escapeHtml(student.email)}" />
              </div>
              <div class="form-group">
                <label>Registered Since</label>
                <input class="form-control" readonly value="${formatDate(student.createdAt)}" />
              </div>
              <div class="form-group full-span">
                <label for="stuPersonalAddress">Residential Address</label>
                <textarea id="stuPersonalAddress" class="form-control" rows="2" required>${escapeHtml(student.address)}</textarea>
              </div>
            </div>
            <div style="margin-top: 1rem;">
              <button type="submit" id="saveStudentPersonalBtn" class="btn btn-primary">Save Personal Details</button>
            </div>
          </form>
        </div>
      </div>
      ${renderChangePasswordCard()}
    `;

    document.getElementById('studentPersonalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('saveStudentPersonalBtn');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const res = await api.put('/student/profile', {
          name: document.getElementById('stuPersonalName').value.trim(),
          phone: document.getElementById('stuPersonalPhone').value.trim(),
          address: document.getElementById('stuPersonalAddress').value.trim(),
        });
        state.user.name = res.student.name;
        api.setSession(api.getToken(), state.user);
        updateTopbarUser(state.user);
        showToast('Personal information updated successfully.');
      } catch (err) {
        showToast(err.message || 'Unable to update personal details.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Personal Details';
      }
    });

    bindChangePasswordForm();
  }

  async function renderStudentAcademic(container) {
    const { student } = await api.get('/student/profile');

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Academic Information</h2>
          <span class="role-badge role-student">Read-Only</span>
        </div>
        <div class="card-body">
          <div class="detail-grid">
            <div class="detail-item"><div class="detail-label">Student Name</div><div class="detail-value">${escapeHtml(student.name)}</div></div>
            <div class="detail-item"><div class="detail-label">Roll Number</div><div class="detail-value">${escapeHtml(student.rollNumber)}</div></div>
            <div class="detail-item"><div class="detail-label">Department</div><div class="detail-value">${escapeHtml(student.department)}</div></div>
            <div class="detail-item"><div class="detail-label">Academic Year</div><div class="detail-value">Year ${escapeHtml(student.year)}</div></div>
            <div class="detail-item"><div class="detail-label">Current Semester</div><div class="detail-value">Semester ${escapeHtml(student.semester)}</div></div>
            <div class="detail-item"><div class="detail-label">Enrollment Date</div><div class="detail-value">${formatDate(student.createdAt)}</div></div>
          </div>
        </div>
      </div>
    `;
  }

  /* ==================== DASHBOARD BOOTSTRAP ==================== */
  async function initDashboardPage() {
    const dashboardContent = document.getElementById('dashboardContent');
    if (!dashboardContent) return;

    if (!api.getToken()) {
      api.redirectToLogin();
      return;
    }

    const handleLogout = () => {
      api.clearSession();
      global.location.href = 'index.html';
    };

    document.getElementById('sidebarLogoutBtn')?.addEventListener('click', handleLogout);
    document.getElementById('topbarLogoutBtn')?.addEventListener('click', handleLogout);
    document.getElementById('appModalClose')?.addEventListener('click', closeModal);
    document.getElementById('appModalBackdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'appModalBackdrop') closeModal();
    });

    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    document.getElementById('menuToggleBtn')?.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      overlay.classList.toggle('open');
    });
    overlay?.addEventListener('click', closeMobileSidebar);

    try {
      const { user } = await api.get('/auth/me');
      state.user = {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      };
      api.setSession(api.getToken(), state.user);
      updateTopbarUser(state.user);
      await switchTab('overview');
    } catch (err) {
      dashboardContent.innerHTML = `
        <div class="alert alert-error">${escapeHtml(err.message || 'Unable to verify session.')}</div>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initLoginPage();
    initDashboardPage();
  });
})(window);
