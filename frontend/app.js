/* ═══════════════════════════════════════════════════
   AI NEXUS — Frontend App  (app.js)
   Connects to FastAPI backend at http://localhost:8000
═══════════════════════════════════════════════════ */

const API = 'http://localhost:8000';
/* ── LOGIN SYSTEM ───────────────────────────── */
function loginUser() {
  const username = document.getElementById("user").value;
  const password = document.getElementById("pass").value;

  fetch(`${API}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password })
  })
    .then(res => res.json())
    .then(data => {
      if (data.message === "Login successful") {
        localStorage.setItem("user", username);
        window.location.href = "dashboard.html";
      } else {
        alert("Invalid login");
      }
    })
    .catch(() => alert("Server error"));
}

/* ── CHECK LOGIN ───────────────────────────── */
function checkLogin() {
  const user = localStorage.getItem("user");

  // If not logged in → redirect to login page
  if (!user && window.location.pathname.includes("dashboard.html")) {
    window.location.href = "index.html";
  }
}

/* ── LOGOUT ───────────────────────────── */
function logoutUser() {
  localStorage.removeItem("user");
  window.location.href = "index.html";
}
let compChart = null;
let refreshTimer = null;

/* ── TOAST ─────────────────────────────────────── */
function toast(msg, type = 'i') {
  const icons = { s: '✓', e: '✕', i: '◈' };
  const colors = { s: '#16a34a', e: '#dc2626', i: '#1B1B1B' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span style="font-weight:700;color:${colors[type]}">${icons[type]}</span>${msg}`;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(12px)';
    el.style.transition = '.3s';
    setTimeout(() => el.remove(), 300);
  }, 3500);
}

/* ── MODAL ─────────────────────────────────────── */
function openModal() {
  document.getElementById('add-modal').classList.add('open');
}
function closeModal() {
  document.getElementById('add-modal').classList.remove('open');
}
window.addEventListener('DOMContentLoaded', () => {
  const bg = document.getElementById('add-modal');
  if (bg) bg.addEventListener('click', e => { if (e.target === bg) closeModal(); });
});

/* ── SUBMIT DATASET ─────────────────────────────── */
async function submitDataset() {
  const title = document.getElementById('m-title').value.trim();
  const type = document.getElementById('m-type').value;
  const desc = document.getElementById('m-desc').value.trim();
  const size = document.getElementById('m-size').value.trim();
  const file = document.getElementById('m-file').files[0];

  if (!title) { toast('Title is required', 'e'); return; }

  const btn = document.getElementById('modal-add-btn');
  btn.classList.add('spin'); btn.textContent = 'Uploading…';

  const fd = new FormData();
  fd.append('title', title);
  fd.append('description', desc);
  fd.append('type', type);
  fd.append('size', size);
  if (file) fd.append('file', file);

  try {
    const r = await fetch(`${API}/add`, { method: 'POST', body: fd });
    const data = await r.json();
    if (r.ok) {
      toast('Dataset added successfully ✓', 's');
      closeModal();
      // Reset form
      ['m-title', 'm-desc', 'm-size'].forEach(id => document.getElementById(id).value = '');
      document.getElementById('m-fname').textContent = 'Choose CSV file…';
      loadDatasets();
      fillTrainSelect();
      if (desc) { document.getElementById('ai-q').value = desc; runAI(); }
    } else {
      toast(data.detail || 'Failed to add dataset', 'e');
    }
  } catch {
    toast('Cannot reach server — is FastAPI running?', 'e');
  } finally {
    btn.classList.remove('spin'); btn.textContent = 'Add Dataset';
  }
}

/* ── LOAD DATASETS ──────────────────────────────── */
async function loadDatasets() {
  try {
    const r = await fetch(`${API}/data`);
    if (!r.ok) throw new Error();
    const datasets = await r.json();
    renderDatasets(datasets);
    updateHeroStats(datasets.length, null, null);
  } catch {
    // Silent — server might not be up yet
  }
}

