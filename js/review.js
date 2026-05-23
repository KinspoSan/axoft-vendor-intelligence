'use strict';

let analysisId = null;
let currentStatus = null;
let pollingInterval = null;
let factsData = [];

// ==================== STATUS CONFIG ====================
const STATUS_CONFIG = {
  processing: { label: 'В обработке', cssClass: 'status-processing' },
  facts_ready: { label: 'Факты готовы', cssClass: 'status-facts_ready' },
  approved: { label: 'Подтверждено', cssClass: 'status-approved' },
  report_ready: { label: 'Отчёт готов', cssClass: 'status-report_ready' },
  error: { label: 'Ошибка', cssClass: 'status-error' }
};

const FACT_STATUS_MAP = {
  'Подтверждено официально': 'official',
  'Указано в анкете': 'analyst',
  'Указано аналитиком': 'analyst',
  'Подтверждено отраслевым источником': 'industry',
  'Не подтверждено публично': 'unconfirmed',
  'Не найдено': 'notfound',
  'Противоречие': 'conflict',
  'Требует проверки': 'check'
};

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', function () {
  const params = new URLSearchParams(window.location.search);
  analysisId = params.get('analysis_id');

  if (!analysisId) {
    document.getElementById('noIdBox').style.display = 'block';
    return;
  }

  document.title = `AXOFT — Анализ ${analysisId.slice(0, 8)}...`;
  loadData();
});

// ==================== LOAD DATA ====================
async function loadData() {
  if (!analysisId) return;

  try {
    const res = await fetch(`${CONFIG.BACKEND_URL}/api/facts/${encodeURIComponent(analysisId)}`);

    if (!res.ok) {
      if (res.status === 404) {
        showPageError('Анализ не найден. Возможно, данные ещё не обработаны n8n. Попробуйте через минуту.');
      } else {
        showPageError(`Ошибка сервера: HTTP ${res.status}`);
      }
      return;
    }

    const data = await res.json();
    renderPage(data);

  } catch (err) {
    showPageError(`Не удалось загрузить данные: ${err.message}. Убедитесь, что backend запущен.`);
  }
}

// ==================== RENDER PAGE ====================
function renderPage(data) {
  const status = data.status || 'processing';
  currentStatus = status;

  // Заголовок
  const brand = data.brand || data.input?.brand || 'Вендор';
  document.getElementById('reviewTitle').textContent = brand;
  document.getElementById('reviewSubtitle').textContent = `ID: ${analysisId} · Создан: ${formatDate(data.created_at)}`;

  // Статус бейдж
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.processing;
  const badge = document.getElementById('statusBadge');
  badge.className = `status-badge ${cfg.cssClass}`;
  document.getElementById('statusText').textContent = cfg.label;

  // Полинг
  if (status === 'processing') {
    document.getElementById('processingBox').style.display = 'block';
    document.getElementById('mainContent').style.display = 'none';
    startPolling();
    return;
  }

  stopPolling();
  document.getElementById('processingBox').style.display = 'none';
  document.getElementById('mainContent').style.display = 'block';

  // Факты
  if (data.facts_table && data.facts_table.length > 0) {
    factsData = data.facts_table;
    renderFacts(factsData);
  }

  // Executive Summary & Scoring (только если отчёт готов)
  if (status === 'report_ready' && data.executive_summary) {
    document.getElementById('executiveSummaryBlock').style.display = 'block';
    document.getElementById('executiveSummaryText').textContent = data.executive_summary;
  }

  if (status === 'report_ready' && data.scoring) {
    renderScoring(data.scoring, data.recommendation, data.recommendation_reason);
  }

  // Кнопки действий
  if (status === 'facts_ready') {
    document.getElementById('actionsBlock').style.display = 'block';
    document.getElementById('downloadBlock').style.display = 'none';
  } else if (status === 'report_ready') {
    document.getElementById('actionsBlock').style.display = 'none';
    document.getElementById('downloadBlock').style.display = 'block';
    const downloadBtn = document.getElementById('downloadBtn');
    downloadBtn.href = `${CONFIG.BACKEND_URL}/api/download/${encodeURIComponent(analysisId)}`;
  } else if (status === 'approved') {
    document.getElementById('actionsBlock').style.display = 'none';
    document.getElementById('downloadBlock').style.display = 'none';
    showPageSuccess('Факты подтверждены. Генерация отчёта запущена...');
    startPolling();
  }
}

