// Profil, awatar i status synchronizacji (panel boczny + okno profilu).
import { esc } from '../core/utils.js';

function displayName(ctx) { const p = ctx.data().profile; const u = ctx.store.cloud.user; return p.name || (u && u.name) || 'Mój profil'; }
function avatarHTML(ctx, cls = '') {
  const a = ctx.data().profile.avatar;
  if (a) return `<img class="avatar ${cls}" src="${esc(a)}" alt="">`;
  return `<span class="avatar ${cls} initial" aria-hidden="true">${esc((displayName(ctx)[0] || '♡').toUpperCase())}</span>`;
}
export function syncLine(cloud, online = true) {
  if (!online) return '<span class="dot"></span>Offline — zapis lokalny';
  if (!cloud.enabled) return '<span class="dot"></span>Zapis w tej przeglądarce';
  if (cloud.status === 'connecting') return '<span class="dot"></span>Łączenie…';
  if (cloud.status === 'error' && !cloud.user) return '<span class="dot err"></span>Brak połączenia';
  if (!cloud.user) return '<span class="dot"></span>Niezalogowana';
  if (cloud.status === 'error') return '<span class="dot err"></span>Błąd synchronizacji';
  return `<span class="dot ok"></span>${cloud.status === 'saving' ? 'Zapisywanie…' : 'Zsynchronizowano'}`;
}

export function renderMe(ctx) {
  const c = ctx.store.cloud; const online = ctx.win.navigator.onLine !== false;
  ctx.$('#me').innerHTML = `<button class="me-card" data-act="profile" aria-label="Profil">${avatarHTML(ctx)}
      <span class="me-txt"><b>${esc(displayName(ctx))}</b><small>${syncLine(c, online)}</small></span></button>
    ${c.enabled && !c.user && c.status !== 'connecting' && c.status !== 'error' ? '<button class="btn primary small full" data-act="login">Zaloguj przez Google</button>' : ''}`;
  ctx.$('#mtop-avatar').innerHTML = avatarHTML(ctx, 'sm');
  ctx.$('#foot-note').innerHTML = c.error ? `<span style="color:var(--red)">${esc(c.error)}</span>`
    : (!c.enabled ? 'Dane zapisują się tylko w tej przeglądarce. Włącz synchronizację Firebase, żeby mieć je na wszystkich urządzeniach.' : '');
}

function openProfile(ctx) {
  const c = ctx.store.cloud; const p = ctx.data().profile; const online = ctx.win.navigator.onLine !== false;
  ctx.modal(`<div class="card-title">Profil</div><div class="card-body profile">
    <div class="pf-top">${avatarHTML(ctx, 'lg')}
      <div class="pf-actions">
        <button class="btn primary" data-act="avatar-pick">${p.avatar ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'}</button>
        ${p.avatar ? '<button class="btn ghost" data-act="avatar-remove">Usuń zdjęcie</button>' : ''}
        ${c.user && c.user.photo && p.avatar !== c.user.photo ? '<button class="btn ghost" data-act="avatar-google">Użyj zdjęcia z Google</button>' : ''}
        <span class="muted">Zdjęcie zostaje w Twoich danych (przeglądarka / Twoja baza Firebase) — nie trafia na GitHuba.</span>
      </div></div>
    <label class="field">Imię<input class="inp" id="pf-name" maxlength="40" value="${esc(p.name || '')}" placeholder="${esc((c.user && c.user.name) || 'np. Kasia')}"></label>
    <div class="pf-sync"><div><b>Synchronizacja</b><div class="muted">${syncLine(c, online)}${c.user ? ' · ' + esc(c.user.email) : ''}</div></div>
      ${!c.enabled ? '<span class="muted">Wyłączona — uzupełnij js/firebase-config.js</span>'
        : c.user ? '<button class="btn ghost" data-act="logout">Wyloguj</button>' : '<button class="btn primary" data-act="login">Zaloguj przez Google</button>'}</div>
    <div class="row-between"><span></span><div style="display:flex;gap:8px"><button class="btn ghost" data-act="close-modal">Zamknij</button><button class="btn primary" data-act="profile-save">Zapisz</button></div></div>
  </div>`);
}

const keepName = (ctx) => { const n = ctx.$('#pf-name'); if (n) ctx.data().profile.name = n.value.trim().slice(0, 40); };

/** Zdjęcie: przycinamy do kwadratu 256×256 i zapisujemy jako JPEG (ok. 15–30 kB). */
export function bindAvatarInput(ctx) {
  const input = ctx.$('#avatar-input'); if (!input) return;
  input.addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const { win } = ctx; const url = win.URL.createObjectURL(f); const img = new win.Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight); const c = win.document.createElement('canvas'); c.width = c.height = 256;
      c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 3, s, s, 0, 0, 256, 256);
      win.URL.revokeObjectURL(url);
      keepName(ctx);
      ctx.data().profile.avatar = c.toDataURL('image/jpeg', 0.85); ctx.save(); renderMe(ctx); openProfile(ctx); ctx.toast('Zapisano zdjęcie');
    };
    img.onerror = () => { win.URL.revokeObjectURL(url); ctx.toast('Nie udało się wczytać zdjęcia — spróbuj JPG lub PNG'); };
    img.src = url;
  });
}

export default {
  id: 'profile',
  actions: {
    profile(ctx) { ctx.toggleMore(false); openProfile(ctx); },
    'avatar-pick'(ctx) { ctx.$('#avatar-input').click(); },
    'avatar-remove'(ctx) { keepName(ctx); ctx.data().profile.avatar = ''; ctx.save(); renderMe(ctx); openProfile(ctx); },
    'avatar-google'(ctx) {
      const u = ctx.store.cloud.user; if (!u || !u.photo) return;
      keepName(ctx); ctx.data().profile.avatar = u.photo; ctx.save(); renderMe(ctx); openProfile(ctx);
    },
    'profile-save'(ctx) { keepName(ctx); ctx.save(); renderMe(ctx); ctx.closeModal(); ctx.toast('Zapisano profil'); },
    login(ctx) { ctx.store.signIn(); },
    logout(ctx) { ctx.store.signOut(); }
  }
};