/* ── FILTER / SEARCH ────────────────────────────── */
let _cachedDatasets = [];
async function filterDs() {
  const q = document.getElementById('ds-search').value.toLowerCase();
  if (!_cachedDatasets.length) {
    try {
      const r = await fetch(`${API}/data`);
      _cachedDatasets = await r.json();
    } catch { return; }
  }
  const filtered = q
    ? _cachedDatasets.filter(d =>
      d.title.toLowerCase().includes(q) ||
      (d.description || '').toLowerCase().includes(q))
    : _cachedDatasets;
  renderDatasets(filtered);
}

/* ── RENDER DATASETS ────────────────────────────── */
function renderDatasets(datasets) {
  _cachedDatasets = datasets;
  const el = document.getElementById('ds-list');
  const pill = document.getElementById('ds-pill');
  if (pill) pill.textContent = datasets.length;

  // Update stat card
  const sDsEl = document.getElementById('s-ds');
  const hDsEl = document.getElementById('h-ds');
  if (sDsEl) sDsEl.textContent = datasets.length;
  if (hDsEl) hDsEl.textContent = datasets.length;

  if (!datasets.length) {
    el.innerHTML = '<div class="empty-state"><span class="es-icon">📂</span><p>No datasets yet — click + Add to get started</p></div>';
    return;
  }

  const typeIcons = { numeric: '📊', image: '🖼', text: '📄', 'time-series': '📈', other: '⬡' };

  el.innerHTML = datasets.map(d => `
    <div class="ds-item">
      <div class="ds-ico">${typeIcons[d.type] || '⬡'}</div>
      <div class="ds-info">
        <h4>${d.title}</h4>
        <p>${d.description || 'No description'} &middot; ${d.size || '—'}</p>
      </div>
      <div class="ds-meta">
        <span class="tag tag-blue">${d.type}</span>
      </div>
      <div class="ds-act">
        <button class="btn btn-ghost btn-xs" onclick="previewDataset('${encodeURIComponent(d.title)}')">Preview</button>
        <button class="btn btn-ghost btn-xs" onclick="downloadDataset('${encodeURIComponent(d.title)}')">↓</button>
        <button class="btn btn-danger btn-xs" onclick="deleteDataset('${d.title}', this)">✕</button>
      </div>
    </div>
  `).join('');
}

/* ── PREVIEW ────────────────────────────────────── */
async function previewDataset(encodedTitle) {
  const title = decodeURIComponent(encodedTitle);
  const tag = document.getElementById('preview-tag');
  if (tag) tag.textContent = title;

  try {
    const r = await fetch(`${API}/preview/${encodedTitle}`);
    if (!r.ok) { toast('No CSV file available for this dataset', 'e'); return; }
    const { columns, rows } = await r.json();

    const header = columns.map(c => `<th>${c}</th>`).join('');
    const body = rows.map(row =>
      `<tr>${columns.map(c => `<td>${row[c] ?? ''}</td>`).join('')}</tr>`
    ).join('');

    document.getElementById('preview-area').innerHTML =
      `<table class="tbl"><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`;
    toast(`Previewing "${title}"`, 's');
  } catch {
    toast('Preview failed', 'e');
  }
}

/* ── DOWNLOAD ───────────────────────────────────── */
function downloadDataset(encodedTitle) {
  const a = document.createElement('a');
  a.href = `${API}/download/${encodedTitle}`;
  a.download = '';
  a.click();
}

/* ── DELETE ─────────────────────────────────────── */
async function deleteDataset(title, btn) {
  if (!confirm(`Delete "${title}" and all related experiments?`)) return;
  btn.disabled = true;
  try {
    const r = await fetch(`${API}/delete/${encodeURIComponent(title)}`, { method: 'DELETE' });
    if (r.ok) {
      toast('Dataset deleted', 's');
      loadDatasets();
      loadExperiments();
      fillTrainSelect();
    } else {
      toast('Delete failed', 'e');
      btn.disabled = false;
    }
  } catch {
    toast('Cannot reach server', 'e');
    btn.disabled = false;
  }
}

