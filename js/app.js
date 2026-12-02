/* Standalone Runtime Shim (siir-antolojisi) — zero-backend, zero-login, localStorage-only via VibeRuntime */
window.__VIBE_STANDALONE__ = true;
window.__VIBE_APP_ID__ = "siir-antolojisi";
if (typeof window.isLoggedIn !== 'function') window.isLoggedIn = function () { return false; };
if (typeof window.getCurrentUser !== 'function') window.getCurrentUser = function () { return null; };
if (typeof window.syncAppUserData !== 'function') window.syncAppUserData = async function () { return null; };
if (typeof window.saveAppUserData !== 'function') window.saveAppUserData = async function (aid, k, v) {
  return window.VibeRuntime ? window.VibeRuntime.storage.set(aid, k, v) : false;
};

// Güvenli panoya kopyalama (HTTPS/HTTP hibrit)
function safeCopyToClipboard(text, msg) {
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => {
      showToast('' + (msg || 'Panoya kopyalandı!'));
    }).catch(() => fallbackExecCopy(text, msg));
  } else {
    fallbackExecCopy(text, msg);
  }
}

function fallbackExecCopy(text, msg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('' + (msg || 'Panoya kopyalandı!'));
  } catch(e) {
    showToast('Kopyalama başarısız');
  }
  document.body.removeChild(ta);
}

// Toast bildirimi
function showToast(msg) {
  let toast = document.getElementById('siir-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'siir-toast';
    toast.className = 'fixed bottom-6 right-6 py-2.5 px-4 rounded-xl bg-mistral-ink text-white font-semibold text-xs shadow-2xl transition z-50';
    document.body.appendChild(toast);
  }
  toast.innerText = msg;
  toast.style.display = 'block';
  setTimeout(() => { toast.style.display = 'none'; }, 3000);
}

let currentPoemData = null;
let currentAuthorPoems = []; // İndeks-tabanlı güvenli bağlama için

// Yükleme göstergesi orijinal içerik
const LOADING_HTML = '<div class="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-mistral-cream text-mistral-ink border border-mistral-beige-deep text-xs font-semibold"><span>Dizeler antolojiden derleniyor...</span></div>';

// ===== PoetryDB doğrudan API (CORS-open, backend proxy yok) =====
async function loadRandomPoem() {
  const loading = document.getElementById('poem-loading');
  const card = document.getElementById('poem-content-card');
  const authorBox = document.getElementById('author-poems-container');

  loading.innerHTML = LOADING_HTML;
  loading.classList.remove('hidden');
  card.classList.add('hidden');
  authorBox.classList.add('hidden');

  try {
    const res = await fetch('https://poetrydb.org/random/1');
    if (!res.ok) throw new Error('PoetryDB yanıt vermedi (HTTP ' + res.status + ')');
    const data = await res.json();
    const poem = (data && data[0]) || {};

    currentPoemData = {
      title: poem.title || 'İsimsiz Şiir',
      author: poem.author || 'Anonim',
      lines: poem.lines || [],
      linecount: poem.linecount || (poem.lines ? poem.lines.length : 0)
    };
    renderPoem(currentPoemData);
  } catch(err) {
    console.error('loadRandomPoem error:', err);
    loading.innerHTML = '<span class="text-rose-500 font-medium text-sm">Şiir yüklenemedi: ' + err.message + '</span>';
  }
}

