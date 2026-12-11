(function initApiModule(global) {
  const host = global.location && global.location.hostname;
  const resolvedHost = host === 'localhost' || host === '127.0.0.1' ? host : '127.0.0.1';
  const API_BASE_URL = `http://${resolvedHost}:5000/api`;

  const TOKEN_KEY = 'cas_auth_token';
  const USER_KEY = 'cas_auth_user';

  function getToken() {
    return global.localStorage.getItem(TOKEN_KEY);
  }

  function getStoredUser() {
    try {
      const raw = global.localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_err) {
      return null;
    }
  }

  function setSession(token, user) {
    global.localStorage.setItem(TOKEN_KEY, token);
    global.localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    global.localStorage.removeItem(TOKEN_KEY);
    global.localStorage.removeItem(USER_KEY);
  }

  function redirectToLogin(reason) {
    clearSession();
    const isIndex =
      global.location.pathname.endsWith('index.html') ||
      global.location.pathname.endsWith('/') ||
      global.location.pathname === '';

    if (!isIndex) {
      const suffix = reason ? `?reason=${encodeURIComponent(reason)}` : '';
      global.location.href = `index.html${suffix}`;
    }
  }

  async function request(endpoint, options = {}) {
    const { method = 'GET', body = null, skipAuthRedirect = false } = options;
    const headers = {};
    const token = getToken();

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const fetchOptions = {
      method,
      headers,
    };

    if (body !== null && body !== undefined) {
      headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await global.fetch(`${API_BASE_URL}${endpoint}`, fetchOptions);
    } catch (_networkError) {
      const error = new Error(
        'Unable to connect to the server. Please ensure the backend is running on port 5000.'
      );
      error.status = 0;
      error.isNetworkError = true;
      throw error;
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch (_parseError) {
      payload = { success: false, message: 'Invalid response received from server.' };
    }

    if (!response.ok) {
      if (response.status === 401 && !skipAuthRedirect) {
        redirectToLogin('expired');
      }

      const error = new Error(
        (payload && payload.message) || `Request failed with status ${response.status}.`
      );
      error.status = response.status;
      error.errors = (payload && payload.errors) || [];
      throw error;
    }

    return payload;
  }

  function buildQuery(params = {}) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        searchParams.append(key, String(value).trim());
      }
    });
    const qs = searchParams.toString();
    return qs ? `?${qs}` : '';
  }

  global.CollegeAPI = {
    API_BASE_URL,
    getToken,
    getStoredUser,
    setSession,
    clearSession,
    redirectToLogin,
    request,
    get(endpoint, params) {
      return request(`${endpoint}${buildQuery(params)}`, { method: 'GET' });
    },
    post(endpoint, body, options = {}) {
      return request(endpoint, { ...options, method: 'POST', body });
    },
    put(endpoint, body, options = {}) {
      return request(endpoint, { ...options, method: 'PUT', body });
    },
    del(endpoint, options = {}) {
      return request(endpoint, { ...options, method: 'DELETE' });
    },
  };
})(window);
