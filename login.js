/*
 * MIA STORE 2.3
 * Autenticación exclusiva con Supabase Auth.
 *
 * Requisitos:
 * - Supabase JS cargado.
 * - window.MIA_SUPABASE_CONFIG configurado.
 * - public.profiles con columnas id y role.
 * - profiles.id = auth.users.id.
 *
 * No utilizar simultáneamente otro archivo de autenticación.
 * RLS debe proteger los datos y operaciones administrativas.
 */

(function () {
  'use strict';

  const cfg = window.MIA_SUPABASE_CONFIG || {};

  const authEl = id => document.getElementById(id);

  const overlay = authEl('auth-overlay');
  const messageBox = authEl('auth-message');
  const loginForm = authEl('auth-login-form');
  const setupForm = authEl('auth-setup-form');
  const recoveryForm = authEl('auth-recovery-form');

  let activeAccount = null;
  let sequence = 0;

  // =====================================================
  // 1. MENSAJES
  // =====================================================

  function authMessage(text, error = false) {
    if (!messageBox) return;

    messageBox.textContent = text;
    messageBox.classList.toggle('error', error);
  }

  // =====================================================
  // 2. NORMALIZAR ROLES
  // =====================================================

  function normalizeRole(value) {
    const role = String(value || '').trim().toLowerCase();

    if (role === 'administrador') return 'admin';
    if (role === 'seller') return 'vendedor';

    return role;
  }

  function isAdmin() {
    return activeAccount?.role === 'admin';
  }

  window.isAdmin = isAdmin;

  // =====================================================
  // 3. VERIFICAR FORMULARIO DE INICIO DE SESIÓN
  // =====================================================

  function getLoginCredentials(form) {
    const data = new FormData(form);

    const email = String(
      data.get('email') || ''
    ).trim();

    const password = String(
      data.get('password') || ''
    );

    if (!email || !password) {
      throw new Error(
        'Ingresa tu correo electrónico y contraseña.'
      );
    }

    return { email, password };
  }

  // =====================================================
  // 4. CONTROLAR FORMULARIOS
  // =====================================================

  function setAuthView(view) {
    if (loginForm) {
      loginForm.hidden = view !== 'login';
    }

    if (setupForm) {
      setupForm.hidden = true;
    }

    if (recoveryForm) {
      recoveryForm.hidden = view !== 'recovery';
    }
  }

  // =====================================================
  // 5. ACTUALIZAR INTERFAZ
  // =====================================================

  function renderSession() {
    const roleLabel =
      activeAccount?.role === 'admin'
        ? 'Administrador'
        : activeAccount?.role === 'vendedor'
          ? 'Vendedor'
          : 'Sin perfil';

    const footer = authEl('footer-session');

    if (footer) {
      footer.textContent = activeAccount
        ? `👤 Usuario: ${activeAccount.name} · ${roleLabel}`
        : 'Sin sesión';
    }

    const active = authEl('active-user');

    if (active) {
      active.textContent = activeAccount
        ? `Sesión iniciada: ${activeAccount.name} (${roleLabel})`
        : 'Sin sesión';
    }

    document.querySelectorAll(
      '[data-tab="seguridad"],' +
      '[data-tab="respaldo"],' +
      '[data-tab="config"]'
    ).forEach(button => {
      button.hidden = !isAdmin();
    });

    const userForm = authEl('user-form');

    if (userForm) {
      userForm.hidden = true;
    }

    const userList = authEl('user-list');

    if (userList) {
      userList.textContent =
        'Los usuarios se administran desde Supabase.';
    }
  }

  // =====================================================
  // 6. BLOQUEAR ACCESO
  // =====================================================

  function lock(text) {
    activeAccount = null;
    window.miaActiveProfile = null;

    if (overlay) {
      overlay.hidden = false;
    }

    document.body.classList.add('login-locked');

    setAuthView('login');
    renderSession();

    if (text) {
      authMessage(text, true);
    }
  }

  lock();

  // =====================================================
  // 7. INICIALIZAR SUPABASE
  // =====================================================

  if (
    !cfg.url ||
    !cfg.anonKey ||
    !window.supabase?.createClient
  ) {
    authMessage(
      'No se pudo inicializar Supabase. ' +
      'Revisa supabase-config.js.',
      true
    );
    return;
  }

  const client = window.supabase.createClient(
    cfg.url,
    cfg.anonKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  window.MiaSupabase = client;

  // =====================================================
  // 8. PROTEGER MÓDULOS
  // =====================================================

  const originalSwitchTab = window.switchTab;

  window.switchTab = function (tab) {
    if (!activeAccount) {
      lock('Inicia sesión para continuar.');
      return;
    }

    if (
      ['seguridad', 'respaldo', 'config'].includes(tab) &&
      !isAdmin()
    ) {
      authMessage(
        'No tienes permisos para abrir este módulo.',
        true
      );
      return;
    }

    if (typeof originalSwitchTab === 'function') {
      return originalSwitchTab.apply(this, arguments);
    }
  };

  // =====================================================
  // 9. PROTEGER REGISTRO DE VENTAS
  // =====================================================

  const originalEmitSale = window.emitSale;

  window.emitSale = function () {
    if (!activeAccount) {
      lock('Inicia sesión para registrar ventas.');
      return;
    }

    if (typeof originalEmitSale === 'function') {
      return originalEmitSale.apply(this, arguments);
    }
  };

  // =====================================================
  // 10. OBTENER PERFIL DESDE SUPABASE
  // =====================================================

  async function getSupabaseProfile(user) {
    const { data, error } = await client
      .from('profiles')
      .select('id, role')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      console.error(
        '[MIA STORE] Error consultando perfil:',
        error
      );

      throw new Error(
        'No se pudo consultar tu perfil. ' +
        'Verifica las políticas RLS.'
      );
    }

    if (!data) {
      throw new Error(
        'No se encontró tu perfil en Supabase. ' +
        'Comprueba que profiles.id coincida con Authentication.'
      );
    }

    const role = normalizeRole(data.role);

    if (!['admin', 'vendedor'].includes(role)) {
      throw new Error(
        'Tu cuenta no tiene un rol válido en profiles.'
      );
    }

    return {
      id: user.id,
      name:
        user.user_metadata?.name ||
        user.email ||
        'Usuario',
      role
    };
  }

  // =====================================================
  // 11. APLICAR SESIÓN
  // =====================================================

  async function applySession() {
    const current = ++sequence;

    try {
      const {
        data: authData,
        error: authError
      } = await client.auth.getUser();

      if (current !== sequence) return;

      if (authError || !authData?.user) {
        lock();
        return;
      }

      const profile = await getSupabaseProfile(
        authData.user
      );

      if (current !== sequence) return;

      activeAccount = profile;

      window.miaActiveProfile = {
        id: profile.id,
        role: profile.role
      };

      if (overlay) {
        overlay.hidden = true;
      }

      document.body.classList.remove('login-locked');

      renderSession();

      window.dispatchEvent(
        new CustomEvent('mia-local-session-active', {
          detail: {
            id: profile.id,
            role: profile.role
          }
        })
      );

      if (typeof originalSwitchTab === 'function') {
        window.switchTab('dashboard');
      }

      const welcome = authEl('welcome-screen');
      const welcomeName = authEl('welcome-user');

      if (welcome && welcomeName) {
        welcomeName.textContent = profile.name;
        welcome.hidden = false;

        clearTimeout(window.miaWelcomeTimer);

        window.miaWelcomeTimer = setTimeout(() => {
          welcome.hidden = true;
        }, 1750);
      }

    } catch (error) {
      if (current !== sequence) return;

      console.error(
        '[MIA STORE] Error de sesión:',
        error
      );

      lock(error.message);
    }
  }

  // =====================================================
  // 12. INICIO DE SESIÓN
  // =====================================================

  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();

    const button = loginForm.querySelector(
      'button[type="submit"]'
    );

    if (button) button.disabled = true;

    try {
      const { email, password } =
        getLoginCredentials(loginForm);

      const { error } =
        await client.auth.signInWithPassword({
          email,
          password
        });

      if (error) {
        if (error.message === 'Invalid login credentials') {
          throw new Error(
            'Correo o contraseña incorrectos.'
          );
        }

        if (error.message === 'Email not confirmed') {
          throw new Error(
            'Debes confirmar tu correo electrónico.'
          );
        }

        throw error;
      }

      await applySession();

    } catch (error) {
      authMessage(
        error.message ||
        'No se pudo iniciar sesión.',
        true
      );
    } finally {
      if (button) button.disabled = false;
    }
  });

  // =====================================================
  // 13. MOSTRAR Y OCULTAR CONTRASEÑA
  // =====================================================

  document.querySelectorAll(
    '[data-password-target]'
  ).forEach(button => {
    button.addEventListener('click', () => {
      const input = authEl(
        button.dataset.passwordTarget
      );

      if (!input) return;

      const show = input.type === 'password';

      input.type = show ? 'text' : 'password';

      button.textContent = show
        ? 'Ocultar'
        : 'Mostrar';
    });
  });

  // =====================================================
  // 14. RECUPERACIÓN DE CONTRASEÑA
  // =====================================================

  authEl('auth-forgot')?.addEventListener(
    'click',
    () => {
      setAuthView('recovery');

      authMessage(
        'Introduce tu correo para recuperar tu contraseña.'
      );
    }
  );

  authEl('auth-back')?.addEventListener(
    'click',
    () => {
      setAuthView('login');

      authMessage(
        'Accede con tu correo y contraseña.'
      );
    }
  );

  recoveryForm?.addEventListener(
    'submit',
    async event => {
      event.preventDefault();

      const email = String(
        new FormData(recoveryForm).get('email') || ''
      ).trim();

      if (!email) {
        authMessage(
          'Ingresa tu correo electrónico.',
          true
        );
        return;
      }

      const { error } =
        await client.auth.resetPasswordForEmail(email);

      if (error) {
        authMessage(error.message, true);
      } else {
        authMessage(
          'Si el correo existe, recibirás ' +
          'un enlace de recuperación.'
        );
      }
    }
  );

  // =====================================================
  // 15. CERRAR SESIÓN
  // =====================================================

  window.logoutLocal = async function () {
    ++sequence;

    lock();

    const { error } = await client.auth.signOut();

    if (error) {
      authMessage(
        'No se pudo cerrar sesión: ' + error.message,
        true
      );
    }
  };

  window.confirmLogoutLocal = async function () {
    if (typeof window.miaConfirm === 'function') {
      const confirmed = await window.miaConfirm(
        '¿Deseas cerrar tu sesión de MIA STORE?',
        {
          title: 'Cerrar sesión',
          acceptText: 'Cerrar sesión'
        }
      );

      if (!confirmed) return;
    }

    await window.logoutLocal();
  };

  // =====================================================
  // 16. DETECTAR CAMBIOS DE AUTENTICACIÓN
  // =====================================================

  client.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') {
      ++sequence;
      lock();
      return;
    }

    if (event === 'TOKEN_REFRESHED') return;

    if (
      event === 'SIGNED_IN' ||
      event === 'USER_UPDATED'
    ) {
      setTimeout(() => {
        applySession().catch(error => {
          console.error(error);
          lock('No se pudo actualizar la sesión.');
        });
      }, 0);
    }
  });

  // =====================================================
  // 17. RESTAURAR SESIÓN AL CARGAR
  // =====================================================

  applySession().catch(error => {
    console.error(error);
    lock('No se pudo iniciar sesión.');
  });

})();