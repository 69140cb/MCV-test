/* Mon Vestiaire Club — base de données multi-club et comptes Supabase (e-mail + mot de passe).
   Expose window.claude.use('db' | 'user' | 'assets' | 'downloads') avec la même interface que dans Claude. */
(function () {
  'use strict';
  if (window.vsDemo) return; /* mode démo : données factices, pas de connexion */
  var SB_URL = 'https://vzjmucbrwrhqlwpynnkm.supabase.co';
  var SB_KEY = 'sb_publishable_66yoVEvXFa9sLJyQ-e9kBQ_6b4nc90Y';
  var BUCKET = 'assets';
  var sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'mvs-auth' }
  });
  window.__vsb = sb;
  /* le club vient de l'adresse : monsite.fr/<club> (ou ?club=<club>) */
  var SLUG = (new URLSearchParams(location.search).get('club') || location.pathname.split('/').filter(Boolean)[0] || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (SLUG === 'index.html') SLUG = '';
  var CLUB = null;
  (async function () { try { var r = await sb.rpc('vs_app_get', { p_k: 'mods_test' }); if (!r.error && Array.isArray(r.data)) window.vsModsTest = r.data; } catch (e) {} })();
  var clubReady = (async function () { if (!SLUG) return null; try { var r = await sb.rpc('vs_club', { p_slug: SLUG }); CLUB = r.data || null; } catch (e) {} window.vsClub = CLUB; if (CLUB) { try { localStorage.setItem('mvsClub', CLUB.slug); } catch (e) {} } return CLUB; })();
  window.vsRpc = async function (fn, args) { await clubReady; var a = Object.assign({}, args || {}); if ((fn === 'vs_join' || fn === 'vs_roster') && CLUB) a.p_club = CLUB.id; return sb.rpc(fn, a); };
  var HOME = location.origin + location.pathname;

  /* ---------- écrans de connexion ---------- */
  function css() {
    if (document.getElementById('vs-css')) return;
    var s = document.createElement('style'); s.id = 'vs-css';
    s.textContent = '.vs-ov{position:fixed;inset:0;z-index:9999;background:linear-gradient(160deg,#0a2a6e,#001a52);display:flex;align-items:center;justify-content:center;padding:20px;font-family:Jost,system-ui,sans-serif;overflow:auto}' +
      '.vs-ov.dim{background:rgba(5,15,40,.6)}' +
      '.vs-bx{background:#fff;color:#0b1f4b;border-radius:22px;padding:22px;width:100%;max-width:390px;display:flex;flex-direction:column;gap:11px;box-shadow:0 10px 40px rgba(0,0,0,.3)}' +
      '.vs-bx h2{margin:0;font-size:1.35rem}.vs-bx p{margin:0;color:#55627a;font-size:.95rem;line-height:1.4}' +
      '.vs-bx label{font-size:.78rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#55627a;margin-bottom:-6px}' +
      '.vs-bx input{border:1.5px solid #cdd6e8;border-radius:12px;padding:12px;font:inherit;font-size:1.05rem;width:100%;box-sizing:border-box}' +
      '.vs-bx button{border:0;border-radius:999px;padding:12px;font:600 1.05rem Jost,system-ui,sans-serif;background:#001a52;color:#fff;cursor:pointer}' +
      '.vs-bx button:disabled{opacity:.6}' +
      '.vs-bx button.l{background:transparent;color:#3d6fe6;padding:4px;font-size:.92rem}' +
      '.vs-bx .er{color:#c9362f;font-size:.9rem}.vs-bx .ok{color:#13874a;font-size:.95rem;font-weight:600}' +
      '.vs-crest{width:64px;height:64px;border-radius:50%;background:#fff url(/icon.png) center/cover;align-self:center;box-shadow:0 2px 10px rgba(0,0,0,.15)}' +
      '.vs-row{display:flex;flex-direction:column;gap:2px}';
    document.head.appendChild(s);
  }
  function modal(html, dim) {
    css();
    var ov = document.createElement('div'); ov.className = 'vs-ov' + (dim ? ' dim' : '');
    ov.innerHTML = '<div class="vs-bx">' + html + '</div>';
    (document.body || document.documentElement).appendChild(ov);
    return ov;
  }
  function esc(t) { return String(t || '').replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }
  function frErr(e) {
    var m = (e && (e.message || e.error_description)) || String(e || '');
    if (/invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
    if (/email not confirmed/i.test(m)) return 'Confirme d\'abord ton adresse : clique sur le lien reçu par e-mail (pense à regarder dans les spams).';
    if (/already registered|already been registered|already exists/i.test(m)) return 'Un compte existe déjà avec cet e-mail : connecte-toi, ou utilise « Mot de passe oublié ».';
    if (/password.*(at least|short|characters)/i.test(m)) return 'Le mot de passe doit faire au moins 8 caractères.';
    if (/rate limit|too many|seconds/i.test(m)) return 'Trop d\'essais d\'affilée : patiente une minute puis réessaie.';
    if (/invalid.*email|email.*invalid/i.test(m)) return 'Cette adresse e-mail n\'est pas valide.';
    if (/signups? not allowed|disabled/i.test(m)) return 'Les inscriptions sont fermées pour le moment : contacte le responsable.';
    return 'Erreur : ' + m;
  }

  var authWait = null;
  function authScreen(mode, msg) {
    var old = document.querySelector('.vs-ov.auth'); if (old) old.remove();
    var html = '<div class="vs-crest" aria-hidden="true"></div>';
    if (mode === 'signup') html += '<h2>Créer mon compte</h2><p>Avec ton e-mail et un mot de passe. Ensuite tu choisiras ton équipe et ton rôle.</p>' +
      '<div class="vs-row"><label for="vs-e">E-mail</label><input id="vs-e" type="email" autocomplete="email" placeholder="prenom@exemple.fr"></div>' +
      '<div class="vs-row"><label for="vs-p">Mot de passe (8 caractères minimum)</label><input id="vs-p" type="password" autocomplete="new-password" minlength="8"></div>' +
      '<div class="vs-row"><label for="vs-p2">Confirme le mot de passe</label><input id="vs-p2" type="password" autocomplete="new-password"></div>' +
      '<div class="er" id="vs-er" hidden></div><button id="vs-go" type="button">Créer mon compte</button>' +
      '<p style="font-size:.8rem;margin:8px 0 0">En créant un compte, tu acceptes la <a href="/confidentialite.html" target="_blank" rel="noopener">politique de confidentialité</a>.</p>' +
      '<button class="l" type="button" data-m="login">J\'ai déjà un compte : me connecter</button>';
    else if (mode === 'forgot') html += '<h2>Mot de passe oublié</h2><p>Saisis ton e-mail : tu recevras un lien pour choisir un nouveau mot de passe.</p>' +
      '<div class="vs-row"><label for="vs-e">E-mail</label><input id="vs-e" type="email" autocomplete="email"></div>' +
      '<div class="er" id="vs-er" hidden></div><button id="vs-go" type="button">Recevoir le lien</button>' +
      '<button class="l" type="button" data-m="login">Retour à la connexion</button>';
    else if (mode === 'magic') html += '<h2>Connexion par e-mail</h2><p>Sans mot de passe : tu reçois un lien de connexion. Ouvre-le sur cet appareil, dans ce même navigateur.</p>' +
      '<div class="vs-row"><label for="vs-e">E-mail</label><input id="vs-e" type="email" autocomplete="email"></div>' +
      '<div class="er" id="vs-er" hidden></div><button id="vs-go" type="button">Recevoir le lien</button>' +
      '<button class="l" type="button" data-m="login">Retour à la connexion</button>';
    else if (mode === 'sent') html += '<h2>Regarde tes e-mails</h2><p>' + msg + '</p><p>Pense à vérifier les spams. Le lien s\'ouvre de préférence dans le navigateur où tu utilises l\'appli.</p>' +
      '<button class="l" type="button" data-m="login">Retour à la connexion</button>';
    else html += '<h2>' + esc((CLUB && CLUB.nom) || 'Mon Vestiaire Club') + '</h2><p>Connecte-toi pour suivre ton équipe.</p>' +
      '<div class="vs-row"><label for="vs-e">E-mail</label><input id="vs-e" type="email" autocomplete="email" placeholder="prenom@exemple.fr"></div>' +
      '<div class="vs-row"><label for="vs-p">Mot de passe</label><input id="vs-p" type="password" autocomplete="current-password"></div>' +
      (msg ? '<div class="ok">' + msg + '</div>' : '') +
      '<div class="er" id="vs-er" hidden></div><button id="vs-go" type="button">Se connecter</button>' +
      '<button class="l" type="button" data-m="signup">Pas encore de compte ? <b>Créer mon compte</b></button>' +
      '<button class="l" type="button" data-m="forgot">Mot de passe oublié ?</button>' +
      '<button class="l" type="button" data-m="magic">Recevoir un lien de connexion par e-mail</button>' +
      '<a class="l" href="/confidentialite.html" target="_blank" rel="noopener" style="display:block;text-align:center;font-size:.8rem;margin-top:8px">Confidentialité et mentions légales</a>' +
      '<button type="button" id="vs-demo" style="margin-top:14px;background:#f2b705;color:#0a2a6e">🎬 Essayer la démo (sans compte)</button>';
    var ov = modal(html); ov.classList.add('auth');
    ov.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { authScreen(b.dataset.m); }; });
    var dm = ov.querySelector('#vs-demo'); if (dm) dm.onclick = function () { try { sessionStorage.setItem('vs-demo', '1'); sessionStorage.removeItem('vs-demo-store'); } catch (e) {} location.reload(); };
    var go = ov.querySelector('#vs-go'), er = ov.querySelector('#vs-er');
    var val = function (id) { var x = ov.querySelector('#' + id); return x ? x.value.trim() : ''; };
    var fail = function (e) { er.hidden = false; er.textContent = typeof e === 'string' ? e : frErr(e); go.disabled = false; };
    if (go) go.onclick = async function () {
      var email = val('vs-e').toLowerCase();
      if (!email) { fail('Saisis ton e-mail.'); return; }
      go.disabled = true; er.hidden = true;
      try {
        if (mode === 'signup') {
          var p = ov.querySelector('#vs-p').value, p2 = ov.querySelector('#vs-p2').value;
          if (p.length < 8) { fail('Le mot de passe doit faire au moins 8 caractères.'); return; }
          if (p !== p2) { fail('Les deux mots de passe ne sont pas identiques.'); return; }
          var r = await sb.auth.signUp({ email: email, password: p, options: { emailRedirectTo: HOME } });
          if (r.error) { fail(r.error); return; }
          if (r.data && r.data.user && Array.isArray(r.data.user.identities) && !r.data.user.identities.length) { fail('Un compte existe déjà avec cet e-mail : connecte-toi, ou utilise « Mot de passe oublié ».'); return; }
          if (r.data && r.data.session) return; // connecté directement
          authScreen('sent', 'Nous avons envoyé un lien de confirmation à <b>' + esc(email) + '</b>. Clique dessus : l\'appli s\'ouvrira connectée, et tu pourras choisir ton équipe.');
        } else if (mode === 'forgot') {
          var r2 = await sb.auth.resetPasswordForEmail(email, { redirectTo: HOME });
          if (r2.error) { fail(r2.error); return; }
          authScreen('sent', 'Si un compte existe pour <b>' + esc(email) + '</b>, tu vas recevoir un lien pour choisir un nouveau mot de passe.');
        } else if (mode === 'magic') {
          var r3 = await sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: HOME, shouldCreateUser: true } });
          if (r3.error) { fail(r3.error); return; }
          authScreen('sent', 'Lien de connexion envoyé à <b>' + esc(email) + '</b>. Touche-le sur cet appareil.');
        } else {
          var r4 = await sb.auth.signInWithPassword({ email: email, password: ov.querySelector('#vs-p').value });
          if (r4.error) { fail(r4.error); return; }
        }
      } catch (e) { fail(e); }
    };
    ov.querySelectorAll('input').forEach(function (i) { i.onkeydown = function (e) { if (e.key === 'Enter' && go) go.click(); }; });
    setTimeout(function () { var i = ov.querySelector('input'); if (i) i.focus(); }, 60);
  }
  function newPasswordScreen() {
    var ov = modal('<div class="vs-crest" aria-hidden="true"></div><h2>Nouveau mot de passe</h2><p>Choisis ton nouveau mot de passe (8 caractères minimum).</p>' +
      '<input id="vs-p" type="password" autocomplete="new-password"><input id="vs-p2" type="password" autocomplete="new-password" placeholder="Confirme">' +
      '<div class="er" id="vs-er" hidden></div><button id="vs-go" type="button">Enregistrer</button>', false);
    var er = ov.querySelector('#vs-er');
    ov.querySelector('#vs-go').onclick = async function () {
      var p = ov.querySelector('#vs-p').value, p2 = ov.querySelector('#vs-p2').value;
      if (p.length < 8) { er.hidden = false; er.textContent = 'Au moins 8 caractères.'; return; }
      if (p !== p2) { er.hidden = false; er.textContent = 'Les deux mots de passe ne sont pas identiques.'; return; }
      var r = await sb.auth.updateUser({ password: p });
      if (r.error) { er.hidden = false; er.textContent = frErr(r.error); return; }
      ov.querySelector('.vs-bx').innerHTML = '<h2>C\'est enregistré ✓</h2><p>Ton nouveau mot de passe est actif.</p><button type="button" id="vs-ok">Continuer</button>';
      ov.querySelector('#vs-ok').onclick = function () { location.replace(HOME); };
    };
  }
  window.vestiaireChangePassword = newPasswordScreen;
  window.vestiaireAdminLogin = function () { authScreen('login'); };
  window.vestiaireLogout = async function () { try { await sb.auth.signOut(); } catch (e) {} location.replace(HOME); };

  /* ---------- session ---------- */
  var ME = { id: null, name: '', email: null, owner: false };
  var recovering = /type=recovery/.test(location.hash);
  var ready = (async function () {
    if (location.hash === '#admin') history.replaceState(null, '', location.pathname);
    await clubReady;
    if (!CLUB) { modal('<div class="vs-crest" aria-hidden="true"></div><h2>Club introuvable</h2><p>' + (SLUG ? 'L\'adresse « ' + esc(SLUG) + ' » ne correspond à aucun club.' : 'Il manque le nom du club dans l\'adresse.') + ' Vérifie le lien reçu de ton club.</p><button type="button" onclick="location.href=\'/\'">Découvrir Mon Vestiaire Club</button>'); throw new Error('club introuvable'); }
    var s = (await sb.auth.getSession()).data.session;
    if (s && s.user && s.user.is_anonymous) { try { await sb.auth.signOut(); } catch (e) {} s = null; }
    if (!s) {
      s = await new Promise(function (res) {
        authWait = res;
        authScreen('login');
      });
      var o = document.querySelector('.vs-ov.auth'); if (o) o.remove();
    }
    ME.id = s.user.id; ME.email = s.user.email || null;
    try { await sb.rpc('vs_claim', { p_club: CLUB.id }); } catch (e) {}
    try { var o2 = await sb.rpc('is_owner', { c: CLUB.id }); ME.owner = !!o2.data; } catch (e) {}
    try { var o3 = await sb.rpc('vs_is_super'); ME.sup = !!o3.data; } catch (e) {}
    try { var p = await sb.from('profiles').select('name').eq('id', ME.id).maybeSingle(); ME.name = (p.data && p.data.name) || ''; } catch (e) {}
    if (!ME.name && ME.owner) ME.name = 'Responsable';
    ready.done = true;
    if (recovering) setTimeout(newPasswordScreen, 400);
    return ME;
  })();
  sb.auth.onAuthStateChange(function (ev, session) {
    if (ev === 'PASSWORD_RECOVERY') { recovering = true; if (ready.done) newPasswordScreen(); }
    if (session && session.user && !session.user.is_anonymous && authWait) { var f = authWait; authWait = null; f(session); }
    if (ev === 'SIGNED_OUT' && ready.done) location.replace(HOME);
  });
  ready.catch(function (e) { console.error('[vestiaire] connexion impossible', e); });

  /* ---------- outils ---------- */
  function err(code, message) { return { code: code, message: message || code }; }
  var SEG = /^[A-Za-z0-9_\-.~:@+]+$/;
  function segs(path) {
    if (typeof path !== 'string' || !path) throw new TypeError('chemin invalide');
    var a = path.split('/');
    a.forEach(function (s) { if (!SEG.test(s) || s === '.' || s === '..') throw new TypeError('segment invalide : ' + s); });
    return a;
  }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function freeze(o) { if (o && typeof o === 'object') { Object.freeze(o); Object.keys(o).forEach(function (k) { freeze(o[k]); }); } return o; }
  function merge(a, b) {
    var out = clone(a) || {};
    Object.keys(b).forEach(function (k) {
      var v = b[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = merge(out[k], v);
      else out[k] = clone(v);
    });
    return out;
  }
  function rid() { var c = 'abcdefghijklmnopqrstuvwxyz0123456789', s = ''; for (var i = 0; i < 20; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }

  var snapCache = new Map();
  function mkSnap(id, data, pending) {
    if (data === undefined) return freeze({ id: id, exists: false, data: function () { return undefined; }, metadata: { fromCache: false, hasPendingWrites: !!pending } });
    var d = freeze(clone(data));
    return Object.freeze({ id: id, exists: true, data: function () { return d; }, metadata: Object.freeze({ fromCache: false, hasPendingWrites: !!pending }) });
  }
  function cachedSnap(path, id, data) {
    var j = data === undefined ? '∅' : JSON.stringify(data);
    var c = snapCache.get(path);
    if (c && c.json === j) return c.snap;
    var s = mkSnap(id, data, false);
    snapCache.set(path, { json: j, snap: s });
    return s;
  }

  /* ---------- écoute temps réel ---------- */
  var listeners = new Set();
  var timers = new Map();
  function notify(path) {
    var parent = path.slice(0, path.lastIndexOf('/'));
    listeners.forEach(function (l) {
      if ((l.kind === 'doc' && l.key === path) || (l.kind === 'col' && l.key === parent)) schedule(l);
    });
  }
  function schedule(l) {
    if (timers.has(l)) return;
    timers.set(l, setTimeout(function () { timers.delete(l); if (listeners.has(l)) l.run(); }, 120));
  }
  var channel = null;
  function ensureChannel() {
    if (channel) return;
    channel = sb.channel('docs-live').on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'club=eq.' + CLUB.id }, function (p) {
      var path = (p.new && p.new.path) || (p.old && p.old.path);
      if (path) notify(path); else listeners.forEach(schedule);
    }).subscribe();
    setInterval(function () { if (document.visibilityState === 'visible') listeners.forEach(schedule); }, 60000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') listeners.forEach(schedule); });
  }
  /* après validation du compte, les règles d'accès changent : on relit tout */
  window.vsRefreshAll = function () { listeners.forEach(schedule); };

  /* ---------- requêtes ---------- */
  /* lectures : 3 requêtes en même temps au maximum, et une seule lecture en cours par chemin,
     pour ne pas saturer le petit serveur Supabase quand toute l'appli se recharge */
  var MAXQ = 3, active = 0, waitQ = [], inflight = new Map(), backoff = 0;
  function slot() { return new Promise(function (res) { if (active < MAXQ) { active++; res(); } else waitQ.push(res); }); }
  function release() { var n = waitQ.shift(); if (n) n(); else active--; }
  function shared(key, fn) {
    if (inflight.has(key)) return inflight.get(key);
    var p = (async function () {
      await ready;
      if (backoff > Date.now()) await new Promise(function (r) { setTimeout(r, backoff - Date.now()); });
      await slot();
      try { var v = await fn(); backoff = 0; return v; }
      catch (e) { backoff = Date.now() + 5000; throw e; }
      finally { release(); }
    })();
    inflight.set(key, p);
    p.then(function () { inflight.delete(key); }, function () { inflight.delete(key); });
    return p;
  }
  function fetchDoc(path) {
    return shared('d:' + path, async function () {
      var r = await sb.from('docs').select('data').eq('club', CLUB.id).eq('path', path).maybeSingle();
      if (r.error) throw err('unavailable', r.error.message);
      return r.data ? r.data.data : undefined;
    });
  }
  function fetchCol(parent) {
    return shared('c:' + parent, async function () {
      var r = await sb.from('docs').select('doc_id,data').eq('club', CLUB.id).eq('parent', parent).limit(5000);
      if (r.error) throw err('unavailable', r.error.message);
      return r.data || [];
    });
  }
  function cmp(a, b) {
    if (a === b) return 0; if (a === undefined) return 1; if (b === undefined) return -1;
    return a < b ? -1 : 1;
  }
  function test(v, op, x) {
    switch (op) {
      case '==': return JSON.stringify(v) === JSON.stringify(x);
      case '!=': return JSON.stringify(v) !== JSON.stringify(x);
      case '<': return v !== undefined && v < x; case '<=': return v !== undefined && v <= x;
      case '>': return v !== undefined && v > x; case '>=': return v !== undefined && v >= x;
      case 'in': return (x || []).some(function (y) { return JSON.stringify(y) === JSON.stringify(v); });
      case 'not-in': return !(x || []).some(function (y) { return JSON.stringify(y) === JSON.stringify(v); });
      case 'array-contains': return Array.isArray(v) && v.some(function (y) { return JSON.stringify(y) === JSON.stringify(x); });
    }
    throw err('invalid_argument', 'opérateur inconnu ' + op);
  }

  function makeQuery(colPath, q) {
    q = q || { where: [], order: null, limit: null };
    var self = {
      where: function (f, op, v) { return makeQuery(colPath, { where: q.where.concat([[f, op, v]]), order: q.order, limit: q.limit }); },
      orderBy: function (f, dir) { return makeQuery(colPath, { where: q.where, order: [f, dir === 'desc' ? 'desc' : 'asc'], limit: q.limit }); },
      limit: function (n) { return makeQuery(colPath, { where: q.where, order: q.order, limit: n }); },
      get: async function () { return build(await run(), []); },
      onSnapshot: function (next, onErr) {
        ensureChannel();
        var prev = [], live = true;
        var l = { kind: 'col', key: colPath, run: async function () {
          try { var docs = await run(); if (!live) return; var s = build(docs, prev); prev = docs; next(s); }
          catch (e) { console.warn('[vestiaire]', e); }
        } };
        listeners.add(l); l.run();
        return function () { live = false; listeners.delete(l); };
      }
    };
    async function run() {
      var rows = await fetchCol(colPath);
      var docs = rows.map(function (r) { return { id: r.doc_id, data: r.data }; })
        .filter(function (d) { return q.where.every(function (w) { return test(d.data[w[0]], w[1], w[2]); }); });
      if (q.order) { var f = q.order[0], s = q.order[1] === 'desc' ? -1 : 1; docs.sort(function (a, b) { var c = cmp(a.data[f], b.data[f]); return c === 0 ? 0 : (a.data[f] === undefined ? 1 : b.data[f] === undefined ? -1 : c * s); }); }
      else docs.sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
      if (q.limit) docs = docs.slice(0, q.limit);
      return docs.map(function (d) { return { id: d.id, snap: cachedSnap(colPath + '/' + d.id, d.id, d.data) }; });
    }
    function build(cur, prev) {
      var docs = cur.map(function (d) { return d.snap; });
      var pIdx = new Map(prev.map(function (d, i) { return [d.id, i]; }));
      var cIdx = new Map(cur.map(function (d, i) { return [d.id, i]; }));
      var ch = [];
      prev.forEach(function (d, i) { if (!cIdx.has(d.id)) ch.push({ type: 'removed', doc: d.snap, oldIndex: i, newIndex: -1 }); });
      cur.forEach(function (d, i) {
        if (!pIdx.has(d.id)) ch.push({ type: 'added', doc: d.snap, oldIndex: -1, newIndex: i });
        else if (prev[pIdx.get(d.id)].snap !== d.snap) ch.push({ type: 'modified', doc: d.snap, oldIndex: pIdx.get(d.id), newIndex: i });
      });
      return { docs: docs, size: docs.length, empty: !docs.length, docChanges: function () { return ch; }, metadata: { fromCache: false, hasPendingWrites: false } };
    }
    return self;
  }

  function colRef(path) {
    var a = segs(path); if (a.length % 2 !== 1) throw new TypeError('une collection a un nombre impair de segments : ' + path);
    var q = makeQuery(path);
    q.path = path;
    q.doc = function (id) { return docRef(path + '/' + (id || rid())); };
    q.add = async function (data) { var r = docRef(path + '/' + rid()); await r.set(data); return r; };
    return q;
  }
  function docRef(path) {
    var a = segs(path); if (a.length % 2 !== 0) throw new TypeError('un document a un nombre pair de segments : ' + path);
    var id = a[a.length - 1], parent = a.slice(0, -1).join('/');
    async function write(data) {
      await ready;
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw err('invalid_argument', 'le document doit être un objet');
      var r = await sb.from('docs').upsert({ club: CLUB.id, path: path, parent: parent, doc_id: id, data: data, updated_at: new Date().toISOString(), updated_by: ME.id }, { onConflict: 'club,path' });
      if (r.error) throw err('invalid_argument', r.error.message);
      notify(path);
    }
    return {
      id: id, path: path,
      get: async function () { return cachedSnap(path, id, await fetchDoc(path)); },
      set: function (data) { return write(clone(data)); },
      update: async function (data) {
        var cur = await fetchDoc(path);
        if (cur === undefined) throw err('invalid_argument', 'document inexistant');
        return write(merge(cur, data));
      },
      delete: async function () {
        await ready;
        var r = await sb.from('docs').delete().eq('club', CLUB.id).eq('path', path);
        if (r.error) throw err('invalid_argument', r.error.message);
        notify(path);
      },
      acquire: async function (o) {
        var exp = new Date(Date.now() + Math.min(600000, Math.max(1000, (o && o.ttlMs) || 30000))).toISOString();
        if (o && o.data) { var cur = await fetchDoc(path); await write(merge(cur || {}, o.data)); }
        return { acquired: true, version: 1, expiresAt: exp, holder: o && o.holder };
      },
      onSnapshot: function (next, onErr) {
        ensureChannel();
        var live = true;
        var l = { kind: 'doc', key: path, run: async function () {
          try { var d = await fetchDoc(path); if (live) next(cachedSnap(path, id, d)); } catch (e) { console.warn('[vestiaire]', e); }
        } };
        listeners.add(l); l.run();
        return function () { live = false; listeners.delete(l); };
      },
      collection: function (sub) { return colRef(path + '/' + sub); }
    };
  }
  var DB = Object.freeze({ doc: docRef, collection: colRef });

  /* ---------- identité ---------- */
  var COLORS = ['#0a2a6e', '#3d6fe6', '#13874a', '#a8740a', '#c9362f', '#7b3fb8', '#0d7f8a', '#b8901f'];
  function color(id) { var h = 0; String(id || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) | 0; }); return COLORS[Math.abs(h) % COLORS.length]; }
  function avatar(name, id) {
    var ini = (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') || '?';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="' + color(id) + '"/><text x="32" y="41" font-family="sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">' + ini.replace(/[<>&]/g, '') + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var profCache = {};
  function prof(id, name) {
    return { id: id, name: name || '', avatarUrl: avatar(name, id), color: color(id), email: id === ME.id ? ME.email : null, isMe: id === ME.id, guest: false };
  }
  var USER = Object.freeze({
    isOwner: function () { return !!ME.owner; },
    isSuper: async function () { await ready; return !!ME.sup; },
    canEdit: function () { return !!ME.owner; },
    can: async function (n) { await ready; if (n === 'data.write') return true; if (n === 'files.write' || n === 'assets.write') return ME.owner; return false; },
    id: async function () { await ready; return ME.id; },
    me: async function () { await ready; return { id: ME.id, name: ME.name, avatarUrl: avatar(ME.name, ME.id), color: color(ME.id), email: ME.email, isOwner: ME.owner, canEdit: ME.owner }; },
    name: async function () { await ready; return ME.name; },
    avatarUrl: async function () { await ready; return avatar(ME.name, ME.id); },
    email: async function () { await ready; return ME.email; },
    profiles: async function (ids) {
      await ready;
      ids = [].concat(ids || []).filter(function (v, i, a) { return typeof v === 'string' && a.indexOf(v) === i; });
      var need = ids.filter(function (i) { return UUID.test(i) && !(i in profCache); });
      if (need.length) {
        var r = await sb.from('profiles').select('id,name').in('id', need);
        need.forEach(function (i) { profCache[i] = ''; });
        (r.data || []).forEach(function (p) { profCache[p.id] = p.name || ''; });
      }
      var out = {}; ids.forEach(function (i) { out[i] = prof(i, profCache[i] || ''); });
      return out;
    },
    search: async function (q) {
      await ready;
      var r = q ? await sb.from('profiles').select('id,name').ilike('name', '%' + q.replace(/[%_]/g, '') + '%').limit(8)
                : await sb.from('profiles').select('id,name').limit(8);
      return (r.data || []).filter(function (p) { return p.name; }).map(function (p) { profCache[p.id] = p.name; return prof(p.id, p.name); });
    }
  });

  /* ---------- fichiers ---------- */
  function blobUrl(id) { return SB_URL + '/storage/v1/object/public/' + BUCKET + '/' + id; }
  var ASSETS = Object.freeze({
    upload: async function (blob, opt) {
      await ready;
      if (!(blob instanceof Blob) || !blob.size) throw { code: 'invalid_request', message: 'fichier vide' };
      if (blob.size > 20 * 1024 * 1024) throw { code: 'too_large', message: 'fichier trop lourd (20 Mo max)' };
      var type = (opt && opt.type) || blob.type || 'application/octet-stream';
      var id = 'c' + String(CLUB.id).replace(/-/g, '').slice(0, 8) + '-' + rid() + rid().slice(0, 8);
      var r = await sb.storage.from(BUCKET).upload(id, blob, { contentType: type, upsert: false });
      if (r.error) throw { code: 'upstream_error', message: r.error.message };
      return { id: id, url: blobUrl(id), sizeBytes: blob.size, contentType: type };
    },
    list: async function () {
      await ready;
      var r = await sb.storage.from(BUCKET).list('', { limit: 1000 });
      var as = (r.data || []).filter(function (f) { return f.id; }).map(function (f) {
        return { id: f.name, url: blobUrl(f.name), contentType: (f.metadata && f.metadata.mimetype) || '', sizeBytes: (f.metadata && f.metadata.size) || 0, createdAt: f.created_at };
      });
      var bytes = as.reduce(function (s, a) { return s + a.sizeBytes; }, 0);
      return { assets: as, usage: { files: as.length, bytes: bytes, maxFiles: 5000, maxBytes: 1024 * 1024 * 1024 } };
    },
    delete: async function (ref) {
      await ready;
      var id = String(ref || '').split('/').pop();
      var r = await sb.storage.from(BUCKET).remove([id]);
      if (r.error) throw { code: 'upstream_error', message: r.error.message };
      return { deleted: !!(r.data && r.data.length) };
    }
  });
  function fixBlob(el) {
    ['src', 'href', 'poster'].forEach(function (a) {
      var v = el.getAttribute && el.getAttribute(a);
      if (v && v.indexOf('/_blob/') === 0) el.setAttribute(a, blobUrl(v.slice(7)));
    });
  }
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      if (m.type === 'attributes') fixBlob(m.target);
      m.addedNodes && m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { fixBlob(n); n.querySelectorAll && n.querySelectorAll('[src^="/_blob/"],[href^="/_blob/"],[poster^="/_blob/"]').forEach(fixBlob); } });
    });
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'href', 'poster'] });

  /* ---------- téléchargements ---------- */
  var DOWNLOADS = Object.freeze({
    save: async function (o) {
      var blob = o.data instanceof Blob ? o.data : new Blob([o.data]);
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = o.filename || 'fichier';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      return { status: 'saved' };
    }
  });

  var CLUBS = Object.freeze({
    list: async function () { await ready; var r = await sb.rpc('vs_clubs_list'); if (r.error) throw err('upstream_error', r.error.message); return (r.data || []).map(function (c) { c.current = CLUB && c.id === CLUB.id; return c; }); },
    create: async function (d) { await ready; var r = await sb.rpc('vs_club_create', { p_nom: d.nom, p_slug: d.slug, p_admin: d.admin, p_plan: d.plan }); if (r.error) throw err('invalid_argument', /duplicate|unique/i.test(r.error.message) ? 'Cette adresse est déjà prise.' : r.error.message); return { id: r.data }; },
    setPack: async function (id, pack, formule) { await ready; var r = await sb.rpc('vs_club_pack', { p_id: id, p_pack: pack, p_formule: formule || '' }); if (r.error) throw err('upstream_error', /function|does not exist/i.test(r.error.message) ? 'Script « modules par club » pas encore passé dans Supabase.' : r.error.message); return true; },
    requests: async function () { await ready; var r = await sb.rpc('vs_club_requests'); if (r.error) throw err('upstream_error', /function|does not exist/i.test(r.error.message) ? 'Script « demandes de clubs » pas encore passé dans Supabase.' : r.error.message); return r.data || []; },
    accept: async function (id, slug, plan, pack, formule) { await ready; var r = await sb.rpc('vs_club_request_accept', { p_id: id, p_slug: slug, p_plan: plan, p_pack: pack, p_formule: formule || '' }); if (r.error) throw err('invalid_argument', r.error.message); return r.data; },
    refuse: async function (id, motif) { await ready; var r = await sb.rpc('vs_club_request_refuse', { p_id: id, p_motif: motif || '' }); if (r.error) throw err('upstream_error', r.error.message); return true; },
    setTest: async function (list) { await ready; var r = await sb.rpc('vs_app_set', { p_k: 'mods_test', p_v: list }); if (r.error) throw err('upstream_error', /function|does not exist/i.test(r.error.message) ? 'Script « demandes de clubs » pas encore passé dans Supabase.' : r.error.message); window.vsModsTest = list; return true; },
    setPlan: async function (id, plan) { await ready; var r = await sb.rpc('vs_club_plan', { p_id: id, p_plan: plan }); if (r.error) throw err('upstream_error', r.error.message); return true; },
    open: async function (slug) { location.href = '/' + encodeURIComponent(slug); }
  });
  var CAPS = { db: DB, user: USER, assets: ASSETS, downloads: DOWNLOADS, clubs: CLUBS };
  window.claude = Object.freeze({
    use: function (name) {
      if (!(name in CAPS)) return Promise.resolve(null);
      return ready.then(function () { return CAPS[name]; }, function () { return null; });
    }
  });
  /* ===== Notifications push (commun SFL / MVS) ===== */
  window.vsPush = {
    fn: SB_URL + '/functions/v1/vs-push',
    club: function () { return (typeof CLUB !== 'undefined' && CLUB) ? CLUB.id : null; },
    key: async function () { var r = await fetch(this.fn + '?key=1'); var j = await r.json(); return j.key; },
    save: async function (sub, prefs) {
      await ready; if (!ME.id) throw new Error('non connecté');
      var j = sub.toJSON();
      var r = await sb.rpc('vs_push_save', { p_club: this.club(), p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_prefs: prefs || {}, p_ua: navigator.userAgent }); if (r.error) throw r.error; return true;
    },
    prefs: async function (endpoint, prefs) { var r = await sb.from('push_subs').update({ prefs: prefs, updated_at: new Date().toISOString() }).eq('endpoint', endpoint); if (r.error) throw r.error; },
    get: async function (endpoint) { var r = await sb.from('push_subs').select('prefs').eq('endpoint', endpoint).maybeSingle(); return r.data || null; },
    remove: async function (endpoint) { await sb.from('push_subs').delete().eq('endpoint', endpoint); },
    test: async function (endpoint) { var r = await fetch(this.fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ test: true, endpoint: endpoint }) }); return r.json(); }
  };
  window.vestiaireStandalone = true;
})();
