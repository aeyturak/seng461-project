// Fetch wrapper for the /api/v1 JSON endpoints: one error type, a time limit, and the end of the session.

import {endSession, user} from './session.js';

const TIMEOUT = 15_000;
export const AI_TIMEOUT = 40_000;  // The server itself waits up to 30 s for the model.

// `status` is the HTTP status, or 0 when no answer arrived (offline, server down, time limit).
// `fields` holds the messages of a 422 answer by field name, such as {email: '…'}.
export class ApiError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

async function failure(response) {
  const problem = await response.json().catch(() => ({}));
  const errors = Array.isArray(problem.errors) ? problem.errors : [];
  const message = errors.map((item) => item.message).join(' ') ||
    (typeof problem.detail === 'string' ? problem.detail :
      response.status < 500 ? 'İşlem tamamlanamadı.' : 'Sunucuda bir sorun oluştu. Biraz sonra tekrar deneyin.');
  return new ApiError(message, response.status, Object.fromEntries(errors.map((item) => [item.field, item.message])));
}

// Throws an ApiError, except when the caller cancels through `signal`: then it throws the browser's own AbortError.
export async function api(path, {method = 'GET', body, signal, timeout = TIMEOUT} = {}) {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), timeout);
  try {
    const response = await fetch('/api/v1' + path, {
      method,
      signal: signal ? AbortSignal.any([limit.signal, signal]) : limit.signal,
      ...(body === undefined ? {} : {
        headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
      })
    });
    if (response.status === 204) return;
    if (response.ok) return await response.json();
    // Under /auth a 401 means a wrong password; with nobody signed in it only answers the session check.
    if (response.status === 401 && user && !path.startsWith('/auth/')) endSession();
    throw await failure(response);
  } catch (error) {
    if (error instanceof ApiError || signal?.aborted) throw error;
    throw new ApiError(limit.signal.aborted ? 'Sunucu zamanında yanıt vermedi. Tekrar deneyin.' :
      'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.');
  } finally {
    clearTimeout(timer);
  }
}
