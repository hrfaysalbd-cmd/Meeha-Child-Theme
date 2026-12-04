/* r56 সাক্ষাৎকার
 *  1. [meeha_interview] on a news page: a live interview keeps adding its questions and answers
 *     (polls nros/v1/iv/view/{id}?since=…) and shows "উত্তর লেখা হচ্ছে…".
 *  2. [meeha_interview_form] on /interview/?t=CODE: the guest's side — name, পরিচয়, photo →
 *     "উত্তর দিতে প্রস্তুত" → one question at a time (saved as they type) → the pictures asked for →
 *     check and send → "ধন্যবাদ {নাম} …". For a live interview: the chat.
 */
(function () {
  'use strict';

  var BN = '০১২৩৪৫৬৭৮৯';
  function bn(n) { return String(n).replace(/[0-9]/g, function (d) { return BN[d]; }); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function paras(s) {
    s = String(s || '').replace(/\r/g, '').trim();
    if (!s) return '';
    return s.split(/\n\s*\n/).map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }
  var ICON = {
    mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
    chat: '<path d="M4 5h16v10H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
    q: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
    a: '<path d="M7 7h4v4H8c0 2 1 3 3 3v2c-3 0-4-2-4-5zM14 7h4v4h-3c0 2 1 3 3 3v2c-3 0-4-2-4-5z"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'
  };
  function icon(n) {
    return '<svg class="m-iv__ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICON[n] || '') + '</svg>';
  }
  function face(url, name, cls) {
    cls = 'm-iv__face' + (cls ? ' ' + cls : '');
    if (url) return '<img class="' + cls + '" src="' + esc(url) + '" alt="' + esc(name) + '" loading="lazy" decoding="async" width="48" height="48">';
    var ch = String(name || '?').trim().charAt(0) || '?';
    return '<span class="' + cls + ' m-iv__face--mono" aria-hidden="true">' + esc(ch) + '</span>';
  }

  // a thumb that fails to load (a blocked avatar service, a deleted photo) becomes the first letter
  function noFace(img) {
    var span = document.createElement('span');
    span.className = img.className + ' m-iv__face--mono';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = String(img.alt || '?').trim().charAt(0) || '?';
    img.replaceWith(span);
  }
  document.addEventListener('error', function (ev) {
    var img = ev.target;
    if (img && img.tagName === 'IMG' && img.classList.contains('m-iv__face')) noFace(img);
  }, true);
  Array.prototype.forEach.call(document.querySelectorAll('img.m-iv__face'), function (img) {
    if (img.complete && !img.naturalWidth) noFace(img);
  });

  /** One question / answer / pictures row — the same markup as meeha_iv_item_html() in PHP. */
  function itemHtml(it, d, isNew) {
    var gph = d.guest.photo || '';
    var pics = '';
    if (it.photos && it.photos.length) {
      pics = '<div class="m-iv__pics m-iv__pics--' + Math.min(3, it.photos.length) + '">' + it.photos.map(function (p) {
        return '<a class="m-iv__pic" href="' + esc(p.full) + '" target="_blank" rel="noopener"><img src="' + esc(p.url) + '" alt="' + esc(it.kind === 'photos' ? it.text : d.guest.name) + '" loading="lazy" decoding="async"></a>';
      }).join('') + '</div>';
    }
    var cls = isNew ? ' is-new' : '';
    var id = 'iv-' + d.id + '-' + it.id;
    if (it.kind === 'photos') {
      return '<li class="m-iv__msg m-iv__msg--a m-iv__msg--photos' + cls + '" id="' + id + '" data-id="' + it.id + '">' + face(gph, d.guest.name, 'm-iv__av') + '<div class="m-iv__bubble"><span class="m-iv__label">' + icon('camera') + esc(it.text) + '</span>' + pics + '</div></li>';
    }
    var q = it.role === 'host';
    var who = q ? d.host.name : d.guest.name;
    var time = d.kind === 'live' && it.time_bn ? '<time class="m-iv__time" datetime="' + esc(it.at) + '">' + esc(it.time_bn) + '</time>' : '';
    var text = String(it.text || '').trim() ? '<div class="m-iv__text">' + paras(it.text) + '</div>' : '';
    return '<li class="m-iv__msg m-iv__msg--' + (q ? 'q' : 'a') + cls + '" id="' + id + '" data-id="' + it.id + '">' +
      face(q ? d.host.photo : gph, who, 'm-iv__av') +
      '<div class="m-iv__bubble"><span class="m-iv__label">' + icon(q ? 'q' : 'a') + '<b>' + (q ? 'প্রশ্ন' : 'উত্তর') + '</b><span class="m-iv__name">' + esc(who) + '</span>' + time + '</span>' + text + pics + '</div></li>';
  }

  function getJSON(url) {
    return fetch(url, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } }).then(answer);
  }
  function post(url, fd) {
    return fetch(url, { method: 'POST', body: fd, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } }).then(answer);
  }
  function answer(r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) {
        var e = new Error((j && j.message) || 'সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
        e.code = j && j.code;
        e.status = r.status;
        throw e;
      }
      return j;
    });
  }
  function form(o) {
    var fd = new FormData();
    Object.keys(o).forEach(function (k) { if (o[k] != null) fd.append(k, o[k]); });
    return fd;
  }

  /* ------------------------------------------------------------------
     1. a live interview on a reader's page
     ------------------------------------------------------------------ */
  Array.prototype.forEach.call(document.querySelectorAll('.m-iv[data-iv]'), function (box) {
    var cfg;
    try { cfg = JSON.parse(box.getAttribute('data-iv')); } catch (e) { return; }
    if (!box.classList.contains('is-live')) return;
    var list = box.querySelector('.m-iv__thread');
    var typing = box.querySelector('.m-iv__typing');
    var typingText = box.querySelector('.m-iv__typing-text');
    var onair = box.querySelector('.m-iv__onair');
    var foot = box.querySelector('.m-iv__foot');
    var last = cfg.last || 0;
    var d = { id: cfg.id, kind: cfg.kind, host: cfg.host, guest: cfg.guest };
    var timer = 0;
    var busy = false;
    function tick() {
      if (busy) return;
      busy = true;
      getJSON(cfg.src + (cfg.src.indexOf('?') < 0 ? '?' : '&') + 'since=' + last).then(function (p) {
        var seen = {};
        Array.prototype.forEach.call(list.children, function (li) { seen[li.getAttribute('data-id') || ''] = 1; });
        var near = box.getBoundingClientRect().bottom - window.innerHeight < 160;
        (p.items || []).forEach(function (it) {
          last = Math.max(last, it.id);
          if (seen[String(it.id)] || document.getElementById('iv-' + d.id + '-' + it.id)) return;
          list.insertAdjacentHTML('beforeend', itemHtml(it, d, true));
        });
        if (p.items && p.items.length && near) {
          list.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        if (p.typing) {
          typingText.textContent = p.typing === 'guest' ? d.guest.name + ' উত্তর লিখছেন…' : d.host.name + ' প্রশ্ন লিখছেন…';
          typing.hidden = false;
        } else {
          typing.hidden = true;
        }
        if (!p.live) {
          stop();
          box.classList.remove('is-live');
          onair.hidden = true;
          typing.hidden = true;
          list.setAttribute('aria-live', 'off');
          foot.innerHTML = '<span>' + icon('check') + 'লাইভ সাক্ষাৎকারটি শেষ হয়েছে' + (p.ended_bn ? ' · ' + esc(p.ended_bn) : '') + '</span>';
        }
      }).catch(function (e) {
        if (e.status === 404) stop(); // taken off the site
      }).then(function () { busy = false; });
    }
    function start() { if (!timer) { timer = setInterval(tick, 5000); tick(); } }
    function stop() { clearInterval(timer); timer = 0; }
    document.addEventListener('visibilitychange', function () {
      if (!box.classList.contains('is-live')) return;
      if (document.hidden) stop(); else start();
    });
    if (!document.hidden) start();
  });

  /* ------------------------------------------------------------------
     2. the guest's link page
     ------------------------------------------------------------------ */
  var root = document.querySelector('.m-ivf[data-ivf]');
  if (!root) return;
  var CFG;
  try { CFG = JSON.parse(root.getAttribute('data-ivf')); } catch (e) { return; }
  var API = CFG.api;
  var T = (new URLSearchParams(location.search).get('t') || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  var KEY = 'meeha-iv:' + T;
  var IV = null;      // the interview (/iv/open)
  var S = '';         // the guest's session token
  var ME = null;      // their session (/iv/me)
  var step = 0;       // 0..questions-1, then the photo asks, then the check page

  function store(v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } }
  function stored() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function draw(html) { root.innerHTML = html; root.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  function fail(msg) { draw('<div class="m-ivf__card"><p class="m-ivf__err" role="alert">' + esc(msg) + '</p><p class="m-ivf__hint">সমস্যা থেকে গেলে যে সাংবাদিক লিংকটি পাঠিয়েছেন, তাঁর সঙ্গে যোগাযোগ করুন।</p></div>'); }
  function errBox(el, msg) {
    var b = el.querySelector('.m-ivf__err');
    if (!b) { b = document.createElement('p'); b.className = 'm-ivf__err'; b.setAttribute('role', 'alert'); el.insertBefore(b, el.firstChild); }
    b.textContent = msg;
    b.hidden = !msg;
    if (msg) b.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function top() {
    var h = IV.host;
    return '<div class="m-ivf__top">' + face(h.photo, h.name) + '<div><p class="m-ivf__kicker">' + icon(IV.kind === 'live' ? 'mic' : 'chat') + (IV.kind === 'live' ? 'লাইভ সাক্ষাৎকার' : 'অনলাইন সাক্ষাৎকার') + ' · মিহা নিউজ</p>' +
      '<h1 class="m-ivf__title">' + esc(IV.title) + '</h1><p class="m-ivf__host">সাক্ষাৎকার নিচ্ছেন ' + esc(h.name) + (h.role ? ', ' + esc(h.role) : '') + '</p></div></div>';
  }

  /** A picture made smaller in the browser (faster on mobile data); the server strips its metadata. */
  function shrink(file, max) {
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bmp) {
      var r = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (r === 1 && file.size < 2.5 * 1048576) return file;
      var c = document.createElement('canvas');
      c.width = Math.round(bmp.width * r);
      c.height = Math.round(bmp.height * r);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (res) {
        c.toBlob(function (b) { res(b ? new File([b], 'photo.jpg', { type: 'image/jpeg' }) : file); }, 'image/jpeg', 0.86);
      });
    }).catch(function () { return file; });
  }

  function boot() {
    if (!T) { fail('লিংকটি অসম্পূর্ণ — সাক্ষাৎকারের কোড পাওয়া যায়নি।'); return; }
    getJSON(API + 'open?t=' + encodeURIComponent(T)).then(function (iv) {
      IV = iv;
      S = stored();
      if (!S) return null;
      return getJSON(API + 'me?s=' + encodeURIComponent(S)).catch(function () { store(''); S = ''; return null; });
    }).then(function (me) {
      if (me) { ME = me; return resume(); }
      if (IV.kind === 'live') {
        if (IV.ended) return fail('এই লাইভ সাক্ষাৎকারটি শেষ হয়ে গেছে। ধন্যবাদ।');
        if (IV.taken) return fail('এই লিংক দিয়ে আগেই একজন যুক্ত হয়েছেন। আপনি যদি তিনিই হন, যে ফোন বা ব্রাউজারে শুরু করেছিলেন সেখান থেকে লিংকটি খুলুন।');
      }
      if (!IV.open) return fail('এই সাক্ষাৎকারের সময় শেষ হয়ে গেছে, অথবা এটি এখন বন্ধ আছে।');
      profile();
    }).catch(function (e) { fail(e.message); });
  }

  function resume() {
    if (ME.status === 'submitted' || ME.status === 'ended') return thanks();
    if (IV.kind === 'live') return chat();
    var qs = IV.questions || [];
    step = 0;
    for (var i = 0; i < qs.length; i++) { if (!String(ME.answers[qs[i].k] || '').trim()) { step = i; break; } step = i + 1; }
    show();
  }

  /* -- name, পরিচয়, photo -- */
  function profile() {
    var live = IV.kind === 'live';
    var n = (IV.questions || []).length;
    var mins = Math.max(2, Math.round(n * 1.5));
    var phone = IV.ask_phone ? '<div class="m-ivf__field"><label for="ivf-phone">মোবাইল নম্বর ' + (IV.ask_phone === 2 ? '<span class="m-ivf__req">*</span>' : '<span class="m-ivf__opt">(ইচ্ছা হলে)</span>') + '</label><input id="ivf-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20"' + (IV.ask_phone === 2 ? ' required' : '') + '><p class="m-ivf__hint">শুধু প্রয়োজনে যোগাযোগের জন্য; ওয়েবসাইটে কখনো দেখানো হয় না।</p></div>' : '';
    var photo = IV.ask_photo ? '<div class="m-ivf__field"><span class="m-ivf__lbl">আপনার ছবি ' + (IV.ask_photo === 2 ? '<span class="m-ivf__req">*</span>' : '<span class="m-ivf__opt">(ইচ্ছা হলে)</span>') + '</span><div class="m-ivf__me"><label class="m-ivf__me-pic" aria-label="আপনার ছবি বাছুন">' + icon('user') + '<input id="ivf-photo" type="file" accept="image/*"></label><p class="m-ivf__hint">মুখ স্পষ্ট দেখা যায় এমন একটি ছবি দিন। সাক্ষাৎকারের পাশে ছোট করে দেখানো হবে।</p></div></div>' : '';
    draw('<form class="m-ivf__card" novalidate>' + top() +
      (IV.intro ? '<p class="m-ivf__intro">' + esc(IV.intro) + '</p>' : '') +
      '<div class="m-ivf__fields">' +
      '<div class="m-ivf__field"><label for="ivf-name">আপনার নাম <span class="m-ivf__req">*</span></label><input id="ivf-name" type="text" autocomplete="name" maxlength="120" required></div>' +
      '<div class="m-ivf__field"><label for="ivf-role">আপনার পরিচয় <span class="m-ivf__opt">(পেশা, পদ বা এলাকা)</span></label><input id="ivf-role" type="text" maxlength="200" placeholder="যেমন: স্থানীয় ব্যবসায়ী, শিক্ষক, ইউপি সদস্য"></div>' +
      phone + photo +
      '<div class="m-ivf__hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '</div>' +
      '<p class="m-ivf__hint" style="margin-top:16px">' + (live ? 'যুক্ত হলে সাংবাদিক চ্যাটের মতো করে একটি একটি প্রশ্ন করবেন, আপনি লিখে উত্তর দেবেন।' : 'মোট ' + bn(n) + 'টি প্রশ্ন · প্রায় ' + bn(mins) + ' মিনিট লাগবে। আপনার লেখা সঙ্গে সঙ্গে সংরক্ষিত থাকে, মাঝপথে থেমে পরে একই ফোন বা ব্রাউজারে লিংকটি খুলে বাকিটা দিতে পারবেন।') + '</p>' +
      '<div class="m-ivf__btns"><button class="m-ivf__btn m-ivf__btn--go" type="submit">' + icon(live ? 'mic' : 'check') + (live ? 'লাইভ সাক্ষাৎকারে যুক্ত হোন' : 'উত্তর দিতে প্রস্তুত') + '</button></div></form>');
    var f = root.querySelector('form');
    var pic = root.querySelector('#ivf-photo');
    var picked = null;
    if (pic) {
      pic.addEventListener('change', function () {
        var file = pic.files && pic.files[0];
        var lab = pic.parentNode;
        if (!file) return;
        shrink(file, 1200).then(function (sm) {
          picked = sm;
          lab.style.backgroundImage = 'url(' + URL.createObjectURL(sm) + ')';
          lab.classList.add('has-pic');
        });
      });
    }
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = f.querySelector('#ivf-name').value.trim();
      if (name.length < 2) { errBox(f, 'আপনার নাম লিখুন।'); f.querySelector('#ivf-name').focus(); return; }
      var ph = f.querySelector('#ivf-phone');
      if (ph && IV.ask_phone === 2 && ph.value.replace(/[^0-9০-৯]/g, '').length < 10) { errBox(f, 'একটি মোবাইল নম্বর দিন।'); ph.focus(); return; }
      if (IV.ask_photo === 2 && !picked) { errBox(f, 'আপনার একটি ছবি দিন।'); return; }
      var btn = f.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.lastChild.textContent = ' একটু অপেক্ষা করুন…';
      var fd = form({ t: T, name: name, role: f.querySelector('#ivf-role').value.trim(), phone: ph ? ph.value.trim() : '', website: f.querySelector('[name="website"]').value });
      if (picked) fd.append('photo', picked, 'photo.jpg');
      post(API + 'start', fd).then(function (r) {
        S = r.s;
        ME = r.session;
        store(S);
        resume();
      }).catch(function (e) {
        btn.disabled = false;
        btn.lastChild.textContent = live ? 'লাইভ সাক্ষাৎকারে যুক্ত হোন' : 'উত্তর দিতে প্রস্তুত';
        errBox(f, e.message);
      });
    });
  }

  /* -- the steps of a form: questions, then pictures, then a check page -- */
  function total() { return (IV.questions || []).length + (IV.photo_asks || []).length; }
  function show() {
    var qs = IV.questions || [];
    if (step < qs.length) return question(step);
    if (step < total()) return photos(step - qs.length);
    return review();
  }
  function progress(i) {
    var all = total() + 1;
    return '<div class="m-ivf__progress"><span>' + (i < (IV.questions || []).length ? 'প্রশ্ন ' + bn(i + 1) + '/' + bn((IV.questions || []).length) : 'ছবি') + '</span><span class="m-ivf__bar"><span style="width:' + Math.round((i / all) * 100) + '%"></span></span></div>';
  }
  var saveTimer = 0;
  var saving = Promise.resolve();
  function saveAnswer(k, text, mark) {
    if (ME.answers[k] === text) return saving;
    ME.answers[k] = text;
    if (mark) mark.textContent = 'সংরক্ষণ হচ্ছে…';
    saving = post(API + 'answer', form({ s: S, k: k, text: text })).then(function () {
      if (mark) mark.textContent = '✓ সংরক্ষিত';
    }).catch(function (e) {
      if (mark) mark.textContent = '';
      if (e.code === 'done') { store(S); return getJSON(API + 'me?s=' + encodeURIComponent(S)).then(function (m) { ME = m; thanks(); }); }
      ME.answers[k] = null;
      throw e;
    });
    return saving;
  }
  function question(i) {
    var q = IV.questions[i];
    var h = IV.host;
    var last = i === IV.questions.length - 1;
    var nextLabel = last ? ((IV.photo_asks || []).length ? 'এরপর: ছবি' : 'দেখে নিয়ে জমা দিন') : 'পরের প্রশ্ন';
    var val = ME.answers[q.k] || '';
    draw('<div class="m-ivf__card">' + progress(i) +
      '<div class="m-ivf__ask">' + face(h.photo, h.name, 'm-iv__av') + '<div class="m-iv__bubble"><span class="m-iv__label">' + icon('q') + '<b>প্রশ্ন ' + bn(i + 1) + '</b><span class="m-iv__name">' + esc(h.name) + '</span></span><div class="m-iv__text" id="ivf-q">' + esc(q.text) + (q.required ? ' <span class="m-ivf__req" title="উত্তর দেওয়া জরুরি">*</span>' : '') + '</div></div></div>' +
      '<div class="m-ivf__field"><label class="m-ivf__hp" for="ivf-a">আপনার উত্তর</label><textarea id="ivf-a" aria-labelledby="ivf-q" rows="' + (q.long ? 8 : 4) + '" maxlength="8000" placeholder="এখানে আপনার উত্তর লিখুন…"' + (q.long ? '' : ' style="min-height:6rem"') + '>' + esc(val) + '</textarea>' +
      (q.hint ? '<p class="m-ivf__hint">' + esc(q.hint) + '</p>' : '') + '<span class="m-ivf__count"></span></div>' +
      '<div class="m-ivf__btns">' + (i > 0 ? '<button class="m-ivf__btn m-ivf__btn--ghost" type="button" data-go="-1">আগের প্রশ্ন</button>' : '') +
      '<span class="m-ivf__spacer"></span><span class="m-ivf__save" aria-live="polite"></span>' +
      '<button class="m-ivf__btn" type="button" data-go="1">' + nextLabel + '</button></div></div>');
    var card = root.firstChild;
    var ta = card.querySelector('#ivf-a');
    var mark = card.querySelector('.m-ivf__save');
    var count = card.querySelector('.m-ivf__count');
    function counted() { count.textContent = ta.value.length ? bn(ta.value.trim().split(/\s+/).filter(Boolean).length) + ' শব্দ' : ''; }
    counted();
    if (window.matchMedia('(pointer: fine)').matches) ta.focus();
    ta.addEventListener('input', function () {
      counted();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { saveAnswer(q.k, ta.value.trim(), mark).catch(function (e) { errBox(card, e.message); }); }, 1200);
    });
    card.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-go]');
      if (!b) return;
      var dir = +b.getAttribute('data-go');
      var text = ta.value.trim();
      if (dir > 0 && q.required && !text) { errBox(card, 'এই প্রশ্নের উত্তর দেওয়া জরুরি।'); ta.focus(); return; }
      clearTimeout(saveTimer);
      b.disabled = true;
      saveAnswer(q.k, text, mark).then(function () { step = i + dir; show(); }).catch(function (e) { b.disabled = false; errBox(card, e.message); });
    });
  }

  function photos(j) {
    var a = IV.photo_asks[j];
    var have = (ME.photos && ME.photos[a.k]) || [];
    var max = a.max || 5;
    draw('<div class="m-ivf__card">' + progress(IV.questions.length + j) +
      '<div class="m-ivf__ask">' + face(IV.host.photo, IV.host.name, 'm-iv__av') + '<div class="m-iv__bubble"><span class="m-iv__label">' + icon('camera') + '<b>ছবি</b><span class="m-iv__name">' + esc(IV.host.name) + '</span></span><div class="m-iv__text">' + esc(a.label) + (a.required ? ' <span class="m-ivf__req">*</span>' : '') + '</div></div></div>' +
      (a.hint ? '<p class="m-ivf__hint" style="margin-bottom:12px">' + esc(a.hint) + '</p>' : '') +
      '<label class="m-ivf__drop">' + icon('camera') + '<b>ছবি বাছুন বা তুলুন</b><span class="m-ivf__hint">সর্বোচ্চ ' + bn(max) + 'টি · একসঙ্গে কয়েকটি বাছতে পারেন</span><input type="file" accept="image/*" multiple></label>' +
      '<ul class="m-ivf__thumbs"></ul>' +
      '<div class="m-ivf__btns"><button class="m-ivf__btn m-ivf__btn--ghost" type="button" data-go="-1">আগের ধাপ</button><span class="m-ivf__spacer"></span>' +
      '<button class="m-ivf__btn" type="button" data-go="1">' + (j === IV.photo_asks.length - 1 ? 'দেখে নিয়ে জমা দিন' : 'পরের ধাপ') + '</button></div></div>');
    var card = root.firstChild;
    var ul = card.querySelector('.m-ivf__thumbs');
    var input = card.querySelector('input[type="file"]');
    var pending = 0;
    function paint() {
      ul.innerHTML = have.map(function (p) {
        return '<li><img src="' + esc(p.url) + '" alt=""><button class="m-ivf__x" type="button" data-rm="' + p.id + '" aria-label="ছবিটি সরান">×</button></li>';
      }).join('');
      input.disabled = have.length >= max;
    }
    paint();
    input.addEventListener('change', function () {
      var files = Array.prototype.slice.call(input.files || [], 0, Math.max(0, max - have.length));
      input.value = '';
      errBox(card, '');
      files.reduce(function (chain, file) {
        return chain.then(function () {
          var li = document.createElement('li');
          li.className = 'is-up';
          li.innerHTML = '<img alt="">';
          ul.appendChild(li);
          pending++;
          return shrink(file, 2000).then(function (sm) {
            li.firstChild.src = URL.createObjectURL(sm);
            var fd = form({ s: S, k: a.k });
            fd.append('file', sm, 'photo.jpg');
            return post(API + 'photo', fd);
          }).then(function (r) {
            have.push(r.photo);
            ME.photos = ME.photos || {};
            ME.photos[a.k] = have;
          }).catch(function (e) { errBox(card, e.message); }).then(function () { pending--; paint(); });
        });
      }, Promise.resolve());
    });
    card.addEventListener('click', function (ev) {
      var rm = ev.target.closest('[data-rm]');
      if (rm) {
        var id = +rm.getAttribute('data-rm');
        rm.disabled = true;
        post(API + 'photo/remove', form({ s: S, id: id })).then(function () {
          have = have.filter(function (p) { return p.id !== id; });
          ME.photos[a.k] = have;
          paint();
        }).catch(function (e) { rm.disabled = false; errBox(card, e.message); });
        return;
      }
      var b = ev.target.closest('[data-go]');
      if (!b) return;
      var dir = +b.getAttribute('data-go');
      if (pending) { errBox(card, 'ছবি ওঠা শেষ হওয়া পর্যন্ত একটু অপেক্ষা করুন।'); return; }
      if (dir > 0 && a.required && !have.length) { errBox(card, 'এখানে অন্তত একটি ছবি দিন।'); return; }
      step = IV.questions.length + j + dir;
      show();
    });
  }

  function review() {
    var qs = IV.questions || [];
    var asks = IV.photo_asks || [];
    var rows = qs.map(function (q, i) {
      var a = String(ME.answers[q.k] || '').trim();
      return '<li class="' + (a ? '' : 'is-empty') + '"><b>' + bn(i + 1) + '. ' + esc(q.text) + '</b><span>' + (a ? esc(a) : 'উত্তর দেওয়া হয়নি') + '</span><a href="#" data-step="' + i + '">বদলান</a></li>';
    }).concat(asks.map(function (a, j) {
      var n = ((ME.photos && ME.photos[a.k]) || []).length;
      return '<li class="' + (n ? '' : 'is-empty') + '"><b>' + icon('camera') + ' ' + esc(a.label) + '</b><span>' + (n ? bn(n) + 'টি ছবি' : 'ছবি দেওয়া হয়নি') + '</span><a href="#" data-step="' + (qs.length + j) + '">বদলান</a></li>';
    }));
    draw('<div class="m-ivf__card">' + progress(total()) + '<h2 class="m-ivf__title" style="margin-bottom:12px">একবার দেখে নিন</h2><ol class="m-ivf__review">' + rows.join('') + '</ol>' +
      '<div class="m-ivf__btns"><button class="m-ivf__btn m-ivf__btn--ghost" type="button" data-back>আগের ধাপ</button><span class="m-ivf__spacer"></span><button class="m-ivf__btn m-ivf__btn--go" type="button" data-send>' + icon('check') + 'সাক্ষাৎকার জমা দিন</button></div></div>');
    var card = root.firstChild;
    card.addEventListener('click', function (ev) {
      var s = ev.target.closest('[data-step]');
      if (s) { ev.preventDefault(); step = +s.getAttribute('data-step'); show(); return; }
      if (ev.target.closest('[data-back]')) { step = total() - 1; show(); return; }
      var b = ev.target.closest('[data-send]');
      if (!b) return;
      b.disabled = true;
      saving.catch(function () {}).then(function () { return post(API + 'submit', form({ s: S })); }).then(function (me) { ME = me; thanks(); }).catch(function (e) {
        b.disabled = false;
        errBox(card, e.message);
      });
    });
  }

  function thanks() {
    var msg = ME.thanks || ('ধন্যবাদ ' + (ME.name || '') + ', আপনার সাক্ষাৎকারটি গ্রহণ করা হয়েছে।');
    draw('<div class="m-ivf__card m-ivf__thanks" role="status"><span class="m-ivf__tick">' + icon('check') + '</span><p>' + esc(msg) + '</p><small>এই পাতাটি এখন বন্ধ করতে পারেন। <a href="' + esc(CFG.home) + '">মিহা নিউজ</a></small></div>');
  }

  /* -- live: the guest's chat -- */
  function chat() {
    var h = IV.host;
    var d = { id: 0, kind: 'live', host: h, guest: { name: ME.name, photo: ME.photo ? ME.photo.url : '' } };
    draw('<div class="m-ivf__chat">' +
      '<div class="m-ivf__chat-head">' + face(h.photo, h.name) + '<div><b>' + esc(h.name) + '</b><small><span class="m-ivf__dot"></span><span data-online>সংযোগ হচ্ছে…</span></small></div><span class="m-iv__onair"><i></i>লাইভ</span></div>' +
      '<div class="m-ivf__log" tabindex="0" aria-label="সাক্ষাৎকারের কথোপকথন"><p class="m-ivf__wait">' + esc(IV.title) + '<br>সাংবাদিক শিগগিরই প্রথম প্রশ্ন করবেন। এই পাতাটি খোলা রাখুন।</p><ol class="m-iv__thread" aria-live="polite"></ol>' +
      '<p class="m-iv__typing" hidden><span class="m-iv__dots"><i></i><i></i><i></i></span><span>' + esc(h.name) + ' প্রশ্ন লিখছেন…</span></p></div>' +
      '<form class="m-ivf__compose"><label class="m-ivf__iconbtn" aria-label="ছবি পাঠান">' + icon('camera') + '<input type="file" accept="image/*"></label>' +
      '<textarea rows="1" maxlength="4000" placeholder="উত্তর লিখুন…" aria-label="আপনার উত্তর"></textarea>' +
      '<button class="m-ivf__iconbtn m-ivf__iconbtn--send" type="submit" aria-label="পাঠান">' + icon('send') + '</button></form>' +
      '<div class="m-ivf__ended" hidden></div></div>');
    var box = root.firstChild;
    var log = box.querySelector('.m-ivf__log');
    var list = box.querySelector('.m-iv__thread');
    var wait = box.querySelector('.m-ivf__wait');
    var typing = box.querySelector('.m-iv__typing');
    var dot = box.querySelector('.m-ivf__dot');
    var online = box.querySelector('[data-online]');
    var f = box.querySelector('form');
    var ta = f.querySelector('textarea');
    var pic = f.querySelector('input[type="file"]');
    var last = 0;
    var timer = 0;
    var title = document.title;
    function add(items, fresh) {
      var stick = log.scrollHeight - log.scrollTop - log.clientHeight < 120;
      var newQ = false;
      items.forEach(function (it) {
        last = Math.max(last, it.id);
        if (list.querySelector('[data-id="' + it.id + '"]')) return;
        list.insertAdjacentHTML('beforeend', itemHtml(it, d, fresh));
        if (it.role === 'host') newQ = true;
      });
      wait.hidden = list.children.length > 0;
      if (items.length && (stick || !fresh)) log.scrollTop = log.scrollHeight;
      if (newQ && fresh && document.hidden) {
        document.title = '● নতুন প্রশ্ন — ' + title;
        if (navigator.vibrate) navigator.vibrate(120);
      }
    }
    add(ME.messages || [], false);
    last = ME.last_id || last;
    function ended() {
      clearInterval(timer);
      timer = 0;
      f.hidden = true;
      typing.hidden = true;
      box.querySelector('.m-iv__onair').hidden = true;
      var e = box.querySelector('.m-ivf__ended');
      e.hidden = false;
      e.textContent = 'সাক্ষাৎকারটি শেষ হয়েছে।';
      getJSON(API + 'me?s=' + encodeURIComponent(S)).then(function (m) { ME = m; if (m.thanks) e.textContent = m.thanks; }).catch(function () {});
    }
    var busy = false;
    function poll() {
      if (busy) return;
      busy = true;
      getJSON(API + 'feed?s=' + encodeURIComponent(S) + '&since=' + last).then(function (p) {
        add(p.items || [], true);
        typing.hidden = !p.typing;
        dot.classList.toggle('is-on', !!p.online);
        online.textContent = p.online ? 'অনলাইনে আছেন' : 'এই মুহূর্তে অনলাইনে নেই';
        if (p.status === 'ended') ended();
      }).catch(function (e) {
        online.textContent = 'সংযোগ পাওয়া যাচ্ছে না…';
        if (e.status === 404) { store(''); clearInterval(timer); }
      }).then(function () { busy = false; });
    }
    function run(ms) { clearInterval(timer); timer = setInterval(poll, ms); poll(); }
    document.addEventListener('visibilitychange', function () {
      if (!timer) return;
      if (!document.hidden) document.title = title;
      run(document.hidden ? 8000 : 2000);
    });
    run(2000);

    var lastPing = 0;
    ta.addEventListener('input', function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 144) + 'px';
      if (Date.now() - lastPing > 3000 && ta.value.trim()) {
        lastPing = Date.now();
        post(API + 'typing', form({ s: S })).catch(function () {});
      }
    });
    ta.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey && (ev.ctrlKey || ev.metaKey || window.matchMedia('(pointer: fine)').matches)) {
        ev.preventDefault();
        f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });
    function sendErr(e) {
      if (e.code === 'done') { ended(); return; }
      var x = document.createElement('p');
      x.className = 'm-ivf__err';
      x.textContent = e.message;
      log.appendChild(x);
      log.scrollTop = log.scrollHeight;
      setTimeout(function () { x.remove(); }, 6000);
    }
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var text = ta.value.trim();
      if (!text) return;
      var b = f.querySelector('[type="submit"]');
      b.disabled = true;
      post(API + 'say', form({ s: S, text: text })).then(function (r) {
        ta.value = '';
        ta.style.height = '';
        add([r.item], true);
        log.scrollTop = log.scrollHeight;
      }).catch(sendErr).then(function () { b.disabled = false; ta.focus(); });
    });
    pic.addEventListener('change', function () {
      var file = pic.files && pic.files[0];
      pic.value = '';
      if (!file) return;
      var cap = ta.value.trim();
      var lab = pic.parentNode;
      lab.style.opacity = '.5';
      shrink(file, 2000).then(function (sm) {
        var fd = form({ s: S, text: cap });
        fd.append('file', sm, 'photo.jpg');
        return post(API + 'photo', fd);
      }).then(function (r) {
        if (cap) { ta.value = ''; ta.style.height = ''; }
        add([r.item], true);
        log.scrollTop = log.scrollHeight;
      }).catch(sendErr).then(function () { lab.style.opacity = ''; });
    });
  }

  boot();
})();
