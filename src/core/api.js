import axios from 'axios';

// Se estiver no seu PC desenvolvendo, usa porta 8080. 
// Em produção (na Prefeitura/Docker), usa '/api' direto pelo Nginx.
const BASE_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:8080/api'
  : '/api';

const api = axios.create({
  baseURL: BASE_URL, 
  headers: { 'Content-Type': 'application/json' }
});

export default api;