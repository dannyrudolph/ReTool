// Shared frontend utilities.

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  if (isNaN(d.getTime())) return iso;
  const now = new Date();
  const diff = (now - d) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return d.toLocaleDateString();
}

async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function showNotice(target, type, html) {
  target.innerHTML = `<div class="notice ${type}">${html}</div>`;
}

// Remember the user's email locally so we don't pester them on every visit.
const Identity = {
  get email() { return localStorage.getItem('retool_email') || ''; },
  set email(v) { localStorage.setItem('retool_email', v || ''); },
  get shopName() { return localStorage.getItem('retool_shop_name') || ''; },
  set shopName(v) { localStorage.setItem('retool_shop_name', v || ''); },
};

function qs(name) {
  const u = new URL(window.location.href);
  return u.searchParams.get(name);
}
