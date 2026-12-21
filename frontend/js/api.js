import { API_URL, REQUEST_TIMEOUT_MS } from './config.js';

export async function requestExplanation(text, { signal, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      throw new Error(data?.error || 'Could not generate an explanation right now. Please try again.');
    }

    const explanation =
      typeof data?.explanation === 'string' && data.explanation.trim()
        ? data.explanation
        : 'No explanation generated. Please try again.';

    return {
      explanation,
      spatial_flag: typeof data?.spatial_flag === 'string' ? data.spatial_flag : 'none',
    };
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener('abort', forwardAbort);
  }
}
