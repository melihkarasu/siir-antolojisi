/* Standalone Runtime Shim (siir-antolojisi) — zero-backend, zero-login, localStorage-only via VibeRuntime */
window.__VIBE_STANDALONE__ = true;
window.__VIBE_APP_ID__ = "siir-antolojisi";
if (typeof window.isLoggedIn !== 'function') window.isLoggedIn = function () { return false; };
if (typeof window.getCurrentUser !== 'function') window.getCurrentUser = function () { return null; };
if (typeof window.syncAppUserData !== 'function') window.syncAppUserData = async function () { return null; };
if (typeof window.saveAppUserData !== 'function') window.saveAppUserData = async function (aid, k, v) {
  return window.VibeRuntime ? window.VibeRuntime.storage.set(aid, k, v) : false;
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

  window.vibeSetHTML(loading, LOADING_HTML);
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
    loading.textContent = "İşlem başarısız: " + err.message;
  }
}

async function searchAuthorPoems() {
  const author = (document.getElementById('search-author').value || '').trim();
  if (!author) return;

  const loading = document.getElementById('poem-loading');
  const card = document.getElementById('poem-content-card');
  const authorBox = document.getElementById('author-poems-container');

  window.vibeSetHTML(loading, LOADING_HTML);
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
      loading.textContent = "Aranan şair veya şiir bulunamadı.";
      return;
    }

    const poems = (Array.isArray(data) ? data : []).slice(0, 15);
    if (poems.length === 0) {
      loading.textContent = "Sonuç bulunamadı.";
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
      window.vibeSetHTML(grid, currentAuthorPoems.slice(1).map((p, idx) => `
        <div data-vibe-onclick="renderPoemByIdx|n:${idx + 1}" class="p-4 rounded-xl bg-white border border-mistral-hairline hover:border-mistral-orange/40 hover:shadow-sm cursor-pointer transition flex flex-col justify-between group">
          <div>
            <h4 class="font-bold text-sm font-editorial text-mistral-ink group-hover:text-mistral-orange transition truncate mb-1">${escapeHtml(p.title)}</h4>
            <span class="text-xs font-semibold text-mistral-slate block mb-2">${escapeHtml(p.author)}</span>
          </div>
          <div class="pt-2 border-t border-mistral-hairline flex items-center justify-between text-[11px] text-mistral-stone font-mono">
            <span>${escapeHtml(p.linecount || '-')} dize</span>
            <span class="text-mistral-orange font-bold font-sans">Oku &rarr;</span>
          </div>
        </div>
      `).join(''));
      authorBox.classList.remove('hidden');
    }
  } catch(err) {
    console.error('searchAuthorPoems error:', err);
    loading.textContent = "İşlem başarısız: " + err.message;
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
  window.vibeSetHTML(linesBox, lines.map(line => {
    if (line.trim() === '') return '<div class="h-4"></div>';
    return '<p class="leading-relaxed">' + escapeHtml(line) + '</p>';
  }).join(''));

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

function isSiirStandalone() {
  return Boolean((window.VibeRuntime && window.VibeRuntime.isStandalone) || window.__VIBE_STANDALONE__ === true);
}

function getAuthHeader() {
  const token = (typeof localStorage !== 'undefined' && localStorage.getItem('vibe_token')) || '';
  return token ? { 'Authorization': 'Bearer ' + token } : {};
}

async function loadAnthologyFromDb() {
  if (isSiirStandalone()) {
    try {
      const stored = window.VibeRuntime && window.VibeRuntime.storage
        ? window.VibeRuntime.storage.get(APP_ID, DATA_KEY, null)
        : JSON.parse(localStorage.getItem('vibe_sa:' + APP_ID + ':' + DATA_KEY) || 'null');
      userAnthology = Array.isArray(stored) ? stored : [];
    } catch(e) { userAnthology = []; }
    renderMyAnthology();
    return;
  }
  try {
    const res = await fetch('/api/user-data/' + encodeURIComponent(APP_ID), {
      headers: getAuthHeader(),
      credentials: 'include'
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

async function persistAnthologyToDb(listOverride) {
  const payload = Array.isArray(listOverride) ? listOverride : userAnthology;
  if (isSiirStandalone()) {
    try {
      if (window.VibeRuntime && window.VibeRuntime.storage) {
        const ok = await window.VibeRuntime.storage.set(APP_ID, DATA_KEY, payload);
        if (!ok) { showToast('Tarayıcı depolama alanı dolu veya yazılamıyor.'); return false; }
        return true;
      }
      localStorage.setItem('vibe_sa:' + APP_ID + ':' + DATA_KEY, JSON.stringify(payload));
      return true;
    } catch(e) {
      showToast('Tarayıcı depolama alanı dolu veya yazılamıyor.');
      return false;
    }
  }
  try {
    const res = await fetch('/api/user-data/' + encodeURIComponent(APP_ID), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader()
      },
      credentials: 'include',
      body: JSON.stringify({ key: DATA_KEY, value: payload })
    });
    if (res.status === 401) { showToast('Antolojinizin kaydedilmesi için giriş yapmanız gerekiyor.'); return false; }
    if (res.status === 413) { showToast('Antoloji boyutu sunucu sınırını (16 KB) aşıyor.'); return false; }
    if (!res.ok) { showToast('Sunucuya kaydedilemedi (HTTP ' + res.status + ').'); return false; }
    return true;
  } catch(e) {
    console.error('[SiirAntolojisi] Veritabanına kaydetme hatası:', e.message);
    showToast('Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.');
    return false;
  }
}

async function savePoemToFavorites() {
  if (!currentPoemData) return;

  if (!userAnthology.some(x => x.title === currentPoemData.title)) {
    const next = [{
      title: currentPoemData.title,
      author: currentPoemData.author,
      date: new Date().toLocaleDateString('tr-TR')
    }, ...userAnthology];
    const ok = await persistAnthologyToDb(next);
    if (!ok) return;
    userAnthology = next;
    renderMyAnthology();
    showToast('"' + currentPoemData.title + '" antolojinize kaydedildi!');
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
    grid.replaceChildren();
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  window.vibeSetHTML(grid, userAnthology.map((p, i) => `
    <div class="p-4 rounded-xl bg-white border border-mistral-hairline hover:border-mistral-orange/40 hover:shadow-sm transition flex flex-col justify-between group">
      <div>
        <h4 class="font-bold text-sm font-editorial text-mistral-ink group-hover:text-mistral-orange transition truncate mb-1 cursor-pointer" data-vibe-onclick="openAnthologyItem|n:${i}">${escapeHtml(p.title)}</h4>
        <span class="text-xs font-semibold text-mistral-slate block mb-2">${escapeHtml(p.author)}</span>
      </div>
      <div class="pt-2 border-t border-mistral-hairline flex items-center justify-between text-[11px] text-mistral-stone font-mono">
        <span>${escapeHtml(p.date || '')}</span>
        <span class="flex items-center gap-3">
          <span class="text-mistral-orange font-bold font-sans cursor-pointer" data-vibe-onclick="openAnthologyItem|n:${i}">Oku →</span>
          <span class="text-rose-400 hover:text-rose-600 cursor-pointer font-sans font-bold text-sm leading-none" title="Antolojiden çıkar" data-vibe-onclick="removeMyAnthologyItem|n:${i}">×</span>
        </span>
      </div>
    </div>
  `).join(''));
}

// Kayıtlı şiir yalnızca başlık/şair/date saklar — tam metin PoetryDB'den yeniden çekilir
async function openAnthologyItem(idx) {
  const p = userAnthology[idx];
  if (!p) return;

  const loading = document.getElementById('poem-loading');
  const card = document.getElementById('poem-content-card');
  const authorBox = document.getElementById('author-poems-container');

  window.vibeSetHTML(loading, LOADING_HTML);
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
    loading.textContent = "İşlem başarısız: " + err.message;
  }
}

async function removeMyAnthologyItem(idx) {
  const removed = userAnthology[idx];
  if (!removed) return;
  const next = userAnthology.filter((_, i) => i !== idx);
  const ok = await persistAnthologyToDb(next);
  if (!ok) return;
  userAnthology = next;
  renderMyAnthology();
  showToast('"' + removed.title + '" antolojiden çıkarıldı.');
}

async function clearMyAnthology() {
  if (userAnthology.length === 0) { showToast('Antolojin zaten boş.'); return; }
  const okConfirm = window.VibeRuntime && window.VibeRuntime.confirm
    ? await window.VibeRuntime.confirm('Antolojindeki ' + userAnthology.length + ' şiirin tamamı silinecek. Emin misin?', { title: 'Antolojiyi Temizle', confirmLabel: 'Tümünü Sil' })
    : false;
  if (!okConfirm) return;
  if (isSiirStandalone()) {
    if (window.VibeRuntime && window.VibeRuntime.storage) await window.VibeRuntime.storage.remove(APP_ID, DATA_KEY);
    else localStorage.removeItem('vibe_sa:' + APP_ID + ':' + DATA_KEY);
    userAnthology = [];
    renderMyAnthology();
    showToast('Antolojin temizlendi.');
    return;
  }
  try {
    const res = await fetch('/api/user-data/' + encodeURIComponent(APP_ID) + '/' + encodeURIComponent(DATA_KEY), {
      method: 'DELETE',
      headers: getAuthHeader(),
      credentials: 'include'
    });
    if (!res.ok) { showToast('Antoloji sunucuda temizlenemedi (HTTP ' + res.status + ').'); return; }
    userAnthology = [];
    renderMyAnthology();
    showToast('Antolojin temizlendi.');
  } catch(e) {
    showToast('Sunucuya ulaşılamadı. Antoloji temizlenemedi.');
  }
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
