/*!
 * Meeha news blocks (r61; r63 adds সম্পর্কিত খবর, হালনাগাদ/সংশোধনী, শেষ তারিখ) — graphs, infographics and special parts inside a news.
 *
 * The publisher's editor saves each block as
 *   <div class="m-nb m-nb-{kind}" data-nb="{kind}" data-mb="{encodeURIComponent(JSON)}"> …plain HTML… </div>
 * The plain HTML is readable without this script (search engines, AMP, readers with JS off):
 * charts carry their numbers as a table. This script only adds what HTML cannot hold:
 * the chart drawing (SVG), play-on-click for video, and the before/after slider.
 *
 * One file for both sides: the publisher imports it too (window.MeehaNB.render builds the saved
 * HTML), so the editor shows exactly what the site shows.
 */
(function () {
	'use strict';

	var BN = '০১২৩৪৫৬৭৮৯';
	var KINDS = ['chart', 'stats', 'timeline', 'faq', 'video', 'source', 'headcard', 'keypoints', 'compare', 'steps', 'beforeafter', 'related', 'update', 'deadline'];
	var MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];

	function bn(s) {
		return String(s).replace(/[0-9]/g, function (d) { return BN[d]; });
	}
	function num(s) {
		var t = String(s == null ? '' : s)
			.replace(/[০-৯]/g, function (d) { return BN.indexOf(d); })
			.replace(/[,\s ]/g, '')
			.replace(/[%৳$]|টাকা|কোটি|লাখ|জন|টি/g, '');
		var n = parseFloat(t);
		return isFinite(n) ? n : NaN;
	}
	function esc(s) {
		return String(s == null ? '' : s)
			.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
	}
	/** Escaped text with line breaks kept. */
	function txt(s) {
		return esc(String(s == null ? '' : s).trim()).replace(/\r?\n/g, '<br>');
	}
	function url(u) {
		u = String(u || '').trim();
		return /^https?:\/\//i.test(u) ? u : '';
	}
	function fmt(n) {
		if (!isFinite(n)) return '';
		var r = Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
		// South Asian grouping (১২,৩৪,৫৬৭) like Bengali newspapers.
		var parts = String(Math.abs(r)).split('.');
		var i = parts[0];
		if (i.length > 3) {
			var last = i.slice(-3);
			var rest = i.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
			i = rest + ',' + last;
		}
		return (r < 0 ? '−' : '') + bn(i + (parts[1] ? '.' + parts[1] : ''));
	}
	function list(a) {
		return Array.isArray(a) ? a : [];
	}
	function has(s) {
		return String(s == null ? '' : s).trim() !== '';
	}
	function head(d, icon, label) {
		var h = '<p class="m-nb__kicker">' + (icon ? '<span class="m-nb__ico" aria-hidden="true">' + icon + '</span>' : '') + esc(label) + '</p>';
		if (has(d.title)) h += '<p class="m-nb__title">' + txt(d.title) + '</p>';
		return h;
	}
	function srcLine(d) {
		return has(d.source) ? '<p class="m-nb__src">সূত্র: ' + txt(d.source) + '</p>' : '';
	}

	// ------------------------------------------------------------------
	// render(kind, data) → the HTML saved in the post (plain, kses-safe)
	// ------------------------------------------------------------------

	var R = {};

	R.chart = function (d) {
		var rows = list(d.rows);
		var series = list(d.series).filter(has);
		var two = rows.some(function (r) { return list(r.v).length > 1 && has(r.v[1]); });
		var cols = two ? 2 : 1;
		var th = '<tr><th>' + esc(d.labelHead || 'বিষয়') + '</th>';
		for (var c = 0; c < cols; c++) th += '<th>' + esc(series[c] || (d.unit ? d.unit : 'সংখ্যা')) + '</th>';
		th += '</tr>';
		var tb = rows.map(function (r) {
			var tr = '<tr><td>' + esc(r.l) + '</td>';
			for (var c = 0; c < cols; c++) tr += '<td>' + esc(list(r.v)[c] == null ? '' : list(r.v)[c]) + '</td>';
			return tr + '</tr>';
		}).join('');
		return head(d, '📊', 'গ্রাফ') +
			(has(d.note) ? '<p class="m-nb__note">' + txt(d.note) + '</p>' : '') +
			'<div class="m-nb-chart__plot"></div>' +
			'<details class="m-nb-chart__data" open><summary>সংখ্যাগুলো টেবিলে' + (d.unit ? ' (' + esc(d.unit) + ')' : '') + '</summary>' +
			'<table class="m-nb-table"><thead>' + th + '</thead><tbody>' + tb + '</tbody></table></details>' +
			srcLine(d);
	};

	R.stats = function (d) {
		return head(d, '🔢', 'সংখ্যায় খবর') + '<div class="m-nb-stats__grid">' + list(d.items).map(function (it, i) {
			return '<div class="m-nb-stat m-nb-tone' + ((i % 4) + 1) + '"><p class="m-nb-stat__v">' + esc(it.v) + '</p><p class="m-nb-stat__l">' + txt(it.l) + '</p>' +
				(has(it.n) ? '<p class="m-nb-stat__n">' + txt(it.n) + '</p>' : '') + '</div>';
		}).join('') + '</div>' + srcLine(d);
	};

	R.timeline = function (d) {
		return head(d, '🕒', 'ঘটনাক্রম') + '<ol class="m-nb-tl">' + list(d.items).map(function (it) {
			return '<li><p class="m-nb-tl__d">' + esc(it.d) + '</p>' + (has(it.t) ? '<p class="m-nb-tl__t">' + txt(it.t) + '</p>' : '') +
				(has(it.x) ? '<p class="m-nb-tl__x">' + txt(it.x) + '</p>' : '') + '</li>';
		}).join('') + '</ol>' + srcLine(d);
	};

	R.faq = function (d) {
		return head(d, '❓', 'প্রশ্ন ও উত্তর') + '<div class="m-nb-faq__list">' + list(d.items).map(function (it, i) {
			return '<details class="m-nb-faq__item"' + (i === 0 ? ' open' : '') + '><summary>' + esc(it.q) + '</summary>' +
				String(it.a || '').split(/\n\s*\n/).filter(has).map(function (p) { return '<p>' + txt(p) + '</p>'; }).join('') + '</details>';
		}).join('') + '</div>';
	};

	R.video = function (d) {
		var link = url(d.link) || url(d.url);
		var thumb = url(d.thumb);
		var prov = { youtube: 'ইউটিউব', facebook: 'ফেসবুক', meeha: 'মিহা ভিডিও' }[d.provider] || 'ভিডিও';
		return '<a class="m-nb-video__media' + (d.orient === 'portrait' ? ' is-portrait' : '') + '" href="' + esc(link) + '" target="_blank" rel="noopener">' +
			(thumb ? '<img src="' + esc(thumb) + '" alt="' + esc(d.title || 'ভিডিও') + '" loading="lazy">' : '<span class="m-nb-video__blank"></span>') +
			'<span class="m-nb-video__play" aria-hidden="true"></span><span class="m-nb-video__prov">' + esc(prov) + '</span></a>' +
			(has(d.title) || has(d.caption) ? '<p class="m-nb-video__cap">' + (has(d.title) ? '<b>' + esc(d.title) + '</b>' : '') +
				(has(d.caption) ? (has(d.title) ? ' — ' : '') + txt(d.caption) : '') + '</p>' : '');
	};

	R.source = function (d) {
		var items = list(d.items).filter(function (it) { return has(it.n); });
		return '<p class="m-nb__kicker"><span class="m-nb__ico" aria-hidden="true">©</span>' + esc(d.title || 'তথ্যসূত্র ও কপিরাইট') + '</p>' +
			(items.length ? '<ul class="m-nb-src__list">' + items.map(function (it) {
				var u = url(it.u);
				var name = u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener nofollow">' + esc(it.n) + '</a>' : esc(it.n);
				return '<li><b>' + name + '</b>' + (has(it.x) ? '<span> — ' + txt(it.x) + '</span>' : '') + '</li>';
			}).join('') + '</ul>' : '') +
			(has(d.photo) ? '<p class="m-nb-src__line"><span>ছবি</span>' + txt(d.photo) + '</p>' : '') +
			(has(d.copy) ? '<p class="m-nb-src__line m-nb-src__copy"><span>কপিরাইট</span>' + txt(d.copy) + '</p>' : '');
	};

	R.headcard = function (d) {
		var p = d.person || {};
		var img = url(d.image);
		var face = url(p.photo);
		return '<div class="m-nb-hc__card' + (img ? '' : ' no-img') + '">' +
			(img ? '<img class="m-nb-hc__bg" src="' + esc(img) + '" alt="" loading="lazy">' : '') +
			'<div class="m-nb-hc__top">' + (face ? '<img class="m-nb-hc__face" src="' + esc(face) + '" alt="' + esc(p.name || '') + '" loading="lazy">' : '') +
			(has(p.name) ? '<p class="m-nb-hc__name">' + esc(p.name) + (has(p.role) ? '<span>' + esc(p.role) + '</span>' : '') + '</p>' : '') + '</div>' +
			'<p class="m-nb-hc__title">' + txt(d.title) + '</p>' +
			(has(d.text) ? '<p class="m-nb-hc__text">' + txt(d.text) + '</p>' : '') + '</div>';
	};

	R.keypoints = function (d) {
		return head(d, '✔', d.label || 'মূল পয়েন্ট') + '<ul class="m-nb-kp">' + list(d.items).filter(has).map(function (t) {
			return '<li>' + txt(t) + '</li>';
		}).join('') + '</ul>';
	};

	R.compare = function (d) {
		var side = function (s, cls) {
			s = s || {};
			return '<div class="m-nb-cmp__side ' + cls + '"><p class="m-nb-cmp__label">' + esc(s.label || '') + '</p><ul>' +
				list(s.items).filter(has).map(function (t) { return '<li>' + txt(t) + '</li>'; }).join('') + '</ul></div>';
		};
		return head(d, '⚖', 'তুলনা') + '<div class="m-nb-cmp__grid">' + side(d.a, 'is-a') + '<span class="m-nb-cmp__vs" aria-hidden="true">বনাম</span>' + side(d.b, 'is-b') + '</div>' + srcLine(d);
	};

	R.steps = function (d) {
		return head(d, '➜', 'ধাপে ধাপে') + '<ol class="m-nb-steps">' + list(d.items).map(function (it) {
			return '<li><p class="m-nb-steps__t">' + txt(it.t) + '</p>' + (has(it.x) ? '<p class="m-nb-steps__x">' + txt(it.x) + '</p>' : '') + '</li>';
		}).join('') + '</ol>';
	};

	R.beforeafter = function (d) {
		var b = d.before || {};
		var a = d.after || {};
		return head(d, '↔', 'আগে ও পরে') + '<div class="m-nb-ba__pair">' +
			'<figure class="m-nb-ba__fig is-before"><img src="' + esc(url(b.src)) + '" alt="' + esc(b.label || 'আগে') + '" loading="lazy"><figcaption>' + esc(b.label || 'আগে') + '</figcaption></figure>' +
			'<figure class="m-nb-ba__fig is-after"><img src="' + esc(url(a.src)) + '" alt="' + esc(a.label || 'পরে') + '" loading="lazy"><figcaption>' + esc(a.label || 'পরে') + '</figcaption></figure>' +
			'</div>' + (has(d.caption) ? '<p class="m-nb__note">' + txt(d.caption) + '</p>' : '');
	};


	// r63 — dates are typed as Bangladesh time: "2026-12-31" or "2026-12-31T17:00".
	function parseBd(v) {
		var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(v || '').trim());
		if (!m) return null;
		return { y: +m[1], mo: +m[2], d: +m[3], h: m[4] === undefined ? null : +m[4], mi: m[5] === undefined ? 0 : +m[5] };
	}
	/** Epoch ms of a typed BD time; a date without time means the end of that day. */
	function bdMs(v) {
		var t = parseBd(v);
		if (!t) return NaN;
		var h = t.h === null ? 23 : t.h, mi = t.h === null ? 59 : t.mi;
		return Date.UTC(t.y, t.mo - 1, t.d, h - 6, mi, t.h === null ? 59 : 0);
	}
	function bdIso(v) {
		var t = parseBd(v);
		if (!t) return '';
		var p = function (n) { return (n < 10 ? '0' : '') + n; };
		return t.y + '-' + p(t.mo) + '-' + p(t.d) + (t.h === null ? '' : 'T' + p(t.h) + ':' + p(t.mi) + ':00+06:00');
	}
	function bdWhen(v) {
		var t = parseBd(v);
		if (!t) return esc(v);
		var s = bn(t.d) + ' ' + MONTHS[t.mo - 1] + ' ' + bn(t.y);
		if (t.h !== null) {
			var h = t.h, part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
			var h12 = h % 12 === 0 ? 12 : h % 12;
			s += ', ' + part + ' ' + bn(h12) + ':' + bn((t.mi < 10 ? '0' : '') + t.mi);
		}
		return s;
	}
	function timeTag(v) {
		var iso = bdIso(v);
		// A plain <span> (not <time>): wp_kses_post on the server must keep every tag of a block.
		return iso ? '<span class="m-nb-when" data-at="' + esc(iso) + '">' + bdWhen(v) + '</span>' : esc(v);
	}

	R.related = function (d) {
		var items = list(d.items).filter(function (it) { return it && has(it.t) && url(it.u); });
		return head({ title: d.title }, '🔗', d.label || 'সম্পর্কিত খবর') + '<ul class="m-nb-rel">' + items.map(function (it) {
			return '<li><a class="m-nb-rel__a" href="' + esc(url(it.u)) + '">' +
				(url(it.img) ? '<img class="m-nb-rel__img" src="' + esc(url(it.img)) + '" alt="" loading="lazy" width="160" height="90">' : '<span class="m-nb-rel__img is-blank" aria-hidden="true"></span>') +
				'<span class="m-nb-rel__body">' + (has(it.c) ? '<span class="m-nb-rel__c">' + esc(it.c) + '</span>' : '') +
				'<span class="m-nb-rel__t">' + esc(it.t) + '</span></span></a></li>';
		}).join('') + '</ul>';
	};

	R.update = function (d) {
		var corr = d.type === 'correction';
		return '<p class="m-nb__kicker"><span class="m-nb__ico" aria-hidden="true">' + (corr ? '!' : '↻') + '</span>' + (corr ? 'সংশোধনী' : 'হালনাগাদ') +
			(has(d.at) ? '<span class="m-nb-up__at">' + timeTag(d.at) + '</span>' : '') + '</p>' +
			'<p class="m-nb-up__x">' + txt(d.text) + '</p>';
	};

	R.deadline = function (d) {
		var rows = list(d.items).filter(function (r) { return r && (has(r.l) || has(r.d)); });
		var h = head(d, '⏰', d.label || 'গুরুত্বপূর্ণ তারিখ');
		if (has(d.last)) {
			h += '<p class="m-nb-dl__last"><span>শেষ সময়</span><b>' + timeTag(d.last) + '</b></p>';
		}
		if (rows.length) {
			h += '<dl class="m-nb-dl__rows">' + rows.map(function (r) {
				return '<div><dt>' + txt(r.l) + '</dt><dd>' + (parseBd(r.d) ? timeTag(r.d) : txt(r.d)) + '</dd></div>';
			}).join('') + '</dl>';
		}
		if (has(d.fee)) h += '<p class="m-nb-dl__fee"><span>ফি</span>' + txt(d.fee) + '</p>';
		if (url(d.link)) h += '<p class="m-nb-dl__go"><a href="' + esc(url(d.link)) + '" target="_blank" rel="noopener">' + esc(d.linkLabel || 'আবেদনের লিংক') + ' ↗</a></p>';
		if (has(d.note)) h += '<p class="m-nb__note">' + txt(d.note) + '</p>';
		h += '<p class="m-nb-dl__over" role="note">আবেদনের সময় শেষ</p>';
		return h;
	};
	/** Past the last date? (kept on the block as a class, so the note shows also without JS once the server marks it) */
	function deadlineOver(el, d) {
		var ms = bdMs(d.last);
		if (isFinite(ms) && Date.now() > ms) el.classList.add('is-over');
	}

	function render(kind, data) {
		var d = data || {};
		var fn = R[kind];
		if (!fn) return '';
		var extra = kind === 'headcard' ? ' is-' + (d.style === 'stack' ? 'stack' : 'over') : kind === 'update' && d.type === 'correction' ? ' is-correction' : '';
		return '<div class="m-nb m-nb-' + kind + extra + '" data-nb="' + kind + '" data-mb="' + encodeURIComponent(JSON.stringify(d)) + '">' + fn(d) + '</div>';
	}

	function read(el) {
		try {
			return JSON.parse(decodeURIComponent(el.getAttribute('data-mb') || '')) || {};
		} catch (e) {
			return null;
		}
	}

	// ------------------------------------------------------------------
	// Charts (SVG)
	// ------------------------------------------------------------------

	var NS = 'http://www.w3.org/2000/svg';
	function svgEl(tag, attrs, text) {
		var e = document.createElementNS(NS, tag);
		for (var k in attrs) if (attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
		if (text != null) e.textContent = text;
		return e;
	}
	function tip(e, s) {
		e.appendChild(svgEl('title', {}, s));
		return e;
	}
	/** Bar with 4px rounded data end, square on the baseline. */
	function barPath(x, y, w, h, horiz) {
		var r = Math.min(4, (horiz ? h : w) / 2, horiz ? w : h);
		if (r <= 0) return '';
		if (horiz) return 'M' + x + ',' + y + 'h' + (w - r) + 'a' + r + ',' + r + ' 0 0 1 ' + r + ',' + r + 'v' + (h - 2 * r) + 'a' + r + ',' + r + ' 0 0 1 -' + r + ',' + r + 'h-' + (w - r) + 'z';
		return 'M' + x + ',' + (y + h) + 'v-' + (h - r) + 'a' + r + ',' + r + ' 0 0 1 ' + r + ',-' + r + 'h' + (w - 2 * r) + 'a' + r + ',' + r + ' 0 0 1 ' + r + ',' + r + 'v' + (h - r) + 'z';
	}
	function niceMax(v) {
		if (v <= 0) return 1;
		var p = Math.pow(10, Math.floor(Math.log10(v)));
		var m = [1, 2, 2.5, 5, 10].find(function (k) { return k * p >= v; });
		return m * p;
	}

	function drawChart(box, d) {
		var rows = list(d.rows).map(function (r) {
			return { l: String(r.l || ''), v: list(r.v).map(num) };
		}).filter(function (r) { return r.l || isFinite(r.v[0]); });
		if (!rows.length) return false;
		var two = rows.some(function (r) { return isFinite(r.v[1]); });
		var series = list(d.series);
		var type = d.type || 'auto';
		// Draw at the real width, so text stays readable on a phone (no shrinking of a wide picture).
		var W = Math.max(300, Math.min(760, Math.round(box.clientWidth || (box.parentNode && box.parentNode.clientWidth) || 640)));
		var narrow = W < 520;
		var narrowAuto = narrow;
		if (type === 'auto') {
			var longL = rows.some(function (r) { return r.l.length > 9; });
			type = rows.length > 8 || longL || (narrowAuto && rows.length > 5) ? 'hbar' : 'bar';
		}
		if (type === 'donut' && (two || rows.some(function (r) { return r.v[0] < 0; }))) type = 'hbar';
		var unit = d.unit ? ' ' + d.unit : '';
		var svg;
		var legend = '';
		if (two) {
			legend = '<div class="m-nb-legend">' + [0, 1].map(function (i) {
				return '<span><i class="m-nb-sw m-nb-c' + (i + 1) + '"></i>' + esc(series[i] || (i ? 'দ্বিতীয়' : 'প্রথম')) + '</span>';
			}).join('') + '</div>';
		}

		if (type === 'donut') {
			var total = rows.reduce(function (s, r) { return s + (isFinite(r.v[0]) ? r.v[0] : 0); }, 0) || 1;
			var nShow = Math.min(rows.length, 8);
			var H = narrow ? 250 + nShow * 28 : Math.max(260, 30 + nShow * 28);
			svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': d.title || 'গ্রাফ' });
			var cx = narrow ? W / 2 : 140, cy = 125, R0 = narrow ? 105 : 112, R1 = narrow ? 66 : 70, a0 = -Math.PI / 2;
			var lx = narrow ? 4 : 290, ly = narrow ? 264 : 34;
			rows.slice(0, 8).forEach(function (r, i) {
				var v = isFinite(r.v[0]) ? r.v[0] : 0;
				var a1 = a0 + (v / total) * Math.PI * 2;
				var large = a1 - a0 > Math.PI ? 1 : 0;
				var p = function (rad, a) { return (cx + rad * Math.cos(a)).toFixed(2) + ',' + (cy + rad * Math.sin(a)).toFixed(2); };
				var dd = 'M' + p(R0, a0) + 'A' + R0 + ',' + R0 + ' 0 ' + large + ' 1 ' + p(R0, a1) + 'L' + p(R1, a1) + 'A' + R1 + ',' + R1 + ' 0 ' + large + ' 0 ' + p(R1, a0) + 'z';
				if (rows.length === 1) dd = 'M' + (cx - R0) + ',' + cy + 'a' + R0 + ',' + R0 + ' 0 1 1 ' + 2 * R0 + ',0a' + R0 + ',' + R0 + ' 0 1 1 -' + 2 * R0 + ',0zM' + (cx - R1) + ',' + cy + 'a' + R1 + ',' + R1 + ' 0 1 0 ' + 2 * R1 + ',0a' + R1 + ',' + R1 + ' 0 1 0 -' + 2 * R1 + ',0z';
				svg.appendChild(tip(svgEl('path', { d: dd, class: 'm-nb-c' + (i + 1) + ' m-nb-seg', 'fill-rule': 'evenodd' }), r.l + ': ' + fmt(v) + unit));
				var y = ly + i * 28;
				svg.appendChild(svgEl('rect', { x: lx, y: y - 11, width: 14, height: 14, rx: 3, class: 'm-nb-c' + (i + 1) }));
				svg.appendChild(svgEl('text', { x: lx + 24, y: y + 1, class: 'm-nb-tx' }, r.l));
				svg.appendChild(svgEl('text', { x: W - 8, y: y + 1, 'text-anchor': 'end', class: 'm-nb-tx m-nb-strong' }, fmt(v) + unit + ' · ' + fmt((v / total) * 100) + '%'));
				a0 = a1;
			});
			svg.appendChild(svgEl('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', class: 'm-nb-tx m-nb-strong m-nb-big' }, fmt(total)));
			svg.appendChild(svgEl('text', { x: cx, y: cy + 20, 'text-anchor': 'middle', class: 'm-nb-tx m-nb-dim' }, 'মোট' + unit));
		} else if (type === 'line') {
			var H2 = narrow ? 250 : 300, L = narrow ? 44 : 56, Rm = narrow ? 14 : 24, T = 20, B = 46;
			var vals = [];
			rows.forEach(function (r) { r.v.forEach(function (v) { if (isFinite(v)) vals.push(v); }); });
			var mx = niceMax(Math.max.apply(null, vals.concat([0])));
			var mn = Math.min.apply(null, vals.concat([0]));
			mn = mn < 0 ? -niceMax(-mn) : 0;
			svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H2, role: 'img', 'aria-label': d.title || 'গ্রাফ' });
			var X = function (i) { return L + (rows.length === 1 ? (W - L - Rm) / 2 : (i * (W - L - Rm)) / (rows.length - 1)); };
			var Y = function (v) { return T + ((mx - v) / (mx - mn || 1)) * (H2 - T - B); };
			for (var g = 0; g <= 4; g++) {
				var gv = mn + ((mx - mn) * g) / 4;
				svg.appendChild(svgEl('line', { x1: L, x2: W - Rm, y1: Y(gv), y2: Y(gv), class: 'm-nb-grid' }));
				svg.appendChild(svgEl('text', { x: L - 8, y: Y(gv) + 4, 'text-anchor': 'end', class: 'm-nb-tx m-nb-dim m-nb-sm' }, fmt(gv)));
			}
			var step = Math.ceil(rows.length / (narrow ? 4 : 8));
			rows.forEach(function (r, i) {
				if (i % step === 0 || i === rows.length - 1) svg.appendChild(svgEl('text', { x: X(i), y: H2 - B + 22, 'text-anchor': 'middle', class: 'm-nb-tx m-nb-dim m-nb-sm' }, r.l));
			});
			[0, 1].slice(0, two ? 2 : 1).forEach(function (s) {
				var pts = rows.map(function (r, i) { return isFinite(r.v[s]) ? X(i).toFixed(1) + ',' + Y(r.v[s]).toFixed(1) : null; }).filter(Boolean);
				svg.appendChild(svgEl('polyline', { points: pts.join(' '), class: 'm-nb-line m-nb-s' + (s + 1) }));
				var last = -1, best = -1;
				rows.forEach(function (r, i) {
					if (!isFinite(r.v[s])) return;
					last = i;
					if (best < 0 || r.v[s] > rows[best].v[s]) best = i;
				});
				rows.forEach(function (r, i) {
					if (!isFinite(r.v[s])) return;
					var c = svgEl('circle', { cx: X(i), cy: Y(r.v[s]), r: 4.5, class: 'm-nb-dot m-nb-c' + (s + 1) });
					svg.appendChild(c);
					svg.appendChild(tip(svgEl('circle', { cx: X(i), cy: Y(r.v[s]), r: 14, class: 'm-nb-hit' }), r.l + ': ' + fmt(r.v[s]) + unit + (two ? ' (' + (series[s] || '') + ')' : '')));
					if (i === last || i === best) svg.appendChild(svgEl('text', { x: X(i), y: Y(r.v[s]) - 12, 'text-anchor': i === last && rows.length > 1 ? 'end' : 'middle', class: 'm-nb-tx m-nb-strong m-nb-sm' }, fmt(r.v[s])));
				});
			});
		} else if (type === 'hbar') {
			var rowH = two ? 40 : 32, Lw = 0;
			rows.forEach(function (r) { Lw = Math.max(Lw, r.l.length); });
			var LL = Math.min(Math.round(W * 0.36), 240, Math.max(64, Lw * 8.5 + 12));
			var H3 = rows.length * rowH + 16;
			var mx3 = Math.max.apply(null, rows.map(function (r) { return Math.max(isFinite(r.v[0]) ? r.v[0] : 0, isFinite(r.v[1]) ? r.v[1] : 0); }).concat([0])) || 1;
			svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H3, role: 'img', 'aria-label': d.title || 'গ্রাফ' });
			var room = W - LL - (narrow ? 56 : 90);
			rows.forEach(function (r, i) {
				var y0 = 8 + i * rowH;
				var maxCh = Math.floor((LL - 14) / 7.5);
				svg.appendChild(tip(svgEl('text', { x: LL - 10, y: y0 + rowH / 2 + 4, 'text-anchor': 'end', class: 'm-nb-tx' }, r.l.length > maxCh ? r.l.slice(0, maxCh - 1) + '…' : r.l), r.l));
				var bh = two ? 13 : 18;
				[0, 1].slice(0, two ? 2 : 1).forEach(function (s) {
					var v = isFinite(r.v[s]) ? r.v[s] : 0;
					var w = Math.max(v > 0 ? 2 : 0, (Math.max(0, v) / mx3) * room);
					var by = y0 + (rowH - (two ? bh * 2 + 2 : bh)) / 2 + s * (bh + 2);
					svg.appendChild(tip(svgEl('path', { d: barPath(LL, by, w, bh, true), class: 'm-nb-c' + (s + 1) }), r.l + ': ' + fmt(v) + unit));
					svg.appendChild(svgEl('text', { x: LL + w + 6, y: by + bh / 2 + 4, class: 'm-nb-tx m-nb-strong m-nb-sm' }, fmt(v)));
				});
			});
			svg.appendChild(svgEl('line', { x1: LL, x2: LL, y1: 4, y2: H3 - 4, class: 'm-nb-axis' }));
		} else {
			var H4 = narrow ? 250 : 300, L4 = narrow ? 40 : 48, T4 = 22, B4 = 50;
			var mx4 = niceMax(Math.max.apply(null, rows.map(function (r) { return Math.max(isFinite(r.v[0]) ? r.v[0] : 0, isFinite(r.v[1]) ? r.v[1] : 0); }).concat([0])));
			svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H4, role: 'img', 'aria-label': d.title || 'গ্রাফ' });
			var Y4 = function (v) { return T4 + ((mx4 - v) / mx4) * (H4 - T4 - B4); };
			for (var g4 = 0; g4 <= 4; g4++) {
				var v4 = (mx4 * g4) / 4;
				svg.appendChild(svgEl('line', { x1: L4, x2: W - 8, y1: Y4(v4), y2: Y4(v4), class: g4 ? 'm-nb-grid' : 'm-nb-axis' }));
				svg.appendChild(svgEl('text', { x: L4 - 8, y: Y4(v4) + 4, 'text-anchor': 'end', class: 'm-nb-tx m-nb-dim m-nb-sm' }, fmt(v4)));
			}
			var slot = (W - 8 - L4) / rows.length;
			var bw = Math.min(two ? 26 : 48, (slot - 10) / (two ? 2 : 1));
			rows.forEach(function (r, i) {
				var cx4 = L4 + slot * i + slot / 2;
				[0, 1].slice(0, two ? 2 : 1).forEach(function (s) {
					var v = isFinite(r.v[s]) ? Math.max(0, r.v[s]) : 0;
					var x = two ? cx4 - bw - 1 + s * (bw + 2) : cx4 - bw / 2;
					var h = Y4(0) - Y4(v);
					svg.appendChild(tip(svgEl('path', { d: barPath(x, Y4(v), bw, Math.max(h, v > 0 ? 2 : 0), false), class: 'm-nb-c' + (s + 1) }), r.l + ': ' + fmt(v) + unit));
					svg.appendChild(svgEl('text', { x: x + bw / 2, y: Y4(v) - 6, 'text-anchor': 'middle', class: 'm-nb-tx m-nb-strong m-nb-sm' }, fmt(v)));
				});
				var mc = Math.max(4, Math.floor(slot / 7));
				svg.appendChild(svgEl('text', { x: cx4, y: H4 - B4 + 20, 'text-anchor': 'middle', class: 'm-nb-tx m-nb-sm' }, r.l.length > mc ? r.l.slice(0, mc - 1) + '…' : r.l));
			});
		}
		box.innerHTML = legend;
		box.appendChild(svg);
		box.__nbW = box.clientWidth;
		return true;
	}

	// ------------------------------------------------------------------
	// hydrate: charts, video play, before/after slider
	// ------------------------------------------------------------------

	function playVideo(el, d) {
		var media = el.querySelector('.m-nb-video__media');
		if (!media) return;
		media.addEventListener('click', function (ev) {
			var yt = String(d.yt || '');
			var mp4 = url(d.mp4);
			var fb = d.provider === 'facebook' ? url(d.url) : '';
			var node = null;
			if (/^[A-Za-z0-9_-]{11}$/.test(yt)) {
				node = document.createElement('iframe');
				node.src = 'https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0';
				node.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
			} else if (mp4) {
				node = document.createElement('video');
				node.src = mp4;
				node.controls = true;
				node.autoplay = true;
				node.playsInline = true;
				if (url(d.thumb)) node.poster = url(d.thumb);
			} else if (fb) {
				node = document.createElement('iframe');
				node.src = 'https://www.facebook.com/plugins/video.php?show_text=false&autoplay=true&href=' + encodeURIComponent(fb);
				node.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
			}
			if (!node) return; // plain link opens in a new tab
			ev.preventDefault();
			node.className = 'm-nb-video__player';
			node.setAttribute('title', d.title || 'ভিডিও');
			if (node.tagName === 'IFRAME') node.setAttribute('allowfullscreen', '');
			var wrap = document.createElement('div');
			wrap.className = media.className.replace('m-nb-video__media', 'm-nb-video__media is-playing');
			wrap.appendChild(node);
			media.replaceWith(wrap);
		});
	}

	function slider(el) {
		var pair = el.querySelector('.m-nb-ba__pair');
		if (!pair || pair.querySelector('input')) return;
		pair.classList.add('is-slider');
		var range = document.createElement('input');
		range.type = 'range';
		range.min = '0';
		range.max = '100';
		range.value = '50';
		range.className = 'm-nb-ba__range';
		range.setAttribute('aria-label', 'আগে ও পরে সরিয়ে দেখুন');
		var set = function () { pair.style.setProperty('--ba', range.value + '%'); };
		range.addEventListener('input', set);
		set();
		var knob = document.createElement('span');
		knob.className = 'm-nb-ba__knob';
		knob.setAttribute('aria-hidden', 'true');
		pair.appendChild(knob);
		pair.appendChild(range);
	}

	/**
	 * @param {ParentNode} root
	 * @param {{editor?: boolean}} [opts]  editor: no click-to-play (a click selects the block)
	 */
	function hydrate(root, opts) {
		opts = opts || {};
		var els = (root || document).querySelectorAll('.m-nb[data-mb]');
		Array.prototype.forEach.call(els, function (el) {
			var kind = el.getAttribute('data-nb') || '';
			var d = read(el);
			if (!d) return;
			if (kind === 'chart') {
				var box = el.querySelector('.m-nb-chart__plot');
				if (box && drawChart(box, d)) {
					el.classList.add('is-drawn');
					var det = el.querySelector('.m-nb-chart__data');
					if (det && !el.__nbDone) det.removeAttribute('open');
				}
			} else if (kind === 'video' && !opts.editor && !el.__nbDone) {
				playVideo(el, d);
			} else if (kind === 'beforeafter') {
				slider(el);
			} else if (kind === 'deadline') {
				deadlineOver(el, d);
			}
			el.__nbDone = true;
		});
	}

	// Charts follow the width (phone turned, window resized).
	var rt = 0;
	if (typeof window !== 'undefined' && window.addEventListener) {
		window.addEventListener('resize', function () {
			clearTimeout(rt);
			rt = setTimeout(function () {
				Array.prototype.forEach.call(document.querySelectorAll('.m-nb-chart.is-drawn'), function (el) {
					var box = el.querySelector('.m-nb-chart__plot');
					var w = box ? box.clientWidth : 0;
					if (box && Math.abs(w - (box.__nbW || 0)) > 24) {
						var d = read(el);
						if (d) drawChart(box, d);
					}
				});
			}, 200);
		});
	}

	window.MeehaNB = { render: render, hydrate: hydrate, read: read, kinds: KINDS, num: num, fmt: fmt, bdMs: bdMs, bdWhen: bdWhen, version: '2.9.0' };

	if (typeof document !== 'undefined' && !window.__MEEHA_NB_NO_AUTO) {
		var go = function () { hydrate(document); };
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
		else go();
	}
})();
