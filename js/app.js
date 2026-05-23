'use strict';

// ==================== FINANCE TABLE ====================
let financeRows = [];

function addFinanceRow(year, revenue, profit, source) {
  const currentYear = new Date().getFullYear();
  const rowYear = year || (currentYear - 1);
  const id = Date.now() + Math.random();

  financeRows.push(id);

  const tbody = document.getElementById('financeRows');
  const tr = document.createElement('tr');
  tr.dataset.rowId = id;
  tr.innerHTML = `
    <td><input type="number" name="fin_year" value="${rowYear}" min="1990" max="${currentYear}" placeholder="${currentYear - 1}" style="width:90px"></td>
    <td><input type="text" name="fin_revenue" value="${revenue || ''}" placeholder="Например: 150,5"></td>
    <td><input type="text" name="fin_profit" value="${profit || ''}" placeholder="Например: 12,3"></td>
    <td>
      <select name="fin_source">
        <option value="spark" ${source === 'spark' ? 'selected' : ''}>СПАРК/Контур</option>
        <option value="rusprofile" ${source === 'rusprofile' ? 'selected' : ''}>Rusprofile</option>
        <option value="official" ${source === 'official' ? 'selected' : ''}>Официальная отчётность</option>
        <option value="company" ${source === 'company' ? 'selected' : ''}>Данные компании</option>
        <option value="other" ${source === 'other' ? 'selected' : ''}>Другое</option>
      </select>
    </td>
    <td><button type="button" class="btn-remove-row" onclick="removeFinanceRow(this, ${id})" title="Удалить строку">×</button></td>
  `;
  tbody.appendChild(tr);
}

function removeFinanceRow(btn, id) {
  const tr = btn.closest('tr');
  tr.remove();
  financeRows = financeRows.filter(r => r !== id);
}

function collectFinanceData() {
  const rows = document.querySelectorAll('#financeRows tr');
  return Array.from(rows).map(tr => ({
    year: tr.querySelector('[name="fin_year"]').value,
    revenue: tr.querySelector('[name="fin_revenue"]').value,
    profit: tr.querySelector('[name="fin_profit"]').value,
    source: tr.querySelector('[name="fin_source"]').value
  })).filter(r => r.year);
}

// ==================== INN CHECK ====================
document.getElementById('inn').addEventListener('input', function () {
  const val = this.value.replace(/\D/g, '');
  this.value = val;
  const btn = document.getElementById('btnCheckInn');
  btn.style.display = (val.length === 10 || val.length === 12) ? 'inline-flex' : 'none';
  if (val.length < 10) {
    hideInfo('innInfo');
  }
});

async function checkInn() {
  const inn = document.getElementById('inn').value.trim();
  if (!inn) return;

  const info = document.getElementById('innInfo');
  info.className = 'field-info visible';
  info.innerHTML = '<em>Проверяем ИНН...</em>';

  try {
    const res = await fetch(`${CONFIG.BACKEND_URL}/api/check-inn?inn=${encodeURIComponent(inn)}`);
    const data = await res.json();

    if (data.success && data.data) {
      const d = data.data;
      info.className = 'field-info visible';
      info.innerHTML = `<dl>
        <dt>Наименование:</dt><dd>${d.short_name || d.full_name || '—'}</dd>
        <dt>ОГРН:</dt><dd>${d.ogrn || '—'}</dd>
        <dt>Дата регистрации:</dt><dd>${d.registration_date || '—'}</dd>
        <dt>ОПФ:</dt><dd>${d.opf || '—'}</dd>
        <dt>Статус:</dt><dd>${d.status || '—'}</dd>
        <dt>ОКВЭД:</dt><dd>${d.okved_main || '—'}</dd>
      </dl>`;

      // Автозаполнение юрлица если пустое
      const legalInput = document.getElementById('legal_name');
      if (!legalInput.value && (d.short_name || d.full_name)) {
        legalInput.value = d.short_name || d.full_name;
      }
    } else {
      info.className = 'field-info error-info visible';
      info.textContent = data.error || 'ИНН не найден в реестре';
    }
  } catch (e) {
    info.className = 'field-info error-info visible';
    info.textContent = 'Не удалось проверить ИНН. Убедитесь, что backend запущен.';
  }
}

// ==================== SITE CHECK ====================
document.getElementById('site').addEventListener('input', function () {
  const btn = document.getElementById('btnCheckSite');
  btn.style.display = this.value.trim() ? 'inline-flex' : 'none';
});

function checkSite() {
  const site = document.getElementById('site').value.trim();
  if (!site) return;
  const info = document.getElementById('siteInfo');
  info.className = 'field-info visible';
  info.innerHTML = `Сайт указан: <a href="${site}" target="_blank" rel="noopener">${site}</a> — откроется в новой вкладке для проверки.`;
  window.open(site, '_blank', 'noopener');
}

