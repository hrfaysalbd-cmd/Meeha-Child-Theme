/* r63 — পাঠকের লেখা পাঠান: [meeha_reader_write] form → nros/v1/reader-drafts (multipart XHR with progress). */
(function () {
  'use strict';
  var root = document.querySelector('[data-rw]');
  if (!root) return;
  var cfg = {};
  try { cfg = JSON.parse(root.getAttribute('data-rw')); } catch (e) { return; }
  var bn = function (n) { return String(n).replace(/[0-9]/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); };
  var en = function (s) { return String(s || '').replace(/[০-৯]/g, function (d) { return '০১২৩৪৫৬৭৮৯'.indexOf(d); }); };
  var $ = function (s) { return root.querySelector(s); };
  var form = $('.m-rw__form');
  var done = $('[data-done]');
  var err = $('[data-err]');
  var bar = $('[data-progress]');
  var btn = $('.m-rw__submit');
  var body = $('#m-rw-body');
  var count = $('[data-count]');
  var file = $('#m-rw-image');
  var thumb = $('[data-thumb]');
  var KEY = 'meeha_rw_draft';

  // Keep what the reader typed on their own device if the page reloads or the net drops (text only, no image).
  function stash() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        name: form.name.value, phone: form.phone.value, email: form.email.value,
        title: form.title.value, body: body.value, category: form.category.value
      }));
    } catch (e) { /* private mode */ }
  }
  try {
    var old = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (old) ['name', 'phone', 'email', 'title', 'category'].forEach(function (k) { if (old[k] && form[k]) form[k].value = old[k]; });
    if (old && old.body) body.value = old.body;
  } catch (e) { /* ignore */ }

  function plainLen() { return body.value.replace(/\s+/g, ' ').trim().length; }
  function updateCount() {
    var n = plainLen();
    count.textContent = n < 80 ? 'আরও অন্তত ' + bn(80 - n) + ' অক্ষর লিখুন' : bn(n) + ' অক্ষর';
    count.classList.toggle('is-low', n < 80);
  }
  body.addEventListener('input', updateCount);
  updateCount();
  form.addEventListener('input', stash);

  file.addEventListener('change', function () {
    var f = file.files && file.files[0];
    if (!f) { thumb.hidden = true; return; }
    if (f.size > cfg.maxImage) { show('ছবিটি বড় — সর্বোচ্চ ' + bn(Math.floor(cfg.maxImage / 1048576)) + ' এমবি।'); file.value = ''; thumb.hidden = true; return; }
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { show('শুধু JPG, PNG বা WebP ছবি দেওয়া যায়।'); file.value = ''; thumb.hidden = true; return; }
    err.hidden = true;
    thumb.src = URL.createObjectURL(f);
    thumb.hidden = false;
  });

  function show(msg, el) {
    err.textContent = msg;
    err.hidden = false;
    if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
    else err.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function problem() {
    root.querySelectorAll('[aria-invalid]').forEach(function (x) { x.removeAttribute('aria-invalid'); });
    if (!form.name.value.trim()) return ['আপনার নাম লিখুন।', form.name];
    if (en(form.phone.value).replace(/\D/g, '').length < 10) return ['সঠিক ফোন নম্বর দিন (যেমন ০১৭১২-৩৪৫৬৭৮)।', form.phone];
    var em = form.email.value.trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return ['ইমেইল ঠিকানাটি সঠিক নয় — না দিলেও চলবে।', form.email];
    if (!form.title.value.trim()) return ['নিউজের শিরোনাম দিন।', form.title];
    if (plainLen() < 80) return ['লেখাটি খুব ছোট — অন্তত কয়েকটি বাক্য লিখুন।', body];
    return null;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var p = problem();
    if (p) { show(p[0], p[1]); return; }
    err.hidden = true;
    var fd = new FormData(form);
    // Paragraphs: blank line = new paragraph, single newline = line break (server keeps <p>/<br> only).
    var esc = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    fd.set('body', body.value.trim().split(/\n\s*\n/).map(function (para) { return '<p>' + esc(para.trim()).replace(/\n/g, '<br>') + '</p>'; }).join('\n'));
    if (!(file.files && file.files[0])) fd.delete('image');
    btn.disabled = true;
    btn.textContent = 'পাঠানো হচ্ছে…';
    bar.hidden = false;
    bar.firstElementChild.style.width = '5%';
    var xhr = new XMLHttpRequest();
    xhr.open('POST', cfg.endpoint);
    xhr.setRequestHeader('Accept', 'application/json');
    if (xhr.upload) xhr.upload.onprogress = function (ev) { if (ev.lengthComputable) bar.firstElementChild.style.width = Math.max(5, Math.round(ev.loaded / ev.total * 100)) + '%'; };
    function reset() { btn.disabled = false; btn.textContent = 'নিউজ পাঠিয়ে দিন'; bar.hidden = true; }
    xhr.onload = function () {
      var d = {};
      try { d = JSON.parse(xhr.responseText); } catch (x) { /* host error page */ }
      reset();
      if (xhr.status >= 200 && xhr.status < 300 && d.ok) {
        try { localStorage.removeItem(KEY); } catch (x) { /* ignore */ }
        form.reset();
        thumb.hidden = true;
        updateCount();
        form.hidden = true;
        var w = $('[data-warn]');
        w.textContent = d.warn || '';
        w.hidden = !d.warn;
        done.hidden = false;
        done.focus();
        return;
      }
      show(d.message || (xhr.status === 413 ? 'ছবিটি বেশি বড় — ছোট ছবি দিন।' : xhr.status === 429 ? 'অল্প সময়ে অনেকবার পাঠানো হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।' : 'পাঠানো যায়নি (' + bn(xhr.status) + ')। একটু পরে আবার চেষ্টা করুন।'));
    };
    xhr.onerror = function () { reset(); show('ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। লেখাটি এই ফোনে রাখা আছে — নেট ফিরলে আবার পাঠান।'); };
    xhr.send(fd);
  });

  $('[data-again]').addEventListener('click', function () {
    done.hidden = true;
    form.hidden = false;
    form.name.focus();
  });
})();
