/*
 * MIA STORE 2.3
 * Autenticaci贸n con Supabase Auth.
 * Roles obtenidos exclusivamente de public.profiles.
 *
 * Roles:
 * admin    = Administrador
 * vendedor = Vendedor
 * seller   = Vendedor (compatibilidad)
 *
 * No cargar simult谩neamente login.js de autenticaci贸n local.
 * Las pol铆ticas RLS deben proteger los datos y las operaciones administrativas.
 */

(function () {
  'use strict';
  const cfg = window.MIA_SUPABASE_CONFIG || {};
  const el = id => document.getElementById(id);
  const overlay = el('auth-overlay');
  const messageBox = el('auth-message');
  const loginForm = el('auth-login-form');
  const setupForm = el('auth-setup-form');
  const recoveryForm = el('auth-recovery-form');
  let account = null;
  let generation = 0;
  let loginBusy = false;
  let sessionBusy = null;
  let lastActivatedUser = null;
  let signingOut = false;

  function message(text, error = false) {
    if (!messageBox) return;
    messageBox.textContent = text;
    messageBox.classList.toggle('error', error);
  }
  function normalizeRole(value) {
    const role = String(value || '').trim().toLowerCase();
    if (role === 'administrador') return 'admin';
    if (role === 'seller') return 'vendedor';
    return role;
  }
  window.isAdmin = () => account?.role === 'admin';

  function setView(view) {
    if (loginForm) loginForm.hidden = view !== 'login';
    if (setupForm) setupForm.hidden = true;
    if (recoveryForm) recoveryForm.hidden = view !== 'recovery';
  }
  function render() {
    const label = account?.role === 'admin' ? 'Administrador' :
      account?.role === 'vendedor' ? 'Vendedor' : 'Sin perfil';
    const footer = el('footer-session');
    if (footer) footer.textContent = account ?
      `馃懁 Usuario: ${account.name} 路 ${label}` : 'Sin sesi贸n';
    const active = el('active-user');
    if (active) active.textContent = account ?
      `Sesi贸n iniciada: ${account.name} (${label})` : 'Sin sesi贸n';
    const userForm = el('user-form');
    if (userForm) userForm.hidden = true;
    const list = el('user-list');
    if (list) list.textContent = 'Los usuarios y perfiles se administran en Supabase.';
    document.querySelectorAll('[data-tab="seguridad"],[data-tab="respaldo"],[data-tab="config"]').forEach(button => {
      button.hidden = !window.isAdmin();
    });
  }
  function lock(text) {
    account = null;
    lastActivatedUser = null;
    window.miaActiveProfile = null;
    if (overlay) overlay.hidden = false;
    document.body.classList.add('login-locked');
    setView('login');
    render();
    if (text) message(text, true);
  }
  lock();
  if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient) {
    message('No se pudo inicializar Supabase. Revisa supabase-config.js y la conexi贸n.', true);
    return;
  }
  const client = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.MiaSupabase = client;

  const originalSwitchTab = window.switchTab;
  window.switchTab = function(tab) {
    if (!account) { if (overlay) overlay.hidden = false; return; }
    if (['seguridad','respaldo','config'].includes(tab) && !window.isAdmin()) {
      message('No tienes permisos para abrir este m贸dulo.', true);
      return;
    }
    if (typeof originalSwitchTab === 'function')
      return originalSwitchTab.apply(this, arguments);
  };
  const originalEmitSale = window.emitSale;
  window.emitSale = function() {
    if (!account) { message('Inicia sesi贸n para registrar ventas.', true); return; }
    if (typeof originalEmitSale === 'function')
      return originalEmitSale.apply(this, arguments);
  };

  async function readProfile(user) {
    const { data, error } = await client.from('profiles')
      .select('id, role').eq('id', user.id).maybeSingle();
    if (error) throw new Error('No se pudo consultar profiles. Revisa la pol铆tica RLS: ' + error.message);
    if (!data) throw new Error('No existe un perfil para este usuario. Verifica profiles.id y Authentication Users.');
    const role = normalizeRole(data.role);
    if (!['admin', 'vendedor'].includes(role))
      throw new Error('El rol en profiles no es v谩lido. Debe ser admin o vendedor.');
    return { id: user.id, name: user.user_metadata?.name || user.email || 'Usuario', role };
  }

  // Una sola carga de perfil por vez. Los eventos SIGNED_IN no disparan
  // otra carga mientras el formulario est谩 autenticando.
  async function activateSession(user, token) {
    const profile = await readProfile(user);
    if (token !== generation || signingOut) return;
    const alreadyActive = lastActivatedUser === profile.id && account?.role === profile.role;
    account = profile;
    window.miaActiveProfile = { id: profile.id, role: profile.role };
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('login-locked');
    render();
    if (alreadyActive) return;
    lastActivatedUser = profile.id;
    window.dispatchEvent(new CustomEvent('mia-local-session-active', {
      detail: { id: profile.id, role: profile.role }
    }));
    if (typeof originalSwitchTab === 'function') window.switchTab('dashboard');
    const welcome = el('welcome-screen');
    const welcomeName = el('welcome-user');
    if (welcome && welcomeName) {
      welcomeName.textContent = profile.name;
      welcome.hidden = false;
      clearTimeout(window.miaWelcomeTimer);
      window.miaWelcomeTimer = setTimeout(() => { welcome.hidden = true; }, 1750);
    }
  }
  function loadSession(user) {
    if (sessionBusy) {
      if (!user) return sessionBusy;
      return sessionBusy.then(() => account?.id === user.id ? undefined : loadSession(user));
    }
    const token = generation;
    sessionBusy = (async () => {
      const authenticated = user || (await client.auth.getUser()).data?.user;
      if (token !== generation || signingOut) return;
      if (!authenticated) { lock(); return; }
      await activateSession(authenticated, token);
    })().finally(() => { sessionBusy = null; });
    return sessionBusy;
  }

  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();
    if (loginBusy) return;
    const button = loginForm.querySelector('button[type="submit"]');
    const values = new FormData(loginForm);
    const email = String(values.get('email') || '').trim();
    const password = String(values.get('password') || '');
    if (!email || !password) { message('Ingresa tu correo y contrase帽a.', true); return; }
    loginBusy = true;
    if (button) button.disabled = true;
    message('Validando credenciales...');
    try {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.message === 'Invalid login credentials')
          throw new Error('Supabase rechaz贸 el correo o la contrase帽a. Verifica Authentication > Users y el proyecto configurado.');
        if (error.message === 'Email not confirmed')
          throw new Error('Debes confirmar tu correo electr贸nico.');
        throw error;
      }
      if (!data?.user) throw new Error('Supabase no devolvi贸 un usuario autenticado.');
      await loadSession(data.user);
    } catch (error) {
      console.error('[MIA STORE] Error de acceso:', error);
      message(error.message || 'No se pudo iniciar sesi贸n.', true);
    } finally {
      loginBusy = false;
      if (button) button.disabled = false;
    }
  });

  // La contrase帽a permanece siempre oculta. No se instala un control Mostrar.
  const passwordInput = el('auth-login-password');
  if (passwordInput) passwordInput.type = 'password';

  el('auth-forgot')?.addEventListener('click', () => {
    setView('recovery');
    message('Introduce tu correo para recibir el enlace de recuperaci贸n.');
  });
  el('auth-back')?.addEventListener('click', () => {
    setView('login'); message('Accede con tu correo y contrase帽a.');
  });
  recoveryForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = recoveryForm.querySelector('button[type="submit"]');
    const email = String(new FormData(recoveryForm).get('email') || '').trim();
    if (!email) { message('Ingresa tu correo electr贸nico.', true); return; }
    if (button) button.disabled = true;
    try {
      const { error } = await client.auth.resetPasswordForEmail(email);
      if (error) throw error;
      message('Si el correo existe, recibir谩s un enlace de recuperaci贸n.');
    } catch (error) { message(error.message, true); }
    finally { if (button) button.disabled = false; }
  });

  window.logoutLocal = async function() {
    signingOut = true;
    ++generation;
    lock();
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    } catch (error) {
      message('No se pudo cerrar sesi贸n en Supabase: ' + error.message, true);
    } finally { signingOut = false; }
  };
  window.confirmLogoutLocal = async function() {
    if (typeof window.miaConfirm === 'function') {
      if (!await window.miaConfirm('驴Deseas cerrar tu sesi贸n de M脥A STORE?',
        { title: 'Cerrar sesi贸n', acceptText: 'Cerrar sesi贸n' })) return;
    }
    await window.logoutLocal();
  };

  client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      ++generation;
      lock();
      return;
    }
    if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
      if (loginBusy || signingOut || sessionBusy) return;
      // Fuera del callback de Supabase para evitar bloqueo del cliente.
      setTimeout(() => {
        if (loginBusy || signingOut || sessionBusy) return;
        loadSession(session?.user).catch(error => {
          console.error('[MIA STORE] Sesi贸n:', error);
          lock(error.message);
        });
      }, 0);
    }
  });

  // La comprobaci贸n inicial se realiza una vez.
  loadSession().catch(error => {
    console.error('[MIA STORE] Inicio:', error);
    lock(error.message);
  });
})();
