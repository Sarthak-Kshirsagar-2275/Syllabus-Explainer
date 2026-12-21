const isLocalHost =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

export const API_URL = isLocalHost
  ? 'http://localhost:8080/api/explain'
  : 'https://syllabus-explainer-backend.vercel.app/api/explain';

export const THREE_CDN_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
export const THREE_SRI = 'sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu';
export const REQUEST_TIMEOUT_MS = 20_000;
export const MAX_INPUT_LENGTH = 12_000;
export const WARN_INPUT_LENGTH = 11_000;
