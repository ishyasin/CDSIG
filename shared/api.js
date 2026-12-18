// Signatory Manager by ED&G™ — shared client code

const APP_VERSION = '1.4.0';

const SUPABASE_URL = 'https://cphiajzdvmykuiphguib.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_DfnjpPZpXhnneeQ4E9H2tQ_iCDxSX32';

// Must match LOGIN_EMAIL_DOMAIN in the Edge Functions. Accounts are
// identified by User ID; this domain only forms the internal sign-in email.
const LOGIN_EMAIL_DOMAIN = 'users.edandg.com';
const SUPPORT_EMAIL = 'support@edandg.com';
const KEEP_YEARS = 2;

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storage: window.sessionStorage },
});

const ROLE_LABEL = {
  developer: 'Developer', governance: 'Pharmacy Governance', dispensary_manager: 'Dispensary Manager',
  dispensary_readonly: 'Dispensary (read only)', ward_manager: 'Ward Manager',
};

// ── Small helpers ───────────────────────────────────────────────────────────
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
const esc = escapeHtml;
function $(id) { return document.getElementById(id); }
function fmtDate(d) { return d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
function fmtDateTime(d) { return d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; }
// "2 months 16 days" between two dates.
function spanText(fromIso, toDate = new Date()) {
  const a = new Date(fromIso), b = new Date(toDate);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months--;
  const anchor = new Date(a); anchor.setMonth(anchor.getMonth() + months);
  const days = Math.max(0, Math.round((b - anchor) / 86400000));
  const parts = [];
  if (months > 0) parts.push(`${months} month${months === 1 ? '' : 's'}`);
  if (days > 0 || !parts.length) parts.push(`${days} day${days === 1 ? '' : 's'}`);
  return parts.join(' ');
}
function reviewPill(w) {
  if (w.state === 'never') return '<span class="pill pill-red">No review on record</span>';
  if (w.state === 'overdue') return `<span class="pill pill-red">Overdue by ${esc(spanText(w.nextDue))}</span>`;
  if (w.state === 'due') return `<span class="pill pill-amber">Due in ${Math.max(1, -w.daysOver)} day${-w.daysOver === 1 ? '' : 's'}</span>`;
  return '<span class="pill pill-green">In date</span>';
}
function statusPill(r) {
  if (r.trustSuspended) return '<span class="pill pill-red">Not authorised to order CDs</span>';
  if (r.status === 'verified') return r.flaggedLeft
    ? '<span class="pill pill-green">Authorised</span> <span class="pill pill-amber">Flagged as left · with pharmacy</span>'
    : '<span class="pill pill-green">Authorised</span>';
  if (r.status === 'pending') return '<span class="pill pill-teal">Awaiting pharmacy</span>';
  if (r.status === 'invited') return '<span class="pill pill-navy">Link sent · not completed</span>';
  if (r.status === 'suspended') return '<span class="pill pill-red">Not authorised (suspended on this ward)</span>';
  return `<span class="pill pill-navy">${esc(r.status)}</span>`;
}
function sigImg(src, name, cls = 'sig-img') {
  return src ? `<img class="${cls}" src="${esc(src)}" alt="Signature of ${esc(name || 'signatory')}">` : '<span class="faint">No signature yet</span>';
}
function showAlert(el, message, type = 'error') {
  const box = typeof el === 'string' ? $(el) : el;
  if (!box) return;
  box.innerHTML = message ? `<div class="alert alert-${type}" role="${type === 'error' ? 'alert' : 'status'}">${escapeHtml(message)}</div>` : '';
}
function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.textContent; btn.textContent = label || 'Working…'; btn.disabled = true; }
  else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
}
let toastTimer = 0;
function toast(msg) {
  let t = $('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200);
}

// ── Edge Function calls ─────────────────────────────────────────────────────
async function callFn(fn, body, { auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY };
  if (auth) {
    const { data } = await sb.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) throw new Error('Your session has expired. Please sign in again.');
    headers.Authorization = `Bearer ${token}`;
  } else {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  let out = {};
  try { out = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    if (res.status === 401 && auth) { await sb.auth.signOut(); location.href = 'index.html'; }
    throw new Error(out.error || 'Something went wrong. Please try again.');
  }
  return out;
}
// The developer names the trust it is working for on every request.
const DEV_TRUST_KEY = 'cdsm_dev_trust';
function devTrustId() { try { return sessionStorage.getItem(DEV_TRUST_KEY) || ''; } catch { return ''; } }
const api = (action, body = {}) => callFn('app', { action, ...(devTrustId() ? { trustId: devTrustId() } : {}), ...body });
const publicApi = (action, body = {}) => callFn('public', { action, ...body }, { auth: false });

// ── Sign-in ─────────────────────────────────────────────────────────────────
function loginEmailFor(userId) { return `${String(userId).trim().toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`; }

async function signIn(userId, passcode) {
  const { error } = await sb.auth.signInWithPassword({ email: loginEmailFor(userId), password: passcode });
  if (error) {
    if (/banned/i.test(error.message)) throw new Error('This account is suspended. Contact pharmacy governance.');
    throw new Error('User ID or passcode not recognised.');
  }
  const me = await loadMe();
  if (!me) { await sb.auth.signOut(); throw new Error('This account is not set up. Contact pharmacy governance.'); }
  if (!me.active) { await sb.auth.signOut(); throw new Error('This account is suspended. Contact pharmacy governance.'); }
  if (me.role !== 'developer') {
    if (!me.emailVerified) {
      await sb.auth.signOut();
      const err = new Error('Verify your email before signing in. Check your inbox for the link we sent when you signed up.');
      err.unverified = true;
      throw err;
    }
    if (!me.approved) { await sb.auth.signOut(); throw new Error('Your account is waiting for pharmacy governance to check your name and Professional Registration Number. You can sign in once they have.'); }
    if (!me.trust || !me.trust.active) { await sb.auth.signOut(); throw new Error('Your trust is not active at the moment. Contact pharmacy governance.'); }
  }
  return me;
}

async function loadMe() {
  const { data, error } = await sb.rpc('get_my_context');
  if (error || !data) return null;
  data.fullName = `${data.firstName} ${data.lastName}`.trim();
  return data;
}

async function signOut() {
  await sb.auth.signOut();
  location.href = 'index.html';
}

function landingPage(me) {
  if (me.role === 'developer') return 'developer.html';
  if (me.role === 'ward_manager') return 'ward.html';
  return 'pharmacy.html';
}

// Guards a page: anyone not signed in, or with the wrong role, goes back to
// the sign-in page or to their own page.
async function requirePage(roles) {
  const allowed = Array.isArray(roles) ? roles : [roles];
  const { data } = await sb.auth.getSession();
  if (!data?.session) { location.replace('index.html'); return new Promise(() => {}); }
  const me = await loadMe();
  if (!me || !me.active || (me.role !== 'developer' && (!me.trust || !me.trust.active || !me.emailVerified || !me.approved))) {
    await sb.auth.signOut();
    location.replace('index.html');
    return new Promise(() => {});
  }
  if (!allowed.includes(me.role)) { location.replace(landingPage(me)); return new Promise(() => {}); }
  renderChrome(me);
  if (me.mustResetPassword) openPasscodeChange(me, true);
  return me;
}

// Developer bar: pick which trust the pharmacy screens are showing.
async function mountDevBar(me, onChange) {
  const bar = document.createElement('div');
  bar.className = 'devbar';
  bar.innerHTML = `<div class="inner"><strong>Developer</strong>
    <label>Viewing as Pharmacy Governance for <select id="devTrust" aria-label="Trust to view"><option value="">Loading trusts…</option></select></label>
    <a href="developer.html">Back to Developer panel</a></div>`;
  (document.querySelector('.topbar') || document.body.firstElementChild).after(bar);
  const sel = $('devTrust');
  let trusts = [];
  try { ({ trusts } = await callFn('app', { action: 'dev-trusts' })); } catch { sel.innerHTML = '<option value="">Could not load trusts</option>'; return; }
  if (!trusts.length) { sel.innerHTML = '<option value="">No trusts yet: add one in the Developer panel</option>'; return; }
  let chosen = devTrustId();
  if (!trusts.some((t) => t.id === chosen)) chosen = trusts[0].id;
  sel.innerHTML = trusts.map((t) => `<option value="${t.id}" ${t.id === chosen ? 'selected' : ''}>${esc(t.name)}${t.active ? '' : ' (suspended)'}</option>`).join('');
  const apply = () => {
    const t = trusts.find((x) => x.id === sel.value);
    try { sessionStorage.setItem(DEV_TRUST_KEY, t.id); } catch { /* storage unavailable */ }
    me.trust = { id: t.id, name: t.name, active: t.active, reviewMonths: t.review_months };
    onChange(me.trust);
  };
  sel.addEventListener('change', apply);
  apply();
}

// ── Page chrome ─────────────────────────────────────────────────────────────
const MARK = '<span class="edg-mark" aria-hidden="true">ED<i>&amp;</i>G<sup>™</sup></span>';
function initials(me) { return `${(me.firstName || '?')[0] || ''}${(me.lastName || '')[0] || ''}`.toUpperCase(); }

function renderChrome(me) {
  const top = document.querySelector('[data-topbar]');
  if (top) {
    top.innerHTML = `<div class="inner">
      <a class="brand" href="${landingPage(me)}">${MARK}<span class="brand-text"><span class="brand-name">Signatory Manager</span><span class="brand-sub">by ED&amp;G™</span></span></a>
      <div class="topbar-right">
        ${me.trust && me.role !== 'developer' ? `<span class="topbar-trust">${esc(me.trust.name)}</span>` : ''}
        <span class="topbar-user"><span class="avatar" aria-hidden="true">${esc(initials(me))}</span><span>${esc(me.fullName)}<small>${esc(ROLE_LABEL[me.role] || '')}</small></span></span>
        <button type="button" class="link-light" id="passBtn">Change passcode</button>
        <button type="button" class="link-light" id="signOutBtn">Sign out</button>
      </div></div>`;
    $('signOutBtn').addEventListener('click', signOut);
    $('passBtn').addEventListener('click', () => openPasscodeChange(me));
  }
  renderFooter();
}

function renderFooter() {
  const foot = document.querySelector('[data-footer]');
  if (foot) {
    foot.innerHTML = `<span>Signatory Manager by ED&amp;G™ · Evolve Digital and Governance · v${APP_VERSION}</span>
      <span><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></span>`;
  }
}

// ── Changing your own passcode ──────────────────────────────────────────────
// forced: after governance or the developer has set a temporary passcode, the
// person must choose their own before carrying on, so there is no Cancel.
function openPasscodeChange(me, forced = false) {
  if (document.getElementById('pcForm')) return;
  const wrap = document.createElement('div');
  wrap.className = 'modal-overlay open';
  wrap.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="pcTitle">
      <h2 id="pcTitle">${forced ? 'Choose a new passcode' : 'Change your passcode'}</h2>
      <p class="muted">${forced ? 'Your passcode was set for you. Choose your own to carry on.' : 'Enter your current passcode, then choose a new one.'}</p>
      <div id="pcAlert"></div>
      <form id="pcForm" class="stack" novalidate>
        ${forced ? '' : '<label class="field">Current passcode<input type="password" id="pc0" maxlength="72" autocomplete="current-password"></label>'}
        <label class="field">New passcode<input type="password" id="pc1" minlength="8" maxlength="72" autocomplete="new-password"><span class="hint-text">At least 8 characters.</span></label>
        <label class="field">Confirm new passcode<input type="password" id="pc2" minlength="8" maxlength="72" autocomplete="new-password"></label>
        <div class="row-btns">${forced ? '' : '<button type="button" class="btn btn-secondary" id="pcCancel">Cancel</button>'}<button class="btn btn-primary" type="submit" id="pcSave">Save passcode</button></div>
      </form>
    </div>`;
  document.body.appendChild(wrap);
  (wrap.querySelector('#pc0') || wrap.querySelector('#pc1')).focus();
  wrap.querySelector('#pcCancel')?.addEventListener('click', () => wrap.remove());
  $('pcForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const a = $('pc1').value, b = $('pc2').value;
    if (!forced && !$('pc0').value) return showAlert('pcAlert', 'Enter your current passcode.');
    if (a.length < 8) return showAlert('pcAlert', 'New passcode must be at least 8 characters.');
    if (a !== b) return showAlert('pcAlert', "The new passcodes don't match.");
    if (!forced && a === $('pc0').value) return showAlert('pcAlert', 'Choose a passcode different from your current one.');
    setBusy($('pcSave'), true, 'Saving…');
    try {
      if (!forced) {
        // Checks the current passcode by signing in again with it.
        const { error } = await sb.auth.signInWithPassword({ email: loginEmailFor(me.userId), password: $('pc0').value });
        if (error) throw new Error('Your current passcode is not right.');
      }
      const { error } = await sb.auth.updateUser({ password: a });
      if (error) throw new Error(/different|same/i.test(error.message) ? 'Choose a passcode different from your current one.' : 'Could not save the passcode. Try a different one.');
      if (forced) await sb.rpc('clear_must_reset');
      wrap.remove();
      toast('Passcode changed');
    } catch (err) {
      showAlert('pcAlert', err.message);
      setBusy($('pcSave'), false);
    }
  });
}

// ── Dialogs ─────────────────────────────────────────────────────────────────
// Opens a modal. fields: [{ id, label, type, required, value, options, hint }].
// Resolves with the values, or null if cancelled.
function dialog({ title, intro = '', fields = [], confirm = 'Confirm', danger = false, html = '', cancel = 'Cancel' }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-overlay open';
    const fieldHtml = fields.map((f) => {
      if (f.type === 'checkbox') return `<label class="check"><input type="checkbox" id="dlg_${f.id}" ${f.value ? 'checked' : ''}><span>${f.label}</span></label>`;
      if (f.type === 'select') return `<label class="field">${esc(f.label)}<select id="dlg_${f.id}">${f.options.map((o) => `<option value="${esc(o.value)}" ${o.value === f.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
      if (f.type === 'checks') return `<fieldset class="checks"><legend>${esc(f.label)}</legend>${f.options.map((o) => `<label class="check"><input type="checkbox" name="dlg_${f.id}" value="${esc(o.value)}" ${(f.value || []).includes(o.value) ? 'checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}<p class="small faint" data-none="${f.id}" hidden>No wards at this site.</p></fieldset>`;
      if (f.type === 'textarea') return `<label class="field">${esc(f.label)}<textarea id="dlg_${f.id}" rows="3" maxlength="200">${esc(f.value || '')}</textarea></label>`;
      return `<label class="field">${esc(f.label)}<input id="dlg_${f.id}" type="${f.type || 'text'}" value="${esc(f.value || '')}" ${f.autocomplete ? `autocomplete="${f.autocomplete}"` : ''}>${f.hint ? `<span class="hint-text">${esc(f.hint)}</span>` : ''}</label>`;
    }).join('');
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="dlgTitle">
      <h2 id="dlgTitle">${esc(title)}</h2>${intro ? `<p class="muted">${intro}</p>` : ''}${html}
      <div id="dlgAlert"></div>
      <form id="dlgForm" class="stack" novalidate>${fieldHtml}
        <div class="row-btns">${cancel ? `<button type="button" class="btn btn-secondary" id="dlgCancel">${esc(cancel)}</button>` : ''}<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(confirm)}</button></div>
      </form></div>`;
    document.body.appendChild(wrap);
    // Closes only with its own buttons: clicking outside or pressing Escape does nothing.
    const close = (v) => { wrap.remove(); resolve(v); };
    wrap.querySelector('#dlgCancel')?.addEventListener('click', () => close(null));
    // A field with filters: '<id>' narrows another field's options to those whose group matches its value
    // (e.g. pick a site, then see only that site's wards). Ticks on hidden options are kept.
    for (const f of fields.filter((x) => x.filters)) {
      const src = $(`dlg_${f.id}`), target = fields.find((x) => x.id === f.filters);
      const apply = () => {
        const g = src.value;
        if (target.type === 'select') {
          const sel = $(`dlg_${target.id}`), keep = sel.value;
          const opts = target.options.filter((o) => o.group === g);
          sel.innerHTML = opts.length ? opts.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('') : '<option value="">No wards at this site</option>';
          if (opts.some((o) => o.value === keep)) sel.value = keep;
        } else {
          let shown = 0;
          wrap.querySelectorAll(`input[name=dlg_${target.id}]`).forEach((inp) => {
            const o = target.options.find((x) => x.value === inp.value);
            const on = o.group === g; inp.closest('label').hidden = !on; if (on) shown++;
          });
          const none = wrap.querySelector(`[data-none="${target.id}"]`);
          if (none) none.hidden = shown > 0;
        }
      };
      src.addEventListener('change', apply);
      apply();
    }
    (wrap.querySelector('input,select,textarea,button[type=submit]')).focus();
    wrap.querySelector('#dlgForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const out = {};
      for (const f of fields) {
        if (f.type === 'checkbox') out[f.id] = $(`dlg_${f.id}`).checked;
        else if (f.type === 'checks') out[f.id] = [...wrap.querySelectorAll(`input[name=dlg_${f.id}]:checked`)].map((x) => x.value);
        else out[f.id] = $(`dlg_${f.id}`).value.trim();
        if (f.required && (out[f.id] === '' || out[f.id] === false || (Array.isArray(out[f.id]) && !out[f.id].length))) {
          showAlert('dlgAlert', f.requiredMsg || `${f.label.replace(/<[^>]+>/g, '')} is required.`);
          return;
        }
      }
      close(out);
    });
  });
}

// Runs an action with a busy button, shows errors in a toast or alert box.
async function run(btn, fn, okMsg) {
  setBusy(btn, true);
  try { await fn(); if (okMsg) toast(okMsg); return true; }
  catch (err) { toast(err.message); return false; }
  finally { setBusy(btn, false); }
}

// ── Touch signature pad ─────────────────────────────────────────────────────
function SigPad(canvas, box, onChange = () => {}) {
  const ctx = canvas.getContext('2d');
  let drawing = false, inked = false, last = null;
  function size() {
    const r = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const keep = inked ? canvas.toDataURL() : null;
    canvas.width = Math.round(r.width * ratio); canvas.height = Math.round(r.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0f1b33';
    if (keep) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, r.width, r.height); img.src = keep; }
  }
  const pt = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  // Stop the phone treating a press on the pad as text selection, copy or a long-press menu.
  const block = (e) => e.preventDefault();
  ['touchstart', 'touchmove', 'touchend'].forEach((ev) => canvas.addEventListener(ev, block, { passive: false }));
  ['contextmenu', 'selectstart', 'dragstart'].forEach((ev) => box.addEventListener(ev, block));
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault(); canvas.setPointerCapture(e.pointerId); drawing = true; last = pt(e);
    document.body.classList.add('signing');
    window.getSelection?.()?.removeAllRanges();
    ctx.beginPath(); ctx.arc(last.x, last.y, 1.2, 0, Math.PI * 2); ctx.fillStyle = '#0f1b33'; ctx.fill();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = pt(e);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p;
    if (!inked) { inked = true; box.classList.add('inked'); onChange(); }
  });
  const end = () => { drawing = false; document.body.classList.remove('signing'); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  window.addEventListener('resize', size);
  size();
  return {
    get inked() { return inked; },
    clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); inked = false; box.classList.remove('inked'); onChange(); },
    // Exported at screen size on white, to keep the stored image small.
    png() {
      const r = canvas.getBoundingClientRect();
      const out = document.createElement('canvas');
      out.width = Math.round(r.width); out.height = Math.round(r.height);
      const o = out.getContext('2d');
      o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
      o.drawImage(canvas, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    },
  };
}
