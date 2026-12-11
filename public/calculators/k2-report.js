/* K2 Financials: "Email me my report" for the embedded calculators.
   - Adds an "Email me my report" button next to each calculator's Copy/Export button.
   - Builds a K2-branded PDF from the calculator's own summary (and chart), or, for the
     home-buyer optimizer, captures its existing branded PDF instead of downloading it.
   - Sends the PDF to the K2 edge function, which emails it to the visitor and to Sudhir
     and records the lead in Supabase. Nothing is downloaded or stored in the browser. */
(function () {
  var FUNCTION_URL = 'https://qhqwbepmazryibyfcogu.supabase.co/functions/v1/contact';
  var TOOL = (location.pathname.match(/\/calculators\/([a-z0-9-]+)\.html/) || [])[1] || '';
  var TOOLS = {
    't4-vs-t5': { title: 'Salary (T4) vs. Dividend (T5) Calculator', anchor: 'copySummaryBtn', copy: 'copySummaryBtn', chart: 'optimizationChart' },
    'personal-tax': { title: 'Personal Tax, RRSP/FHSA & RRSP Room Estimator', anchor: 'copySummaryBtn', copy: 'copySummaryBtn', chart: 'comparisonSvg' },
    'fhsa-couples': { title: 'First-Time Home Buyer FHSA & RRSP Optimizer for Couples', anchor: 'downloadPdfBtn', copy: 'copyPlanBtn', nativePdf: 'downloadPdfBtn' },
    'wealth-growth': { title: 'Wealth Growth Estimator', anchor: 'exportCsvBtn', csv: 'exportCsvBtn', chart: 'growthSvg' },
  };
  var CONSENT = 'I agree to receive occasional emails from K2 Financials. I can unsubscribe anytime.';
  var cfg = TOOLS[TOOL];
  if (!cfg) return;

  // ---------- helpers ----------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'style') node.style.cssText = attrs[key];
      else if (key === 'text') node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) { node.appendChild(child); });
    return node;
  }
  function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  function loadJsPdf() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = '/calculators/vendor/jspdf.umd.min.js';
      script.onload = function () { resolve(window.jspdf.jsPDF); };
      script.onerror = function () { reject(new Error('Could not load the PDF library')); };
      document.head.appendChild(script);
    });
  }
  var logoPromise = null;
  function loadLogo() {
    if (!logoPromise) {
      logoPromise = fetch('/calculators/k2-logo-pdf.png')
        .then(function (r) { if (!r.ok) throw new Error('logo'); return r.blob(); })
        .then(function (blob) {
          return new Promise(function (resolve) {
            var reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = function () { resolve(null); };
            reader.readAsDataURL(blob);
          });
        })
        .catch(function () { return null; });
    }
    return logoPromise;
  }
  function selectText(id) {
    var select = document.getElementById(id);
    if (!select || !select.options || select.selectedIndex < 0) return '';
    return select.options[select.selectedIndex].text.replace(/\s+/g, ' ').trim();
  }
  // Hide the calculator's own "copied to clipboard" toast while we borrow its summary.
  function muteToast(ms) {
    var toast = document.getElementById('toast');
    if (!toast) return;
    toast.style.visibility = 'hidden';
    setTimeout(function () { toast.style.visibility = ''; }, ms);
  }

  // Run the calculator's own "Copy summary" and capture the text instead of the clipboard.
  function captureCopyText(buttonId) {
    var button = document.getElementById(buttonId);
    if (!button) return '';
    var captured = '';
    var original = document.execCommand;
    document.execCommand = function (command) {
      if (String(command).toLowerCase() === 'copy') {
        var areas = document.querySelectorAll('body > textarea');
        if (areas.length) captured = areas[areas.length - 1].value;
        return true;
      }
      return original.apply(document, arguments);
    };
    muteToast(3500);
    try { button.click(); } finally { document.execCommand = original; }
    return captured;
  }

  // Run the calculator's own CSV export and capture the file instead of downloading it.
  function captureCsv(buttonId) {
    var button = document.getElementById(buttonId);
    if (!button) return Promise.resolve('');
    var blob = null;
    var originalCreate = URL.createObjectURL;
    var originalClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (obj) { blob = obj; return originalCreate.call(URL, obj); };
    HTMLAnchorElement.prototype.click = function () {};
    try { button.click(); } finally {
      URL.createObjectURL = originalCreate;
      HTMLAnchorElement.prototype.click = originalClick;
    }
    return blob && blob.text ? blob.text() : Promise.resolve('');
  }

  // Run the calculator's own branded PDF generator and capture it instead of saving.
  function captureNativePdf(buttonId, jsPDF) {
    return new Promise(function (resolve, reject) {
      var button = document.getElementById(buttonId);
      if (!button) return reject(new Error('PDF button not found'));
      var api = jsPDF.API;
      var originalSave = api.save;
      var done = false;
      api.save = function () {
        done = true;
        api.save = originalSave;
        resolve(this.output('datauristring'));
        return this;
      };
      button.click();
      setTimeout(function () {
        if (!done) { api.save = originalSave; reject(new Error('The report could not be created')); }
      }, 15000);
    });
  }

  // Canvas -> JPEG on a white background (keeps the emailed PDF small).
  function toJpeg(canvas) {
    var copy = document.createElement('canvas');
    var maxW = 1600;
    var k = Math.min(1, maxW / canvas.width);
    copy.width = Math.round(canvas.width * k);
    copy.height = Math.round(canvas.height * k);
    var ctx = copy.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, copy.width, copy.height);
    ctx.drawImage(canvas, 0, 0, copy.width, copy.height);
    return copy.toDataURL('image/jpeg', 0.82);
  }

  // Chart (canvas or SVG) -> JPEG data URL + aspect ratio.
  function chartImage(id) {
    var node = document.getElementById(id);
    if (!node) return Promise.resolve(null);
    if (node.tagName === 'CANVAS') {
      try { return Promise.resolve({ url: toJpeg(node), ratio: node.height / node.width }); } catch (e) { return Promise.resolve(null); }
    }
    if (node.tagName.toLowerCase() !== 'svg') return Promise.resolve(null);
    return new Promise(function (resolve) {
      try {
        var box = node.getBoundingClientRect();
        var width = Math.max(1, Math.round(box.width));
        var height = Math.max(1, Math.round(box.height));
        var clone = node.cloneNode(true);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', width);
        clone.setAttribute('height', height);
        // Inline computed colours/fonts so the image matches the screen.
        var src = node.querySelectorAll('*');
        var dst = clone.querySelectorAll('*');
        for (var i = 0; i < src.length; i++) {
          var cs = getComputedStyle(src[i]);
          dst[i].setAttribute('style', 'fill:' + cs.fill + ';stroke:' + cs.stroke + ';stroke-width:' + cs.strokeWidth + ';opacity:' + cs.opacity + ';font-family:Helvetica,Arial,sans-serif;font-size:' + cs.fontSize + ';font-weight:' + cs.fontWeight + ';stroke-dasharray:' + cs.strokeDasharray);
        }
        var data = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
        var img = new Image();
        img.onload = function () {
          var scale = 1.6;
          var canvas = document.createElement('canvas');
          canvas.width = width * scale;
          canvas.height = height * scale;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve({ url: canvas.toDataURL('image/jpeg', 0.82), ratio: height / width });
        };
        img.onerror = function () { resolve(null); };
        img.src = data;
      } catch (e) {
        resolve(null);
      }
    });
  }

  // ---------- branded PDF for calculators without their own ----------
  function buildPdf(jsPDF, data) {
    var doc = new jsPDF({ unit: 'mm', format: 'letter', compress: true });
    var W = doc.internal.pageSize.getWidth();
    var H = doc.internal.pageSize.getHeight();
    var M = 16;
    var y = 0;
    var dark = [15, 47, 45];
    var teal = [30, 85, 82];
    var mint = [61, 220, 132];
    var muted = [100, 117, 114];

    function header() {
      doc.setFillColor(dark[0], dark[1], dark[2]);
      doc.rect(0, 0, W, 26, 'F');
      doc.setFillColor(mint[0], mint[1], mint[2]);
      doc.rect(0, 26, W, 1.2, 'F');
      var textX = M;
      if (data.logo) {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(M, 4.5, 17, 17, 3, 3, 'F');
        doc.addImage(data.logo, 'PNG', M + 1.5, 6, 14, 14, 'k2logo', 'FAST');
        textX = M + 21;
      }
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text('K2 Financials', textX, 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(200, 225, 218);
      doc.text('TAX  ·  INVESTMENTS  ·  INSURANCE', textX, 19);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(255, 255, 255);
      doc.text('Sudhir Suru', W - M, 11.5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(200, 225, 218);
      doc.text('Financial Advisor', W - M, 16, { align: 'right' });
      doc.text('k2financials.com  ·  437-374-7679', W - M, 20.5, { align: 'right' });
      y = 38;
    }
    function ensure(space) {
      if (y + space > H - 22) { doc.addPage(); header(); }
    }
    function sectionTitle(text) {
      ensure(14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(teal[0], teal[1], teal[2]);
      doc.text(text.toUpperCase(), M, y);
      y += 3;
      doc.setDrawColor(226, 240, 235);
      doc.setLineWidth(0.4);
      doc.line(M, y, W - M, y);
      y += 6;
    }

    header();
    doc.setTextColor(dark[0], dark[1], dark[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.splitTextToSize(data.title, W - 2 * M).forEach(function (line) { doc.text(line, M, y); y += 7; });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(muted[0], muted[1], muted[2]);
    var metaLine = ['Prepared for ' + data.fullName, 'Prepared by Sudhir Suru'].concat(data.meta).concat(['Generated ' + new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' })]).join('   ·   ');
    doc.splitTextToSize(metaLine, W - 2 * M).forEach(function (line) { doc.text(line, M, y); y += 5; });
    y += 5;

    // Key results: "Label: value | Label: value" lines become rows.
    if (data.rows.length) {
      sectionTitle('Your results');
      doc.setFontSize(9.5);
      data.rows.forEach(function (row, index) {
        var labelLines = doc.splitTextToSize(row[0], 92);
        var valueLines = doc.splitTextToSize(row[1], W - 2 * M - 100);
        var h = Math.max(labelLines.length, valueLines.length) * 4.6 + 3.4;
        ensure(h);
        if (index % 2 === 0) {
          doc.setFillColor(247, 245, 240);
          doc.rect(M, y - 4.2, W - 2 * M, h, 'F');
        }
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(60, 72, 70);
        doc.text(labelLines, M + 3, y);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(dark[0], dark[1], dark[2]);
        doc.text(valueLines, W - M - 3, y, { align: 'right' });
        y += h;
      });
      y += 4;
    }

    if (data.chart) {
      var chartW = W - 2 * M;
      var chartH = Math.min(chartW * data.chart.ratio, 110);
      var drawW = chartH / data.chart.ratio;
      sectionTitle(data.chartTitle || 'Chart');
      ensure(chartH + 4);
      doc.addImage(data.chart.url, 'JPEG', M + (chartW - drawW) / 2, y, drawW, chartH, undefined, 'FAST');
      y += chartH + 8;
    }

    if (data.table && data.table.length > 1) {
      sectionTitle(data.tableTitle || 'Details');
      var cols = data.table[0].length;
      var colW = (W - 2 * M) / cols;
      doc.setFontSize(7.5);
      data.table.forEach(function (cells, index) {
        ensure(6);
        if (index === 0) {
          doc.setFillColor(dark[0], dark[1], dark[2]);
          doc.rect(M, y - 4, W - 2 * M, 6, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
        } else {
          if (index % 2 === 0) { doc.setFillColor(247, 245, 240); doc.rect(M, y - 4, W - 2 * M, 6, 'F'); }
          doc.setTextColor(40, 52, 50);
          doc.setFont('helvetica', 'normal');
        }
        cells.forEach(function (cell, c) {
          var text = doc.splitTextToSize(String(cell), colW - 2)[0] || '';
          doc.text(text, M + c * colW + (c === 0 ? 1.5 : colW - 1.5), y, { align: c === 0 ? 'left' : 'right' });
        });
        y += 6;
      });
      y += 4;
    }

    sectionTitle('Next step');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(40, 52, 50);
    doc.splitTextToSize('Want to walk through these numbers? Book a free consultation with Sudhir Suru at k2financials.com or call 437-374-7679.', W - 2 * M).forEach(function (line) { ensure(5); doc.text(line, M, y); y += 5; });

    var pages = doc.getNumberOfPages();
    for (var p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      var disclaimer = 'For illustration only. Estimates are not tax, legal or financial advice.' + (data.year ? ' Tax year ' + data.year + (data.year > 2026 ? ' uses projected rates.' : data.year < 2026 ? '; some provincial figures are estimated.' : '.') : '');
      doc.text(doc.splitTextToSize(disclaimer, W - 2 * M - 40), M, H - 12);
      doc.text('Sudhir Suru · K2 Financials', W - M, H - 12, { align: 'right' });
      doc.text('Page ' + p + ' of ' + pages, W - M, H - 8.5, { align: 'right' });
    }
    return doc.output('datauristring');
  }

  function splitOutsideParens(line) {
    var parts = []; var depth = 0; var cur = '';
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '(') depth++;
      if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === '|' && depth === 0) { parts.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
  }

  // "Label: value | Label: value" summary lines -> [label, value] rows.
  function summaryRows(text) {
    var rows = [];
    text.split('\n').slice(1).forEach(function (line) {
      if (!line.trim() || /^[-=]{5,}$/.test(line.trim())) return;
      splitOutsideParens(line).forEach(function (part) {
        var idx = part.indexOf(': ');
        if (idx > 0) rows.push([part.slice(0, idx).trim(), part.slice(idx + 2).trim()]);
        else rows.push([part.trim(), '']);
      });
    });
    return rows;
  }
  function csvRows(text) {
    return text.trim().split(/\r?\n/).map(function (line) {
      var out = []; var cur = ''; var quoted = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (ch === '"') { quoted = !quoted; continue; }
        if (ch === ',' && !quoted) { out.push(cur); cur = ''; continue; }
        cur += ch;
      }
      out.push(cur);
      return out;
    });
  }
  function money(n) { return '$' + Math.round(Number(n) || 0).toLocaleString('en-CA'); }

  // Collect everything for the report: { pdf, summary, province, year }.
  function prepare() {
    var province = selectText('provinceSelect');
    var yearValue = document.getElementById('yearSelect') ? parseInt(document.getElementById('yearSelect').value, 10) : null;
    var meta = [];
    if (province) meta.push(province);
    if (yearValue) meta.push('Tax year ' + yearValue);

    return Promise.all([loadJsPdf(), loadLogo()]).then(function (loaded) {
      var jsPDF = loaded[0];
      var logo = loaded[1];
      if (cfg.nativePdf) {
        var planText = captureCopyText(cfg.copy);
        return captureNativePdf(cfg.nativePdf, jsPDF).then(function (pdf) {
          return { pdf: pdf, summary: planText, province: province, year: yearValue };
        });
      }
      if (cfg.csv) {
        return captureCsv(cfg.csv).then(function (csv) {
          var table = csvRows(csv);
          var head = table[0] || [];
          var last = table[table.length - 1] || [];
          var rows = [];
          var fields = [
            ['Starting corpus (lump sum)', 'corpusInput', true],
            ['Recurring deposit', 'depositInput', true],
            ['Frequency', 'frequencySelect', false],
            ['Annual contribution step-up', 'stepUpInput', '%'],
            ['Contribution period (years)', 'contribYearsInput', ''],
            ['Expected annual gross return', 'grossReturnInput', '%'],
            ['Annual fee / MER', 'feeInput', '%'],
            ['Expected inflation', 'inflationInput', '%'],
          ];
          fields.forEach(function (f) {
            var node = document.getElementById(f[1]);
            if (!node) return;
            var value = node.tagName === 'SELECT' ? selectText(f[1]) : node.value;
            rows.push([f[0], f[2] === true ? money(value) : value + (f[2] || '')]);
          });
          var col = function (name) { return head.indexOf(name); };
          if (head.length && last.length) {
            [['Total contributed', 'Cumulative_Principal'], ['Final balance', 'Ending_Balance_Nominal'], ["Final balance in today's dollars", 'Ending_Balance_Real']].forEach(function (pair) {
              var i = col(pair[1]);
              if (i >= 0) rows.push([pair[0] + ' (' + last[0] + ')', money(last[i])]);
            });
          }
          // Schedule: the most useful columns, formatted as dollars.
          var pick = [['Year', 'Year', false], ['Phase', 'Phase', false], ['Annual deposit', 'Annual_Deposit', true], ['Total contributed', 'Cumulative_Principal', true], ['Growth this year', 'Annual_Net_Growth', true], ['Fees', 'Annual_Fee_Drag', true], ['Balance', 'Ending_Balance_Nominal', true], ["Today's $", 'Ending_Balance_Real', true]]
            .filter(function (c) { return col(c[1]) >= 0; });
          var schedule = [pick.map(function (c) { return c[0]; })].concat(table.slice(1, 61).map(function (r) {
            return pick.map(function (c) { var v = r[col(c[1])]; return c[2] ? money(v) : v; });
          }));
          var summary = rows.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n');
          return chartImage(cfg.chart).then(function (chart) {
            var pdf = buildPdf(jsPDF, {
              title: cfg.title, fullName: state.fullName, meta: meta, year: null, rows: rows, logo: logo,
              chart: chart, chartTitle: 'Growth over time', table: schedule, tableTitle: 'Year-by-year schedule',
            });
            return { pdf: pdf, summary: summary, province: '', year: null };
          });
        });
      }
      var text = captureCopyText(cfg.copy);
      return chartImage(cfg.chart).then(function (chart) {
        var pdf = buildPdf(jsPDF, {
          title: cfg.title, fullName: state.fullName, meta: meta, year: yearValue, rows: summaryRows(text), logo: logo,
          chart: chart, chartTitle: TOOL === 't4-vs-t5' ? 'Tax & net cash by salary / dividend mix' : 'Impact of RRSP & FHSA contributions',
        });
        return { pdf: pdf, summary: text, province: province, year: yearValue };
      });
    });
  }

  // ---------- UI ----------
  var state = { fullName: '' };
  var anchor = document.getElementById(cfg.anchor);
  if (!anchor) return;

  var openButton = el('button', { type: 'button', class: anchor.className, 'data-k2': 'email-report', style: 'background:#3ddc84;color:#0f2f2d;border-color:#3ddc84;font-weight:700;' });
  openButton.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin-right:6px;vertical-align:-2px"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="m3 7 9 6 9-6"></path></svg>Email me my report';
  anchor.insertAdjacentElement('afterend', openButton);
  // The home-buyer optimizer emails its PDF instead of downloading it.
  if (cfg.nativePdf) anchor.style.display = 'none';
  // "Copy summary" isn't offered to visitors; the report reads the same figures from it behind the scenes.
  if (cfg.copy) {
    var copyButton = document.getElementById(cfg.copy);
    if (copyButton) copyButton.style.display = 'none';
  }

  var input = 'width:100%;box-sizing:border-box;border:1px solid #d5dcd9;border-radius:12px;padding:11px 13px;font:inherit;font-size:15px;color:#0f2f2d;background:#fff;';
  var label = 'display:block;font-size:12px;font-weight:700;letter-spacing:.04em;color:#1e5552;margin-bottom:6px;';
  var nameInput = el('input', { type: 'text', name: 'fullName', autocomplete: 'name', maxlength: '120', required: 'required', style: input });
  var emailInput = el('input', { type: 'email', name: 'email', autocomplete: 'email', maxlength: '254', required: 'required', style: input });
  var newsletterBox = el('input', { type: 'checkbox', name: 'newsletter', style: 'width:18px;height:18px;margin:2px 0 0;accent-color:#1e5552;flex-shrink:0;' });
  var honeypot = el('input', { type: 'text', name: 'company', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true', style: 'position:absolute;left:-9999px;width:1px;height:1px;' });
  var status = el('p', { role: 'status', style: 'margin:0;font-size:14px;line-height:1.5;min-height:0;' });
  var sendButton = el('button', { type: 'submit', style: 'border:0;border-radius:999px;background:#0f2f2d;color:#fff;font:inherit;font-size:13px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:13px 22px;cursor:pointer;min-height:44px;', text: 'Email my report' });
  var cancelButton = el('button', { type: 'button', style: 'border:1px solid #d5dcd9;border-radius:999px;background:#fff;color:#0f2f2d;font:inherit;font-size:13px;font-weight:700;padding:12px 20px;cursor:pointer;min-height:44px;', text: 'Cancel' });

  var form = el('form', { novalidate: 'novalidate', style: 'display:grid;gap:14px;' }, [
    el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;' }, [
      el('label', {}, [el('span', { style: label, text: 'Full name' }), nameInput]),
      el('label', {}, [el('span', { style: label, text: 'Email' }), emailInput]),
    ]),
    el('label', { style: 'display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.5;color:#3c4846;cursor:pointer;' }, [newsletterBox, el('span', { text: 'Also send me occasional K2 Financials insights. ' + 'I can unsubscribe anytime. (Optional)' })]),
    honeypot,
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;' }, [sendButton, cancelButton]),
    status,
    el('p', { style: 'margin:0;font-size:12px;line-height:1.5;color:#647572;', text: 'We email the PDF to you and to Sudhir, and save your name, email and key results so he can follow up. See k2financials.com/privacy.' }),
  ]);
  var panel = el('section', { 'aria-label': 'Email me my report', style: 'display:none;max-width:1400px;margin:18px auto 0;padding:0 16px;box-sizing:border-box;' }, [
    el('div', { style: 'background:#fff;border:1px solid #d6e6e0;border-radius:18px;padding:22px;box-shadow:0 14px 40px rgba(15,47,45,.08);font-family:inherit;' }, [
      el('h2', { style: 'margin:0 0 4px;font-size:19px;font-weight:800;color:#0f2f2d;', text: 'Email me my report' }),
      el('p', { style: 'margin:0 0 16px;font-size:14px;line-height:1.6;color:#647572;', text: 'We’ll email a PDF of your current results. Sudhir also receives a copy so he can help if you have questions.' }),
      form,
    ]),
  ]);
  var host = anchor.closest('header') || anchor.parentElement;
  host.insertAdjacentElement('afterend', panel);

  function setStatus(text, tone) {
    status.textContent = text;
    status.style.color = tone === 'error' ? '#9d342c' : tone === 'ok' ? '#17724a' : '#3c4846';
    status.style.fontWeight = tone ? '700' : '500';
  }
  openButton.addEventListener('click', function () {
    panel.style.display = 'block';
    setStatus('', '');
    panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(function () { nameInput.focus(); }, 300);
  });
  cancelButton.addEventListener('click', function () { panel.style.display = 'none'; });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var fullName = nameInput.value.replace(/\s+/g, ' ').trim();
    var email = emailInput.value.trim();
    if (!fullName) { setStatus('Please enter your full name.', 'error'); nameInput.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setStatus('Please enter a valid email address.', 'error'); emailInput.focus(); return; }
    state.fullName = fullName;
    sendButton.disabled = true;
    sendButton.style.opacity = '0.6';
    setStatus('Preparing your report…', '');
    prepare()
      .then(function (report) {
        setStatus('Sending…', '');
        return fetch(FUNCTION_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'report',
            tool: TOOL,
            fullName: fullName,
            firstName: fullName.split(' ')[0],
            email: email,
            province: report.province,
            year: report.year,
            summary: report.summary,
            newsletter: newsletterBox.checked,
            company: honeypot.value,
            sourcePage: '/tools/' + TOOL,
            pdfBase64: report.pdf,
          }),
        }).then(function (response) {
          return response.json().catch(function () { return {}; }).then(function (json) {
            if (!response.ok || !json.ok) throw new Error(json.error || 'Something went wrong. Please try again or call 437-374-7679.');
          });
        });
      })
      .then(function () {
        setStatus('Done! Your report is on its way to ' + email + '. Check your inbox (and spam folder) in a minute.', 'ok');
        form.reset();
      })
      .catch(function (error) {
        setStatus(error && error.message ? error.message : 'Something went wrong. Please try again or call 437-374-7679.', 'error');
      })
      .then(function () {
        sendButton.disabled = false;
        sendButton.style.opacity = '';
      });
  });
})();
