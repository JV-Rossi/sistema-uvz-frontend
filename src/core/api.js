import axios from 'axios';

const hostname = window.location.hostname;

const BASE_URL =
  hostname === 'localhost' || hostname === '127.0.0.1'
    ? 'http://localhost:8080/api'
    : hostname.endsWith('github.io')
      ? 'https://sistema-uvz-backend.onrender.com/api'
      : import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' }
});

export default api;