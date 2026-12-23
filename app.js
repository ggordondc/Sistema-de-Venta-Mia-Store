/* =====================================================================
   MIA STORE - LÓGICA DE LA APLICACIÓN (JAVASCRIPT)
   ÍNDICE PARA FUTUROS CAMBIOS:
   1. Datos iniciales y variables: productos, clientes y configuración.
   2. Guardado local: saveData() y localStorage.
   3. Apariencia y navegación: applyAppearance(), switchTab().
   4. Punto de venta: renderPOS(), carrito, cobro y emisión de venta.
   5. Comprobante: numeroALetras(), importeEnLetras(), showReceipt().
   6. Productos e inventario: saveNewProductFromTab(), renderInventory().
   7. Clientes: renderClients(), saveClient().
   8. Reportes: renderReports(), exportCSV().
   9. Configuración: loadConfigForm(), saveConfig().
   ===================================================================== */

/* 1. CONFIGURACIÓN PREDETERMINADA DEL NEGOCIO: valores iniciales. */
const defaultConfig = {
    name: 'Mia Store', ruc: '20609988771', address: 'Av. Principal 123, Abancay',
    phone: '987 654 321', boletaSeries: 'B001', facturaSeries: 'F001',
    paperSize: '80mm', igv: 18, footer: '¡Gracias por su compra en Mia Store!\nRepresentación impresa de comprobante electrónico.',
    theme: 'pink', dark: false, fontSize: 'normal', sharedLogo: '', boletaLogo: '', facturaLogo: ''
  };

  /* 2. PRODUCTOS DE EJEMPLO: cambia estos registros si deseas otros datos iniciales. */
  const defaultProducts = [
    { id: 1, code: '775000100001', name: 'Cargador Rápido USB-C 20W', cat: 'Cargadores', cost: 28, price: 45, stock: 18, photo: '' },
    { id: 2, code: '775000100002', name: 'Funda Silicona iPhone 15', cat: 'Fundas', cost: 12, price: 25, stock: 2, photo: '' },
    { id: 3, code: '775000100003', name: 'Audífonos Bluetooth Pro', cat: 'Audio', cost: 38, price: 65, stock: 2, photo: '' },
    { id: 4, code: '775000100004', name: 'Mica Vidrio Templado 9D', cat: 'Micas', cost: 6, price: 15, stock: 40, photo: '' },
    { id: 5, code: '775000100005', name: 'Cable USB-C 1.5m', cat: 'Cables', cost: 9, price: 20, stock: 15, photo: '' }
  ];

  /* 3. CLIENTES DE EJEMPLO Y VARIABLES PRINCIPALES DE TRABAJO. */
  const defaultClients = [
    { id: 1, docType: 'DNI', docNum: '00000000', name: 'Cliente Varios', address: '', phone: '-' },
    { id: 2, docType: 'RUC', docNum: '20601234567', name: 'Inversiones Móviles SAC', address: 'Jr. Lima 450, Abancay', phone: '987654321' }
  ];

  let config = { ...defaultConfig, ...(window.safeStorage?.getJSON('ms_config', {}) || {}) };
  let products = window.safeStorage?.getJSON('ms_products', defaultProducts) || defaultProducts;
  let clients = window.safeStorage?.getJSON('ms_clients', defaultClients) || defaultClients;
  let sales = window.safeStorage?.getJSON('ms_sales', []) || [];
  let categories = window.safeStorage?.getJSON('ms_categories', ['Cargadores','Fundas','Audio','Micas','Cables','Otros']) || ['Cargadores','Fundas','Audio','Micas','Cables','Otros'];
  let cart = [];
  let tempPhotos = { np: '', edit: '' };
  let favoriteClientIds = window.safeStorage?.getJSON('ms_favorite_clients', []) || [];
  let activityLog = window.safeStorage?.getJSON('ms_activity_log', []) || [];
  function logActivity(action,details={}){
    activityLog.unshift({id:Date.now()+Math.random(),action,details,date:new Date().toISOString(),user:document.getElementById('footer-session')?.textContent||'Sistema'});
    activityLog=activityLog.slice(0,200);
    window.safeStorage?.setJSON('ms_activity_log',activityLog);
  }
  function renderActivityLog(){
    const box=document.getElementById('activity-log');
    if(!box)return;
    box.replaceChildren();
    if(!activityLog.length){box.append(document.createTextNode('Sin actividad registrada.'));return;}
    activityLog.slice(0,30).forEach(entry=>{
      const row=document.createElement('div');row.className='addon-item';
      const info=document.createElement('div');
      const strong=document.createElement('strong');strong.textContent=entry.action;
      const small=document.createElement('small');small.textContent=`${new Date(entry.date).toLocaleString('es-PE')} · ${entry.user||'Sistema'}`;
      info.append(strong,small);row.append(info);box.append(row);
    });
  }

  function setInterfaceDensity(density) {
    document.body.classList.remove('density-comfortable','density-normal','density-compact');
    document.body.classList.add(`density-${density}`);
    localStorage.setItem('mia_interface_density',density);
  }
  setInterfaceDensity(localStorage.getItem('mia_interface_density') || 'normal');

  // Las validaciones se presentan como notificaciones dentro de la interfaz.
  window.alert = (message) => showToast(String(message), true);

  window.miaConfirm = function(message, options = {}) {
    const modal = document.getElementById('app-confirm-modal');
    const title = document.getElementById('app-confirm-title');
    const text = document.getElementById('app-confirm-message');
    const accept = document.getElementById('app-confirm-accept');
    const cancel = document.getElementById('app-confirm-cancel');
    if (!modal || !title || !text || !accept || !cancel) return Promise.resolve(false);
    title.textContent = options.title || 'Confirmar acción';
    text.textContent = message;
    accept.textContent = options.acceptText || 'Confirmar';
    accept.className = options.danger === false ? 'btn btn-primary' : 'btn btn-danger';
    modal.classList.add('open');
    accept.focus();
    return new Promise(resolve => {
      const finish = (result) => {
        accept.removeEventListener('click', acceptHandler);
        cancel.removeEventListener('click', cancelHandler);
        modal.removeEventListener('click', backdropHandler);
        modal.classList.remove('open');
        resolve(result);
      };
      const acceptHandler = () => finish(true);
      const cancelHandler = () => finish(false);
      const backdropHandler = (event) => { if (event.target === modal) finish(false); };
      accept.addEventListener('click', acceptHandler);
      cancel.addEventListener('click', cancelHandler);
      modal.addEventListener('click', backdropHandler);
    });
  };

  window.miaSetFieldError = function(input, message) {
    if (!input) return;
    input.classList.toggle('field-invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    let error = input.parentElement?.querySelector(':scope > .field-error');
    if (!error) {
      error = document.createElement('small');
      error.className = 'field-error';
      input.parentElement?.appendChild(error);
    }
    error.textContent = message || '';
  };
  window.miaClearFieldErrors = function(container) {
    container?.querySelectorAll('.field-invalid').forEach(input => {
      input.classList.remove('field-invalid');
      input.setAttribute('aria-invalid','false');
    });
    container?.querySelectorAll('.field-error').forEach(error => error.textContent = '');
  };
  window.miaSetLoading = function(element, loading, text = 'Cargando...') {
    if (!element) return;
    if (loading) {
      element.dataset.loadingPrevious = element.innerHTML;
      element.disabled = true;
      element.innerHTML = `<span class="button-spinner" aria-hidden="true"></span>${text}`;
    } else {
      element.disabled = false;
      if (element.dataset.loadingPrevious) element.innerHTML = element.dataset.loadingPrevious;
      delete element.dataset.loadingPrevious;
    }
  };

  const globalSearch = document.getElementById('global-search');
  if (globalSearch) {
    globalSearch.addEventListener('input', () => {
      switchTab('pos');
      const posSearch = document.getElementById('pos-search');
      if (posSearch) {
        posSearch.value = globalSearch.value;
        renderPOS();
      }
    });
    globalSearch.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const code = globalSearch.value.trim().toLowerCase();
      const exact = products.find(p => String(p.code).toLowerCase() === code);
      if (exact) {
        addToCart(exact.id);
        globalSearch.value = '';
        renderPOS();
      }
    });
  }

  document.querySelectorAll('[data-config-tab]').forEach(tab=>{
    tab.addEventListener('click',()=>{
      document.querySelectorAll('[data-config-tab]').forEach(item=>{
        item.classList.toggle('active',item===tab);
        item.setAttribute('aria-selected',item===tab?'true':'false');
      });
      document.querySelectorAll('[data-config-panel]').forEach(panel=>{
        panel.classList.toggle('active',panel.dataset.configPanel===tab.dataset.configTab);
      });
    });
  });

  /* 4. ALMACENAMIENTO: guarda configuración, productos, clientes y ventas en el navegador. */
  function saveData() {
    if (!window.safeStorage) return;
    window.safeStorage.setJSON('ms_config', config);
    window.safeStorage.setJSON('ms_products', products);
    window.safeStorage.setJSON('ms_clients', clients);
    window.safeStorage.setJSON('ms_sales', sales);
    window.safeStorage.setJSON('ms_categories', categories);
  }

  window.addEventListener('mia-storage-warning', (event) => {
    showToast(event.detail?.message || 'No se pudieron guardar los datos.', true);
  });

  const menuToggle = document.getElementById('menu-toggle');
  const desktopMenu = document.getElementById('desktop-menu');
  const menuClose = document.getElementById('menu-close');
  function setMenuOpen(open) {
    document.body.classList.toggle('menu-open', open);
    if (menuToggle) {
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    }
    if (desktopMenu) desktopMenu.setAttribute('aria-hidden', String(!open));
  }
  menuToggle?.addEventListener('click', () => setMenuOpen(!document.body.classList.contains('menu-open')));
  menuClose?.addEventListener('click', () => setMenuOpen(false));
  desktopMenu?.addEventListener('mouseleave', () => setMenuOpen(false));
  setMenuOpen(false);

  window.addEventListener('mia-api-status', (event) => {
    const { type, message } = event.detail;
    const status = document.getElementById('app-status');
    const statusMessage = document.getElementById('app-status-message');
    const backendState=document.getElementById('backend-state');
    const backendText=document.getElementById('backend-state-text');
    if(backendState&&backendText){
      if(type==='loading'){backendState.dataset.state='syncing';backendText.textContent='Sincronizando';}
      if(type==='success'){backendState.dataset.state='online';backendText.textContent='Servidor conectado';}
      if(type==='error'){backendState.dataset.state='offline';backendText.textContent='Servidor fuera de línea';}
      if(type==='session-expired'){backendState.dataset.state='expired';backendText.textContent='Sesión vencida';}
    }
    if (!status || !statusMessage) return;
    if (!message) {
      status.hidden = true;
      return;
    }
    status.hidden = false;
    status.dataset.type = type;
    statusMessage.textContent = message || '';
  });

  function updateBackendStateForLocalMode(){
    if(window.MiaApi?.getToken()) return;
    const backendState=document.getElementById('backend-state');
    const backendText=document.getElementById('backend-state-text');
    if(backendState&&backendText){
      backendState.dataset.state='local';
      backendText.textContent='Modo local';
    }
  }
  updateBackendStateForLocalMode();

  const inactivityMinutes=Number(localStorage.getItem('mia_session_inactivity_minutes')||30);
  let inactivityTimer=null;
  function resetInactivityTimer(){
    if(!sessionStorage.getItem('ms_auth_session_v23') || !isFinite(inactivityMinutes) || inactivityMinutes<=0) return;
    clearTimeout(inactivityTimer);
    inactivityTimer=setTimeout(()=>{
      if(typeof logoutLocal==='function') logoutLocal();
      showToast('Sesión cerrada por inactividad.',true);
    }, inactivityMinutes*60*1000);
  }
  ['pointerdown','keydown','touchstart','scroll'].forEach(eventName=>{
    window.addEventListener(eventName,resetInactivityTimer,{passive:true});
  });
  window.addEventListener('mia-local-session-active',resetInactivityTimer);

  window.addEventListener('mia-session-expired', () => {
    const overlay = document.getElementById('auth-overlay');
    if (overlay) overlay.hidden = false;
  });

  window.addEventListener('mia-backend-synced', (event) => {
    const { products: backendProducts, sales: backendSales } = event.detail;
    products = backendProducts;
    sales = backendSales;
    saveData();
    renderPOS();
    showToast('Productos y ventas sincronizados.');
  });

  /* 5. MENSAJES EMERGENTES Y MANEJO DE FOTOS. */
  function showToast(msg, isAlert = false) {
    const t = document.getElementById('toast');
    const live=document.getElementById('mia-live-status');
    if(live) live.textContent=msg;
    t.textContent = msg;
    t.style.background = isAlert ? '#b91c1c' : '#0f172a';
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 2800);
  }

  // Compresión de imagen para localStorage
  function handlePhotoUpload(input, target) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 360;
        let w = img.width, h = img.height;
        if (w > h && w > maxSide) { h = Math.round(h * maxSide / w); w = maxSide; }
        else if (h > maxSide) { w = Math.round(w * maxSide / h); h = maxSide; }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        setPhotoPreview(target, dataUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function setPhotoPreview(target, dataUrl) {
    tempPhotos[target] = dataUrl || '';
    const img = document.getElementById(`${target}-photo-preview`);
    const empty = document.getElementById(`${target}-photo-empty`);
    if (dataUrl) {
      img.src = dataUrl; img.style.display = 'block'; empty.style.display = 'none';
    } else {
      img.src = ''; img.style.display = 'none'; empty.style.display = 'block';
    }
  }

  function clearPhoto(target) {
    const fileInput = document.getElementById(`${target}-photo-file`);
    if (fileInput) fileInput.value = '';
    setPhotoPreview(target, '');
  }

  function renderThumb(photo) {
    if (photo) return `<img src="${photo}" alt="Producto" class="prod-thumb">`;
    return `<span class="prod-thumb-placeholder">IMG</span>`;
  }

  /* 6. APARIENCIA Y NAVEGACIÓN ENTRE MÓDULOS. */
  function applyAppearance() {
    document.body.classList.remove('theme-pink', 'theme-blue', 'theme-emerald', 'theme-violet', 'theme-amber');
    document.body.classList.add(`theme-${config.theme || 'pink'}`);
    document.body.classList.toggle('dark', Boolean(config.dark));
    document.body.classList.remove('font-compact', 'font-normal', 'font-large');
    document.body.classList.add(`font-${config.fontSize || 'normal'}`);
    document.querySelectorAll('.swatch').forEach(s => s.classList.toggle('active', s.dataset.theme === config.theme));
  }

  function setTheme(theme) { if (!['pink','blue','emerald','violet','amber'].includes(theme)) return; config.theme = theme; saveData(); applyAppearance(); showToast('Color principal actualizado.'); }
  function toggleDarkMode(isDark) { config.dark = isDark; saveData(); applyAppearance(); }
  function setFontSize(size) { config.fontSize = size; saveData(); applyAppearance(); }

  function applyConfigUI() {
    applyAppearance();
document.title = `${config.name} - Venta e Inventario`;
    document.getElementById('opt-boleta').textContent = `BOLETA DE VENTA ELECTRÓNICO (${config.boletaSeries})`;
    document.getElementById('opt-factura').textContent = `FACTURA DE VENTA ELECTRÓNICO (${config.facturaSeries})`;
    document.getElementById('pos-igv-label').textContent = `IGV (${config.igv}%):`;
    renderCart();
    refreshCategories();
  }

  function refreshCategories() {
    categories = [...new Set([...categories, ...products.map(p => p.cat).filter(Boolean)])];
    ['np-cat','prod-cat','pos-cat-filter','inventory-category'].forEach(id => {
      const select = document.getElementById(id);
      const previous = select.value;
      select.replaceChildren();
      if (id === 'pos-cat-filter' || id === 'inventory-category') select.add(new Option('Todas las categorías','Todos'));
      categories.forEach(cat => select.add(new Option(cat,cat)));
      if ([...select.options].some(o => o.value === previous)) select.value = previous;
    });
  }
  function openCategoryManager() {
    renderCategoryManager();
    document.getElementById('category-modal').classList.add('open');
  }
  function renderCategoryManager() {
    const list = document.getElementById('category-list');
    list.replaceChildren();
    categories.forEach((name,index) => {
      const row = document.createElement('div'); row.className = 'category-row';
      const label = document.createElement('div'); label.className = 'category-label';
      const title = document.createElement('strong'); title.textContent = name;
      const count = document.createElement('small');
      count.textContent = products.filter(p => p.cat === name).length + ' productos';
      label.append(title,count);
      const actions = document.createElement('div'); actions.className = 'category-buttons';
      const edit = document.createElement('button'); edit.type='button'; edit.className='btn btn-outline btn-sm'; edit.textContent='Editar';
      edit.addEventListener('click',()=>editCategory(name));
      const del = document.createElement('button'); del.type='button'; del.className='btn btn-danger btn-sm'; del.textContent='Eliminar';
      del.disabled = name === 'Otros'; del.title = name === 'Otros' ? 'Categoría de respaldo' : 'Eliminar categoría';
      del.addEventListener('click',()=>deleteCategory(name));
      actions.append(edit,del); row.append(label,actions); list.append(row);
    });
  }
  function saveCategory(event) {
    event.preventDefault();
    const input = document.getElementById('category-name');
    const name = input.value.trim().replace(/\s+/g,' ');
    if (!name || name.length > 60) return showToast('Nombre no válido.',true);
    if (categories.some(c=>c.toLocaleLowerCase('es')===name.toLocaleLowerCase('es'))) return showToast('Ya existe esa categoría.',true);
    categories.push(name); saveData(); refreshCategories(); renderCategoryManager(); input.value='';
    document.getElementById('np-cat').value=name;
    showToast('Categoría creada.');
  }
  function editCategory(oldName) {
    document.getElementById('category-action-icon').textContent='✎';
    document.getElementById('category-action-title').textContent='Editar categoría';
    document.getElementById('category-action-message').textContent='Cambia el nombre y se actualizarán los productos asociados.';
    document.getElementById('category-edit-fields').style.display='block';
    document.getElementById('category-edit-name').value=oldName;
    const btn=document.getElementById('category-action-confirm');
    btn.textContent='Guardar cambios';btn.className='btn btn-primary';
    btn.onclick=()=>{
      const name=document.getElementById('category-edit-name').value.trim().replace(/\s+/g,' ');
      if(!name || name.length>60 || categories.some(c=>c!==oldName && c.toLocaleLowerCase('es')===name.toLocaleLowerCase('es'))) return showToast('Nombre inválido o repetido.',true);
      categories[categories.indexOf(oldName)]=name;
      products.forEach(p=>{if(p.cat===oldName)p.cat=name;});
      saveData();refreshCategories();renderCategoryManager();renderPOS();closeModal('category-action-modal');showToast('Categoría actualizada.');
    };
    document.getElementById('category-action-modal').classList.add('open');
    document.getElementById('category-edit-name').focus();
  }
  function deleteCategory(name) {
    if(name==='Otros') return showToast('La categoría Otros no se puede eliminar.',true);
    const used=products.filter(p=>p.cat===name).length;
    document.getElementById('category-action-icon').textContent='!';
    document.getElementById('category-action-title').textContent='¿Eliminar categoría?';
    document.getElementById('category-action-message').textContent=`Se eliminará «${name}». ${used} productos pasarán a «Otros».`;
    document.getElementById('category-edit-fields').style.display='none';
    const btn=document.getElementById('category-action-confirm');btn.textContent='Sí, eliminar';btn.className='btn btn-danger';
    btn.onclick=()=>{
      products.forEach(p=>{if(p.cat===name)p.cat='Otros';});
      categories=categories.filter(c=>c!==name);
      if(!categories.includes('Otros'))categories.push('Otros');
      saveData();refreshCategories();renderCategoryManager();renderPOS();closeModal('category-action-modal');showToast('Categoría eliminada.');
    };
    document.getElementById('category-action-modal').classList.add('open');
  }
  function updateSystemClock() {
    const el = document.getElementById('system-clock');
    if (!el) return;
    const now = new Date();
    el.textContent = now.toLocaleString('es-PE',{dateStyle:'short',timeStyle:'medium'});
    el.dataset.lastMenuUpdate = now.toISOString();
  }
  function syncMenuIndicator(tabId) {
    const activeTab = tabId || document.querySelector('.tab-content.active')?.id?.replace('tab-', '') || 'pos';
    const navButtons = [...document.querySelectorAll('nav button[data-tab], .mobile-nav button[data-tab]')];
    navButtons.forEach(btn => {
      const isActive = btn.dataset.tab === activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
      let arrow = btn.querySelector('.nav-arrow');
      if (!arrow) {
        arrow = document.createElement('span');
        arrow.className = 'nav-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        btn.prepend(arrow);
      }
      arrow.textContent = isActive ? '▸' : '';
    });
    const headerTitle = document.getElementById('current-view-title');
    if (headerTitle) headerTitle.remove();
  }

  function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    syncMenuIndicator(tabId);
    document.getElementById('tab-' + tabId).classList.add('active');
    const breadcrumb=document.getElementById('breadcrumb-current');
    if(breadcrumb){
      const names={dashboard:'Inicio',pos:'Venta',inventario:'Inventario',config:'Configuración',caja:'Caja',reportes:'Reportes',clientes:'Clientes'};
      breadcrumb.textContent=names[tabId]||tabId;
    }
    if (window.innerWidth > 768 && typeof setMenuOpen === 'function') setMenuOpen(false);
    updateSystemClock();
    if (tabId === 'pos') renderPOS();
    if (tabId === 'nuevo-prod') {
      // Generar automáticamente un código interno si el campo está vacío.
      if (!document.getElementById('np-code').value.trim()) document.getElementById('np-code').value = generateProductBarcode();
      document.getElementById('np-code').focus();
    }
    if (tabId === 'inventario') renderInventory();
    if (tabId === 'clientes') renderClients();
    if (tabId === 'reportes') renderReports();
    if (tabId === 'config') loadConfigForm();
    if (tabId === 'seguridad') renderActivityLog();
  }

  function closeModal(id) { document.getElementById(id).classList.remove('open'); }

  /* 7. PUNTO DE VENTA Y CONTROL DE STOCK. Cambiar aquí la regla de stock crítico. */
  // POS + Alerta Stock <= 2
  function renderStockAlertBanner() {
    const banner = document.getElementById('pos-stock-alert');
    const critical = products.filter(p => p.stock > 0 && p.stock <= 2);
    if (!critical.length) { banner.classList.remove('show'); banner.innerHTML = ''; return; }
    banner.innerHTML = `⚠️ Alerta de stock crítico: ${critical.map(p => `${p.name} (solo le queda ${p.stock})`).join(' • ')}`;
    banner.classList.add('show');
  }

  function renderPOS() {
    renderStockAlertBanner();
    const query = document.getElementById('pos-search').value.trim().toLowerCase();
    const cat = document.getElementById('pos-cat-filter').value;
    const tbody = document.getElementById('pos-products-tbody');
    const cards = document.getElementById('pos-products-cards');
    const filtered = products.filter(p => (p.name.toLowerCase().includes(query) || p.code.toLowerCase().includes(query)) && (cat === 'Todos' || p.cat === cat));

    tbody.innerHTML = filtered.length === 0
      ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.25rem;">Sin resultados</td></tr>`
      : filtered.map(p => {
        const isCritical = p.stock > 0 && p.stock <= 2;
        const badgeClass = p.stock <= 2 ? 'badge-critical' : (p.stock < 5 ? 'badge-low' : 'badge-ok');
        const stockLabel = p.stock === 0 ? '0' : (isCritical ? `${p.stock} ¡Alerta!` : `${p.stock}`);
        return `
          <tr class="pos-row ${p.stock <= 0 ? 'out-of-stock' : ''} ${isCritical ? 'row-critical' : (p.stock === 3 ? 'row-warning' : '')}">
            <td>${renderThumb(p.photo)}</td>
            <td><div><code>${p.code}</code></div><strong>${p.name}</strong></td>
            <td style="font-weight:700;color:var(--primary);">S/ ${Number(p.price).toFixed(2)}</td>
            <td><span class="badge ${badgeClass}">${stockLabel}</span></td>
            <td><button class="btn btn-primary btn-sm" ${p.stock <= 0 ? 'disabled' : ''} onclick="addToCart(${p.id})">+ Add</button></td>
          </tr>
        `;
      }).join('');
    if (cards) {
      cards.innerHTML = filtered.length === 0
        ? '<div class="ui-empty"><strong>No se encontraron productos</strong><span>Prueba otra búsqueda o categoría.</span></div>'
        : filtered.map(p => {
          const status = p.stock <= 0 ? 'Agotado' : p.stock <= 2 ? 'Crítico' : p.stock < 5 ? 'Bajo' : 'Disponible';
          const tone = p.stock <= 0 ? 'out' : p.stock <= 2 ? 'critical' : p.stock < 5 ? 'low' : 'ok';
          const stockRowTone = p.stock === 2 ? ' pos-stock-red' : p.stock === 3 ? ' pos-stock-yellow' : '';
          return `
            <div class="pos-product-row${stockRowTone}">
              <div class="pos-product-media">${renderThumb(p.photo)}</div>
              <div class="pos-product-copy">
                <code>${p.code}</code>
                <h3>${p.name}</h3>
              </div>
              <span class="stock-chip ${tone}">${status} · ${p.stock} und.</span>
              <strong class="pos-product-price">S/ ${Number(p.price).toFixed(2)}</strong>
              <button type="button" class="btn btn-primary btn-sm" ${p.stock <= 0 ? 'disabled' : ''} onclick="addToCart(${p.id})" aria-label="Agregar ${p.name} al carrito">Agregar</button>
            </div>
          `;
        }).join('');
    }
    updateDynamicClientPanel();
  }

  /* 8. LECTOR DE CÓDIGO DE BARRAS Y DATOS DEL CLIENTE. */
  function handleBarcodeEnter(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const exact = products.find(p => p.code.toLowerCase() === e.target.value.trim().toLowerCase());
    if (exact && exact.stock > 0) { addToCart(exact.id); e.target.value = ''; renderPOS(); }
    else showToast('Código no encontrado o sin stock.', true);
  }

  let barcodeStream = null;
  let barcodeFrame = null;
  let barcodeDetector = null;

  function toggleMobileMenu(force) {
    const panel = document.getElementById('mobile-menu-panel');
    if (!panel) return;
    const open = typeof force === 'boolean' ? force : panel.hidden;
    panel.hidden = !open;
  }

  function applyScannedBarcode(value) {
    const code = String(value || '').trim();
    if (!code) return;
    const exact = products.find(p => String(p.code).toLowerCase() === code.toLowerCase());
    if (exact && exact.stock > 0) {
      addToCart(exact.id);
      const search = document.getElementById('pos-search');
      if (search) { search.value = code; renderPOS(); search.value = ''; }
      closeBarcodeScanner();
      showToast(`Código ${code} agregado.`);
    } else {
      showToast('Código no encontrado o sin stock.', true);
    }
  }

  async function openBarcodeScanner() {
    const modal = document.getElementById('barcode-modal');
    const video = document.getElementById('barcode-video');
    const status = document.getElementById('barcode-status');
    if (!modal || !video) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    if (!window.isSecureContext) {
      if (status) status.textContent = 'La cámara requiere HTTPS o localhost.';
      return;
    }
    if ('BarcodeDetector' in window) {
      barcodeDetector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a', 'upc_e'] });
    } else {
      document.getElementById('barcode-image-input')?.click();
      if (status) status.textContent = 'Este navegador no ofrece lectura continua; toma una foto del código.';
      return;
    }
    try {
      barcodeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      video.srcObject = barcodeStream;
      await video.play();
      if (status) status.textContent = 'Centra el código dentro de la cámara.';
      scanBarcodeFrame(video);
    } catch (error) {
      if (status) status.textContent = error.name === 'NotAllowedError'
        ? 'Permiso de cámara denegado.'
        : 'No se pudo iniciar la cámara.';
    }
  }

  async function scanBarcodeFrame(video) {
    if (!barcodeDetector || !barcodeStream) return;
    try {
      const codes = await barcodeDetector.detect(video);
      if (codes.length) {
        applyScannedBarcode(codes[0].rawValue);
        return;
      }
    } catch (_) {}
    barcodeFrame = requestAnimationFrame(() => scanBarcodeFrame(video));
  }

  function closeBarcodeScanner() {
    if (barcodeFrame) cancelAnimationFrame(barcodeFrame);
    barcodeFrame = null;
    if (barcodeStream) barcodeStream.getTracks().forEach(track => track.stop());
    barcodeStream = null;
    const video = document.getElementById('barcode-video');
    if (video) video.srcObject = null;
    const modal = document.getElementById('barcode-modal');
    if (modal) { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); }
  }

  window.toggleMobileMenu = toggleMobileMenu;
  window.openBarcodeScanner = openBarcodeScanner;
  window.closeBarcodeScanner = closeBarcodeScanner;

  document.getElementById('barcode-image-input')?.addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!('BarcodeDetector' in window)) {
      showToast('Este navegador no puede leer imágenes con su API de códigos. Usa Chrome Android actualizado.', true);
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a', 'upc_e'] });
      const codes = await detector.detect(bitmap);
      if (codes.length) applyScannedBarcode(codes[0].rawValue);
      else showToast('No se encontró un código legible.', true);
    } catch (_) {
      showToast('No se pudo leer la imagen.', true);
    }
  });

  function updateDynamicClientPanel() {
    const isFactura = document.getElementById('doc-type').value === 'FACTURA';
    document.getElementById('lbl-doc-num').textContent = isFactura ? 'RUC (Factura)' : 'DNI (Boleta)';
    document.getElementById('lbl-doc-name').textContent = isFactura ? 'Razón Social' : 'Nombre del cliente';
    document.getElementById('factura-extra-row').style.display = isFactura ? 'grid' : 'none';

    const select = document.getElementById('pos-client');
    const prev = select.value;
    const list = (isFactura ? clients.filter(c => c.docType === 'RUC') : clients).slice().sort((a,b)=>{
      const af=favoriteClientIds.includes(String(a.id)),bf=favoriteClientIds.includes(String(b.id));
      return af===bf?0:(af?-1:1);
    });
    select.innerHTML = list.length
      ? list.map(c => `<option value="${c.id}">${c.name} (${c.docType}: ${c.docNum})</option>`).join('')
      : `<option value="">Sin cliente con RUC</option>`;
    if ([...select.options].some(o => o.value === prev)) select.value = prev;
    fillClientFields();
  }

  function fillClientFields() {
    const c = clients.find(x => x.id === Number(document.getElementById('pos-client').value));
    document.getElementById('dyn-doc-num').value = c?.docNum || '';
    document.getElementById('dyn-doc-name').value = c?.name || '';
    document.getElementById('dyn-address').value = c?.address || '';
    document.getElementById('dyn-contact').value = c?.phone && c.phone !== '-' ? c.phone : '';
  }

  /* 9. CARRITO: agregar productos, modificar cantidades, precios y totales. */
  function addToCart(id) {
    const prod = products.find(p => p.id === id);
    if (!prod || prod.stock <= 0) return;
    const item = cart.find(i => i.id === id);
    if (item) {
      if (item.qty < prod.stock) item.qty++;
      else return showToast('Stock máximo alcanzado.', true);
    } else cart.push({ id: prod.id, name: prod.name, price: Number(prod.price), qty: 1 });
    renderCart();
    if (prod.stock <= 2) showToast(`⚠️ ¡Alerta! ${prod.name} solo le queda ${prod.stock}.`, true);
    else showToast(`Agregado: ${prod.name}`);
  }

  function updateCartPrice(id, val) {
    const item = cart.find(i => i.id === id);
    const parsed = parseFloat(val);
    if (!item || isNaN(parsed) || parsed < 0) return;
    item.price = parsed;
    updateCartTotalsOnly();
    const el = document.getElementById(`cart-row-total-${id}`);
    if (el) el.textContent = `S/ ${(item.price * item.qty).toFixed(2)}`;
  }

  function changeQty(id, delta) {
    const prod = products.find(p => p.id === id);
    const item = cart.find(i => i.id === id);
    if (!item) return;
    const q = item.qty + delta;
    if (q <= 0) cart = cart.filter(i => i.id !== id);
    else if (q <= prod.stock) item.qty = q;
    renderCart();
  }

  function clearCart() {
    cart = [];
    document.getElementById('cash-received').value = '';
    renderCart();
  }

  function updateChangeCalc() {
    const total = cart.reduce((a, i) => a + i.price * i.qty, 0);
    const receivedVal = document.getElementById('cash-received').value;
    const changeEl = document.getElementById('pos-change');
    if (receivedVal === '' || total === 0) {
      changeEl.textContent = 'S/ 0.00';
      changeEl.classList.remove('insufficient');
      return 0;
    }
    const received = parseFloat(receivedVal) || 0;
    const diff = received - total;
    if (diff < 0) {
      changeEl.textContent = `Falta S/ ${Math.abs(diff).toFixed(2)}`;
      changeEl.classList.add('insufficient');
      return diff;
    }
    changeEl.textContent = `S/ ${diff.toFixed(2)}`;
    changeEl.classList.remove('insufficient');
    return diff;
  }

  function updateCartTotalsOnly() {
    const total = cart.reduce((a, i) => a + i.price * i.qty, 0);
    const rate = Number(config.igv) / 100;
    const subtotal = total / (1 + rate);
    document.getElementById('pos-subtotal').textContent = `S/ ${subtotal.toFixed(2)}`;
    document.getElementById('pos-igv').textContent = `S/ ${(total - subtotal).toFixed(2)}`;
    document.getElementById('pos-total').textContent = `S/ ${total.toFixed(2)}`;
    const quickTotal = document.getElementById('pos-quick-total');
    if (quickTotal) quickTotal.textContent = `S/ ${total.toFixed(2)}`;
    updateChangeCalc();
  }

  function renderCart() {
    const box = document.getElementById('cart-items');
    box.innerHTML = cart.length === 0
      ? `<p style="text-align:center;color:var(--text-muted);padding:1.5rem 0;">El carrito está vacío</p>`
      : cart.map(item => `
        <div class="cart-item">
          <div class="cart-item-top">
            <span class="cart-item-title">${item.name}</span>
            <button class="qty-btn" style="color:var(--danger);border:none;" onclick="changeQty(${item.id}, -${item.qty})">✕</button>
          </div>
          <div class="cart-item-bottom">
            <div class="price-edit-wrap">
              <span>S/</span>
              <input type="number" step="0.10" min="0" class="price-edit-input" value="${item.price.toFixed(2)}" oninput="updateCartPrice(${item.id}, this.value)">
            </div>
            <div class="qty-controls">
              <button class="qty-btn" onclick="changeQty(${item.id}, -1)">-</button>
              <span style="min-width:20px;text-align:center;font-weight:700;">${item.qty}</span>
              <button class="qty-btn" onclick="changeQty(${item.id}, 1)">+</button>
            </div>
            <div id="cart-row-total-${item.id}" style="font-weight:700;min-width:68px;text-align:right;">S/ ${(item.price * item.qty).toFixed(2)}</div>
          </div>
        </div>
      `).join('');
    updateCartTotalsOnly();
  }

  /* 10. REGISTRO DE VENTA: valida el pago, descuenta stock y guarda la operación. */
  function emitSale() {
    if (!cart.length) return alert('Agrega al menos un producto.');
    const docType = document.getElementById('doc-type').value;
    const payment = document.getElementById('doc-payment').value;
    const docNum = document.getElementById('dyn-doc-num').value.trim() || (docType === 'FACTURA' ? '20000000000' : '00000000');
    const docName = document.getElementById('dyn-doc-name').value.trim() || 'Cliente Varios';
    const docAddress = document.getElementById('dyn-address').value.trim();
    const docContact = document.getElementById('dyn-contact').value.trim();

    if (docType === 'FACTURA' && docNum.length < 8) return alert('Para Factura Electrónico ingresa un RUC válido.');

    const total = cart.reduce((a, i) => a + i.price * i.qty, 0);
    const cashInput = document.getElementById('cash-received').value;
    const received = cashInput === '' ? total : (parseFloat(cashInput) || 0);
    const change = Math.max(0, received - total);
    if (cashInput !== '' && received < total) {
      return alert(`El monto recibido (S/ ${received.toFixed(2)}) es menor al total (S/ ${total.toFixed(2)}).`);
    }

    const rate = Number(config.igv) / 100;
    const subtotal = total / (1 + rate);
    const count = sales.filter(s => s.docType === docType).length + 1;
    const prefix = docType === 'BOLETA' ? config.boletaSeries : config.facturaSeries;
    const sale = {
      id: Date.now(), number: `${prefix}-${String(count).padStart(6, '0')}`,
      docType, payment, date: new Date().toISOString(),
      client: { docType: docType === 'FACTURA' ? 'RUC' : 'DNI', docNum, name: docName, address: docAddress, phone: docContact },
      items: JSON.parse(JSON.stringify(cart)), subtotal, igv: total - subtotal, igvPercent: config.igv, total,
      received, change
    };

    const lowAfter = [];
    cart.forEach(i => {
      const p = products.find(x => x.id === i.id);
      if (p) { p.stock -= i.qty; if (p.stock > 0 && p.stock <= 2) lowAfter.push(`${p.name} (${p.stock})`); }
    });

    sales.unshift(sale); saveData(); clearCart(); renderPOS(); showReceipt(sale);
    logActivity('VENTA_EMITIDA',{number:sale.number,total:sale.total});
    if (lowAfter.length) showToast(`⚠️ Solo quedan 2 o menos en: ${lowAfter.join(', ')}`, true);
  }


  // Convierte el importe total a letras en español (soles y céntimos).
  /* 11. CONVERSIÓN DEL IMPORTE A LETRAS PARA BOLETA Y FACTURA. */
  function numeroALetras(n) {
    const unidades = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
    const especiales = ['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
    const decenas = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
    const centenas = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
    function menorMil(x) {
      if (x === 0) return '';
      if (x === 100) return 'cien';
      let out = '';
      if (x >= 100) { out = centenas[Math.floor(x / 100)]; x %= 100; }
      if (x >= 10 && x < 20) return (out ? out + ' ' : '') + especiales[x - 10];
      if (x >= 20 && x < 30) return (out ? out + ' ' : '') + (x === 20 ? 'veinte' : 'veinti' + unidades[x - 20]);
      if (x >= 30) return (out ? out + ' ' : '') + decenas[Math.floor(x / 10)] + (x % 10 ? ' y ' + unidades[x % 10] : '');
      if (x > 0) out += (out ? ' ' : '') + unidades[x];
      return out;
    }
    n = Math.max(0, Math.floor(Number(n) || 0));
    if (n === 0) return 'cero';
    const miles = Math.floor(n / 1000), resto = n % 1000;
    let texto = '';
    if (miles) texto += (miles === 1 ? 'mil' : (menorMil(miles) + ' mil'));
    if (resto) texto += (texto ? ' ' : '') + menorMil(resto);
    return texto;
  }
  function importeEnLetras(total) {
    const valor = Math.round((Number(total) + Number.EPSILON) * 100) / 100;
    const soles = Math.floor(valor);
    const centimos = Math.round((valor - soles) * 100);
    const solesTexto = numeroALetras(soles).replace(/\buno\b$/, 'un');
    return `SON: ${solesTexto.toUpperCase()} NUEVOS SOLES CON ${String(centimos).padStart(2, '0')}/100`;
  }

  /* 12. DISEÑO Y VISUALIZACIÓN DEL COMPROBANTE. */
  function showReceipt(sale) {
    const area = document.getElementById('receipt-area');
    const modalBox = document.getElementById('receipt-modal-box');
    const size = config.paperSize || '80mm';
    const docLabel = sale.docType === 'FACTURA' ? 'FACTURA DE VENTA ELECTRÓNICO' : 'BOLETA DE VENTA ELECTRÓNICO';
    const receiptLogo = config.sharedLogo || config.boletaLogo || config.facturaLogo;
    area.className = `size-${size}`;
    modalBox.style.maxWidth = size === 'a4' ? '760px' : (size === '58mm' ? '290px' : '385px');
    const changeLines = sale.received !== undefined
      ? `<div class="doc-total-line"><span>Recibido:</span><span>S/ ${Number(sale.received).toFixed(2)}</span></div>
         <div class="doc-total-line" style="color:#059669;font-weight:700;"><span>Vuelto:</span><span>S/ ${Number(sale.change || 0).toFixed(2)}</span></div>`
      : '';

    area.innerHTML = `
      <div class="doc-top-accent"></div>
      <div class="doc-header">
        <div class="doc-brand">
          ${receiptLogo ? `<img class="doc-custom-logo" src="${receiptLogo}" alt="Logo ${docLabel}">` : '<div class="doc-brand-logo"><svg width="22" height="22"><use href="#ico-store"/></svg></div>'}
          <div class="doc-company">
            <div class="doc-company-name">${config.name}</div>
            <div class="doc-subtitle">Servicio Técnico y Venta de Accesorios</div>
            <div class="doc-company-meta">RUC ${config.ruc}</div>
            <div class="doc-company-meta">${config.address}${config.phone ? ' · ' + config.phone : ''}</div>
          </div>
        </div>
        <div class="doc-series-box" aria-label="${docLabel} ${sale.number}">
          <span class="doc-series-label">${docLabel}</span>
          <strong class="doc-series-number">${sale.number}</strong>
        </div>
      </div>
      <div class="doc-body">
        <div class="doc-client-box">
          <div class="doc-client-grid">
            <div><span>${sale.docType === 'FACTURA' ? 'Razón social' : 'Cliente'}</span><strong>${sale.client.name}</strong></div>
            <div><span>${sale.client.docType}</span><strong>${sale.client.docNum}</strong></div>
            <div><span>Fecha de emisión</span><strong>${new Date(sale.date).toLocaleString('es-PE')}</strong></div>
            <div><span>Método de pago</span><strong>${sale.payment || 'Efectivo'}</strong></div>
            ${sale.client.address ? `<div class="doc-client-wide"><span>Dirección</span><strong>${sale.client.address}</strong></div>` : ''}
            ${sale.client.phone ? `<div class="doc-client-wide"><span>Contacto</span><strong>${sale.client.phone}</strong></div>` : ''}
          </div>
        </div>
        <table class="doc-table">
          <thead><tr><th>Cant.</th><th>Descripción</th><th>P. Unit.</th><th>Importe</th></tr></thead>
          <tbody>${sale.items.map(i => `<tr><td>${i.qty}</td><td>${i.name}</td><td>S/ ${i.price.toFixed(2)}</td><td>S/ ${(i.price * i.qty).toFixed(2)}</td></tr>`).join('')}</tbody>
        </table>
        <div class="doc-summary">
          <div class="doc-totals">
            <div class="doc-total-line"><span>Op. Gravada</span><span>S/ ${sale.subtotal.toFixed(2)}</span></div>
            <div class="doc-total-line"><span>IGV (${sale.igvPercent ?? config.igv}%)</span><span>S/ ${sale.igv.toFixed(2)}</span></div>
            ${changeLines}
            <div class="doc-total-grand"><span>Importe total</span><span>S/ ${sale.total.toFixed(2)}</span></div>
          </div>
          <div class="doc-amount-words"><strong>${importeEnLetras(sale.total).replace(/^SON:\s*/, 'SON: ')}</strong></div>
        </div>
        <div class="doc-footer"><div class="doc-footer-mark">MÍA STORE</div><div>${(config.footer || '').replace(/\n/g, '<br>')}</div></div>
      </div>
    `;
    window.__lastReceiptSale = {
      number: sale.number || '',
      docType: sale.docType || 'BOLETA',
      date: sale.date || new Date().toISOString()
    };
    document.getElementById('receipt-modal').classList.add('open');
  }
  function formatReceiptFilename(rawNumber, rawDate) {
    const cleanNum = String(rawNumber || 'COMPROBANTE')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'COMPROBANTE';
    const d = rawDate ? new Date(rawDate) : new Date();
    const validDate = Number.isNaN(d.getTime()) ? new Date() : d;
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${validDate.getFullYear()}-${pad(validDate.getMonth() + 1)}-${pad(validDate.getDate())}_${pad(validDate.getHours())}-${pad(validDate.getMinutes())}-${pad(validDate.getSeconds())}`;
    return `${cleanNum}_${stamp}.pdf`;
  }

  window.printReceipt = function(){
    if(!document.getElementById('receipt-area')?.innerHTML.trim()) return showToast('No hay comprobante para imprimir.',true);
    const saleMeta = window.__lastReceiptSale || {};
    const number = (saleMeta.number || document.getElementById('receipt-area').querySelector('.doc-series-box div:last-child')?.textContent || 'COMPROBANTE').trim();
    document.title = formatReceiptFilename(number, saleMeta.date).replace(/\.pdf$/i, '');
    window.print();
  };

  window.saveReceiptPDF = async function(){
    const area=document.getElementById('receipt-area');
    if(!area?.innerHTML.trim()) return showToast('No hay comprobante para guardar.',true);
    const saleMeta = window.__lastReceiptSale || {};
    const rawNumber = (saleMeta.number || area.querySelector('.doc-series-box div:last-child')?.textContent || 'COMPROBANTE').trim();
    const fileName = formatReceiptFilename(rawNumber, saleMeta.date);
    const button=document.querySelector('#receipt-modal .btn-primary');
    const previousText=button?.innerHTML;
    if(button){button.disabled=true;button.textContent='Generando PDF…';}
    try{
      const selectedPaper=(config.paperSize || [...area.classList].find(c=>/^size-(58mm|80mm|a4)$/.test(c))?.replace('size-','') || '80mm').toLowerCase();
      await Promise.all([...area.querySelectorAll('img')].map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.onload=resolve;img.onerror=resolve;})));
      if(document.fonts?.ready) await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const directCanvas = window.html2canvas;
      const JsPDF = window.jspdf?.jsPDF || window.jsPDF;
      if (!directCanvas || !JsPDF) {
        throw new Error('No se cargaron los motores PDF. Recarga la página e inténtalo nuevamente.');
      } else {
        const previousRadius=area.style.borderRadius;
        const previousOverflow=area.style.overflow;
        area.style.borderRadius='0';
        area.style.overflow='visible';
        const captureHeight=Math.ceil(area.getBoundingClientRect().height)+4;
        let receiptCanvas;
        try {
          receiptCanvas = await directCanvas(area, {
            scale:2,
            useCORS:true,
            allowTaint:true,
            backgroundColor:'#ffffff',
            logging:false,
            width:area.offsetWidth+4,
            height:captureHeight,
            scrollX:0,
            scrollY:0,
            windowWidth:Math.max(document.documentElement.clientWidth,area.offsetWidth+4)
          });
        } finally {
          area.style.borderRadius=previousRadius;
          area.style.overflow=previousOverflow;
        }
        const imageData = receiptCanvas.toDataURL('image/png', 1);
        const pageWidth=210;
        const pageHeight=297;
        const pdf=new JsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});
        const receiptWidthMm=selectedPaper==='a4'?198:(selectedPaper==='58mm'?58:80);
        const naturalHeightMm=receiptCanvas.height*receiptWidthMm/receiptCanvas.width;
        const availableHeight=selectedPaper==='a4'?285:285;
        const scale=Math.min(1, availableHeight/naturalHeightMm);
        const renderWidth=receiptWidthMm*scale;
        const renderHeight=naturalHeightMm*scale;
        const x=(pageWidth-renderWidth)/2;
        const y=selectedPaper==='a4'?6:Math.max(6,(pageHeight-renderHeight)/2);
        pdf.addImage(imageData,'PNG',x,y,renderWidth,renderHeight,undefined,'FAST');
        const blob=pdf.output('blob');
        const url=URL.createObjectURL(blob);
        const downloadLink=document.createElement('a');
        downloadLink.href=url;
        downloadLink.download=fileName;
        downloadLink.style.display='none';
        document.body.appendChild(downloadLink);
        downloadLink.click();
        downloadLink.remove();
        window.setTimeout(()=>URL.revokeObjectURL(url),30000);
      }
      showToast(`Descargando PDF: ${fileName}`);
    }catch(error){console.error('Error al generar PDF:',error);showToast('No se pudo generar el PDF. Inténtalo nuevamente.',true);}
    finally{if(button){button.disabled=false;button.innerHTML=previousText||'📄 Guardar en PDF';}}
  };

  // Nuevo Producto
  /* 13. NUEVOS PRODUCTOS E INVENTARIO: registro, edición y eliminación. */
  function calcMargin() {
    const cost = parseFloat(document.getElementById('np-cost').value) || 0;
    const price = parseFloat(document.getElementById('np-price').value) || 0;
    const diff = price - cost;
    document.getElementById('np-margin').textContent = `Ganancia estimada: S/ ${diff.toFixed(2)}`;
    document.getElementById('np-margin').style.color = diff >= 0 ? 'var(--success)' : 'var(--danger)';
  }
  /* Generador de código de barras EAN-13 interno.
     Usa el rango 20-29 reservado para circulación interna; no sustituye
     un código GS1 oficial asignado por el fabricante. */
  function generateProductBarcode() {
    let code;
    do {
      const base = '20' + String(Math.floor(Math.random() * 10000000000)).padStart(10, '0');
      let sum = 0;
      for (let i = 0; i < 12; i++) sum += Number(base[i]) * (i % 2 === 0 ? 1 : 3);
      const checkDigit = (10 - (sum % 10)) % 10;
      code = base + checkDigit;
    } while (products.some(p => String(p.code).toLowerCase() === code.toLowerCase()));
    return code;
  }

  function clearNewProductForm() {
    ['np-name', 'np-cost', 'np-price', 'np-stock'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('np-code').value = generateProductBarcode();
    clearPhoto('np'); calcMargin(); document.getElementById('np-code').focus();
  }
  function saveNewProductFromTab() {
    // Si el usuario borra el código, se genera uno nuevo automáticamente.
    let code = document.getElementById('np-code').value.trim();
    if (!code) {
      code = generateProductBarcode();
      document.getElementById('np-code').value = code;
    }
    const name = document.getElementById('np-name').value.trim();
    const cat = document.getElementById('np-cat').value;
    const cost = parseFloat(document.getElementById('np-cost').value);
    const price = parseFloat(document.getElementById('np-price').value);
    const stock = parseInt(document.getElementById('np-stock').value);
    miaClearFieldErrors(document.getElementById('tab-nuevo-prod'));
    const fields = { code: document.getElementById('np-code'), name: document.getElementById('np-name'), cost: document.getElementById('np-cost'), price: document.getElementById('np-price'), stock: document.getElementById('np-stock') };
    let valid=true;
    if (!code) { miaSetFieldError(fields.code,'Ingresa un código.'); valid=false; }
    if (!name) { miaSetFieldError(fields.name,'Ingresa el nombre del producto.'); valid=false; }
    if (isNaN(cost)||cost<0) { miaSetFieldError(fields.cost,'Ingresa un costo válido.'); valid=false; }
    if (isNaN(price)||price<0) { miaSetFieldError(fields.price,'Ingresa un precio válido.'); valid=false; }
    if (isNaN(stock)||stock<0) { miaSetFieldError(fields.stock,'Ingresa un stock válido.'); valid=false; }
    if (products.some(p => p.code.toLowerCase() === code.toLowerCase())) { miaSetFieldError(fields.code,'Este código ya existe.'); valid=false; }
    if (!valid) { showToast('Revisa los campos marcados.',true); return; }
    products.push({ id: Date.now(), code, name, cat, cost, price, stock, photo: tempPhotos.np || '' });
    saveData(); clearNewProductForm(); showToast('Producto guardado.');
  }

  // Inventario
  let inventoryCards = localStorage.getItem('ms_inventory_view') === 'cards';
  function toggleInventoryView() {
    inventoryCards = !inventoryCards;
    localStorage.setItem('ms_inventory_view',inventoryCards ? 'cards':'table');
    renderInventory();
  }
  function renderInventory() {
    const q=(document.getElementById('inventory-search')?.value||'').trim().toLowerCase();
    const cat=document.getElementById('inventory-category')?.value||'Todos';
    const filtered=products.filter(p=>(String(p.name).toLowerCase().includes(q)||String(p.code).toLowerCase().includes(q))&&(cat==='Todos'||p.cat===cat));
    const mobileView=window.matchMedia('(max-width:768px)').matches;
    document.querySelector('#tab-inventario .table-wrap').hidden=mobileView || inventoryCards;
    document.getElementById('inventory-gallery').hidden=mobileView ? false : !inventoryCards;
    document.getElementById('inventory-view-toggle').textContent=inventoryCards?'☷ Ver tabla':'▦ Ver tarjetas';
    renderInventoryGallery(filtered);
    const inventoryEmpty=document.getElementById('inventory-empty-state');
    if(inventoryEmpty) inventoryEmpty.hidden=filtered.length!==0;
    document.getElementById('inventory-tbody').innerHTML = filtered.map(p => {
      const badgeClass = p.stock <= 2 ? 'badge-critical' : (p.stock < 5 ? 'badge-low' : 'badge-ok');
      return `
        <tr class="${p.stock <= 2 ? 'inventory-critical' : (p.stock === 3 ? 'inventory-warning' : '')}">
          <td>${renderThumb(p.photo)}</td>
          <td><code>${p.code}</code></td><td>${p.name}</td><td>${p.cat}</td>
          <td>S/ ${Number(p.cost || 0).toFixed(2)}</td>
          <td style="font-weight:700;color:var(--primary);">S/ ${Number(p.price).toFixed(2)}</td>
          <td><span class="badge ${badgeClass}">${p.stock}</span></td>
          <td>
            <button class="btn btn-outline btn-sm" onclick="editProduct(${p.id})">Editar</button>
            <button class="btn btn-outline btn-sm" onclick="previewInventoryLabel(${p.id})">▥ Etiqueta</button>
            <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.id})">✕</button>
          </td>
        </tr>
      `;
    }).join('');
  }
  function renderInventoryGallery(list) {
    const grid=document.getElementById('inventory-gallery');grid.replaceChildren();
    if(!list.length){const empty=document.createElement('p');empty.textContent='No se encontraron productos.';grid.append(empty);return;}
    list.forEach(p=>{
      const card=document.createElement('article');card.className='inventory-tile';
      const media=document.createElement('div');media.className='tile-media';
      if(p.photo){const img=document.createElement('img');img.src=p.photo;img.alt='Foto del producto';img.loading='lazy';media.append(img);}
      else{const icon=document.createElement('span');icon.className='tile-placeholder';icon.textContent='▣';media.append(icon);}
      const badge=document.createElement('span');badge.className='tile-badge '+(p.stock<=2?'tile-danger':p.stock===3?'tile-warning':'');badge.textContent=p.stock<=2?'Stock crítico':p.stock===3?'Stock bajo':'Disponible';media.append(badge);
      const body=document.createElement('div');body.className='tile-body';
      const title=document.createElement('h3');title.textContent=p.name;
      const code=document.createElement('small');code.textContent=p.code+' · '+p.cat;
      const price=document.createElement('strong');price.className='tile-price';price.textContent='S/ '+Number(p.price).toFixed(2);
      const stock=document.createElement('span');stock.className='tile-stock';stock.textContent=p.stock+' unidades';
      const actions=document.createElement('div');actions.className='tile-actions';
      [['Editar',()=>editProduct(p.id)],['▥ Etiqueta',()=>previewInventoryLabel(p.id)],['Eliminar',()=>deleteProduct(p.id)]].forEach(([label,handler],i)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-sm '+(i===2?'btn-danger':'btn-outline');b.textContent=label;b.addEventListener('click',handler);actions.append(b);});
      body.append(title,code,price,stock,actions);card.append(media,body);grid.append(card);
    });
  }
  function editProduct(id) {
    const p = products.find(x => x.id === id);
    document.getElementById('prod-id').value = p.id;
    document.getElementById('prod-code').value = p.code;
    document.getElementById('prod-name').value = p.name;
    document.getElementById('prod-cat').value = p.cat;
    document.getElementById('prod-cost').value = p.cost ?? 0;
    document.getElementById('prod-price').value = p.price;
    document.getElementById('prod-stock').value = p.stock;
    const fileInput = document.getElementById('edit-photo-file');
    if (fileInput) fileInput.value = '';
    setPhotoPreview('edit', p.photo || '');
    document.getElementById('product-modal').classList.add('open');
  }
  function saveProductModal() {
    const id = Number(document.getElementById('prod-id').value);
    const idx = products.findIndex(p => p.id === id);
    products[idx] = {
      id, code: document.getElementById('prod-code').value.trim(),
      name: document.getElementById('prod-name').value.trim(),
      cat: document.getElementById('prod-cat').value,
      cost: parseFloat(document.getElementById('prod-cost').value) || 0,
      price: parseFloat(document.getElementById('prod-price').value) || 0,
      stock: parseInt(document.getElementById('prod-stock').value) || 0,
      photo: tempPhotos.edit || ''
    };
    saveData(); closeModal('product-modal'); renderInventory(); showToast('Actualizado.');
  }
  function getPurchaseHistoryByClient(docNumber){
    return sales.filter(s=>String(s.client?.docNum||'')===String(docNumber));
  }
  async function deleteProduct(id) {
    const product = products.find(p => p.id === id);
    if (!product) return;
    if (!await miaConfirm(`¿Eliminar "${product.name}" (${product.code})? Esta acción no se puede deshacer.`, { title:'Eliminar producto', acceptText:'Eliminar' })) return;
    products = products.filter(p => p.id !== id);
    saveData();
    renderInventory();
    logActivity('PRODUCTO_ELIMINADO',{id,code:product.code,name:product.name});
    showToast('Producto eliminado.');
  }

  // Clientes
  /* 14. ADMINISTRACIÓN DE CLIENTES: listado, registro y eliminación. */
  function renderClients() {
    document.getElementById('clients-tbody').innerHTML = clients.map(c => `
      <tr>
        <td><strong>${c.docType}</strong></td><td>${c.docNum}</td><td>${c.name}</td>
        <td>${c.address || c.phone || '-'}</td>
        <td>
          <button class="btn btn-outline btn-sm" onclick="toggleFavoriteClient(${c.id})">${favoriteClientIds.includes(String(c.id))?'★ Favorito':'☆ Favorito'}</button>
          ${c.id === 1 ? 'Base' : `<button class="btn btn-danger btn-sm" onclick="deleteClient(${c.id})">✕</button>`}
        </td>
      </tr>
    `).join('');
    const cards=document.getElementById('clients-mobile-cards');
    if(cards){
      cards.innerHTML=clients.length?clients.map(c=>{
        const history=getPurchaseHistoryByClient(c.docNum);
        const spent=history.reduce((sum,s)=>sum+Number(s.total||0),0);
        return `
        <article class="mobile-record-card">
          <div class="mobile-record-card__head"><strong>${c.name}</strong><span>${c.docType}</span></div>
          <dl>
            <div><dt>Documento</dt><dd>${c.docNum}</dd></div>
            <div><dt>Dirección / Tel.</dt><dd>${c.address || c.phone || '-'}</dd></div>
            <div><dt>Compras</dt><dd>${history.length} · S/ ${spent.toFixed(2)}</dd></div>
          </dl>
          <button type="button" class="btn btn-outline btn-sm" onclick="toggleFavoriteClient(${c.id})">${favoriteClientIds.includes(String(c.id))?'★ Quitar favorito':'☆ Favorito'}</button>
          ${c.id===1?'':`<button type="button" class="btn btn-danger btn-sm" onclick="deleteClient(${c.id})">Eliminar</button>`}
        </article>`;
      }).join(''):'<p class="ui-empty">No hay clientes registrados.</p>';
    }
  }
  function toggleFavoriteClient(id){
    const key=String(id);
    favoriteClientIds=favoriteClientIds.includes(key)?favoriteClientIds.filter(x=>x!==key):[...favoriteClientIds,key];
    window.safeStorage?.setJSON('ms_favorite_clients',favoriteClientIds);
    renderClients();updateDynamicClientPanel();
    showToast(favoriteClientIds.includes(key)?'Cliente marcado como favorito.':'Cliente quitado de favoritos.');
  }
  function openClientModal() {
    ['cli-doc-num', 'cli-name', 'cli-address', 'cli-phone'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('client-modal').classList.add('open');
  }
  function saveClient() {
    const docNum = document.getElementById('cli-doc-num').value.trim();
    const name = document.getElementById('cli-name').value.trim();
    miaClearFieldErrors(document.getElementById('client-modal'));
    let valid=true;
    if(!docNum){miaSetFieldError(document.getElementById('cli-doc-num'),'Ingresa el número de documento.');valid=false;}
    if(!name){miaSetFieldError(document.getElementById('cli-name'),'Ingresa el nombre o razón social.');valid=false;}
    if(!valid){showToast('Revisa los campos marcados.',true);return;}
    const newClient = {
      id: Date.now(), docType: document.getElementById('cli-doc-type').value,
      docNum, name, address: document.getElementById('cli-address').value.trim(),
      phone: document.getElementById('cli-phone').value.trim()
    };
    clients.push(newClient);
    saveData(); closeModal('client-modal'); renderClients(); updateDynamicClientPanel();
    document.getElementById('pos-client').value = String(newClient.id);
    fillClientFields(); showToast('Cliente guardado.');
  }
  async function deleteClient(id) {
    const client = clients.find(c => c.id === id);
    if (!client) return;
    if (!await miaConfirm(`¿Eliminar al cliente "${client.name}"? Esta acción no se puede deshacer.`, { title:'Eliminar cliente', acceptText:'Eliminar' })) return;
    clients = clients.filter(c => c.id !== id);
    saveData();
    renderClients();
    showToast('Cliente eliminado.');
  }

  // Reportes
  /* 15. REPORTES Y EXPORTACIÓN A CSV. */
  function renderReports() {
    const type = document.getElementById('rep-type').value;
    const from = document.getElementById('rep-from')?.value || '';
    const to = document.getElementById('rep-to')?.value || '';
    const query = (document.getElementById('rep-search')?.value || '').trim().toLowerCase();
    const list = sales.filter(s => {
      const day = s.date.slice(0, 10);
      const searchable = `${s.number} ${s.docType} ${s.client?.name || ''}`.toLowerCase();
      return (type === 'Todos' || s.docType === type)
        && (!from || day >= from)
        && (!to || day <= to)
        && (!query || searchable.includes(query));
    });
    document.getElementById('kpi-total').textContent = `S/ ${list.reduce((a, s) => a + s.total, 0).toFixed(2)}`;
    document.getElementById('kpi-count').textContent = list.length;
    document.getElementById('kpi-split').textContent = `${list.filter(s => s.docType === 'BOLETA').length} / ${list.filter(s => s.docType === 'FACTURA').length}`;
    document.getElementById('kpi-low').textContent = products.filter(p => p.stock <= 2).length;
    const pageSize=20;
    reportsPage=Math.min(reportsPage,Math.max(1,Math.ceil(list.length/pageSize)));
    const paged=list.slice((reportsPage-1)*pageSize,reportsPage*pageSize);
    document.getElementById('reports-tbody').innerHTML = paged.length === 0
      ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Sin ventas</td></tr>`
      : paged.map(s => `
        <tr>
          <td><strong>${s.number}</strong></td>
          <td>${new Date(s.date).toLocaleDateString('es-PE')}</td>
          <td>${s.client.name}</td>
          <td><strong>S/ ${s.total.toFixed(2)}</strong></td>
          <td><button class="btn btn-outline btn-sm" onclick='showReceipt(${JSON.stringify(s)})'>Ver</button> <button class="btn btn-danger btn-sm" onclick='voidLocalSale("${s.id}")' ${s.status==='ANULADA'?'disabled':''}>${s.status==='ANULADA'?'Anulada':'Anular'}</button></td>
        </tr>
      `).join('');
    const pageLabel=document.getElementById('reports-page-label');
    if(pageLabel)pageLabel.textContent=`Página ${reportsPage} de ${Math.max(1,Math.ceil(list.length/pageSize))}`;
    const mobile=document.getElementById('reports-mobile-cards');
    if(mobile){
      mobile.innerHTML=paged.length?paged.map(s=>`
        <article class="mobile-record-card">
          <div class="mobile-record-card__head"><strong>${s.number}</strong><span>${s.docType}</span></div>
          <dl><div><dt>Fecha</dt><dd>${new Date(s.date).toLocaleDateString('es-PE')}</dd></div><div><dt>Cliente</dt><dd>${s.client.name}</dd></div><div><dt>Total</dt><dd>S/ ${s.total.toFixed(2)}</dd></div></dl>
          <button type="button" class="btn btn-outline btn-sm" onclick='showReceipt(${JSON.stringify(s)})'>Ver comprobante</button>
          <button type="button" class="btn btn-danger btn-sm" onclick='voidLocalSale("${s.id}")' ${s.status==='ANULADA'?'disabled':''}>${s.status==='ANULADA'?'Anulada':'Anular'}</button>
        </article>
      `).join(''):'<p class="ui-empty">Sin ventas para los filtros seleccionados.</p>';
    }
  }
  async function voidLocalSale(id){
    const sale=sales.find(s=>String(s.id)===String(id));
    if(!sale)return;
    if(sale.status==='ANULADA')return;
    if(!await miaConfirm(`¿Anular el comprobante ${sale.number}? Se devolverá el stock registrado.`,{title:'Anular comprobante',acceptText:'Anular'}))return;
    (sale.items||[]).forEach(item=>{
      const product=products.find(p=>String(p.id)===String(item.id));
      if(product) product.stock=Number(product.stock||0)+Number(item.qty||0);
    });
    sale.status='ANULADA';
    saveData();renderReports();renderInventory();renderPOS();
    logActivity('COMPROBANTE_ANULADO',{number:sale.number,total:sale.total});
    showToast(`Comprobante ${sale.number} anulado.`);
  }
  let reportsPage=1;
  function changeReportsPage(delta){
    reportsPage=Math.max(1,reportsPage+delta);
    renderReports();
  }
  async function deleteAllSales() {
    if (!sales.length) return showToast('No hay ventas para eliminar.',true);
    if (!await miaConfirm(`Vas a borrar permanentemente ${sales.length} ventas y sus comprobantes de este navegador.`, {title:'Eliminar todas las ventas', acceptText:'Eliminar todo'})) return;
    sales = [];
    saveData(); renderReports();
    showToast('Historial de ventas eliminado. El inventario no se ha modificado.');
  }

  // Etiquetas EAN-13 sin librerías ni conexión a Internet.
  const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
  const EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
  const EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
  const EAN_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
  function ean13Bits(code) {
    if (!/^\d{13}$/.test(code)) return null;
    const digits = [...code].map(Number);
    const sum = digits.slice(0,12).reduce((n,d,i)=>n+d*(i%2 ? 3 : 1),0);
    if ((10-sum%10)%10 !== digits[12]) return null;
    let bits='101';
    for(let i=1;i<=6;i++) bits += (EAN_PARITY[digits[0]][i-1]==='L' ? EAN_L : EAN_G)[digits[i]];
    bits+='01010';
    for(let i=7;i<13;i++) bits+=EAN_R[digits[i]];
    return bits+'101';
  }
  // Code 39 para SKU que no sea EAN-13. Compatible con números y letras A-Z.
  const CODE39 = {'0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw','5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn','A':'wnnnnwnnw','B':'nnwnnwnnw','C':'wnwnnwnnn','D':'nnnnwwnnw','E':'wnnnwwnnn','F':'nnwnwwnnn','G':'nnnnnwwnw','H':'wnnnnwwnn','I':'nnwnnwwnn','J':'nnnnwwwnn','K':'wnnnnnnww','L':'nnwnnnnww','M':'wnwnnnnwn','N':'nnnnwnnww','O':'wnnnwnnwn','P':'nnwnwnnwn','Q':'nnnnnnwww','R':'wnnnnnwwn','S':'nnwnnnwwn','T':'nnnnwnwwn','U':'wwnnnnnnw','V':'nwwnnnnnw','W':'wwwnnnnnn','X':'nwnnwnnnw','Y':'wwnnwnnnn','Z':'nwwnwnnnn','-':'nwnnnnwnw','.':'wwnnnnwnn',' ':'nwwnnnwnn','$':'nwnwnwnnn','/':'nwnwnnnwn','+':'nwnnnwnwn','%':'nnnwnwnwn','*':'nwnnwnwnn'};
  function code39SVG(code) {
    const value=String(code).toUpperCase();
    if(!value || ![...value].every(x=>CODE39[x] && x!=='*'))return null;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const rects=[];let x=4;
    for(const ch of '*'+value+'*') {
      [...CODE39[ch]].forEach((width,i)=>{const w=width==='w'?3:1;if(i%2===0)rects.push([x,w]);x+=w;});x+=1;
    }
    svg.setAttribute('viewBox',`0 0 ${x+4} 48`);svg.setAttribute('role','img');svg.setAttribute('aria-label','Código de barras '+value);
    rects.forEach(([at,w])=>{const r=document.createElementNS(svg.namespaceURI,'rect');r.setAttribute('x',at);r.setAttribute('y','2');r.setAttribute('width',w);r.setAttribute('height','43');r.setAttribute('fill','#000');svg.append(r);});
    return svg;
  }
  let currentLabel = null;
  function previewNewProductLabel() {
    const code=document.getElementById('np-code').value.trim();
    const name=document.getElementById('np-name').value.trim();
    const price=Number(document.getElementById('np-price').value);
    openProductLabel({code,name,price});
  }
  function previewEditedProductLabel() {
    openProductLabel({code:document.getElementById('prod-code').value.trim(),name:document.getElementById('prod-name').value.trim(),price:Number(document.getElementById('prod-price').value)});
  }
  function previewInventoryLabel(id) {
    const p=products.find(x=>x.id===id);
    if(p) openProductLabel(p);
  }
  function openProductLabel(product) {
    if (!product.name || !product.code || !Number.isFinite(product.price) || product.price < 0) return showToast('Completa nombre, código y precio válido.',true);
    currentLabel={code:String(product.code),name:product.name,price:Number(product.price)};
    document.getElementById('label-copies').value=1;
    renderProductLabels();
    document.getElementById('label-modal').classList.add('open');
  }
  function renderProductLabels() {
    if (!currentLabel) return;
    const target=document.getElementById('label-print-area'); target.replaceChildren();
    const count=Math.min(100,Math.max(1,Math.floor(Number(document.getElementById('label-copies').value)||1)));
    const bits=ean13Bits(currentLabel.code);
    for(let n=0;n<count;n++) {
      const label=document.createElement('div'); label.className='product-sticker';
      const left=document.createElement('div'); left.className='sticker-left';
      if(bits) {
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 105 48'); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Código EAN-13 '+currentLabel.code);
        const bg=document.createElementNS(svg.namespaceURI,'rect');bg.setAttribute('width','105');bg.setAttribute('height','48');bg.setAttribute('fill','#fff');svg.append(bg);
        [...bits].forEach((bit,i)=>{if(bit==='1'){const r=document.createElementNS(svg.namespaceURI,'rect');r.setAttribute('x',String(i+5));r.setAttribute('y','2');r.setAttribute('width','1');r.setAttribute('height','43');r.setAttribute('fill','#000');svg.append(r);}});
        left.append(svg);
      } else {
        const fallback=code39SVG(currentLabel.code); if(fallback)left.append(fallback); else {const note=document.createElement('strong');note.className='sticker-code-fallback';note.textContent='Código no compatible';left.append(note);}
      }
      const code=document.createElement('small');code.textContent=currentLabel.code;
      const name=document.createElement('strong');name.className='sticker-name';name.textContent=currentLabel.name;
      left.append(code,name);
      const price=document.createElement('div');price.className='sticker-price';price.textContent='S/ '+currentLabel.price.toFixed(2);
      label.append(left,price);target.append(label);
    }
  }
  function exportCSV() {
    if (!sales.length) return alert('Sin ventas.');
    let csv = 'Comprobante,Tipo,Pago,Fecha,Cliente,Total,Recibido,Vuelto\n';
    sales.forEach(s => csv += `${s.number},${s.docType},${s.payment || 'Efectivo'},"${new Date(s.date).toLocaleString('es-PE')}","${s.client.name}",${s.total.toFixed(2)},${(s.received ?? s.total).toFixed(2)},${(s.change ?? 0).toFixed(2)}\n`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'mia_store_ventas.csv'; a.click();
  }

  // Configuración
  /* 16. CONFIGURACIÓN: cargar y guardar datos del negocio. */
  function loadConfigForm() {
    document.getElementById('cfg-dark').value = String(Boolean(config.dark));
    document.getElementById('cfg-font').value = config.fontSize || 'normal';
    document.getElementById('cfg-density').value = localStorage.getItem('mia_interface_density') || 'normal';
    document.getElementById('cfg-inactivity').value = localStorage.getItem('mia_session_inactivity_minutes') || 30;
    document.getElementById('cfg-name').value = config.name;
    document.getElementById('cfg-ruc').value = config.ruc;
    document.getElementById('cfg-address').value = config.address;
    document.getElementById('cfg-phone').value = config.phone;
    document.getElementById('cfg-boleta-series').value = config.boletaSeries;
    document.getElementById('cfg-factura-series').value = config.facturaSeries;
    document.getElementById('cfg-paper-size').value = config.paperSize || '80mm';
    document.getElementById('cfg-igv').value = config.igv;
    document.getElementById('cfg-footer').value = config.footer;
    const preview = document.getElementById('cfg-shared-logo-preview');
    const logo = config.sharedLogo || config.boletaLogo || config.facturaLogo;
    preview.src = logo || '';
    preview.style.display = logo ? 'block' : 'none';
  }
  function handleLogoUpload(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 800*1024) {
      input.value = ''; return showToast('Usa PNG, JPG o WEBP de hasta 800 KB.',true);
    }
    const reader = new FileReader();
    reader.onload = () => {
      config.sharedLogo = reader.result;
      config.boletaLogo = config.facturaLogo = '';
      saveData(); loadConfigForm(); showToast('Logo compartido guardado.');
    };
    reader.onerror = () => showToast('No se pudo leer la imagen.',true);
    reader.readAsDataURL(file);
  }
  function removeReceiptLogo() {
    config.sharedLogo = config.boletaLogo = config.facturaLogo = '';
    document.getElementById('cfg-shared-logo').value = '';
    saveData(); loadConfigForm(); showToast('Logo eliminado.');
  }
  function saveConfig() {
    const density=document.getElementById('cfg-density')?.value||'normal';
    setInterfaceDensity(density);
    const inactivity=document.getElementById('cfg-inactivity')?.value||30;
    localStorage.setItem('mia_session_inactivity_minutes',String(Math.max(1,Number(inactivity)||30)));
    config = {
      ...config,
      name: document.getElementById('cfg-name').value.trim() || 'Mia Store',
      ruc: document.getElementById('cfg-ruc').value.trim(),
      address: document.getElementById('cfg-address').value.trim(),
      phone: document.getElementById('cfg-phone').value.trim(),
      boletaSeries: document.getElementById('cfg-boleta-series').value.trim().toUpperCase() || 'B001',
      facturaSeries: document.getElementById('cfg-factura-series').value.trim().toUpperCase() || 'F001',
      paperSize: document.getElementById('cfg-paper-size').value,
      igv: parseFloat(document.getElementById('cfg-igv').value) || 0,
      footer: document.getElementById('cfg-footer').value
    };
    saveData();
    applyConfigUI();
    showToast('Configuración guardada.');
    if (typeof switchTab === 'function') {
      switchTab('pos');
    }
  }

  const EXCEL_COLUMNS={products:['code','name','cat','cost','price','stock'],clients:['docType','docNum','name','address','phone']};
  const EXCEL_HEADERS={products:['Código','Producto','Categoría','Compra','Venta','Stock'],clients:['Tipo documento','Número documento','Nombre','Dirección','Teléfono']};
  const xmlEscape=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const excelCol=n=>{let out='';for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;};
  async function exportExcel(kind) {
    if(typeof JSZip==='undefined')return showToast('Falta la librería Excel.',true);
    const rows=[EXCEL_HEADERS[kind],...(kind==='products'?products:clients).map(item=>EXCEL_COLUMNS[kind].map(k=>item[k]??''))];
    const xmlRows=rows.map((row,i)=>`<row r="${i+1}">${row.map((value,col)=>{
      const ref=excelCol(col)+(i+1);
      return typeof value==='number' && Number.isFinite(value) ? `<c r="${ref}"><v>${value}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const zip=new JSZip();
    zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
    zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    zip.file('xl/workbook.xml','<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Datos" sheetId="1" r:id="rId1"/></sheets></workbook>');
    zip.file('xl/_rels/workbook.xml.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
    zip.file('xl/worksheets/sheet1.xml',`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xmlRows}</sheetData></worksheet>`);
    const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`mia_store_${kind==='products'?'productos':'clientes'}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  function excelCellText(cell,shared) {
    if(!cell)return '';
    const type=cell.getAttribute('t');
    if(type==='inlineStr')return [...cell.getElementsByTagName('t')].map(x=>x.textContent).join('');
    const v=cell.getElementsByTagName('v')[0]?.textContent??'';
    return type==='s' ? (shared[Number(v)]??'') : v;
  }
  async function importExcel(event,kind) {
    const input=event.target,file=input.files?.[0];if(!file)return;
    try {
      if(!/\.xlsx$/i.test(file.name))throw Error('Selecciona un archivo .xlsx');
      if(file.size>5*1024*1024)throw Error('Archivo demasiado grande (máximo 5 MB).');
      const zip=await JSZip.loadAsync(file);
      const parser=new DOMParser();
      const readXml=async path=>{const f=zip.file(path);if(!f)throw Error('Excel incompleto.');const doc=parser.parseFromString(await f.async('string'),'application/xml');if(doc.querySelector('parsererror'))throw Error('Excel no válido.');return doc;};
      const workbook=await readXml('xl/workbook.xml');
      const sheet=workbook.getElementsByTagName('sheet')[0];if(!sheet)throw Error('No hay hojas en Excel.');
      const rid=sheet.getAttribute('r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
      const rels=await readXml('xl/_rels/workbook.xml.rels');
      const rel=[...rels.getElementsByTagName('Relationship')].find(x=>x.getAttribute('Id')===rid);
      if(!rel)throw Error('No se encontró la hoja.');
      const path=rel.getAttribute('Target').replace(/^\//,'').replace(/^xl\//,'');
      const doc=await readXml('xl/'+path);
      let shared=[];if(zip.file('xl/sharedStrings.xml')){const ss=await readXml('xl/sharedStrings.xml');shared=[...ss.getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].map(t=>t.textContent).join(''));}
      const rows=[...doc.getElementsByTagName('row')].map(row=>{
        const vals=[];[...row.getElementsByTagName('c')].forEach(cell=>{const letters=(cell.getAttribute('r')||'A').match(/^[A-Z]+/)[0];let idx=0;for(const ch of letters)idx=idx*26+ch.charCodeAt(0)-64;vals[idx-1]=excelCellText(cell,shared);});return vals;
      });
      const expected=EXCEL_HEADERS[kind];
      if(!rows.length || expected.some((x,i)=>String(rows[0][i]||'').trim().toLowerCase()!==x.toLowerCase()))throw Error('Las columnas no coinciden. Descarga primero la plantilla Excel del sistema.');
      const data=rows.slice(1).filter(row=>row.some(v=>String(v??'').trim()));
      if(data.length>5000)throw Error('Máximo 5000 filas por importación.');
      let added=0,updated=0,invalid=0;
      for(const row of data){
        const v=Array.from({length:EXCEL_COLUMNS[kind].length},(_,i)=>String(row[i]??'').trim());
        if(kind==='products'){
          const [code,name,cat,cost,price,stock]=v;
          if(!code||!name||!cat||!Number.isFinite(Number(cost))||!Number.isFinite(Number(price))||!Number.isInteger(Number(stock))||Number(cost)<0||Number(price)<0||Number(stock)<0){invalid++;continue;}
          const existing=products.find(p=>p.code===code);
          const obj={code,name,cat,cost:Number(cost),price:Number(price),stock:Number(stock)};
          if(existing){Object.assign(existing,obj);updated++;}else{products.push({id:Date.now()+Math.random(),photo:'',...obj});added++;}
          if(!categories.includes(cat))categories.push(cat);
        } else {
          const [docType,docNum,name,address,phone]=v;
          if(!['DNI','RUC'].includes(docType.toUpperCase())||!docNum||!name){invalid++;continue;}
          const existing=clients.find(x=>x.docType===docType.toUpperCase()&&x.docNum===docNum);
          const obj={docType:docType.toUpperCase(),docNum,name,address:address||'',phone:phone||''};
          if(existing){Object.assign(existing,obj);updated++;}else{clients.push({id:Date.now()+Math.random(),...obj});added++;}
        }
      }
      saveData();refreshCategories();renderPOS();renderInventory();renderClients();
      showToast(`Excel importado: ${added} nuevos, ${updated} actualizados, ${invalid} omitidos.`,invalid>0);
    }catch(e){showToast(e.message||'Error al importar Excel.',true);}finally{input.value='';}
  }
  applyConfigUI();
  renderPOS();
  updateSystemClock();
  syncMenuIndicator(document.querySelector(".tab-content.active")?.id?.replace("tab-","") || "pos");
  if (window.MiaApi?.getToken()) window.MiaApi.syncBackend().catch(() => {});
  setInterval(updateSystemClock,1000);

  document.addEventListener('click', function(ev) {
    const btn = ev.target.closest('button[data-tab]');
    if (!btn) return;
    const tabId = btn.dataset.tab;
    requestAnimationFrame(() => syncMenuIndicator(tabId));
  }, true);
  if (typeof MutationObserver !== 'undefined') {
    const navObserver = new MutationObserver(() => {
      const activeEl = document.querySelector('.tab-content.active');
      const tabId = activeEl?.id?.replace('tab-', '') || document.querySelector('nav button[data-tab].active')?.dataset.tab;
      if (tabId) syncMenuIndicator(tabId);
    });
    const startNavObserve = () => {
      document.querySelectorAll('nav, .mobile-nav').forEach(nav => {
        navObserver.observe(nav, { attributes: true, subtree: true, attributeFilter: ['class'] });
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startNavObserve);
    else startNavObserve();
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) {
      event.preventDefault();
      document.getElementById('global-search')?.focus();
    }
    if (event.key === 'Escape') {
      document.querySelectorAll('.modal-overlay.open').forEach((modal) => modal.classList.remove('open'));
      document.querySelector('.nav-more')?.removeAttribute('open');
    }
  });
