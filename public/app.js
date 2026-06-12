// Chinese Image Translator - Frontend Application
(function () {
  'use strict';

  // ============ DOM ELEMENTS ============
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const batchBtn = document.getElementById('batch-btn');
  const batchInput = document.getElementById('batch-input');
  const uploadSection = document.getElementById('upload-section');
  const processingSection = document.getElementById('processing-section');
  const resultSection = document.getElementById('result-section');
  const batchResultsSection = document.getElementById('batch-results-section');
  const errorSection = document.getElementById('error-section');
  const progressFill = document.getElementById('progress-fill');
  const progressLabel = document.getElementById('progress-label');
  const statusText = document.getElementById('status-text');
  const statusDot = document.querySelector('.status-dot');

  // ============ STATE ============
  let currentResult = null;
  let batchResults = [];

  // ============ INIT ============
  async function init() {
    setupEventListeners();
    await checkApiHealth();
  }

  function setupEventListeners() {
    // Single file upload
    dropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) handleSingleFile(e.target.files[0]);
    });

    // Drag and drop
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('dragover');
    });
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      if (e.dataTransfer.files.length > 0) handleSingleFile(e.dataTransfer.files[0]);
    });

    // Batch upload
    batchBtn.addEventListener('click', () => batchInput.click());
    batchInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) handleBatchFiles(Array.from(e.target.files));
    });

    // Action buttons
    document.getElementById('copy-btn').addEventListener('click', copyResults);
    document.getElementById('csv-btn').addEventListener('click', downloadCSV);
    document.getElementById('new-btn').addEventListener('click', resetToUpload);
    document.getElementById('batch-csv-btn').addEventListener('click', downloadBatchCSV);
    document.getElementById('batch-new-btn').addEventListener('click', resetToUpload);
    document.getElementById('retry-btn').addEventListener('click', resetToUpload);
  }

  // ============ API HEALTH CHECK ============
  async function checkApiHealth() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      if (data.configured) {
        statusDot.classList.add('connected');
        statusText.textContent = 'Connected — Ready to translate';
      } else {
        statusDot.classList.add('error');
        statusText.textContent = 'API key not configured';
      }
    } catch (error) {
      statusDot.classList.add('error');
      statusText.textContent = 'Server not running';
    }
  }

  // ============ SINGLE FILE HANDLING ============
  async function handleSingleFile(file) {
    if (!validateFile(file)) return;

    showSection('processing');
    updateProgress(10, 'Uploading image...');

    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('promptType', 'accounting');

      updateProgress(30, 'Sending to Claude Vision...');

      const res = await fetch('/api/translate-image', {
        method: 'POST',
        body: formData
      });

      updateProgress(70, 'Reading Chinese text...');

      const data = await res.json();

      updateProgress(90, 'Translating to English...');

      if (!data.success) {
        throw new Error(data.error || 'Unknown error');
      }

      currentResult = data.result;
      currentResult._file = file.name;

      updateProgress(100, 'Done!');
      setTimeout(() => renderResult(data.result), 500);

    } catch (error) {
      console.error('Error:', error);
      showError(error.message);
    }
  }

  // ============ BATCH FILE HANDLING ============
  async function handleBatchFiles(files) {
    const validFiles = files.filter(f => validateFile(f, true));
    if (validFiles.length === 0) return;

    showSection('processing');
    batchResults = [];

    const formData = new FormData();
    validFiles.forEach(f => formData.append('images', f));
    formData.append('promptType', 'accounting');

    try {
      updateProgress(10, `Uploading ${validFiles.length} images...`);

      const res = await fetch('/api/translate-batch', {
        method: 'POST',
        body: formData
      });

      updateProgress(60, 'Processing images...');

      const data = await res.json();

      updateProgress(90, 'Finishing up...');

      if (!data.success) {
        throw new Error(data.error || 'Batch processing failed');
      }

      batchResults = data.results;
      updateProgress(100, 'Done!');
      setTimeout(() => renderBatchResults(data), 500);

    } catch (error) {
      console.error('Batch error:', error);
      showError(error.message);
    }
  }

  // ============ FILE VALIDATION ============
  function validateFile(file, silent = false) {
    const maxSize = 10 * 1024 * 1024; // 10MB
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

    if (!allowedTypes.includes(file.type)) {
      if (!silent) showError('Please upload a JPG, PNG, WEBP, or GIF image.');
      return false;
    }
    if (file.size > maxSize) {
      if (!silent) showError('File is too large. Maximum size is 10MB.');
      return false;
    }
    return true;
  }

  // ============ RENDER RESULT ============
  function renderResult(result) {
    showSection('result');

    // Summary card
    const docType = (result.document_type || 'other').toUpperCase();
    document.getElementById('doc-type-badge').textContent = docType;

    const confidence = result.confidence || 'medium';
    const confBadge = document.getElementById('confidence-badge');
    confBadge.textContent = confidence === 'high' ? 'HIGH ACCURACY' : confidence === 'medium' ? 'MEDIUM' : 'LOW';
    confBadge.className = 'badge confidence' + (confidence === 'low' ? ' low' : '');

    document.getElementById('summary-text').textContent = result.summary || 'Document analyzed';

    // Transaction type
    const txType = result.transaction_type;
    if (txType && txType !== 'unknown') {
      const txCard = document.getElementById('transaction-card');
      const txDiv = document.getElementById('transaction-type');
      const labels = {
        expense: '📤 EXPENSE — Money Going Out',
        income: '📥 INCOME — Money Coming In',
        transfer: '🔄 TRANSFER',
        refund: '💰 REFUND — Money Returned'
      };
      txDiv.textContent = labels[txType] || txType.toUpperCase();
      txDiv.className = 'transaction-type ' + txType;
      txCard.style.display = 'block';
    }

    // Amounts
    const amounts = result.amounts || {};
    const hasAmounts = Object.values(amounts).some(a => a && a.value);
    if (hasAmounts) {
      const grid = document.getElementById('amounts-grid');
      grid.innerHTML = '';

      // Total amount first (most important)
      if (amounts.total && amounts.total.value) {
        const totalItem = createAmountElement(
          amounts.total.label_en || 'TOTAL',
          amounts.total.value,
          amounts.total.currency || 'CNY',
          'total',
          txType
        );
        grid.appendChild(totalItem);
      }

      // Other amounts
      const otherAmounts = ['subtotal', 'shipping', 'discount', 'tax', 'service_fee'];
      for (const key of otherAmounts) {
        const amt = amounts[key];
        if (amt && amt.value) {
          const item = createAmountElement(
            amt.label_en || key.replace('_', ' ').toUpperCase(),
            amt.value,
            amt.currency || 'CNY',
            key,
            txType
          );
          grid.appendChild(item);
        }
      }

      document.getElementById('amount-card').style.display = 'block';
    }

    // Reference numbers
    const numbers = result.numbers || result.reference_numbers || {};
    const hasNumbers = Object.values(numbers).some(n => n && (n.value || typeof n === 'string') && (typeof n === 'string' ? n : n.value));
    if (hasNumbers) {
      const grid = document.getElementById('numbers-grid');
      grid.innerHTML = '';

      for (const [key, num] of Object.entries(numbers)) {
        const value = typeof num === 'string' ? num : (num.value || '');
        if (!value) continue;
        const label = typeof num === 'string' ? key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : (num.label_en || key);

        const item = document.createElement('div');
        item.className = 'number-item';
        item.innerHTML = `
          <span class="number-label">${escapeHtml(label)}</span>
          <span class="number-value">${escapeHtml(value)}</span>
        `;
        grid.appendChild(item);
      }

      document.getElementById('numbers-card').style.display = 'block';
    }

    // Items
    const items = result.items || result.line_items || [];
    if (items.length > 0) {
      const list = document.getElementById('items-list');
      list.innerHTML = '';

      for (const item of items) {
        const row = document.createElement('div');
        row.className = 'item-row';
        const name = item.name_en || item.description_en || 'Item';
        const qty = item.quantity || '';
        const unitPrice = item.unit_price ? formatCurrency(item.unit_price, 'CNY') : '';
        const total = item.total ? formatCurrency(item.total, 'CNY') : '';

        row.innerHTML = `
          <span class="item-name">${escapeHtml(name)}</span>
          <span class="item-qty">${qty ? '×' + qty : ''}</span>
          <span class="item-price">${unitPrice}</span>
          <span class="item-total">${total}</span>
        `;
        list.appendChild(row);
      }

      document.getElementById('items-card').style.display = 'block';
    }

    // Dates
    const dates = result.dates || {};
    const hasDates = Object.values(dates).some(d => d && (d.value || typeof d === 'string'));
    if (hasDates) {
      const grid = document.getElementById('dates-grid');
      grid.innerHTML = '';

      for (const [key, date] of Object.entries(dates)) {
        const value = typeof date === 'string' ? date : (date.value || '');
        if (!value) continue;
        const label = typeof date === 'string' ? key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : (date.label_en || key);

        const item = document.createElement('div');
        item.className = 'date-item';
        item.innerHTML = `
          <span class="date-label">${escapeHtml(label)}</span>
          <span class="date-value">${escapeHtml(value)}</span>
        `;
        grid.appendChild(item);
      }

      document.getElementById('dates-card').style.display = 'block';
    }

    // Details (status, parties, logistics, other fields)
    const details = [];
    if (result.status && (result.status.value_en || result.status.en)) {
      details.push({ label: 'Status', value: result.status.value_en || result.status.en });
    }
    if (result.parties) {
      if (result.parties.seller && (result.parties.seller.en || result.parties.seller.name_en)) {
        details.push({ label: 'Seller', value: result.parties.seller.en || result.parties.seller.name_en });
      }
      if (result.parties.buyer && (result.parties.buyer.en || result.parties.buyer.name_en)) {
        details.push({ label: 'Buyer', value: result.parties.buyer.en || result.parties.buyer.name_en });
      }
    }
    if (result.logistics) {
      if (result.logistics.company && (result.logistics.company.en)) {
        details.push({ label: 'Logistics', value: result.logistics.company.en });
      }
      if (result.logistics.method) {
        details.push({ label: 'Delivery Method', value: result.logistics.method.en || result.logistics.method });
      }
      if (result.logistics.address && (result.logistics.address.en || result.logistics.address)) {
        details.push({ label: 'Address', value: result.logistics.address.en || result.logistics.address });
      }
    }
    if (result.other_fields && Array.isArray(result.other_fields)) {
      for (const field of result.other_fields) {
        if (field.value_en || field.value_cn) {
          details.push({ label: field.label_en || field.label_cn, value: field.value_en || field.value_cn });
        }
      }
    }

    if (details.length > 0) {
      const grid = document.getElementById('details-grid');
      grid.innerHTML = '';

      for (const detail of details) {
        const item = document.createElement('div');
        item.className = 'detail-item';
        item.innerHTML = `
          <span class="detail-label">${escapeHtml(detail.label)}</span>
          <span class="detail-value">${escapeHtml(detail.value)}</span>
        `;
        grid.appendChild(item);
      }

      document.getElementById('details-card').style.display = 'block';
    }

    // Full translation
    const fullText = result.full_text_en || result.full_translation;
    if (fullText) {
      document.getElementById('full-translation').textContent = fullText;
      document.getElementById('translation-card').style.display = 'block';
    }
  }

  // ============ RENDER BATCH RESULTS ============
  function renderBatchResults(data) {
    showSection('batch-results');

    document.getElementById('batch-summary-text').textContent =
      `${data.processed} of ${data.total} images processed successfully`;

    const list = document.getElementById('batch-results-list');
    list.innerHTML = '';

    for (const result of data.results) {
      const item = document.createElement('div');
      item.className = 'batch-item';

      const statusClass = result._success ? 'success' : 'error';
      const statusLabel = result._success ? '✓ Done' : '✗ Failed';

      let content = '';
      if (result._success) {
        const amounts = result.amounts || {};
        const total = amounts.total ? formatCurrency(amounts.total.value, amounts.total.currency || 'CNY') : '';
        const txType = result.transaction_type || '';
        const txLabel = { expense: 'Expense', income: 'Income', transfer: 'Transfer', refund: 'Refund' }[txType] || '';

        content = `
          <p style="font-size:20px;color:var(--text-secondary);margin-bottom:8px;">${escapeHtml(result.summary || '')}</p>
          ${total ? `<p style="font-size:32px;font-weight:800;color:${txType === 'income' ? 'var(--accent-green)' : 'var(--accent-red)'};">${total}</p>` : ''}
          ${txLabel ? `<p style="font-size:20px;color:var(--text-secondary);">${txLabel}</p>` : ''}
        `;
      } else {
        content = `<p style="font-size:20px;color:var(--accent-red);">${escapeHtml(result._error || 'Processing failed')}</p>`;
      }

      item.innerHTML = `
        <div class="batch-item-header">
          <span class="batch-item-file">${escapeHtml(result._file || 'Unknown')}</span>
          <span class="batch-item-status ${statusClass}">${statusLabel}</span>
        </div>
        ${content}
      `;
      list.appendChild(item);
    }
  }

  // ============ HELPER FUNCTIONS ============
  function createAmountElement(label, value, currency, key, txType) {
    const item = document.createElement('div');
    item.className = 'amount-item';

    const isTotal = key === 'total';
    const isDiscount = key === 'discount';
    let colorClass = '';
    if (isTotal) {
      colorClass = txType === 'income' ? 'income' : 'expense';
    } else if (isDiscount) {
      colorClass = 'income'; // Discount saves money
    }

    const prefix = isDiscount ? '-' : '';
    const formatted = `${prefix}${formatCurrency(value, currency)}`;

    item.innerHTML = `
      <span class="amount-label">${escapeHtml(label)}</span>
      <span class="amount-value ${isTotal ? 'total' : ''} ${colorClass}">${formatted}</span>
    `;
    return item;
  }

  function formatCurrency(value, currency = 'CNY') {
    if (value === null || value === undefined || value === '') return '';
    const num = parseFloat(value);
    if (isNaN(num)) return String(value);

    const symbols = { CNY: '¥', USD: '$', MYR: 'RM', EUR: '€', GBP: '£', JPY: '¥' };
    const symbol = symbols[currency] || currency + ' ';
    return `${symbol}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
  }

  // ============ UI STATE MANAGEMENT ============
  function showSection(section) {
    uploadSection.style.display = 'none';
    processingSection.style.display = 'none';
    resultSection.style.display = 'none';
    batchResultsSection.style.display = 'none';
    errorSection.style.display = 'none';

    switch (section) {
      case 'upload': uploadSection.style.display = 'block'; break;
      case 'processing': processingSection.style.display = 'block'; break;
      case 'result': resultSection.style.display = 'block'; break;
      case 'batch-results': batchResultsSection.style.display = 'block'; break;
      case 'error': errorSection.style.display = 'block'; break;
    }
  }

  function updateProgress(percent, label) {
    progressFill.style.width = percent + '%';
    if (label) progressLabel.textContent = label;
  }

  function showError(message, hint = '') {
    showSection('error');
    document.getElementById('error-text').textContent = message;
    document.getElementById('error-hint').textContent = hint || 'Please try again with a clearer image.';
  }

  function resetToUpload() {
    currentResult = null;
    batchResults = [];
    fileInput.value = '';
    batchInput.value = '';
    updateProgress(0, 'Preparing...');

    // Reset all result cards
    document.getElementById('amount-card').style.display = 'none';
    document.getElementById('transaction-card').style.display = 'none';
    document.getElementById('numbers-card').style.display = 'none';
    document.getElementById('items-card').style.display = 'none';
    document.getElementById('dates-card').style.display = 'none';
    document.getElementById('details-card').style.display = 'none';
    document.getElementById('translation-card').style.display = 'none';

    showSection('upload');
  }

  // ============ EXPORT FUNCTIONS ============
  function copyResults() {
    if (!currentResult) return;

    const lines = [];
    lines.push(`Document: ${currentResult.summary || currentResult.document_type}`);
    lines.push(`Type: ${currentResult.transaction_type || 'unknown'}`);
    lines.push('');

    const amounts = currentResult.amounts || {};
    if (amounts.total) {
      lines.push(`Total: ${formatCurrency(amounts.total.value, amounts.total.currency)}`);
    }

    const numbers = currentResult.numbers || currentResult.reference_numbers || {};
    for (const [key, num] of Object.entries(numbers)) {
      const value = typeof num === 'string' ? num : (num.value || '');
      if (value) lines.push(`${key.replace(/_/g, ' ')}: ${value}`);
    }

    if (currentResult.full_text_en || currentResult.full_translation) {
      lines.push('');
      lines.push('Full Translation:');
      lines.push(currentResult.full_text_en || currentResult.full_translation);
    }

    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      const btn = document.getElementById('copy-btn');
      btn.textContent = '✓ Copied!';
      setTimeout(() => { btn.textContent = '📋 Copy All'; }, 2000);
    });
  }

  function downloadCSV() {
    if (!currentResult) return;
    const csv = resultToCSV(currentResult);
    downloadFile(csv, 'translation-result.csv', 'text/csv');
  }

  function downloadBatchCSV() {
    if (!batchResults.length) return;

    let csv = 'File,Document Type,Transaction Type,Summary,Total Amount,Currency,Order Number,Tracking Number,Full Translation\n';

    for (const result of batchResults) {
      if (!result._success) continue;
      const amounts = result.amounts || {};
      const numbers = result.numbers || result.reference_numbers || {};
      const row = [
        csvEscape(result._file || ''),
        csvEscape(result.document_type || ''),
        csvEscape(result.transaction_type || ''),
        csvEscape(result.summary || ''),
        amounts.total ? amounts.total.value : '',
        amounts.total ? amounts.total.currency : '',
        csvEscape(numbers.order_number ? (typeof numbers.order_number === 'string' ? numbers.order_number : numbers.order_number.value || '') : ''),
        csvEscape(numbers.tracking_number ? (typeof numbers.tracking_number === 'string' ? numbers.tracking_number : numbers.tracking_number.value || '') : ''),
        csvEscape(result.full_text_en || result.full_translation || '')
      ];
      csv += row.join(',') + '\n';
    }

    downloadFile(csv, 'batch-results.csv', 'text/csv');
  }

  function resultToCSV(result) {
    let csv = 'Field,Label,Value\n';
    csv += `Document Type,Document Type,${csvEscape(result.document_type || '')}\n`;
    csv += `Transaction Type,Transaction Type,${csvEscape(result.transaction_type || '')}\n`;
    csv += `Summary,Summary,${csvEscape(result.summary || '')}\n`;

    const amounts = result.amounts || {};
    for (const [key, amt] of Object.entries(amounts)) {
      if (amt && amt.value) {
        csv += `Amount,${csvEscape(amt.label_en || key)},${amt.value} ${amt.currency || 'CNY'}\n`;
      }
    }

    const numbers = result.numbers || result.reference_numbers || {};
    for (const [key, num] of Object.entries(numbers)) {
      const value = typeof num === 'string' ? num : (num.value || '');
      const label = typeof num === 'string' ? key : (num.label_en || key);
      if (value) csv += `Number,${csvEscape(label)},${csvEscape(value)}\n`;
    }

    const items = result.items || result.line_items || [];
    for (const item of items) {
      csv += `Item,${csvEscape(item.name_en || item.description_en || '')},${item.quantity || ''}×${item.unit_price || ''}=${item.total || ''}\n`;
    }

    if (result.full_text_en || result.full_translation) {
      csv += `Full Translation,Full Translation,${csvEscape(result.full_text_en || result.full_translation)}\n`;
    }

    return csv;
  }

  function csvEscape(value) {
    if (!value) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ============ START ============
  init();
})();
