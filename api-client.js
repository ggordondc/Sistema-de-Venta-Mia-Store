(function () {
  const TOKEN_KEY = 'mia_backend_token';

  function setStatus(type, message) {
    window.dispatchEvent(new CustomEvent('mia-api-status', { detail: { type, message } }));
  }

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
  }

  async function request(path, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Number(options.timeout || 15000));
    setStatus('loading', options.loadingMessage || 'Consultando servidor...');
    try {
      const headers = { ...(options.headers || {}) };
      const token = getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
      const response = await fetch(path, { ...options, headers, signal: controller.signal });
      const text = await response.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = text; }
      if (response.status === 401) {
        setStatus('session-expired', 'La sesión del servidor expiró. Vuelve a iniciar sesión.');
        window.dispatchEvent(new CustomEvent('mia-session-expired'));
        throw new Error('Sesión expirada');
      }
      if (!response.ok) throw new Error(data?.error || `Error HTTP ${response.status}`);
      setStatus('success', options.successMessage || '');
      return data;
    } catch (error) {
      if (error.name === 'AbortError') error = new Error('La solicitud tardó demasiado.');
      if (error.message !== 'Sesión expirada') setStatus('error', error.message);
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function syncBackend() {
    if (!getToken()) {
      return { ok: false, reason: 'not-authenticated' };
    }
    setStatus('loading', 'Sincronizando productos y ventas...');
    const [products, sales] = await Promise.all([
      request('/api/products', { successMessage: '' }),
      request('/api/sales', { successMessage: 'Datos sincronizados con el servidor.' })
    ]);
    const mappedProducts = products.map((p) => ({
      id: p.id, code: p.code, name: p.name, cat: p.category || 'General',
      cost: Number(p.cost || 0), price: Number(p.price || 0), stock: Number(p.stock || 0), photo: ''
    }));
    const mappedSales = sales.map((s) => ({
      id: s.id, number: s.full_number, docType: s.doc_type, payment: s.payment_method,
      date: s.created_at, client: { docType: s.client_doc_type, docNum: s.client_doc_number, name: s.client_name },
      subtotal: Number(s.subtotal || 0), igv: Number(s.igv || 0), igvPercent: 18,
      total: Number(s.total || 0), received: Number(s.total || 0), change: 0
    }));
    window.dispatchEvent(new CustomEvent('mia-backend-synced', { detail: { products: mappedProducts, sales: mappedSales } }));
    return { ok: true };
  }

  window.MiaApi = { request, syncBackend, getToken };
})();