async function searchAuthorPoems() {
  const author = (document.getElementById('search-author').value || '').trim();
  if (!author) return;

  const loading = document.getElementById('poem-loading');
  const card = document.getElementById('poem-content-card');
  const authorBox = document.getElementById('author-poems-container');

  loading.innerHTML = LOADING_HTML;
  loading.classList.remove('hidden');
  card.classList.add('hidden');
  authorBox.classList.add('hidden');

  try {
    // PoetryDB author endpoint (CORS-open)
    const res = await fetch('https://poetrydb.org/author/' + encodeURIComponent(author));
    if (!res.ok) throw new Error('Şair şiirleri bulunamadı (HTTP ' + res.status + ')');
    const data = await res.json();

    // PoetryDB bulunamadığında {status: 404, reason: ...} döner
    if (data && data.status === 404) {
      loading.innerHTML = '<span class="text-mistral-stone font-medium text-sm">Bu şaire ait şiir bulunamadı.</span>';
      return;
    }

    const poems = (Array.isArray(data) ? data : []).slice(0, 15);
    if (poems.length === 0) {
      loading.innerHTML = '<span class="text-mistral-stone font-medium text-sm">Bu şaire ait şiir bulunamadı.</span>';
      return;
    }

    // İndeks-tabanlı dizi (apostroflu başlıklar HTML kıramaz)
    currentAuthorPoems = poems.map(p => ({
      title: p.title || 'İsimsiz Şiir',
      author: p.author || author,
      lines: p.lines || [],
      linecount: p.linecount || (p.lines ? p.lines.length : 0)
    }));

    // İlk şiiri ana ekranda aç
    renderPoem(currentAuthorPoems[0]);

    // Diğerlerini listele
    if (currentAuthorPoems.length > 1) {
      const grid = document.getElementById('author-poems-grid');
      grid.innerHTML = currentAuthorPoems.slice(1).map((p, idx) => `
        <div onclick="renderPoemByIdx(${idx + 1})" class="p-4 rounded-xl bg-white border border-mistral-hairline hover:border-mistral-orange/40 hover:shadow-sm cursor-pointer transition flex flex-col justify-between group">
          <div>
            <h4 class="font-bold text-sm font-editorial text-mistral-ink group-hover:text-mistral-orange transition truncate mb-1">${p.title}</h4>
            <span class="text-xs font-semibold text-mistral-slate block mb-2">${p.author}</span>
          </div>
          <div class="pt-2 border-t border-mistral-hairline flex items-center justify-between text-[11px] text-mistral-stone font-mono">
            <span>${p.linecount || '-'} dize</span>
            <span class="text-mistral-orange font-bold font-sans">Oku &rarr;</span>
          </div>
        </div>
      `).join('');
      authorBox.classList.remove('hidden');
    }
  } catch(err) {
    console.error('searchAuthorPoems error:', err);
    loading.innerHTML = '<span class="text-rose-500 font-medium text-sm">Şair sorgulanamadı: ' + err.message + '</span>';
  }
}

function quickAuthor(author) {
  document.getElementById('search-author').value = author;
  searchAuthorPoems();
}

function renderPoemByIdx(idx) {
  const p = currentAuthorPoems[idx];
  if (p) renderPoem(p);
}

function renderPoem(p) {
  currentPoemData = p;
  const loading = document.getElementById('poem-loading');
  const card = document.getElementById('poem-content-card');

  loading.classList.add('hidden');
  card.classList.remove('hidden');

  document.getElementById('poem-title').innerText = p.title;
  document.getElementById('poem-author').innerText = '' + p.author;
  document.getElementById('poem-lines-count').innerText = (p.linecount || p.lines.length || 0) + ' Dize';

  const linesBox = document.getElementById('poem-lines');
  const lines = p.lines || [];
  linesBox.innerHTML = lines.map(line => {
    if (line.trim() === '') return '<div class="h-4"></div>';
    return '<p class="leading-relaxed">' + escapeHtml(line) + '</p>';
  }).join('');

  window.scrollTo({ top: 120, behavior: 'smooth' });
}

// XSS güvenli HTML kaçışı (şiir satırları için)
function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function copyPoemText() {
  if (!currentPoemData) return;
  const txt = currentPoemData.title + ' - ' + currentPoemData.author + '\n\n' + (currentPoemData.lines || []).join('\n');
  safeCopyToClipboard(txt, 'Şiir panoya kopyalandı!');
}

// ===== ŞİİR ANTOLOJİM (Veritabanı Senkronizasyonu - user_app_data) =====
const APP_ID = 'siir-antolojisi';
const DATA_KEY = 'siir_antolojim';
let userAnthology = [];

function getAuthHeader() {
  const token = (typeof localStorage !== 'undefined' && localStorage.getItem('vibe_token')) || '';
  return token ? { 'Authorization': 'Bearer ' + token } : {};
}

async function loadAnthologyFromDb() {
  try {
    const res = await fetch('/api/user-data/' + encodeURIComponent(APP_ID), {
      headers: getAuthHeader()
    });
    if (res.ok) {
      const json = await res.json();
      if (json && json.success && json.data && Array.isArray(json.data[DATA_KEY])) {
        userAnthology = json.data[DATA_KEY];
      }
    }
  } catch(e) {
    console.warn('[SiirAntolojisi] Veritabanından veri alınamadı:', e.message);
  }
  renderMyAnthology();
}

async function persistAnthologyToDb() {
  try {
    await fetch('/api/user-data/' + encodeURIComponent(APP_ID), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader()
      },
      body: JSON.stringify({ key: DATA_KEY, value: userAnthology })
    });
  } catch(e) {
    console.error('[SiirAntolojisi] Veritabanına kaydetme hatası:', e.message);
  }
}