// ==================== RENDER FACTS ====================
function renderFacts(facts) {
  const container = document.getElementById('factsContainer');
  container.innerHTML = '';

  facts.forEach((fact, index) => {
    const statusKey = FACT_STATUS_MAP[fact.status] || 'check';
    const needsEdit = fact.status === 'Требует проверки' || fact.status === 'Противоречие';

    const card = document.createElement('div');
    card.className = 'fact-card';
    card.dataset.index = index;

    card.innerHTML = `
      <div class="fact-name">${escapeHtml(fact.fact_name || '—')}</div>
      <div class="fact-content">
        <div class="fact-value" id="factValue_${index}">${escapeHtml(fact.value || '—')}</div>
        <div class="fact-source">Источник: ${escapeHtml(fact.source || '—')}</div>
      </div>
      <div>
        <span class="fact-status-badge fact-status-${statusKey}">${escapeHtml(fact.status || '—')}</span>
        ${needsEdit ? `<br><button type="button" class="btn-inline" style="margin-top:6px; font-size:12px;" onclick="toggleEdit(${index})">Исправить</button>` : ''}
      </div>
      <div class="fact-edit-block${needsEdit ? ' visible' : ''}" id="editBlock_${index}">
        <input type="text" id="editInput_${index}" value="${escapeHtml(fact.value || '')}" placeholder="Введите исправленное значение">
        <button type="button" class="btn-fix" onclick="saveFact(${index})">Сохранить</button>
        <button type="button" class="btn-inline" onclick="toggleEdit(${index})">Отмена</button>
      </div>
    `;

    container.appendChild(card);
  });
}

function toggleEdit(index) {
  const block = document.getElementById(`editBlock_${index}`);
  block.classList.toggle('visible');
  if (block.classList.contains('visible')) {
    document.getElementById(`editInput_${index}`).focus();
  }
}

async function saveFact(index) {
  const newValue = document.getElementById(`editInput_${index}`).value.trim();
  if (!newValue) return;

  try {
    const res = await fetch(`${CONFIG.BACKEND_URL}/api/facts/${encodeURIComponent(analysisId)}/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fact_index: index,
        new_value: newValue,
        new_status: 'Указано аналитиком'
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    // Обновляем локально
    factsData[index].value = newValue;
    factsData[index].status = 'Указано аналитиком';
    document.getElementById(`factValue_${index}`).textContent = newValue;
    document.getElementById(`editBlock_${index}`).classList.remove('visible');

    showPageSuccess(`Факт "${factsData[index].fact_name}" обновлён.`);
    setTimeout(() => hidePageSuccess(), 3000);

  } catch (err) {
    showPageError(`Не удалось сохранить: ${err.message}`);
  }
}

// ==================== SCORING ====================
function renderScoring(scoring, recommendation, reason) {
  document.getElementById('scoringBlock').style.display = 'block';
  document.getElementById('scoreTotalNum').textContent = scoring.total || '—';

  const breakdown = document.getElementById('scoringBreakdown');
  if (scoring.breakdown && scoring.breakdown.length) {
    breakdown.innerHTML = scoring.breakdown.map(item => {
      const pct = item.max ? Math.round((item.score / item.max) * 100) : 0;
      return `
        <div class="score-row">
          <div class="score-row-name">${escapeHtml(item.criterion)}</div>
          <div class="score-bar-wrap"><div class="score-bar-fill" style="width:${pct}%"></div></div>
          <div class="score-num">${item.score} / ${item.max}</div>
        </div>
        ${item.comment ? `<div style="font-size:12px; color:var(--text-muted); margin: -4px 0 8px 220px;">${escapeHtml(item.comment)}</div>` : ''}
      `;
    }).join('');
  }

  if (recommendation) {
    let recClass = 'rec-check';
    if (recommendation.toLowerCase().includes('рекомендован к')) recClass = 'rec-recommended';
    if (recommendation.toLowerCase().includes('не рекомендован')) recClass = 'rec-not';

    document.getElementById('recommendationBlock').innerHTML = `
      <div class="recommendation-block ${recClass}">
        <div class="rec-title">${escapeHtml(recommendation)}</div>
        ${reason ? `<div class="rec-reason">${escapeHtml(reason)}</div>` : ''}
      </div>
    `;
  }
}

// ==================== APPROVE ====================
async function approveFacts() {
  const btn = document.getElementById('approveBtn');
  btn.disabled = true;
  btn.textContent = 'Отправляем...';

  try {
    const res = await fetch(`${CONFIG.BACKEND_URL}/api/approve/${encodeURIComponent(analysisId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    document.getElementById('actionsBlock').style.display = 'none';
    showPageSuccess('Факты подтверждены! Запускаем генерацию полного отчёта...');
    startPolling();

  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Подтвердить факты и запустить отчёт →';
    showPageError(`Ошибка подтверждения: ${err.message}`);
  }
}

// ==================== POLLING ====================
function startPolling() {
  stopPolling();
  pollingInterval = setInterval(() => {
    if (currentStatus !== 'report_ready') {
      loadData();
    } else {
      stopPolling();
    }
  }, 10000);
}

function stopPolling() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
  }
}

// ==================== UI HELPERS ====================
function showPageError(msg) {
  const el = document.getElementById('pageError');
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 8000);
}

function showPageSuccess(msg) {
  const el = document.getElementById('pageSuccess');
  el.textContent = msg;
  el.style.display = 'block';
}

function hidePageSuccess() {
  document.getElementById('pageSuccess').style.display = 'none';
}

function formatDate(isoString) {
  if (!isoString) return '—';
  try {
    return new Date(isoString).toLocaleString('ru-RU', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  } catch { return isoString; }
}

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
