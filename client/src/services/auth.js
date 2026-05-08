import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const AUTH_STORAGE_KEY = 'digital-pill-auth';

const authApi = axios.create({
  baseURL: `${API_BASE_URL}/api/auth`,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function signupUser(payload) {
  return authApi.post('/signup', payload);
}

export function loginUser(payload) {
  return authApi.post('/login', payload);
}

export function storeAuthSession(session) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}
