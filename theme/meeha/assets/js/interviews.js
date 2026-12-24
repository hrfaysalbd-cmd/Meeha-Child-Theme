/* r64 সাক্ষাৎকার পাতা — "লিংক কপি" on an interview's page. */
(function () {
  'use strict';
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-ivx-copy]');
    if (!b) return;
    var url = b.getAttribute('data-ivx-copy');
    var done = function () {
      var t = b.textContent;
      b.textContent = 'কপি হয়েছে ✓';
      setTimeout(function () { b.textContent = t; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { window.prompt('লিংকটি কপি করুন', url); });
    } else {
      window.prompt('লিংকটি কপি করুন', url);
    }
  });
})();
