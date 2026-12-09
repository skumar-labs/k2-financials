/* K2 Financials: helpers for calculators embedded in site pages.
   - Reports the document height to the parent page so the iframe can size itself (no inner scrollbar).
   - Adds the standard disclaimer for the selected tax year.
   - Opens external/PDF links in the top window when embedded. */
(function () {
  var embedded = window.parent && window.parent !== window;
  if (embedded) document.documentElement.classList.add('k2-embedded');

  function addDisclaimer() {
    if (document.querySelector('.k2-disclaimer')) return;
    var note = document.createElement('p');
    note.className = 'k2-disclaimer';
    note.setAttribute('data-k2', 'disclaimer');
    var yearSelect = document.getElementById('yearSelect');
    var render = function () {
      var year = yearSelect ? parseInt(yearSelect.value, 10) : null;
      var yearText = year
        ? ' Tax year ' + year + '.' + (year > 2026 ? ' Rates for this year are projected.' : year < 2026 ? ' Some provincial figures for this year are estimated.' : '')
        : '';
      note.textContent =
        'For illustration only. This calculator gives estimates and is not tax, legal or financial advice.' +
        yearText +
        ' Speak with K2 Financials before making decisions.';
    };
    render();
    if (yearSelect) yearSelect.addEventListener('change', render);
    document.body.appendChild(note);
  }

  function postHeight() {
    if (!embedded) return;
    var height = Math.ceil(document.documentElement.scrollHeight);
    window.parent.postMessage({ type: 'k2-tool-height', height: height }, window.location.origin);
  }

  function start() {
    document.body.classList.add('k2-embedded');
    addDisclaimer();
    postHeight();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(postHeight).observe(document.body);
    }
    window.addEventListener('load', postHeight);
    setInterval(postHeight, 1500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