function hideInfo(id) {
  const el = document.getElementById(id);
  el.className = 'field-info';
  el.innerHTML = '';
}

// ==================== FORM SUBMISSION ====================
document.getElementById('vendorForm').addEventListener('submit', async function (e) {
  e.preventDefault();

  // Валидация обязательных полей
  const brand = document.getElementById('brand').value.trim();
  const inn = document.getElementById('inn').value.trim();

  let hasError = false;

  if (!brand) {
    document.getElementById('brand').classList.add('error');
    hasError = true;
  } else {
    document.getElementById('brand').classList.remove('error');
  }

  if (!inn || !/^[0-9]{10,12}$/.test(inn)) {
    document.getElementById('inn').classList.add('error');
    hasError = true;
  } else {
    document.getElementById('inn').classList.remove('error');
  }

  if (hasError) {
    showAlert('globalError', 'Заполните обязательные поля: Бренд и ИНН (10 или 12 цифр)');
    return;
  }

  hideAlert('globalError');

  // Сборка данных формы
  const formData = {
    brand,
    legal_name: document.getElementById('legal_name').value.trim(),
    inn,
    site: document.getElementById('site').value.trim(),
    links: document.getElementById('links').value.trim(),
    key_product: document.getElementById('key_product').value.trim(),
    utp: document.getElementById('utp').value.trim(),
    product_line: document.getElementById('product_line').value.trim(),
    target_clients: document.getElementById('target_clients').value.trim(),
    headcount: document.getElementById('headcount').value.trim(),
    company_structure: document.getElementById('company_structure').value,
    group_name: document.getElementById('group_name').value.trim(),
    related_brands: document.getElementById('related_brands').value.trim(),
    financials: collectFinanceData(),
    partners: document.getElementById('partners').value.trim(),
    distributors: document.getElementById('distributors').value.trim(),
    clients: document.getElementById('clients').value.trim(),
    cases: document.getElementById('cases').value.trim(),
    geography: document.getElementById('geography').value.trim(),
    sales_model: document.getElementById('sales_model').value,
    priority_facts: document.getElementById('priority_facts').value.trim(),
    check_separately: document.getElementById('check_separately').value.trim(),
    is_priority: document.getElementById('is_priority').checked,
    submitted_at: new Date().toISOString()
  };

  // Показать лоадер
  showLoading('Отправляем данные в n8n...');

  try {
    const res = await fetch(CONFIG.N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }

    const result = await res.json();
    const analysisId = result.analysis_id || result.data?.analysis_id;

    if (!analysisId) {
      throw new Error('Сервер не вернул analysis_id. Проверьте n8n workflow.');
    }

    // Сохраняем в localStorage
    localStorage.setItem('last_analysis_id', analysisId);
    localStorage.setItem('last_brand', brand);

    // Показываем успех
    hideLoading();
    document.getElementById('vendorForm').style.display = 'none';
    document.getElementById('successBlock').classList.add('visible');
    document.getElementById('successId').textContent = `ID анализа: ${analysisId}`;

    const reviewUrl = `review.html?analysis_id=${encodeURIComponent(analysisId)}`;
    document.getElementById('reviewLink').href = reviewUrl;

  } catch (err) {
    hideLoading();
    showAlert('globalError', `Ошибка отправки: ${err.message}. Убедитесь, что n8n запущен и URL webhook указан в config.js.`);
  }
});

// ==================== UI HELPERS ====================
function showLoading(text) {
  document.getElementById('loadingText').textContent = text || 'Загрузка...';
  document.getElementById('loadingOverlay').classList.add('visible');
  document.getElementById('submitBtn').disabled = true;
}

function hideLoading() {
  document.getElementById('loadingOverlay').classList.remove('visible');
  document.getElementById('submitBtn').disabled = false;
}

function showAlert(id, message) {
  const el = document.getElementById(id);
  el.textContent = message;
  el.classList.add('visible');
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideAlert(id) {
  const el = document.getElementById(id);
  el.classList.remove('visible');
}

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', function () {
  addFinanceRow();

  // Показать последний analysis_id если есть
  const lastId = localStorage.getItem('last_analysis_id');
  if (lastId) {
    const reviewUrl = `review.html?analysis_id=${encodeURIComponent(lastId)}`;
    const brand = localStorage.getItem('last_brand') || '';
    const hint = document.createElement('div');
    hint.className = 'alert alert-info visible';
    hint.innerHTML = `Последний анализ${brand ? ' — ' + brand : ''}: <a href="${reviewUrl}" style="font-weight:600;color:var(--primary)">Открыть страницу проверки →</a>`;
    document.querySelector('.page-container').insertBefore(hint, document.getElementById('vendorForm'));
  }
});
