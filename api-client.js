/* One transport for the workbench and the independent sequential demo. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AutoCFMAPI = api;
})(typeof window === 'object' ? window : globalThis, function (root) {
  'use strict';
  let csrf = '';
  function url(path) {
    const configured = root.AUTO_CFM_API_BASE_URL || root.document?.querySelector('meta[name="autocfm-api-base-url"]')?.content;
    const page = root.document?.baseURI || root.location?.href || 'http://localhost/';
    const base = configured ? new URL(String(configured).replace(/\/?$/, '/'), page) : new URL('.', page);
    return new URL(String(path).replace(/^\/+/, ''), base).href;
  }
  async function request(path, body, {signal} = {}) {
    if (body !== undefined && !csrf) await request('/api/health');
    const endpoint = url(path);
    const response = await root.fetch(endpoint, {
      signal,
      method: body === undefined ? 'GET' : 'POST',
      credentials: new URL(endpoint).origin === new URL(root.location?.href || endpoint).origin ? 'same-origin' : 'include',
      headers: body === undefined ? {} : {'Content-Type': 'application/json', 'X-CSRF-Token': csrf},
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let value;
    try { value = await response.json(); }
    catch { throw new Error(`服务返回了无法读取的响应（HTTP ${response.status}）。请检查 API 地址。`); }
    if (!response.ok) {
      const error = new Error(typeof value.error === 'string' ? value.error : value.error?.message || value.message || `HTTP ${response.status}`);
      error.code = value.code || value.error?.code || (typeof value.error === 'string' && /^[A-Z][A-Z0-9_]+$/.test(value.error) ? value.error : undefined);
      error.status = response.status;
      error.details = value.details;
      throw error;
    }
    if (value?.csrf) csrf = value.csrf;
    return value;
  }
  return {request, url, clearToken() { csrf = ''; }};
});
