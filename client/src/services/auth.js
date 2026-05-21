import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const AUTH_STORAGE_KEY = 'digital-pill-auth';

const authApi = axios.create({
  baseURL: `${API_BASE_URL}/api/auth`,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function buildAuthHeaders() {
  const session = getAuthSession();
  const token = session?.token;

  return token
    ? {
        Authorization: `Bearer ${token}`,
      }
    : {};
}

export function signupUser(payload) {
  return authApi.post('/signup', payload);
}

export function loginUser(payload) {
  return authApi.post('/login', payload);
}

export function storeAuthSession(session) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function getAuthSession() {
  const session = localStorage.getItem(AUTH_STORAGE_KEY);

  if (!session) {
    return null;
  }

  try {
    return JSON.parse(session);
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

export function clearAuthSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

export function updateStoredAuthUser(nextUser) {
  const session = getAuthSession();

  if (!session) {
    return;
  }

  storeAuthSession({
    ...session,
    user: nextUser,
  });
}

export function fetchProfile() {
  return axios.get(`${API_BASE_URL}/api/profile`, {
    headers: buildAuthHeaders(),
  });
}

export function updateProfile(payload) {
  return axios.patch(`${API_BASE_URL}/api/profile`, payload, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
  });
}

export function verifyCurrentPassword(payload) {
  return axios.post(`${API_BASE_URL}/api/profile/verify-password`, payload, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
  });
}

export function updateProfilePassword(payload) {
  return axios.patch(`${API_BASE_URL}/api/profile/password`, payload, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
  });
}

export function deleteProfile(payload) {
  return axios.delete(`${API_BASE_URL}/api/profile`, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
    data: payload,
  });
}
