/*
  Light Scout — accounts (Supabase Auth) and the calls package sync needs (Supabase REST).
  No SDK: plain fetch, so there's still no build step and nothing extra to cache.

  Sign-in methods:
    • Email + 6-digit code (works inside the iPhone home-screen app, unlike magic links,
      which open in Safari and sign in there instead).
    • Google (redirect + PKCE), when LS_CONFIG.google is true.

  Exposes window.Cloud.
*/
(() => {
  const C = window.LS_CONFIG || {};
  const URL_ = (C.supabaseUrl || '').replace(/\/+$/, '');
  const enabled = !!(URL_ && C.supabaseAnonKey);
  const KEY = 'ls.auth', PKCE = 'ls.pkce';

  let sess = null;
  try { sess = JSON.parse(localStorage.getItem(KEY)); } catch { sess = null; }
  const subs = new Set();
  const emit = () => subs.forEach((f) => { try { f(); } catch { /* ignore */ } });
  const setSess = (s) => {
    sess = s;
    try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
    emit();
  };

  async function api(path, { method = 'GET', body, auth = false, headers = {} } = {}) {
    if (!enabled) throw new Error('Accounts are not set up yet');
    const h = { apikey: C.supabaseAnonKey, 'Content-Type': 'application/json', ...headers };
    if (auth) {
      const t = await token();
      if (!t) { const e = new Error('Not signed in'); e.status = 401; throw e; }
      h.Authorization = `Bearer ${t}`;
    }
    const r = await fetch(URL_ + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const txt = await r.text();
    let data = null;
    try { data = txt ? JSON.parse(txt) : null; } catch { data = txt; }
    if (!r.ok) {
      const msg = (data && (data.msg || data.message || data.error_description || data.error)) || `Request failed (${r.status})`;
      const e = new Error(msg); e.status = r.status; e.code = data && (data.error_code || data.code); throw e;
    }
    return data;
  }

  const fromTokens = (d) => ({
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expires_at: d.expires_at ? d.expires_at * 1000 : Date.now() + (d.expires_in || 3600) * 1000,
    user: { id: d.user.id, email: d.user.email || '' },
  });

  // Access tokens last about an hour; refresh shortly before they expire.
  // A network failure (offline on a scout) keeps the session; only a rejected refresh signs out.
  // Another tab (or window) of the app may have renewed the session already: refresh tokens are single-use,
  // so always start from the newest one saved on this device, and only sign out if that one is refused too.
  const stored = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const adoptNewer = () => { const s2 = stored(); if (s2 && sess && s2.refresh_token !== sess.refresh_token && s2.expires_at >= sess.expires_at) { sess = s2; return true; } return false; };
  window.addEventListener('storage', (e) => { if (e.key !== KEY) return; const s2 = stored(); if (!!s2 !== !!sess || (s2 && sess && s2.refresh_token !== sess.refresh_token)) { sess = s2; emit(); } });
  let refreshing = null;
  async function token() {
    if (!sess) return null;
    adoptNewer();
    if (Date.now() < sess.expires_at - 60000) return sess.access_token;
    if (!refreshing) {
      const used = sess.refresh_token;
      refreshing = api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: used } })
        .then((d) => { setSess(fromTokens(d)); return sess.access_token; })
        .catch((e) => {
          if (e.status === 400 || e.status === 401 || e.status === 403) {
            const s2 = stored();
            if (s2 && s2.refresh_token !== used) { sess = s2; emit(); return sess.access_token; } // renewed elsewhere meanwhile
            setSess(null);
          }
          throw e;
        })
        .finally(() => { refreshing = null; });
    }
    return refreshing;
  }

  // Email + code
  const sendCode = (email) => api('/auth/v1/otp', { method: 'POST', body: { email, create_user: true } });
  async function verifyCode(email, code) {
    const d = await api('/auth/v1/verify', { method: 'POST', body: { type: 'email', email, token: code } });
    setSess(fromTokens(d));
  }

  // Google (OAuth with PKCE). Supabase sends the browser back with ?code=… which we swap for a session.
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function signInWithGoogle() {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    localStorage.setItem(PKCE, verifier);
    const back = location.origin + location.pathname;
    location.href = `${URL_}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}&code_challenge=${challenge}&code_challenge_method=s256`;
  }
  // Call once at startup, before routing. Returns null, 'signed-in', or an error message.
  async function finishRedirect() {
    const q = new URLSearchParams(location.search);
    const code = q.get('code'), err = q.get('error_description') || q.get('error');
    if (!code && !err) return null;
    history.replaceState(null, '', `${location.pathname}#/account`);
    if (err) return err;
    try {
      const d = await api('/auth/v1/token?grant_type=pkce', { method: 'POST', body: { auth_code: code, code_verifier: localStorage.getItem(PKCE) || '' } });
      setSess(fromTokens(d));
      return 'signed-in';
    } catch (e) { return e.message; } finally { localStorage.removeItem(PKCE); }
  }

  async function signOut() {
    try { await api('/auth/v1/logout', { method: 'POST', auth: true }); } catch { /* signing out locally is what matters */ }
    setSess(null);
  }
  async function deleteAccount() {
    await api('/rest/v1/rpc/delete_my_account', { method: 'POST', auth: true, body: {} });
    setSess(null);
  }

  // Synced tables (row-level security limits each user to their own rows)
  const COLS = {
    packages: 'id,name,notes,project,items,versions,shares,created,updated,deleted',
    projects: 'id,name,notes,created,updated,deleted',
    favorites: 'id,created,updated,deleted',
  };
  // projects.info (production details) needs supabase/schema.sql's newer migration. Until it has been run,
  // sync carries on without that column and the details stay on the device.
  let noInfo = false;
  const missingInfo = (e) => /\binfo\b/.test(e.message || '') && /column|schema/i.test(e.message || '');
  const cols = (table) => (table === 'projects' && !noInfo ? `${COLS[table]},info` : COLS[table]);
  async function pull(table) {
    try { return await api(`/rest/v1/${table}?select=${cols(table)}`, { auth: true }); }
    catch (e) { if (table !== 'projects' || noInfo || !missingInfo(e)) throw e; noInfo = true; return pull(table); }
  }
  async function push(table, rows) {
    if (!rows.length) return;
    const body = rows.map((r) => { const o = { ...r, user_id: sess.user.id }; if (noInfo) delete o.info; return o; });
    try {
      await api(`/rest/v1/${table}?on_conflict=user_id,id`, { method: 'POST', auth: true, body, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
    } catch (e) { if (table !== 'projects' || noInfo || !missingInfo(e)) throw e; noInfo = true; await push(table, rows); }
  }

  // Contact form: saved to contact_messages, which emails it on (see supabase/contact.sql).
  async function contact(msg) {
    await api('/rest/v1/contact_messages', { method: 'POST', auth: true, body: msg, headers: { Prefer: 'return=minimal' } });
  }

  window.Cloud = {
    enabled,
    google: enabled && !!C.google,
    user: () => (sess ? sess.user : null),
    onChange: (f) => subs.add(f),
    sendCode, verifyCode, signInWithGoogle, finishRedirect, signOut, deleteAccount,
    pull, push, contact,
  };
})();