async function savePoemToFavorites() {
  if (!currentPoemData) return;

  if (!userAnthology.some(x => x.title === currentPoemData.title)) {
    userAnthology.unshift({
      title: currentPoemData.title,
      author: currentPoemData.author,
      date: new Date().toLocaleDateString('tr-TR')
    });
    renderMyAnthology();
    showToast('"' + currentPoemData.title + '" antolojinize kaydedildi!');
    await persistAnthologyToDb();
  } else {
    showToast('Bu şiir zaten antolojinizde kayıtlı.');
  }
}

function renderMyAnthology() {
  const grid = document.getElementById('my-anthology-grid');
  const empty = document.getElementById('my-anthology-empty');
  const count = document.getElementById('my-anthology-count');
  if (!grid || !empty || !count) return;

  count.innerText = String(userAnthology.length);

  if (userAnthology.length === 0) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  grid.innerHTML = userAnthology.map((p, i) => `
    <div class="p-4 rounded-xl bg-white border border-mistral-hairline hover:border-mistral-orange/40 hover:shadow-sm transition flex flex-col justify-between group">
      <div>
        <h4 class="font-bold text-sm font-editorial text-mistral-ink group-hover:text-mistral-orange transition truncate mb-1 cursor-pointer" onclick="openAnthologyItem(${i})">${escapeHtml(p.title)}</h4>
        <span class="text-xs font-semibold text-mistral-slate block mb-2">${escapeHtml(p.author)}</span>
      </div>
      <div class="pt-2 border-t border-mistral-hairline flex items-center justify-between text-[11px] text-mistral-stone font-mono">
        <span>${escapeHtml(p.date || '')}</span>
        <span class="flex items-center gap-3">
          <span class="text-mistral-orange font-bold font-sans cursor-pointer" onclick="openAnthologyItem(${i})">Oku →</span>
          <span class="text-rose-400 hover:text-rose-600 cursor-pointer font-sans font-bold text-sm leading-none" title="Antolojiden çıkar" onclick="removeMyAnthologyItem(${i})">×</span>
        </span>
      </div>
    </div>
  `).join('');
}

// Kayıtlı şiir yalnızca başlık/şair/date saklar — tam metin PoetryDB'den yeniden çekilir
async function openAnthologyItem(idx) {
  const p = userAnthology[idx];
  if (!p) return;

  const loading = document.getElementById('poem-loading');
  const card = document.getElementById('poem-content-card');
  const authorBox = document.getElementById('author-poems-container');

  loading.innerHTML = LOADING_HTML;
  loading.classList.remove('hidden');
  card.classList.add('hidden');
  authorBox.classList.add('hidden');
  window.scrollTo({ top: 120, behavior: 'smooth' });

  try {
    const url = 'https://poetrydb.org/author/' + encodeURIComponent(p.author) + '/' + encodeURIComponent(p.title);
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data && data.status === 404) throw new Error('şiir arşivde bulunamadı');
    const poem = Array.isArray(data) ? data[0] : data;
    renderPoem({
      title: poem.title || p.title,
      author: poem.author || p.author,
      lines: poem.lines || [],
      linecount: poem.linecount || (poem.lines ? poem.lines.length : 0)
    });
  } catch(err) {
    console.error('openAnthologyItem error:', err);
    loading.innerHTML = '<span class="text-rose-500 font-medium text-sm">Şiir açılamadı: ' + err.message + '</span>';
  }
}

async function removeMyAnthologyItem(idx) {
  const removed = userAnthology.splice(idx, 1)[0];
  renderMyAnthology();
  if (removed) showToast('"' + removed.title + '" antolojiden çıkarıldı.');
  await persistAnthologyToDb();
}

async function clearMyAnthology() {
  if (userAnthology.length === 0) { showToast('Antolojin zaten boş.'); return; }
  if (!confirm('Antolojindeki ' + userAnthology.length + ' şiirin tamamı silinecek. Emin misin?')) return;
  userAnthology = [];
  renderMyAnthology();
  try {
    await fetch('/api/user-data/' + encodeURIComponent(APP_ID) + '/' + encodeURIComponent(DATA_KEY), {
      method: 'DELETE',
      headers: getAuthHeader()
    });
  } catch(e) {}
  showToast('Antolojin temizlendi.');
}

document.addEventListener('DOMContentLoaded', () => {
  loadAnthologyFromDb();
  loadRandomPoem();
});

// Window globals for inline onclicks
window.loadRandomPoem = loadRandomPoem;
window.searchAuthorPoems = searchAuthorPoems;
window.quickAuthor = quickAuthor;
window.renderPoemByIdx = renderPoemByIdx;
window.copyPoemText = copyPoemText;
window.savePoemToFavorites = savePoemToFavorites;
window.renderMyAnthology = renderMyAnthology;
window.openAnthologyItem = openAnthologyItem;
window.removeMyAnthologyItem = removeMyAnthologyItem;
window.clearMyAnthology = clearMyAnthology;