/* ── AI INSIGHT ─────────────────────────────────── */
async function runAI() {
  const desc = document.getElementById('ai-q').value.trim();
  if (!desc) { toast('Enter a description first', 'e'); return; }

  const btn = document.getElementById('ai-btn');
  const textEl = document.getElementById('ai-text');
  const chipEl = document.getElementById('ai-chips');

  btn.classList.add('spin'); btn.textContent = 'Analyzing…';
  textEl.innerHTML = '<span class="typing">Generating insight</span>';
  chipEl.innerHTML = '';

  try {
    const r = await fetch(`${API}/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: desc })
    });
    const data = await r.json();
    textEl.textContent = data.insight || 'Analysis complete.';
    (data.tags || []).forEach(t => {
      const s = document.createElement('span');
      s.className = 'ai-chip';
      s.textContent = t;
      chipEl.appendChild(s);
    });
    toast('AI analysis complete', 's');
  } catch {
    textEl.textContent = 'Could not reach the AI insight endpoint.';
    toast('AI insight failed', 'e');
  } finally {
    btn.classList.remove('spin'); btn.textContent = '✦ Analyze with AI';
  }
}

function clearAI() {
  document.getElementById('ai-q').value = '';
  document.getElementById('ai-text').textContent = 'Enter a description and click Analyze to get AI-powered recommendations.';
  document.getElementById('ai-chips').innerHTML = '<span class="ai-chip">Awaiting input…</span>';
}

/* ── TRAIN MODEL ────────────────────────────────── */
async function trainModel() {
  const model = document.getElementById('t-model').value;
  const dataset = document.getElementById('t-ds').value;
  const btn = document.getElementById('train-btn');

  btn.classList.add('spin'); btn.textContent = 'Training…';

  try {
    const r = await fetch(`${API}/train`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, dataset })
    });
    const data = await r.json();
    if (r.ok) {
      const pct = (data.accuracy * 100).toFixed(1);
      toast(`Training complete — Accuracy: ${pct}%`, 's');
      updatePerfRing(model, data.accuracy, dataset);
      loadExperiments();
    } else {
      toast(data.detail || 'Training failed', 'e');
    }
  } catch {
    toast('Cannot reach server', 'e');
  } finally {
    btn.classList.remove('spin'); btn.textContent = '⚡ Start Training';
  }
}

/* ── PERFORMANCE RING ───────────────────────────── */
function updatePerfRing(model, accuracy, dataset) {
  const pct = (accuracy * 100).toFixed(1);
  const circumference = 289;
  const offset = circumference - accuracy * circumference;

  const ring = document.getElementById('ring-c');
  const valEl = document.getElementById('ring-val');
  const modelEl = document.getElementById('perf-model');
  const dsEl = document.getElementById('perf-ds');

  if (ring) ring.style.strokeDashoffset = offset;
  if (valEl) valEl.textContent = pct + '%';
  if (modelEl) modelEl.textContent = model;
  if (dsEl) dsEl.textContent = dataset;

  const latestEl = document.getElementById('s-latest');
  const latestBar = document.getElementById('latest-bar');
  if (latestEl) latestEl.textContent = pct + '%';
  if (latestBar) latestBar.style.width = pct + '%';
}

/* ── LOAD EXPERIMENTS ───────────────────────────── */
async function loadExperiments() {
  try {
    const r = await fetch(`${API}/experiments`);
    if (!r.ok) throw new Error();
    const experiments = await r.json();
    renderExperiments(experiments);
    renderCompChart(experiments);
    updateExpStats(experiments);
  } catch {
    // silent
  }
}

function renderExperiments(experiments) {
  const el = document.getElementById('exp-list');
  if (!el) return;
  if (!experiments.length) {
    el.innerHTML = '<div class="empty-state"><span class="es-icon">🧪</span><p>No experiments yet — train a model above</p></div>';
    return;
  }

  const best = experiments.reduce((a, b) => a.accuracy > b.accuracy ? a : b);

  el.innerHTML = experiments.slice(0, 20).map(e => {
    const isBest = e.id === best.id;
    const pct = (e.accuracy * 100).toFixed(1);
    const dt = new Date(e.created_at);
    const time = `${dt.toLocaleDateString('en', { month: 'short', day: 'numeric' })} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    return `
      <div class="exp-row${isBest ? ' best' : ''}">
        <span class="exp-ds">${e.dataset}</span>
        <span class="exp-m">${e.model}</span>
        <span class="exp-acc">${pct}%</span>
        <span class="exp-t">${time}</span>
        <span>${isBest ? '🏆' : ''}</span>
      </div>`;
  }).join('');
}

