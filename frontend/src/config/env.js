const DEFAULT_BACKEND_URL = 'http://localhost:3001';

export const SOCKET_URL = (
  process.env.NEXT_PUBLIC_SOCKET_URL || DEFAULT_BACKEND_URL
).replace(/\/+$/, '');

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_SOCKET_URL ||
  DEFAULT_BACKEND_URL
).replace(/\/+$/, '');
