// Fetch wrapper for the /api/v1 JSON endpoints; a failed request throws an Error with the HTTP status in `code`.

export async function api(path, options = {}) {
  const {method = 'GET', body} = options;
  const response = await fetch('/api/v1' + path, {
    method,
    ...(body === undefined ? {} : {
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
    })
  });
  if (response.status === 204) return;
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    const fields = Array.isArray(problem.errors) ? problem.errors.map((item) => item.message).join(' ') : '';
    const error = new Error(fields || (typeof problem.detail === 'string' ? problem.detail : 'İşlem tamamlanamadı.'));
    error.code = response.status;
    throw error;
  }
  return response.json();
}