function updateExpStats(experiments) {
  const expEl = document.getElementById('s-exp');
  const hExpEl = document.getElementById('h-exp');
  if (expEl) expEl.textContent = experiments.length;
  if (hExpEl) hExpEl.textContent = experiments.length;

  if (!experiments.length) return;

  const best = experiments.reduce((a, b) => a.accuracy > b.accuracy ? a : b);
  const pct = (best.accuracy * 100).toFixed(1) + '%';

  const bestEl = document.getElementById('s-best');
  const bestBar = document.getElementById('best-bar');
  const hAcc = document.getElementById('h-acc');
  if (bestEl) bestEl.textContent = pct;
  if (bestBar) bestBar.style.width = pct;
  if (hAcc) hAcc.textContent = pct;

  updatePerfRing(best.model, best.accuracy, best.dataset);
}

/* ── COMPARISON CHART ───────────────────────────── */
function renderCompChart(experiments) {
  const canvas = document.getElementById('comp-chart');
  if (!canvas) return;
  if (compChart) { compChart.destroy(); compChart = null; }
  if (!experiments.length) return;

  const modelMap = {};
  experiments.forEach(e => {
    if (!modelMap[e.model] || e.accuracy > modelMap[e.model])
      modelMap[e.model] = e.accuracy;
  });

  const labels = Object.keys(modelMap);
  const values = labels.map(l => +(modelMap[l] * 100).toFixed(2));
  const colors = [
    'rgba(27,27,27,.80)',
    'rgba(80,80,80,.75)',
    'rgba(130,130,130,.70)',
    'rgba(180,180,180,.65)',
  ];

  compChart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Best Accuracy (%)',
        data: values,
        backgroundColor: colors.slice(0, labels.length),
        borderColor: colors.slice(0, labels.length).map(c => c.replace(/[\d.]+\)$/, '1)')),
        borderWidth: 1,
        borderRadius: 7,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#fff',
          borderColor: 'rgba(27,27,27,.12)',
          borderWidth: 1,
          titleColor: '#1B1B1B',
          bodyColor: '#555',
        }
      },
      scales: {
        x: { ticks: { color: '#999', font: { family: 'Inter', size: 10 } }, grid: { color: 'rgba(27,27,27,.05)' } },
        y: { min: 0, max: 100, ticks: { color: '#999', font: { family: 'Inter', size: 10 } }, grid: { color: 'rgba(27,27,27,.05)' } }
      }
    }
  });
}

/* ── FILL TRAIN DATASET SELECT ──────────────────── */
async function fillTrainSelect() {
  const sel = document.getElementById('t-ds');
  if (!sel) return;
  const cur = sel.value;
  sel.innerHTML = '<option value="iris">iris (default)</option>';
  try {
    const r = await fetch(`${API}/data`);
    const datasets = await r.json();
    datasets.forEach(d => {
      const o = document.createElement('option');
      o.value = d.title; o.textContent = d.title;
      sel.appendChild(o);
    });
    if ([...sel.options].find(o => o.value === cur)) sel.value = cur;
  } catch { /* silent */ }
}

/* ── UPDATE HERO STATS ──────────────────────────── */
function updateHeroStats(dsCount, expCount, bestAcc) {
  if (dsCount !== null) {
    const h = document.getElementById('h-ds');
    if (h) h.textContent = dsCount;
  }
  if (expCount !== null) {
    const h = document.getElementById('h-exp');
    if (h) h.textContent = expCount;
  }
  if (bestAcc !== null) {
    const h = document.getElementById('h-acc');
    if (h) h.textContent = bestAcc;
  }
}

/* ── REFRESH ALL ────────────────────────────────── */
function refreshAll() {
  _cachedDatasets = [];
  loadDatasets();
  loadExperiments();
  toast('Refreshed', 's');
}

/* ── AUTO REFRESH ───────────────────────────────── */
function startAutoRefresh() {
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    loadDatasets();
    loadExperiments();
  }, 10000);
}

/* ── INIT ───────────────────────────────────────── */
window.addEventListener('DOMContentLoaded', () => {
  loadDatasets();
  loadExperiments();
  fillTrainSelect();
  startAutoRefresh();
});
