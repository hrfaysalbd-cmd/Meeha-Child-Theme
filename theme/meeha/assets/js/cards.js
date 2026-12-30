/*!
 * cards.js — মিহা নিউজ ফটোকার্ড রেন্ডারার (Canvas 2D, no dependencies).
 * Geometry = DESIGN-SPEC.md §15.4 (1080 × 1080, 1080 × 1350, 1200 × 630, with/without ad strip).
 *
 *   MeehaCards.render( type, data, opts ) → Promise<HTMLCanvasElement>
 *   MeehaCards.download( canvas, filename, mime ) → Promise
 *   MeehaCards.templates  (registry: label, presets, sizes, ad, fields)
 *
 * Usable in wp-admin (studio) and on the front end (quote "ছবি ডাউনলোড", post "ফটোকার্ড ডাউনলোড").
 * Config: window.MeehaCardsConfig = { base, fonts:{serif,sans,sans600}, logo:{mode,url,fallback,light:{url,fallback}},
 *   watermark, cta, frames } — printed by PHP (studio) or passed with MeehaCards.configure( payload.config ) by the front
 *   end; the script URL is only a last-resort guess (LiteSpeed & co. may combine/move JS).
 *   MeehaCards.preview( payload, { opener, onDownload } ) → native <dialog> preview (ডাউনলোড / ছবি কপি / ক্যাপশন কপি).
 */
( function ( root ) {
	'use strict';

	var doc = root.document;
	var SCRIPT = doc && doc.currentScript ? doc.currentScript.src : '';
	var noop = function () {};

	var LOGO_D = [
		'M1.1 40V37.9H2.1Q2.9 37.9 3.5 37.7Q4.2 37.5 4.5 36.9Q4.8 36.4 4.8 35.5V16Q4.8 15 4.5 14.5Q4.2 14 3.6 13.8Q3.1 13.6 2.5 13.6H1.1V11.4H12.6L19.3 30.7L25.6 11.4H37V13.6H35.5Q35 13.6 34.4 13.8Q33.9 14 33.6 14.5Q33.3 15 33.3 15.9V35.6Q33.3 36.4 33.6 36.9Q33.9 37.4 34.4 37.7Q35 37.9 35.8 37.9H37V40H24.2V37.9H24.6Q25.4 37.9 26 37.7Q26.5 37.4 26.8 36.9Q27.1 36.4 27.1 35.4V15.4L19 40H16.3L7.8 15.4V35.3Q7.8 36.4 8.2 37Q8.6 37.5 9.2 37.7Q9.9 37.9 10.8 37.9H11.1V40ZM49.7 40.4Q44.6 40.4 42 37.5Q39.4 34.6 39.4 29.4Q39.4 23.8 42 20.9Q44.6 18 49.3 18Q53.6 18 56.1 20.5Q58.6 22.9 58.6 27.7V29.7H45.5Q45.6 33.7 47 35.6Q48.4 37.4 51.1 37.4Q53.2 37.4 54.5 36.4Q55.8 35.5 56.5 34.1Q57 34.2 57.4 34.7Q57.8 35.2 57.8 35.8Q57.8 36.9 57 37.9Q56.2 39 54.4 39.7Q52.6 40.4 49.7 40.4ZM52.5 27.2Q52.5 24.1 51.8 22.4Q51.1 20.6 49.4 20.6Q47.7 20.6 46.7 22.3Q45.7 24 45.6 27.2ZM72 40.4Q66.9 40.4 64.3 37.5Q61.6 34.6 61.6 29.4Q61.6 23.8 64.2 20.9Q66.8 18 71.6 18Q75.9 18 78.4 20.5Q80.9 22.9 80.9 27.7V29.7H67.8Q67.9 33.7 69.3 35.6Q70.7 37.4 73.4 37.4Q75.4 37.4 76.8 36.4Q78.1 35.5 78.8 34.1Q79.3 34.2 79.7 34.7Q80.1 35.2 80.1 35.8Q80.1 36.9 79.3 37.9Q78.4 39 76.7 39.7Q74.9 40.4 72 40.4ZM74.8 27.2Q74.8 24.1 74.1 22.4Q73.4 20.6 71.6 20.6Q70 20.6 69 22.3Q68 24 67.9 27.2ZM82.8 40V37.9H83Q83.9 37.9 84.6 37.7Q85.2 37.5 85.6 36.9Q86 36.3 86 35.1V14.2Q86 13.1 85.6 12.6Q85.1 12 84.4 11.9Q83.8 11.7 83.2 11.7H82.7V9.6H92.1V16.5Q92.1 17.4 92.1 18.4Q92.1 19.3 92 20.1Q92 20.8 92 21.3H92.2Q92.8 20.3 93.5 19.6Q94.3 18.9 95.5 18.5Q96.6 18 98.2 18Q101.5 18 103.2 19.9Q104.9 21.7 104.9 25.8V35Q104.9 36.3 105.2 36.9Q105.5 37.5 106.1 37.7Q106.7 37.9 107.6 37.9H107.7V40H98.8V26.8Q98.8 24.3 98.1 22.9Q97.4 21.4 95.6 21.4Q94.3 21.4 93.5 22.3Q92.8 23.2 92.5 24.6Q92.2 26 92.2 27.6V35.3Q92.2 36.4 92.5 36.9Q92.8 37.5 93.5 37.7Q94.1 37.9 95 37.9H95.1V40ZM116.2 40.4Q114.4 40.4 113 39.7Q111.6 39 110.8 37.5Q109.9 36.1 109.9 33.9Q109.9 30.6 112.1 29.1Q114.4 27.5 118.9 27.4L122.2 27.2V25Q122.2 23.6 121.9 22.6Q121.7 21.6 121.1 21Q120.5 20.5 119.4 20.5Q118.4 20.5 117.8 21Q117.2 21.5 116.9 22.5Q116.6 23.4 116.6 24.8Q114.1 24.8 112.9 24.2Q111.6 23.6 111.6 22.1Q111.6 20.6 112.7 19.7Q113.8 18.8 115.7 18.4Q117.6 18 119.8 18Q124 18 126.1 19.6Q128.2 21.1 128.2 24.8V35Q128.2 36.2 128.5 36.8Q128.7 37.4 129.2 37.6Q129.8 37.9 130.6 37.9H130.8V40H123.4L122.5 37.2H122.2Q121.3 38.3 120.5 39Q119.7 39.7 118.7 40.1Q117.7 40.4 116.2 40.4ZM118.4 37.5Q119.6 37.5 120.4 36.8Q121.2 36.2 121.7 35.1Q122.2 33.9 122.2 32.4V29.4L120.4 29.5Q118.8 29.6 117.8 30.1Q116.9 30.6 116.5 31.6Q116.1 32.6 116.1 34Q116.1 35.2 116.4 35.9Q116.6 36.7 117.1 37.1Q117.6 37.5 118.4 37.5Z',
		'M168.7 40H161.9L148.7 17.8H148.6Q148.6 18.8 148.7 20Q148.8 21.3 148.8 22.7Q148.9 24.1 148.9 25.4V40H144V11.4H150.8L163.9 33.4H164.1Q164 32.7 164 31.4Q163.9 30.2 163.8 28.7Q163.8 27.3 163.8 26.2V11.4H168.7ZM184.1 17.9Q187 17.9 189.2 19Q191.3 20.2 192.5 22.4Q193.6 24.6 193.6 27.7V30.4H179.4Q179.4 33.2 181 34.8Q182.5 36.4 185.4 36.4Q187.4 36.4 189 36Q190.7 35.6 192.4 34.8V38.9Q190.8 39.7 189.1 40Q187.4 40.4 184.9 40.4Q181.7 40.4 179.2 39.2Q176.8 38 175.4 35.5Q174 33 174 29.3Q174 25.6 175.2 23Q176.5 20.5 178.8 19.2Q181.1 17.9 184.1 17.9ZM184.2 21.8Q182.2 21.8 180.9 23Q179.7 24.3 179.5 26.8H188.5Q188.5 25.3 188 24.2Q187.6 23 186.6 22.4Q185.6 21.8 184.2 21.8ZM213.4 28.9Q213.2 27.9 212.9 26.7Q212.6 25.5 212.4 24.5Q212.2 23.4 212.1 22.8H212Q211.9 23.4 211.7 24.5Q211.4 25.5 211.2 26.7Q210.9 28 210.6 29.1L207.4 40H201.7L195.7 18.2H201L203.5 28.4Q203.8 29.5 204 30.7Q204.3 31.9 204.5 33.1Q204.7 34.3 204.7 35.2H204.9Q205 34.6 205.1 33.7Q205.3 32.8 205.5 31.9Q205.6 31 205.8 30.2L206.2 29L209.2 18.2H215L217.9 29Q218.2 29.9 218.4 31Q218.7 32.1 218.9 33.2Q219.2 34.3 219.2 35.2H219.4Q219.5 34.3 219.7 33.1Q219.8 32 220.1 30.7Q220.4 29.4 220.6 28.4L223.2 18.2H228.4L222.4 40H216.5ZM246.8 33.7Q246.8 35.8 245.8 37.3Q244.8 38.8 242.8 39.6Q240.8 40.4 237.9 40.4Q235.6 40.4 233.9 40.1Q232.1 39.8 230.6 39.1V34.6Q232.2 35.4 234.2 35.9Q236.2 36.4 237.8 36.4Q239.8 36.4 240.8 35.8Q241.8 35.2 241.8 34.1Q241.8 33.4 241.3 32.9Q240.9 32.4 239.8 31.8Q238.7 31.3 236.7 30.5Q234.7 29.7 233.4 28.9Q232 28 231.3 26.9Q230.6 25.7 230.6 23.9Q230.6 21 232.9 19.4Q235.2 17.9 239.1 17.9Q241.1 17.9 242.9 18.3Q244.7 18.7 246.5 19.5L244.9 23.2Q243.4 22.6 241.8 22.1Q240.3 21.7 239 21.7Q237.4 21.7 236.5 22.2Q235.6 22.7 235.6 23.6Q235.6 24.3 236.1 24.8Q236.5 25.2 237.6 25.8Q238.7 26.3 240.7 27Q242.6 27.8 244 28.6Q245.4 29.5 246.1 30.7Q246.8 31.9 246.8 33.7Z'
	];

	var C = {
		blue: '#025AB2', blue900: '#0B2746', red: '#CC2A1F', ink: '#142030', text: '#2A3442', muted: '#5B6676',
		line: '#DFE4EA', white: '#FFFFFF', sun: '#F2A33A', tint: '#CFE3F8'
	};
	var FAM = {
		serif: '"MeehaCard Serif", "Meeha Serif", "Noto Serif Bengali", "Kohinoor Bangla", "Nirmala UI", serif',
		sans: '"MeehaCard Sans", "Meeha Sans", "Noto Sans Bengali", "Kohinoor Bangla", "Nirmala UI", sans-serif',
		georgia: 'Georgia, "Times New Roman", "DejaVu Serif", serif',
		lit: '"MeehaCard Literary", "Meeha Literary", "Tiro Bangla", "Noto Serif Bengali", "Kohinoor Bangla", serif'
	};
	var SIZES = {
		'1080x1080': [ 1080, 1080 ], '1080x1350': [ 1080, 1350 ], '1200x630': [ 1200, 630 ], '1080x1920': [ 1080, 1920 ],
		square: [ 1080, 1080 ], portrait: [ 1080, 1350 ], landscape: [ 1200, 630 ], story: [ 1080, 1920 ]
	};
	var STRIP_H = 120;
	/* 2.4.4 render-time state (set and cleared inside one synchronous draw) */
	var REG = null, MAINS = null, CUR = null, TSC = 1, LOGO = null;
	/* r78: opts.tone (a palette name or '#rrggbb') recolours the whole card, opts.hiColor the **marked** words.
	   Set only while one card is drawn (drawing is synchronous). */
	var TONE = null;
	function tonePal( v ) {
		if ( NP[ v ] ) { return NP[ v ]; }
		if ( ! hexOk( v ) ) { return null; }
		var b = v, i = 0;
		while ( lum( b ) > 0.18 && i++ < 24 ) { b = mixHex( b, '#000000', 0.08 ); } /* white words on it stay readable */
		return { label: '', a: mixHex( b, '#000000', 0.45 ), b: b, deep: mixHex( b, '#000000', 0.68 ), mid: mixHex( b, '#FFFFFF', 0.12 ), soft: mixHex( b, '#FFFFFF', 0.42 ), acc: '#FFC20E', accInk: '#1B1400', tint: mixHex( b, '#FFFFFF', 0.84 ) };
	}
	function toneOf( opts ) {
		var P = tonePal( opts.tone ), hi = hexOk( opts.hiColor ) ? opts.hiColor : '';
		return P || hi ? { P: P, hi: hi, blue: C.blue, blue900: C.blue900, tint: C.tint } : null;
	}
	function toneIn( T ) { TONE = T; if ( T && T.P ) { C.blue = T.P.b; C.blue900 = T.P.a; C.tint = T.P.tint; } }
	function toneOut() { if ( TONE ) { C.blue = TONE.blue; C.blue900 = TONE.blue900; C.tint = TONE.tint; } TONE = null; }
	/* the marked words in the chosen colour: as text on dark, as a marker behind dark words */
	function toneHi( s ) {
		if ( ! TONE || ! TONE.hi ) { return s; }
		var h = TONE.hi, i = 0;
		if ( ! s.hiBg && lum( s.color ) > 0.4 ) { while ( lum( h ) < 0.3 && i++ < 24 ) { h = mixHex( h, '#FFFFFF', 0.1 ); } return Object.assign( {}, s, { hi: h } ); }
		return Object.assign( {}, s, { hiBg: h, hi: lum( h ) > 0.25 ? '#141414' : '#FFFFFF' } );
	}
	function toned( v, k ) { return TONE && TONE.P ? TONE.P[ k ] : v; }
	var INK = null; /* r57: boxes (canvas px) of the text and logos drawn on the card, so the QR finds a free corner */
	function inkBox( ctx, x, y, w, h ) {
		if ( ! INK || ( CUR && ctx.canvas !== CUR ) || ! ( w > 0 && h > 0 ) ) { return; }
		var m = ctx.getTransform ? ctx.getTransform() : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
		var xs = [], ys = [];
		[ [ x, y ], [ x + w, y ], [ x, y + h ], [ x + w, y + h ] ].forEach( function ( p ) { xs.push( m.a * p[ 0 ] + m.c * p[ 1 ] + m.e ); ys.push( m.b * p[ 0 ] + m.d * p[ 1 ] + m.f ); } );
		var x0 = Math.min.apply( null, xs ), y0 = Math.min.apply( null, ys );
		INK.push( [ x0, y0, Math.max.apply( null, xs ) - x0, Math.max.apply( null, ys ) - y0 ] );
	}
	/* every fillText on the card's canvas leaves its box in INK (instance property: the prototype stays untouched) */
	function inkWatch( ctx ) {
		var ft = ctx.fillText;
		ctx.fillText = function ( t, x, y, mw ) {
			try {
				var mt = this.measureText( t ), w = mw ? Math.min( mw, mt.width ) : mt.width, al = this.textAlign;
				var asc = mt.actualBoundingBoxAscent || parseFloat( this.font ) * 0.8 || 20, dsc = mt.actualBoundingBoxDescent || 6;
				var x0 = 'right' === al || 'end' === al ? x - w : ( 'center' === al ? x - w / 2 : x );
				inkBox( this, x0, y - asc, w, asc + dsc );
			} catch ( e ) { /* measuring never stops the card */ }
			return ft.call( this, t, x, y, mw );
		};
		return function () { delete ctx.fillText; };
	}
	function reg( ctx, k, i, x, y, w, h ) {
		if ( ! REG || ( CUR && ctx.canvas !== CUR ) ) { return; }
		var m = ctx.getTransform ? ctx.getTransform() : { a: 1, d: 1, e: 0, f: 0 };
		REG.push( { k: k, i: i, x: x * m.a + m.e, y: y * m.d + m.f, w: w * m.a, h: h * m.d } );
	}

	/* quote frames: per-type colours (DESIGN-SPEC §15.4 · 5) */
	var QUOTE = {
		politics:   { bg: '#0D2747', ink: '#FFFFFF', accent: '#8FC2F7', align: 'left', label: 'রাজনীতি' },
		faith:      { bg: '#0E3A35', ink: '#F6EEDC', accent: '#D8B567', align: 'center', label: 'ধর্ম ও আধ্যাত্মিক' },
		literature: { bg: '#F7F1E3', ink: '#2D2A25', accent: '#1D4F91', align: 'center', label: 'সাহিত্য' },
		inspire:    { bg: '#F4A73B', ink: '#2A1606', accent: '#6B2A08', align: 'left', label: 'অনুপ্রেরণা' },
		history:    { bg: '#E8DAB9', ink: '#3B2914', accent: '#8A4B1E', align: 'left', label: 'ইতিহাস' },
		sports:     { bg: '#11553A', ink: '#FFFFFF', accent: '#F3D34A', align: 'left', label: 'খেলা' },
		opinion:    { bg: '#025AB2', ink: '#FFFFFF', accent: '#CFE3F8', align: 'left', label: 'মতামত' }
	};

	function cfg() { return root.MeehaCardsConfig || {}; }
	function base() {
		var c = cfg();
		if ( c.base ) { return /\/$/.test( c.base ) ? c.base : c.base + '/'; }
		var m = SCRIPT.match( /^(.*\/)assets\/(?:js|dist)\/[^\/]*$/ );
		return m ? m[ 1 ] : '';
	}
	function str( v ) { return ( null === v || undefined === v ) ? '' : String( v ).replace( /\s+/g, ' ' ).trim(); }
	function strKeepNl( v ) {
		return ( null === v || undefined === v ) ? '' : String( v ).replace( /\r\n?/g, '\n' ).replace( /[ \t  ]+/g, ' ' ).replace( / *\n */g, '\n' ).trim();
	}

	/* ------------------------------------------------------------------ fonts */
	var fontsPromise = null;
	function loadFonts() {
		if ( fontsPromise ) { return fontsPromise; }
		var c = cfg(), f = c.fonts || {}, b = base(), jobs = [];
		var files = [
			[ 'MeehaCard Serif', f.serif || b + 'assets/fonts/meeha-serif-bn-700.woff2', '700' ],
			[ 'MeehaCard Sans', f.sans || b + 'assets/fonts/meeha-sans-bn-400.woff2', '400' ],
			[ 'MeehaCard Sans', f.sans600 || b + 'assets/fonts/meeha-sans-bn-600.woff2', '600' ],
			[ 'MeehaCard Literary', f.lit || b + 'assets/fonts/meeha-literary-bn-400.woff2', '400' ]
		];
		if ( root.FontFace && doc.fonts ) {
			files.forEach( function ( x ) {
				try {
					var ff = new root.FontFace( x[ 0 ], 'url("' + x[ 1 ] + '") format("woff2")', { weight: x[ 2 ], style: 'normal' } );
					doc.fonts.add( ff );
					jobs.push( ff.load().catch( noop ) );
				} catch ( e ) { /* ignore */ }
			} );
			/* the theme's own faces (A: tokens.css) — harmless if absent */
			[ '700 80px "Meeha Serif"', '400 30px "Meeha Sans"', '600 30px "Meeha Sans"' ].forEach( function ( q ) {
				try { jobs.push( doc.fonts.load( q, 'অআ' ).catch( noop ) ); } catch ( e ) { /* ignore */ }
			} );
		}
		fontsPromise = Promise.all( jobs ).then( noop, noop );
		return fontsPromise;
	}

	/* ------------------------------------------------------------------ images */
	var imgCache = {};
	/* Same-origin variant of a CDN / WebP-rewritten upload URL: https://cdn.x/wp-content/uploads/a.jpg(.webp) →
	   {this site}/wp-content/uploads/a.jpg. '' when the URL is already a plain same-origin file. */
	function sameOriginVariant( src ) {
		if ( /^(data|blob):/i.test( src ) ) { return ''; }
		try {
			var u = new URL( src, root.location.href ), path = u.pathname.replace( /(\.(?:jpe?g|png|gif))\.webp$/i, '$1' );
			if ( u.origin === root.location.origin && path === u.pathname ) { return ''; }
			return root.location.origin + path + u.search;
		} catch ( e ) { return ''; }
	}
	function loadOne( src ) {
		if ( imgCache[ src ] ) { return imgCache[ src ]; }
		imgCache[ src ] = new Promise( function ( resolve ) {
			var img = new Image();
			/* always CORS mode: a cross-origin (or redirected) image without CORS fails here instead of tainting
			   the canvas, and the next candidate is tried */
			if ( ! /^(data|blob):/i.test( src ) ) { img.crossOrigin = 'anonymous'; }
			img.decoding = 'async';
			img.onload = function () { resolve( img ); };
			img.onerror = function () { delete imgCache[ src ]; resolve( null ); };
			img.src = src;
		} );
		return imgCache[ src ];
	}
	/* src: URL | [URL, fallback…] | {url, fallback} | <img>/canvas. Candidates are tried in order, then their
	   same-origin variants (CDN host / .webp suffix dropped). */
	function loadImage( src ) {
		if ( ! src ) { return Promise.resolve( null ); }
		if ( typeof src === 'object' && ! Array.isArray( src ) && ( src.naturalWidth || src.width ) ) { return Promise.resolve( src ); }
		var list = Array.isArray( src ) ? src : ( typeof src === 'object' ? [ src.url, src.fallback ] : [ src ] );
		list = list.filter( function ( x ) { return !! x && 'string' === typeof x; } );
		list.slice().forEach( function ( x ) { var v = sameOriginVariant( x ); if ( v ) { list.push( v ); } } );
		list = list.filter( function ( x, i ) { return list.indexOf( x ) === i; } );
		return list.reduce( function ( p, x ) { return p.then( function ( img ) { return img || loadOne( x ); } ); }, Promise.resolve( null ) );
	}

	/* ------------------------------------------------------------------ text */
	function fontStr( w, size, fam ) { return w + ' ' + size + 'px ' + FAM[ fam || 'sans' ]; }
	var vmCache = {};
	/* CSS line box: the content area (ascent + descent) is centred in the line height. */
	function baseline( ctx, top, lineH ) {
		var k = ctx.font, m = vmCache[ k ];
		if ( ! m ) {
			var t = ctx.measureText( 'অকিগ্রMy' ), asc, desc, size = parseFloat( ( k.match( /(\d+(?:\.\d+)?)px/ ) || [ 0, 30 ] )[ 1 ] );
			if ( t.fontBoundingBoxAscent ) { asc = t.fontBoundingBoxAscent; desc = t.fontBoundingBoxDescent; } else { asc = size * 1.07; desc = size * 0.53; }
			m = vmCache[ k ] = { asc: asc, desc: desc };
		}
		return Math.round( top + ( lineH - ( m.asc + m.desc ) ) / 2 + m.asc );
	}
	function width( ctx, s ) { return ctx.measureText( unmark( s ) ).width; }
	/* **শব্দ** = highlighted words (মতামত / উক্তি / সাহিত্য); the markers are never drawn */
	function unmark( s ) { return String( s ).replace( /\*\*/g, '' ); }
	function firstGrapheme( s ) {
		s = str( s );
		if ( ! s ) { return ''; }
		if ( root.Intl && Intl.Segmenter ) {
			try { var it = new Intl.Segmenter( 'bn', { granularity: 'grapheme' } ).segment( s )[ Symbol.iterator ]().next(); if ( it && it.value ) { return it.value.segment; } } catch ( e ) { /* ignore */ }
		}
		var m = s.match( /^[ঀ-৿](?:[ঁ-ঃ়া-ৌৗ]|্[ক-হ])*/ );
		return m ? m[ 0 ] : Array.from( s )[ 0 ];
	}
	function graphemes( s ) {
		if ( root.Intl && Intl.Segmenter ) {
			try { return Array.from( new Intl.Segmenter( 'bn', { granularity: 'grapheme' } ).segment( s ), function ( x ) { return x.segment; } ); } catch ( e ) { /* ignore */ }
		}
		return s.match( /[\s\S](?:[ঁ-ঃ়া-্ৗ‌‍]|্[ক-হ])*/g ) || [];
	}
	/* Truncate with "…" so it fits maxW: drop whole words first, graphemes only for a single overlong word. */
	function ellipsize( ctx, s, maxW ) {
		if ( width( ctx, s ) <= maxW ) { return s; }
		var words = s.split( ' ' );
		while ( words.length > 1 ) {
			words.pop();
			var t = words.join( ' ' ).replace( /[\s,;:।\-–—]+$/, '' ) + '…';
			if ( width( ctx, t ) <= maxW ) { return t; }
		}
		var g = graphemes( words[ 0 ] || '' );
		while ( g.length > 1 ) { g.pop(); if ( width( ctx, g.join( '' ) + '…' ) <= maxW ) { return g.join( '' ) + '…'; } }
		return '…';
	}
	/* tokens: words split on spaces only (ZWJ/ZWNJ/NBSP never split); '\n' = forced break */
	function tokens( s ) {
		var out = [];
		strKeepNl( s ).split( '\n' ).forEach( function ( para, i ) {
			if ( i ) { out.push( '\n' ); }
			para.split( ' ' ).forEach( function ( w ) { if ( w ) { out.push( w ); } } );
		} );
		return out;
	}
	function wrapGreedy( wds, ws, sp, maxW ) {
		var lines = [], cur = [], cw = 0, over = false;
		for ( var i = 0; i < wds.length; i++ ) {
			if ( '\n' === wds[ i ] ) { lines.push( cur ); cur = []; cw = 0; continue; }
			var w = ws[ i ];
			if ( w > maxW ) { over = true; }
			if ( cur.length && cw + sp + w > maxW ) { lines.push( cur ); cur = [ i ]; cw = w; } else { cw += ( cur.length ? sp : 0 ) + w; cur.push( i ); }
		}
		if ( cur.length || ! lines.length ) { lines.push( cur ); }
		return { lines: lines, over: over };
	}
	/* balance: exactly n lines (n = greedy count), every line ≤ maxW, minimise Σ(target − width)² so the lines are
	   as even as possible (no single-word last line); ties prefer longer upper lines. Forced breaks → greedy at the
	   narrowest measure that keeps n lines. */
	function balanceLines( wds, ws, sp, maxW, n ) {
		var i, j, k;
		if ( wds.indexOf( '\n' ) > -1 ) {
			var lo = maxW * 0.45, hi = maxW, best = null;
			for ( k = 0; k < 14; k++ ) { var mid = ( lo + hi ) / 2, t = wrapGreedy( wds, ws, sp, mid ); if ( ! t.over && t.lines.length <= n ) { hi = mid; best = t.lines; } else { lo = mid; } }
			return best;
		}
		var N = wds.length, total = 0;
		for ( i = 0; i < N; i++ ) { total += ws[ i ]; }
		total += sp * ( N - 1 );
		var target = total / n, INF = 1e18;
		var lw = function ( a, b ) { var w = sp * ( b - a - 1 ); for ( var q = a; q < b; q++ ) { w += ws[ q ]; } return w; };
		/* cost[l][j] = best cost to set words [0,j) on l lines */
		var cost = [], from = [];
		for ( k = 0; k <= n; k++ ) { cost.push( new Array( N + 1 ).fill( INF ) ); from.push( new Array( N + 1 ).fill( -1 ) ); }
		cost[ 0 ][ 0 ] = 0;
		for ( k = 1; k <= n; k++ ) {
			for ( j = k; j <= N; j++ ) {
				for ( i = k - 1; i < j; i++ ) {
					if ( cost[ k - 1 ][ i ] >= INF ) { continue; }
					var w = lw( i, j );
					if ( w > maxW ) { continue; }
					var d = target - w, c = cost[ k - 1 ][ i ] + d * d + ( k < n && w < target ? 0.15 * d * d : 0 );
					if ( c < cost[ k ][ j ] ) { cost[ k ][ j ] = c; from[ k ][ j ] = i; }
				}
			}
		}
		if ( cost[ n ][ N ] >= INF ) { return null; }
		var lines = [], e = N;
		for ( k = n; k > 0; k-- ) { var st = from[ k ][ e ], l = []; for ( i = st; i < e; i++ ) { l.push( i ); } lines.unshift( l ); e = st; }
		return lines;
	}
	/* fit( text, box{x,y,w,h}, maxLines, sizeMax, sizeMin, lh ) — DESIGN-SPEC §15.3 */
	function fit( ctx, text, s ) {
		if ( 1 !== TSC && ! s.fixed ) { s = Object.assign( {}, s, { max: Math.round( s.max * TSC ), min: Math.round( s.min * Math.min( 1, TSC ) ), lhPx: s.lhPx ? s.lhPx * TSC : s.lhPx } ); }
		var wds = tokens( text ), step = s.step || 2, size, res = null;
		var lhOf = function ( sz ) { return s.lhPx ? Math.round( s.lhPx * sz / s.max ) : Math.round( sz * ( s.lh || 1.375 ) ); };
		if ( ! wds.length ) { return { size: s.max, lineH: lhOf( s.max ), lines: [] }; }
		for ( size = s.max; size >= s.min; size -= step ) {
			ctx.font = fontStr( s.weight || 700, size, s.fam || 'serif' );
			var ws = wds.map( function ( w ) { return '\n' === w ? 0 : width( ctx, w ); } ), sp = width( ctx, ' ' );
			var g = wrapGreedy( wds, ws, sp, s.w ), lineH = lhOf( size ), n = g.lines.length;
			if ( ! g.over && n <= s.maxLines && ( ! s.h || n * lineH <= s.h ) ) {
				var best = g.lines;
				if ( n > 1 && false !== s.balance ) { best = balanceLines( wds, ws, sp, s.w, n ) || g.lines; }
				res = { size: size, lineH: lineH, lines: best.map( function ( l ) { return l.map( function ( i ) { return wds[ i ]; } ).join( ' ' ); } ) };
				break;
			}
			if ( size - step < s.min && size !== s.min ) { size = s.min + step; }
		}
		if ( ! res ) {
			/* at sizeMin still too long → keep what fits, ellipsize the last line */
			size = s.min;
			ctx.font = fontStr( s.weight || 700, size, s.fam || 'serif' );
			var ws2 = wds.map( function ( w ) { return '\n' === w ? 0 : width( ctx, w ); } ), sp2 = width( ctx, ' ' );
			var lineH2 = lhOf( size ), maxN = s.maxLines;
			if ( s.h ) { maxN = Math.max( 1, Math.min( maxN, Math.floor( s.h / lineH2 ) ) ); }
			var g2 = wrapGreedy( wds, ws2, sp2, s.w ).lines;
			var lines = g2.slice( 0, maxN ).map( function ( l ) { return l.map( function ( i ) { return wds[ i ]; } ).join( ' ' ); } );
			var rest = g2.slice( maxN - 1 ).map( function ( l ) { return l.map( function ( i ) { return wds[ i ]; } ).join( ' ' ); } ).join( ' ' );
			lines[ lines.length - 1 ] = ellipsize( ctx, g2.length > maxN ? rest + ' …' : rest, s.w );
			lines = lines.map( function ( l ) { return width( ctx, l ) > s.w ? ellipsize( ctx, l, s.w ) : l; } );
			res = { size: size, lineH: lineH2, lines: lines, truncated: true };
		}
		res.weight = s.weight || 700; res.fam = s.fam || 'serif';
		return res;
	}
	/* draw a fit() result: valign top|middle|bottom inside {y,h} or from s.bottom */
	function drawFit( ctx, r, s ) {
		s = toneHi( s );
		ctx.font = fontStr( r.weight, r.size, r.fam );
		ctx.fillStyle = s.color;
		ctx.textAlign = s.align || 'left';
		ctx.textBaseline = 'alphabetic';
		var total = r.lines.length * r.lineH, top;
		if ( undefined !== s.bottom ) { top = s.bottom - total; } else if ( 'middle' === s.valign ) { top = s.y + ( s.h - total ) / 2; } else { top = s.y; }
		top = Math.round( top );
		var x = 'center' === s.align ? s.x + s.w / 2 : ( 'right' === s.align ? s.x + s.w : s.x );
		var on = false;
		r.lines.forEach( function ( l, i ) {
			var by = baseline( ctx, top + i * r.lineH, r.lineH );
			if ( l.indexOf( '**' ) < 0 && ! ( on && s.hiBg ) ) {
				ctx.fillStyle = on && s.hi ? s.hi : s.color;
				ctx.fillText( l, Math.round( x ), by );
				return;
			}
			/* segments: toggled by ** (a highlight may run across lines) */
			var parts = l.split( '**' ), lx = x - ( 'center' === s.align ? width( ctx, l ) / 2 : ( 'right' === s.align ? width( ctx, l ) : 0 ) );
			ctx.textAlign = 'left';
			parts.forEach( function ( p, j ) {
				if ( j ) { on = ! on; }
				if ( ! p ) { return; }
				var pw = ctx.measureText( p ).width;
				if ( on && s.hiBg ) { ctx.fillStyle = s.hiBg; ctx.fillRect( Math.round( lx - 4 ), Math.round( by - r.size * 0.78 ), Math.round( pw + 8 ), Math.round( r.size * 1.02 ) ); }
				ctx.fillStyle = on && s.hi ? s.hi : s.color;
				ctx.fillText( p, Math.round( lx ), by );
				lx += pw;
			} );
			ctx.textAlign = s.align || 'left';
		} );
		return { top: top, bottom: top + total };
	}
	/* one line: shrink max→min to fit maxW, then ellipsis. align: left (x) | right (x = right edge) | center (x = centre) */
	function line( ctx, text, s ) {
		text = unmark( str( text ) );
		if ( ! text ) { return 0; }
		var size = s.size, min = s.min || s.size;
		ctx.font = fontStr( s.weight || 400, size, s.fam || 'sans' );
		if ( s.maxW ) {
			while ( size > min && width( ctx, text ) > s.maxW ) { size -= 2; if ( size < min ) { size = min; } ctx.font = fontStr( s.weight || 400, size, s.fam || 'sans' ); }
			if ( width( ctx, text ) > s.maxW ) { text = ellipsize( ctx, text, s.maxW ); }
		}
		ctx.fillStyle = s.color;
		ctx.textAlign = s.align || 'left';
		ctx.textBaseline = 'alphabetic';
		ctx.fillText( text, Math.round( s.x ), baseline( ctx, s.top, s.lh ) );
		return width( ctx, text );
	}

	/* ------------------------------------------------------------------ shapes */
	function rect( ctx, x, y, w, h, color ) { ctx.fillStyle = color; ctx.fillRect( x, y, w, h ); }
	function rrect( ctx, x, y, w, h, r ) {
		ctx.beginPath(); ctx.moveTo( x + r, y ); ctx.arcTo( x + w, y, x + w, y + h, r ); ctx.arcTo( x + w, y + h, x, y + h, r );
		ctx.arcTo( x, y + h, x, y, r ); ctx.arcTo( x, y, x + w, y, r ); ctx.closePath();
	}
	/* CSS linear-gradient(angle) over a W×H box at (x,y) */
	function cssLinear( ctx, deg, x, y, w, h, stops ) {
		var a = deg * Math.PI / 180, dx = Math.sin( a ), dy = -Math.cos( a );
		var len = Math.abs( w * dx ) + Math.abs( h * dy ), cx = x + w / 2, cy = y + h / 2;
		var g = ctx.createLinearGradient( cx - dx * len / 2, cy - dy * len / 2, cx + dx * len / 2, cy + dy * len / 2 );
		stops.forEach( function ( s ) { g.addColorStop( s[ 0 ], s[ 1 ] ); } );
		return g;
	}
	var NO_VF = false; /* a রেডিমেড নকশা brings its own corners and tags: the stock camera corners stay off */
	function viewfinder( ctx, x, y, corner, color, arm, stroke ) {
		if ( NO_VF ) { return; }
		arm = arm || 56; stroke = stroke || 6;
		ctx.fillStyle = color;
		if ( 'tl' === corner ) { ctx.fillRect( x, y, arm, stroke ); ctx.fillRect( x, y, stroke, arm ); } else { ctx.fillRect( x, y + arm - stroke, arm, stroke ); ctx.fillRect( x + arm - stroke, y, stroke, arm ); }
	}
	function sunMark( ctx, x, y ) {
		if ( ! root.Path2D ) { return; }
		ctx.save(); ctx.translate( x, y );
		ctx.fillStyle = C.sun; ctx.fill( new Path2D( 'M8 40a28 28 0 0 1 56 0z' ) );
		ctx.strokeStyle = C.sun; ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.stroke( new Path2D( 'M36 2v6M10 12l4 4M62 12l-4 4M0 30h4M68 30h4' ) );
		ctx.lineCap = 'butt'; ctx.lineWidth = 3; ctx.stroke( new Path2D( 'M0 42h72' ) );
		ctx.restore();
	}
	function ribbon( ctx, x, y, color, scale ) {
		if ( ! root.Path2D ) { return; }
		ctx.save(); ctx.translate( x, y ); if ( scale ) { ctx.scale( scale, scale ); }
		ctx.fillStyle = color;
		ctx.fill( new Path2D( 'M42 6C24 6 20 30 33 48L14 92l14-4 6 12 8-40 8 40 6-12 14 4-19-44C64 30 60 6 42 6zm0 11c9 0 11 13 5 23l-5 7-5-7c-6-10-4-23 5-23z' ), 'evenodd' );
		ctx.restore();
	}
	/* logo: bundled vector (viewBox -2 6 252 44) in any colour, or the site's custom_logo image (contain) */
	var logoPaths = null;
	/* relative luminance of #rgb/#rrggbb (0 dark … 1 light); the vector logo colour tells the background:
	   a light logo colour means the logo sits on a dark background */
	function lum( hex ) {
		var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec( String( hex || '' ) );
		if ( ! m ) { return 0; }
		var h = 3 === m[ 1 ].length ? m[ 1 ].replace( /./g, '$&$&' ) : m[ 1 ];
		var c = [ 0, 2, 4 ].map( function ( i ) { var v = parseInt( h.substr( i, 2 ), 16 ) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow( ( v + 0.055 ) / 1.055, 2.4 ); } );
		return 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];
	}
	function logo( ctx, x, top, w, color, align, A ) {
		if ( TONE && TONE.P && color === C.blue ) { color = TONE.blue; } /* the logo keeps the brand's own blue */
		if ( LOGO ) {
			if ( 'auto' !== LOGO.pos ) { if ( ! LOGO.seen ) { LOGO.seen = { w: w, color: color }; } return; }
			if ( 1 !== LOGO.scale ) { var nw = w * LOGO.scale; top -= ( nw - w ) * 44 / 252 / 2; w = nw; }
		}
		var s = w / 252, h = 44 * s;
		if ( 'right' === align ) { x -= w; } else if ( 'center' === align ) { x -= w / 2; }
		inkBox( ctx, x - 8, top - 8, w + 16, h * 1.2 + 16 );
		var bl = BRANDP && ! ( A && A.logoImg ) ? cfg().brandLogo : null;
		if ( bl && bl.d && bl.w > 0 && bl.h > 0 && root.Path2D ) {
			/* 2.4.14: the real Meeha wordmark (configure({ brandLogo: { d, w, h } })) on the উক্তি কার্ড */
			if ( ! brandPath || brandPath.d !== bl.d ) { brandPath = { d: bl.d, p: new Path2D( bl.d ) }; }
			var bk = Math.min( w / bl.w, h * 1.3 / bl.h ), bw = bl.w * bk, bh = bl.h * bk;
			var bx = x + ( 'right' === align ? w - bw : ( 'center' === align ? ( w - bw ) / 2 : 0 ) ), by = top + ( h - bh ) / 2;
			ctx.save(); ctx.translate( bx, by ); ctx.scale( bk, bk ); ctx.fillStyle = color; ctx.fill( brandPath.p, 'evenodd' ); ctx.restore();
			return;
		}
		if ( A && A.logoImg ) {
			/* site logo image: always on a white rounded plate (clear on white, blue or photo backgrounds); only a
			   configured light logo on a dark background is drawn without the plate */
			var dark = lum( color ) > 0.4, plate = ! ( dark && A.logoLight ), im = dark && A.logoLight ? A.logoLight : A.logoImg;
			var iw = im.naturalWidth || im.width || 300, ih = im.naturalHeight || im.height || 80; /* SVG without intrinsic size */
			var px = plate ? Math.round( h * 0.34 ) : 0, py = plate ? Math.round( h * 0.2 ) : 0;
			var r = Math.min( ( w - 2 * px ) / iw, ( h * 1.15 ) / ih ), dw = iw * r, dh = ih * r;
			var lx = 'right' === align ? x + w - dw - px : ( 'center' === align ? x + ( w - dw ) / 2 : x + px ), ly = top + ( h - dh ) / 2;
			if ( plate ) {
				var bx = Math.round( lx - px ), by = Math.round( ly - py ), bw = Math.round( dw + 2 * px ), bh = Math.round( dh + 2 * py ), br = Math.round( Math.min( 16, h * 0.3 ) );
				ctx.save(); ctx.shadowColor = dark ? 'rgba(0,0,0,.26)' : 'rgba(11,39,70,.16)'; ctx.shadowBlur = dark ? 14 : 12; ctx.shadowOffsetY = 3; ctx.fillStyle = '#FFFFFF';
				rrect( ctx, bx, by, bw, bh, br ); ctx.fill();
				ctx.restore();
				if ( ! dark ) { ctx.save(); ctx.strokeStyle = 'rgba(11,39,70,.12)'; ctx.lineWidth = 1.5; rrect( ctx, bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5, br ); ctx.stroke(); ctx.restore(); }
			}
			ctx.drawImage( im, Math.round( lx ), Math.round( ly ), Math.round( dw ), Math.round( dh ) );
			return;
		}
		if ( ! root.Path2D ) { line( ctx, 'Meeha News', { x: x, top: top, lh: h, size: Math.round( h * 0.8 ), weight: 700, fam: 'georgia', color: color } ); return; }
		if ( ! logoPaths ) { logoPaths = LOGO_D.map( function ( d ) { return new Path2D( d ); } ); }
		/* matches the prototype's <svg viewBox='-2 6 252 44'><use href='#m-logo'/> (symbol viewBox applied twice) */
		ctx.save(); ctx.translate( x + 4 * s, top - 12 * s ); ctx.scale( s, s ); ctx.fillStyle = color;
		logoPaths.forEach( function ( p ) { ctx.fill( p ); } );
		ctx.restore();
	}
	/* photo: cover a box with focal point (0–100 %) and zoom (1–2) */
	function cover( ctx, img, x, y, w, h, focus, zoom ) {
		if ( ! img ) { return false; }
		var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
		if ( ! iw || ! ih ) { return false; }
		if ( MAINS ) { var ix = MAINS.indexOf( img ); if ( ix > -1 ) { reg( ctx, 'photo', ix, x, y, w, h ); } }
		var z = Math.max( 0.4, Math.min( 3, +zoom || 1 ) ), fx = ( focus && isFinite( focus.x ) ? focus.x : 50 ) / 100, fy = ( focus && isFinite( focus.y ) ? focus.y : 50 ) / 100;
		if ( z < 1 ) {
			/* 2.4.4 zoom out: the whole photo smaller, on a blurred copy of itself */
			ctx.save(); ctx.beginPath(); ctx.rect( x, y, w, h ); ctx.clip();
			if ( 'filter' in ctx ) { ctx.filter = 'blur(26px) brightness(.7) saturate(1.15)'; cover( ctx, img, x - 40, y - 40, w + 80, h + 80, focus, 1 ); ctx.filter = 'none'; } else { ctx.fillStyle = '#0B1E3F'; ctx.fillRect( x, y, w, h ); }
			var k = Math.max( w / iw, h / ih ) * z, dw = iw * k, dh = ih * k;
			var dx = dw <= w ? x + ( w - dw ) / 2 : Math.max( x + w - dw, Math.min( x, x + w / 2 - fx * dw ) );
			var dy = dh <= h ? y + ( h - dh ) / 2 : Math.max( y + h - dh, Math.min( y, y + h / 2 - fy * dh ) );
			ctx.drawImage( img, dx, dy, dw, dh );
			ctx.restore();
			return true;
		}
		var sc = Math.max( w / iw, h / ih ) * z;
		var sw = w / sc, sh = h / sc;
		var sx = Math.max( 0, Math.min( iw - sw, fx * iw - sw / 2 ) ), sy = Math.max( 0, Math.min( ih - sh, fy * ih - sh / 2 ) );
		ctx.drawImage( img, sx, sy, sw, sh, x, y, w, h );
		return true;
	}
	function placeholder( ctx, x, y, w, h ) {
		var g = ctx.createLinearGradient( x, y, x, y + h );
		g.addColorStop( 0, '#C9D3DE' ); g.addColorStop( 1, '#9AA8B8' );
		ctx.fillStyle = g; ctx.fillRect( x, y, w, h );
	}
	function grayscaleCopy( img, w, h, focus, zoom ) {
		var c = doc.createElement( 'canvas' ); c.width = w; c.height = h;
		var x = c.getContext( '2d' ); cover( x, img, 0, 0, w, h, focus, zoom );
		try {
			var d = x.getImageData( 0, 0, w, h ), p = d.data;
			for ( var i = 0; i < p.length; i += 4 ) {
				var l = 0.2126 * p[ i ] + 0.7152 * p[ i + 1 ] + 0.0722 * p[ i + 2 ];
				l = Math.max( 0, Math.min( 255, ( l - 128 ) * 1.05 + 128 ) );
				p[ i ] = p[ i + 1 ] = p[ i + 2 ] = l;
			}
			x.putImageData( d, 0, 0 );
		} catch ( e ) {
			/* tainted (cross-origin without CORS): fall back to ctx.filter where supported */
			x.clearRect( 0, 0, w, h );
			if ( 'filter' in x ) { x.filter = 'grayscale(1) contrast(1.05)'; }
			cover( x, img, 0, 0, w, h, focus, zoom );
		}
		return c;
	}
	function circleImage( ctx, img, x, y, d, opt ) {
		opt = opt || {};
		var r = d / 2, cx = x + r, cy = y + r;
		( opt.rings || [] ).slice().sort( function ( p, q ) { return q[ 0 ] - p[ 0 ]; } ).forEach( function ( ring ) {
			ctx.beginPath(); ctx.arc( cx, cy, r + ring[ 0 ], 0, Math.PI * 2 ); ctx.fillStyle = ring[ 1 ]; ctx.fill();
		} );
		ctx.save(); ctx.beginPath(); ctx.arc( cx, cy, r, 0, Math.PI * 2 ); ctx.closePath(); ctx.clip();
		if ( img ) {
			if ( opt.gray ) { ctx.drawImage( grayscaleCopy( img, Math.round( d ), Math.round( d ), opt.focus, opt.zoom ), x, y, d, d ); } else { cover( ctx, img, x, y, d, d, opt.focus, opt.zoom ); }
		} else {
			ctx.fillStyle = opt.monoBg || C.tint; ctx.fillRect( x, y, d, d );
			var ini = firstGrapheme( opt.name );
			if ( ini ) {
				ctx.font = fontStr( 700, opt.monoSize || Math.round( d * 0.43 ), 'serif' ); ctx.fillStyle = opt.monoInk || C.blue; ctx.textAlign = 'center';
				ctx.fillText( ini, cx, baseline( ctx, y, d ) );
			}
		}
		ctx.restore();
	}
	/* ad strip W × 120 at y (bottom: H − 120; 2.4.4 also top: 0); desc { house } = মিহা নিউজের নিজস্ব বিজ্ঞাপন */
	function adStrip( ctx, W, y, img, desc ) {
		if ( desc && 'object' === typeof desc && desc.house && HOUSE[ desc.house ] ) { houseAd( ctx, desc.house, 0, y, W, STRIP_H ); return; }
		if ( img ) {
			rect( ctx, 0, y, W, STRIP_H, '#FFFFFF' );
			cover( ctx, img, 0, y, W, STRIP_H, { x: 50, y: 50 }, 1 );
		} else {
			rect( ctx, 0, y, W, STRIP_H, '#F3F5F8' );
			ctx.save(); ctx.beginPath(); ctx.rect( 0, y, W, STRIP_H ); ctx.clip(); ctx.strokeStyle = '#E9EDF2'; ctx.lineWidth = 1;
			for ( var i = -STRIP_H; i < W; i += 15 ) { ctx.beginPath(); ctx.moveTo( i, y + STRIP_H ); ctx.lineTo( i + STRIP_H, y ); ctx.stroke(); }
			ctx.restore();
			line( ctx, 'বিজ্ঞাপন স্ট্রিপ ' + bnDigits( W ) + ' × ' + bnDigits( STRIP_H ), { x: W / 2, top: y + 42, lh: 36, size: 26, color: '#8A94A2', align: 'center' } );
		}
		ctx.font = fontStr( 400, 18, 'sans' );
		var lw = width( ctx, 'বিজ্ঞাপন' );
		ctx.fillStyle = 'rgba(255,255,255,.82)'; rrect( ctx, 10, y + 8, lw + 12, 26, 4 ); ctx.fill();
		line( ctx, 'বিজ্ঞাপন', { x: 16, top: y + 8, lh: 26, size: 18, color: '#5B6676' } );
	}
	function customFrame( ctx, A, W, H ) { if ( A.frameImg ) { ctx.drawImage( A.frameImg, 0, 0, W, H ); } }
	function bnDigits( s ) { return String( s ).replace( /\d/g, function ( d ) { return '০১২৩৪৫৬৭৮৯'.charAt( +d ); } ); }
	function watermark() { var w = cfg().watermark; return undefined === w || null === w ? 'meeha.news' : String( w ); }

	/* ================================================================== templates (1080-wide) */

	/* 1 · শুভ সকাল */
	function morning( ctx, W, H, d, o, A ) {
		var ad = !! o.ad, dy = ( H - 1080 ) - ( ad ? 100 : 0 ), preset = o.preset || 'bhor';
		var photoH = 660 + dy, panelBg = 'side' === preset ? '#FBF7EE' : C.white;
		rect( ctx, 0, 0, W, H, panelBg );
		if ( ! cover( ctx, A.image, 0, 0, W, photoH, d.focus, d.zoom ) ) { placeholder( ctx, 0, 0, W, photoH ); }
		if ( 'nilpar' !== preset ) { rect( ctx, 0, photoH, W, 8, C.blue ); }
		customFrame( ctx, A, W, H );
		viewfinder( ctx, 40, 40, 'tl', C.white );
		viewfinder( ctx, 984, photoH - 96, 'br', C.white );
		var credit = str( d.credit ), cw = 0;
		if ( credit ) { cw = line( ctx, 'ছবি: ' + credit, { x: 1016, top: 698 + dy, lh: 36, size: 24, color: C.muted, align: 'right', maxW: 420 } ); }
		line( ctx, d.caption, { x: 64, top: 694 + dy, lh: 40, size: 28, min: 24, color: C.text, maxW: Math.min( 640, 952 - ( cw ? cw + 32 : 0 ) ) } );
		rect( ctx, 64, 756 + dy, 952, 1, C.line );
		sunMark( ctx, 64, 812 + dy );
		line( ctx, str( d.title ) || 'শুভ সকাল', { x: 152, top: 780 + dy, lh: 124, size: 92, min: 64, weight: 700, fam: 'serif', color: C.blue, maxW: 430 } );
		var dt = d.dates || {};
		line( ctx, dt.weekday, { x: 64, top: 900 + dy, lh: 64, size: 44, min: 34, weight: 700, fam: 'serif', color: C.ink, maxW: 510 } );
		logo( ctx, 64, 1000 + dy, 230, C.blue, 'left', A );
		rect( ctx, 600, 790 + dy, 1, 236, C.line );
		[ [ 'খ্রিষ্টাব্দ', dt.gregorian ], [ 'বঙ্গাব্দ', dt.bangla ], [ 'হিজরি', dt.hijri ] ].forEach( function ( r, i ) {
			var t = 784 + dy + i * 88;
			line( ctx, r[ 0 ], { x: 640, top: t, lh: 30, size: 22, color: C.muted } );
			line( ctx, r[ 1 ], { x: 640, top: t + 30, lh: 44, size: 34, min: 26, weight: 600, color: C.ink, maxW: 376 } );
		} );
		if ( 'nilpar' === preset ) {
			var bh = ad ? H - STRIP_H : H;
			ctx.fillStyle = C.blue; ctx.fillRect( 0, 0, W, 20 ); ctx.fillRect( 0, bh - 20, W, 20 ); ctx.fillRect( 0, 0, 20, bh ); ctx.fillRect( W - 20, 0, 20, bh );
		} else if ( 'side' === preset ) {
			rect( ctx, 0, 0, 24, ad ? H - STRIP_H : H, C.blue );
		}
	}

	/* 2 · মতামত */
	var OPINION_THEMES = {
		blue:  { hi: '#FFD27A', bg: [ [ 0, '#0A69C6' ], [ 1, '#024A93' ] ], ink: '#FFFFFF', role: C.tint, pill: 'rgba(255,255,255,.5)', mark: 'rgba(255,255,255,.2)', deco: 'rgba(255,255,255,.08)', rule: 'rgba(255,255,255,.3)', url: 'rgba(255,255,255,.72)', logo: '#FFFFFF', ring: '#FFFFFF' },
		navy:  { hi: '#F2C14E', bg: [ [ 0, '#123462' ], [ 0.7, '#0B2140' ], [ 1, '#0B2140' ] ], ink: '#FFFFFF', role: '#8FC2F7', pill: 'rgba(143,194,247,.55)', mark: 'rgba(143,194,247,.25)', deco: 'rgba(143,194,247,.10)', rule: 'rgba(143,194,247,.3)', url: 'rgba(255,255,255,.72)', logo: '#FFFFFF', ring: '#8FC2F7' },
		paper: { hi: C.blue, hiBg: 'rgba(242,163,58,.30)', bg: [ [ 0, '#FFFFFF' ], [ 1, '#EEF4FB' ] ], ink: C.ink, role: C.muted, pill: 'rgba(2,90,178,.5)', pillInk: C.blue, mark: 'rgba(2,90,178,.16)', deco: 'rgba(2,90,178,.07)', rule: C.line, url: C.muted, logo: C.blue, ring: C.blue }
	};
	function pill( ctx, text, x, top, o ) {
		ctx.font = fontStr( o.weight || 600, o.size || 28, 'sans' );
		var w = Math.round( width( ctx, text ) ) + 52 + 4, h = o.h || 56;
		if ( 'center' === o.align ) { x = Math.round( x - w / 2 ); }
		if ( o.fill ) { ctx.fillStyle = o.fill; rrect( ctx, x, top, w, h, h / 2 ); ctx.fill(); }
		if ( o.border ) { ctx.strokeStyle = o.border; ctx.lineWidth = 2; rrect( ctx, x + 1, top + 1, w - 2, h - 2, h / 2 - 1 ); ctx.stroke(); }
		line( ctx, text, { x: x + 28, top: top + 2, lh: h - 4, size: o.size || 28, weight: o.weight || 600, color: o.color } );
		return w;
	}
	function opinion( ctx, W, H, d, o, A ) {
		/* taller canvases (1080 × 1350): 80 % of the extra height goes to the title box, the rest to the margins */
		var ad = !! o.ad, th = OPINION_THEMES[ o.preset ] || OPINION_THEMES.blue, ex = Math.max( 0, H - 1080 ), dy = Math.round( ex * 0.1 ), gx = Math.round( ex * 0.8 );
		ctx.fillStyle = cssLinear( ctx, 150, 0, 0, W, H, th.bg ); ctx.fillRect( 0, 0, W, H );
		/* bracket ornament: 340 box at (800,−60), top + right strokes 26 */
		ctx.fillStyle = th.deco; ctx.fillRect( 800, -60, 340, 26 ); ctx.fillRect( 1114, -60, 26, 340 );
		customFrame( ctx, A, W, H );
		ctx.save(); ctx.translate( 0, dy );
		pill( ctx, str( d.label ) || 'মতামত', 64, 64, { border: th.pill, color: th.pillInk || th.ink } );
		logo( ctx, 1016, 74, 220, th.logo, 'right', A );
		line( ctx, '“', { x: 52, top: 150, lh: 240, size: 240, weight: 700, fam: 'georgia', color: th.mark } );
		var box = { x: 64, y: 200, w: 952, h: ( ad ? 480 : 580 ) + gx };
		var r = bigText( ctx, d.title, box.w, box.h, { maxLines: box.h > 700 ? 8 : 6, max: 80, min: 44, lh: 1.375 }, { maxLines: 16, max: 56, min: 26, lh: 1.55, weight: 600, fam: 'sans' } );
		drawFit( ctx, r, { x: box.x, y: box.y, w: box.w, h: box.h, valign: 'middle', color: th.ink, hi: th.hi, hiBg: th.hiBg } );
		var ruleY = ( ad ? 700 : 800 ) + gx, photoY = ( ad ? 740 : 840 ) + gx, nameY = ( ad ? 762 : 862 ) + gx, roleY = ( ad ? 832 : 932 ) + gx;
		rect( ctx, 64, ruleY, 952, 2, th.rule );
		var tx = 64;
		if ( false !== d.show_photo ) {
			circleImage( ctx, A.authorPhoto, 64, photoY, 168, { rings: [ [ 6, th.ring ] ], name: d.author_name, monoSize: 72 } );
			tx = 268;
		}
		line( ctx, d.author_name, { x: tx, top: nameY, lh: 64, size: 46, min: 36, weight: 700, fam: 'serif', color: th.ink, maxW: 1016 - tx } );
		line( ctx, d.author_title, { x: tx, top: roleY, lh: 42, size: 30, min: 24, color: th.role, maxW: 1016 - tx } );
		var light = 'paper' === o.preset;
		if ( ! cta( ctx, ctaText( d, o ), 1016, ( ad ? 894 : 1008 ) + gx, { h: 46, size: 22, align: 'right', fill: light ? C.blue : C.white, color: light ? C.white : C.blue900, maxW: 600 } ) ) {
			line( ctx, watermark(), { x: 1016, top: ( ad ? 926 : 1026 ) + gx, lh: 24, size: 24, color: th.url, align: 'right' } );
		}
		ctx.restore();
	}

	/* 3 · ফিচার  (+ বিভাগ ফ্রেম uses the same geometry) */
	function feature( ctx, W, H, d, o, A, isCat ) {
		var ad = !! o.ad, dy = ( H - 1080 ) - ( ad ? 100 : 0 ), preset = o.preset || 'shade';
		rect( ctx, 0, 0, W, H, C.blue900 );
		if ( ! cover( ctx, A.image, 0, 0, W, H, d.focus, d.zoom ) ) { placeholder( ctx, 0, 0, W, H ); }
		if ( 'band' === preset ) {
			var top = 600 + dy, g0 = ctx.createLinearGradient( 0, top - 160, 0, top );
			g0.addColorStop( 0, 'rgba(11,39,70,0)' ); g0.addColorStop( 1, 'rgba(11,39,70,.96)' );
			ctx.fillStyle = g0; ctx.fillRect( 0, top - 160, W, 160 ); rect( ctx, 0, top, W, H - top, 'rgba(11,39,70,.96)' );
		} else {
			var strong = 'vf2' === preset ? 1.12 : 1, g = ctx.createLinearGradient( 0, 0, 0, H );
			g.addColorStop( 0.38 / strong, 'rgba(8,20,36,0)' ); g.addColorStop( 0.60 / strong, 'rgba(8,20,36,.55)' ); g.addColorStop( 1, 'rgba(8,20,36,.94)' );
			g.addColorStop( 0, 'rgba(8,20,36,0)' );
			ctx.fillStyle = g; ctx.fillRect( 0, 0, W, H );
		}
		customFrame( ctx, A, W, H );
		var catColor = isCat ? ( /^#[0-9a-f]{3,8}$/i.test( d.color || '' ) ? d.color : C.blue ) : null;
		if ( isCat ) { rect( ctx, 0, 0, W, 12, catColor ); }
		viewfinder( ctx, 40, isCat ? 52 : 40, 'tl', C.white );
		if ( 'vf2' === preset ) { viewfinder( ctx, 984, ( ad ? H - STRIP_H : H ) - 96, 'br', C.white ); }
		var bottom = 930 + dy;
		var r = fit( ctx, d.title, { w: 952, maxLines: 4, max: 70, min: 48, lhPx: 96 } );
		var b = drawFit( ctx, r, { x: 64, w: 952, bottom: bottom, color: C.white } );
		var kicker = str( isCat ? ( d.kicker || d.category ) : d.kicker );
		if ( kicker ) {
			var kt = Math.min( 560 + dy, b.top - 44 - 18 );
			if ( isCat ) {
				pill( ctx, kicker, 64, kt - 6, { fill: catColor, color: '#FFFFFF', size: 30, h: 56 } );
			} else {
				ctx.fillStyle = '#9CC8F5'; ctx.fillRect( 64, kt + 14, 16, 4 ); ctx.fillRect( 64, kt + 14, 4, 16 );
				line( ctx, kicker, { x: 94, top: kt, lh: 44, size: 30, weight: 600, color: '#9CC8F5', maxW: 920 } );
			}
		}
		logo( ctx, 64, 990 + dy, 210, C.white, 'left', A );
		if ( ! cta( ctx, ctaText( d, o ), 'vf2' === preset ? 964 : 1016, 988 + dy, { h: 48, size: 23, align: 'right', fill: C.white, color: C.blue900, maxW: 560 } ) ) { /* vf2: clear of the corner mark */
			line( ctx, watermark(), { x: 1016, top: 1002 + dy, lh: 24, size: 24, color: 'rgba(255,255,255,.72)', align: 'right' } );
		}
	}

	/* 4 · ব্রেকিং / সর্বশেষ */
	function breaking( ctx, W, H, d, o, A ) {
		var ad = !! o.ad, latest = 'latest' === ( d.variant || o.preset ), band = latest ? C.blue : C.red;
		var dy = ( H - 1080 ) - ( ad ? 100 : 0 ), hasPhoto = !! A.image, photoH = 540 + dy;
		rect( ctx, 0, 0, W, H, C.white );
		rect( ctx, 0, 0, W, 140, band );
		ctx.beginPath(); ctx.arc( 78, 70, 24, 0, Math.PI * 2 ); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill();
		ctx.beginPath(); ctx.arc( 78, 70, 14, 0, Math.PI * 2 ); ctx.fillStyle = C.white; ctx.fill();
		var tw = line( ctx, d.time, { x: 1016, top: 48, lh: 44, size: 36, weight: 600, color: C.white, align: 'right', maxW: 300 } );
		line( ctx, str( d.label ) || ( latest ? 'সর্বশেষ' : 'ব্রেকিং নিউজ' ), { x: 120, top: 30, lh: 80, size: 58, min: 40, weight: 700, fam: 'serif', color: C.white, maxW: 1016 - 120 - ( tw ? tw + 24 : 0 ) } );
		var tb;
		if ( hasPhoto ) {
			cover( ctx, A.image, 0, 140, W, photoH, d.focus, d.zoom );
			tb = { y: 704 + dy, h: 258, max: 64, lines: 3 };
		} else {
			tb = { y: 180, h: ( ad ? 660 : 760 ) + ( H - 1080 ), max: 84, lines: 6 };
		}
		customFrame( ctx, A, W, H );
		var r = fit( ctx, d.title, { w: 952, h: tb.h, maxLines: tb.lines, max: tb.max, min: 44, lh: 1.375 } );
		drawFit( ctx, r, { x: 64, y: tb.y, w: 952, h: tb.h, valign: 'middle', color: C.ink } );
		rect( ctx, 64, 978 + dy, 120, 6, band );
		logo( ctx, 64, 1006 + dy, 220, C.blue, 'left', A );
		if ( ! cta( ctx, ctaText( d, o ), 1016, 1002 + dy, { h: 48, size: 23, align: 'right', fill: band, color: C.white, maxW: 600 } ) ) {
			line( ctx, str( d.more ) || 'বিস্তারিত ' + watermark() + '-এ', { x: 1016, top: 1010 + dy, lh: 36, size: 26, color: C.muted, align: 'right', maxW: 640 } );
		}
	}

	/* 5 · উক্তি */
	function quoteScheme( d, o ) {
		var k = o.preset && QUOTE[ o.preset ] ? o.preset : ( QUOTE[ d.frame ] ? d.frame : 'opinion' );
		var q = QUOTE[ k ];
		return { key: k, bg: q.bg, ink: q.ink, accent: q.accent, align: q.align, label: q.label };
	}
	function quote( ctx, W, H, d, o, A ) {
		var ad = !! o.ad, q = quoteScheme( d, o ), ex = Math.max( 0, H - 1080 ), dy = Math.round( ex * 0.1 ), gx = Math.round( ex * 0.8 ), left = 'left' === q.align;
		rect( ctx, 0, 0, W, H, q.bg );
		if ( A.quoteFrame ) { ctx.drawImage( A.quoteFrame, 0, 0, W, H ); }
		customFrame( ctx, A, W, H );
		if ( 'history' === q.key && str( d.year ) ) {
			line( ctx, bnDigits( str( d.year ) ), { x: W - 70, top: 59, lh: 194, size: 194, weight: 700, fam: 'serif', color: 'rgba(138,75,30,.14)', align: 'right' } );
		}
		ctx.save(); ctx.translate( 0, dy );
		var Y = ad ? { pill: 170, mark: 255, box: 395, boxH: 290, name: 715, role: 777, logo: 872, photo: 780, lname: 790, lrole: 852, llogo: 896 }
			: { pill: 210, mark: 300, box: 440, boxH: 300, name: 790, role: 856, logo: 956, photo: 860, lname: 870, lrole: 932, llogo: 990 };
		if ( gx ) { [ 'name', 'role', 'logo', 'photo', 'lname', 'lrole', 'llogo' ].forEach( function ( k ) { Y[ k ] += gx; } ); Y.boxH += gx; }
		var label = str( d.type_label ) || q.label, ink2 = q.ink, roleInk = hexA( q.ink, 0.75 );
		if ( left ) {
			pill( ctx, label, 96, Y.pill, { border: hexA( q.accent, 0.6 ), color: q.accent, weight: 400 } );
			line( ctx, '“', { x: 90, top: Y.mark, lh: 160, size: 160, weight: 700, fam: 'georgia', color: q.accent } );
			var rl = bigText( ctx, d.text, 888, Y.boxH, { maxLines: gx ? 9 : 6, max: 76, min: 40, lh: 1.47 }, { maxLines: 16, max: 54, min: 26, lh: 1.5, weight: 600, fam: 'sans' } );
			drawFit( ctx, rl, { x: 96, y: Y.box, w: 888, h: Y.boxH, valign: 'top', color: ink2, hi: qHi( q ) } );
			var nx = 96, hasP = !! A.speakerPhoto;
			if ( hasP ) { circleImage( ctx, A.speakerPhoto, 96, Y.photo, 120, { rings: [ [ 4, q.accent ] ] } ); nx = 240; }
			var nTop = hasP ? Y.photo + 2 : Y.lname, rTop = hasP ? Y.photo + 64 : Y.lrole;
			line( ctx, d.speaker, { x: nx, top: nTop, lh: 62, size: 44, min: 32, weight: 700, fam: 'serif', color: ink2, maxW: 984 - 200 - 24 - nx } );
			line( ctx, d.role, { x: nx, top: rTop, lh: 42, size: 30, min: 24, color: roleInk, maxW: 984 - 200 - 24 - nx } );
			logo( ctx, 984, Y.llogo, 180, q.accent, 'right', A );
		} else {
			pill( ctx, label, W / 2, Y.pill, { border: hexA( q.accent, 0.6 ), color: q.accent, weight: 400, align: 'center' } );
			line( ctx, '“', { x: W / 2, top: Y.mark, lh: 160, size: 160, weight: 700, fam: 'georgia', color: q.accent, align: 'center' } );
			var rc = bigText( ctx, d.text, 800, Y.boxH, { maxLines: gx ? 9 : 6, max: 76, min: 40, lh: 1.47 }, { maxLines: 16, max: 54, min: 26, lh: 1.5, weight: 600, fam: 'sans' } );
			drawFit( ctx, rc, { x: 140, y: Y.box, w: 800, h: Y.boxH, valign: 'top', color: ink2, align: 'center', hi: qHi( q ) } );
			line( ctx, d.speaker, { x: W / 2, top: Y.name, lh: 62, size: 44, min: 32, weight: 700, fam: 'serif', color: ink2, align: 'center', maxW: 860 } );
			line( ctx, d.role, { x: W / 2, top: Y.role, lh: 42, size: 30, min: 24, color: roleInk, align: 'center', maxW: 860 } );
			logo( ctx, W / 2, Y.logo, 220, q.accent, 'center', A );
		}
		ctx.restore();
	}
	function qHi( q ) { return 'opinion' === q.key || 'politics' === q.key ? '#FFD27A' : q.accent; }
	function hexA( hex, a ) {
		var m = /^#([0-9a-f]{6})$/i.exec( hex );
		if ( ! m ) { return hex; }
		var n = parseInt( m[ 1 ], 16 );
		return 'rgba(' + ( n >> 16 ) + ',' + ( ( n >> 8 ) & 255 ) + ',' + ( n & 255 ) + ',' + a + ')';
	}

	/* 6 · শোক — no ad strip, no red/blue (dignity rule) */
	var MOURN = {
		dark:  { bg: '#1B1D21', outer: '#8E877B', inner: '#4A4740', ribbon: '#E8E2D6', pre: '#BDB6A8', head: '#F2EEE6', name: '#FFFFFF', sub: '#BDB6A8', msg: '#E8E2D6', logo: '#BDB6A8', mono: '#2E3036', monoInk: '#BDB6A8' },
		light: { bg: '#F4F1EA', outer: '#8E877B', inner: '#CFC8BA', ribbon: '#2B2B2B', pre: '#6E665A', head: '#2B2B2B', name: '#1B1D21', sub: '#6E665A', msg: '#3A3833', logo: '#6E665A', mono: '#E2DDD2', monoInk: '#6E665A' }
	};
	function condolence( ctx, W, H, d, o, A ) {
		var t = MOURN[ o.preset ] || MOURN.dark, dy = ( H - 1080 ) / 2;
		rect( ctx, 0, 0, W, H, t.bg );
		customFrame( ctx, A, W, H );
		ctx.strokeStyle = t.outer; ctx.lineWidth = 2; ctx.strokeRect( 41, 41, W - 82, H - 82 );
		ctx.strokeStyle = t.inner; ctx.lineWidth = 1; ctx.strokeRect( 52.5, 52.5, W - 105, H - 105 );
		ctx.save(); ctx.translate( 0, dy );
		ribbon( ctx, 498, 78, t.ribbon );
		line( ctx, d.pre, { x: W / 2, top: 192, lh: 42, size: 30, min: 24, color: t.pre, align: 'center', maxW: 880 } );
		line( ctx, str( d.heading ) || 'গভীর শোক', { x: W / 2, top: 238, lh: 90, size: 66, min: 48, weight: 700, fam: 'serif', color: t.head, align: 'center', maxW: 880 } );
		circleImage( ctx, A.image, 390, 352, 300, { rings: [ [ 8, t.outer ], [ 4, t.bg ] ], gray: true, focus: d.focus, zoom: d.zoom, name: d.name, monoBg: t.mono, monoInk: t.monoInk, monoSize: 120 } );
		line( ctx, d.name, { x: W / 2, top: 684, lh: 80, size: 58, min: 40, weight: 700, fam: 'serif', color: t.name, align: 'center', maxW: 880 } );
		line( ctx, d.role, { x: W / 2, top: 766, lh: 42, size: 30, min: 24, color: t.sub, align: 'center', maxW: 880 } );
		line( ctx, d.dates_line, { x: W / 2, top: 812, lh: 40, size: 28, min: 22, color: t.sub, align: 'center', maxW: 880 } );
		var r = fit( ctx, d.message, { w: 800, h: 92, maxLines: 2, max: 30, min: 24, lhPx: 46, weight: 400, fam: 'sans' } );
		drawFit( ctx, r, { x: 140, y: 862, w: 800, h: 92, color: t.msg, align: 'center' } );
		logo( ctx, W / 2, 990, 180, t.logo, 'center', A );
		ctx.restore();
	}

	/* ================================================================== premade families (CONTRACT §9.3) */

	function rng( seed ) { var s = seed % 2147483647 || 1; return function () { s = ( s * 16807 ) % 2147483647; return ( s - 1 ) / 2147483646; }; }
	function corner16( ctx, x, top, color ) { ctx.fillStyle = color; ctx.fillRect( x, top + 14, 16, 4 ); ctx.fillRect( x, top + 14, 4, 16 ); }
	function shade( ctx, x, y, w, h, stops ) {
		var g = ctx.createLinearGradient( 0, y, 0, y + h );
		stops.forEach( function ( s ) { g.addColorStop( s[ 0 ], s[ 1 ] ); } );
		ctx.fillStyle = g; ctx.fillRect( x, y, w, h );
	}
	function photoOr( ctx, img, x, y, w, h, d ) { if ( ! cover( ctx, img, x, y, w, h, d.focus, d.zoom ) ) { placeholder( ctx, x, y, w, h ); } }

	/* call-to-action pill ("বিস্তারিত কমেন্টে"): data.cta (studio field) → opts.cta (payload) → config.cta; '' hides it */
	var CTA_TYPES = { news: 1, feature: 1, category: 1, breaking: 1, opinion: 1 }; /* news-type cards only (never শোক, জন্মদিন, দিবস, শুভ সকাল, উক্তি) */
	function ctaText( d, o ) {
		if ( o.type && ! CTA_TYPES[ o.type ] ) { return ''; }
		var t = undefined !== d.cta && null !== d.cta ? d.cta : ( undefined !== o.cta && null !== o.cta ? o.cta : cfg().cta );
		return str( t );
	}
	function bubble( ctx, x, y, sz, color, dots ) {
		var w = sz, h = Math.round( sz * 0.78 );
		ctx.fillStyle = color; rrect( ctx, x, y, w, h, h * 0.32 ); ctx.fill();
		ctx.beginPath(); ctx.moveTo( x + w * 0.22, y + h - 1 ); ctx.lineTo( x + w * 0.16, y + sz ); ctx.lineTo( x + w * 0.5, y + h - 1 ); ctx.closePath(); ctx.fill();
		ctx.fillStyle = dots;
		[ 0.28, 0.5, 0.72 ].forEach( function ( f ) { ctx.beginPath(); ctx.arc( x + w * f, y + h / 2, Math.max( 1.5, sz * 0.075 ), 0, Math.PI * 2 ); ctx.fill(); } );
	}
	/* draws the pill at (x = left, or right edge when align 'right'), returns its width (0 = nothing drawn) */
	function cta( ctx, text, x, top, o ) {
		text = str( text );
		if ( ! text ) { return 0; }
		var h = o.h || 52, size = o.size || 24, pad = Math.round( h * 0.42 ), ic = Math.round( h * 0.44 ), gap = Math.round( h * 0.2 );
		ctx.font = fontStr( 600, size, 'sans' );
		var tw = width( ctx, text );
		if ( o.maxW && tw + 2 * pad + ic + gap > o.maxW ) { text = ellipsize( ctx, text, o.maxW - 2 * pad - ic - gap ); tw = width( ctx, text ); }
		var w = Math.round( tw + 2 * pad + ic + gap );
		if ( 'right' === o.align ) { x -= w; } else if ( o.center ) { x -= w / 2; }
		x = Math.round( x );
		ctx.save();
		if ( o.shadow ) { ctx.shadowColor = 'rgba(8,20,36,.30)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4; }
		if ( o.fill ) { ctx.fillStyle = o.fill; rrect( ctx, x, top, w, h, h / 2 ); ctx.fill(); }
		ctx.restore();
		if ( o.border ) { ctx.strokeStyle = o.border; ctx.lineWidth = 2; rrect( ctx, x + 1, top + 1, w - 2, h - 2, h / 2 - 1 ); ctx.stroke(); }
		ctx.save(); bubble( ctx, x + pad, Math.round( top + ( h - ic ) / 2 + ic * 0.06 ), ic, o.color, o.fill || '#FFFFFF' ); ctx.restore();
		line( ctx, text, { x: x + pad + ic + gap, top: top + 1, lh: h - 2, size: size, weight: 600, color: o.color } );
		return w;
	}

	/* 8 · নিউজ কার্ড — featured image + title + category + date + logo (+ CTA pill) */
	var NEWS_PRESETS = { classic: 'ক্লাসিক', overlay: 'ছায়া', band: 'নীল পাটাতন', frame: 'সাদা ফ্রেম', split: 'পাশাপাশি', headline: 'বড় শিরোনাম', dheu: 'মিহা ঢেউ', dheubreaking: 'ঢেউ ব্রেকিং', collage: 'ছবির কোলাজ', chobi: 'বড় ছবি' };
	/* 2.4.3: কোলাজ — the main photo plus up to three more (data.gallery = [{image, focus, zoom}], loaded into A.gallery) */
	function collageTiles( d, A ) {
		var out = [ { img: A.image, focus: d.focus, zoom: d.zoom } ];
		( A.gallery || [] ).forEach( function ( im, i ) { var g = ( d.gallery || [] )[ i ] || {}; if ( im && out.length < 4 ) { out.push( { img: im, focus: g.focus, zoom: g.zoom } ); } } );
		return out;
	}
	function collage( ctx, tiles, x, y, w, h, gap, more ) {
		var n = tiles.length, boxes, hw = Math.round( ( w - gap ) / 2 ), hh = Math.round( ( h - gap ) / 2 ), bw = Math.round( ( w - gap ) * 0.6 );
		if ( 1 === n ) { boxes = [ [ x, y, w, h ] ]; } else if ( 2 === n ) { boxes = [ [ x, y, hw, h ], [ x + hw + gap, y, w - hw - gap, h ] ]; } else if ( 3 === n ) {
			boxes = [ [ x, y, bw, h ], [ x + bw + gap, y, w - bw - gap, hh ], [ x + bw + gap, y + hh + gap, w - bw - gap, h - hh - gap ] ];
		} else { boxes = [ [ x, y, hw, hh ], [ x + hw + gap, y, w - hw - gap, hh ], [ x, y + hh + gap, hw, h - hh - gap ], [ x + hw + gap, y + hh + gap, w - hw - gap, h - hh - gap ] ]; }
		rect( ctx, x, y, w, h, C.white );
		boxes.forEach( function ( b, i ) { if ( ! cover( ctx, tiles[ i ].img, b[ 0 ], b[ 1 ], b[ 2 ], b[ 3 ], tiles[ i ].focus, tiles[ i ].zoom ) ) { placeholder( ctx, b[ 0 ], b[ 1 ], b[ 2 ], b[ 3 ] ); } } );
		if ( more > 0 && n > 1 ) {
			var lb = boxes[ n - 1 ], t = '+' + bnDigits( more ) + ' ছবি';
			ctx.font = fontStr( 600, 28, 'sans' );
			var tw = Math.round( width( ctx, t ) ) + 40;
			ctx.fillStyle = 'rgba(8,20,36,.72)'; rrect( ctx, lb[ 0 ] + lb[ 2 ] - tw - 20, lb[ 1 ] + lb[ 3 ] - 72, tw, 52, 26 ); ctx.fill();
			line( ctx, t, { x: lb[ 0 ] + lb[ 2 ] - tw / 2 - 20, top: lb[ 1 ] + lb[ 3 ] - 70, lh: 48, size: 28, weight: 600, color: C.white, align: 'center' } );
		}
	}
	function newsPreset( o ) { var p = o.preset || cfg().newsDefault; return NEWS_PRESETS[ p ] ? p : 'classic'; }
	function news( ctx, W, H, d, o, A ) {
		var CH = H - ( o.ad ? STRIP_H : 0 ), p = newsPreset( o ), cat = str( d.category || d.kicker ), date = str( d.date ), ct = ctaText( d, o ), r, b, cw = 0;
		if ( 'dheu' === p || 'dheubreaking' === p ) { newsWave( ctx, W, H, d, o, A, 'dheubreaking' === p ); return; }
		if ( 'classic' === p ) {
			var ph = CH - 420, pw = 0;
			rect( ctx, 0, 0, W, H, C.white );
			photoOr( ctx, A.image, 0, 0, W, ph, d );
			customFrame( ctx, A, W, H );
			rect( ctx, 0, ph, W, 8, C.blue );
			viewfinder( ctx, 40, 40, 'tl', C.white );
			if ( cat ) { pw = pill( ctx, cat, 64, ph - 24, { fill: C.blue, color: C.white, size: 28, h: 56 } ); }
			cta( ctx, ct, 1016, ph - 24, { h: 56, size: 26, align: 'right', fill: C.white, color: C.blue, shadow: true, maxW: 952 - ( pw ? pw + 24 : 0 ) } );
			r = fit( ctx, d.title, { w: 952, h: 236, maxLines: 3, max: 62, min: 42, lh: 1.36 } );
			drawFit( ctx, r, { x: 64, y: ph + 52, w: 952, h: 236, valign: 'middle', color: C.ink } );
			rect( ctx, 64, CH - 100, 952, 1, C.line );
			line( ctx, date, { x: 64, top: CH - 78, lh: 40, size: 26, color: C.muted, maxW: 600 } );
			logo( ctx, 1016, CH - 72, 200, C.blue, 'right', A );
		} else if ( 'overlay' === p ) {
			rect( ctx, 0, 0, W, H, C.blue900 );
			photoOr( ctx, A.image, 0, 0, W, CH, d );
			shade( ctx, 0, 0, W, CH, [ [ 0, 'rgba(8,20,36,.35)' ], [ 0.18, 'rgba(8,20,36,0)' ], [ 0.42, hexA( toned( '#081424', 'a' ), 0 ) ], [ 0.66, hexA( toned( '#081424', 'a' ), 0.66 ) ], [ 1, hexA( toned( '#081424', 'a' ), 0.96 ) ] ] );
			customFrame( ctx, A, W, H );
			viewfinder( ctx, 40, 40, 'tl', C.white );
			logo( ctx, 1016, 56, 200, C.white, 'right', A );
			r = fit( ctx, d.title, { w: 952, maxLines: 4, max: 72, min: 48, lhPx: 98 } );
			b = drawFit( ctx, r, { x: 64, w: 952, bottom: CH - 128, color: C.white } );
			if ( cat ) { corner16( ctx, 64, b.top - 62, toned( '#9CC8F5', 'tint' ) ); line( ctx, cat, { x: 94, top: b.top - 62, lh: 44, size: 30, weight: 600, color: toned( '#9CC8F5', 'tint' ), maxW: 900 } ); }
			rect( ctx, 64, CH - 96, 120, 6, C.blue );
			cw = cta( ctx, ct, 1016, CH - 86, { h: 50, size: 24, align: 'right', fill: C.white, color: C.blue900, shadow: true, maxW: 520 } );
			line( ctx, date, { x: 64, top: CH - 76, lh: 40, size: 26, color: 'rgba(255,255,255,.82)', maxW: cw ? Math.min( 600, 952 - cw - 24 ) : 600 } );
			if ( ! cw ) { line( ctx, watermark(), { x: 1016, top: CH - 70, lh: 30, size: 24, color: 'rgba(255,255,255,.72)', align: 'right' } ); }
		} else if ( 'band' === p ) {
			var bp = CH - 450;
			photoOr( ctx, A.image, 0, 0, W, bp, d );
			var g = ctx.createLinearGradient( 0, bp, 0, CH ); g.addColorStop( 0, toned( '#0A69C6', 'b' ) ); g.addColorStop( 1, toned( '#01468C', 'a' ) );
			ctx.fillStyle = g; ctx.fillRect( 0, bp, W, H - bp );
			customFrame( ctx, A, W, H );
			viewfinder( ctx, 40, 40, 'tl', C.white );
			viewfinder( ctx, 984, bp - 96, 'br', C.white );
			cw = cta( ctx, ct, 1016, bp + 42, { h: 48, size: 23, align: 'right', fill: C.white, color: C.blue, maxW: 520 } );
			if ( cat ) { corner16( ctx, 64, bp + 44, toned( '#CFE3F8', 'tint' ) ); line( ctx, cat, { x: 94, top: bp + 44, lh: 44, size: 30, weight: 600, color: toned( '#CFE3F8', 'tint' ), maxW: cw ? 922 - cw - 24 - 30 : 900 } ); }
			r = fit( ctx, d.title, { w: 952, h: 230, maxLines: 3, max: 62, min: 42, lh: 1.36 } );
			drawFit( ctx, r, { x: 64, y: bp + 104, w: 952, h: 230, valign: 'middle', color: C.white } );
			rect( ctx, 64, CH - 100, 952, 1, 'rgba(255,255,255,.28)' );
			line( ctx, date, { x: 64, top: CH - 78, lh: 40, size: 26, color: 'rgba(255,255,255,.85)', maxW: 600 } );
			logo( ctx, 1016, CH - 72, 200, C.white, 'right', A );
		} else if ( 'frame' === p ) {
			rect( ctx, 0, 0, W, H, '#E9EDF2' );
			ctx.save(); ctx.shadowColor = 'rgba(11,39,70,.20)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
			rect( ctx, 36, 36, W - 72, CH - 72, C.white ); ctx.restore();
			var fp = CH - 496;
			photoOr( ctx, A.image, 60, 60, 960, fp, d );
			customFrame( ctx, A, W, H );
			viewfinder( ctx, 84, 84, 'tl', C.white, 48, 5 ); viewfinder( ctx, 948, 60 + fp - 72, 'br', C.white, 48, 5 );
			var mx = 60, rx = 1020;
			cw = cta( ctx, ct, 1020, 60 + fp + 26, { h: 48, size: 23, align: 'right', fill: C.blue, color: C.white, maxW: 480 } );
			if ( cw ) { rx = 1020 - cw - 20; }
			if ( cat ) { mx += line( ctx, cat, { x: 60, top: 60 + fp + 30, lh: 40, size: 26, weight: 600, color: C.blue, maxW: Math.min( 560, rx - 60 ) } ) + 16; }
			if ( date && rx - mx > 80 ) { line( ctx, ( cat ? '·  ' : '' ) + date, { x: mx, top: 60 + fp + 30, lh: 40, size: 26, color: C.muted, maxW: rx - mx } ); }
			r = fit( ctx, d.title, { w: 960, h: 216, maxLines: 3, max: 58, min: 40, lh: 1.36 } );
			drawFit( ctx, r, { x: 60, y: 60 + fp + 84, w: 960, h: 216, valign: 'middle', color: C.ink } );
			logo( ctx, 60, CH - 100, 190, C.blue, 'left', A );
			line( ctx, watermark(), { x: 1020, top: CH - 98, lh: 34, size: 22, color: C.muted, align: 'right' } );
		} else if ( 'split' === p ) {
			rect( ctx, 0, 0, W, H, C.blue900 );
			photoOr( ctx, A.image, 0, 0, 470, CH, d );
			rect( ctx, 470, 0, 8, CH, C.blue );
			customFrame( ctx, A, W, H );
			viewfinder( ctx, 40, 40, 'tl', C.white );
			logo( ctx, 526, 64, 180, C.white, 'left', A );
			if ( cat ) { corner16( ctx, 526, 170, toned( '#9CC8F5', 'tint' ) ); line( ctx, cat, { x: 556, top: 170, lh: 44, size: 28, weight: 600, color: toned( '#9CC8F5', 'tint' ), maxW: 460 } ); }
			r = fit( ctx, d.title, { w: 490, h: CH - 240 - 170, maxLines: 7, max: 58, min: 36, lh: 1.36 } );
			drawFit( ctx, r, { x: 526, y: 240, w: 490, h: CH - 240 - 170, valign: 'middle', color: C.white } );
			rect( ctx, 526, CH - 140, 490, 1, 'rgba(255,255,255,.22)' );
			line( ctx, date, { x: 526, top: CH - 116, lh: 40, size: 26, color: 'rgba(255,255,255,.85)', maxW: 490 } );
			cw = cta( ctx, ct, 526, CH - 80, { h: 48, size: 23, fill: C.white, color: C.blue900, maxW: 340 } );
			line( ctx, watermark(), cw ? { x: 1016, top: CH - 71, lh: 30, size: 22, color: 'rgba(255,255,255,.6)', align: 'right', maxW: 490 - cw - 24 } : { x: 526, top: CH - 70, lh: 30, size: 22, color: 'rgba(255,255,255,.6)' } );
		} else if ( 'collage' === p ) {
			var kh = CH - 400, kw = 0;
			rect( ctx, 0, 0, W, H, C.white );
			collage( ctx, collageTiles( d, A ), 0, 0, W, kh, 8, +d.gallery_more || 0 );
			customFrame( ctx, A, W, H );
			rect( ctx, 0, kh, W, 8, C.blue );
			if ( cat ) { kw = pill( ctx, cat, 64, kh - 24, { fill: C.blue, color: C.white, size: 28, h: 56 } ); }
			cta( ctx, ct, 1016, kh - 24, { h: 56, size: 26, align: 'right', fill: C.white, color: C.blue, shadow: true, maxW: 952 - ( kw ? kw + 24 : 0 ) } );
			r = fit( ctx, d.title, { w: 952, h: 216, maxLines: 3, max: 60, min: 40, lh: 1.36 } );
			drawFit( ctx, r, { x: 64, y: kh + 50, w: 952, h: 216, valign: 'middle', color: C.ink } );
			rect( ctx, 64, CH - 100, 952, 1, C.line );
			line( ctx, date, { x: 64, top: CH - 78, lh: 40, size: 26, color: C.muted, maxW: 600 } );
			logo( ctx, 1016, CH - 72, 200, C.blue, 'right', A );
		} else if ( 'chobi' === p ) {
			/* the photo fills the card; a white card holds the headline at the bottom */
			rect( ctx, 0, 0, W, H, C.blue900 );
			photoOr( ctx, A.image, 0, 0, W, CH, d );
			shade( ctx, 0, 0, W, 240, [ [ 0, 'rgba(8,20,36,.55)' ], [ 1, 'rgba(8,20,36,0)' ] ] );
			shade( ctx, 0, CH - 360, W, 360, [ [ 0, 'rgba(8,20,36,0)' ], [ 1, 'rgba(8,20,36,.45)' ] ] );
			customFrame( ctx, A, W, H );
			viewfinder( ctx, 40, 40, 'tl', C.white );
			logo( ctx, 1016, 52, 200, C.white, 'right', A );
			r = fit( ctx, d.title, { w: 904, maxLines: 3, max: 54, min: 38, lh: 1.34 } );
			var ch2 = r.lines.length * r.lineH, boxH = ch2 + 168, bt = CH - 44 - boxH;
			ctx.save(); ctx.shadowColor = 'rgba(8,20,36,.35)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 10; ctx.fillStyle = C.white;
			rrect( ctx, 40, bt, 1000, boxH, 26 ); ctx.fill(); ctx.restore();
			rect( ctx, 40, bt + 30, 8, ch2 + 36, C.blue );
			if ( cat ) { pill( ctx, cat, 88, bt - 28, { fill: C.blue, color: C.white, size: 26, h: 54 } ); }
			drawFit( ctx, r, { x: 88, y: bt + 46, w: 904, h: ch2, color: C.ink } );
			cw = cta( ctx, ct, 992, bt + boxH - 76, { h: 48, size: 23, align: 'right', fill: C.blue, color: C.white, maxW: 480 } );
			line( ctx, date, { x: 88, top: bt + boxH - 72, lh: 40, size: 26, color: C.muted, maxW: cw ? 904 - cw - 24 : 600 } );
			if ( ! cw ) { line( ctx, watermark(), { x: 992, top: bt + boxH - 70, lh: 36, size: 24, color: C.muted, align: 'right' } ); }
		} else { /* headline */
			rect( ctx, 0, 0, W, H, C.white );
			var py = 470, pb = CH - 110;
			photoOr( ctx, A.image, 0, py, W, pb - py, d );
			customFrame( ctx, A, W, H );
			viewfinder( ctx, 40, py + 40, 'tl', C.white ); viewfinder( ctx, 984, pb - 96, 'br', C.white );
			rect( ctx, 0, 0, W, 10, C.blue );
			if ( cat ) { pill( ctx, cat, 64, 56, { border: C.blue, color: C.blue, size: 26, h: 52 } ); }
			line( ctx, date, { x: 1016, top: 62, lh: 40, size: 26, color: C.muted, align: 'right', maxW: 420 } );
			r = fit( ctx, d.title, { w: 952, h: 320, maxLines: 4, max: 70, min: 44, lh: 1.32 } );
			drawFit( ctx, r, { x: 64, y: 130, w: 952, h: 320, valign: 'middle', color: C.ink } );
			rect( ctx, 0, pb, W, CH - pb, C.blue900 );
			logo( ctx, 64, pb + 36, 200, C.white, 'left', A );
			cw = cta( ctx, ct, 1016, pb + 29, { h: 52, size: 24, align: 'right', fill: C.white, color: C.blue900, maxW: 640 } );
			if ( ! cw ) { line( ctx, watermark(), { x: 1016, top: pb + 38, lh: 34, size: 24, color: 'rgba(255,255,255,.72)', align: 'right' } ); }
		}
	}

	/* 9 · জন্মদিন */
	var BDAY = {
		confetti: { bg: [ '#FFFDF8', '#FFF1DE' ], head: C.blue, ink: C.ink, sub: C.muted, msg: C.text, ring: '#F2A33A', logo: C.blue, mono: '#D6E6F7', monoInk: C.blue },
		night:    { bg: [ '#123462', '#0B1E3A' ], head: '#F2C14E', ink: '#FFFFFF', sub: '#CFE3F8', msg: '#E6EEF8', ring: '#F2C14E', logo: '#F2C14E', mono: '#1E4A80', monoInk: '#F2C14E' },
		balloon:  { bg: [ '#F2F8FF', '#D6E6F7' ], head: '#C2255C', ink: C.ink, sub: C.muted, msg: C.text, ring: '#C2255C', logo: C.blue, mono: '#FCE4EC', monoInk: '#C2255C' }
	};
	var PARTY = [ '#025AB2', '#F2A33A', '#E5484D', '#2BB673', '#8FC2F7', '#C2255C' ];
	function bunting( ctx, W, y0, sag, n, colors, size ) {
		ctx.strokeStyle = 'rgba(20,32,48,.35)'; ctx.lineWidth = 2;
		ctx.beginPath(); ctx.moveTo( -10, y0 ); ctx.quadraticCurveTo( W / 2, y0 + sag * 2, W + 10, y0 ); ctx.stroke();
		for ( var i = 0; i < n; i++ ) {
			var t = ( i + 0.5 ) / n, x = t * W, y = y0 + 4 * sag * t * ( 1 - t ), s = size || 34;
			ctx.fillStyle = colors[ i % colors.length ];
			ctx.beginPath(); ctx.moveTo( x - s, y ); ctx.lineTo( x + s, y ); ctx.lineTo( x, y + s * 1.6 ); ctx.closePath(); ctx.fill();
		}
	}
	function confetti( ctx, W, H, seed, keep, alpha ) {
		var R = rng( seed ), i, x, y;
		for ( i = 0; i < 140; i++ ) {
			x = R() * W; y = R() * H;
			if ( keep && x > keep[ 0 ] && x < keep[ 2 ] && y > keep[ 1 ] && y < keep[ 3 ] ) { continue; }
			ctx.save(); ctx.globalAlpha = alpha || 0.9; ctx.translate( x, y ); ctx.rotate( R() * Math.PI ); ctx.fillStyle = PARTY[ Math.floor( R() * PARTY.length ) ];
			if ( R() < 0.5 ) { ctx.fillRect( -9, -4, 18, 8 ); } else { ctx.beginPath(); ctx.arc( 0, 0, 5 + R() * 4, 0, Math.PI * 2 ); ctx.fill(); }
			ctx.restore();
		}
	}
	function sparkle( ctx, x, y, r, color ) {
		ctx.fillStyle = color; ctx.beginPath();
		ctx.moveTo( x, y - r ); ctx.quadraticCurveTo( x, y, x + r, y ); ctx.quadraticCurveTo( x, y, x, y + r ); ctx.quadraticCurveTo( x, y, x - r, y ); ctx.quadraticCurveTo( x, y, x, y - r ); ctx.fill();
	}
	function balloon( ctx, x, y, r, color, stringLen ) {
		ctx.strokeStyle = 'rgba(20,32,48,.35)'; ctx.lineWidth = 2;
		ctx.beginPath(); ctx.moveTo( x, y + r * 1.2 ); ctx.bezierCurveTo( x - 20, y + r * 1.2 + stringLen * 0.35, x + 20, y + r * 1.2 + stringLen * 0.65, x - 6, y + r * 1.2 + stringLen ); ctx.stroke();
		var g = ctx.createRadialGradient( x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.25 );
		g.addColorStop( 0, 'rgba(255,255,255,.75)' ); g.addColorStop( 0.25, color ); g.addColorStop( 1, color );
		ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse( x, y, r, r * 1.2, 0, 0, Math.PI * 2 ); ctx.fill();
		ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo( x - 9, y + r * 1.26 ); ctx.lineTo( x + 9, y + r * 1.26 ); ctx.lineTo( x, y + r * 1.14 ); ctx.closePath(); ctx.fill();
	}
	function birthdayDecor( ctx, W, CH, p, land ) {
		if ( 'confetti' === p ) {
			confetti( ctx, W, CH, 7, land ? [ 440, 60, W - 40, CH ] : [ 120, 120, W - 120, CH ], 0.85 );
			bunting( ctx, W, -6, 40, 13, [ '#025AB2', '#F2A33A', '#E5484D', '#2BB673' ], 30 );
		} else if ( 'night' === p ) {
			var R = rng( 11 ), i;
			for ( i = 0; i < 90; i++ ) { ctx.fillStyle = 'rgba(255,255,255,' + ( 0.25 + R() * 0.6 ) + ')'; ctx.beginPath(); ctx.arc( R() * W, R() * CH, R() * 2.2 + 0.6, 0, Math.PI * 2 ); ctx.fill(); }
			( land ? [ [ 70, 90, 24 ], [ 430, 120, 18 ], [ 60, 520, 16 ], [ 1160, 60, 20 ], [ 1150, 580, 16 ], [ 440, 520, 14 ] ] : [ [ 120, 160, 26 ], [ 950, 120, 34 ], [ 880, 300, 16 ], [ 170, 420, 14 ], [ 960, 520, 22 ], [ 90, 700, 20 ], [ 1000, 820, 14 ] ] ).forEach( function ( s ) { sparkle( ctx, s[ 0 ], land ? s[ 1 ] : s[ 1 ] * CH / 1080, s[ 2 ], '#F2C14E' ); } );
			var gx = land ? 260 : W / 2, gy = land ? 315 : 330 * CH / 1080;
			var gl = ctx.createRadialGradient( gx, gy, 40, gx, gy, 360 );
			gl.addColorStop( 0, 'rgba(242,193,78,.28)' ); gl.addColorStop( 1, 'rgba(242,193,78,0)' ); ctx.fillStyle = gl; ctx.fillRect( 0, 0, W, CH );
		} else if ( land ) {
			balloon( ctx, 60, 140, 46, '#E5484D', 200 ); balloon( ctx, 430, 100, 40, '#F2A33A', 220 ); balloon( ctx, 1150, 120, 38, '#2BB673', 200 ); balloon( ctx, 470, 470, 30, '#025AB2', 120 );
			confetti( ctx, W, CH, 3, [ 440, 0, W - 60, CH ], 0.5 );
		} else {
			balloon( ctx, 140, 230, 70, '#E5484D', 260 ); balloon( ctx, 250, 140, 56, '#F2A33A', 300 ); balloon( ctx, 90, 470, 48, '#025AB2', 220 );
			balloon( ctx, 950, 210, 72, '#2BB673', 270 ); balloon( ctx, 830, 120, 52, '#C2255C', 310 ); balloon( ctx, 1000, 460, 46, '#8FC2F7', 220 );
			confetti( ctx, W, CH, 3, [ 150, 0, W - 150, CH ], 0.5 );
		}
	}
	function birthday( ctx, W, H, d, o, A ) {
		var CH = H - ( o.ad ? STRIP_H : 0 ), p = BDAY[ o.preset ] ? o.preset : 'confetti', t = BDAY[ p ], dy = Math.round( ( CH - 1080 ) * 0.7 );
		shade( ctx, 0, 0, W, H, [ [ 0, t.bg[ 0 ] ], [ 1, t.bg[ 1 ] ] ] );
		birthdayDecor( ctx, W, CH, p );
		customFrame( ctx, A, W, H );
		var dph = CH < 1000 ? 280 : 320, ptop = CH < 1000 ? 96 : 150 + dy;
		circleImage( ctx, A.image, ( W - dph ) / 2, ptop, dph, { rings: [ [ 14, t.ring ], [ 8, '#FFFFFF' ] ], focus: d.focus, zoom: d.zoom, name: d.name, monoBg: t.mono, monoInk: t.monoInk, monoSize: Math.round( dph * 0.42 ) } );
		var y = ptop + dph + 44;
		line( ctx, str( d.heading ) || 'শুভ জন্মদিন', { x: W / 2, top: y, lh: 124, size: 92, min: 60, weight: 700, fam: 'serif', color: t.head, align: 'center', maxW: 900 } );
		y += 128;
		line( ctx, d.name, { x: W / 2, top: y, lh: 72, size: 52, min: 36, weight: 700, fam: 'serif', color: t.ink, align: 'center', maxW: 880 } );
		y += 74;
		if ( str( d.role ) ) { line( ctx, d.role, { x: W / 2, top: y, lh: 42, size: 30, min: 24, color: t.sub, align: 'center', maxW: 880 } ); y += 52; }
		var r = fit( ctx, d.message, { w: 820, h: 96, maxLines: 2, max: 32, min: 26, lhPx: 48, weight: 400, fam: 'sans' } );
		drawFit( ctx, r, { x: 130, y: y, w: 820, h: 96, color: t.msg, align: 'center' } );
		logo( ctx, W / 2, CH - 92, 190, t.logo, 'center', A );
	}

	/* 10 · দিবস — national / international days. Themes = presets. */
	var DAY = {
		generic:      { bg: [ '#0A69C6', '#024A93' ], ink: '#FFFFFF', sub: '#CFE3F8', pill: 'rgba(255,255,255,.16)', pillInk: '#FFFFFF', logo: '#FFFFFF', base: '#0559AA', label: 'সাধারণ (মিহা নীল)' },
		matribhasha:  { bg: [ '#F6F2EA', '#E9E2D4' ], ink: '#1B1D21', sub: '#4A4740', pill: '#1B1D21', pillInk: '#FFFFFF', logo: '#1B1D21', base: '#EFE9DD', label: 'শহীদ দিবস ও মাতৃভাষা', noAd: true },
		independence: { bg: [ '#007A57', '#004D38' ], ink: '#FFFFFF', sub: '#D7F0E5', pill: '#F42A41', pillInk: '#FFFFFF', logo: '#FFFFFF', base: '#005E44', label: 'স্বাধীনতা দিবস' },
		victory:      { bg: [ '#0B6B45', '#053A25' ], ink: '#FFFFFF', sub: '#D7F0E5', pill: '#F42A41', pillInk: '#FFFFFF', logo: '#FFFFFF', base: '#07502F', label: 'বিজয় দিবস' },
		boishakh:     { bg: [ '#FFF8EE', '#FFEBD2' ], ink: '#2A1606', sub: '#6B4A2A', pill: '#C8102E', pillInk: '#FFFFFF', logo: '#C8102E', base: '#FFF4E6', label: 'পহেলা বৈশাখ' },
		eid:          { bg: [ '#0F4A43', '#062420' ], ink: '#FBF3E1', sub: '#E9D9B0', pill: 'rgba(233,196,106,.18)', pillInk: '#E9C46A', logo: '#E9C46A', base: '#0B3732', label: 'ঈদ' },
		puja:         { bg: [ '#F59E2B', '#B5121B' ], ink: '#FFF8EC', sub: '#FFE7B8', pill: 'rgba(255,248,236,.18)', pillInk: '#FFF8EC', logo: '#FFF8EC', base: '#D4561F', label: 'শারদীয় দুর্গোৎসব' },
		newyear:      { bg: [ '#14315C', '#081429' ], ink: '#FFFFFF', sub: '#CFE3F8', pill: 'rgba(242,193,78,.18)', pillInk: '#F2C14E', logo: '#F2C14E', base: '#0E2343', label: 'ইংরেজি নববর্ষ' },
		environment:  { bg: [ '#2D6A4F', '#163A2B' ], ink: '#FFFFFF', sub: '#D8F3DC', pill: '#40916C', pillInk: '#FFFFFF', logo: '#FFFFFF', base: '#22543D', label: 'পরিবেশ দিবস' }
	};
	/* each motif draws inside box {x,y,w,h}; s = scale (1 at a 1080 × 520 box) */
	var MOTIF = {
		generic: function ( ctx, b, s ) {
			var cx = b.x + b.w / 2, cy = b.y + b.h / 2 + 10 * s, i;
			for ( i = 1; i <= 4; i++ ) { ctx.strokeStyle = 'rgba(255,255,255,' + ( 0.12 - i * 0.02 ) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc( cx, cy, 70 * s * i, 0, Math.PI * 2 ); ctx.stroke(); }
			ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath();
			for ( i = 0; i < 48; i++ ) { var a = i * Math.PI / 24, rr = ( i % 2 ? 128 : 146 ) * s; ctx.lineTo( cx + Math.cos( a ) * rr, cy + Math.sin( a ) * rr ); }
			ctx.closePath(); ctx.fill();
			ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc( cx, cy, 108 * s, 0, Math.PI * 2 ); ctx.fill();
			ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc( cx, cy, 94 * s, 0, Math.PI * 2 ); ctx.stroke();
			viewfinder( ctx, cx - 46 * s, cy - 46 * s, 'tl', '#FFFFFF', 40 * s, 7 * s ); viewfinder( ctx, cx + 6 * s, cy + 6 * s, 'br', '#FFFFFF', 40 * s, 7 * s );
		},
		matribhasha: function ( ctx, b, s ) {
			var cx = b.x + b.w / 2, g = b.y + b.h - 30 * s, ink = '#1B1D21';
			ctx.fillStyle = '#CC2A1F'; ctx.beginPath(); ctx.arc( cx, g - 250 * s, 150 * s, 0, Math.PI * 2 ); ctx.fill();
			ctx.fillStyle = ink;
			var frameAt = function ( x, w, h, bar, lean ) { /* a minar column frame: 2 posts + crossbars, top tilted forward */
				ctx.fillRect( x, g - h, bar, h ); ctx.fillRect( x + w - bar, g - h, bar, h );
				for ( var k = 1; k <= 3; k++ ) { ctx.fillRect( x, g - h * k / 4, w, bar * 0.45 ); }
				if ( lean ) { /* the bent top of the central minar */
					ctx.strokeStyle = ink; ctx.lineWidth = bar; ctx.lineJoin = 'miter';
					ctx.beginPath(); ctx.moveTo( x + bar / 2, g - h ); ctx.lineTo( x + lean * 0.35 + bar / 2, g - h - lean ); ctx.lineTo( x + w - lean * 0.35 - bar / 2, g - h - lean ); ctx.lineTo( x + w - bar / 2, g - h ); ctx.stroke();
					ctx.lineWidth = bar * 0.5; ctx.beginPath(); ctx.moveTo( x + w / 2, g - h ); ctx.lineTo( x + w / 2, g - h - lean ); ctx.stroke();
				}
				ctx.fillRect( x + w / 2 - bar * 0.25, g - h, bar * 0.5, h );
			};
			frameAt( cx - 70 * s, 140 * s, 270 * s, 14 * s, 70 * s );
			frameAt( cx - 170 * s, 62 * s, 210 * s, 11 * s, 0 ); frameAt( cx + 108 * s, 62 * s, 210 * s, 11 * s, 0 );
			frameAt( cx - 255 * s, 56 * s, 160 * s, 10 * s, 0 ); frameAt( cx + 199 * s, 56 * s, 160 * s, 10 * s, 0 );
			ctx.fillRect( cx - 300 * s, g, 600 * s, 12 * s ); ctx.fillRect( cx - 340 * s, g + 12 * s, 680 * s, 12 * s );
		},
		independence: function ( ctx, b, s ) {
			var cx = b.x + b.w / 2, g = b.y + b.h - 20 * s, i;
			ctx.fillStyle = '#F42A41'; ctx.beginPath(); ctx.arc( cx, g - 240 * s, 150 * s, 0, Math.PI * 2 ); ctx.fill();
			for ( i = 6; i >= 0; i-- ) { /* জাতীয় স্মৃতিসৌধ: seven triangular walls — tallest (back) first, lower/wider ones in front */
				var h = ( 96 + i * 46 ) * s, half = ( 340 - i * 40 ) * s;
				ctx.fillStyle = i % 2 ? '#FFFFFF' : '#CFE0D7';
				ctx.beginPath(); ctx.moveTo( cx - half, g ); ctx.lineTo( cx, g - h ); ctx.lineTo( cx + half, g ); ctx.closePath(); ctx.fill();
				ctx.strokeStyle = 'rgba(0,77,56,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
			}
			ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect( cx - 380 * s, g, 760 * s, 10 * s );
		},
		victory: function ( ctx, b, s ) {
			var cx = b.x + b.w / 2, top = b.y + 70 * s, fw = 420 * s, fh = 252 * s, px = cx - fw / 2 - 20 * s, i;
			var R = rng( 21 );
			for ( i = 0; i < 26; i++ ) { var a = -Math.PI / 2 + ( i - 13 ) * 0.12; ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 18 * s; ctx.beginPath(); ctx.moveTo( cx, b.y + b.h ); ctx.lineTo( cx + Math.cos( a ) * 900 * s, b.y + b.h + Math.sin( a ) * 900 * s ); ctx.stroke(); }
			ctx.fillStyle = '#E8E2D6'; ctx.fillRect( px - 10 * s, top - 14 * s, 10 * s, b.h - 30 * s ); ctx.beginPath(); ctx.arc( px - 5 * s, top - 16 * s, 9 * s, 0, Math.PI * 2 ); ctx.fill();
			var wave = function ( x ) { return Math.sin( ( x / fw ) * Math.PI * 2 ) * 14 * s; };
			ctx.fillStyle = '#006A4E'; ctx.beginPath(); ctx.moveTo( px, top + wave( 0 ) );
			for ( i = 0; i <= 40; i++ ) { ctx.lineTo( px + fw * i / 40, top + wave( fw * i / 40 ) ); }
			for ( i = 40; i >= 0; i-- ) { ctx.lineTo( px + fw * i / 40, top + fh + wave( fw * i / 40 ) ); }
			ctx.closePath(); ctx.fill();
			ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.stroke();
			var ccx = px + fw * 0.45; ctx.fillStyle = '#F42A41'; ctx.beginPath(); ctx.ellipse( ccx, top + fh / 2 + wave( fw * 0.45 ), fh * 0.33, fh * 0.33, 0, 0, Math.PI * 2 ); ctx.fill();
			for ( i = 0; i < 24; i++ ) { ctx.fillStyle = [ '#F42A41', '#FFFFFF', '#F2C14E' ][ i % 3 ]; ctx.save(); ctx.translate( b.x + R() * b.w, b.y + R() * b.h * 0.9 ); ctx.rotate( R() * 3 ); ctx.globalAlpha = 0.7; ctx.fillRect( -6, -3, 12, 6 ); ctx.restore(); }
		},
		boishakh: function ( ctx, b, s ) {
			var cx = b.x + b.w / 2, cy = b.y + b.h / 2, i, k;
			ctx.fillStyle = '#C8102E'; ctx.fillRect( b.x, b.y, b.w, b.h );
			ctx.fillStyle = '#FFF4E6'; /* scalloped bottom edge */
			for ( i = 0; i * 40 * s < b.w + 40 * s; i++ ) { ctx.beginPath(); ctx.arc( b.x + i * 40 * s, b.y + b.h, 20 * s, Math.PI, 0 ); ctx.fill(); }
			var alpona = function ( x, y, r, a ) { /* concentric petal rings */
				ctx.save(); ctx.translate( x, y ); ctx.globalAlpha = a; ctx.strokeStyle = '#FFFFFF'; ctx.fillStyle = '#FFFFFF'; ctx.lineWidth = 3 * s;
				for ( k = 0; k < 16; k++ ) { ctx.save(); ctx.rotate( k * Math.PI / 8 ); ctx.beginPath(); ctx.ellipse( 0, -r * 0.72, r * 0.11, r * 0.26, 0, 0, Math.PI * 2 ); ctx.stroke(); ctx.restore(); }
				for ( k = 0; k < 8; k++ ) { ctx.save(); ctx.rotate( k * Math.PI / 4 + Math.PI / 8 ); ctx.beginPath(); ctx.ellipse( 0, -r * 0.38, r * 0.1, r * 0.2, 0, 0, Math.PI * 2 ); ctx.fill(); ctx.restore(); }
				ctx.beginPath(); ctx.arc( 0, 0, r * 0.98, 0, Math.PI * 2 ); ctx.stroke();
				ctx.beginPath(); ctx.arc( 0, 0, r * 0.14, 0, Math.PI * 2 ); ctx.fill();
				for ( k = 0; k < 32; k++ ) { ctx.beginPath(); ctx.arc( Math.cos( k * Math.PI / 16 ) * r * 1.1, Math.sin( k * Math.PI / 16 ) * r * 1.1, 4 * s, 0, Math.PI * 2 ); ctx.fill(); }
				ctx.restore();
			};
			alpona( cx, cy - 6 * s, 170 * s, 1 ); alpona( b.x + 40 * s, b.y + 60 * s, 120 * s, 0.35 ); alpona( b.x + b.w - 40 * s, b.y + 60 * s, 120 * s, 0.35 );
		},
		eid: function ( ctx, b, s ) {
			var R = rng( 5 ), i, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
			for ( i = 0; i < 70; i++ ) { ctx.fillStyle = 'rgba(251,243,225,' + ( 0.2 + R() * 0.5 ) + ')'; ctx.beginPath(); ctx.arc( b.x + R() * b.w, b.y + R() * b.h, R() * 2 + 0.6, 0, Math.PI * 2 ); ctx.fill(); }
			var mx = cx + 40 * s, my = cy, mr = 150 * s;
			var gl = ctx.createRadialGradient( mx, my, mr * 0.5, mx, my, mr * 2.2 ); gl.addColorStop( 0, 'rgba(233,196,106,.25)' ); gl.addColorStop( 1, 'rgba(233,196,106,0)' );
			ctx.fillStyle = gl; ctx.fillRect( b.x, b.y, b.w, b.h );
			var mc = doc.createElement( 'canvas' ), mz = Math.ceil( mr * 2 + 4 ); mc.width = mc.height = mz;
			var mx2 = mc.getContext( '2d' ); mx2.fillStyle = '#E9C46A'; mx2.beginPath(); mx2.arc( mz / 2, mz / 2, mr, 0, Math.PI * 2 ); mx2.fill();
			mx2.globalCompositeOperation = 'destination-out'; mx2.beginPath(); mx2.arc( mz / 2 + 62 * s, mz / 2 - 34 * s, mr * 0.86, 0, Math.PI * 2 ); mx2.fill();
			ctx.drawImage( mc, mx - mz / 2, my - mz / 2 );
			var star = function ( x, y, r ) { ctx.beginPath(); for ( var k = 0; k < 10; k++ ) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.42 : r; ctx.lineTo( x + Math.cos( a ) * rr, y + Math.sin( a ) * rr ); } ctx.closePath(); ctx.fill(); };
			ctx.fillStyle = '#E9C46A'; star( mx + 120 * s, my - 30 * s, 34 * s );
			var lantern = function ( x, len, sc ) {
				ctx.strokeStyle = 'rgba(233,196,106,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo( x, b.y ); ctx.lineTo( x, b.y + len ); ctx.stroke();
				var y = b.y + len, w = 46 * sc, h = 86 * sc;
				ctx.fillStyle = '#E9C46A'; ctx.beginPath(); ctx.moveTo( x - w * 0.35, y + 12 * sc ); ctx.lineTo( x + w * 0.35, y + 12 * sc ); ctx.lineTo( x, y ); ctx.closePath(); ctx.fill();
				var lg = ctx.createRadialGradient( x, y + 12 * sc + h / 2, 4, x, y + 12 * sc + h / 2, w ); lg.addColorStop( 0, 'rgba(255,236,170,.95)' ); lg.addColorStop( 1, 'rgba(233,196,106,.35)' );
				ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo( x - w * 0.35, y + 12 * sc ); ctx.lineTo( x + w * 0.35, y + 12 * sc ); ctx.lineTo( x + w / 2, y + 12 * sc + h * 0.3 ); ctx.lineTo( x + w / 2, y + 12 * sc + h * 0.75 ); ctx.lineTo( x, y + 12 * sc + h ); ctx.lineTo( x - w / 2, y + 12 * sc + h * 0.75 ); ctx.lineTo( x - w / 2, y + 12 * sc + h * 0.3 ); ctx.closePath(); ctx.fill();
				ctx.strokeStyle = '#E9C46A'; ctx.lineWidth = 3 * sc; ctx.stroke();
			};
			lantern( b.x + 150 * s, 120 * s, s ); lantern( b.x + 250 * s, 210 * s, s * 0.8 ); lantern( b.x + b.w - 160 * s, 90 * s, s * 0.9 );
		},
		puja: function ( ctx, b, s ) {
			var cx = b.x + b.w / 2, cy = b.y + b.h / 2 + 10 * s, k, ring;
			var rings = [ [ 210, 24, 0.3, 0.2 ], [ 160, 16, 0.55, 0.24 ], [ 112, 12, 0.85, 0.26 ], [ 68, 8, 1, 0.3 ] ];
			for ( ring = 0; ring < rings.length; ring++ ) {
				var rr = rings[ ring ][ 0 ] * s, n = rings[ ring ][ 1 ];
				ctx.save(); ctx.translate( cx, cy ); ctx.globalAlpha = rings[ ring ][ 2 ]; ctx.fillStyle = '#FFF3D6'; ctx.strokeStyle = '#FFF3D6'; ctx.lineWidth = 2.5 * s;
				for ( k = 0; k < n; k++ ) { ctx.save(); ctx.rotate( k * 2 * Math.PI / n + ring * 0.2 ); ctx.beginPath(); ctx.moveTo( 0, -rr * 0.55 ); ctx.quadraticCurveTo( rr * rings[ ring ][ 3 ], -rr * 0.82, 0, -rr ); ctx.quadraticCurveTo( -rr * rings[ ring ][ 3 ], -rr * 0.82, 0, -rr * 0.55 ); ctx.fill(); ctx.restore(); }
				ctx.beginPath(); ctx.arc( 0, 0, rr * 0.55, 0, Math.PI * 2 ); ctx.stroke();
				ctx.restore();
			}
			ctx.fillStyle = '#FFD166'; ctx.beginPath(); ctx.arc( cx, cy, 22 * s, 0, Math.PI * 2 ); ctx.fill();
		},
		newyear: function ( ctx, b, s ) {
			var R = rng( 9 ), i;
			var burst = function ( x, y, r, color, n ) {
				ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineCap = 'round';
				for ( var k = 0; k < n; k++ ) {
					var a = k * 2 * Math.PI / n, r0 = r * 0.25, r1 = r * ( 0.8 + R() * 0.2 );
					ctx.globalAlpha = 0.9; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo( x + Math.cos( a ) * r0, y + Math.sin( a ) * r0 ); ctx.lineTo( x + Math.cos( a ) * r1, y + Math.sin( a ) * r1 ); ctx.stroke();
					ctx.beginPath(); ctx.arc( x + Math.cos( a ) * ( r1 + 10 * s ), y + Math.sin( a ) * ( r1 + 10 * s ), 4 * s, 0, Math.PI * 2 ); ctx.fill();
				}
				ctx.globalAlpha = 1; ctx.lineCap = 'butt';
			};
			for ( i = 0; i < 80; i++ ) { ctx.fillStyle = 'rgba(255,255,255,' + ( 0.2 + R() * 0.5 ) + ')'; ctx.beginPath(); ctx.arc( b.x + R() * b.w, b.y + R() * b.h, R() * 2 + 0.5, 0, Math.PI * 2 ); ctx.fill(); }
			burst( b.x + b.w * 0.5, b.y + b.h * 0.45, 170 * s, '#F2C14E', 28 );
			burst( b.x + b.w * 0.2, b.y + b.h * 0.3, 100 * s, '#FF7AA2', 20 );
			burst( b.x + b.w * 0.8, b.y + b.h * 0.32, 110 * s, '#6AD3F5', 22 );
			burst( b.x + b.w * 0.86, b.y + b.h * 0.78, 60 * s, '#FFFFFF', 14 );
			burst( b.x + b.w * 0.13, b.y + b.h * 0.8, 56 * s, '#F2C14E', 14 );
		},
		environment: function ( ctx, b, s ) {
			var cx = b.x + b.w / 2, cy = b.y + b.h / 2 + 10 * s, r = 150 * s, i;
			var leaf = function ( x, y, len, ang, color ) {
				ctx.save(); ctx.translate( x, y ); ctx.rotate( ang ); ctx.fillStyle = color;
				ctx.beginPath(); ctx.moveTo( 0, 0 ); ctx.quadraticCurveTo( len * 0.5, -len * 0.38, len, 0 ); ctx.quadraticCurveTo( len * 0.5, len * 0.38, 0, 0 ); ctx.fill();
				ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo( 0, 0 ); ctx.lineTo( len * 0.92, 0 ); ctx.stroke(); ctx.restore();
			};
			for ( i = 0; i < 14; i++ ) { var a = i * Math.PI * 2 / 14; leaf( cx + Math.cos( a ) * r * 1.02, cy + Math.sin( a ) * r * 1.02, ( 90 + ( i % 3 ) * 18 ) * s, a + ( i % 2 ? 0.35 : -0.35 ), i % 2 ? '#52B788' : '#95D5B2' ); }
			ctx.save(); ctx.beginPath(); ctx.arc( cx, cy, r, 0, Math.PI * 2 ); ctx.clip();
			ctx.fillStyle = '#2A7DB5'; ctx.fillRect( cx - r, cy - r, 2 * r, 2 * r );
			ctx.fillStyle = '#74C69D';
			[ [ -0.45, -0.35, 0.42, 0.3, 0.4 ], [ 0.25, -0.1, 0.35, 0.5, -0.3 ], [ -0.2, 0.45, 0.3, 0.2, 0.2 ], [ 0.6, 0.55, 0.2, 0.15, 0 ] ].forEach( function ( e ) { ctx.beginPath(); ctx.ellipse( cx + e[ 0 ] * r, cy + e[ 1 ] * r, e[ 2 ] * r, e[ 3 ] * r, e[ 4 ], 0, Math.PI * 2 ); ctx.fill(); } );
			var hl = ctx.createRadialGradient( cx - r * 0.4, cy - r * 0.4, r * 0.1, cx, cy, r ); hl.addColorStop( 0, 'rgba(255,255,255,.35)' ); hl.addColorStop( 1, 'rgba(0,0,0,.15)' );
			ctx.fillStyle = hl; ctx.fillRect( cx - r, cy - r, 2 * r, 2 * r ); ctx.restore();
		}
	};
	function dayTheme( d, o ) { var k = o.preset && DAY[ o.preset ] ? o.preset : ( DAY[ d.theme ] ? d.theme : 'generic' ); return k; }
	function day( ctx, W, H, d, o, A ) {
		var k = dayTheme( d, o ), t = DAY[ k ], CH = H - ( o.ad ? STRIP_H : 0 ), MH = CH - 560;
		shade( ctx, 0, 0, W, H, [ [ 0, t.bg[ 0 ] ], [ 1, t.bg[ 1 ] ] ] );
		var box = { x: 0, y: 0, w: W, h: MH + 20 };
		if ( A.image ) {
			cover( ctx, A.image, 0, 0, W, MH + 60, d.focus, d.zoom );
			shade( ctx, 0, MH - 140, W, 200, [ [ 0, hexA( t.base, 0 ) ], [ 1, t.base ] ] );
			ctx.fillStyle = t.base; ctx.fillRect( 0, MH + 60, W, CH - MH - 60 );
			shade( ctx, 0, MH + 60, W, CH - MH - 60, [ [ 0, t.base ], [ 1, t.bg[ 1 ] ] ] );
		} else {
			MOTIF[ k ]( ctx, box, Math.min( 1.25, Math.max( 0.62, MH / 540 ) ) );
		}
		customFrame( ctx, A, W, H );
		if ( 'puja' === k || 'eid' === k ) { ctx.strokeStyle = hexA( t.pillInk.charAt( 0 ) === '#' ? t.pillInk : '#FFFFFF', 0.5 ); ctx.lineWidth = 2; ctx.strokeRect( 28, 28, W - 56, CH - 56 ); ctx.lineWidth = 1; ctx.strokeRect( 38.5, 38.5, W - 77, CH - 77 ); }
		var y = MH + 40;
		var sub = str( d.subtitle );
		if ( sub ) {
			var solid = /^#/.test( t.pill );
			pill( ctx, sub, W / 2, y, { fill: t.pill, border: solid ? null : hexA( t.pillInk, 0.55 ), color: t.pillInk, size: 28, h: 56, align: 'center' } );
		}
		var r = fit( ctx, str( d.title ) || t.label, { w: 920, h: 226, maxLines: 2, max: 86, min: 52, lh: 1.3 } );
		drawFit( ctx, r, { x: 80, y: y + 70, w: 920, h: 226, valign: 'middle', color: t.ink, align: 'center' } );
		var rm = fit( ctx, d.message, { w: 860, h: 92, maxLines: 2, max: 32, min: 26, lhPx: 46, weight: 400, fam: 'sans' } );
		drawFit( ctx, rm, { x: 110, y: y + 302, w: 860, h: 92, color: t.sub, align: 'center' } );
		logo( ctx, W / 2, CH - 86, 190, t.logo, 'center', A );
	}

	/* ================================================================== নিজের ফ্রেম, একক নকশা (standalone)
	   For the full-artwork types (দিবস, জন্মদিন, শোক, উক্তি) an uploaded frame IS the design: none of the built-in
	   background/artwork/ornaments is drawn — [photo (cover, focal point; শোক grey)] → frame PNG (full canvas) →
	   a neutral centred text block. Ink = light/dark from the luminance under the text block (or a manual override).
	   Photo-centric types (news, feature, category, breaking, morning, opinion) keep the frame as an overlay. */
	var SOLO_TYPES = { day: 1, birthday: 1, condolence: 1, quote: 1 };
	/* per type, top → bottom: [data key, role, label]; the logo is the element 'logo' */
	var SOLO_TEXT = {
		day: [ [ 'subtitle', 'kicker', 'তারিখ / উপশিরোনাম' ], [ 'title', 'title', 'শিরোনাম' ], [ 'message', 'body', 'বার্তা' ] ],
		birthday: [ [ 'heading', 'title', 'শিরোনাম' ], [ 'name', 'name', 'নাম' ], [ 'role', 'meta', 'পরিচয়' ], [ 'message', 'body', 'শুভেচ্ছা বার্তা' ] ],
		condolence: [ [ 'pre', 'kicker', 'প্রথম লাইন' ], [ 'heading', 'title', 'শিরোনাম' ], [ 'name', 'name', 'নাম' ], [ 'role', 'meta', 'পরিচয়' ], [ 'dates_line', 'meta', 'জন্ম–মৃত্যু' ], [ 'message', 'body', 'বার্তা' ] ],
		quote: [ [ 'type_label', 'kicker', 'ধরনের লেবেল' ], [ 'text', 'quote', 'উক্তি' ], [ 'speaker', 'name', 'বক্তা' ], [ 'role', 'meta', 'পরিচয়' ] ]
	};
	var SOLO_DEFAULT = { birthday: { heading: 'শুভ জন্মদিন' }, condolence: { heading: 'গভীর শোক' } };
	/* a শহীদ দিবস / শোক দিবস title on a দিবস card with an own frame → no ad strip (dignity rule, as the matribhasha theme) */
	var SOLEMN = /শহী?দ\s*দিবস|শহিদ\s*দিবস|একুশে|২১\s*(?:শে\s*)?ফেব্রুয়ারি|মাতৃভাষা|শোক|গণহত্যা/;
	function soloMode( type, opts ) { return !! ( SOLO_TYPES[ type ] && opts && opts.frame && 'overlay' !== opts.frameMode ); }
	/* may this card carry the bottom ad strip? (same rule the renderer applies; the studio greys the checkbox out) */
	function adAllowed( type, data, opts ) {
		type = ALIASES[ type ] || type; data = data || {}; opts = opts || {};
		var t = templates[ type ], sz = SIZES[ opts.size ] || SIZES[ '1080x1080' ];
		if ( ! t || ! t.ad || 1200 === sz[ 0 ] || 'condolence' === type ) { return false; }
		if ( 'day' === type ) {
			if ( soloMode( type, opts ) ) { return ! SOLEMN.test( str( data.title ) + ' ' + str( data.subtitle ) ); }
			return ! DAY[ dayTheme( data, { preset: opts.preset } ) ].noAd;
		}
		return true;
	}
	function soloText( type, d ) {
		var dd = SOLO_DEFAULT[ type ] || {};
		return function ( k ) { var v = 'quote' === type || 'message' === k || 'text' === k ? strKeepNl( d[ k ] ) : str( d[ k ] ); return v || str( dd[ k ] ); };
	}
	/* mean relative luminance (0–1) of a canvas region; null when unreadable */
	function regionLum( ctx, x, y, w, h ) {
		x = Math.max( 0, Math.round( x ) ); y = Math.max( 0, Math.round( y ) );
		w = Math.min( ctx.canvas.width - x, Math.round( w ) ); h = Math.min( ctx.canvas.height - y, Math.round( h ) );
		if ( w < 4 || h < 4 ) { return null; }
		try {
			var p = ctx.getImageData( x, y, w, h ).data, s = 0, n = 0, step = 4 * Math.max( 1, Math.floor( p.length / 4 / 6000 ) );
			for ( var i = 0; i < p.length; i += step ) { s += ( 0.2126 * p[ i ] + 0.7152 * p[ i + 1 ] + 0.0722 * p[ i + 2 ] ) / 255; n++; }
			return n ? s / n : null;
		} catch ( e ) { return null; }
	}
	function standalone( type, ctx, W, H, d, o, A, ft ) {
		ft = ft || {};
		var CH = H - ( o.ad ? STRIP_H : 0 ), land = 1200 === W, hide = ft.hide || {}, get = soloText( type, d );
		/* base: white (a frame with transparent parts and no photo must not give a transparent PNG) → photo → frame */
		rect( ctx, 0, 0, W, H, C.white );
		if ( A.image ) {
			if ( 'condolence' === type ) { ctx.drawImage( grayscaleCopy( A.image, W, CH, d.focus, d.zoom ), 0, 0, W, CH ); } else { cover( ctx, A.image, 0, 0, W, CH, d.focus, d.zoom ); }
		}
		ctx.drawImage( A.frameImg, 0, 0, W, H );
		/* text block: centred, inside a 90 px side margin; k scales everything for short canvases */
		var mx = land ? 110 : 90, bw = W - 2 * mx, k = land ? 0.7 : Math.max( 0.82, Math.min( 1, CH / 1080 ) ), pos = ft.pos || 'bottom';
		var padT = land ? 70 : 110, padB = land ? 46 : 70, avail = CH - padT - padB;
		/* typical frames keep their text panel in the lower ~40 %: a bottom block stays within that budget */
		var budget = 'bottom' === pos ? Math.min( avail, Math.round( CH * ( land ? 0.46 : 0.42 ) ) ) : avail, kMin = land ? 0.42 : 0.6;
		var items, total, tries = 0;
		var build = function () {
			var out = [];
			( SOLO_TEXT[ type ] || [] ).forEach( function ( e ) {
				var key = e[ 0 ], role = e[ 1 ], v = get( key );
				if ( hide[ key ] || ! v ) { return; }
				if ( 'quote' === role ) { v = '“' + v.replace( /^[“"']+|[”"']+$/g, '' ) + '”'; }
				var it = { key: key, role: role, text: v, bw: 'body' === role ? Math.min( bw, 860 ) : bw }, sz;
				if ( 'title' === role ) { it.fit = fit( ctx, v, { w: bw, maxLines: 2, max: Math.round( 84 * k ), min: Math.round( 50 * k ), lh: 1.3 } ); }
				else if ( 'quote' === role ) { it.fit = fit( ctx, v, { w: bw, maxLines: land ? 3 : 5, max: Math.round( 60 * k ), min: Math.round( 36 * k ), lh: 1.45 } ); }
				else if ( 'body' === role ) { it.fit = fit( ctx, v, { w: it.bw, maxLines: 2, max: Math.round( 32 * k ), min: Math.round( 24 * k ), lhPx: Math.round( 46 * k ), weight: 400, fam: 'sans' } ); }
				else {
					sz = { kicker: [ 32, 24, 46, 600, 'sans' ], name: [ 52, 36, 72, 700, 'serif' ], meta: [ 30, 22, 42, 400, 'sans' ] }[ role ];
					it.line = { size: Math.round( sz[ 0 ] * k ), min: Math.round( sz[ 1 ] * k ), lh: Math.round( sz[ 2 ] * k ), weight: sz[ 3 ], fam: sz[ 4 ] };
				}
				if ( it.fit ) {
					it.h = it.fit.lines.length * it.fit.lineH;
					ctx.font = fontStr( it.fit.weight, it.fit.size, it.fit.fam );
					it.tw = Math.min( it.bw, it.fit.lines.reduce( function ( m, l ) { return Math.max( m, width( ctx, l ) ); }, 0 ) );
				} else {
					it.h = it.line.lh;
					ctx.font = fontStr( it.line.weight, it.line.size, it.line.fam );
					it.tw = Math.min( bw, width( ctx, v ) );
				}
				it.gap = out.length ? Math.round( ( 'body' === role || 'title' === role || 'quote' === role ? 22 : 10 ) * k ) : 0;
				out.push( it );
			} );
			if ( ! hide.logo ) { var lw = Math.round( 190 * k ); out.push( { key: 'logo', role: 'logo', w: lw, tw: lw, h: Math.round( lw * 44 / 252 ), gap: out.length ? Math.round( 34 * k ) : 0 } ); }
			return out;
		};
		do {
			items = build(); total = items.reduce( function ( s, it ) { return s + it.gap + it.h; }, 0 );
			if ( total <= budget || k <= kMin ) { break; }
			k = Math.max( kMin, k * Math.max( 0.8, budget / total ) );
		} while ( ++tries < 6 );
		var top = 'top' === pos ? padT : ( 'middle' === pos ? Math.round( ( CH - total ) / 2 ) : CH - padB - total );
		top = Math.max( Math.min( top, CH - padB - total ), Math.min( padT, CH - total ) );
		/* ink per element: light (white) or dark — measured under each element (photo + frame as drawn, before any
		   text) unless overridden; a block that straddles a panel edge stays readable */
		var force = 'light' === ft.ink || 'dark' === ft.ink ? ft.ink : '', y = top, cx = W / 2, inks = {};
		items.forEach( function ( it ) {
			y += it.gap; it.y = y; y += it.h;
			if ( force ) { it.ink = force; } else {
				var L = regionLum( ctx, cx - it.tw / 2 - 10, it.y - 4, it.tw + 20, it.h + 8 );
				it.ink = null !== L && L > 0.56 ? 'dark' : 'light';
			}
			inks[ it.ink ] = 1;
		} );
		items.forEach( function ( it ) {
			var light = 'light' === it.ink, col = light ? C.white : C.ink, soft = light ? 'rgba(255,255,255,.88)' : 'rgba(20,32,48,.82)';
			ctx.save();
			if ( 'logo' === it.role ) {
				logo( ctx, cx, it.y, it.w, light ? C.white : C.blue, 'center', A );
			} else {
				ctx.shadowColor = light ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.5)'; ctx.shadowBlur = Math.round( ( light ? 12 : 8 ) * k ); ctx.shadowOffsetY = light ? Math.max( 1, Math.round( 2 * k ) ) : 0;
				if ( it.fit ) {
					drawFit( ctx, it.fit, { x: cx - it.bw / 2, y: it.y, w: it.bw, h: it.h, color: 'body' === it.role ? soft : col, align: 'center' } );
				} else {
					line( ctx, it.text, { x: cx, top: it.y, lh: it.line.lh, size: it.line.size, min: it.line.min, weight: it.line.weight, fam: it.line.fam, color: 'name' === it.role ? col : soft, align: 'center', maxW: bw } );
				}
			}
			ctx.restore();
		} );
		var ink = Object.keys( inks ).sort().join( '+' ) || ( force || 'none' );
		return ink;
	}

	/* ================================================================== 1200 × 630 (link preview) */
	function landscape( type, ctx, W, H, d, o, A ) {
		var X = 680, CW = 456; /* content panel x680–1136 */
		if ( 'literature' === type || 'poem' === type ) { landLiterary( type, ctx, W, H, d, o, A ); return; }
		if ( 'birthday' === type ) {
			var bp = BDAY[ o.preset ] ? o.preset : 'confetti', bt = BDAY[ bp ];
			shade( ctx, 0, 0, W, H, [ [ 0, bt.bg[ 0 ] ], [ 1, bt.bg[ 1 ] ] ] );
			birthdayDecor( ctx, W, H, bp, true );
			customFrame( ctx, A, W, H );
			circleImage( ctx, A.image, 110, 165, 300, { rings: [ [ 12, bt.ring ], [ 6, '#FFFFFF' ] ], focus: d.focus, zoom: d.zoom, name: d.name, monoBg: bt.mono, monoInk: bt.monoInk, monoSize: 126 } );
			var bx = 805;
			line( ctx, str( d.heading ) || 'শুভ জন্মদিন', { x: bx, top: 96, lh: 108, size: 80, min: 54, weight: 700, fam: 'serif', color: bt.head, align: 'center', maxW: 640 } );
			line( ctx, d.name, { x: bx, top: 214, lh: 64, size: 48, min: 34, weight: 700, fam: 'serif', color: bt.ink, align: 'center', maxW: 640 } );
			line( ctx, d.role, { x: bx, top: 282, lh: 40, size: 28, min: 22, color: bt.sub, align: 'center', maxW: 640 } );
			var bm = fit( ctx, d.message, { w: 620, h: 88, maxLines: 2, max: 28, min: 24, lhPx: 44, weight: 400, fam: 'sans' } );
			drawFit( ctx, bm, { x: bx - 310, y: 340, w: 620, h: 88, color: bt.msg, align: 'center' } );
			logo( ctx, bx, 530, 180, bt.logo, 'center', A );
			return;
		}
		if ( 'day' === type ) {
			var dk = dayTheme( d, o ), dt = DAY[ dk ];
			shade( ctx, 0, 0, W, H, [ [ 0, dt.bg[ 0 ] ], [ 1, dt.bg[ 1 ] ] ] );
			if ( A.image ) {
				cover( ctx, A.image, 0, 0, 600, H, d.focus, d.zoom );
				var fg = ctx.createLinearGradient( 420, 0, 600, 0 ); fg.addColorStop( 0, hexA( dt.base, 0 ) ); fg.addColorStop( 1, dt.base );
				ctx.fillStyle = fg; ctx.fillRect( 420, 0, 180, H );
			} else {
				MOTIF[ dk ]( ctx, { x: 20, y: 30, w: 560, h: 540 }, 0.7 );
			}
			customFrame( ctx, A, W, H );
			var dx = 870;
			if ( str( d.subtitle ) ) { pill( ctx, str( d.subtitle ), dx, 110, { fill: dt.pill, border: /^#/.test( dt.pill ) ? null : hexA( dt.pillInk, 0.55 ), color: dt.pillInk, size: 24, h: 50, align: 'center' } ); }
			var dr = fit( ctx, str( d.title ) || dt.label, { w: 540, h: 200, maxLines: 2, max: 64, min: 40, lh: 1.3 } );
			drawFit( ctx, dr, { x: dx - 270, y: 180, w: 540, h: 200, valign: 'middle', color: dt.ink, align: 'center' } );
			var dm = fit( ctx, d.message, { w: 540, h: 84, maxLines: 2, max: 26, min: 22, lhPx: 40, weight: 400, fam: 'sans' } );
			drawFit( ctx, dm, { x: dx - 270, y: 398, w: 540, h: 84, color: dt.sub, align: 'center' } );
			logo( ctx, dx, 536, 170, dt.logo, 'center', A );
			return;
		}
		if ( 'opinion' === type ) {
			var th = OPINION_THEMES[ o.preset ] || OPINION_THEMES.blue;
			ctx.fillStyle = cssLinear( ctx, 150, 0, 0, W, H, th.bg ); ctx.fillRect( 0, 0, W, H );
			customFrame( ctx, A, W, H );
			pill( ctx, str( d.label ) || 'মতামত', 80, 48, { border: th.pill, color: th.pillInk || th.ink, size: 24, h: 48 } );
			logo( ctx, 1120, 56, 180, th.logo, 'right', A );
			var r = fit( ctx, d.title, { w: 1040, h: 300, maxLines: 4, max: 56, min: 36, lh: 1.375 } );
			drawFit( ctx, r, { x: 80, y: 120, w: 1040, h: 300, valign: 'middle', color: th.ink, hi: th.hi, hiBg: th.hiBg } );
			rect( ctx, 80, 446, 1040, 2, th.rule );
			var tx = 80;
			if ( false !== d.show_photo ) { circleImage( ctx, A.authorPhoto, 80, 476, 112, { rings: [ [ 4, th.ring ] ], name: d.author_name, monoSize: 48 } ); tx = 216; }
			var lct = ctaText( d, o ), lrm = lct ? 260 : 200, lpaper = 'paper' === o.preset;
			line( ctx, d.author_name, { x: tx, top: 484, lh: 52, size: 38, min: 30, weight: 700, fam: 'serif', color: th.ink, maxW: 1120 - tx - lrm } );
			line( ctx, d.author_title, { x: tx, top: 538, lh: 36, size: 26, min: 22, color: th.role, maxW: 1120 - tx - lrm } );
			if ( ! cta( ctx, lct, 1120, 548, { h: 42, size: 19, align: 'right', fill: lpaper ? C.blue : C.white, color: lpaper ? C.white : C.blue900, maxW: 240 } ) ) {
				line( ctx, watermark(), { x: 1120, top: 566, lh: 24, size: 22, color: th.url, align: 'right' } );
			}
			return;
		}
		if ( 'quote' === type ) {
			var q = quoteScheme( d, o );
			rect( ctx, 0, 0, W, H, q.bg );
			if ( A.quoteFrame ) { ctx.drawImage( A.quoteFrame, 0, 0, W, H ); }
			customFrame( ctx, A, W, H );
			pill( ctx, str( d.type_label ) || q.label, W / 2, 56, { border: hexA( q.accent, 0.6 ), color: q.accent, weight: 400, align: 'center', size: 24, h: 46 } );
			var rq = fit( ctx, '“' + str( d.text ) + '”', { w: 960, h: 270, maxLines: 4, max: 56, min: 34, lh: 1.45 } );
			drawFit( ctx, rq, { x: 120, y: 122, w: 960, h: 270, valign: 'middle', color: q.ink, align: 'center', hi: qHi( q ) } );
			line( ctx, d.speaker, { x: W / 2, top: 412, lh: 52, size: 38, min: 30, weight: 700, fam: 'serif', color: q.ink, align: 'center', maxW: 900 } );
			line( ctx, d.role, { x: W / 2, top: 466, lh: 38, size: 26, min: 22, color: hexA( q.ink, 0.75 ), align: 'center', maxW: 900 } );
			logo( ctx, W / 2, 530, 180, q.accent, 'center', A );
			return;
		}
		if ( 'condolence' === type ) {
			var t = MOURN[ o.preset ] || MOURN.dark;
			rect( ctx, 0, 0, W, H, t.bg );
			customFrame( ctx, A, W, H );
			ctx.strokeStyle = t.outer; ctx.lineWidth = 2; ctx.strokeRect( 25, 25, W - 50, H - 50 );
			ctx.strokeStyle = t.inner; ctx.lineWidth = 1; ctx.strokeRect( 36.5, 36.5, W - 73, H - 73 );
			circleImage( ctx, A.image, 110, 175, 260, { rings: [ [ 8, t.outer ], [ 4, t.bg ] ], gray: true, focus: d.focus, zoom: d.zoom, name: d.name, monoBg: t.mono, monoInk: t.monoInk, monoSize: 100 } );
			var cx = 760;
			ribbon( ctx, cx - 25, 60, t.ribbon, 0.6 );
			line( ctx, d.pre, { x: cx, top: 128, lh: 36, size: 24, min: 20, color: t.pre, align: 'center', maxW: 680 } );
			line( ctx, str( d.heading ) || 'গভীর শোক', { x: cx, top: 164, lh: 70, size: 52, min: 40, weight: 700, fam: 'serif', color: t.head, align: 'center', maxW: 680 } );
			line( ctx, d.name, { x: cx, top: 250, lh: 64, size: 46, min: 34, weight: 700, fam: 'serif', color: t.name, align: 'center', maxW: 680 } );
			line( ctx, d.role, { x: cx, top: 318, lh: 36, size: 26, min: 22, color: t.sub, align: 'center', maxW: 680 } );
			line( ctx, d.dates_line, { x: cx, top: 356, lh: 34, size: 24, min: 20, color: t.sub, align: 'center', maxW: 680 } );
			var rm = fit( ctx, d.message, { w: 680, h: 80, maxLines: 2, max: 26, min: 22, lhPx: 40, weight: 400, fam: 'sans' } );
			drawFit( ctx, rm, { x: cx - 340, y: 408, w: 680, h: 80, color: t.msg, align: 'center' } );
			logo( ctx, cx, 530, 160, t.logo, 'center', A );
			return;
		}
		/* photo-left family: morning, feature, category, breaking */
		var dark = 'feature' === type || 'category' === type || ( 'news' === type && /^(overlay|band|split)$/.test( newsPreset( o ) ) );
		rect( ctx, 0, 0, W, H, dark ? C.blue900 : C.white );
		if ( ! cover( ctx, A.image, 0, 0, 640, H, d.focus, d.zoom ) ) {
			if ( 'breaking' === type ) { rect( ctx, 0, 0, 640, H, '#E9EDF2' ); } else { placeholder( ctx, 0, 0, 640, H ); }
		}
		var accent = 'news' === type ? C.blue : 'breaking' === type ? ( 'latest' === ( d.variant || o.preset ) ? C.blue : C.red ) : ( 'category' === type && /^#[0-9a-f]{3,8}$/i.test( d.color || '' ) ? d.color : C.blue );
		rect( ctx, 640, 0, 8, H, accent );
		customFrame( ctx, A, W, H );
		viewfinder( ctx, 32, 32, 'tl', C.white, 44, 5 );
		if ( 'morning' === type ) {
			var dt = d.dates || {};
			sunMark( ctx, X, 76 );
			line( ctx, str( d.title ) || 'শুভ সকাল', { x: X + 88, top: 44, lh: 96, size: 72, min: 48, weight: 700, fam: 'serif', color: C.blue, maxW: CW - 88 } );
			line( ctx, dt.weekday, { x: X, top: 150, lh: 56, size: 40, min: 30, weight: 700, fam: 'serif', color: C.ink, maxW: CW } );
			rect( ctx, X, 222, CW, 1, C.line );
			[ [ 'খ্রিষ্টাব্দ', dt.gregorian ], [ 'বঙ্গাব্দ', dt.bangla ], [ 'হিজরি', dt.hijri ] ].forEach( function ( rr, i ) {
				var tt = 240 + i * 72;
				line( ctx, rr[ 0 ], { x: X, top: tt, lh: 28, size: 20, color: C.muted } );
				line( ctx, rr[ 1 ], { x: X, top: tt + 28, lh: 38, size: 30, min: 24, weight: 600, color: C.ink, maxW: CW } );
			} );
			line( ctx, d.caption, { x: X, top: 466, lh: 36, size: 24, min: 20, color: C.text, maxW: CW } );
			if ( str( d.credit ) ) { line( ctx, 'ছবি: ' + str( d.credit ), { x: X, top: 504, lh: 32, size: 20, color: C.muted, maxW: CW } ); }
			logo( ctx, 1136, 574, 180, C.blue, 'right', A );
			return;
		}
		var label = 'news' === type ? str( d.category || d.kicker ) : 'breaking' === type ? ( str( d.label ) || ( 'latest' === ( d.variant || o.preset ) ? 'সর্বশেষ' : 'ব্রেকিং নিউজ' ) ) : str( 'category' === type ? ( d.kicker || d.category ) : d.kicker );
		if ( label ) {
			if ( 'breaking' === type || 'category' === type || 'news' === type ) { pill( ctx, label, X, 48, { fill: accent, color: '#FFFFFF', size: 24, h: 48 } ); } else {
				ctx.fillStyle = '#9CC8F5'; ctx.fillRect( X, 70, 14, 4 ); ctx.fillRect( X, 70, 4, 14 );
				line( ctx, label, { x: X + 26, top: 56, lh: 40, size: 26, weight: 600, color: '#9CC8F5', maxW: CW - 26 } );
			}
		}
		var rt = fit( ctx, d.title, { w: CW, h: 360, maxLines: 4, max: 56, min: 36, lh: 1.375 } );
		drawFit( ctx, rt, { x: X, y: 120, w: CW, h: 360, valign: 'middle', color: dark ? C.white : C.ink } );
		var meta = 'breaking' === type ? str( d.time ) : str( d.byline || d.date );
		line( ctx, meta, { x: X, top: 510, lh: 36, size: 24, weight: 'breaking' === type ? 600 : 400, color: dark ? '#9CC8F5' : C.muted, maxW: CW } );
		logo( ctx, 1136, 574, 180, dark ? C.white : C.blue, 'right', A );
		var lcw = /^(news|feature|category|breaking)$/.test( type ) ? cta( ctx, ctaText( d, o ), X, 566, { h: 42, size: 19, fill: dark ? C.white : C.blue, color: dark ? C.blue900 : C.white, maxW: 250 } ) : 0;
		if ( ! lcw ) { line( ctx, watermark(), { x: X, top: 580, lh: 24, size: 20, color: dark ? 'rgba(255,255,255,.72)' : C.muted } ); }
	}

	/* ================================================================== সাহিত্য · কবিতা (2.0.4) */

	function paperBg( ctx, W, H, base ) {
		rect( ctx, 0, 0, W, H, base );
		var r = rng( 7 );
		for ( var i = 0; i < W * H / 900; i++ ) { ctx.fillStyle = 'rgba(120,90,40,' + ( r() * 0.05 ).toFixed( 3 ) + ')'; ctx.fillRect( r() * W, r() * H, 1.5, 1.5 ); }
		var g = ctx.createRadialGradient( W / 2, H / 2, Math.min( W, H ) * 0.3, W / 2, H / 2, Math.max( W, H ) * 0.75 );
		g.addColorStop( 0, 'rgba(0,0,0,0)' ); g.addColorStop( 1, 'rgba(110,80,30,.12)' );
		ctx.fillStyle = g; ctx.fillRect( 0, 0, W, H );
	}
	/* leafy vine from a corner; rot 0..3 = tl, tr, br, bl */
	function vine( ctx, x, y, s, color, rot ) {
		ctx.save(); ctx.translate( x, y ); ctx.rotate( rot * Math.PI / 2 );
		ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3 * s;
		ctx.beginPath(); ctx.moveTo( 0, 220 * s ); ctx.bezierCurveTo( 0, 90 * s, 90 * s, 0, 220 * s, 0 ); ctx.stroke();
		[ [ 6, 170, -2.4 ], [ 22, 110, -2.1 ], [ 55, 60, -1.7 ], [ 105, 24, -1.2 ], [ 160, 6, -0.9 ], [ 20, 150, 0.6 ], [ 45, 82, 0.4 ], [ 92, 36, 0.1 ], [ 140, 14, -0.1 ] ].forEach( function ( l, i ) {
			var sz = ( i % 2 ? 34 : 42 ) * s;
			ctx.save(); ctx.translate( l[ 0 ] * s, l[ 1 ] * s ); ctx.rotate( l[ 2 ] );
			ctx.beginPath(); ctx.moveTo( 0, 0 ); ctx.quadraticCurveTo( sz * 0.5, -sz * 0.45, sz, 0 ); ctx.quadraticCurveTo( sz * 0.5, sz * 0.45, 0, 0 ); ctx.fill();
			ctx.restore();
		} );
		ctx.beginPath(); ctx.arc( 12 * s, 12 * s, 9 * s, 0, Math.PI * 2 ); ctx.fill();
		ctx.restore();
	}
	function flourish( ctx, cx, y, w, color ) {
		ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.5;
		ctx.beginPath();
		ctx.moveTo( cx - w / 2, y ); ctx.bezierCurveTo( cx - w / 4, y - 14, cx - w / 8, y + 14, cx - 16, y );
		ctx.moveTo( cx + w / 2, y ); ctx.bezierCurveTo( cx + w / 4, y - 14, cx + w / 8, y + 14, cx + 16, y );
		ctx.stroke();
		ctx.save(); ctx.translate( cx, y ); ctx.rotate( Math.PI / 4 ); ctx.fillRect( -8, -8, 16, 16 ); ctx.restore();
	}
	function starField( ctx, W, H, n, seed ) {
		var r = rng( seed || 11 );
		for ( var i = 0; i < n; i++ ) { ctx.fillStyle = 'rgba(255,255,255,' + ( 0.25 + r() * 0.6 ).toFixed( 2 ) + ')'; ctx.beginPath(); ctx.arc( r() * W, r() * H * 0.9, 0.8 + r() * 2.2, 0, Math.PI * 2 ); ctx.fill(); }
	}
	/* arch ("window") photo: x, y, w, h */
	function archPath( ctx, x, y, w, h ) {
		ctx.beginPath(); ctx.moveTo( x, y + h ); ctx.lineTo( x, y + w / 2 ); ctx.arc( x + w / 2, y + w / 2, w / 2, Math.PI, 0 ); ctx.lineTo( x + w, y + h ); ctx.closePath();
	}
	var LIT_INK = { orn: '#8C6A2E', ink: '#2E2618', body: '#3B3224', base: '#FBF6EC' };

	/* 10 · সাহিত্য (গল্প, প্রবন্ধ, স্মৃতিকথা …): title + author + excerpt, **শব্দ** highlights */
	function literature( ctx, W, H, d, o, A ) {
		var CH = H - ( o.ad ? STRIP_H : 0 ), p = o.preset || 'paper', label = str( d.label ) || 'সাহিত্য', y, r, b;
		if ( 'modern' === p ) {
			rect( ctx, 0, 0, W, H, '#F4F7FB' );
			var ph = Math.round( CH * 0.46 );
			photoOr( ctx, A.image, 0, 0, W, ph, d );
			customFrame( ctx, A, W, H );
			rect( ctx, 0, ph, W, 8, C.blue );
			y = ph + 44;
			line( ctx, label, { x: 64, top: y, lh: 40, size: 28, weight: 600, color: C.blue, maxW: 952 } );
			y += 52;
			r = fit( ctx, d.title, { w: 952, maxLines: 2, max: 66, min: 44, lh: 1.3 } );
			b = drawFit( ctx, r, { x: 64, y: y, w: 952, h: r.lines.length * r.lineH, color: C.ink, hi: C.blue } );
			y = b.bottom + 6;
			if ( str( d.author ) ) { line( ctx, 'লিখেছেন ' + str( d.author ), { x: 64, top: y, lh: 46, size: 30, min: 24, fam: 'lit', color: C.blue, maxW: 952 } ); y += 62; }
			var bottom = CH - 112;
			if ( str( d.excerpt ) && bottom - y > 80 ) {
				var e = fit( ctx, d.excerpt, { w: 910, h: bottom - y - 16, maxLines: 9, max: 34, min: 24, lh: 1.6, weight: 400, fam: 'lit' } );
				var eb = drawFit( ctx, e, { x: 98, y: y, w: 910, h: bottom - y - 16, valign: 'top', color: '#3D4350', hi: C.blue } );
				rect( ctx, 64, y + 6, 6, Math.max( 20, eb.bottom - y - 12 ), C.blue );
			}
			rect( ctx, 64, CH - 96, 952, 1, C.line );
			logo( ctx, 64, CH - 70, 190, C.blue, 'left', A );
			line( ctx, watermark(), { x: 1016, top: CH - 70, lh: 34, size: 24, color: C.muted, align: 'right' } );
			return;
		}
		var orn = LIT_INK.orn;
		paperBg( ctx, W, CH, LIT_INK.base );
		ctx.strokeStyle = hexA( orn, 0.7 ); ctx.lineWidth = 3; ctx.strokeRect( 40, 40, W - 80, CH - 80 );
		ctx.lineWidth = 1.2; ctx.strokeRect( 52, 52, W - 104, CH - 104 );
		y = 110;
		if ( 'window' === p ) {
			var ww = 560, wh = Math.round( CH * 0.32 ), wx = ( W - ww ) / 2;
			ctx.save(); archPath( ctx, wx, y, ww, wh ); ctx.clip();
			if ( ! cover( ctx, A.image, wx, y, ww, wh, d.focus, d.zoom ) ) { rect( ctx, wx, y, ww, wh, '#E9DCC0' ); }
			ctx.restore();
			ctx.strokeStyle = orn; ctx.lineWidth = 3; archPath( ctx, wx, y, ww, wh ); ctx.stroke();
			customFrame( ctx, A, W, H );
			y += wh + 34;
		} else {
			customFrame( ctx, A, W, H );
			vine( ctx, 66, 66, 0.9, hexA( orn, 0.55 ), 0 );
			vine( ctx, W - 66, CH - 66, 0.9, hexA( orn, 0.55 ), 2 );
			y = Math.round( CH * 0.16 );
		}
		line( ctx, '— ' + label + ' —', { x: W / 2, top: y, lh: 40, size: 28, weight: 600, color: orn, align: 'center', maxW: 800 } );
		y += 52;
		r = fit( ctx, d.title, { w: 800, maxLines: 2, max: 72, min: 44, lh: 1.3 } );
		b = drawFit( ctx, r, { x: 140, y: y, w: 800, h: r.lines.length * r.lineH, color: LIT_INK.ink, align: 'center', hi: orn } );
		y = b.bottom + 4;
		if ( str( d.author ) ) { line( ctx, d.author, { x: W / 2, top: y, lh: 48, size: 32, min: 24, fam: 'lit', color: orn, align: 'center', maxW: 800 } ); y += 52; }
		flourish( ctx, W / 2, y + 26, 280, orn );
		y += 62;
		var bot = CH - 156;
		if ( str( d.excerpt ) && bot - y > 60 ) {
			var ex = fit( ctx, d.excerpt, { w: 780, h: bot - y, maxLines: 10, max: 36, min: 24, lh: 1.6, weight: 400, fam: 'lit' } );
			drawFit( ctx, ex, { x: 150, y: y, w: 780, h: bot - y, valign: 'middle', color: LIT_INK.body, align: 'center', hi: orn } );
		}
		logo( ctx, W / 2, CH - 122, 190, orn, 'center', A );
	}

	/* 11 · কবিতা: the poem keeps its own line breaks; size shrinks to fit */
	var POEM = {
		paper: { ink: '#2B2418', sub: '#3E7A5A', accent: '#3E7A5A', logo: '#3E7A5A' },
		night: { ink: '#F4F1E8', sub: '#F6D88A', accent: '#F6D88A', logo: '#F6D88A' },
		photo: { ink: '#FFFFFF', sub: 'rgba(255,255,255,.86)', accent: '#FFD27A', logo: '#FFFFFF' },
		nodi: { ink: '#2A2238', sub: '#A24A22', accent: '#C2562A', logo: '#FFFFFF' },
		shada: { ink: C.ink, sub: C.blue, accent: C.blue, logo: C.blue }
	};
	function poemBg( ctx, W, H, CH, p, d, A ) {
		if ( 'night' === p ) {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#0B1A3A' ], [ 1, '#22164A' ] ] );
			starField( ctx, W, CH, Math.round( W * CH / 7000 ), 11 );
		} else if ( 'photo' === p ) {
			rect( ctx, 0, 0, W, CH, '#1A2433' );
			if ( A.image ) {
				ctx.save(); if ( 'filter' in ctx ) { ctx.filter = 'blur(6px)'; } cover( ctx, A.image, -20, -20, W + 40, CH + 40, d.focus, d.zoom ); ctx.restore();
			}
			rect( ctx, 0, 0, W, CH, 'rgba(8,14,24,.55)' );
		} else if ( 'nodi' === p ) {
			/* dawn over a river: sky, sun, two wave bands and a boat */
			shade( ctx, 0, 0, W, CH, [ [ 0, '#FFF3E0' ], [ 0.55, '#FBD9B5' ], [ 1, '#F4B98E' ] ] );
			var rv = CH - ( 1200 === W ? 92 : 190 ), sx = 1200 === W ? W - 150 : W - 190;
			ctx.fillStyle = 'rgba(255,190,110,.55)'; ctx.beginPath(); ctx.arc( sx, rv - 10, 1200 === W ? 70 : 110, Math.PI, 0 ); ctx.fill();
			waveFill( ctx, 0, W, rv, 10, 0.4, '#6E9FB8', CH );
			waveFill( ctx, 0, W, rv + ( 1200 === W ? 30 : 56 ), 9, 2.2, '#3F7192', CH );
			var bx = 1200 === W ? 470 : 210, bs = 1200 === W ? 0.7 : 1;
			ctx.save(); ctx.translate( bx, rv + 4 ); ctx.scale( bs, bs ); ctx.fillStyle = '#2A2238';
			ctx.beginPath(); ctx.moveTo( -70, -8 ); ctx.quadraticCurveTo( 0, 22, 70, -8 ); ctx.lineTo( 52, -8 ); ctx.quadraticCurveTo( 0, 6, -52, -8 ); ctx.closePath(); ctx.fill();
			ctx.fillRect( -2, -88, 4, 80 );
			ctx.beginPath(); ctx.moveTo( 2, -86 ); ctx.lineTo( 46, -20 ); ctx.lineTo( 2, -14 ); ctx.closePath(); ctx.fillStyle = 'rgba(42,34,56,.85)'; ctx.fill();
			ctx.restore();
		} else if ( 'shada' === p ) {
			rect( ctx, 0, 0, W, CH, '#FFFFFF' );
			rect( ctx, 1200 === W ? 40 : 72, 1200 === W ? 50 : 90, 6, CH - ( 1200 === W ? 100 : 180 ), C.blue );
		} else {
			paperBg( ctx, W, CH, '#FCF8EF' );
		}
		customFrame( ctx, A, W, H );
	}
	function poem( ctx, W, H, d, o, A ) {
		var CH = H - ( o.ad ? STRIP_H : 0 ), p = POEM[ o.preset ] ? o.preset : 'paper', t = POEM[ p ], y;
		poemBg( ctx, W, H, CH, p, d, A );
		if ( 'paper' === p ) {
			[ [ 34, 34, 0 ], [ W - 34, 34, 1 ], [ W - 34, CH - 34, 2 ], [ 34, CH - 34, 3 ] ].forEach( function ( v ) { vine( ctx, v[ 0 ], v[ 1 ], 1.05, hexA( t.accent, 0.6 ), v[ 2 ] ); } );
		} else if ( 'night' === p ) {
			ctx.save(); ctx.fillStyle = '#F6D88A'; ctx.beginPath(); ctx.arc( W - 170, 150, 58, 0, Math.PI * 2 ); ctx.fill();
			ctx.fillStyle = '#132050'; ctx.beginPath(); ctx.arc( W - 146, 136, 50, 0, Math.PI * 2 ); ctx.fill(); ctx.restore();
		}
		if ( 'shada' === p ) { poemLeft( ctx, W, CH, d, t, A ); return; }
		y = 120;
		line( ctx, str( d.label ) || 'কবিতা', { x: W / 2, top: y, lh: 40, size: 28, weight: 600, color: t.sub, align: 'center', maxW: 760 } );
		y += 48;
		var r = fit( ctx, d.title, { w: 760, maxLines: 2, max: 68, min: 42, lh: 1.3 } );
		var b = drawFit( ctx, r, { x: 160, y: y, w: 760, h: r.lines.length * r.lineH, color: t.ink, align: 'center', hi: t.accent } );
		y = b.bottom + 2;
		if ( str( d.author ) ) { line( ctx, d.author, { x: W / 2, top: y, lh: 46, size: 30, min: 24, fam: 'lit', color: t.sub, align: 'center', maxW: 760 } ); y += 50; }
		flourish( ctx, W / 2, y + 24, 220, t.accent );
		y += 58;
		var bot = CH - ( 'nodi' === p ? 230 : 140 ), verse = strKeepNl( d.poem );
		if ( verse && bot - y > 60 ) {
			var n = verse.split( '\n' ).length, v = fit( ctx, verse, { w: 860, h: bot - y, maxLines: Math.max( 4, n + 4 ), max: 46, min: 22, lh: 1.6, weight: 400, fam: 'lit', balance: false } );
			drawFit( ctx, v, { x: 110, y: y, w: 860, h: bot - y, valign: 'middle', color: t.ink, align: 'center', hi: t.accent } );
		}
		logo( ctx, W / 2, CH - ( 'nodi' === p ? 84 : 104 ), 180, t.logo, 'center', A );
	}
	/* সাদা মিনিমাল: everything left-aligned against the blue rule */
	function poemLeft( ctx, W, CH, d, t, A ) {
		var x = 120, w = 860, y = 110;
		line( ctx, str( d.label ) || 'কবিতা', { x: x, top: y, lh: 40, size: 28, weight: 600, color: t.sub, maxW: w } );
		var r = fit( ctx, d.title, { w: w, maxLines: 2, max: 72, min: 42, lh: 1.3 } );
		var b = drawFit( ctx, r, { x: x, y: y + 52, w: w, h: r.lines.length * r.lineH, color: t.ink, hi: t.accent } );
		y = b.bottom + 4;
		if ( str( d.author ) ) { line( ctx, d.author, { x: x, top: y, lh: 46, size: 30, min: 24, fam: 'lit', color: C.muted, maxW: w } ); y += 52; }
		rect( ctx, x, y + 18, 90, 4, t.accent );
		y += 62;
		var bot = CH - 150, verse = strKeepNl( d.poem );
		if ( verse && bot - y > 60 ) {
			var n = verse.split( '\n' ).length, v = fit( ctx, verse, { w: w, h: bot - y, maxLines: Math.max( 4, n + 4 ), max: 46, min: 22, lh: 1.6, weight: 400, fam: 'lit', balance: false } );
			drawFit( ctx, v, { x: x, y: y, w: w, h: bot - y, valign: 'top', color: t.ink, hi: t.accent } );
		}
		logo( ctx, x, CH - 104, 180, t.logo, 'left', A );
		line( ctx, watermark(), { x: 1016, top: CH - 96, lh: 30, size: 22, color: C.muted, align: 'right' } );
	}
	/* 1200 × 630: title block left, text right */
	function landLiterary( type, ctx, W, H, d, o, A ) {
		var isPoem = 'poem' === type, p = o.preset || 'paper', dark = isPoem && 'paper' !== p, t = isPoem ? POEM[ POEM[ p ] ? p : 'paper' ] : null;
		var ink = isPoem ? t.ink : ( 'paper' !== p ? C.ink : LIT_INK.ink ), acc = isPoem ? t.accent : ( 'paper' !== p ? C.blue : LIT_INK.orn ), body = isPoem ? t.ink : ( 'paper' !== p ? '#3D4350' : LIT_INK.body );
		var lx = 60, lw = 480;
		var photoLeft = ! isPoem && 'paper' !== p;
		if ( isPoem ) { poemBg( ctx, W, H, H, POEM[ p ] ? p : 'paper', d, A ); } else if ( ! photoLeft ) { paperBg( ctx, W, H, LIT_INK.base ); customFrame( ctx, A, W, H ); } else {
			rect( ctx, 0, 0, W, H, '#F4F7FB' );
			photoOr( ctx, A.image, 0, 0, 440, H, d ); rect( ctx, 440, 0, 6, H, acc );
			customFrame( ctx, A, W, H );
			lx = 490; lw = 650;
		}
		if ( photoLeft ) {
			line( ctx, str( d.label ) || 'সাহিত্য', { x: lx, top: 40, lh: 36, size: 24, weight: 600, color: acc } );
			var rt = fit( ctx, d.title, { w: lw, maxLines: 2, max: 46, min: 32, lh: 1.3 } );
			var bt = drawFit( ctx, rt, { x: lx, y: 82, w: lw, h: rt.lines.length * rt.lineH, color: ink, hi: acc } );
			var ay = bt.bottom;
			if ( str( d.author ) ) { line( ctx, 'লিখেছেন ' + str( d.author ), { x: lx, top: ay, lh: 40, size: 24, fam: 'lit', color: acc, maxW: lw } ); ay += 48; }
			var me = fit( ctx, d.excerpt, { w: lw - 24, h: 520 - ay, maxLines: 6, max: 26, min: 20, lh: 1.55, weight: 400, fam: 'lit' } );
			drawFit( ctx, me, { x: lx + 24, y: ay + 4, w: lw - 24, h: 520 - ay, valign: 'top', color: body, hi: acc } );
			logo( ctx, lx, 556, 170, C.blue, 'left', A );
			return;
		}
		var cx = 300;
		line( ctx, isPoem ? ( str( d.label ) || 'কবিতা' ) : '— ' + ( str( d.label ) || 'সাহিত্য' ) + ' —', { x: cx, top: 120, lh: 36, size: 24, weight: 600, color: acc, align: 'center', maxW: 480 } );
		var r = fit( ctx, d.title, { w: 480, maxLines: 3, max: 50, min: 34, lh: 1.3 } );
		var b = drawFit( ctx, r, { x: 60, y: 164, w: 480, h: r.lines.length * r.lineH, color: ink, align: 'center', hi: acc } );
		var y = b.bottom;
		if ( str( d.author ) ) { line( ctx, d.author, { x: cx, top: y + 2, lh: 40, size: 26, fam: 'lit', color: acc, align: 'center', maxW: 480 } ); y += 44; }
		flourish( ctx, cx, y + 26, 200, acc );
		logo( ctx, cx, 540, 170, dark ? t.logo : acc, 'center', A );
		rect( ctx, 600, 70, 1.5, H - 140, hexA( /^#/.test( acc ) ? acc : '#FFFFFF', 0.4 ) );
		var txt = isPoem ? strKeepNl( d.poem ) : d.excerpt;
		var vf = fit( ctx, txt, { w: 520, h: 490, maxLines: isPoem ? 16 : 9, max: isPoem ? 32 : 28, min: 18, lh: 1.6, weight: 400, fam: 'lit', balance: ! isPoem } );
		drawFit( ctx, vf, { x: 640, y: 70, w: 520, h: 490, valign: 'middle', color: body, align: 'center', hi: acc } );
	}

	/* ================================================================== 2.0.7 নকশা
	   মতামত: লম্বা লেখাও ধরে · সাহিত্য, কবিতা, বিভাগ: আরও নকশা · নিউজ: ঢেউ।
	   Every layout measures its text into the space it has, so 1080 × 1080, 1080 × 1350 and the ad strip all fit. */
	function rfill( ctx, x, y, w, h, r, color ) { ctx.fillStyle = color; rrect( ctx, x, y, w, h, r ); ctx.fill(); }
	function catColor( d ) { return /^#[0-9a-f]{6}$/i.test( d.color || '' ) ? d.color : C.blue; }
	function deepen( hex, k ) { /* darker shade of a #rrggbb for white text */
		var n = parseInt( hex.slice( 1 ), 16 ), f = function ( v ) { return Math.max( 0, Math.round( v * ( 1 - k ) ) ); };
		return 'rgb(' + f( n >> 16 ) + ',' + f( ( n >> 8 ) & 255 ) + ',' + f( n & 255 ) + ')';
	}
	function waveFill( ctx, x0, x1, y, amp, phase, color, bottom ) {
		var k = ( x1 - x0 ) / 4, yy = function ( i ) { return y + amp * Math.sin( phase + i * Math.PI / 2 ); };
		ctx.beginPath(); ctx.moveTo( x0, yy( 0 ) );
		for ( var i = 0; i < 4; i++ ) { var xa = x0 + k * i; ctx.bezierCurveTo( xa + k / 2, yy( i ), xa + k / 2, yy( i + 1 ), xa + k, yy( i + 1 ) ); }
		ctx.lineTo( x1, bottom ); ctx.lineTo( x0, bottom ); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
	}
	/* author: photo (or initial) + name + role; returns the right edge used */
	function authorRow( ctx, d, A, x, y, size, ink, sub, ring, maxW ) {
		var tx = x;
		if ( false !== d.show_photo ) { circleImage( ctx, A.authorPhoto, x, y, size, { rings: [ [ Math.max( 3, Math.round( size / 28 ) ), ring ] ], name: d.author_name, monoSize: Math.round( size * 0.42 ) } ); tx = x + size + Math.round( size * 0.2 ); }
		var big = size >= 120, nh = big ? 56 : 44, rh = big ? 40 : 32;
		var top = y + ( size - nh - ( str( d.author_title ) ? rh : 0 ) ) / 2;
		line( ctx, d.author_name, { x: tx, top: top, lh: nh, size: big ? 42 : 32, min: 26, weight: 700, fam: 'serif', color: ink, maxW: maxW - ( tx - x ) } );
		line( ctx, d.author_title, { x: tx, top: top + nh, lh: rh, size: big ? 28 : 22, min: 20, color: sub, maxW: maxW - ( tx - x ) } );
	}
	/* two text blocks (title, quote) measured into [top, bottom]; the first gets at most `share` of the height when both
	   exist, the second takes what is left; the pair is centred vertically. pad = box padding around the second block. */
	function twoBlocks( ctx, a, b, top, bottom, o ) {
		var avail = bottom - top, gap = o.gap || 36, hasB = !! str( b ), pad = o.pad || 0, mid = o.mid || 0;
		var ra = fit( ctx, a, Object.assign( { h: hasB ? Math.round( avail * ( o.share || 0.45 ) ) : avail - mid }, o.a ) );
		var ah = ra.lines.length * ra.lineH, rb = null, bh = 0;
		if ( hasB ) {
			rb = fit( ctx, b, Object.assign( { h: Math.max( 60, avail - ah - mid - gap - 2 * pad ) }, o.b ) );
			bh = rb.lines.length * rb.lineH + 2 * pad;
		}
		var total = ah + mid + ( hasB ? gap + bh : 0 ), y0 = top + Math.max( 0, Math.round( ( avail - total ) / 2 ) );
		return { ra: ra, rb: rb, ay: y0, ah: ah, my: y0 + ah, by: y0 + ah + mid + gap, bh: bh };
	}

	/* ---------------------------------------------------------------- মতামত
	   One text (the title), which may be a whole paragraph: a headline style is tried first; when that would cut the
	   text, a smaller reading style with more lines takes over, so long opinion text is covered without an ellipsis. */
	function bigText( ctx, text, w, h, head, long ) {
		var r = fit( ctx, text, Object.assign( { w: w, h: h }, head ) );
		if ( r.truncated && long ) { r = fit( ctx, text, Object.assign( { w: w, h: h }, long ) ); }
		return r;
	}
	var OPX = {
		kagoj: { ink: LIT_INK.ink, sub: LIT_INK.orn, acc: LIT_INK.orn, hi: '#9A5B12', hiBg: 'rgba(201,162,39,.24)', logo: LIT_INK.orn, ring: LIT_INK.orn },
		potrika: { ink: C.ink, sub: C.muted, acc: '#C8102E', hi: C.blue, hiBg: 'rgba(242,193,78,.5)', logo: C.blue, ring: C.blue, box: '#EEF4FB' },
		moncho: { ink: C.ink, sub: '#BFE0FF', acc: '#FFD27A', hi: C.blue, hiBg: 'rgba(242,193,78,.55)', logo: '#FFFFFF', ring: '#FFFFFF', box: '#FFFFFF' },
		uddhriti: { ink: '#FFFFFF', sub: '#9CC8F5', acc: '#F2C14E', hi: '#F2C14E', logo: '#FFFFFF', ring: '#F2C14E' }
	};
	function opxBg( ctx, p, W, CH ) {
		if ( 'kagoj' === p ) {
			paperBg( ctx, W, CH, LIT_INK.base );
			ctx.strokeStyle = hexA( LIT_INK.orn, 0.7 ); ctx.lineWidth = 3; ctx.strokeRect( 36, 36, W - 72, CH - 72 );
			ctx.lineWidth = 1.2; ctx.strokeRect( 48, 48, W - 96, CH - 96 );
			var vs = 1200 === W ? 0.62 : 0.85;
			if ( 1200 !== W ) { vine( ctx, 60, 60, vs, hexA( LIT_INK.orn, 0.55 ), 0 ); }
			vine( ctx, W - 60, CH - 60, vs, hexA( LIT_INK.orn, 0.55 ), 2 );
		} else if ( 'potrika' === p ) {
			rect( ctx, 0, 0, W, CH, '#FFFFFF' ); rect( ctx, 0, 0, W, 14, C.blue );
		} else if ( 'moncho' === p ) {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#0A69C6' ], [ 1, '#012E5C' ] ] );
			ctx.fillStyle = 'rgba(255,255,255,.06)';
			ctx.beginPath(); ctx.arc( W - 120, 160, 300, 0, Math.PI * 2 ); ctx.fill();
			ctx.beginPath(); ctx.arc( 80, CH - 40, 240, 0, Math.PI * 2 ); ctx.fill();
		} else {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#0B1F3A' ], [ 1, '#12305A' ] ] );
			rect( ctx, 0, 0, W, 10, '#E5252A' );
		}
	}
	function opinionX( ctx, W, H, d, o, A ) {
		var p = o.preset, t = OPX[ p ], CH = H - ( o.ad ? STRIP_H : 0 ), label = str( d.label ) || 'মতামত', ct = ctaText( d, o ), r, top, bot, cw;
		opxBg( ctx, p, W, CH );
		customFrame( ctx, A, W, H );
		if ( 1200 === W ) { opinionXLand( ctx, W, H, d, o, A, t, label ); return; }
		if ( 'kagoj' === p ) {
			/* paper page: label, the text, a flourish, the byline, the logo */
			line( ctx, '— ' + label + ' —', { x: W / 2, top: 100, lh: 40, size: 28, weight: 600, color: t.acc, align: 'center', maxW: 800 } );
			var by = [ str( d.author_name ), str( d.author_title ) ].filter( Boolean ).join( ', ' );
			top = 168; bot = CH - ( by ? 262 : 210 );
			r = bigText( ctx, d.title, 820, bot - top, { maxLines: 5, max: 70, min: 46, lh: 1.32 }, { maxLines: 16, max: 56, min: 26, lh: 1.6, weight: 600, fam: 'lit' } );
			var b = drawFit( ctx, r, { x: 130, y: top, w: 820, h: bot - top, valign: 'middle', color: t.ink, align: 'center', hi: t.hi, hiBg: t.hiBg } );
			flourish( ctx, W / 2, b.bottom + 34, 260, t.acc );
			if ( by ) { line( ctx, by, { x: W / 2, top: b.bottom + 64, lh: 48, size: 32, min: 22, fam: 'lit', color: t.sub, align: 'center', maxW: 820 } ); }
			logo( ctx, W / 2, CH - 124, 190, t.logo, 'center', A );
			if ( ct ) { line( ctx, ct, { x: W / 2, top: CH - 76, lh: 32, size: 22, color: hexA( LIT_INK.orn, 0.85 ), align: 'center', maxW: 800 } ); }
			return;
		}
		if ( 'potrika' === p ) {
			/* newspaper: masthead rule, the text in a tinted column with a blue bar, author underneath */
			line( ctx, label, { x: 64, top: 46, lh: 60, size: 46, min: 32, weight: 700, fam: 'serif', color: t.acc, maxW: 600 } );
			logo( ctx, 1016, 58, 200, t.logo, 'right', A );
			rect( ctx, 64, 122, 952, 3, C.ink ); rect( ctx, 64, 130, 952, 1, C.ink );
			/* the tinted column hugs the text and sits in the middle of the space */
			var bx = 64, at = 170, ab = CH - 244;
			r = bigText( ctx, d.title, 852, ab - at - 96, { maxLines: 6, max: 76, min: 44, lh: 1.32 }, { maxLines: 16, max: 56, min: 26, lh: 1.55, weight: 600, fam: 'sans' } );
			var ph = Math.max( 300, r.lines.length * r.lineH + 96 ), bt = at + Math.round( ( ab - at - ph ) / 2 );
			rect( ctx, bx, bt, 952, ph, t.box ); rect( ctx, bx, bt, 12, ph, C.blue );
			line( ctx, '“', { x: 996, top: bt - 4, lh: 150, size: 150, weight: 700, fam: 'georgia', color: hexA( C.blue, 0.18 ), align: 'right' } );
			drawFit( ctx, r, { x: bx + 56, y: bt + 48, w: 852, h: ph - 96, valign: 'middle', color: t.ink, hi: t.hi, hiBg: t.hiBg } );
			cw = ct ? 280 : 0;
			authorRow( ctx, d, A, 64, CH - 196, 120, t.ink, t.sub, t.ring, 952 - cw );
			if ( ! cta( ctx, ct, 1016, CH - 162, { h: 50, size: 23, align: 'right', fill: C.blue, color: C.white, maxW: 300 } ) ) {
				line( ctx, watermark(), { x: 1016, top: CH - 152, lh: 30, size: 24, color: C.muted, align: 'right' } );
			}
			rect( ctx, 0, CH - 14, W, 14, C.blue );
			return;
		}
		if ( 'moncho' === p ) {
			/* blue stage: author on top, the text on a white card with a red quote badge */
			authorRow( ctx, d, A, 64, 64, 150, '#FFFFFF', t.sub, t.ring, 680 );
			line( ctx, label, { x: 1016, top: 70, lh: 40, size: 30, weight: 700, color: t.acc, align: 'right', maxW: 260 } );
			rect( ctx, 1016 - 60, 116, 60, 5, t.acc );
			/* the white card hugs the text and sits in the middle of the stage */
			var at2 = 280, ab2 = CH - 150;
			r = bigText( ctx, d.title, 864, ab2 - at2 - 110, { maxLines: 6, max: 76, min: 44, lh: 1.32 }, { maxLines: 16, max: 56, min: 26, lh: 1.55, weight: 600, fam: 'sans' } );
			var kh = Math.max( 320, r.lines.length * r.lineH + 110 ), ky = at2 + Math.round( ( ab2 - at2 - kh ) / 2 );
			ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10; rfill( ctx, 64, ky, 952, kh, 28, t.box ); ctx.restore();
			ctx.fillStyle = '#E5252A'; ctx.beginPath(); ctx.arc( 128, ky, 38, 0, Math.PI * 2 ); ctx.fill();
			line( ctx, '“', { x: 128, top: ky - 28, lh: 96, size: 96, weight: 700, fam: 'georgia', color: '#FFFFFF', align: 'center' } );
			drawFit( ctx, r, { x: 108, y: ky + 60, w: 864, h: kh - 110, valign: 'middle', color: t.ink, hi: t.hi, hiBg: t.hiBg } );
			logo( ctx, 64, CH - 96, 200, t.logo, 'left', A );
			if ( ! cta( ctx, ct, 1016, CH - 104, { h: 52, size: 24, align: 'right', fill: C.white, color: C.blue900, shadow: true, maxW: 520 } ) ) {
				line( ctx, watermark(), { x: 1016, top: CH - 92, lh: 30, size: 24, color: 'rgba(255,255,255,.75)', align: 'right' } );
			}
			return;
		}
		/* uddhriti: dark page, a big quote mark, the text as the hero, author at the foot */
		line( ctx, label, { x: 64, top: 70, lh: 40, size: 30, weight: 600, color: t.sub, maxW: 600 } );
		logo( ctx, 1016, 72, 200, t.logo, 'right', A );
		line( ctx, '“', { x: 46, top: 112, lh: 230, size: 260, weight: 700, fam: 'georgia', color: hexA( t.acc, 0.9 ) } );
		top = 330; bot = CH - 250;
		r = bigText( ctx, d.title, 952, bot - top, { maxLines: 6, max: 80, min: 46, lh: 1.34 }, { maxLines: 16, max: 56, min: 26, lh: 1.55, weight: 600, fam: 'sans' } );
		var ub = drawFit( ctx, r, { x: 64, y: top, w: 952, h: bot - top, valign: 'middle', color: t.ink, hi: t.hi } );
		rect( ctx, 64, ub.bottom + 24, 120, 6, t.acc );
		rect( ctx, 64, CH - 220, 952, 1, 'rgba(255,255,255,.2)' );
		cw = ct ? 300 : 0;
		authorRow( ctx, d, A, 64, CH - 190, 120, t.ink, t.sub, t.ring, 952 - cw );
		if ( ! cta( ctx, ct, 1016, CH - 156, { h: 50, size: 23, align: 'right', fill: C.white, color: C.blue900, maxW: 300 } ) ) {
			line( ctx, watermark(), { x: 1016, top: CH - 146, lh: 30, size: 24, color: 'rgba(255,255,255,.72)', align: 'right' } );
		}
	}
	/* 1200 × 630: the text on the right, label + author + logo on the left */
	function opinionXLand( ctx, W, H, d, o, A, t, label ) {
		var p = o.preset, light = !! t.light || 'kagoj' === p || 'potrika' === p, ink = 'moncho' === p ? C.ink : t.ink;
		var lx = 64, lw = 380, bx = 480, by = 70, bw = 656, bh = H - 140;
		line( ctx, label, { x: lx, top: 64, lh: 40, size: 30, weight: 700, color: t.acc, maxW: lw } );
		rect( ctx, lx, 112, 60, 5, t.acc );
		authorRow( ctx, d, A, lx, 250, 110, light ? t.ink : '#FFFFFF', t.sub, t.ring, lw );
		logo( ctx, lx, H - 100, 170, t.logo, 'left', A );
		if ( t.box ) {
			if ( 'moncho' === p ) { rfill( ctx, bx, by, bw, bh, 24, t.box ); } else { rect( ctx, bx, by, bw, bh, t.box ); rect( ctx, bx, by, 8, bh, C.blue ); }
		} else { rect( ctx, bx - 30, by, 2, bh, hexA( light ? t.acc : '#FFFFFF', 0.35 ) ); }
		line( ctx, '“', { x: bx + 24, top: by - 10, lh: 110, size: 110, weight: 700, fam: 'georgia', color: hexA( 'uddhriti' === p ? t.acc : C.blue, 'uddhriti' === p ? 0.9 : 0.22 ) } );
		var r = bigText( ctx, d.title, bw - 90, bh - 100, { maxLines: 5, max: 50, min: 34, lh: 1.32 },
			{ maxLines: 11, max: 32, min: 20, lh: 1.55, weight: 600, fam: 'kagoj' === p ? 'lit' : 'sans' } );
		drawFit( ctx, r, { x: bx + 46, y: by + 64, w: bw - 90, h: bh - 100, valign: 'middle', color: ink, hi: t.hi, hiBg: t.hiBg } );
	}

	/* ---------------------------------------------------------------- মতামত · 2.8.11 (r60): four more designs */
	var OPY = {
		kolam: { ink: '#2E2618', sub: '#8C6A2E', acc: '#B4532A', hi: '#B4532A', hiBg: 'rgba(180,83,42,.14)', logo: '#8C6A2E', ring: '#B4532A', light: true },
		lalrekha: { ink: '#111827', sub: '#6B7280', acc: '#C8102E', hi: '#C8102E', logo: '#C8102E', ring: '#C8102E', light: true, box: '#FFF5F5' },
		shobuj: { ink: '#F5EBD7', sub: '#C9B98F', acc: '#D9B55B', hi: '#E9CD7A', logo: '#D9B55B', ring: '#D9B55B' },
		chhobi: { ink: '#FFFFFF', sub: '#BFD7F2', acc: '#FFC20E', hi: '#FFC20E', logo: '#FFFFFF', ring: '#FFC20E' }
	};
	function opinionY( ctx, W, H, d, o, A ) {
		var p = o.preset, t = OPY[ p ], CH = H - ( o.ad ? STRIP_H : 0 ), label = str( d.label ) || 'মতামত', ct = ctaText( d, o ), r, b;
		var name = str( d.author_name ), role = str( d.author_title ), hasPh = false !== d.show_photo && !! A.authorPhoto;
		if ( 'kolam' === p ) {
			paperBg( ctx, W, CH, '#FBF4E6' );
		} else if ( 'lalrekha' === p ) {
			rect( ctx, 0, 0, W, CH, '#FFFFFF' );
		} else if ( 'shobuj' === p ) {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#12382A' ], [ 1, '#071A12' ] ] );
		} else {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#0A3A73' ], [ 1, '#03152E' ] ] );
		}
		customFrame( ctx, A, W, H );
		if ( 1200 === W ) { opinionXLand( ctx, W, H, d, o, A, t, label ); return; }
		if ( 'kolam' === p ) {
			/* কলামের পাতা: the writer's round photo at the top, label as a ribbon, the text with a drop rule, the pen line */
			var D = hasPh ? 220 : 0, y0 = 70;
			logo( ctx, 64, y0, 170, t.logo, 'left', A );
			line( ctx, label, { x: W - 64, top: y0 + 4, lh: 44, size: 32, weight: 700, color: t.acc, align: 'right', maxW: 420 } );
			rect( ctx, 64, y0 + 76, W - 128, 2, hexA( t.sub, 0.5 ) );
			var ay = y0 + 110;
			if ( D ) { circleImage( ctx, A.authorPhoto, W / 2 - D / 2, ay, D, { rings: [ [ 6, '#FFFFFF' ], [ 10, t.acc ] ], name: name, monoSize: 90 } ); }
			var ny = ay + D + ( D ? 24 : 0 );
			if ( name ) { line( ctx, name, { x: W / 2, top: ny, lh: 56, size: 42, min: 26, weight: 700, fam: 'serif', color: t.ink, align: 'center', maxW: W - 160 } ); ny += 56; }
			if ( role ) { line( ctx, role, { x: W / 2, top: ny, lh: 40, size: 28, min: 20, color: t.sub, align: 'center', maxW: W - 160 } ); ny += 40; }
			var top = ny + 40, bot = CH - ( ct ? 170 : 120 );
			r = bigText( ctx, d.title, 880, bot - top, { maxLines: 6, max: 66, min: 42, lh: 1.34 }, { maxLines: 16, max: 50, min: 24, lh: 1.6, weight: 600, fam: 'lit' } );
			b = drawFit( ctx, r, { x: 100, y: top, w: 880, h: bot - top, valign: 'middle', color: t.ink, align: 'center', hi: t.hi, hiBg: t.hiBg } );
			flourish( ctx, W / 2, Math.min( b.bottom + 34, CH - 100 ), 220, t.acc );
			if ( ! cta( ctx, ct, W / 2, CH - 120, { h: 50, size: 23, align: 'center', fill: t.acc, color: '#FFFFFF', maxW: 700 } ) ) {
				line( ctx, watermark(), { x: W / 2, top: CH - 70, lh: 30, size: 22, color: t.sub, align: 'center' } );
			}
			return;
		}
		if ( 'lalrekha' === p ) {
			/* লাল রেখা: a red label column on the left edge, large serif text, the author at the foot with a red rule */
			rect( ctx, 0, 0, 120, CH, t.acc );
			ctx.save(); ctx.translate( 60, CH / 2 ); ctx.rotate( -Math.PI / 2 );
			line( ctx, label, { x: 0, top: -38, lh: 76, size: 58, min: 26, weight: 700, fam: 'serif', color: '#FFFFFF', align: 'center', maxW: CH - 200 } );
			ctx.restore();
			logo( ctx, W - 64, 60, 180, t.logo, 'right', A );
			line( ctx, '“', { x: 170, top: 90, lh: 200, size: 240, weight: 700, fam: 'georgia', color: hexA( t.acc, 0.22 ) } );
			var tt = 250, tb = CH - ( ct ? 300 : 250 );
			r = bigText( ctx, d.title, W - 240, tb - tt, { maxLines: 7, max: 74, min: 44, lh: 1.3 }, { maxLines: 16, max: 54, min: 24, lh: 1.55, weight: 600, fam: 'serif' } );
			drawFit( ctx, r, { x: 176, y: tt, w: W - 240, h: tb - tt, valign: 'middle', color: t.ink, hi: t.hi } );
			rect( ctx, 176, CH - ( ct ? 260 : 210 ), W - 240, 4, t.acc );
			authorRow( ctx, d, A, 176, CH - ( ct ? 230 : 180 ), 120, t.ink, t.sub, t.ring, W - 240 );
			if ( ! cta( ctx, ct, W - 64, CH - 84, { h: 50, size: 23, align: 'right', fill: t.acc, color: '#FFFFFF', maxW: 520 } ) ) {
				line( ctx, watermark(), { x: W - 64, top: CH - 60, lh: 30, size: 22, color: t.sub, align: 'right' } );
			}
			return;
		}
		if ( 'shobuj' === p ) {
			/* সবুজ-সোনালি: a gold double frame, centred text, the author's photo and name at the foot */
			ctx.strokeStyle = t.acc; ctx.lineWidth = 3; ctx.strokeRect( 40, 40, W - 80, CH - 80 ); ctx.lineWidth = 1; ctx.strokeRect( 54, 54, W - 108, CH - 108 );
			logo( ctx, W / 2, 96, 190, t.logo, 'center', A );
			line( ctx, '— ' + label + ' —', { x: W / 2, top: 190, lh: 40, size: 30, weight: 600, color: t.acc, align: 'center', maxW: 700 } );
			var top2 = 260, bot2 = CH - ( ct ? 380 : 330 );
			r = bigText( ctx, d.title, 860, bot2 - top2, { maxLines: 6, max: 72, min: 44, lh: 1.32 }, { maxLines: 16, max: 52, min: 24, lh: 1.58, weight: 600, fam: 'serif' } );
			b = drawFit( ctx, r, { x: 110, y: top2, w: 860, h: bot2 - top2, valign: 'middle', color: t.ink, align: 'center', hi: t.hi } );
			rect( ctx, W / 2 - 60, b.bottom + 30, 120, 4, t.acc );
			var Dd = hasPh ? 110 : 0, fy = CH - ( ct ? 340 : 290 ) + ( hasPh ? 0 : 60 );
			if ( Dd ) { circleImage( ctx, A.authorPhoto, W / 2 - Dd / 2, fy, Dd, { rings: [ [ 5, t.acc ] ], name: name, monoSize: 50 } ); }
			if ( name ) { line( ctx, name, { x: W / 2, top: fy + Dd + 12, lh: 50, size: 38, min: 24, weight: 700, fam: 'serif', color: '#E9CD7A', align: 'center', maxW: 800 } ); }
			if ( role ) { line( ctx, role, { x: W / 2, top: fy + Dd + 62, lh: 36, size: 26, min: 18, color: t.sub, align: 'center', maxW: 800 } ); }
			if ( ct ) { cta( ctx, ct, W / 2, CH - 130, { h: 50, size: 23, align: 'center', fill: t.acc, color: '#1A1305', maxW: 700 } ); }
			return;
		}
		/* ছবিতে লেখক: the writer's photo fills the top and melts into navy; the text below; name on a yellow tab */
		var ph = Math.round( CH * 0.44 );
		if ( hasPh ) {
			cover( ctx, A.authorPhoto, 0, 0, W, ph, d.author_focus, 1 );
		} else {
			shade( ctx, 0, 0, W, ph, [ [ 0, '#0A69C6' ], [ 1, '#0A3A73' ] ] );
			line( ctx, firstGrapheme( name ) || '“', { x: W / 2, top: ph * 0.18, lh: ph * 0.6, size: Math.round( ph * 0.55 ), weight: 700, fam: 'serif', color: 'rgba(255,255,255,.18)', align: 'center' } );
		}
		ctx.fillStyle = cssLinear( ctx, 180, 0, ph * 0.45, W, ph * 0.55 + 2, [ [ 0, 'rgba(10,58,115,0)' ], [ 1, '#0A3A73' ] ] ); ctx.fillRect( 0, ph * 0.45, W, ph * 0.55 + 2 );
		logo( ctx, 64, 56, 170, '#FFFFFF', 'left', A );
		ukPill( ctx, label, W - 64, 50, 'right', { fill: t.acc, color: '#1B1400' } );
		var ny2 = ph - 110;
		if ( name ) { line( ctx, name, { x: 64, top: ny2, lh: 64, size: 50, min: 28, weight: 700, fam: 'serif', color: '#FFFFFF', maxW: W - 128 } ); }
		if ( role ) { line( ctx, role, { x: 64, top: ny2 + 64, lh: 40, size: 28, min: 20, color: t.acc, maxW: W - 128 } ); }
		var top3 = ph + 60, bot3 = CH - ( ct ? 160 : 110 );
		rect( ctx, 64, top3 - 20, 8, bot3 - top3 + 10, t.acc );
		r = bigText( ctx, d.title, W - 180, bot3 - top3, { maxLines: 6, max: 66, min: 40, lh: 1.32 }, { maxLines: 16, max: 50, min: 24, lh: 1.55, weight: 600, fam: 'sans' } );
		drawFit( ctx, r, { x: 100, y: top3, w: W - 180, h: bot3 - top3, valign: 'middle', color: t.ink, hi: t.hi } );
		if ( ! cta( ctx, ct, W - 64, CH - 110, { h: 50, size: 23, align: 'right', fill: '#FFFFFF', color: '#0A3A73', maxW: 600 } ) ) {
			line( ctx, watermark(), { x: W - 64, top: CH - 64, lh: 30, size: 22, color: t.sub, align: 'right' } );
		}
	}

	/* ---------------------------------------------------------------- সাহিত্য */
	var LITX = {
		diary: { ink: '#1F2A3A', acc: '#C0392B', sub: '#2C5A8C', body: '#2B2B2B', logo: C.blue },
		split: { ink: LIT_INK.ink, acc: LIT_INK.orn, sub: LIT_INK.orn, body: LIT_INK.body, logo: LIT_INK.orn },
		kalo: { ink: '#F3E9D2', acc: '#C9A24A', sub: '#C9A24A', body: '#E6DCC4', logo: '#C9A24A' }
	};
	function litXBg( ctx, p, W, CH ) {
		if ( 'diary' === p ) {
			rect( ctx, 0, 0, W, CH, '#FFFDF6' );
			for ( var y = 150; y < CH - 30; y += 54 ) { rect( ctx, 0, y, W, 2, 'rgba(70,130,200,.20)' ); }
			rect( ctx, 1200 === W ? 92 : 112, 0, 3, CH, 'rgba(220,60,60,.45)' );
			for ( var hy = 120; hy < CH; hy += 170 ) { ctx.fillStyle = 'rgba(0,0,0,.07)'; ctx.beginPath(); ctx.arc( 44, hy, 14, 0, Math.PI * 2 ); ctx.fill(); }
		} else if ( 'kalo' === p ) {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#183326' ], [ 1, '#0D1C15' ] ] );
			var g = '#C9A24A';
			ctx.strokeStyle = g; ctx.lineWidth = 4; ctx.strokeRect( 36, 36, W - 72, CH - 72 );
			ctx.lineWidth = 1.5; ctx.strokeRect( 50, 50, W - 100, CH - 100 );
			[ [ 36, 36 ], [ W - 36, 36 ], [ 36, CH - 36 ], [ W - 36, CH - 36 ] ].forEach( function ( c ) { ctx.save(); ctx.translate( c[ 0 ], c[ 1 ] ); ctx.rotate( Math.PI / 4 ); ctx.fillStyle = g; ctx.fillRect( -12, -12, 24, 24 ); ctx.restore(); } );
		} else {
			paperBg( ctx, W, CH, LIT_INK.base );
		}
	}
	function literatureX( ctx, W, H, d, o, A ) {
		var p = o.preset, t = LITX[ p ], CH = H - ( o.ad ? STRIP_H : 0 ), label = str( d.label ) || 'সাহিত্য', au = str( d.author ), L, x, w, top;
		litXBg( ctx, p, W, CH );
		if ( 'split' === p ) {
			var pw = 1200 === W ? 470 : 430;
			photoOr( ctx, A.image, 0, 0, pw, CH, d ); rect( ctx, pw, 0, 6, CH, t.acc );
		}
		customFrame( ctx, A, W, H );
		var land = 1200 === W;
		if ( 'diary' === p ) {
			x = land ? 130 : 150; w = ( land ? 1136 : 1016 ) - x;
			if ( A.image ) {
				var pw2 = land ? 300 : 330, px = ( land ? 1136 : 1016 ) - pw2, py = land ? 60 : 70;
				ctx.save(); ctx.translate( px + pw2 / 2, py + pw2 / 2 ); ctx.rotate( -0.05 ); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
				rect( ctx, -pw2 / 2, -pw2 / 2, pw2, pw2 + 46, '#FFFFFF' ); ctx.shadowColor = 'transparent';
				cover( ctx, A.image, -pw2 / 2 + 16, -pw2 / 2 + 16, pw2 - 32, pw2 - 32, d.focus, d.zoom ); ctx.restore();
				w = px - 40 - x;
			}
			line( ctx, label, { x: x, top: land ? 40 : 76, lh: 40, size: 28, weight: 600, color: t.acc, maxW: w } );
			var rt = fit( ctx, d.title, { w: w, maxLines: 3, max: land ? 52 : 72, min: 36, lh: 1.3 } );
			var bt = drawFit( ctx, rt, { x: x, y: land ? 86 : 124, w: w, h: rt.lines.length * rt.lineH, color: t.ink, hi: t.acc } );
			top = bt.bottom + 6;
			if ( au ) { line( ctx, 'লিখেছেন ' + au, { x: x, top: top, lh: 44, size: 28, min: 22, fam: 'lit', color: t.sub, maxW: w } ); top += 54; }
			top = Math.max( top + 10, A.image ? ( land ? 440 : 470 ) : 0 );
			var ew = ( land ? 1136 : 1016 ) - x, eb = CH - ( land ? 70 : 120 );
			if ( str( d.excerpt ) && eb - top > 50 ) {
				var re = fit( ctx, d.excerpt, { w: ew, h: eb - top, maxLines: 16, max: land ? 30 : 46, min: 20, lh: 1.6, weight: 400, fam: 'lit' } );
				drawFit( ctx, re, { x: x, y: top, w: ew, h: eb - top, valign: 'top', color: t.body, hi: t.acc } );
			}
			logo( ctx, land ? 1136 : 1016, CH - ( land ? 56 : 88 ), land ? 160 : 180, t.logo, 'right', A );
			return;
		}
		if ( 'split' === p ) {
			x = ( land ? 470 : 430 ) + 50; w = ( land ? 1136 : 1016 ) - x;
			line( ctx, label, { x: x, top: land ? 44 : 90, lh: 40, size: 26, weight: 600, color: t.acc, maxW: w } );
			L = twoBlocks( ctx, d.title, d.excerpt, land ? 90 : 140, CH - ( land ? 90 : 140 ), { share: 0.4, gap: 24, mid: au ? 56 + 24 : 24,
				a: { w: w, maxLines: 4, max: land ? 46 : 64, min: 32, lh: 1.3 }, b: { w: w, maxLines: 16, max: land ? 28 : 40, min: 20, lh: 1.6, weight: 400, fam: 'lit' } } );
			drawFit( ctx, L.ra, { x: x, y: L.ay, w: w, h: L.ah, color: t.ink, hi: t.acc } );
			var my = L.my + 4;
			if ( au ) { line( ctx, au, { x: x, top: my, lh: 44, size: 28, min: 22, fam: 'lit', color: t.sub, maxW: w } ); my += 52; }
			rect( ctx, x, my + 8, 80, 3, t.acc );
			if ( L.rb ) { drawFit( ctx, L.rb, { x: x, y: L.by, w: w, h: L.bh, color: t.body, hi: t.acc } ); }
			logo( ctx, x, CH - ( land ? 60 : 96 ), land ? 160 : 180, t.logo, 'left', A );
			return;
		}
		/* kalo: book cover */
		var cx = land ? 330 : W / 2, cwid = land ? 500 : 820;
		top = land ? 70 : 110;
		if ( A.image ) {
			var md = land ? 170 : 260;
			circleImage( ctx, A.image, cx - md / 2, top, md, { rings: [ [ 6, t.acc ], [ 12, '#0D1C15' ], [ 15, hexA( t.acc, 0.6 ) ] ], focus: d.focus, zoom: d.zoom } );
			top += md + ( land ? 30 : 46 );
		} else if ( ! land ) { top = Math.round( CH * 0.15 ); }
		line( ctx, '— ' + label + ' —', { x: cx, top: top, lh: 40, size: land ? 24 : 28, weight: 600, color: t.acc, align: 'center', maxW: cwid } );
		top += land ? 42 : 52;
		if ( land ) {
			var r1 = fit( ctx, d.title, { w: cwid, maxLines: 3, max: 46, min: 30, lh: 1.3 } );
			var b1 = drawFit( ctx, r1, { x: cx - cwid / 2, y: top, w: cwid, h: r1.lines.length * r1.lineH, color: t.ink, align: 'center', hi: t.acc } );
			if ( au ) { line( ctx, au, { x: cx, top: b1.bottom + 2, lh: 40, size: 26, fam: 'lit', color: t.sub, align: 'center', maxW: cwid } ); }
			logo( ctx, cx, H - 92, 160, t.logo, 'center', A );
			rect( ctx, 640, 80, 1.5, H - 160, hexA( t.acc, 0.5 ) );
			var r2 = fit( ctx, d.excerpt, { w: 470, h: 470, maxLines: 10, max: 28, min: 18, lh: 1.6, weight: 400, fam: 'lit' } );
			drawFit( ctx, r2, { x: 680, y: 80, w: 470, h: 470, valign: 'middle', color: t.body, align: 'center', hi: t.acc } );
			return;
		}
		L = twoBlocks( ctx, d.title, d.excerpt, top, CH - 160, { share: 0.4, gap: 10, mid: ( au ? 54 : 0 ) + 60,
			a: { w: cwid, maxLines: 3, max: 70, min: 40, lh: 1.3 }, b: { w: 780, maxLines: 14, max: 44, min: 22, lh: 1.6, weight: 400, fam: 'lit' } } );
		drawFit( ctx, L.ra, { x: cx - cwid / 2, y: L.ay, w: cwid, h: L.ah, color: t.ink, align: 'center', hi: t.acc } );
		var ky = L.my;
		if ( au ) { line( ctx, au, { x: cx, top: ky + 2, lh: 48, size: 30, min: 22, fam: 'lit', color: t.sub, align: 'center', maxW: cwid } ); ky += 54; }
		flourish( ctx, cx, ky + 30, 260, t.acc );
		if ( L.rb ) { drawFit( ctx, L.rb, { x: cx - 390, y: L.by, w: 780, h: L.bh, color: t.body, align: 'center', hi: t.acc } ); }
		logo( ctx, cx, CH - 124, 190, t.logo, 'center', A );
	}

	/* ---------------------------------------------------------------- বিভাগ (category colour from the term) */
	function categoryX( ctx, W, H, d, o, A ) {
		var p = o.preset, CH = H - ( o.ad ? STRIP_H : 0 ), col = catColor( d ), dk = lum( col ) > 0.55 ? deepen( col, 0.45 ) : col, cat = str( d.category ) || 'বিভাগ', land = 1200 === W, r, b;
		if ( 'rongpata' === p ) {
			var ph = land ? H : CH - ( CH > 1100 ? 560 : 470 ), pw = land ? 560 : W;
			rect( ctx, 0, 0, W, H, dk );
			photoOr( ctx, A.image, 0, 0, pw, ph, d );
			if ( ! land ) { rect( ctx, 0, ph, W, 10, deepen( col, 0.25 ) ); }
			customFrame( ctx, A, W, H );
			var tx = land ? 610 : 64, tw = land ? 526 : 952, ty = land ? 60 : ph + 46;
			rect( ctx, tx, ty + 12, 18, 18, '#FFFFFF' );
			line( ctx, cat, { x: tx + 32, top: ty, lh: 44, size: land ? 30 : 34, weight: 700, fam: 'serif', color: '#FFFFFF', maxW: tw - 32 } );
			var tb = land ? H - 100 : CH - 104;
			r = fit( ctx, d.title, { w: tw, h: tb - ty - 80, maxLines: land ? 6 : 4, max: land ? 46 : 62, min: 34, lh: 1.32 } );
			drawFit( ctx, r, { x: tx, y: ty + 64, w: tw, h: tb - ty - 80, valign: 'middle', color: '#FFFFFF' } );
			rect( ctx, tx, tb, tw, 1, 'rgba(255,255,255,.35)' );
			logo( ctx, tx + tw, tb + 26, land ? 160 : 190, '#FFFFFF', 'right', A );
			if ( ! cta( ctx, ctaText( d, o ), tx, tb + 18, { h: 48, size: 22, fill: '#FFFFFF', color: dk, maxW: tw - 220 } ) ) {
				line( ctx, watermark(), { x: tx, top: tb + 28, lh: 30, size: 22, color: 'rgba(255,255,255,.8)' } );
			}
			return;
		}
		if ( 'kona' === p ) {
			rect( ctx, 0, 0, W, H, '#0B1F3A' );
			photoOr( ctx, A.image, 0, 0, W, CH, d );
			shade( ctx, 0, 0, W, CH, [ [ 0, 'rgba(8,20,36,.25)' ], [ 0.35, 'rgba(8,20,36,0)' ], [ 0.55, 'rgba(8,20,36,.45)' ], [ 1, 'rgba(8,20,36,.95)' ] ] );
			rect( ctx, 0, 0, land ? 14 : 18, CH, col );
			customFrame( ctx, A, W, H );
			ctx.font = fontStr( 700, land ? 30 : 38, 'serif' );
			var cwid = Math.min( land ? 600 : 800, Math.round( width( ctx, cat ) ) + 64 );
			rect( ctx, land ? 14 : 18, land ? 48 : 64, cwid, land ? 64 : 80, dk );
			line( ctx, cat, { x: ( land ? 14 : 18 ) + 32, top: land ? 52 : 70, lh: land ? 56 : 68, size: land ? 30 : 38, weight: 700, fam: 'serif', color: '#FFFFFF', maxW: cwid - 64 } );
			logo( ctx, W - 64, land ? 60 : 82, land ? 160 : 190, '#FFFFFF', 'right', A );
			var bx = land ? 60 : 64, bw = land ? 1080 : 952;
			r = fit( ctx, d.title, { w: bw, maxLines: land ? 3 : 4, max: land ? 50 : 66, min: 36, lh: 1.32 } );
			b = drawFit( ctx, r, { x: bx, w: bw, bottom: CH - ( land ? 96 : 130 ), color: '#FFFFFF' } );
			rect( ctx, bx, CH - ( land ? 70 : 96 ), 140, 8, col );
			if ( ! cta( ctx, ctaText( d, o ), W - 64, CH - ( land ? 84 : 112 ), { h: 50, size: 22, align: 'right', fill: '#FFFFFF', color: C.blue900, maxW: 500 } ) ) {
				line( ctx, watermark(), { x: W - 64, top: CH - ( land ? 78 : 104 ), lh: 30, size: 22, color: 'rgba(255,255,255,.75)', align: 'right' } );
			}
			return;
		}
		/* chhapa: white page, photo inset, colour accents */
		rect( ctx, 0, 0, W, H, '#FFFFFF' );
		var ix = land ? 40 : 40, iy = 40, iw = land ? 560 : W - 80, ih = land ? H - 80 : Math.round( CH * ( CH > 1100 ? 0.54 : 0.5 ) );
		ctx.save(); rrect( ctx, ix, iy, iw, ih, 22 ); ctx.clip(); photoOr( ctx, A.image, ix, iy, iw, ih, d ); ctx.restore();
		rect( ctx, 0, CH - 16, W, 16, col );
		customFrame( ctx, A, W, H );
		var cx0 = land ? 640 : 64, cw0 = land ? 496 : 952, cy0 = land ? 60 : iy + ih + 40;
		var pwid = pill( ctx, cat, cx0, cy0, { fill: col, color: lum( col ) > 0.6 ? C.ink : '#FFFFFF', size: land ? 24 : 28, h: land ? 48 : 56 } );
		var tb2 = CH - ( land ? 90 : 110 );
		r = fit( ctx, d.title, { w: cw0, h: tb2 - cy0 - 90, maxLines: land ? 6 : 4, max: land ? 44 : 60, min: 32, lh: 1.32 } );
		drawFit( ctx, r, { x: cx0, y: cy0 + ( land ? 70 : 84 ), w: cw0, h: tb2 - cy0 - 100, valign: 'middle', color: C.ink } );
		logo( ctx, cx0 + cw0, tb2 + 20, land ? 160 : 180, dk, 'right', A );
		if ( ! cta( ctx, ctaText( d, o ), cx0, tb2 + 12, { h: 48, size: 22, fill: dk, color: '#FFFFFF', maxW: cw0 - 220 } ) ) {
			line( ctx, watermark(), { x: cx0, top: tb2 + 22, lh: 30, size: 22, color: C.muted } );
		}
		void pwid;
	}

	/* ---------------------------------------------------------------- নিউজ: ঢেউ (photo on top, the waves are the footer)
	   2.4.1: the waves are the brand colours (logo blue → night blue, red rule) instead of green, so every wave card reads
	   as Meeha at a glance. Colours come from স্টুডিও সেটিংস › ব্র্যান্ডের রং (MeehaCardsConfig.brand), else the theme tokens. */
	function hexOk( v ) { return /^#[0-9a-f]{6}$/i.test( v || '' ); }
	function mixHex( a, b, k ) { /* k of b mixed into a, both #rrggbb */
		var x = parseInt( a.slice( 1 ), 16 ), y = parseInt( b.slice( 1 ), 16 ), m = function ( sh ) { var u = ( x >> sh ) & 255, v = ( y >> sh ) & 255; return Math.round( u + ( v - u ) * k ); };
		return '#' + ( ( 1 << 24 ) + ( m( 16 ) << 16 ) + ( m( 8 ) << 8 ) + m( 0 ) ).toString( 16 ).slice( 1 );
	}
	function brand() {
		var b = TONE && TONE.P ? { primary: TONE.P.b, deep: TONE.P.a, accent: ( cfg().brand || {} ).accent } : cfg().brand || {}, p = hexOk( b.primary ) ? b.primary : C.blue, a = hexOk( b.accent ) ? b.accent : C.red;
		var deep = hexOk( b.deep ) ? b.deep : ( p.toUpperCase() === C.blue ? C.blue900 : mixHex( p, '#000000', 0.62 ) );
		return { primary: p, accent: a, light: mixHex( p, '#FFFFFF', 0.32 ), deep: deep };
	}
	function newsWave( ctx, W, H, d, o, A, breaking ) {
		var CH = H - ( o.ad ? STRIP_H : 0 ), foot = CH > 1100 ? 500 : 440, ph = CH - foot, cat = str( d.category || d.kicker ), ct = ctaText( d, o ), B = brand();
		rect( ctx, 0, 0, W, H, B.deep );
		photoOr( ctx, A.image, 0, 0, W, ph + 40, d );
		waveFill( ctx, 0, W, ph - 18, 22, 0.6, B.light, CH );
		waveFill( ctx, 0, W, ph + 22, 20, 2.4, B.primary, CH );
		waveFill( ctx, 0, W, ph + 62, 18, 4.1, B.deep, CH );
		rect( ctx, 0, CH - 12, W, 12, B.accent );
		customFrame( ctx, A, W, H );
		if ( breaking ) {
			rect( ctx, 0, 0, W, 64, B.accent );
			ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( 46, 32, 9, 0, Math.PI * 2 ); ctx.fill();
			ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc( 46, 32, 16, 0, Math.PI * 2 ); ctx.stroke();
			line( ctx, 'ব্রেকিং নিউজ', { x: 76, top: 10, lh: 44, size: 30, weight: 600, color: '#FFFFFF' } );
			logo( ctx, 1016, 14, 180, '#FFFFFF', 'right', A );
		} else {
			logo( ctx, 1016, 48, 200, '#FFFFFF', 'right', A );
		}
		var y0 = ph + 96, pw = 0;
		if ( cat ) { pw = pill( ctx, cat, 64, y0, { fill: B.accent, color: '#FFFFFF', size: 26, h: 50 } ); }
		cta( ctx, ct, 1016, y0, { h: 50, size: 23, align: 'right', fill: '#FFFFFF', color: B.deep, maxW: 952 - ( pw ? pw + 24 : 0 ) } );
		var tTop = y0 + 70, tBot = CH - 96;
		var r = fit( ctx, d.title, { w: 952, h: tBot - tTop, maxLines: 4, max: 60, min: 38, lh: 1.34 } );
		drawFit( ctx, r, { x: 64, y: tTop, w: 952, h: tBot - tTop, valign: 'middle', color: '#FFFFFF' } );
		line( ctx, str( d.date ), { x: 64, top: CH - 74, lh: 40, size: 26, color: 'rgba(255,255,255,.82)', maxW: 600 } );
		line( ctx, watermark(), { x: 1016, top: CH - 72, lh: 36, size: 24, color: 'rgba(255,255,255,.72)', align: 'right' } );
	}

	/* ================================================================== 2.4.4 · নীল সংকলন (round 25)
	   Deep navy / royal-blue blocks, white headlines and ONE warm accent (amber) for the **marked** words, tags and
	   quote marks; red only on the small breaking badge. Shades follow the category when opts.palette is 'auto'
	   (রাজনীতি → navy, বিনোদন → indigo, অর্থনীতি → teal). The same layouts serve every card type through nRoles():
	   tag, head, title (may be a whole paragraph), byline, person photo, meta. */
	var NP = {
		royal:  { label: 'রয়্যাল নীল', a: '#0B2A6B', b: '#1546B8', deep: '#071C4D', mid: '#2457CF', soft: '#5B86EA', acc: '#FFC20E', accInk: '#1B1400', tint: '#D6E2FF' },
		navy:   { label: 'গভীর নেভি', a: '#06122F', b: '#0D2C6E', deep: '#030A1E', mid: '#16408F', soft: '#3A64B8', acc: '#FFC20E', accInk: '#1B1400', tint: '#C9D6F2' },
		teal:   { label: 'টিল-নীল', a: '#042F44', b: '#0A6C8C', deep: '#03222F', mid: '#0F86AA', soft: '#4FB3D1', acc: '#FFD166', accInk: '#2A1C00', tint: '#CDEFF8' },
		indigo: { label: 'নীল-বেগুনি', a: '#1F1266', b: '#5230CF', deep: '#140A45', mid: '#6646E0', soft: '#9B83F2', acc: '#FFC20E', accInk: '#1B1400', tint: '#E1D9FF' },
		red:    { label: 'লাল (নতুন)', a: '#7E0B10', b: '#C4161C', deep: '#4F0609', mid: '#D9262D', soft: '#F26B70', acc: '#FFC20E', accInk: '#1B1400', tint: '#FFD6D7' },
		sky:    { label: 'উজ্জ্বল আকাশি', a: '#0039C6', b: '#0098F5', deep: '#002A8F', mid: '#1F72FF', soft: '#7CC8FF', acc: '#FFE14D', accInk: '#1B1400', tint: '#DDF1FF' },
		shok:   { label: 'শোক', a: '#0B0F18', b: '#1C2536', deep: '#06080D', mid: '#2A3448', soft: '#56617A', acc: '#E8E2D6', accInk: '#111111', tint: '#C9CED8' }
	};
	var NP_AUTO = [
		[ /বিনোদন|শোবিজ|সিনেমা|চলচ্চিত্র|নাটক|সংগীত|গান|সংস্কৃতি|লাইফস্টাইল|ফ্যাশন|তারকা|বলিউড|ঢালিউড|হলিউড|ওটিটি/, 'indigo' ],
		[ /অর্থনীতি|অর্থ|বাণিজ্য|ব্যবসা|শেয়ার|পুঁজিবাজার|ব্যাংক|বাজেট|কর্পোরেট|রপ্তানি|আমদানি|মূল্যস্ফীতি|বাজার/, 'teal' ],
		[ /রাজনীতি|অপরাধ|আইন|আদালত|জাতীয়|নির্বাচন|সংসদ|দুর্নীতি|নিরাপত্তা|সরকার/, 'navy' ]
	];
	function npal( d, o, def ) {
		var P = TONE && TONE.P ? TONE.P : npal0( d, o, def );
		return TONE && TONE.hi ? Object.assign( {}, P, { acc: TONE.hi, accInk: lum( TONE.hi ) > 0.25 ? '#141414' : '#FFFFFF' } ) : P;
	}
	function npal0( d, o, def ) {
		if ( o.palette && NP[ o.palette ] && 'shok' !== o.palette ) { return NP[ o.palette ]; }
		if ( def && NP[ def ] ) { return NP[ def ]; }
		var s = str( d.category ) + ' ' + str( d.kicker ) + ' ' + str( d.label ) + ' ' + str( d.type_label );
		for ( var i = 0; i < NP_AUTO.length; i++ ) { if ( NP_AUTO[ i ][ 0 ].test( s ) ) { return NP[ NP_AUTO[ i ][ 1 ] ]; } }
		return NP.royal;
	}
	/* highlight colours of **marked** words: amber text on dark, an amber marker on white (opts.hiStyle 'marker' = marker on dark too) */
	function nHi( P, light, o ) {
		if ( light ) { return { hi: P.deep === NP.shok.deep ? '#111111' : '#0B1E3F', hiBg: hexA( '#FFC20E', 0.55 ) }; }
		return 'marker' === o.hiStyle ? { hi: P.accInk, hiBg: P.acc } : { hi: P.acc };
	}

	/* who says what on this card type */
	function nRoles( type, d, A, o ) {
		var R = { tag: '', head: '', title: str( d.title ), by: '', by2: '', meta: '', sub: '', msg: '', photo: A.image, focus: d.focus, zoom: d.zoom, person: null, personName: '', showPerson: false, long: false, quote: false, lit: false, center: false, poem: false, gray: false, breaking: false, pre: '' };
		var dt = d.dates || {};
		switch ( type ) {
			case 'news': R.tag = str( d.category || d.kicker ); R.meta = str( d.date ); break;
			case 'feature': R.tag = str( d.kicker ); R.meta = str( d.byline ); break;
			case 'category': R.tag = str( d.category ); break;
			case 'breaking': R.breaking = 'latest' !== d.variant; R.tag = str( d.label ) || ( R.breaking ? 'ব্রেকিং নিউজ' : 'সর্বশেষ' ); R.meta = str( d.time ); break;
			case 'opinion':
				R.tag = str( d.label ) || 'মতামত'; R.by = str( d.author_name ); R.by2 = str( d.author_title ); R.photo = null;
				R.showPerson = false !== d.show_photo; R.person = R.showPerson ? A.authorPhoto : null; R.personName = R.by; R.long = R.quote = true; break;
			case 'quote':
				R.tag = str( d.type_label ); R.title = strKeepNl( d.text ); R.by = str( d.speaker ); R.by2 = str( d.role ); R.photo = null;
				R.showPerson = !! d.speaker_photo; R.person = A.speakerPhoto; R.personName = R.by; R.long = R.quote = true; break;
			case 'literature':
				R.tag = str( d.label ); R.by = str( d.author ); R.long = R.lit = true;
				if ( str( d.excerpt ) ) { R.head = str( d.title ); R.title = strKeepNl( d.excerpt ); }
				break;
			case 'poem':
				R.tag = str( d.label ); R.head = str( d.title ); R.title = strKeepNl( d.poem ) || str( d.title ); R.by = str( d.author );
				if ( ! strKeepNl( d.poem ) ) { R.head = ''; }
				R.long = R.lit = R.center = R.poem = true; break;
			case 'morning':
				R.tag = str( dt.weekday ); R.title = str( d.title ) || 'শুভ সকাল'; R.sub = str( d.caption );
				R.meta = [ dt.gregorian, dt.bangla, dt.hijri ].map( str ).filter( Boolean ).join( '  •  ' ); R.credit = str( d.credit );
				/* 2.8.4: the short greeting gets big type and the day's message, so the shared layouts no longer look empty */
				R.big = true; R.msg = moMsg( d ); break;
			case 'day': R.tag = str( d.subtitle ); R.msg = strKeepNl( d.message ); break;
			case 'birthday':
				R.tag = str( d.heading ) || 'শুভ জন্মদিন'; R.title = str( d.name ); R.sub = str( d.role ); R.msg = strKeepNl( d.message );
				R.person = A.image; R.showPerson = true; R.personName = R.title; R.photo = null; R.center = true; break;
			case 'condolence':
				R.pre = str( d.pre ); R.tag = str( d.heading ) || 'গভীর শোক'; R.title = str( d.name ); R.sub = str( d.role ); R.meta = str( d.dates_line );
				R.msg = strKeepNl( d.message ); R.person = A.image; R.showPerson = true; R.personName = R.title; R.photo = null; R.gray = true; R.center = true; break;
		}
		R.cta = ctaText( d, o );
		R.personFocus = 'birthday' === type || 'condolence' === type ? d.focus : null;
		R.personZoom = 'birthday' === type || 'condolence' === type ? d.zoom : 1;
		return R;
	}

	/* ---- pieces */
	function nBadge( ctx, text, x, top, h ) {
		h = h || 54;
		var size = Math.round( h * 0.5 );
		ctx.font = fontStr( 700, size, 'sans' );
		var w = Math.round( width( ctx, text ) + h * 1.25 + 24 );
		rfill( ctx, x, top, w, h, 8, '#D7261E' );
		ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( x + h * 0.48, top + h / 2, h * 0.14, 0, Math.PI * 2 ); ctx.fill();
		ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc( x + h * 0.48, top + h / 2, h * 0.26, 0, Math.PI * 2 ); ctx.stroke();
		line( ctx, text, { x: x + h * 0.9, top: top, lh: h, size: size, weight: 700, color: '#FFFFFF' } );
		return w;
	}
	function nTag( ctx, text, x, top, P, style, align ) {
		if ( ! str( text ) ) { return 0; }
		if ( 'red' === style ) { return nBadge( ctx, text, x, top, 54 ); }
		if ( 'line' === style ) {
			rect( ctx, x, top + 14, 14, 14, P.b );
			return line( ctx, text, { x: x + 26, top: top, lh: 42, size: 27, weight: 600, color: P.b, maxW: 760 } ) + 26;
		}
		var o = 'amber' === style ? { fill: P.acc, color: P.accInk } : ( 'ghost' === style ? { border: hexA( '#FFFFFF', 0.55 ), color: '#FFFFFF' } : { fill: '#FFFFFF', color: P.a } );
		return pill( ctx, text, x, top, Object.assign( o, { size: 26, h: 54, align: align } ) );
	}
	function nQuote( ctx, x, top, size, color, align ) {
		line( ctx, '“', { x: x, top: top, lh: size * 0.86, size: size, weight: 700, fam: 'georgia', color: color, align: align || 'left' } );
	}
	function nGrad( ctx, P, x, y, w, h, deg ) { ctx.fillStyle = cssLinear( ctx, deg || 160, x, y, w, h, [ [ 0, P.b ], [ 1, P.a ] ] ); ctx.fillRect( x, y, w, h ); }
	function nGlow( ctx, P, x, y, r, a ) {
		var g = ctx.createRadialGradient( x, y, 0, x, y, r );
		g.addColorStop( 0, hexA( P.soft, a || 0.45 ) ); g.addColorStop( 1, hexA( P.soft, 0 ) );
		ctx.fillStyle = g; ctx.fillRect( x - r, y - r, 2 * r, 2 * r );
	}
	function nPoly( ctx, pts, fill ) {
		ctx.beginPath(); pts.forEach( function ( p, i ) { if ( i ) { ctx.lineTo( p[ 0 ], p[ 1 ] ); } else { ctx.moveTo( p[ 0 ], p[ 1 ] ); } } ); ctx.closePath();
		ctx.fillStyle = fill; ctx.fill();
	}
	/* person: circle photo with an amber and a white ring (or initials) */
	function nPerson( ctx, R, P, x, y, D, light ) {
		circleImage( ctx, R.person, x, y, D, { rings: [ [ Math.max( 6, Math.round( D / 22 ) ), R.gray ? '#8E877B' : P.acc ], [ Math.max( 3, Math.round( D / 48 ) ), light ? '#FFFFFF' : '#FFFFFF' ] ], name: R.personName, monoBg: light ? NP.royal.tint : P.mid, monoInk: light ? P.b : '#FFFFFF', gray: R.gray, focus: R.personFocus, zoom: R.personZoom } );
	}
	/* byline row: [circle] name / title; returns the width used */
	function nByline( ctx, R, P, x, y, maxW, light, size ) {
		size = size || 104;
		var tx = x;
		if ( R.showPerson ) { nPerson( ctx, R, P, x, y, size, light ); tx = x + size + 26; }
		if ( ! R.by && ! R.by2 ) { return tx - x; }
		var nh = 48, rh = 36, top = y + ( size - nh - ( R.by2 ? rh : 0 ) ) / 2;
		var pre = R.showPerson ? '' : '— ';
		var a = line( ctx, pre + R.by, { x: tx, top: top, lh: nh, size: 34, min: 24, weight: 700, fam: 'serif', color: light ? '#0B1E3F' : '#FFFFFF', maxW: maxW - ( tx - x ) } );
		var b = line( ctx, R.by2, { x: tx, top: top + nh, lh: rh, size: 25, min: 20, color: light ? '#5B6676' : P.tint, maxW: maxW - ( tx - x ) } );
		return tx - x + Math.max( a, b );
	}
	/* the text stack: [head] title [sub] [msg] [byline]; valign inside [top, bot]. Returns { top, bottom }. */
	function nText( ctx, R, P, x, top, w, bot, o, opt ) {
		opt = opt || {};
		var light = !! opt.light, ink = light ? '#0B1E3F' : '#FFFFFF', subInk = light ? '#4A5568' : P.tint, al = opt.align || ( R.center ? 'center' : 'left' );
		var H = Math.max( 80, bot - top ), gap = 22, hi = nHi( P, light, o );
		var headH = R.head ? 58 : 0, subH = R.sub ? 46 : 0, byH = opt.by && ( R.by || R.showPerson ) ? 120 : 0, byLine = false;
		if ( byH && H < 520 ) { byH = R.by ? 46 : 0; byLine = true; }
		var rm = null, msgH = 0;
		if ( R.msg ) { rm = fit( ctx, R.msg, { w: w, h: Math.min( 170, H * 0.3 ), maxLines: 4, max: 30, min: 22, lh: 1.45, weight: 400, fam: 'sans' } ); msgH = rm.lines.length * rm.lineH; }
		var avail = H - headH - subH - byH - msgH - ( headH ? gap : 0 ) - ( subH ? gap / 2 : 0 ) - ( msgH ? gap : 0 ) - ( byH ? gap + 6 : 0 );
		avail = Math.max( 70, avail );
		var r;
		if ( R.poem ) {
			r = fit( ctx, R.title, { w: w, h: avail, maxLines: 16, max: opt.pmax || 46, min: 24, lh: 1.62, weight: 400, fam: 'lit', balance: false } );
		} else if ( R.long ) {
			r = bigText( ctx, R.title, w, avail, { maxLines: opt.maxLines || 5, max: opt.max || 66, min: 42, lh: 1.32 }, { maxLines: 16, max: 50, min: 26, lh: 1.55, weight: R.lit ? 400 : 600, fam: R.lit ? 'lit' : 'sans' } );
		} else {
			r = fit( ctx, R.title, { w: w, h: avail, maxLines: R.big ? 2 : ( opt.maxLines || 4 ), max: R.big ? 124 : ( opt.max || 66 ), min: opt.min || 40, lh: opt.lh || 1.3 } );
		}
		var th = r.lines.length * r.lineH;
		var total = headH + ( headH ? gap : 0 ) + th + ( subH ? gap / 2 + subH : 0 ) + ( msgH ? gap + msgH : 0 ) + ( byH ? gap + 6 + byH : 0 );
		var y = 'top' === opt.valign ? top : ( 'bottom' === opt.valign ? bot - total : top + Math.max( 0, ( H - total ) / 2 ) );
		y = Math.round( y );
		var y0 = y, cx = 'center' === al ? x + w / 2 : x;
		if ( R.head ) { line( ctx, R.head, { x: cx, top: y, lh: headH, size: 38, min: 26, weight: 700, fam: R.lit ? 'lit' : 'serif', color: light ? P.b : P.acc, align: al, maxW: w } ); y += headH + gap; }
		drawFit( ctx, r, { x: x, y: y, w: w, h: th, color: ink, align: al, hi: hi.hi, hiBg: hi.hiBg } );
		y += th;
		if ( R.sub ) { y += gap / 2; line( ctx, R.sub, { x: cx, top: y, lh: subH, size: 30, min: 22, weight: 600, color: subInk, align: al, maxW: w } ); y += subH; }
		if ( rm ) { y += gap; drawFit( ctx, rm, { x: x, y: y, w: w, h: msgH, color: light ? '#2A3442' : hexA( '#FFFFFF', 0.88 ), align: al } ); y += msgH; }
		if ( byH && byLine ) {
			y += gap + 6;
			line( ctx, '— ' + R.by + ( R.by2 ? ', ' + R.by2 : '' ), { x: cx, top: y, lh: byH, size: 27, min: 20, weight: 600, color: light ? P.b : P.acc, align: al, maxW: w } );
			y += byH;
		} else if ( byH ) {
			y += gap + 6;
			if ( 'center' === al ) {
				var bw = Math.min( w, ( R.showPerson ? 130 : 0 ) + 360 );
				nByline( ctx, R, P, Math.round( x + ( w - bw ) / 2 ), y + 8, bw, light );
			} else { nByline( ctx, R, P, x, y + 8, w, light ); }
			y += byH;
		}
		return { top: y0, bottom: y, r: r };
	}
	/* footer row: meta (date / time) on the left, the CTA pill (or the web address) on the right */
	function nFoot( ctx, R, P, W, CH, A, opt ) {
		opt = opt || {};
		var light = !! opt.light, y = CH - ( opt.h || 96 ), left = opt.left || 64, right = W - 64, cw = 0;
		if ( false !== opt.rule ) { rect( ctx, left, y, right - left, 1, light ? '#E2E8F0' : 'rgba(255,255,255,.2)' ); }
		if ( opt.logo ) {
			logo( ctx, 'right' === opt.logo ? right : left, y + 26, opt.logoW || 180, light ? P.b : '#FFFFFF', 'right' === opt.logo ? 'right' : 'left', A );
			if ( 'right' === opt.logo ) { right -= ( opt.logoW || 180 ) + 28; } else { left += ( opt.logoW || 180 ) + 28; }
		}
		if ( R.cta && false !== opt.cta ) {
			cw = cta( ctx, R.cta, right, y + 22, { h: 50, size: 23, align: 'right', fill: light ? P.b : '#FFFFFF', color: light ? '#FFFFFF' : P.a, maxW: Math.max( 200, ( right - left ) * 0.55 ) } );
		} else if ( ! opt.logo || 'left' === opt.logo ) {
			cw = line( ctx, watermark(), { x: right, top: y + 30, lh: 36, size: 24, weight: 600, color: light ? P.b : hexA( P.acc, 0.92 ), align: 'right', maxW: 360 } );
		}
		var meta = R.meta;
		if ( meta && right - left - cw > 120 ) { line( ctx, meta, { x: left, top: y + 30, lh: 40, size: 25, color: light ? '#5B6676' : P.tint, maxW: right - left - cw - 30 } ); }
	}
	function nTopShade( ctx, W, h, a ) { shade( ctx, 0, 0, W, h, [ [ 0, 'rgba(4,10,28,' + ( a || 0.5 ) + ')' ], [ 1, 'rgba(4,10,28,0)' ] ] ); }

	/* ---- collage tiles: kinds 2h 2v 3 3c 4 4b vs gol (main photo + up to three more) */
	var NK_NEED = { '2h': 2, '2v': 2, vs: 2, gol: 2, 3: 3, '3c': 3, 4: 4, '4b': 4 };
	function nTileBoxes( kind, x, y, w, h, g ) {
		var hw = Math.round( ( w - g ) / 2 ), hh = Math.round( ( h - g ) / 2 ), tw = Math.round( ( w - 2 * g ) / 3 ), bw = Math.round( ( w - g ) * 0.6 ), bh = Math.round( ( h - g ) * 0.64 );
		switch ( kind ) {
			case '2h': return [ [ x, y, hw, h ], [ x + hw + g, y, w - hw - g, h ] ];
			case '2v': return [ [ x, y, w, hh ], [ x, y + hh + g, w, h - hh - g ] ];
			case '3': return [ [ x, y, bw, h ], [ x + bw + g, y, w - bw - g, hh ], [ x + bw + g, y + hh + g, w - bw - g, h - hh - g ] ];
			case '3c': return [ [ x, y, tw, h ], [ x + tw + g, y, tw, h ], [ x + 2 * ( tw + g ), y, w - 2 * ( tw + g ), h ] ];
			case '4b': return [ [ x, y, w, bh ], [ x, y + bh + g, tw, h - bh - g ], [ x + tw + g, y + bh + g, tw, h - bh - g ], [ x + 2 * ( tw + g ), y + bh + g, w - 2 * ( tw + g ), h - bh - g ] ];
			default: return [ [ x, y, hw, hh ], [ x + hw + g, y, w - hw - g, hh ], [ x, y + hh + g, hw, h - hh - g ], [ x + hw + g, y + hh + g, w - hw - g, h - hh - g ] ];
		}
	}
	function nEmptyTile( ctx, b, n ) {
		placeholder( ctx, b[ 0 ], b[ 1 ], b[ 2 ], b[ 3 ] );
		reg( ctx, 'empty', n - 1, b[ 0 ], b[ 1 ], b[ 2 ], b[ 3 ] ); /* the studio opens a photo picker on a click here */
		var cx = b[ 0 ] + b[ 2 ] / 2, cy = b[ 1 ] + b[ 3 ] / 2;
		ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
		ctx.beginPath(); ctx.moveTo( cx - 22, cy - 18 ); ctx.lineTo( cx + 22, cy - 18 ); ctx.moveTo( cx, cy - 40 ); ctx.lineTo( cx, cy + 4 ); ctx.stroke(); ctx.lineCap = 'butt';
		line( ctx, 'ছবি ' + bnDigits( n ), { x: cx, top: cy + 16, lh: 40, size: 26, weight: 600, color: '#FFFFFF', align: 'center' } );
	}
	function nTiles( ctx, tiles, kind, x, y, w, h, g, more, P ) {
		var need = NK_NEED[ kind ] || 4, list = tiles.slice( 0, need );
		rect( ctx, x, y, w, h, '#FFFFFF' );
		var drawT = function ( t, b, i ) {
			if ( t && t.img ) { cover( ctx, t.img, b[ 0 ], b[ 1 ], b[ 2 ], b[ 3 ], t.focus, t.zoom ); } else { nEmptyTile( ctx, b, i + 1 ); }
		};
		if ( 'vs' === kind ) {
			var mx = x + w / 2, sl = Math.round( w * 0.07 );
			ctx.save(); ctx.beginPath(); ctx.moveTo( x, y ); ctx.lineTo( mx + sl, y ); ctx.lineTo( mx - sl, y + h ); ctx.lineTo( x, y + h ); ctx.closePath(); ctx.clip();
			drawT( list[ 0 ], [ x, y, Math.round( w / 2 + sl ), h ], 0 ); ctx.restore();
			ctx.save(); ctx.beginPath(); ctx.moveTo( mx + sl, y ); ctx.lineTo( x + w, y ); ctx.lineTo( x + w, y + h ); ctx.lineTo( mx - sl, y + h ); ctx.closePath(); ctx.clip();
			drawT( list[ 1 ], [ Math.round( mx - sl ), y, Math.round( w / 2 + sl ), h ], 1 ); ctx.restore();
			ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo( mx + sl, y ); ctx.lineTo( mx - sl, y + h ); ctx.stroke();
			var cy = y + h / 2, rr = 66;
			ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 20; ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc( mx, cy, rr, 0, Math.PI * 2 ); ctx.fill(); ctx.restore();
			ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc( mx, cy, rr, 0, Math.PI * 2 ); ctx.stroke();
			line( ctx, 'বনাম', { x: mx, top: cy - 30, lh: 60, size: 36, weight: 700, fam: 'serif', color: P.accInk, align: 'center' } );
			return;
		}
		if ( 'gol' === kind ) {
			drawT( list[ 0 ], [ x, y, w, h ], 0 );
			var D = Math.round( Math.min( h * 0.5, w * 0.36 ) ), ix = x + w - D - 56, iy = y + h - D - 40;
			ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 24; ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc( ix + D / 2, iy + D / 2, D / 2 + 12, 0, Math.PI * 2 ); ctx.fill(); ctx.restore();
			ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( ix + D / 2, iy + D / 2, D / 2 + 5, 0, Math.PI * 2 ); ctx.fill();
			ctx.save(); ctx.beginPath(); ctx.arc( ix + D / 2, iy + D / 2, D / 2, 0, Math.PI * 2 ); ctx.clip(); drawT( list[ 1 ], [ ix, iy, D, D ], 1 ); ctx.restore();
			return;
		}
		var boxes = nTileBoxes( kind, x, y, w, h, g );
		boxes.forEach( function ( b, i ) { drawT( list[ i ], b, i ); } );
		var extra = Math.max( 0, tiles.length - need ) + ( more || 0 );
		if ( extra > 0 ) {
			var lb = boxes[ boxes.length - 1 ], t = '+' + bnDigits( extra ) + ' ছবি';
			ctx.font = fontStr( 600, 28, 'sans' );
			var tw = Math.round( width( ctx, t ) ) + 40;
			ctx.fillStyle = 'rgba(8,20,36,.72)'; rrect( ctx, lb[ 0 ] + lb[ 2 ] - tw - 20, lb[ 1 ] + lb[ 3 ] - 72, tw, 52, 26 ); ctx.fill();
			line( ctx, t, { x: lb[ 0 ] + lb[ 2 ] - tw / 2 - 20, top: lb[ 1 ] + lb[ 3 ] - 70, lh: 48, size: 28, weight: 600, color: '#FFFFFF', align: 'center' } );
		}
	}

	/* ---- layouts (1080 wide; CH = height above the bottom ad strip) */
	function nPhotoOr( ctx, R, x, y, w, h, P ) {
		if ( ! cover( ctx, R.photo, x, y, w, h, R.focus, R.zoom ) ) { nGrad( ctx, P, x, y, w, h, 135 ); ctx.save(); ctx.beginPath(); ctx.rect( x, y, w, h ); ctx.clip(); nGlow( ctx, P, x + w * 0.8, y + h * 0.2, h * 0.9, 0.5 ); ctx.restore(); }
	}
	function nBlock( ctx, W, CH, R, P, o, A, xo ) {
		var hasP = !! R.photo, ph = hasP ? Math.round( CH * ( CH > 1100 ? 0.56 : 0.53 ) ) : 0;
		nGrad( ctx, P, 0, ph, W, CH - ph, 165 );
		ctx.save(); ctx.beginPath(); ctx.rect( 0, ph, W, CH - ph ); ctx.clip();
		ctx.globalAlpha = 0.32; ctx.fillStyle = P.mid; ctx.beginPath(); ctx.arc( W + 40, ph + ( CH - ph ) * 0.62, ( CH - ph ) * 0.82, 0, Math.PI * 2 ); ctx.fill();
		ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc( W - 60, CH + 40, ( CH - ph ) * 0.55, 0, Math.PI * 2 ); ctx.fill();
		ctx.restore();
		var top;
		if ( hasP ) {
			nPhotoOr( ctx, R, 0, 0, W, ph, P );
			nTopShade( ctx, W, 200, 0.5 );
			rect( ctx, 0, ph, W, 6, P.acc );
			logo( ctx, W - 56, 50, 190, '#FFFFFF', 'right', A );
			var brk = 'breaking' === o.type;
			if ( xo.badge || brk ) { nBadge( ctx, brk ? R.tag : 'ব্রেকিং', 56, 44, 56 ); }
			var edge = brk ? R.meta : R.tag;
			if ( edge ) { nTag( ctx, edge, 64, ph - 27, P, brk ? 'amber' : 'white' ); }
			if ( brk ) { R = Object.assign( {}, R, { meta: '' } ); }
			top = ph + 60;
		} else {
			nGlow( ctx, P, W * 0.15, CH * 0.12, CH * 0.6, 0.35 );
			logo( ctx, W - 64, 64, 190, '#FFFFFF', 'right', A );
			if ( xo.badge || R.breaking ) { nBadge( ctx, R.breaking ? R.tag : 'ব্রেকিং', 64, 58, 56 ); } else if ( R.tag ) { nTag( ctx, R.tag, 64, 60, P, 'amber' ); }
			if ( R.quote ) { nQuote( ctx, 50, 128, 230, hexA( P.acc, 0.95 ) ); }
			top = R.quote ? 330 : 190;
		}
		nText( ctx, R, P, 64, top, W - 128, CH - 124, o, { by: R.long || R.quote, max: hasP ? 64 : 84, min: hasP ? 40 : 48, maxLines: hasP ? 4 : 6 } );
		nFoot( ctx, R, P, W, CH, A, {} );
	}
	function nShade( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, P.deep );
		if ( R.photo ) { nPhotoOr( ctx, R, 0, 0, W, CH, P ); } else { nGrad( ctx, P, 0, 0, W, CH, 150 ); nGlow( ctx, P, W * 0.85, CH * 0.15, CH * 0.7, 0.5 ); }
		shade( ctx, 0, 0, W, CH, [ [ 0, hexA( P.deep, 0.5 ) ], [ 0.2, hexA( P.deep, 0 ) ], [ 0.42, hexA( P.deep, 0 ) ], [ 0.66, hexA( P.a, 0.82 ) ], [ 1, hexA( P.deep, 0.97 ) ] ] );
		logo( ctx, W - 56, 50, 190, '#FFFFFF', 'right', A );
		if ( R.showPerson && ! R.photo ) { nPerson( ctx, R, P, 64, 120, 220 ); }
		var bot = CH - 132, top = Math.round( CH * 0.42 );
		var t = nText( ctx, R, P, 100, top, W - 164, bot, o, { valign: 'bottom', max: 70, min: 42, maxLines: 4, by: false } );
		rect( ctx, 64, t.top + 8, 10, Math.max( 40, t.bottom - t.top - 16 ), P.acc );
		if ( R.breaking ) { nBadge( ctx, R.tag, 64, t.top - 82, 56 ); } else if ( R.tag ) { nTag( ctx, R.tag, 64, t.top - 80, P, 'amber' ); }
		if ( R.by ) { R = Object.assign( {}, R, { meta: '— ' + R.by + ( R.by2 ? ', ' + R.by2 : '' ) } ); }
		nFoot( ctx, R, P, W, CH, A, { rule: false } );
	}
	function nDiag( ctx, W, CH, R, P, o, A, prism ) {
		var ph = Math.round( CH * 0.6 );
		nPhotoOr( ctx, R, 0, 0, W, ph + 40, P );
		nTopShade( ctx, W, 200, 0.45 );
		if ( prism ) {
			nPoly( ctx, [ [ 0, ph - 70 ], [ W, ph - 190 ], [ W, CH ], [ 0, CH ] ], hexA( P.soft, 0.92 ) );
			nPoly( ctx, [ [ 0, ph - 20 ], [ W, ph - 130 ], [ W, CH ], [ 0, CH ] ], P.mid );
			nPoly( ctx, [ [ 0, ph + 34 ], [ W, ph - 72 ], [ W, CH ], [ 0, CH ] ], P.acc );
			nPoly( ctx, [ [ 0, ph + 46 ], [ W, ph - 60 ], [ W, CH ], [ 0, CH ] ], cssLinear( ctx, 165, 0, ph - 60, W, CH - ph + 60, [ [ 0, P.b ], [ 1, P.a ] ] ) );
		} else {
			nPoly( ctx, [ [ 0, ph - 16 ], [ W, ph - 128 ], [ W, CH ], [ 0, CH ] ], hexA( P.soft, 0.85 ) );
			nPoly( ctx, [ [ 0, ph + 36 ], [ W, ph - 76 ], [ W, CH ], [ 0, CH ] ], cssLinear( ctx, 165, 0, ph - 76, W, CH - ph + 76, [ [ 0, P.b ], [ 1, P.a ] ] ) );
			ctx.strokeStyle = P.acc; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo( 0, ph + 36 ); ctx.lineTo( W, ph - 76 ); ctx.stroke();
		}
		logo( ctx, W - 56, 50, 190, '#FFFFFF', 'right', A );
		var tt = ph + 70;
		if ( R.breaking ) { nBadge( ctx, R.tag, 64, tt, 54 ); tt += 74; } else if ( R.tag ) { nTag( ctx, R.tag, 64, tt, P, prism ? 'amber' : 'white' ); tt += 74; }
		nText( ctx, R, P, 64, tt, W - 128, CH - 120, o, { max: 62, min: 38, maxLines: 4, by: R.long } );
		nFoot( ctx, R, P, W, CH, A, {} );
	}
	function nLayers( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 140 );
		ctx.strokeStyle = hexA( '#FFFFFF', 0.08 ); ctx.lineWidth = 3;
		[ 220, 300, 380 ].forEach( function ( r ) { ctx.beginPath(); ctx.arc( W - 40, 60, r, 0, Math.PI * 2 ); ctx.stroke(); } );
		var x = 64, y = 64, w = W - 128, h = Math.round( CH * 0.5 );
		rfill( ctx, x + 26, y + 26, w, h, 30, hexA( P.mid, 0.95 ) );
		rfill( ctx, x + 13, y + 13, w, h, 30, hexA( P.soft, 0.75 ) );
		ctx.save(); rrect( ctx, x, y, w, h, 30 ); ctx.clip(); nPhotoOr( ctx, R, x, y, w, h, P ); ctx.restore();
		ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6; rrect( ctx, x + 3, y + 3, w - 6, h - 6, 28 ); ctx.stroke();
		if ( R.breaking ) { nBadge( ctx, R.tag, x + 32, y + h - 28, 56 ); } else if ( R.tag ) { nTag( ctx, R.tag, x + 32, y + h - 28, P, 'amber' ); }
		nText( ctx, R, P, 64, y + h + 64, W - 128, CH - 120, o, { max: 62, min: 38, maxLines: 4, by: R.long } );
		nFoot( ctx, R, P, W, CH, A, { logo: 'left', rule: false } );
	}
	function nCircle( ctx, W, CH, R, P, o, A, type ) {
		nGrad( ctx, P, 0, 0, W, CH, 165 );
		nGlow( ctx, P, W / 2, CH * 0.3, CH * 0.55, 0.45 );
		var img = R.showPerson ? R.person : R.photo, hasImg = !! img || R.showPerson;
		var D = Math.round( Math.min( W * 0.46, CH * ( R.long ? 0.3 : 0.4 ) ) ), top = 'condolence' === type ? 150 : 118, cx = W / 2;
		ctx.strokeStyle = hexA( '#FFFFFF', 0.09 ); ctx.lineWidth = 3;
		if ( hasImg ) { [ 70, 130, 200 ].forEach( function ( r ) { ctx.beginPath(); ctx.arc( cx, top + D / 2, D / 2 + r, 0, Math.PI * 2 ); ctx.stroke(); } ); }
		if ( 'birthday' === type ) {
			confetti( ctx, W, CH, 11, [ 160, 60, W - 160, CH - 140 ], 0.7 );
		}
		logo( ctx, 56, 48, 170, '#FFFFFF', 'left', A );
		if ( 'condolence' === type ) { ribbon( ctx, W - 150, 30, '#E8E2D6', 1 ); if ( R.pre ) { line( ctx, R.pre, { x: cx, top: 92, lh: 40, size: 26, color: P.tint, align: 'center', maxW: 760 } ); } }
		if ( hasImg ) {
			if ( R.showPerson ) { nPerson( ctx, R, P, cx - D / 2, top, D ); } else { circleImage( ctx, R.photo, cx - D / 2, top, D, { rings: [ [ 14, P.acc ], [ 7, '#FFFFFF' ] ], focus: R.focus, zoom: R.zoom } ); }
		}
		var y = hasImg ? top + D + 40 : 160;
		if ( 'birthday' === type || 'condolence' === type ) {
			line( ctx, R.tag, { x: cx, top: y, lh: 76, size: 'birthday' === type ? 60 : 50, min: 34, weight: 700, fam: 'serif', color: P.acc, align: 'center', maxW: W - 160 } );
			y += 92;
			var Rb = Object.assign( {}, R, { tag: '', meta: R.meta } );
			nText( ctx, Rb, P, 90, y, W - 180, CH - 110, o, { align: 'center', max: 64, min: 40, maxLines: 2, valign: 'top' } );
			if ( R.meta ) { line( ctx, R.meta, { x: cx, top: CH - 92, lh: 40, size: 26, color: P.tint, align: 'center', maxW: W - 200 } ); }
			return;
		}
		if ( R.breaking ) { nBadge( ctx, R.tag, cx - 120, y - 4, 54 ); y += 76; } else if ( R.tag ) { nTag( ctx, R.tag, cx, y, P, 'amber', 'center' ); y += 76; }
		if ( R.quote && ! hasImg ) { nQuote( ctx, cx, y - 10, 200, P.acc, 'center' ); y += 150; }
		var Rc = R.quote ? Object.assign( {}, R, { showPerson: false } ) : R;
		nText( ctx, Rc, P, 90, y, W - 180, CH - 120, o, { align: 'center', max: 68, min: 36, maxLines: R.long ? 6 : 4, by: !! ( R.quote && R.by ) } );
		nFoot( ctx, R, P, W, CH, A, { rule: false } );
	}
	function nQuoteNews( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 150 );
		nGlow( ctx, P, W * 0.8, 160, 520, 0.4 );
		var img = R.showPerson && R.person ? R.person : R.photo, D = img || R.showPerson ? Math.round( Math.min( 400, CH * 0.36 ) ) : 0, top = 96;
		if ( D ) {
			var x = W - 72 - D;
			ctx.fillStyle = hexA( P.soft, 0.35 ); ctx.beginPath(); ctx.arc( x + D / 2 + 26, top + D / 2 + 22, D / 2 + 14, 0, Math.PI * 2 ); ctx.fill();
			if ( R.showPerson && R.person ) { nPerson( ctx, R, P, x, top, D ); } else if ( R.showPerson ) { nPerson( ctx, R, P, x, top, D ); } else { circleImage( ctx, R.photo, x, top, D, { rings: [ [ 12, P.acc ], [ 6, '#FFFFFF' ] ], focus: R.focus, zoom: R.zoom } ); }
		}
		nQuote( ctx, 44, 62, 300, P.acc );
		logo( ctx, 64, CH - 86, 180, '#FFFFFF', 'left', A );
		var tt = 300;
		if ( R.breaking ) { nBadge( ctx, R.tag, 64, tt, 54 ); } else if ( R.tag ) { nTag( ctx, R.tag, 64, tt, P, 'white' ); }
		var topT = Math.max( tt + 90, D ? top + D + 40 : 0 );
		if ( D && topT > top + D ) { topT = top + D + 44; }
		var Rq = Object.assign( {}, R, { showPerson: false } );
		nText( ctx, Rq, P, 64, topT, W - 128, CH - 130, o, { max: 70, min: 38, maxLines: R.long ? 6 : 4, by: !! R.by } );
		rect( ctx, 64, CH - 112, W - 128, 1, 'rgba(255,255,255,.2)' );
		var cw = cta( ctx, R.cta, W - 64, CH - 90, { h: 50, size: 23, align: 'right', fill: '#FFFFFF', color: P.a, maxW: 460 } );
		if ( ! cw ) { line( ctx, R.meta || watermark(), { x: W - 64, top: CH - 84, lh: 40, size: 25, color: P.tint, align: 'right', maxW: 560 } ); }
	}
	function nSide( ctx, W, CH, R, P, o, A ) {
		var lw = Math.round( W * 0.44 ), img = R.showPerson && R.person ? R.person : R.photo;
		nGrad( ctx, P, lw, 0, W - lw, CH, 170 );
		if ( img ) {
			cover( ctx, img, 0, 0, lw, CH, R.showPerson && R.person ? null : R.focus, R.showPerson && R.person ? 1 : R.zoom );
			shade( ctx, 0, CH * 0.55, lw, CH * 0.45, [ [ 0, 'rgba(4,10,28,0)' ], [ 1, 'rgba(4,10,28,.55)' ] ] );
		} else {
			nGrad( ctx, P, 0, 0, lw, CH, 120 );
			if ( R.personName ) { line( ctx, firstGrapheme( R.personName ), { x: lw / 2, top: CH / 2 - 120, lh: 240, size: 220, weight: 700, fam: 'serif', color: hexA( '#FFFFFF', 0.85 ), align: 'center' } ); }
		}
		rect( ctx, lw, 0, 10, CH, P.acc );
		var x = lw + 56, w = W - x - 56;
		logo( ctx, x, 60, 170, '#FFFFFF', 'left', A );
		var tt = 150;
		if ( R.breaking ) { nBadge( ctx, R.tag, x, tt, 52 ); tt += 74; } else if ( R.tag ) { nTag( ctx, R.tag, x, tt, P, 'amber' ); tt += 74; }
		if ( R.quote ) { nQuote( ctx, x - 8, tt - 10, 150, hexA( P.acc, 0.9 ) ); tt += 96; }
		var Rs = Object.assign( {}, R, { showPerson: false } );
		nText( ctx, Rs, P, x, tt, w, CH - 130, o, { max: 56, min: 32, maxLines: 7, by: !! R.by } );
		nFoot( ctx, R, P, W, CH, A, { left: x, rule: false } );
	}
	function nMinimal( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, '#FFFFFF' );
		rect( ctx, 0, 0, W, 10, P.b );
		var hasP = !! R.photo, ph = hasP ? Math.round( CH * 0.5 ) : 0, y = 58;
		if ( R.center && R.showPerson ) {
			/* জন্মদিন / শোক: the person in the middle */
			var D = Math.round( Math.min( 340, CH * 0.32 ) );
			if ( R.pre ) { line( ctx, R.pre, { x: W / 2, top: 40, lh: 40, size: 26, color: '#5B6676', align: 'center', maxW: 800 } ); }
			nPerson( ctx, R, P, W / 2 - D / 2, 100, D, true );
			line( ctx, R.tag, { x: W / 2, top: 130 + D, lh: 70, size: 52, min: 32, weight: 700, fam: 'serif', color: R.gray ? '#2B2B2B' : P.b, align: 'center', maxW: W - 160 } );
			nText( ctx, Object.assign( {}, R, { showPerson: false } ), P, 90, 220 + D, W - 180, CH - 120, o, { light: true, align: 'center', max: 62, min: 38, maxLines: 2, valign: 'top' } );
			nFoot( ctx, Object.assign( {}, R, { cta: '' } ), P, W, CH, A, { light: true, logo: 'left', logoW: 170 } );
			return;
		}
		if ( hasP ) { ctx.save(); rrect( ctx, 48, y, W - 96, ph, 26 ); ctx.clip(); nPhotoOr( ctx, R, 48, y, W - 96, ph, P ); ctx.restore(); y += ph + 46; } else { y = 96; }
		if ( R.showPerson && ! hasP ) { nPerson( ctx, R, P, 64, y, 130, true ); line( ctx, R.by, { x: 220, top: y + 22, lh: 50, size: 34, weight: 700, fam: 'serif', color: '#0B1E3F', maxW: W - 300 } ); line( ctx, R.by2, { x: 220, top: y + 74, lh: 36, size: 24, color: '#5B6676', maxW: W - 300 } ); y += 170; }
		if ( R.breaking ) { nBadge( ctx, R.tag, 64, y, 48 ); y += 70; } else if ( R.tag ) { nTag( ctx, R.tag, 64, y, P, 'line' ); y += 58; }
		if ( R.quote && ! hasP ) { nQuote( ctx, W - 64, 40, 240, hexA( P.b, 0.16 ), 'right' ); }
		var Rm = Object.assign( {}, R, { showPerson: false } );
		nText( ctx, Rm, P, 64, y, W - 128, CH - 120, o, { light: true, max: hasP ? 58 : 76, min: 36, maxLines: hasP ? 4 : 7, valign: hasP ? 'top' : 'middle', by: ! R.showPerson && !! R.by } );
		nFoot( ctx, R, P, W, CH, A, { light: true, logo: 'left', logoW: 170 } );
	}
	function nRule( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, '#F7F9FC' );
		var hasP = !! R.photo, ph = hasP ? Math.round( CH * 0.54 ) : 0;
		if ( hasP ) { nPhotoOr( ctx, R, 0, 0, W, ph, P ); nTopShade( ctx, W, 180, 0.4 ); logo( ctx, W - 56, 48, 180, '#FFFFFF', 'right', A ); } else { logo( ctx, W - 64, 60, 180, P.b, 'right', A ); }
		var y = ph + ( hasP ? 50 : 150 );
		if ( R.breaking ) { nBadge( ctx, R.tag, 96, y, 46 ); } else if ( R.tag ) { line( ctx, R.tag, { x: 96, top: y, lh: 44, size: 28, weight: 700, color: P.b, maxW: 700 } ); }
		ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc( 70, y + 22, 9, 0, Math.PI * 2 ); ctx.fill();
		var t = nText( ctx, R, P, 96, y + 62, W - 160, CH - 118, o, { light: true, max: hasP ? 60 : 76, min: 36, maxLines: hasP ? 4 : 7, valign: 'top', by: !! R.by } );
		rect( ctx, 64, y + 62, 10, Math.max( 40, t.bottom - y - 62 ), P.a );
		nFoot( ctx, R, P, W, CH, A, { light: true, rule: true } );
	}
	function nHeadline( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 155 );
		ctx.save(); ctx.strokeStyle = hexA( '#FFFFFF', 0.045 ); ctx.lineWidth = 2;
		for ( var i = -CH; i < W; i += 36 ) { ctx.beginPath(); ctx.moveTo( i, CH ); ctx.lineTo( i + CH, 0 ); ctx.stroke(); }
		ctx.restore();
		nGlow( ctx, P, W * 0.9, CH * 0.1, CH * 0.6, 0.45 );
		logo( ctx, 64, 64, 200, '#FFFFFF', 'left', A );
		if ( R.breaking ) { nBadge( ctx, R.tag, W - 64 - 300, 58, 56 ); } else if ( R.tag ) { var pw = 0; ctx.font = fontStr( 600, 26, 'sans' ); pw = Math.round( width( ctx, R.tag ) ) + 56; nTag( ctx, R.tag, W - 64 - pw, 60, P, 'amber' ); }
		if ( R.quote ) { nQuote( ctx, 50, 150, 220, hexA( P.acc, 0.95 ) ); }
		var t = nText( ctx, R, P, 64, R.quote ? 330 : 190, W - 128, CH - 170, o, { max: 96, min: 52, maxLines: 6, by: !! R.by } );
		rect( ctx, 64, t.bottom + 30, 150, 10, P.acc );
		nFoot( ctx, R, P, W, CH, A, { rule: false } );
	}
	function nTicker( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, P.deep );
		nPhotoOr( ctx, R, 0, 0, W, CH, P );
		nTopShade( ctx, W, 220, 0.55 );
		shade( ctx, 0, CH * 0.45, W, CH * 0.55, [ [ 0, 'rgba(3,10,30,0)' ], [ 1, 'rgba(3,10,30,.55)' ] ] );
		logo( ctx, W - 56, 50, 190, '#FFFFFF', 'right', A );
		var hi = nHi( P, false, o ), r = fit( ctx, R.title, { w: W - 150, maxLines: 3, max: 58, min: 38, lh: 1.28 } );
		var stripH = 70, barH = r.lines.length * r.lineH + 64, barTop = CH - stripH - barH;
		var bw = nBadge( ctx, 'breaking' === o.type ? R.tag : 'ব্রেকিং', 0, barTop - 64, 64 );
		if ( 'breaking' !== o.type ) { R = Object.assign( {}, R, { meta: R.tag || R.meta } ); }
		if ( R.meta ) {
			ctx.font = fontStr( 700, 28, 'sans' );
			var mw = Math.round( width( ctx, R.meta ) ) + 40;
			rect( ctx, bw, barTop - 64, mw, 64, P.acc );
			line( ctx, R.meta, { x: bw + 20, top: barTop - 64, lh: 64, size: 28, weight: 700, color: P.accInk } );
		}
		rect( ctx, 0, barTop, W, barH, hexA( P.a, 0.96 ) );
		rect( ctx, 0, barTop, 14, barH, P.acc );
		drawFit( ctx, r, { x: 52, y: barTop + 32, w: W - 150, h: barH - 64, color: '#FFFFFF', hi: hi.hi, hiBg: hi.hiBg } );
		rect( ctx, 0, CH - stripH, W, stripH, P.deep );
		var cw = cta( ctx, R.cta, W - 40, CH - stripH + 11, { h: 48, size: 22, align: 'right', fill: P.acc, color: P.accInk, maxW: 440 } );
		line( ctx, watermark() + '  •  সবার আগে সর্বশেষ খবর', { x: 40, top: CH - stripH, lh: stripH, size: 25, weight: 600, color: P.tint, maxW: W - 120 - cw } );
	}
	function nAlert( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 160 );
		nGlow( ctx, P, W * 0.1, CH * 0.5, CH * 0.7, 0.35 );
		var tape = function ( y ) {
			ctx.save(); ctx.beginPath(); ctx.rect( 0, y, W, 24 ); ctx.clip(); rect( ctx, 0, y, W, 24, P.acc );
			ctx.fillStyle = P.deep; for ( var i = -40; i < W + 40; i += 56 ) { ctx.beginPath(); ctx.moveTo( i, y + 24 ); ctx.lineTo( i + 24, y ); ctx.lineTo( i + 50, y ); ctx.lineTo( i + 26, y + 24 ); ctx.closePath(); ctx.fill(); }
			ctx.restore();
		};
		tape( 0 );
		var bw = nBadge( ctx, 'breaking' === o.type ? R.tag : 'ব্রেকিং নিউজ', 64, 80, 76 );
		if ( R.meta ) { line( ctx, R.meta, { x: 64 + bw + 26, top: 80, lh: 76, size: 34, weight: 700, color: P.acc, maxW: W - bw - 180 } ); }
		if ( R.photo ) {
			var D = 200;
			circleImage( ctx, R.photo, W - 64 - D, 190, D, { rings: [ [ 10, P.acc ], [ 5, '#FFFFFF' ] ], focus: R.focus, zoom: R.zoom } );
		}
		var t = nText( ctx, R, P, 64, R.photo ? 420 : 210, W - 128, CH - 170, o, { max: 92, min: 52, maxLines: 6, by: !! R.by } );
		rect( ctx, 64, t.bottom + 28, 150, 10, '#D7261E' );
		nFoot( ctx, R, P, W, CH - 24, A, { logo: 'left', rule: false } );
		tape( CH - 24 );
	}
	function nVivid( ctx, W, CH, R, P, o, A, type ) {
		ctx.fillStyle = cssLinear( ctx, 135, 0, 0, W, CH, [ [ 0, P.b ], [ 0.55, P.a ], [ 1, P.deep ] ] ); ctx.fillRect( 0, 0, W, CH );
		var g = ctx.createRadialGradient( 0, 0, 0, 0, 0, CH * 0.7 ); g.addColorStop( 0, hexA( P.acc, 0.45 ) ); g.addColorStop( 1, hexA( P.acc, 0 ) );
		ctx.fillStyle = g; ctx.fillRect( 0, 0, W, CH );
		ctx.fillStyle = hexA( '#FFFFFF', 0.07 );
		[ [ W - 80, 120, 230 ], [ 120, CH - 160, 190 ], [ W - 200, CH - 60, 120 ] ].forEach( function ( c ) { ctx.beginPath(); ctx.arc( c[ 0 ], c[ 1 ], c[ 2 ], 0, Math.PI * 2 ); ctx.fill(); } );
		if ( 'birthday' === type ) { confetti( ctx, W, CH, 5, [ 120, 80, W - 120, CH - 120 ], 0.9 ); }
		var hasP = !! R.photo, y;
		if ( hasP ) {
			var x = 84, cy = 96, w = W - 168, h = Math.round( CH * 0.47 );
			ctx.save(); ctx.translate( x + w / 2, cy + h / 2 ); ctx.rotate( -0.035 );
			ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16; rfill( ctx, -w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 26, '#FFFFFF' ); ctx.shadowColor = 'transparent';
			rrect( ctx, -w / 2, -h / 2, w, h, 18 ); ctx.clip(); nPhotoOr( ctx, R, -w / 2, -h / 2, w, h, P );
			ctx.restore();
			if ( R.tag ) {
				ctx.save(); ctx.translate( 110, cy + h - 6 ); ctx.rotate( -0.06 );
				if ( R.breaking ) { nBadge( ctx, R.tag, 0, 0, 58 ); } else { nTag( ctx, R.tag, 0, 0, P, 'amber' ); }
				ctx.restore();
			}
			y = cy + h + 84;
		} else {
			y = 150;
			if ( R.showPerson ) { var D = Math.round( Math.min( 360, CH * 0.3 ) ); nPerson( ctx, R, P, W / 2 - D / 2, 110, D ); y = 110 + D + 50; }
			if ( R.tag ) { if ( 'birthday' === type ) { line( ctx, R.tag, { x: W / 2, top: y, lh: 76, size: 62, min: 36, weight: 700, fam: 'serif', color: P.acc, align: 'center', maxW: W - 160 } ); y += 92; } else { nTag( ctx, R.tag, W / 2, y, P, 'amber', 'center' ); y += 80; } }
			if ( R.quote && ! R.showPerson ) { nQuote( ctx, W / 2, y - 10, 200, P.acc, 'center' ); y += 150; }
		}
		var Rv = Object.assign( {}, R, { showPerson: false, tag: '' } );
		nText( ctx, Rv, P, 80, y, W - 160, CH - 126, o, { align: 'center', max: hasP ? 62 : 76, min: 38, maxLines: hasP ? 4 : 6, by: !! R.by } );
		nFoot( ctx, R, P, W, CH, A, { rule: false } );
	}
	function nPop( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, P.a );
		ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc( W - 10, CH - 10, 330, 0, Math.PI * 2 ); ctx.fill();
		ctx.fillStyle = P.mid; ctx.beginPath(); ctx.arc( 30, 60, 280, 0, Math.PI * 2 ); ctx.fill();
		ctx.fillStyle = hexA( P.soft, 0.55 ); ctx.beginPath(); ctx.arc( W - 120, 130, 70, 0, Math.PI * 2 ); ctx.fill();
		var hasP = !! R.photo, y = 72;
		if ( hasP ) {
			var x = 72, w = W - 144, h = Math.round( CH * 0.48 );
			rfill( ctx, x - 10, y - 10, w + 20, h + 20, 44, '#FFFFFF' );
			ctx.save(); rrect( ctx, x, y, w, h, 36 ); ctx.clip(); nPhotoOr( ctx, R, x, y, w, h, P ); ctx.restore();
			logo( ctx, W - 100, y + 26, 170, '#FFFFFF', 'right', A );
			if ( R.breaking ) { nBadge( ctx, R.tag, 100, y + h - 30, 58 ); } else if ( R.tag ) { nTag( ctx, R.tag, 100, y + h - 28, P, 'amber' ); }
			y += h + 72;
		} else { logo( ctx, 72, 72, 190, '#FFFFFF', 'left', A ); y = 200; if ( R.tag ) { nTag( ctx, R.tag, 72, 150, P, 'amber' ); y = 240; } }
		var t = nText( ctx, R, P, 72, y, W - 144, CH - 150, o, { max: hasP ? 64 : 84, min: 38, maxLines: hasP ? 4 : 6, valign: 'top', by: !! R.by } );
		rect( ctx, 72, t.bottom + 22, 180, 12, P.acc );
		var Rf = Object.assign( {}, R );
		nFoot( ctx, Rf, P, W, CH, A, { rule: false } );
	}
	function nCollage( ctx, W, CH, R, P, o, A, d, xo ) {
		var kind = xo.k || '4', tall = '2v' === kind || '4' === kind || '4b' === kind;
		var ph = Math.round( CH * ( tall ? 0.6 : 0.55 ) );
		nGrad( ctx, P, 0, ph, W, CH - ph, 165 );
		ctx.save(); ctx.beginPath(); ctx.rect( 0, ph, W, CH - ph ); ctx.clip(); ctx.globalAlpha = 0.3; ctx.fillStyle = P.mid; ctx.beginPath(); ctx.arc( W + 40, ph + ( CH - ph ) * 0.6, ( CH - ph ) * 0.8, 0, Math.PI * 2 ); ctx.fill(); ctx.restore();
		var tiles = collageTiles( d, A ).map( function ( t, i ) { return 0 === i && ! t.img ? null : t; } );
		nTiles( ctx, tiles, kind, 0, 0, W, ph, 8, +d.gallery_more || 0, P );
		nTopShade( ctx, W, 170, 0.45 );
		rect( ctx, 0, ph, W, 6, P.acc );
		logo( ctx, W - 56, 46, 180, '#FFFFFF', 'right', A );
		if ( R.tag ) { nTag( ctx, R.tag, 64, ph - 27, P, 'white' ); }
		nText( ctx, R, P, 64, ph + 58, W - 128, CH - 120, o, { max: 60, min: 38, maxLines: 3 } );
		nFoot( ctx, R, P, W, CH, A, {} );
	}
	/* 1200 × 630: photo / circle on the left, the block with the words on the right */
	function nLand( lay, ctx, W, CH, R, P, o, A, d, xo, type ) {
		var light = 'minimal' === lay || 'rule' === lay, lw = 560, x = lw + 56, w = W - x - 56;
		rect( ctx, 0, 0, W, CH, light ? '#FFFFFF' : P.a );
		if ( ! light ) { nGrad( ctx, P, lw, 0, W - lw, CH, 160 ); nGlow( ctx, P, W, 0, 420, 0.35 ); }
		var img = R.showPerson && R.person ? R.person : R.photo;
		if ( 'collage' === lay ) {
			var tiles = collageTiles( d, A ).map( function ( t, i ) { return 0 === i && ! t.img ? null : t; } );
			nTiles( ctx, tiles, xo.k || '4', 0, 0, lw, CH, 6, +d.gallery_more || 0, P );
		} else if ( ( 'circle' === lay || 'quote' === lay || R.showPerson ) && ( img || R.showPerson ) ) {
			nGrad( ctx, P, 0, 0, lw, CH, 120 );
			var D = 380;
			if ( R.showPerson ) { nPerson( ctx, R, P, ( lw - D ) / 2, ( CH - D ) / 2, D ); } else { circleImage( ctx, R.photo, ( lw - D ) / 2, ( CH - D ) / 2, D, { rings: [ [ 14, P.acc ], [ 7, '#FFFFFF' ] ], focus: R.focus, zoom: R.zoom } ); }
		} else if ( R.photo ) {
			if ( light ) { ctx.save(); rrect( ctx, 32, 32, lw - 48, CH - 64, 22 ); ctx.clip(); nPhotoOr( ctx, R, 32, 32, lw - 48, CH - 64, P ); ctx.restore(); } else { nPhotoOr( ctx, R, 0, 0, lw, CH, P ); }
		} else {
			nGrad( ctx, P, 0, 0, lw, CH, 120 );
			if ( R.quote ) { nQuote( ctx, lw / 2, 120, 320, P.acc, 'center' ); }
		}
		if ( ! light ) { rect( ctx, lw, 0, 8, CH, P.acc ); }
		logo( ctx, x, 46, 160, light ? P.b : '#FFFFFF', 'left', A );
		var tt = 116;
		if ( R.breaking ) { nBadge( ctx, R.tag, x, tt, 48 ); tt += 66; } else if ( R.tag ) { if ( light ) { nTag( ctx, R.tag, x, tt, P, 'line' ); tt += 54; } else { pill( ctx, R.tag, x, tt, { fill: P.acc, color: P.accInk, size: 22, h: 46 } ); tt += 64; } }
		var Rl = Object.assign( {}, R, { showPerson: false, msg: '' } );
		nText( ctx, Rl, P, x, tt, w, CH - 96, o, { light: light, max: 50, min: 30, maxLines: 5, by: !! R.by } );
		nFoot( ctx, R, P, W, CH, A, { light: light, left: x, rule: false, h: 80 } );
	}

	/* preset id → [layout, label, group, extra]. Ids are new for every type (never an existing preset or DAY theme). */
	var NIL = {
		nilblock: [ 'block', 'নীল ব্লক', 'common' ],
		nilchhaya: [ 'shade', 'নীল ছায়া', 'common' ],
		tirjok: [ 'diag', 'তির্যক নীল', 'common' ],
		stor: [ 'layer', 'দুই স্তর', 'common' ],
		minimal: [ 'minimal', 'মিনিমাল সাদা', 'minimal' ],
		rekha: [ 'rule', 'মিনিমাল রেখা', 'minimal' ],
		shirshok: [ 'text', 'শুধু শিরোনাম', 'minimal' ],
		tv: [ 'ticker', 'টিভি টিকার', 'breaking' ],
		jorur: [ 'alert', 'জরুরি সতর্কতা', 'breaking' ],
		brkblock: [ 'block', 'ব্রেকিং ব্লক', 'breaking', { badge: 1 } ],
		ujjol: [ 'vivid', 'উজ্জ্বল গ্রেডিয়েন্ট', 'vibrant', { pal: 'sky' } ],
		pop: [ 'pop', 'পপ রঙ', 'vibrant' ],
		prism: [ 'prism', 'প্রিজম', 'vibrant' ],
		gol: [ 'circle', 'গোল ছবি', 'circle' ],
		uktibox: [ 'quote', 'উদ্ধৃতি সংবাদ', 'circle' ],
		pashe: [ 'side', 'পাশে ছবি', 'circle' ],
		k2h: [ 'collage', 'পাশাপাশি দুই', 'collage', { k: '2h' } ],
		k2v: [ 'collage', 'ওপর-নিচ দুই', 'collage', { k: '2v' } ],
		k3: [ 'collage', 'বড় + দুই', 'collage', { k: '3' } ],
		k3c: [ 'collage', 'তিন কলাম', 'collage', { k: '3c' } ],
		k4: [ 'collage', 'চার ঘর', 'collage', { k: '4' } ],
		k4b: [ 'collage', 'বড় + তিন', 'collage', { k: '4b' } ],
		kvs: [ 'collage', 'মুখোমুখি (বনাম)', 'collage', { k: 'vs' } ],
		kgol: [ 'collage', 'ছবি + গোল ইনসেট', 'collage', { k: 'gol' } ]
	};
	var NIL_FOR = {
		news: Object.keys( NIL ),
		breaking: [ 'tv', 'jorur', 'brkblock', 'nilchhaya', 'tirjok', 'stor', 'minimal', 'rekha', 'shirshok', 'ujjol', 'pop', 'gol' ],
		feature: [ 'nilblock', 'nilchhaya', 'tirjok', 'stor', 'minimal', 'rekha', 'ujjol', 'pop', 'prism', 'gol', 'pashe', 'uktibox' ],
		opinion: [ 'nilblock', 'uktibox', 'pashe', 'nilchhaya', 'gol', 'minimal', 'rekha', 'shirshok', 'ujjol' ],
		literature: [ 'nilblock', 'pashe', 'minimal', 'rekha', 'nilchhaya', 'ujjol' ],
		poem: [ 'nilblock', 'minimal', 'nilchhaya', 'ujjol' ],
		morning: [ 'nilblock', 'nilchhaya', 'stor', 'ujjol', 'minimal' ],
		day: [ 'nilblock', 'gol', 'nilchhaya', 'ujjol', 'minimal' ],
		birthday: [ 'gol', 'ujjol', 'minimal' ],
		condolence: [ 'gol', 'minimal' ]
	};
	NIL_FOR.category = NIL_FOR.feature;
	NIL_FOR.quote = NIL_FOR.opinion;
	/* on these tabs a new layout opens the "সাধারণ" section instead of its own */
	var NIL_COMMON = { breaking: { tv: 1, jorur: 1, brkblock: 1 }, opinion: { uktibox: 1, pashe: 1 }, quote: { uktibox: 1, pashe: 1 }, birthday: { gol: 1, ujjol: 1 }, condolence: { gol: 1 }, day: { gol: 1 } };
	var NIL_LABEL = { opinion: { nilblock: 'নীল মতামত', uktibox: 'নীল উদ্ধৃতি', pashe: 'লেখকের ছবি পাশে' }, quote: { nilblock: 'নীল উক্তি', uktibox: 'উক্তি ও গোল ছবি', pashe: 'বক্তার ছবি পাশে' }, literature: { nilblock: 'নীল মলাট' }, poem: { nilblock: 'নীল রাত' }, birthday: { gol: 'নীল উৎসব' }, condolence: { gol: 'নীল-কালো শোক', minimal: 'সাদা শোক' } };
	function nilDraw( type, id, ctx, W, H, d, o, A ) {
		var spec = NIL[ id ], lay = spec[ 0 ], xo = spec[ 3 ] || {}, CH = H - ( o.ad ? STRIP_H : 0 );
		var R = nRoles( type, d, A, o ), P = 'condolence' === type ? NP.shok : npal( d, o, xo.pal );
		if ( 'condolence' === type ) { R.cta = ''; }
		if ( 1200 === W ) { nLand( lay, ctx, W, CH, R, P, o, A, d, xo, type ); return; }
		switch ( lay ) {
			case 'block': nBlock( ctx, W, CH, R, P, o, A, xo ); break;
			case 'shade': nShade( ctx, W, CH, R, P, o, A ); break;
			case 'diag': nDiag( ctx, W, CH, R, P, o, A, false ); break;
			case 'prism': nDiag( ctx, W, CH, R, P, o, A, true ); break;
			case 'layer': nLayers( ctx, W, CH, R, P, o, A ); break;
			case 'circle': nCircle( ctx, W, CH, R, P, o, A, type ); break;
			case 'quote': nQuoteNews( ctx, W, CH, R, P, o, A ); break;
			case 'side': nSide( ctx, W, CH, R, P, o, A ); break;
			case 'minimal': nMinimal( ctx, W, CH, R, P, o, A ); break;
			case 'rule': nRule( ctx, W, CH, R, P, o, A ); break;
			case 'text': nHeadline( ctx, W, CH, R, P, o, A ); break;
			case 'ticker': nTicker( ctx, W, CH, R, P, o, A ); break;
			case 'alert': nAlert( ctx, W, CH, R, P, o, A ); break;
			case 'vivid': nVivid( ctx, W, CH, R, P, o, A, type ); break;
			case 'pop': nPop( ctx, W, CH, R, P, o, A ); break;
			case 'collage': nCollage( ctx, W, CH, R, P, o, A, d, xo ); break;
		}
	}

	/* ================================================================== 2.4.4 · মিহা নিউজের নিজস্ব বিজ্ঞাপন (1080 × 120 strips)
	   Drawn here (sharp at any width, nothing to upload). Social links come from the theme (configure({ social })),
	   the campus title / address from configure({ campus: { title, url } }). */
	var HOUSE = {
		social: 'সোশ্যাল মিডিয়া', shikkha: 'শিক্ষা ও ক্যাম্পাস', campus: 'ক্যাম্পাস ও ক্যারিয়ার',
		web: 'ওয়েবসাইট', youtube: 'ইউটিউব চ্যানেল', whatsapp: 'হোয়াটসঅ্যাপ চ্যানেল'
	};
	var NETS = { facebook: '#1877F2', youtube: '#FF0000', instagram: '#DD2A7B', x: '#000000', whatsapp: '#25D366', telegram: '#229ED9' };
	function netIcon( ctx, net, cx, cy, r ) {
		ctx.save();
		if ( 'instagram' === net ) {
			var g = ctx.createLinearGradient( cx - r, cy + r, cx + r, cy - r );
			g.addColorStop( 0, '#F58529' ); g.addColorStop( 0.5, '#DD2A7B' ); g.addColorStop( 1, '#8134AF' ); ctx.fillStyle = g;
		} else { ctx.fillStyle = NETS[ net ] || '#1546B8'; }
		ctx.beginPath(); ctx.arc( cx, cy, r, 0, Math.PI * 2 ); ctx.fill();
		ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#FFFFFF'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
		var s = r / 34;
		if ( 'facebook' === net ) {
			ctx.font = '700 ' + Math.round( r * 1.45 ) + 'px Arial, Helvetica, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
			ctx.fillText( 'f', cx + r * 0.06, cy + r * 0.52 );
		} else if ( 'youtube' === net ) {
			ctx.beginPath(); ctx.moveTo( cx - 9 * s, cy - 13 * s ); ctx.lineTo( cx + 14 * s, cy ); ctx.lineTo( cx - 9 * s, cy + 13 * s ); ctx.closePath(); ctx.fill();
		} else if ( 'instagram' === net ) {
			ctx.lineWidth = 4 * s; rrect( ctx, cx - 17 * s, cy - 17 * s, 34 * s, 34 * s, 10 * s ); ctx.stroke();
			ctx.beginPath(); ctx.arc( cx, cy, 8 * s, 0, Math.PI * 2 ); ctx.stroke();
			ctx.beginPath(); ctx.arc( cx + 10 * s, cy - 10 * s, 2.6 * s, 0, Math.PI * 2 ); ctx.fill();
		} else if ( 'x' === net ) {
			ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.moveTo( cx - 12 * s, cy - 13 * s ); ctx.lineTo( cx + 12 * s, cy + 13 * s ); ctx.moveTo( cx + 12 * s, cy - 13 * s ); ctx.lineTo( cx - 12 * s, cy + 13 * s ); ctx.stroke();
		} else if ( 'whatsapp' === net ) {
			ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.arc( cx + 1 * s, cy - 1 * s, 15 * s, 0.7, Math.PI * 2 + 0.35 ); ctx.lineTo( cx - 15 * s, cy + 15 * s ); ctx.closePath(); ctx.stroke();
			ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.arc( cx + 1 * s, cy - 1 * s, 7 * s, Math.PI * 0.7, Math.PI * 1.25 ); ctx.stroke();
		} else if ( 'telegram' === net ) {
			ctx.beginPath(); ctx.moveTo( cx - 16 * s, cy - 1 * s ); ctx.lineTo( cx + 15 * s, cy - 13 * s ); ctx.lineTo( cx + 9 * s, cy + 14 * s ); ctx.lineTo( cx + 1 * s, cy + 6 * s ); ctx.lineTo( cx - 4 * s, cy + 12 * s ); ctx.lineTo( cx - 5 * s, cy + 4 * s ); ctx.closePath(); ctx.fill();
		}
		ctx.restore();
	}
	function houseSocial() {
		var list = Array.isArray( cfg().social ) ? cfg().social : [];
		var nets = list.map( function ( s ) { return Array.isArray( s ) ? s[ 0 ] : ( s && s.key ); } ).filter( function ( k ) { return !! NETS[ k ]; } );
		var handle = '';
		list.some( function ( s ) {
			var u = Array.isArray( s ) ? s[ 2 ] : ( s && s.url );
			var m = /^https?:\/\/[^\/]+\/(?:@)?([A-Za-z0-9_.\-]{3,40})\/?$/.exec( str( u ) );
			if ( m && ! /^(channel|c|user|profile\.php|groups|pages)$/i.test( m[ 1 ] ) ) { handle = '@' + m[ 1 ]; return true; }
			return false;
		} );
		return { nets: nets.length ? nets : [ 'facebook', 'youtube' ], handle: handle };
	}
	function shortUrl( u ) { return str( u ).replace( /^https?:\/\/(www\.)?/i, '' ).replace( /\/$/, '' ); }
	function houseAd( ctx, key, x, y, w, h ) {
		ctx.save();
		ctx.beginPath(); ctx.rect( x, y, w, h ); ctx.clip();
		ctx.translate( x, y );
		var k = h / 120; ctx.scale( k, k ); w = w / k; h = 120;
		var bg = function ( stops ) { ctx.fillStyle = cssLinear( ctx, 90, 0, 0, w, h, stops ); ctx.fillRect( 0, 0, w, h ); };
		var bubbles = function ( c ) { ctx.fillStyle = c; [ [ w * 0.62, -30, 90 ], [ w * 0.9, 130, 110 ], [ w * 0.3, 140, 60 ] ].forEach( function ( b ) { ctx.beginPath(); ctx.arc( b[ 0 ], b[ 1 ], b[ 2 ], 0, Math.PI * 2 ); ctx.fill(); } ); };
		var two = function ( a, b, x0, maxW, ca, cb ) {
			line( ctx, a, { x: x0, top: 14, lh: 54, size: 38, min: 26, weight: 700, fam: 'serif', color: ca || '#FFFFFF', maxW: maxW } );
			line( ctx, b, { x: x0, top: 68, lh: 38, size: 24, min: 18, weight: 600, color: cb || 'rgba(255,255,255,.88)', maxW: maxW } );
		};
		var right = function ( text, fill, ink ) {
			ctx.font = fontStr( 700, 26, 'sans' );
			var tw = Math.round( width( ctx, text ) ) + 56, px = w - 32 - tw;
			ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3; rfill( ctx, px, 32, tw, 56, 28, fill ); ctx.restore();
			line( ctx, text, { x: px + tw / 2, top: 32, lh: 56, size: 26, weight: 700, color: ink, align: 'center' } );
			return tw + 32;
		};
		var campus = cfg().campus || {}, site = watermark();
		if ( 'social' === key ) {
			bg( [ [ 0, '#0B2A6B' ], [ 0.55, '#1546B8' ], [ 1, '#5230CF' ] ] ); bubbles( 'rgba(255,255,255,.07)' );
			var so = houseSocial(), rw = right( so.handle || site, '#FFC20E', '#1B1400' );
			line( ctx, 'সঙ্গে থাকুন', { x: 40, top: 16, lh: 40, size: 26, weight: 700, color: '#FFC20E' } );
			var tw2 = line( ctx, 'সোশ্যাল মিডিয়ায় মিহা নিউজ', { x: 40, top: 52, lh: 54, size: 36, min: 26, weight: 700, fam: 'serif', color: '#FFFFFF', maxW: 470 } );
			var ix = 40 + Math.max( tw2, 300 ) + 46, room = w - rw - ix - 10, n = Math.max( 1, Math.min( so.nets.length, Math.floor( room / 84 ) ) );
			so.nets.slice( 0, n ).forEach( function ( net, i ) {
				ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc( ix + 36 + i * 84, 60, 38, 0, Math.PI * 2 ); ctx.fill();
				netIcon( ctx, net, ix + 36 + i * 84, 60, 33 );
			} );
		} else if ( 'shikkha' === key ) {
			bg( [ [ 0, '#0B3F94' ], [ 0.6, '#0A7FA8' ], [ 1, '#0EA58C' ] ] ); bubbles( 'rgba(255,255,255,.08)' );
			ctx.fillStyle = '#FFC20E'; ctx.beginPath(); ctx.arc( 78, 60, 44, 0, Math.PI * 2 ); ctx.fill();
			ctx.fillStyle = '#0B2A6B'; ctx.beginPath(); ctx.moveTo( 78, 36 ); ctx.lineTo( 112, 52 ); ctx.lineTo( 78, 68 ); ctx.lineTo( 44, 52 ); ctx.closePath(); ctx.fill();
			ctx.beginPath(); ctx.moveTo( 60, 61 ); ctx.lineTo( 60, 76 ); ctx.quadraticCurveTo( 78, 88, 96, 76 ); ctx.lineTo( 96, 61 ); ctx.lineTo( 78, 70 ); ctx.closePath(); ctx.fill();
			ctx.strokeStyle = '#0B2A6B'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo( 108, 54 ); ctx.lineTo( 108, 78 ); ctx.stroke();
			var rw2 = right( 'পড়ুন ' + ( campus.url ? shortUrl( campus.url ) : site ), '#FFC20E', '#1B1400' );
			two( str( campus.title ) || 'শিক্ষা ও ক্যাম্পাস', 'ভর্তি • পরীক্ষা • ফলাফল • বৃত্তি — সব খবর এক জায়গায়', 144, w - 144 - rw2 - 20 );
		} else if ( 'campus' === key ) {
			bg( [ [ 0, '#F97316' ], [ 0.5, '#E11D48' ], [ 1, '#7C3AED' ] ] ); bubbles( 'rgba(255,255,255,.1)' );
			ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( 78, 60, 44, 0, Math.PI * 2 ); ctx.fill();
			ctx.fillStyle = '#E11D48';
			ctx.beginPath(); ctx.moveTo( 50, 48 ); ctx.lineTo( 78, 32 ); ctx.lineTo( 106, 48 ); ctx.closePath(); ctx.fill();
			[ 56, 72, 88 ].forEach( function ( cx ) { ctx.fillRect( cx, 52, 10, 24 ); } ); ctx.fillRect( 50, 78, 56, 7 );
			var rw3 = right( 'এখনই পড়ুন', '#FFFFFF', '#C2185B' );
			two( 'ক্যাম্পাস ও ক্যারিয়ার', 'পড়াশোনা, নিয়োগ আর ক্যারিয়ারের খবর — প্রতিদিন মিহা নিউজে', 144, w - 144 - rw3 - 20 );
		} else if ( 'web' === key ) {
			bg( [ [ 0, '#071C4D' ], [ 0.6, '#1546B8' ], [ 1, '#2457CF' ] ] ); bubbles( 'rgba(255,255,255,.06)' );
			logo( ctx, 40, 38, 210, '#FFFFFF', 'left', null );
			rect( ctx, 278, 26, 5, 68, '#FFC20E' );
			var rw4 = right( site, '#FFC20E', '#1B1400' );
			two( 'সবার আগে, সঠিক খবর', 'দেশ-বিদেশের প্রতিদিনের সব খবর পড়ুন আমাদের ওয়েবসাইটে', 306, w - 306 - rw4 - 20 );
		} else if ( 'youtube' === key ) {
			bg( [ [ 0, '#111114' ], [ 0.7, '#2B0B0B' ], [ 1, '#5A0D0D' ] ] ); bubbles( 'rgba(255,0,0,.12)' );
			rfill( ctx, 34, 26, 96, 68, 20, '#FF0000' );
			ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo( 70, 44 ); ctx.lineTo( 98, 60 ); ctx.lineTo( 70, 76 ); ctx.closePath(); ctx.fill();
			var rw5 = right( 'সাবস্ক্রাইব করুন', '#FF0000', '#FFFFFF' );
			two( 'ভিডিওতে খবর দেখুন', 'মিহা নিউজের ইউটিউব চ্যানেলে — প্রতিদিনের ভিডিও খবর', 152, w - 152 - rw5 - 20, '#FFFFFF', '#FFC9C9' );
		} else if ( 'whatsapp' === key ) {
			bg( [ [ 0, '#064E45' ], [ 0.6, '#0B8A5F' ], [ 1, '#25D366' ] ] ); bubbles( 'rgba(255,255,255,.08)' );
			ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( 78, 60, 44, 0, Math.PI * 2 ); ctx.fill();
			netIcon( ctx, 'whatsapp', 78, 60, 38 );
			var rw6 = right( 'ফলো করুন', '#FFFFFF', '#0B7A4B' );
			two( 'খবর সরাসরি আপনার ফোনে', 'মিহা নিউজের হোয়াটসঅ্যাপ চ্যানেলে যুক্ত হোন', 144, w - 144 - rw6 - 20 );
		}
		ctx.restore();
	}

	/* ================================================================== 2.4.4 · লেয়ার (texts, arrows, marks, stickers, inset photos, blur)
	   opts.layers = [ { t, x, y, … } ]: x / y / w / h are % of the card's content area (the ad strips excluded), sizes are
	   px at 1080 wide. Drawn over the design (under the ad strips); each one leaves a hit region for the studio. */
	var STICKERS = {
		live: [ 'লাইভ', '#D7261E', '#FFFFFF', 'dot' ], breaking: [ 'ব্রেকিং', '#D7261E', '#FFFFFF' ], exclusive: [ 'এক্সক্লুসিভ', '#FFC20E', '#1B1400' ],
		update: [ 'আপডেট', '#1546B8', '#FFFFFF' ], video: [ 'ভিডিও', '#0B0F18', '#FFFFFF', 'play' ], viral: [ 'ভাইরাল', '#7C3AED', '#FFFFFF' ],
		new: [ 'নতুন', '#0E9F6E', '#FFFFFF' ], photo: [ 'ছবির গল্প', '#0B2A6B', '#FFFFFF' ],
		fake: [ 'ভুয়া', '#D7261E', '', 'stamp' ], true: [ 'সত্য', '#0E9F6E', '', 'stamp' ], mislead: [ 'বিভ্রান্তিকর', '#EA580C', '', 'stamp' ]
	};
	var MARKS = { num: 'নম্বর', pin: 'পিন', target: 'লক্ষ্য', star: 'তারা', check: 'ঠিক', cross: 'ভুল', warn: 'সতর্কতা', q: 'প্রশ্ন', heart: 'হৃদয়' };
	function lyText( ctx, l, x, y, k ) {
		var size = Math.max( 12, ( +l.size || 44 ) * k ), fam = 'serif' === l.fam ? 'serif' : 'sans', wt = 'serif' === fam ? 700 : ( l.bold ? 700 : 600 );
		var lines = String( l.text || '' ).replace( /\r/g, '' ).split( '\n' ).map( function ( s ) { return s.trim(); } );
		if ( ! lines.join( '' ) ) { lines = [ 'লেখা' ]; }
		ctx.font = fontStr( wt, size, fam );
		var lh = Math.round( size * 1.3 ), tw = Math.max.apply( null, lines.map( function ( s ) { return width( ctx, s ); } ) ), th = lh * lines.length;
		var bgk = l.bg || 'none', pad = 'none' === bgk || 'shadow' === bgk || 'outline' === bgk ? 0 : size * 0.42, bw = tw + 2 * pad * 1.3, bh = th + 2 * pad * 0.7;
		ctx.translate( x, y ); if ( l.rot ) { ctx.rotate( l.rot * Math.PI / 180 ); }
		if ( 'box' === bgk || 'pill' === bgk ) {
			ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = size * 0.4; ctx.shadowOffsetY = size * 0.08;
			rfill( ctx, -bw / 2, -bh / 2, bw, bh, 'pill' === bgk ? bh / 2 : size * 0.22, l.bgc || '#0B2A6B' ); ctx.restore();
		}
		ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
		lines.forEach( function ( s, i ) {
			var by = baseline( ctx, -th / 2 + i * lh, lh ), lx = -width( ctx, s ) / 2, on = false;
			s.split( '**' ).forEach( function ( p, j ) {
				if ( j ) { on = ! on; }
				if ( ! p ) { return; }
				if ( 'shadow' === bgk ) { ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = size * 0.06; }
				if ( 'outline' === bgk ) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max( 3, size * 0.16 ); ctx.strokeStyle = l.bgc || '#0B1E3F'; ctx.strokeText( p, lx, by ); }
				ctx.fillStyle = on ? ( l.hi || '#FFC20E' ) : ( l.color || '#FFFFFF' ); ctx.fillText( p, lx, by );
				lx += ctx.measureText( p ).width;
			} );
			ctx.shadowColor = 'transparent';
		} );
		return [ x - bw / 2, y - bh / 2, bw, bh ];
	}
	function arrowHead( ctx, x, y, ang, s, color ) {
		ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo( x, y );
		ctx.lineTo( x - s * Math.cos( ang - 0.45 ), y - s * Math.sin( ang - 0.45 ) ); ctx.lineTo( x - s * Math.cos( ang + 0.45 ), y - s * Math.sin( ang + 0.45 ) );
		ctx.closePath(); ctx.fill();
	}
	function lyArrow( ctx, l, W, CH, k ) {
		var x1 = l.x / 100 * W, y1 = l.y / 100 * CH, x2 = ( +l.x2 || l.x + 15 ) / 100 * W, y2 = ( isFinite( +l.y2 ) ? +l.y2 : l.y ) / 100 * CH;
		var lw = Math.max( 3, ( +l.size || 12 ) * k ), color = l.color || '#FFC20E', len = Math.hypot( x2 - x1, y2 - y1 ) || 1, head = lw * 3.2;
		var bend = ( +l.curve || 0 ) * len * 0.35, mx = ( x1 + x2 ) / 2 - ( y2 - y1 ) / len * bend, my = ( y1 + y2 ) / 2 + ( x2 - x1 ) / len * bend;
		var endAng = Math.atan2( y2 - my, x2 - mx ), startAng = Math.atan2( y1 - my, x1 - mx );
		var ex = x2 - Math.cos( endAng ) * head * 0.7, ey = y2 - Math.sin( endAng ) * head * 0.7;
		var sx = l.both ? x1 - Math.cos( startAng ) * head * 0.7 : x1, sy = l.both ? y1 - Math.sin( startAng ) * head * 0.7 : y1;
		var stroke = function ( c, wd ) { ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo( sx, sy ); ctx.quadraticCurveTo( mx, my, ex, ey ); ctx.stroke(); };
		if ( false !== l.outline ) {
			stroke( 'rgba(255,255,255,.95)', lw + 8 * k );
			arrowHead( ctx, x2 + Math.cos( endAng ) * 4 * k, y2 + Math.sin( endAng ) * 4 * k, endAng, head + 9 * k, 'rgba(255,255,255,.95)' );
			if ( l.both ) { arrowHead( ctx, x1 + Math.cos( startAng ) * 4 * k, y1 + Math.sin( startAng ) * 4 * k, startAng, head + 9 * k, 'rgba(255,255,255,.95)' ); }
		}
		stroke( color, lw ); arrowHead( ctx, x2, y2, endAng, head, color );
		if ( l.both ) { arrowHead( ctx, x1, y1, startAng, head, color ); }
		var p = head + 10;
		return [ Math.min( x1, x2, mx ) - p, Math.min( y1, y2, my ) - p, Math.abs( x2 - x1 ) + 2 * p + Math.abs( bend ), Math.abs( y2 - y1 ) + 2 * p + Math.abs( bend ) ];
	}
	function lyShape( ctx, l, W, CH, k ) {
		var w = ( +l.w || 20 ) / 100 * W, h = ( +l.h || 20 ) / 100 * CH, x = l.x / 100 * W - w / 2, y = l.y / 100 * CH - h / 2, lw = Math.max( 2, ( +l.size || 8 ) * k ), color = l.color || '#FFC20E';
		var path = function () { ctx.beginPath(); if ( 'rect' === l.s ) { rrect( ctx, x, y, w, h, Math.min( w, h ) * 0.08 ); } else { ctx.ellipse( x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2 ); } };
		if ( 'spot' === l.s ) {
			ctx.save(); ctx.beginPath(); ctx.rect( 0, 0, W, CH ); ctx.ellipse( x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2 );
			ctx.fillStyle = 'rgba(3,8,20,' + ( isFinite( +l.dim ) ? +l.dim : 0.6 ) + ')'; ctx.fill( 'evenodd' ); ctx.restore();
		}
		if ( l.fill ) { path(); ctx.fillStyle = hexA( color, 0.22 ); ctx.fill(); }
		if ( l.dash ) { ctx.setLineDash( [ lw * 2.2, lw * 1.4 ] ); }
		path(); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = lw + 5 * k; ctx.stroke();
		path(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
		ctx.setLineDash( [] );
		return [ x - lw, y - lw, w + 2 * lw, h + 2 * lw ];
	}
	function star( ctx, x, y, r, inner ) { ctx.beginPath(); for ( var q = 0; q < 10; q++ ) { var a = -Math.PI / 2 + q * Math.PI / 5, rr = q % 2 ? r * ( inner || 0.45 ) : r; ctx.lineTo( x + Math.cos( a ) * rr, y + Math.sin( a ) * rr ); } ctx.closePath(); }
	function lyMark( ctx, l, x, y, k ) {
		var s = Math.max( 16, ( +l.size || 80 ) * k ), r = s / 2, color = l.color || '#D7261E';
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = s * 0.18; ctx.shadowOffsetY = s * 0.05;
		var disc = function ( c ) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc( x, y, r, 0, Math.PI * 2 ); ctx.fill(); };
		var ring = function () { ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max( 2, s * 0.07 ); ctx.beginPath(); ctx.arc( x, y, r - ctx.lineWidth / 2, 0, Math.PI * 2 ); ctx.stroke(); };
		var glyph = function ( t, f ) { ctx.shadowColor = 'transparent'; line( ctx, t, { x: x, top: y - r, lh: s, size: Math.round( s * ( f || 0.56 ) ), weight: 700, color: '#FFFFFF', align: 'center' } ); };
		switch ( l.s ) {
			case 'pin':
				ctx.fillStyle = color; ctx.beginPath(); ctx.arc( x, y - r * 0.35, r * 0.62, Math.PI * 0.85, Math.PI * 0.15 ); ctx.lineTo( x, y + r ); ctx.closePath(); ctx.fill();
				ctx.shadowColor = 'transparent'; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( x, y - r * 0.35, r * 0.26, 0, Math.PI * 2 ); ctx.fill(); break;
			case 'target':
				ctx.shadowColor = 'transparent'; ctx.lineWidth = Math.max( 3, s * 0.08 );
				[ 1, 0.62 ].forEach( function ( f ) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = Math.max( 3, s * 0.08 ) + 4; ctx.beginPath(); ctx.arc( x, y, r * f, 0, Math.PI * 2 ); ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = Math.max( 3, s * 0.08 ); ctx.stroke(); } );
				ctx.fillStyle = color; ctx.beginPath(); ctx.arc( x, y, r * 0.2, 0, Math.PI * 2 ); ctx.fill(); break;
			case 'star': ctx.fillStyle = color; star( ctx, x, y, r ); ctx.fill(); break;
			case 'check':
				disc( color ); ring(); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = s * 0.12; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
				ctx.beginPath(); ctx.moveTo( x - r * 0.42, y + r * 0.02 ); ctx.lineTo( x - r * 0.1, y + r * 0.34 ); ctx.lineTo( x + r * 0.45, y - r * 0.32 ); ctx.stroke(); break;
			case 'cross':
				disc( color ); ring(); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = s * 0.12; ctx.lineCap = 'round';
				ctx.beginPath(); ctx.moveTo( x - r * 0.36, y - r * 0.36 ); ctx.lineTo( x + r * 0.36, y + r * 0.36 ); ctx.moveTo( x + r * 0.36, y - r * 0.36 ); ctx.lineTo( x - r * 0.36, y + r * 0.36 ); ctx.stroke(); break;
			case 'warn':
				ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo( x, y - r ); ctx.lineTo( x + r, y + r * 0.82 ); ctx.lineTo( x - r, y + r * 0.82 ); ctx.closePath(); ctx.fill();
				glyph( '!', 0.6 ); break;
			case 'q': disc( color ); ring(); glyph( '?', 0.62 ); break;
			case 'heart':
				ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo( x, y + r * 0.85 );
				ctx.bezierCurveTo( x - r * 1.25, y - r * 0.05, x - r * 0.6, y - r * 1.05, x, y - r * 0.38 ); ctx.bezierCurveTo( x + r * 0.6, y - r * 1.05, x + r * 1.25, y - r * 0.05, x, y + r * 0.85 ); ctx.fill(); break;
			default: disc( color ); ring(); glyph( bnDigits( l.n || 1 ), 0.54 );
		}
		ctx.restore();
		return [ x - r, y - r, s, s ];
	}
	function lySticker( ctx, l, x, y, k ) {
		var st = STICKERS[ l.s ] || STICKERS.live, size = Math.max( 14, ( +l.size || 40 ) * k ), text = str( l.text ) || st[ 0 ];
		ctx.translate( x, y ); ctx.rotate( ( isFinite( +l.rot ) ? +l.rot : ( 'stamp' === st[ 3 ] ? -10 : 0 ) ) * Math.PI / 180 );
		ctx.font = fontStr( 700, size, 'sans' );
		var tw = width( ctx, text ), ic = 'dot' === st[ 3 ] || 'play' === st[ 3 ] ? size * 0.9 : 0, h = size * 1.7, w = tw + size * 1.3 + ic;
		if ( 'stamp' === st[ 3 ] ) {
			h = size * 1.9; w = tw + size * 1.6;
			ctx.fillStyle = hexA( st[ 1 ], 0.12 ); rrect( ctx, -w / 2, -h / 2, w, h, size * 0.25 ); ctx.fill();
			ctx.strokeStyle = st[ 1 ]; ctx.lineWidth = size * 0.12; rrect( ctx, -w / 2, -h / 2, w, h, size * 0.25 ); ctx.stroke();
			ctx.lineWidth = size * 0.05; rrect( ctx, -w / 2 + size * 0.2, -h / 2 + size * 0.2, w - size * 0.4, h - size * 0.4, size * 0.15 ); ctx.stroke();
			line( ctx, text, { x: 0, top: -h / 2, lh: h, size: size, weight: 700, color: st[ 1 ], align: 'center' } );
		} else {
			ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = size * 0.4; ctx.shadowOffsetY = size * 0.08; rfill( ctx, -w / 2, -h / 2, w, h, size * 0.28, st[ 1 ] ); ctx.restore();
			var tx = -w / 2 + size * 0.65;
			if ( 'dot' === st[ 3 ] ) { ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( tx + size * 0.3, 0, size * 0.22, 0, Math.PI * 2 ); ctx.fill(); tx += ic; }
			if ( 'play' === st[ 3 ] ) { ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo( tx + size * 0.08, -size * 0.32 ); ctx.lineTo( tx + size * 0.62, 0 ); ctx.lineTo( tx + size * 0.08, size * 0.32 ); ctx.closePath(); ctx.fill(); tx += ic; }
			line( ctx, text, { x: tx, top: -h / 2, lh: h, size: size, weight: 700, color: st[ 2 ] } );
		}
		return [ x - w / 2, y - h / 2, w, h ];
	}
	function lyInset( ctx, l, img, x, y, W, k ) {
		var D = Math.max( 40, ( +l.size || 28 ) / 100 * W ), s = l.s || 'circle', ring = l.ring || '#FFC20E', rw = Math.max( 4, D / 26 );
		var px = x - D / 2, py = y - D / 2, path = function ( pad ) {
			ctx.beginPath();
			if ( 'circle' === s ) { ctx.arc( x, y, D / 2 + pad, 0, Math.PI * 2 ); } else { rrect( ctx, px - pad, py - pad, D + 2 * pad, D + 2 * pad, 'round' === s ? D * 0.14 + pad : pad * 0.4 ); }
		};
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = D * 0.08; ctx.shadowOffsetY = D * 0.02;
		if ( 'none' !== ring ) { path( rw * 2.2 ); ctx.fillStyle = ring; ctx.fill(); }
		ctx.shadowColor = 'transparent'; path( rw ); ctx.fillStyle = '#FFFFFF'; ctx.fill();
		ctx.restore();
		ctx.save(); path( 0 ); ctx.clip();
		if ( ! cover( ctx, img, px, py, D, D, l.focus, l.zoom ) ) { placeholder( ctx, px, py, D, D ); }
		ctx.restore();
		var bh = 0;
		if ( str( l.label ) ) {
			var fs = Math.max( 16, D * 0.11 );
			ctx.font = fontStr( 700, fs, 'sans' );
			var lw = Math.min( width( ctx, str( l.label ) ) + fs * 1.4, W * 0.6 ), lh = fs * 1.7;
			rfill( ctx, x - lw / 2, py + D + rw * 2.2 - lh * 0.3, lw, lh, lh / 2, '#0B2A6B' );
			line( ctx, l.label, { x: x, top: py + D + rw * 2.2 - lh * 0.3, lh: lh, size: fs, weight: 700, color: '#FFFFFF', align: 'center', maxW: lw - fs } );
			bh = lh * 0.7;
		}
		var p = rw * 2.2;
		return [ px - p, py - p, D + 2 * p, D + 2 * p + bh ];
	}
	function lyBlur( ctx, l, W, CH ) {
		var w = ( +l.w || 18 ) / 100 * W, h = ( +l.h || 14 ) / 100 * CH, x = l.x / 100 * W - w / 2, y = l.y / 100 * CH - h / 2;
		var m = ctx.getTransform ? ctx.getTransform() : { a: 1, d: 1, e: 0, f: 0 };
		var amt = Math.max( 4, +l.amount || 16 ), pixel = 'pixel' === l.mode || ! ( 'filter' in ctx );
		var cv = ctx.canvas, pad = pixel ? 0 : amt * 2;
		var sx = Math.max( 0, Math.round( ( x - pad ) * m.a + m.e ) ), sy = Math.max( 0, Math.round( ( y - pad ) * m.d + m.f ) );
		var sw = Math.min( cv.width - sx, Math.round( ( w + 2 * pad ) * m.a ) ), sh = Math.min( cv.height - sy, Math.round( ( h + 2 * pad ) * m.d ) );
		if ( sw < 2 || sh < 2 ) { return [ x, y, w, h ]; }
		var tmp = doc.createElement( 'canvas' ); tmp.width = sw; tmp.height = sh;
		tmp.getContext( '2d' ).drawImage( cv, sx, sy, sw, sh, 0, 0, sw, sh );
		ctx.save(); ctx.beginPath();
		if ( 'ellipse' === l.s ) { ctx.ellipse( x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2 ); } else { rrect( ctx, x, y, w, h, Math.min( w, h ) * 0.08 ); }
		ctx.clip();
		var dx = ( sx - m.e ) / m.a, dy = ( sy - m.f ) / m.d, dw = sw / m.a, dh = sh / m.d;
		if ( pixel ) {
			var cell = Math.max( 4, amt * 0.9 ), small = doc.createElement( 'canvas' );
			small.width = Math.max( 1, Math.round( sw / cell ) ); small.height = Math.max( 1, Math.round( sh / cell ) );
			small.getContext( '2d' ).drawImage( tmp, 0, 0, small.width, small.height );
			ctx.imageSmoothingEnabled = false; ctx.drawImage( small, dx, dy, dw, dh ); ctx.imageSmoothingEnabled = true;
		} else {
			ctx.filter = 'blur(' + amt + 'px)'; ctx.drawImage( tmp, dx, dy, dw, dh ); ctx.filter = 'none';
		}
		ctx.restore();
		return [ x, y, w, h ];
	}
	function drawLayers( ctx, W, CH, list, imgs ) {
		var k = W / 1080;
		( list || [] ).forEach( function ( l, i ) {
			if ( ! l || l.hidden ) { return; }
			var x = ( +l.x || 0 ) / 100 * W, y = ( +l.y || 0 ) / 100 * CH, bb = null;
			ctx.save();
			try {
				switch ( l.t ) {
					case 'text': bb = lyText( ctx, l, x, y, k ); break;
					case 'arrow': bb = lyArrow( ctx, l, W, CH, k ); break;
					case 'shape': bb = lyShape( ctx, l, W, CH, k ); break;
					case 'mark': bb = lyMark( ctx, l, x, y, k ); break;
					case 'sticker': bb = lySticker( ctx, l, x, y, k ); break;
					case 'inset': bb = lyInset( ctx, l, imgs && imgs[ i ], x, y, W, k ); break;
					case 'blur': bb = lyBlur( ctx, l, W, CH ); break;
				}
			} catch ( e ) { /* one broken layer never stops the card */ }
			ctx.restore();
			if ( bb ) { reg( ctx, 'layer', i, bb[ 0 ], bb[ 1 ], bb[ 2 ], bb[ 3 ] ); }
		} );
	}
	/* small "ছবি: …" credit on the main photo (bottom right of its first hit region) */
	function photoCredit( ctx, text ) {
		text = str( text );
		if ( ! text || ! REG ) { return; }
		var r = null;
		REG.some( function ( g ) { if ( 'photo' === g.k && 0 === g.i && g.w > 200 ) { r = g; return true; } return false; } );
		if ( ! r ) { return; }
		var m = ctx.getTransform ? ctx.getTransform() : { a: 1, d: 1, e: 0, f: 0 }, x = ( r.x + r.w - m.e ) / m.a, y = ( r.y + r.h - m.f ) / m.d;
		var t = /^ছবি\s*[:ঃ]/.test( text ) ? text : 'ছবি: ' + text;
		ctx.font = fontStr( 600, 20, 'sans' );
		var w = Math.min( r.w * 0.8, width( ctx, t ) + 26 );
		ctx.fillStyle = 'rgba(4,10,28,.62)'; rrect( ctx, x - w - 14, y - 46, w, 32, 16 ); ctx.fill();
		line( ctx, t, { x: x - w / 2 - 14, top: y - 46, lh: 32, size: 20, weight: 600, color: '#FFFFFF', align: 'center', maxW: w - 20 } );
	}
	/* logo moved by the studio: drawn once in a corner, white on dark backgrounds, blue on light ones */
	function logoCorner( ctx, W, CH, L, A ) {
		var pos = L.pos, w = Math.round( ( L.seen ? L.seen.w : 190 ) * ( L.scale || 1 ) ), h = Math.round( w * 44 / 252 ), m = 48;
		var x = /l$/.test( pos ) ? m : ( /r$/.test( pos ) ? W - m - w : ( W - w ) / 2 ), y = /^t/.test( pos ) ? m : CH - 78 - h; /* bottom: above the designs' date / button row */
		var t = ctx.getTransform ? ctx.getTransform() : { e: 0, f: 0 };
		var lumv = regionLum( ctx, x + t.e, y + t.f, w, h ), plate = 'plate' === L.style;
		if ( plate ) {
			ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.22)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 3;
			rfill( ctx, x - 20, y - 14, w + 40, h + 28, Math.min( 18, h * 0.4 ), '#FFFFFF' ); ctx.restore();
		}
		var light = plate || ( null !== lumv && lumv > 0.55 );
		var saved = LOGO; LOGO = null;
		logo( ctx, x, y, w, light ? brand().primary : '#FFFFFF', 'left', A );
		LOGO = saved;
	}
	function frameBorder( ctx, W, CH, b ) {
		if ( ! b || ! b.color || 'none' === b.color ) { return; }
		var lw = Math.max( 4, +b.width || 14 );
		ctx.strokeStyle = b.color; ctx.lineWidth = lw; ctx.strokeRect( lw / 2, lw / 2, W - lw, CH - lw );
		if ( b.inner ) { ctx.strokeStyle = b.inner; ctx.lineWidth = Math.max( 2, lw / 4 ); ctx.strokeRect( lw * 1.6, lw * 1.6, W - lw * 3.2, CH - lw * 3.2 ); }
	}

	var XDRAW = {
		opinion: { kagoj: opinionX, potrika: opinionX, moncho: opinionX, uddhriti: opinionX, kolam: opinionY, lalrekha: opinionY, shobuj: opinionY, chhobi: opinionY },
		literature: { diary: literatureX, split: literatureX, kalo: literatureX },
		category: { rongpata: categoryX, kona: categoryX, chhapa: categoryX },
		feature: { dheu: function ( ctx, W, H, d, o, A ) {
			if ( 1200 === W ) { landscape( 'feature', ctx, W, H, d, Object.assign( {}, o, { preset: 'shade' } ), A ); } else { newsWave( ctx, W, H, Object.assign( {}, d, { category: d.kicker } ), o, A, false ); }
		} }
	};

	/* ================================================================== 2.4.14 · উক্তি কার্ড (round 46)
	   Eighteen quote photocards, each with its own way of placing the speaker's photo (circle with a ring, half
	   split, diagonal cut, arch window, duotone, polaroid, cinema fade, side strip with a name plate, hexagon, blob,
	   torn paper, newspaper clipping, frosted glass, giant quote glyph, magazine cover, minimal signature, black and
	   gold, speech bubble). Text: the quote (any length, never cut: the size steps down until every word fits),
	   speaker, পদবি and an optional source/date line; the Meeha logo and meeha.news on every card. Shades follow
	   opts.palette (Meeha blue when 'auto'); opts.accent (#rrggbb, e.g. the photo's own colour) replaces the warm
	   accent. data.speaker_focus {x,y} (0–100) and data.speaker_zoom crop the photo (the studio's smart focus). */
	var UK_BLUE = { label: 'মিহা নীল', a: '#013A75', b: '#025AB2', deep: '#012448', mid: '#0A6FD1', soft: '#5FA4EA', acc: '#FFC20E', accInk: '#1B1400', tint: '#CFE3F8' };
	var BRANDP = false, brandPath = null;
	function ukPal( d, o ) {
		var P = Object.assign( {}, o.palette && NP[ o.palette ] && 'shok' !== o.palette ? NP[ o.palette ] : UK_BLUE );
		if ( hexOk( o.accent ) ) { P.acc = o.accent; P.accInk = lum( o.accent ) > 0.33 ? '#141414' : '#FFFFFF'; }
		return P;
	}
	function ukRoles( d, A ) {
		var q = strKeepNl( d.text ).replace( /^[“"'‘«]+\s*/, '' ).replace( /\s*[”"'’»]+$/, '' );
		var f = d.speaker_focus && isFinite( d.speaker_focus.x ) ? d.speaker_focus : { x: 50, y: 38 };
		return { q: q, len: unmark( q ).length, name: str( d.speaker ), role: str( d.role ), src: str( d.source ), tag: str( d.type_label ) || 'উক্তি',
			img: A.speakerPhoto || null, pf: f, pz: +d.speaker_zoom || 1,
			img2: A.secondPhoto || null, pf2: d.second_focus && isFinite( d.second_focus.x ) ? d.second_focus : { x: 50, y: 38 }, pz2: +d.second_zoom || 1 };
	}
	/* the quote fitted into w × h: as big as it can be, and never cut — below `min` it keeps stepping down */
	function ukFit( ctx, text, s ) {
		var long = unmark( text ).length > 230;
		var base = Object.assign( { maxLines: 40, lh: long ? 1.5 : 1.42, fam: 'serif', weight: 700 }, s );
		var r = fit( ctx, text, base ), mn = base.min;
		while ( r.truncated && mn > 16 ) { mn -= 2; r = fit( ctx, text, Object.assign( {}, base, { max: mn, min: mn, fixed: true } ) ); }
		return r;
	}
	function ukText( ctx, R, box, c ) {
		var mx = c.max || 66; if ( R.len < 110 ) { mx = Math.round( mx * ( R.len < 60 ? 1.32 : 1.15 ) ); }
		var r = ukFit( ctx, c.wrap ? '“' + R.q + '”' : R.q, { w: box.w, h: box.h, max: mx, min: c.min || 30, fam: c.fam, weight: c.weight, lh: c.lh } );
		var spec = { x: box.x, y: box.y, w: box.w, h: box.h, valign: c.valign || 'middle', align: c.align || 'left', color: c.ink, hi: c.hi, hiBg: c.hiBg };
		if ( 'bottom' === c.valign ) { spec.bottom = box.y + box.h; }
		return drawFit( ctx, r, spec );
	}
	function ukWhoH( R, s ) { s = s || 1; return Math.round( ( R.name ? 52 : 0 ) * s + ( R.role ? 38 : 0 ) * s + ( R.src ? 34 : 0 ) * s ); }
	function ukWho( ctx, R, x, top, maxW, c, align, s ) {
		s = s || 1;
		var y = top, al = align || 'left';
		if ( R.name ) { line( ctx, R.name, { x: x, top: y, lh: 52 * s, size: Math.round( ( c.nameSize || 40 ) * s ), min: 24, weight: c.nameFam === 'lit' ? 400 : 700, fam: c.nameFam || 'serif', color: c.name, maxW: maxW, align: al } ); y += 52 * s; }
		if ( R.role ) { line( ctx, R.role, { x: x, top: y, lh: 38 * s, size: Math.round( 27 * s ), min: 18, weight: 400, color: c.role, maxW: maxW, align: al } ); y += 38 * s; }
		if ( R.src ) { line( ctx, R.src, { x: x, top: y, lh: 34 * s, size: Math.round( 22 * s ), min: 17, weight: 400, color: c.src || c.role, maxW: maxW, align: al } ); y += 34 * s; }
		return y;
	}
	function ukPill( ctx, text, x, top, align, o ) {
		if ( ! str( text ) ) { return 0; }
		ctx.font = fontStr( 600, 24, 'sans' );
		var w = Math.round( width( ctx, text ) ) + 56;
		if ( 'right' === align ) { x -= w; } else if ( 'center' === align ) { x -= w / 2; }
		pill( ctx, text, x, top, { fill: o.fill, color: o.color, border: o.border, size: 24, h: 48 } );
		return w;
	}
	function ukSite( ctx, x, top, color, align ) { line( ctx, watermark(), { x: x, top: top, lh: 32, size: 22, weight: 600, color: color, align: align || 'left' } ); }
	function ukMark( ctx, x, top, size, color, align, close ) { line( ctx, close ? '”' : '“', { x: x, top: top, lh: size * 0.86, size: size, weight: 700, fam: 'georgia', color: color, align: align || 'left' } ); }
	function ukBadge( ctx, cx, cy, r, fill, ink ) {
		ctx.fillStyle = fill; ctx.beginPath(); ctx.arc( cx, cy, r, 0, Math.PI * 2 ); ctx.fill();
		line( ctx, '“', { x: cx, top: cy - r * 0.62, lh: r * 2, size: Math.round( r * 2.1 ), weight: 700, fam: 'georgia', color: ink, align: 'center' } );
	}
	/* the photo into a box (the caller clips); no photo → the brand gradient and the speaker's initial */
	function ukImg( ctx, R, P, x, y, w, h, gray ) {
		x = Math.round( x ); y = Math.round( y ); w = Math.round( w ); h = Math.round( h );
		if ( R.img && w > 0 && h > 0 ) {
			if ( gray ) { ctx.drawImage( grayscaleCopy( R.img, w, h, R.pf, R.pz ), x, y, w, h ); } else { cover( ctx, R.img, x, y, w, h, R.pf, R.pz ); }
			return true;
		}
		ctx.fillStyle = cssLinear( ctx, 160, x, y, w, h, [ [ 0, gray ? '#9A9A9A' : P.mid ], [ 1, gray ? '#4A4A4A' : P.deep ] ] ); ctx.fillRect( x, y, w, h );
		var ini = firstGrapheme( R.name );
		if ( ini ) {
			var sz = Math.round( Math.min( w, h ) * 0.46 );
			ctx.font = fontStr( 700, sz, 'serif' ); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.textAlign = 'center';
			ctx.fillText( ini, x + w / 2, baseline( ctx, y + ( h - sz * 1.3 ) / 2, sz * 1.3 ) );
		}
		return false;
	}
	function ukCircle( ctx, R, P, x, y, D, rings ) {
		circleImage( ctx, R.img, x, y, D, { rings: rings || [], name: R.name, monoBg: P.mid, monoInk: '#FFFFFF', focus: R.pf, zoom: R.pz } );
	}
	function ukRand( seed ) { var s = seed % 2147483647 || 7; return function () { s = ( s * 16807 ) % 2147483647; return ( s - 1 ) / 2147483646; }; }
	function ukRgb( hex ) { var n = parseInt( hex.slice( 1 ), 16 ); return [ n >> 16, ( n >> 8 ) & 255, n & 255 ]; }
	function ukDuotone( img, w, h, focus, zoom, dark, light ) {
		var c = doc.createElement( 'canvas' ); c.width = w; c.height = h;
		var x = c.getContext( '2d' ); cover( x, img, 0, 0, w, h, focus, zoom );
		var D = ukRgb( dark ), L = ukRgb( light );
		try {
			var id = x.getImageData( 0, 0, w, h ), p = id.data;
			for ( var i = 0; i < p.length; i += 4 ) {
				var l = ( 0.2126 * p[ i ] + 0.7152 * p[ i + 1 ] + 0.0722 * p[ i + 2 ] ) / 255;
				l = Math.max( 0, Math.min( 1, ( l - 0.06 ) * 1.18 ) );
				p[ i ] = D[ 0 ] + ( L[ 0 ] - D[ 0 ] ) * l; p[ i + 1 ] = D[ 1 ] + ( L[ 1 ] - D[ 1 ] ) * l; p[ i + 2 ] = D[ 2 ] + ( L[ 2 ] - D[ 2 ] ) * l;
			}
			x.putImageData( id, 0, 0 );
		} catch ( e ) { x.globalCompositeOperation = 'color'; x.fillStyle = dark; x.fillRect( 0, 0, w, h ); }
		return c;
	}
	function ukBlur( ctx, R, P, x, y, w, h, px ) {
		if ( ! R.img ) { nGrad( ctx, P, x, y, w, h, 160 ); return; }
		ctx.save(); ctx.beginPath(); ctx.rect( x, y, w, h ); ctx.clip();
		if ( 'filter' in ctx ) { ctx.filter = 'blur(' + ( px || 28 ) + 'px) saturate(1.15)'; }
		cover( ctx, R.img, x - 60, y - 60, w + 120, h + 120, R.pf, 1 );
		ctx.filter = 'none';
		ctx.restore();
	}
	function ukPathHex( ctx, cx, cy, r ) {
		ctx.beginPath();
		for ( var i = 0; i < 6; i++ ) { var a = Math.PI / 180 * ( 60 * i - 90 ), px = cx + r * Math.cos( a ), py = cy + r * Math.sin( a ); if ( i ) { ctx.lineTo( px, py ); } else { ctx.moveTo( px, py ); } }
		ctx.closePath();
	}
	function ukPathBlob( ctx, cx, cy, r, seed ) {
		var rnd = ukRand( seed ), n = 7, pts = [];
		for ( var i = 0; i < n; i++ ) { var a = Math.PI * 2 * i / n, rr = r * ( 0.9 + rnd() * 0.2 ); pts.push( [ cx + rr * Math.cos( a ), cy + rr * Math.sin( a ) ] ); }
		ctx.beginPath();
		var mid = function ( p, q ) { return [ ( p[ 0 ] + q[ 0 ] ) / 2, ( p[ 1 ] + q[ 1 ] ) / 2 ]; };
		var m0 = mid( pts[ n - 1 ], pts[ 0 ] ); ctx.moveTo( m0[ 0 ], m0[ 1 ] );
		for ( var j = 0; j < n; j++ ) { var p = pts[ j ], m = mid( p, pts[ ( j + 1 ) % n ] ); ctx.quadraticCurveTo( p[ 0 ], p[ 1 ], m[ 0 ], m[ 1 ] ); }
		ctx.closePath();
	}
	function ukPathArch( ctx, x, y, w, h ) {
		ctx.beginPath(); ctx.moveTo( x, y + h ); ctx.lineTo( x, y + w / 2 ); ctx.arc( x + w / 2, y + w / 2, w / 2, Math.PI, 0 ); ctx.lineTo( x + w, y + h ); ctx.closePath();
	}
	/* a jagged ("torn") horizontal edge at y from x0 to x1, then down to `bot` */
	function ukPathTorn( ctx, x0, x1, y, bot, amp, seed ) {
		var rnd = ukRand( seed ); ctx.beginPath(); ctx.moveTo( x0, bot ); ctx.lineTo( x0, y );
		for ( var x = x0; x <= x1; x += 16 ) { ctx.lineTo( x, y + ( rnd() - 0.5 ) * 2 * amp ); }
		ctx.lineTo( x1, y ); ctx.lineTo( x1, bot ); ctx.closePath();
	}
	function ukDots( ctx, W, H, color, step ) { ctx.fillStyle = color; step = step || 36; for ( var y = step / 2; y < H; y += step ) { for ( var x = step / 2; x < W; x += step ) { ctx.fillRect( x, y, 3, 3 ); } } }
	var UKI = '#0B1E3F', UKM = '#4A5568';
	function ukLight( P ) { return mixHex( P.tint, '#FFFFFF', 0.62 ); }
	function ukLong( R ) { return R.len > 220; }

	/* 1 · গোল ছবি ও আলোর রিং */
	function ukRing( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 160 );
		var D = CH < 1000 ? 250 : ( CH > 1200 ? 380 : 310 ); if ( ukLong( R ) ) { D = Math.round( D * 0.78 ); }
		var top = 112, cx = W / 2, cy = top + D / 2;
		nGlow( ctx, P, cx, cy, D * 1.5, 0.55 );
		ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2;
		for ( var i = 1; i <= 3; i++ ) { ctx.beginPath(); ctx.arc( cx, cy, D / 2 + 28 + 44 * i, 0, Math.PI * 2 ); ctx.stroke(); }
		ukCircle( ctx, R, P, cx - D / 2, top, D, [ [ 7, '#FFFFFF' ] ] );
		ctx.strokeStyle = P.acc; ctx.lineWidth = 12; ctx.lineCap = 'round';
		ctx.beginPath(); ctx.arc( cx, cy, D / 2 + 26, -Math.PI * 0.92, Math.PI * 0.28 ); ctx.stroke(); ctx.lineCap = 'butt';
		ukBadge( ctx, cx + D * 0.36, cy + D * 0.36, Math.round( D * 0.13 ), P.acc, P.accInk );
		logo( ctx, 64, 58, 170, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 64, 48, 'right', { border: 'rgba(255,255,255,.55)', color: '#FFFFFF' } );
		var whoH = ukWhoH( R ), whoTop = CH - 60 - 32 - 14 - whoH;
		var y = top + D + 52;
		ukText( ctx, R, { x: 80, y: y, w: W - 160, h: whoTop - 34 - y }, { align: 'center', ink: '#FFFFFF', hi: P.acc, max: 64, min: 28 } );
		rect( ctx, cx - 30, whoTop - 18, 60, 4, P.acc );
		ukWho( ctx, R, cx, whoTop, 900, { name: '#FFFFFF', role: P.tint }, 'center' );
		ukSite( ctx, cx, CH - 60 - 26, 'rgba(255,255,255,.7)', 'center' );
	}
	/* 2 · আধাআধি */
	function ukSplit( ctx, W, CH, R, P, o, A ) {
		var pw = 470;
		ukImg( ctx, R, P, 0, 0, pw, CH );
		ctx.fillStyle = cssLinear( ctx, 165, pw, 0, W - pw, CH, [ [ 0, P.b ], [ 1, P.deep ] ] ); ctx.fillRect( pw, 0, W - pw, CH );
		nGlow( ctx, P, W - 80, 120, 360, 0.35 );
		rect( ctx, pw - 5, 0, 10, CH, P.acc );
		ukBadge( ctx, pw, 176, 56, P.acc, P.accInk );
		logo( ctx, W - 64, 58, 168, '#FFFFFF', 'right', A );
		var tx = pw + 72, tw = W - 60 - tx;
		ukPill( ctx, R.tag, tx, 250, 'left', { fill: 'rgba(255,255,255,.14)', color: '#FFFFFF' } );
		var whoH = ukWhoH( R ), whoTop = CH - 56 - 32 - 22 - whoH;
		ukText( ctx, R, { x: tx, y: 326, w: tw, h: whoTop - 52 - 326 }, { ink: '#FFFFFF', hi: P.acc, max: 60, min: 26 } );
		rect( ctx, tx, whoTop - 26, 64, 5, P.acc );
		ukWho( ctx, R, tx, whoTop, tw, { name: '#FFFFFF', role: P.tint } );
		ukSite( ctx, W - 64, CH - 56 - 28, 'rgba(255,255,255,.7)', 'right' );
	}
	/* 3 · তির্যক কাট */
	function ukSlash( ctx, W, CH, R, P, o, A ) {
		var xt = Math.round( W * 0.72 ), xb = Math.round( W * 0.55 );
		ukImg( ctx, R, P, W * 0.6, 0, W * 0.4, CH );
		nTopShade( ctx, W, 200, 0.4 );
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 30;
		nPoly( ctx, [ [ 0, 0 ], [ xt, 0 ], [ xb, CH ], [ 0, CH ] ], cssLinear( ctx, 165, 0, 0, W, CH, [ [ 0, P.b ], [ 1, P.deep ] ] ) ); ctx.restore();
		nPoly( ctx, [ [ xt + 16, 0 ], [ xt + 40, 0 ], [ xb + 40, CH ], [ xb + 16, CH ] ], P.acc );
		nPoly( ctx, [ [ xt + 58, 0 ], [ xt + 64, 0 ], [ xb + 64, CH ], [ xb + 58, CH ] ], 'rgba(255,255,255,.8)' );
		logo( ctx, 64, 58, 168, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 56, 48, 'right', { fill: 'rgba(4,10,28,.6)', color: '#FFFFFF' } );
		ukMark( ctx, 56, 120, 170, P.acc );
		var whoH = ukWhoH( R ), whoTop = CH - 56 - 32 - 18 - whoH, tw = xb - 64 - 44;
		ukText( ctx, R, { x: 64, y: 268, w: tw, h: whoTop - 44 - 268 }, { ink: '#FFFFFF', hi: P.acc, max: 62, min: 26 } );
		rect( ctx, 64, whoTop - 22, 64, 5, P.acc );
		ukWho( ctx, R, 64, whoTop, tw, { name: '#FFFFFF', role: P.tint } );
		ukSite( ctx, 64, CH - 56 - 30, 'rgba(255,255,255,.7)' );
	}
	/* 4 · খিলান জানালা */
	function ukArch( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, ukLight( P ) );
		ctx.fillStyle = hexA( P.b, 0.07 ); ctx.beginPath(); ctx.arc( W + 40, CH + 40, 520, 0, Math.PI * 2 ); ctx.fill();
		var ax = 64, at = 150, aw = 410, ah = CH - at - 120;
		ctx.strokeStyle = P.b; ctx.lineWidth = 3; ukPathArch( ctx, ax + 24, at - 24, aw, ah ); ctx.stroke();
		ctx.save(); ukPathArch( ctx, ax, at, aw, ah ); ctx.clip(); ukImg( ctx, R, P, ax, at, aw, ah ); ctx.restore();
		ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc( ax + aw - 6, at + ah - 40, 34, 0, Math.PI * 2 ); ctx.fill();
		ukSite( ctx, ax, CH - 82, P.b );
		var tx = 540, tw = W - 64 - tx;
		ukPill( ctx, R.tag, tx, 56, 'left', { fill: P.b, color: '#FFFFFF' } );
		logo( ctx, W - 64, 66, 160, P.b, 'right', A );
		ukMark( ctx, tx - 6, 136, 170, hexA( P.b, 0.9 ) );
		var whoH = ukWhoH( R ), whoTop = CH - 64 - whoH;
		var hi = nHi( P, true, o );
		ukText( ctx, R, { x: tx, y: 290, w: tw, h: whoTop - 44 - 290 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 58, min: 26 } );
		rect( ctx, tx, whoTop - 24, 72, 4, P.b );
		ukWho( ctx, R, tx, whoTop, tw, { name: P.deep, role: UKM } );
	}
	/* 5 · নীল ডুয়োটোন */
	function ukDuo( ctx, W, CH, R, P, o, A ) {
		if ( R.img ) { ctx.drawImage( ukDuotone( R.img, W, Math.round( CH ), R.pf, R.pz, P.deep, mixHex( P.soft, '#FFFFFF', 0.45 ) ), 0, 0 ); } else { ukImg( ctx, R, P, 0, 0, W, CH ); }
		shade( ctx, 0, 0, W, CH, [ [ 0, hexA( P.deep, 0.55 ) ], [ 0.2, hexA( P.deep, 0.05 ) ], [ 0.42, hexA( P.deep, 0.2 ) ], [ 0.7, hexA( P.deep, 0.86 ) ], [ 1, hexA( P.deep, 0.97 ) ] ] );
		logo( ctx, 64, 58, 170, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 64, 48, 'right', { border: 'rgba(255,255,255,.6)', color: '#FFFFFF' } );
		var whoH = ukWhoH( R ), whoTop = CH - 60 - whoH, top = Math.round( CH * ( ukLong( R ) ? 0.27 : 0.4 ) );
		var t = ukText( ctx, R, { x: 64, y: top, w: W - 128, h: whoTop - 46 - top }, { valign: 'bottom', ink: '#FFFFFF', hi: P.acc, max: 76, min: 28 } );
		ukMark( ctx, 44, Math.max( 100, t.top - 210 ), 300, P.acc );
		rect( ctx, 64, whoTop + 4, 8, whoH - 8, P.acc );
		ukWho( ctx, R, 92, whoTop, 640, { name: '#FFFFFF', role: P.tint } );
		ukSite( ctx, W - 64, CH - 60 - 30, 'rgba(255,255,255,.78)', 'right' );
	}
	/* 6 · পোলারয়েড */
	function ukPolaroid( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 150 );
		ukDots( ctx, W, CH, 'rgba(255,255,255,.07)', 34 );
		var pw = CH < 1000 || ukLong( R ) ? 330 : ( CH > 1200 ? 430 : 390 ), ph = pw + 84, px = 92, py = 92;
		ctx.save(); ctx.translate( px + pw / 2, py + ph / 2 ); ctx.rotate( -5.5 * Math.PI / 180 );
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 14; rfill( ctx, -pw / 2, -ph / 2, pw, ph, 6, '#FFFFFF' ); ctx.restore();
		ctx.save(); ctx.beginPath(); ctx.rect( -pw / 2 + 20, -ph / 2 + 20, pw - 40, pw - 40 ); ctx.clip(); ukImg( ctx, R, P, -pw / 2 + 20, -ph / 2 + 20, pw - 40, pw - 40 ); ctx.restore();
		line( ctx, R.name, { x: 0, top: ph / 2 - 72, lh: 60, size: 34, min: 22, weight: 400, fam: 'lit', color: '#2A2A2A', align: 'center', maxW: pw - 40 } );
		ctx.rotate( 9 * Math.PI / 180 ); ctx.fillStyle = 'rgba(255,236,170,.82)'; ctx.fillRect( -70, -ph / 2 - 18, 140, 40 );
		ctx.restore();
		var rx = px + pw + 70, rw = W - 64 - rx;
		logo( ctx, W - 64, 64, 168, '#FFFFFF', 'right', A );
		ukPill( ctx, R.tag, rx, 128, 'left', { fill: P.acc, color: P.accInk } );
		ukMark( ctx, rx - 8, 196, 190, hexA( P.acc, 0.95 ) );
		var whoH = ukWhoH( R );
		ukWho( ctx, R, rx, py + ph - whoH, rw, { name: '#FFFFFF', role: P.tint } );
		var y = py + ph + 64;
		ukText( ctx, R, { x: 64, y: y, w: W - 128, h: CH - 100 - y }, { ink: '#FFFFFF', hi: P.acc, max: 60, min: 26 } );
		ukSite( ctx, W - 64, CH - 64, 'rgba(255,255,255,.72)', 'right' );
	}
	/* 7 · সিনেমাটিক */
	function ukCinema( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, '#05070B' );
		var ph = Math.round( CH * ( ukLong( R ) ? 0.5 : 0.64 ) );
		ukImg( ctx, R, P, 0, 0, W, ph );
		shade( ctx, 0, ph * 0.4, W, ph * 0.6 + 2, [ [ 0, 'rgba(5,7,11,0)' ], [ 0.7, 'rgba(5,7,11,.82)' ], [ 1, '#05070B' ] ] );
		nTopShade( ctx, W, 200, 0.55 );
		rect( ctx, 0, 0, W, 12, '#000000' );
		logo( ctx, 64, 52, 168, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 64, 42, 'right', { fill: P.acc, color: P.accInk } );
		var whoH = ukWhoH( R ), whoTop = CH - 56 - 32 - 18 - whoH, y = Math.round( ph * 0.78 );
		ukText( ctx, R, { x: 80, y: y, w: W - 160, h: whoTop - 40 - y }, { wrap: true, align: 'center', ink: '#FFFFFF', hi: P.acc, max: 62, min: 26 } );
		rect( ctx, W / 2 - 110, whoTop - 18, 80, 2, P.acc ); rect( ctx, W / 2 + 30, whoTop - 18, 80, 2, P.acc );
		ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc( W / 2, whoTop - 17, 5, 0, Math.PI * 2 ); ctx.fill();
		ukWho( ctx, R, W / 2, whoTop, 900, { name: P.acc, role: '#C9CED8' }, 'center' );
		ukSite( ctx, W / 2, CH - 56 - 28, 'rgba(255,255,255,.55)', 'center' );
	}
	/* 8 · পাশের ফিতা ও নামফলক */
	function ukStrip( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, '#FFFFFF' );
		ctx.fillStyle = ukLight( P ); ctx.fillRect( 380, 0, W - 380, CH );
		var sw = 380;
		ukImg( ctx, R, P, 0, 0, sw, CH );
		var whoH = ukWhoH( R ), plH = whoH + 60, plT = CH - 64 - plH;
		ctx.save(); ctx.shadowColor = 'rgba(4,10,28,.35)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8; rect( ctx, 0, plT, 610, plH, P.b ); ctx.restore();
		rect( ctx, 0, plT, 14, plH, P.acc );
		ukWho( ctx, R, 44, plT + 30, 540, { name: '#FFFFFF', role: P.tint } );
		var tx = 440, tw = W - 64 - tx;
		logo( ctx, W - 64, 62, 160, P.b, 'right', A );
		ukMark( ctx, tx - 8, 100, 190, P.b );
		line( ctx, R.tag, { x: tx + 140, top: 150, lh: 40, size: 26, weight: 700, color: P.b, maxW: tw - 140 } );
		var hi = nHi( P, true, o );
		ukText( ctx, R, { x: tx, y: 262, w: tw, h: plT - 44 - 262 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 60, min: 26 } );
		ukSite( ctx, W - 64, CH - 64 - 28, P.b, 'right' );
	}
	/* 9 · ষড়ভুজ */
	function ukHex( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 155 );
		ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 2;
		for ( var gy = 0; gy < 6; gy++ ) { for ( var gx = 0; gx < 7; gx++ ) { ukPathHex( ctx, 560 + gx * 78 + ( gy % 2 ) * 39, 40 + gy * 68, 44 ); ctx.stroke(); } }
		var r = CH < 1000 ? 178 : ( CH > 1200 ? 250 : 215 ); if ( ukLong( R ) ) { r = Math.round( r * 0.82 ); }
		var cx = W - 72 - r * 0.866, cy = 70 + r;
		ctx.strokeStyle = P.acc; ctx.lineWidth = 6; ukPathHex( ctx, cx, cy, r + 22 ); ctx.stroke();
		ctx.save(); ukPathHex( ctx, cx, cy, r ); ctx.clip(); ukImg( ctx, R, P, cx - r, cy - r, 2 * r, 2 * r ); ctx.restore();
		ctx.fillStyle = P.acc; ukPathHex( ctx, cx - r * 0.86, cy + r * 0.62, 30 ); ctx.fill();
		logo( ctx, 64, 64, 170, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, 64, 136, 'left', { fill: 'rgba(255,255,255,.14)', color: '#FFFFFF' } );
		ukMark( ctx, 54, 206, 200, P.acc );
		var whoH = ukWhoH( R ), whoTop = CH - 60 - whoH, y = cy + r + 52;
		ukText( ctx, R, { x: 64, y: y, w: W - 128, h: whoTop - 40 - y }, { ink: '#FFFFFF', hi: P.acc, max: 60, min: 26 } );
		rect( ctx, 64, whoTop + 4, 8, whoH - 8, P.acc );
		ukWho( ctx, R, 92, whoTop, 640, { name: '#FFFFFF', role: P.tint } );
		ukSite( ctx, W - 64, CH - 60 - 30, 'rgba(255,255,255,.72)', 'right' );
	}
	/* 10 · নরম ব্লব */
	function ukBlob( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, ukLight( P ) );
		var r = ukLong( R ) ? 270 : 310, cx = W - 160, cy = Math.round( CH * 0.5 );
		ctx.fillStyle = P.b; ukPathBlob( ctx, cx + 26, cy + 30, r * 1.06, 11 ); ctx.fill();
		ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc( cx - r * 0.86, cy - r * 0.7, 26, 0, Math.PI * 2 ); ctx.fill();
		ctx.fillStyle = hexA( P.b, 0.25 ); ctx.beginPath(); ctx.arc( cx - r * 0.98, cy + r * 0.5, 14, 0, Math.PI * 2 ); ctx.fill();
		ctx.save(); ukPathBlob( ctx, cx, cy, r, 5 ); ctx.clip(); ukImg( ctx, R, P, cx - r * 1.1, cy - r * 1.1, r * 2.2, r * 2.2 ); ctx.restore();
		logo( ctx, 64, 64, 168, P.b, 'left', A );
		ukMark( ctx, 54, 128, 180, P.b );
		var tx = 64, tw = cx - r - 40 - tx;
		ukPill( ctx, R.tag, tx + 150, 160, 'left', { fill: P.b, color: '#FFFFFF' } );
		var whoH = ukWhoH( R ), whoTop = CH - 56 - 32 - 18 - whoH, hi = nHi( P, true, o );
		ukText( ctx, R, { x: tx, y: 290, w: tw, h: whoTop - 40 - 290 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 58, min: 26 } );
		rect( ctx, tx, whoTop - 22, 64, 4, P.b );
		ukWho( ctx, R, tx, whoTop, cx - r - tx, { name: P.deep, role: UKM } );
		ukSite( ctx, tx, CH - 56 - 30, P.b );
	}
	/* 11 · ছেঁড়া কাগজ */
	function ukTorn( ctx, W, CH, R, P, o, A ) {
		var ph = Math.round( CH * ( ukLong( R ) ? 0.36 : 0.46 ) );
		ukImg( ctx, R, P, 0, 0, W, ph + 60 );
		nTopShade( ctx, W, 200, 0.5 );
		ctx.fillStyle = P.b; ukPathTorn( ctx, -10, W + 10, ph - 6, CH + 10, 10, 3 ); ctx.fill();
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = -4;
		ctx.fillStyle = '#FBF8F2'; ukPathTorn( ctx, -10, W + 10, ph + 14, CH + 10, 8, 9 ); ctx.fill(); ctx.restore();
		logo( ctx, 64, 58, 168, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 64, 48, 'right', { fill: 'rgba(4,10,28,.6)', color: '#FFFFFF' } );
		ukBadge( ctx, 64 + 52, ph + 18, 52, P.acc, P.accInk );
		var whoH = ukWhoH( R ), whoTop = CH - 60 - whoH, y = ph + 96, hi = nHi( P, true, o );
		ukText( ctx, R, { x: 64, y: y, w: W - 128, h: whoTop - 36 - y }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 58, min: 26 } );
		rect( ctx, 64, whoTop + 4, 6, whoH - 8, P.b );
		ukWho( ctx, R, 90, whoTop, 640, { name: P.deep, role: UKM } );
		ukSite( ctx, W - 64, CH - 60 - 30, P.b, 'right' );
	}
	/* 12 · খবরের কাগজের কাটিং */
	function ukClip( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 160 );
		ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 2;
		for ( var i = -CH; i < W; i += 28 ) { ctx.beginPath(); ctx.moveTo( i, CH ); ctx.lineTo( i + CH, 0 ); ctx.stroke(); }
		var x = 60, y = 78, w = W - 120, h = CH - 168, rnd = ukRand( 21 );
		ctx.save(); ctx.translate( W / 2, y + h / 2 ); ctx.rotate( -1.4 * Math.PI / 180 ); ctx.translate( -W / 2, -( y + h / 2 ) );
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
		ctx.beginPath(); ctx.moveTo( x, y );
		var k;
		for ( k = x; k <= x + w; k += 12 ) { ctx.lineTo( k, y + ( rnd() - 0.5 ) * 6 ); }
		for ( k = y; k <= y + h; k += 12 ) { ctx.lineTo( x + w + ( rnd() - 0.5 ) * 6, k ); }
		for ( k = x + w; k >= x; k -= 12 ) { ctx.lineTo( k, y + h + ( rnd() - 0.5 ) * 6 ); }
		for ( k = y + h; k >= y; k -= 12 ) { ctx.lineTo( x + ( rnd() - 0.5 ) * 6, k ); }
		ctx.closePath(); ctx.fillStyle = '#F3EEE1'; ctx.fill(); ctx.restore();
		var ink = '#1C1A17', ix = x + 40, iw = w - 80;
		logo( ctx, ix, y + 34, 170, ink, 'left', A );
		line( ctx, R.tag, { x: ix + iw, top: y + 30, lh: 40, size: 24, weight: 700, color: P.b, align: 'right', maxW: iw - 260 } );
		rect( ctx, ix, y + 92, iw, 3, ink ); rect( ctx, ix, y + 100, iw, 1, ink );
		var pw = 270, phh = Math.min( 340, h - 300 ), pt = y + 134;
		ctx.save(); ctx.beginPath(); ctx.rect( ix, pt, pw, phh ); ctx.clip(); ukImg( ctx, R, P, ix, pt, pw, phh, true ); ctx.restore();
		ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.strokeRect( ix + 0.5, pt + 0.5, pw - 1, phh - 1 );
		var whoH = ukWhoH( R, 0.9 ), whoTop = y + h - 34 - whoH, tx = ix + pw + 36, tw = ix + iw - tx;
		ukText( ctx, R, { x: tx, y: pt - 4, w: tw, h: whoTop - 30 - pt }, { wrap: true, ink: ink, hi: P.b, max: 52, min: 24, valign: R.len < 140 ? 'middle' : 'top' } );
		rect( ctx, ix, whoTop - 16, iw, 1, ink );
		ukWho( ctx, R, ix, whoTop, iw - 200, { name: ink, role: '#4B463E' }, 'left', 0.9 );
		line( ctx, watermark(), { x: ix + iw, top: whoTop + whoH - 34, lh: 32, size: 22, weight: 600, color: P.b, align: 'right' } );
		ctx.restore();
		ctx.fillStyle = 'rgba(255,240,190,.7)';
		[ [ x + 40, y - 8, -18 ], [ x + w - 40, y - 8, 16 ] ].forEach( function ( t ) { ctx.save(); ctx.translate( t[ 0 ], t[ 1 ] ); ctx.rotate( t[ 2 ] * Math.PI / 180 ); ctx.fillRect( -60, -18, 120, 36 ); ctx.restore(); } );
		ukSite( ctx, W / 2, CH - 64, 'rgba(255,255,255,.7)', 'center' );
	}
	/* 13 · কাচের কার্ড */
	function ukGlass( ctx, W, CH, R, P, o, A ) {
		ukBlur( ctx, R, P, 0, 0, W, CH, 30 );
		shade( ctx, 0, 0, W, CH, [ [ 0, hexA( P.deep, 0.5 ) ], [ 1, hexA( P.deep, 0.78 ) ] ] );
		nGlow( ctx, P, 120, 160, 420, 0.4 ); nGlow( ctx, P, W - 100, CH - 200, 460, 0.35 );
		var D = ukLong( R ) ? 170 : 200, cy = 236, x = 64, y = cy, w = W - 128, h = CH - cy - 150;
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16; rfill( ctx, x, y, w, h, 40, 'rgba(255,255,255,.12)' ); ctx.restore();
		ctx.save(); rrect( ctx, x, y, w, h, 40 ); ctx.clip(); shade( ctx, x, y, w, h * 0.5, [ [ 0, 'rgba(255,255,255,.14)' ], [ 1, 'rgba(255,255,255,0)' ] ] ); ctx.restore();
		ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; rrect( ctx, x + 1, y + 1, w - 2, h - 2, 39 ); ctx.stroke();
		ukCircle( ctx, R, P, W / 2 - D / 2, cy - D / 2, D, [ [ 8, 'rgba(255,255,255,.75)' ], [ 14, hexA( P.acc, 0.9 ) ] ] );
		ukPill( ctx, R.tag, 64, 52, 'left', { border: 'rgba(255,255,255,.6)', color: '#FFFFFF' } );
		ukSite( ctx, W - 64, 60, 'rgba(255,255,255,.8)', 'right' );
		var whoH = ukWhoH( R ), whoTop = y + h - 40 - whoH, ty = cy + D / 2 + 40;
		ukText( ctx, R, { x: x + 56, y: ty, w: w - 112, h: whoTop - 30 - ty }, { align: 'center', ink: '#FFFFFF', hi: P.acc, max: 62, min: 26 } );
		ukWho( ctx, R, W / 2, whoTop, w - 120, { name: '#FFFFFF', role: P.tint }, 'center' );
		logo( ctx, W / 2, CH - 104, 190, '#FFFFFF', 'center', A );
	}
	/* 14 · বড় উদ্ধৃতিচিহ্ন */
	function ukGlyph( ctx, W, CH, R, P, o, A ) {
		ctx.fillStyle = cssLinear( ctx, 160, 0, 0, W, CH, [ [ 0, P.a ], [ 1, P.deep ] ] ); ctx.fillRect( 0, 0, W, CH );
		var x0 = Math.round( W * 0.56 ), y0 = Math.round( CH * 0.16 ), rr = 240;
		ctx.save(); ctx.beginPath(); ctx.moveTo( x0, CH ); ctx.lineTo( x0, y0 + rr ); ctx.arcTo( x0, y0, x0 + rr, y0, rr ); ctx.lineTo( W, y0 ); ctx.lineTo( W, CH ); ctx.closePath(); ctx.clip();
		ukImg( ctx, R, P, x0, y0, W - x0, CH - y0 );
		ctx.fillStyle = cssLinear( ctx, 90, x0, 0, 220, CH, [ [ 0, hexA( P.deep, 0.75 ) ], [ 1, hexA( P.deep, 0 ) ] ] ); ctx.fillRect( x0, y0, 220, CH - y0 );
		shade( ctx, x0, CH - 260, W - x0, 260, [ [ 0, hexA( P.deep, 0 ) ], [ 1, hexA( P.deep, 0.7 ) ] ] );
		ctx.restore();
		ctx.save(); ctx.font = '700 640px ' + FAM.georgia; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = 5; ctx.strokeStyle = hexA( P.acc, 0.9 );
		ctx.strokeText( '“', x0 - 14, y0 + 470 ); ctx.restore();
		logo( ctx, 64, 62, 170, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, 64, 132, 'left', { fill: P.acc, color: P.accInk } );
		var whoH = ukWhoH( R ), whoTop = CH - 56 - 32 - 18 - whoH, tw = x0 - 64 - 40;
		ukText( ctx, R, { x: 64, y: 230, w: tw, h: whoTop - 44 - 230 }, { ink: '#FFFFFF', hi: P.acc, max: 60, min: 24 } );
		rect( ctx, 64, whoTop - 22, 64, 5, P.acc );
		ukWho( ctx, R, 64, whoTop, tw, { name: '#FFFFFF', role: P.tint } );
		ukSite( ctx, 64, CH - 56 - 30, 'rgba(255,255,255,.7)' );
	}
	/* 15 · ম্যাগাজিন প্রচ্ছদ */
	function ukMag( ctx, W, CH, R, P, o, A ) {
		ukImg( ctx, R, P, 0, 0, W, CH );
		shade( ctx, 0, 0, W, CH, [ [ 0, 'rgba(3,8,22,.6)' ], [ 0.22, 'rgba(3,8,22,.1)' ], [ 0.42, 'rgba(3,8,22,.12)' ], [ 0.7, hexA( P.deep, 0.85 ) ], [ 1, hexA( P.deep, 0.97 ) ] ] );
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 20;
		line( ctx, 'উক্তি', { x: 56, top: 20, lh: 200, size: 170, weight: 700, fam: 'serif', color: '#FFFFFF' } ); ctx.restore();
		logo( ctx, W - 64, 62, 170, '#FFFFFF', 'right', A );
		line( ctx, R.tag && 'উক্তি' !== R.tag ? R.tag : 'বিশেষ সংখ্যা', { x: W - 64, top: 112, lh: 36, size: 24, weight: 700, color: P.acc, align: 'right', maxW: 360 } );
		rect( ctx, 64, 222, W - 128, 3, P.acc );
		line( ctx, watermark(), { x: 64, top: 232, lh: 36, size: 22, weight: 600, color: 'rgba(255,255,255,.85)' } );
		var whoH = ukWhoH( R ), whoTop = CH - 60 - whoH, top = Math.round( CH * ( ukLong( R ) ? 0.36 : 0.5 ) );
		ukText( ctx, R, { x: 64, y: top, w: W - 128, h: whoTop - 40 - top }, { wrap: true, valign: 'bottom', ink: '#FFFFFF', hi: P.acc, max: 72, min: 26 } );
		if ( R.name ) {
			ctx.font = fontStr( 700, 34, 'serif' );
			var nw = Math.min( 700, width( ctx, R.name ) + 40 );
			rfill( ctx, 64, whoTop + 2, nw, 50, 6, P.acc );
			line( ctx, R.name, { x: 84, top: whoTop + 2, lh: 50, size: 34, min: 22, weight: 700, fam: 'serif', color: P.accInk, maxW: nw - 40 } );
			ukWho( ctx, { role: R.role, src: R.src }, 64, whoTop + 56, 720, { role: '#FFFFFF', src: P.tint } );
		} else { ukWho( ctx, R, 64, whoTop, 720, { name: '#FFFFFF', role: '#FFFFFF', src: P.tint } ); }
		ctx.fillStyle = 'rgba(255,255,255,.9)';
		var bx = W - 64 - 120, by = CH - 60 - 64, bw = [ 3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 3, 1, 2, 1, 3, 1, 2 ];
		ctx.fillRect( bx - 8, by - 8, 136, 80 ); ctx.fillStyle = '#111111';
		var cx2 = bx; bw.forEach( function ( b, i ) { if ( i % 2 === 0 ) { ctx.fillRect( cx2, by, b * 2, 52 ); } cx2 += b * 2 + 2; } );
	}
	/* 16 · সাদা মিনিমাল ও স্বাক্ষর */
	function ukMini( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, '#FFFFFF' );
		rect( ctx, 0, 0, W, 10, P.b );
		ukMark( ctx, 56, 70, 150, P.b );
		logo( ctx, W - 64, 72, 160, P.b, 'right', A );
		line( ctx, R.tag, { x: W - 64, top: 120, lh: 36, size: 23, weight: 600, color: UKM, align: 'right', maxW: 400 } );
		var D = 132, sigTop = CH - 64 - D, hi = nHi( P, true, o );
		ukText( ctx, R, { x: 64, y: 220, w: W - 128, h: sigTop - 56 - 220 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 64, min: 26 } );
		ukCircle( ctx, R, P, 64, sigTop, D, [ [ 4, P.b ], [ 10, '#FFFFFF' ], [ 12, hexA( P.b, 0.25 ) ] ] );
		var sx = 64 + D + 36;
		line( ctx, R.name, { x: sx, top: sigTop - 8, lh: 70, size: 50, min: 28, weight: 400, fam: 'lit', color: P.deep, maxW: W - 64 - sx - 200 } );
		rect( ctx, sx, sigTop + 66, 360, 2, P.b );
		ukWho( ctx, { role: R.role, src: R.src }, sx, sigTop + 76, W - 64 - sx - 200, { role: UKM, src: '#8A94A6' } );
		ukSite( ctx, W - 64, CH - 64 - 30, P.b, 'right' );
	}
	/* 17 · কালো-সোনালি রাজকীয় (its own black and gold; the palette does not apply) */
	function ukGold( ctx, W, CH, R, P, o, A ) {
		var g = ctx.createRadialGradient( W / 2, CH * 0.36, 40, W / 2, CH * 0.36, CH * 0.9 ); g.addColorStop( 0, '#2A241B' ); g.addColorStop( 1, '#0A0907' );
		ctx.fillStyle = g; ctx.fillRect( 0, 0, W, CH );
		var G = cssLinear( ctx, 120, 0, 0, W, CH, [ [ 0, '#8C6A1F' ], [ 0.3, '#E9CD7A' ], [ 0.55, '#B08A35' ], [ 0.8, '#F3DE96' ], [ 1, '#9C7A2B' ] ] ), gold = '#D9B55B';
		ctx.strokeStyle = G; ctx.lineWidth = 3; ctx.strokeRect( 34, 34, W - 68, CH - 68 ); ctx.lineWidth = 1; ctx.strokeRect( 48, 48, W - 96, CH - 96 );
		[ [ 34, 34 ], [ W - 34, 34 ], [ 34, CH - 34 ], [ W - 34, CH - 34 ] ].forEach( function ( c ) { ctx.save(); ctx.translate( c[ 0 ], c[ 1 ] ); ctx.rotate( Math.PI / 4 ); ctx.fillStyle = G; ctx.fillRect( -9, -9, 18, 18 ); ctx.restore(); } );
		var D = ukLong( R ) ? 160 : ( CH > 1200 ? 240 : 200 ), top = 96;
		circleImage( ctx, R.img, W / 2 - D / 2, top, D, { rings: [ [ 4, gold ], [ 12, '#0A0907' ], [ 15, gold ] ], name: R.name, monoBg: '#2A241B', monoInk: gold, focus: R.pf, zoom: R.pz } );
		var y = top + D + 40;
		rect( ctx, W / 2 - 120, y, 90, 1, gold ); rect( ctx, W / 2 + 30, y, 90, 1, gold );
		ctx.save(); ctx.translate( W / 2, y ); ctx.rotate( Math.PI / 4 ); ctx.fillStyle = gold; ctx.fillRect( -6, -6, 12, 12 ); ctx.restore();
		var whoH = ukWhoH( R ), whoTop = CH - 70 - 40 - 32 - 22 - whoH;
		ukText( ctx, R, { x: 110, y: y + 30, w: W - 220, h: whoTop - 30 - y - 30 }, { wrap: true, align: 'center', ink: '#F5EBD7', hi: '#E9CD7A', max: 60, min: 24 } );
		ukWho( ctx, R, W / 2, whoTop, 860, { name: '#E2C275', role: '#CFC3A8', src: '#A89C82' }, 'center' );
		logo( ctx, W / 2, CH - 70 - 40 - 34, 160, gold, 'center', A );
		ukSite( ctx, W / 2, CH - 70 - 26, '#A89C82', 'center' );
	}
	/* 18 · কথার বুদবুদ */
	function ukBubble( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 150 ); nGlow( ctx, P, W - 140, 160, 420, 0.4 );
		var D = 196, pT = CH - 60 - D, bx = 64, by = 116, bw = W - 128, bh = pT - 50 - by;
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 12; ctx.fillStyle = '#FFFFFF';
		rrect( ctx, bx, by, bw, bh, 44 ); ctx.fill();
		ctx.beginPath(); ctx.moveTo( bx + 150, by + bh - 2 ); ctx.lineTo( bx + 270, by + bh - 2 ); ctx.lineTo( bx + 120, pT + 26 ); ctx.closePath(); ctx.fill(); ctx.restore();
		ukCircle( ctx, R, P, 64, pT, D, [ [ 8, '#FFFFFF' ], [ 15, P.acc ] ] );
		logo( ctx, 64, 50, 160, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 64, 40, 'right', { fill: P.acc, color: P.accInk } );
		ukMark( ctx, bx + 38, by + 30, 130, P.b );
		var hi = nHi( P, true, o );
		ukText( ctx, R, { x: bx + 56, y: by + 120, w: bw - 112, h: bh - 120 - 48 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 60, min: 24 } );
		var whoH = ukWhoH( R ), wx = 64 + D + 44;
		ukWho( ctx, R, wx, pT + ( D - whoH ) / 2 - 10, W - 64 - wx, { name: '#FFFFFF', role: P.tint } );
		ukSite( ctx, W - 64, CH - 60 - 30, 'rgba(255,255,255,.75)', 'right' );
	}

	/* ---- 2.8.4 (r53): six more উক্তি কার্ড in the style of the cards Hafiz sent — people standing on the
	   design ("cut out"), a second photo (who the quote is about), red swoosh with a round photo. ---- */
	var UK_RED = { label: 'লাল', a: '#7E0B10', b: '#C4161C', deep: '#4F0609', mid: '#D9262D', soft: '#F26B70', acc: '#FFC20E', accInk: '#1B1400', tint: '#FFD6D7' };
	var ALPHA_SEEN = typeof WeakMap === 'function' ? new WeakMap() : null;
	/* a transparent PNG (already cut out)? looks at the four corners and the top edge */
	function ukAlpha( img ) {
		if ( ! img ) { return false; }
		if ( ALPHA_SEEN && ALPHA_SEEN.has( img ) ) { return ALPHA_SEEN.get( img ); }
		var out = false;
		try {
			var c = doc.createElement( 'canvas' ); c.width = 40; c.height = 40;
			var x = c.getContext( '2d' ); x.drawImage( img, 0, 0, 40, 40 );
			var p = x.getImageData( 0, 0, 40, 40 ).data, clear = 0;
			[ [ 0, 0 ], [ 39, 0 ], [ 0, 20 ], [ 39, 20 ], [ 10, 0 ], [ 20, 0 ], [ 30, 0 ] ].forEach( function ( q ) { if ( p[ ( q[ 1 ] * 40 + q[ 0 ] ) * 4 + 3 ] < 128 ) { clear++; } } );
			out = clear >= 3;
		} catch ( e ) { out = false; }
		if ( ALPHA_SEEN ) { ALPHA_SEEN.set( img, out ); }
		return out;
	}
	/* a person standing on the bottom edge of the box. A cut-out PNG is drawn whole (height fills the box);
	   an ordinary photo is cropped to the box and its top and sides melt away, so it still sits "on" the design. */
	function ukPerson( ctx, img, x, y, w, h, focus, zoom, opt ) {
		opt = opt || {};
		x = Math.round( x ); y = Math.round( y ); w = Math.round( w ); h = Math.round( h );
		if ( ! img || w < 4 || h < 4 ) { return false; }
		var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
		if ( ! iw || ! ih ) { return false; }
		ctx.save();
		if ( opt.shadow ) { ctx.shadowColor = opt.shadow; ctx.shadowBlur = 40; ctx.shadowOffsetX = opt.flip ? 12 : -12; }
		if ( ukAlpha( img ) ) {
			var z = Math.max( 0.6, Math.min( 2.2, +zoom || 1 ) ), k = h / ih * z, dw = iw * k, dh = ih * k;
			if ( dw > w * 1.3 ) { k = w * 1.3 / iw; dw = iw * k; dh = ih * k; }
			var fx = ( focus && isFinite( focus.x ) ? focus.x : 50 ) / 100;
			var dx = x + w / 2 - fx * dw; dx = Math.max( x + w - dw - w * 0.15, Math.min( x + w * 0.15, dx ) );
			ctx.drawImage( img, dx, y + h - dh, dw, dh );
		} else {
			var c = doc.createElement( 'canvas' ); c.width = w; c.height = h;
			var cx = c.getContext( '2d' ); cover( cx, img, 0, 0, w, h, focus, zoom );
			cx.globalCompositeOperation = 'destination-in';
			var f = opt.fade || { top: 0.22, left: 0.16, right: 0.16 };
			var gv = cx.createLinearGradient( 0, 0, 0, h ); gv.addColorStop( 0, 'rgba(0,0,0,0)' ); gv.addColorStop( Math.min( 0.9, f.top || 0.001 ), 'rgba(0,0,0,1)' ); gv.addColorStop( 1, 'rgba(0,0,0,1)' );
			cx.fillStyle = gv; cx.fillRect( 0, 0, w, h );
			var gh = cx.createLinearGradient( 0, 0, w, 0 ); gh.addColorStop( 0, f.left ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)' ); gh.addColorStop( Math.max( 0.001, f.left || 0.001 ), 'rgba(0,0,0,1)' );
			gh.addColorStop( Math.min( 0.999, 1 - ( f.right || 0.001 ) ), 'rgba(0,0,0,1)' ); gh.addColorStop( 1, f.right ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)' );
			cx.fillStyle = gh; cx.fillRect( 0, 0, w, h );
			ctx.drawImage( c, x, y );
		}
		ctx.restore();
		return true;
	}
	/* two filled "66" quote marks (drawn, not a font glyph, so every card gets the same bold shape) */
	function ukMarks66( ctx, x, y, s, color ) {
		ctx.fillStyle = color;
		[ 0, 1.05 ].forEach( function ( dx ) {
			var cx = x + dx * s + s * 0.45, cy = y + s * 0.95;
			ctx.beginPath(); ctx.arc( cx, cy, s * 0.45, 0, Math.PI * 2 ); ctx.fill();
			ctx.beginPath(); ctx.moveTo( cx - s * 0.45, cy ); ctx.quadraticCurveTo( cx - s * 0.5, cy - s * 0.85, cx + s * 0.3, cy - s * 0.95 );
			ctx.lineTo( cx + s * 0.34, cy - s * 0.78 ); ctx.quadraticCurveTo( cx - s * 0.12, cy - s * 0.62, cx - s * 0.06, cy - s * 0.3 ); ctx.closePath(); ctx.fill();
		} );
	}
	/* "— নাম" with the পদবি under it (the style of the sample cards) */
	function ukDash( ctx, R, x, top, maxW, nameC, roleC, s ) {
		s = s || 1; var y = top;
		if ( R.name ) { line( ctx, '— ' + R.name, { x: x, top: y, lh: 50 * s, size: Math.round( 36 * s ), min: 22, weight: 700, fam: 'serif', color: nameC, maxW: maxW } ); y += 50 * s; }
		if ( R.role ) { line( ctx, R.role, { x: x + Math.round( 34 * s ), top: y, lh: 38 * s, size: Math.round( 26 * s ), min: 18, color: roleC, maxW: maxW - 34 * s } ); y += 38 * s; }
		if ( R.src ) { line( ctx, R.src, { x: x + Math.round( 34 * s ), top: y, lh: 34 * s, size: Math.round( 21 * s ), min: 16, color: roleC, maxW: maxW - 34 * s } ); y += 34 * s; }
		return y;
	}
	function ukDashH( R, s ) { s = s || 1; return Math.round( ( R.name ? 50 : 0 ) * s + ( R.role ? 38 : 0 ) * s + ( R.src ? 34 : 0 ) * s ); }

	/* 19 · দুই ছবি ও রঙিন পাটা — light page, big marks, the quote; at the bottom the speaker (right) and,
	   if given, the person it is about (left) stand on a dark band with a soft circle behind */
	function ukDuet( ctx, W, CH, R, P, o, A ) {
		var bg = mixHex( P.tint, '#FFFFFF', 0.72 ), two = !! R.img2, tall = CH > 1150;
		rect( ctx, 0, 0, W, CH, bg );
		var hR = Math.round( CH * ( ukLong( R ) ? 0.4 : ( tall ? 0.5 : 0.46 ) ) ), rTop = CH - hR, bandH = Math.round( hR * 0.42 );
		ctx.fillStyle = cssLinear( ctx, 100, 0, CH - bandH, W, bandH, [ [ 0, P.b ], [ 1, P.deep ] ] ); ctx.fillRect( 0, CH - bandH, W, bandH );
		ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = mixHex( P.tint, P.b, 0.18 );
		ctx.beginPath(); ctx.arc( W * 0.78, CH - bandH - hR * 0.08, hR * 0.62, 0, Math.PI * 2 ); ctx.fill(); ctx.restore();
		ctx.save(); ctx.beginPath(); ctx.rect( 0, 0, W, CH ); ctx.clip();
		if ( two ) { ukPerson( ctx, R.img2, 0, CH - Math.round( hR * 0.8 ), Math.round( W * 0.5 ), Math.round( hR * 0.8 ), R.pf2, R.pz2, { fade: { top: 0.2, left: 0, right: 0.22 } } ); }
		if ( R.img ) { ukPerson( ctx, R.img, Math.round( W * ( two ? 0.42 : 0.4 ) ), rTop, Math.round( W * ( two ? 0.58 : 0.6 ) ), hR, R.pf, R.pz, { fade: { top: 0.18, left: 0.2, right: 0 }, shadow: 'rgba(0,0,0,.18)' } ); }
		ctx.restore();
		ukMarks66( ctx, 60, 54, 92, P.b );
		logo( ctx, W - 60, 74, 170, P.b, 'right', A );
		ukPill( ctx, R.tag, W - 60, 140, 'right', { border: hexA( P.b, 0.4 ), color: P.b } );
		var whoH = ukDashH( R ), hi = nHi( P, true, o );
		var tTop = 236, tBot = rTop - 24 - ( R.img ? 0 : whoH + 20 );
		ukText( ctx, R, { x: 60, y: tTop, w: W - 120, h: Math.max( 120, tBot - tTop ) }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 62, min: 26, fam: 'sans', weight: 600 } );
		ukDash( ctx, R, 60, rTop + 2, Math.round( W * 0.38 ), UKI, UKM );
		ukSite( ctx, 60, CH - 30 - 34, 'rgba(255,255,255,.82)' );
	}

	/* 20 · লাল বাঁক ও গোল ছবি — a saturated page, a white swoosh round a ringed photo, name on a tab */
	function ukSwoosh( ctx, W, CH, R, P, o, A ) {
		var Q = o.palette ? P : Object.assign( {}, UK_RED, hexOk( o.accent ) ? { acc: P.acc, accInk: P.accInk } : {} );
		var g = ctx.createRadialGradient( W * 0.3, CH * 0.25, 40, W * 0.5, CH * 0.5, CH * 0.95 ); g.addColorStop( 0, Q.mid ); g.addColorStop( 0.55, Q.b ); g.addColorStop( 1, Q.a );
		ctx.fillStyle = g; ctx.fillRect( 0, 0, W, CH );
		line( ctx, '“', { x: W * 0.62, top: CH * 0.36, lh: CH * 0.7, size: Math.round( CH * 0.8 ), weight: 700, fam: 'georgia', color: 'rgba(255,255,255,.06)', align: 'center' } );
		var D = Math.round( W * ( ukLong( R ) ? 0.27 : 0.33 ) ), px = 100, py = CH > 1150 ? 150 : 120, cx = px + D / 2, cy = py + D / 2;
		/* the swoosh: from the top edge down round the left of the photo, under it and away to the right */
		ctx.save(); ctx.lineCap = 'round';
		ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 10;
		ctx.beginPath(); ctx.moveTo( cx + D * 0.7, -20 ); ctx.bezierCurveTo( cx - D * 0.95, -10, cx - D * 0.98, cy + D * 0.5, cx - D * 0.2, cy + D * 0.66 );
		ctx.bezierCurveTo( cx + D * 0.3, cy + D * 0.74, cx + D * 0.66, cy + D * 0.66, cx + D * 0.86, cy + D * 0.5 ); ctx.stroke();
		ctx.strokeStyle = hexA( Q.tint, 0.5 ); ctx.lineWidth = 4;
		ctx.beginPath(); ctx.moveTo( cx + D * 0.9, -20 ); ctx.bezierCurveTo( cx - D * 1.1, -6, cx - D * 1.12, cy + D * 0.4, cx - D * 0.62, cy + D * 0.62 ); ctx.stroke();
		ctx.restore();
		ukCircle( ctx, R, Q, px, py, D, [ [ 9, '#FFFFFF' ], [ 15, Q.deep ] ] );
		logo( ctx, W - 64, 58, 170, '#FFFFFF', 'right', A );
		var nx = px + D + 70, nw = W - 100 - nx, ny = cy - ukWhoH( R ) / 2;
		ukWho( ctx, R, W - 100, ny, nw, { name: '#FFFFFF', role: Q.tint }, 'right' );
		rfill( ctx, W - 66, ny + 10, 90, 22, 11, '#FFFFFF' );
		ukPill( ctx, R.tag, nx, ny - 70, 'left', { fill: 'rgba(255,255,255,.16)', color: '#FFFFFF' } );
		var tTop = Math.round( cy + D * 0.74 + 56 ), tBot = CH - 110;
		ukText( ctx, R, { x: 84, y: tTop, w: W - 168, h: tBot - tTop }, { ink: '#FFFFFF', hi: Q.acc, max: 62, min: 26, fam: 'sans', weight: 600, valign: 'top' } );
		ctx.save(); ctx.font = fontStr( 600, 26, 'sans' ); if ( 'letterSpacing' in ctx ) { ctx.letterSpacing = '6px'; }
		ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.textAlign = 'center'; ctx.fillText( watermark(), W / 2, CH - 50 ); ctx.restore();
	}

	/* 21 · মঞ্চে বক্তা — the quote on a soft page at the top, the speaker standing big at bottom right,
	   the name on an accent bar at bottom left */
	function ukStage( ctx, W, CH, R, P, o, A ) {
		ctx.fillStyle = cssLinear( ctx, 180, 0, 0, W, CH, [ [ 0, '#FFFFFF' ], [ 1, mixHex( P.tint, '#FFFFFF', 0.4 ) ] ] ); ctx.fillRect( 0, 0, W, CH );
		ukDots( ctx, W, CH, hexA( P.b, 0.06 ), 34 );
		var hP = Math.round( CH * ( ukLong( R ) ? 0.5 : 0.6 ) ), wP = Math.round( W * 0.5 );
		ctx.save(); ctx.fillStyle = hexA( P.b, 0.12 ); ctx.beginPath(); ctx.arc( W - wP / 2, CH - hP * 0.42, wP * 0.5, 0, Math.PI * 2 ); ctx.fill(); ctx.restore();
		nPoly( ctx, [ [ W * 0.52, CH ], [ W, CH - hP * 0.55 ], [ W, CH ] ], hexA( P.acc, 0.9 ) );
		ukPerson( ctx, R.img, W - wP - 10, CH - hP, wP + 10, hP, R.pf, R.pz, { fade: { top: 0.16, left: 0.18, right: 0 } } );
		rect( ctx, 0, 0, W, 12, P.b );
		logo( ctx, 64, 56, 170, P.b, 'left', A );
		ukPill( ctx, R.tag, W - 64, 46, 'right', { fill: P.b, color: '#FFFFFF' } );
		ukMarks66( ctx, 58, 140, 60, P.acc );
		var hi = nHi( P, true, o ), tw = R.img ? W - 128 : W - 128, tBot = R.img ? CH - hP + 40 : CH - 220;
		ukText( ctx, R, { x: 64, y: 248, w: tw, h: Math.max( 140, tBot - 248 ) }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 62, min: 26, valign: 'top' } );
		var whoH = ukWhoH( R ), bw = Math.round( W * ( R.img ? 0.5 : 0.9 ) ), by = CH - 70 - whoH - 30;
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 20; rfill( ctx, 40, by, bw, whoH + 30, 14, P.deep ); ctx.restore();
		rect( ctx, 40, by, 12, whoH + 30, P.acc );
		ukWho( ctx, R, 76, by + 14, bw - 60, { name: '#FFFFFF', role: P.tint } );
		ukSite( ctx, 64, CH - 52, P.b );
	}

	/* 22 · মুখোমুখি — two people at the bottom corners on a dark page (the speaker left, the other right),
	   the quote on a white card between them */
	function ukFace( ctx, W, CH, R, P, o, A ) {
		nGrad( ctx, P, 0, 0, W, CH, 165 ); nGlow( ctx, P, W / 2, CH * 0.8, W * 0.6, 0.35 );
		var two = !! R.img2, hP = Math.round( CH * 0.42 ), wP = Math.round( W * ( two ? 0.46 : 0.6 ) );
		ctx.save(); ctx.beginPath(); ctx.rect( 0, 0, W, CH ); ctx.clip();
		if ( two ) {
			ukPerson( ctx, R.img, 0, CH - hP, wP, hP, R.pf, R.pz, { fade: { top: 0.2, left: 0, right: 0.26 } } );
			ukPerson( ctx, R.img2, W - wP, CH - hP, wP, hP, R.pf2, R.pz2, { fade: { top: 0.2, left: 0.26, right: 0 } } );
			nPoly( ctx, [ [ W / 2 - 14, CH - hP + 40 ], [ W / 2 + 22, CH - hP + 40 ], [ W / 2 - 4, CH - hP * 0.55 ], [ W / 2 + 26, CH - hP * 0.55 ], [ W / 2 - 22, CH - 20 ], [ W / 2 - 2, CH - hP * 0.45 ], [ W / 2 - 30, CH - hP * 0.45 ] ], P.acc );
		} else {
			ukPerson( ctx, R.img, ( W - wP ) / 2, CH - hP, wP, hP, R.pf, R.pz, { fade: { top: 0.2, left: 0.22, right: 0.22 } } );
		}
		ctx.restore();
		var cx = 56, cy = 130, cw = W - 112, ch = CH - hP - cy + 10;
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 10; rfill( ctx, cx, cy, cw, ch, 28, '#FFFFFF' ); ctx.restore();
		ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo( cx + ( two ? 140 : cw / 2 - 40 ), cy + ch - 2 ); ctx.lineTo( cx + ( two ? 240 : cw / 2 + 40 ), cy + ch - 2 ); ctx.lineTo( cx + ( two ? 130 : cw / 2 ), cy + ch + 46 ); ctx.closePath(); ctx.fill();
		logo( ctx, 64, 48, 160, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 64, 40, 'right', { fill: P.acc, color: P.accInk } );
		ukMarks66( ctx, cx + 34, cy + 26, 44, P.b );
		var whoH = ukWhoH( R, 0.86 ), hi = nHi( P, true, o );
		ukText( ctx, R, { x: cx + 40, y: cy + 112, w: cw - 80, h: ch - 112 - whoH - 40 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 56, min: 24 } );
		rect( ctx, cx + 40, cy + ch - whoH - 34, 56, 4, P.acc );
		ukWho( ctx, R, cx + 40, cy + ch - whoH - 22, cw - 80, { name: P.deep, role: UKM }, 'left', 0.86 );
		ukSite( ctx, W - 64, CH - 46, 'rgba(255,255,255,.75)', 'right' );
	}

	/* 23 · ছবি থেকে সাদা পাতা — the photo on the left melts into a white page; big marks and the quote on the right */
	function ukMelt( ctx, W, CH, R, P, o, A ) {
		rect( ctx, 0, 0, W, CH, '#FFFFFF' );
		var pw = Math.round( W * 0.5 );
		if ( ! ukPerson( ctx, R.img, 0, 0, pw + 120, CH, R.pf, R.pz, { fade: { top: 0, left: 0, right: 0.4 } } ) ) { nGrad( ctx, P, 0, 0, pw, CH, 160 ); }
		rect( ctx, 0, CH - 16, W, 16, P.b ); rect( ctx, 0, CH - 16, Math.round( W * 0.3 ), 16, P.acc );
		var tx = pw + 10, tw = W - 56 - tx;
		logo( ctx, W - 56, 54, 160, P.b, 'right', A );
		ukMarks66( ctx, tx, 136, 56, P.b );
		line( ctx, R.tag, { x: tx + 150, top: 150, lh: 36, size: 24, weight: 600, color: P.b, maxW: tw - 150 } );
		var whoH = ukWhoH( R, 0.9 ), wTop = CH - 60 - whoH - 40, hi = nHi( P, true, o );
		ukText( ctx, R, { x: tx, y: 250, w: tw, h: wTop - 40 - 250 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 54, min: 22 } );
		rect( ctx, tx, wTop - 18, 60, 5, P.acc );
		ukWho( ctx, R, tx, wTop, tw, { name: P.deep, role: UKM }, 'left', 0.9 );
		ukSite( ctx, W - 56, CH - 16 - 46, P.b, 'right' );
	}

	/* 24 · ফিতায় মোড়া — a coloured frame with a ribbon at the top, the round photo breaking the ribbon,
	   the quote on a white panel */
	function ukRibbon( ctx, W, CH, R, P, o, A ) {
		var Q = o.palette ? P : Object.assign( {}, UK_RED, hexOk( o.accent ) ? { acc: P.acc, accInk: P.accInk } : {} );
		ctx.fillStyle = cssLinear( ctx, 160, 0, 0, W, CH, [ [ 0, Q.b ], [ 1, Q.a ] ] ); ctx.fillRect( 0, 0, W, CH );
		var D = Math.round( W * ( ukLong( R ) ? 0.2 : 0.25 ) ), pTop = 150, panelY = pTop + D * 0.55, m = 44;
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 30; rfill( ctx, m, panelY, W - 2 * m, CH - panelY - 96, 18, '#FFFFFF' ); ctx.restore();
		nPoly( ctx, [ [ 0, 86 ], [ W, 86 ], [ W, 132 ], [ 0, 132 ] ], hexA( '#000000', 0.18 ) );
		logo( ctx, 64, 34, 150, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 64, 28, 'right', { fill: Q.acc, color: Q.accInk } );
		ukCircle( ctx, R, Q, W / 2 - D / 2, pTop - D * 0.2, D, [ [ 8, '#FFFFFF' ], [ 14, Q.acc ] ] );
		var top = pTop - D * 0.2 + D + 30, whoH = ukWhoH( R ), wTop = CH - 96 - 36 - whoH, hi = nHi( Q, true, o );
		line( ctx, '“', { x: W / 2, top: panelY + D * 0.5, lh: 300, size: 340, weight: 700, fam: 'georgia', color: hexA( Q.b, 0.07 ), align: 'center' } );
		ukText( ctx, R, { x: m + 60, y: top, w: W - 2 * m - 120, h: wTop - 30 - top }, { wrap: true, align: 'center', ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 70, min: 24 } );
		rect( ctx, W / 2 - 30, wTop - 16, 60, 4, Q.b );
		ukWho( ctx, R, W / 2, wTop, W - 2 * m - 120, { name: Q.deep, role: UKM }, 'center' );
		ukSite( ctx, W / 2, CH - 64, 'rgba(255,255,255,.85)', 'center' );
	}

	/* ================================================================== 2.8.11 · r60 — six more উক্তি designs */
	/* 25 · খবরের পর্দা — the photo fills the top like a TV frame, a red "উক্তি" tab, the quote on a dark band,
	   the name on a yellow strip (a lower third) */
	function ukPanel( ctx, W, CH, R, P, o, A ) {
		var ph = Math.round( CH * ( ukLong( R ) ? 0.36 : 0.46 ) );
		rect( ctx, 0, 0, W, CH, P.deep );
		ctx.save(); ctx.beginPath(); ctx.rect( 0, 0, W, ph ); ctx.clip(); ukImg( ctx, R, P, 0, 0, W, ph ); ctx.restore();
		ctx.fillStyle = cssLinear( ctx, 180, 0, ph - 220, W, 220, [ [ 0, hexA( P.deep, 0 ) ], [ 1, P.deep ] ] ); ctx.fillRect( 0, ph - 220, W, 220 );
		logo( ctx, W - 56, 44, 160, '#FFFFFF', 'right', A );
		var whoH = ukWhoH( R ), nameTop = ph - 30, hi = { hi: P.acc };
		rect( ctx, 0, nameTop, W * 0.86, 84, P.acc ); rect( ctx, 0, nameTop, 18, 84, '#E5252A' );
		if ( R.name ) { line( ctx, R.name, { x: 56, top: nameTop + 12, lh: 60, size: 44, min: 26, weight: 700, fam: 'serif', color: P.accInk, maxW: W * 0.86 - 90 } ); }
		var y = nameTop + 84;
		if ( R.role ) { rect( ctx, 0, y, W * 0.7, 50, 'rgba(0,0,0,.55)' ); line( ctx, R.role, { x: 56, top: y + 8, lh: 34, size: 26, min: 18, color: '#FFFFFF', maxW: W * 0.7 - 90 } ); y += 50; }
		ukPill( ctx, R.tag, 56, 40, 'left', { fill: '#E5252A', color: '#FFFFFF' } );
		var top = y + 50, bot = CH - 110 - ( R.src ? 40 : 0 );
		ukMarks66( ctx, 56, top - 4, 44, P.acc );
		ukText( ctx, R, { x: 160, y: top, w: W - 216, h: bot - top }, { ink: '#FFFFFF', hi: hi.hi, max: 64, min: 26 } );
		if ( R.src ) { line( ctx, R.src, { x: 160, top: CH - 140, lh: 32, size: 22, color: P.tint, maxW: W - 220 } ); }
		rect( ctx, 0, CH - 76, W, 2, hexA( '#FFFFFF', 0.18 ) );
		ukSite( ctx, 56, CH - 58, P.tint, 'left' );
		void whoH;
	}

	/* 26 · তুলির টান — light page, a painted blob behind a round photo at the top-left, the quote large,
	   a brush-stroke underline under the name */
	function ukBrush( ctx, W, CH, R, P, o, A ) {
		var bg = mixHex( P.tint, '#FFFFFF', 0.8 ), hi = nHi( P, true, o ), D = R.img ? 300 : 0, rnd = ukRand( 77 );
		rect( ctx, 0, 0, W, CH, bg );
		ctx.fillStyle = hexA( P.acc, 0.9 ); ctx.beginPath();
		for ( var i = 0; i <= 24; i++ ) {
			var a = ( i / 24 ) * Math.PI * 2, rr = ( D ? D * 0.62 : 120 ) * ( 0.9 + rnd() * 0.18 );
			var px = 96 + ( D ? D / 2 : 120 ) + Math.cos( a ) * rr * 1.08, py = 150 + ( D ? D / 2 : 90 ) + Math.sin( a ) * rr;
			if ( 0 === i ) { ctx.moveTo( px, py ); } else { ctx.lineTo( px, py ); }
		}
		ctx.closePath(); ctx.fill();
		if ( D ) { ukCircle( ctx, R, P, 96, 150, D, [ [ 8, '#FFFFFF' ] ] ); } else { ukMarks66( ctx, 120, 150, 90, P.deep ); }
		logo( ctx, W - 60, 56, 160, P.b, 'right', A );
		ukPill( ctx, R.tag, W - 60, 130, 'right', { fill: P.b, color: '#FFFFFF' } );
		var top = 150 + ( D || 180 ) + 70, whoH = ukWhoH( R ), wTop = CH - 90 - whoH;
		ukText( ctx, R, { x: 64, y: top, w: W - 128, h: wTop - 50 - top }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 72, min: 26 } );
		var end = ukWho( ctx, R, 64, wTop, W - 128, { name: P.deep, role: UKM }, 'left' );
		ctx.strokeStyle = P.acc; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo( 66, wTop - 26 ); ctx.quadraticCurveTo( 140, wTop - 34, 220, wTop - 22 ); ctx.stroke(); ctx.lineCap = 'butt';
		ukSite( ctx, W - 60, CH - 60, UKM, 'right' );
		void end;
	}

	/* 27 · নোটবুকের পাতা — a squared notebook page, the photo taped on at a slight tilt, the quote in a hand of ink */
	function ukNote( ctx, W, CH, R, P, o, A ) {
		var hi = nHi( P, true, o );
		rect( ctx, 0, 0, W, CH, '#FFFEF8' );
		for ( var x = 0; x < W; x += 40 ) { rect( ctx, x, 0, 1, CH, 'rgba(37,99,235,.08)' ); }
		for ( var y = 0; y < CH; y += 40 ) { rect( ctx, 0, y, W, 1, 'rgba(37,99,235,.08)' ); }
		rect( ctx, 96, 0, 3, CH, 'rgba(229,37,42,.35)' );
		var pw = R.img ? 340 : 0, ph = Math.round( pw * 1.18 );
		if ( pw ) {
			ctx.save(); ctx.translate( W - 90 - pw / 2, 90 + ph / 2 ); ctx.rotate( 0.05 );
			ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; rect( ctx, -pw / 2 - 16, -ph / 2 - 16, pw + 32, ph + 70, '#FFFFFF' ); ctx.shadowColor = 'transparent';
			ctx.save(); ctx.beginPath(); ctx.rect( -pw / 2, -ph / 2, pw, ph ); ctx.clip(); ukImg( ctx, R, P, -pw / 2, -ph / 2, pw, ph ); ctx.restore();
			ctx.rotate( -0.12 ); rect( ctx, -70, -ph / 2 - 36, 140, 40, 'rgba(255,214,90,.75)' );
			ctx.restore();
		}
		logo( ctx, 130, 60, 160, P.b, 'left', A );
		ukPill( ctx, R.tag, 130, 140, 'left', { fill: P.acc, color: P.accInk } );
		var top = pw ? 90 + ph + 110 : 260, whoH = ukDashH( R ), wTop = CH - 100 - whoH;
		if ( ! pw ) { ukMarks66( ctx, 130, 200, 70, P.b ); }
		ukText( ctx, R, { x: 130, y: top, w: W - 200, h: wTop - 40 - top }, { ink: '#1E2A44', hi: hi.hi, hiBg: hi.hiBg, max: 66, min: 26, fam: 'lit', weight: 400 } );
		ukDash( ctx, R, 130, wTop, W - 200, P.deep, UKM );
		ukSite( ctx, W - 60, CH - 60, UKM, 'right' );
	}

	/* 28 · বড় হরফ — a solid colour page, the quote as giant type (no photo needed); a small round photo with the name at the foot */
	function ukBold( ctx, W, CH, R, P, o, A ) {
		var bg = P.acc, ink = P.accInk, dark = lum( bg ) < 0.33;
		rect( ctx, 0, 0, W, CH, bg );
		line( ctx, '“', { x: W - 30, top: -60, lh: 520, size: 620, weight: 700, fam: 'georgia', color: hexA( dark ? '#FFFFFF' : '#000000', 0.08 ), align: 'right' } );
		logo( ctx, 64, 60, 160, dark ? '#FFFFFF' : P.deep, 'left', A );
		ukPill( ctx, R.tag, W - 64, 56, 'right', { fill: P.deep, color: '#FFFFFF' } );
		var D = R.img ? 150 : 0, whoH = Math.max( D, ukWhoH( R ) ), wTop = CH - 80 - whoH, top = 190;
		ukText( ctx, R, { x: 64, y: top, w: W - 128, h: wTop - 60 - top }, { ink: ink, hi: dark ? '#FFFFFF' : P.deep, max: 96, min: 30, fam: 'sans', weight: 700, lh: 1.25 } );
		rect( ctx, 64, wTop - 30, W - 128, 4, hexA( dark ? '#FFFFFF' : '#000000', 0.25 ) );
		if ( D ) { ukCircle( ctx, R, P, 64, wTop, D, [ [ 6, dark ? '#FFFFFF' : P.deep ] ] ); }
		ukWho( ctx, R, 64 + ( D ? D + 30 : 0 ), wTop + Math.max( 0, ( D - ukWhoH( R ) ) / 2 ), W - 128 - D - 220, { name: ink, role: hexA( ink, 0.8 ) }, 'left' );
		ukSite( ctx, W - 64, CH - 64, hexA( ink, 0.8 ), 'right' );
	}

	/* 29 · উল্লম্ব নামফলক — the photo on the right side, full height; a dark column on the left with the
	   speaker's name running up the edge */
	function ukVert( ctx, W, CH, R, P, o, A ) {
		var pw = Math.round( W * 0.44 ), px = W - pw;
		nGrad( ctx, P, 0, 0, W, CH, 160 );
		ctx.save(); ctx.beginPath(); ctx.rect( px, 0, pw, CH ); ctx.clip(); ukImg( ctx, R, P, px, 0, pw, CH ); ctx.restore();
		ctx.fillStyle = cssLinear( ctx, 90, px, 0, 160, CH, [ [ 0, P.deep ], [ 1, hexA( P.deep, 0 ) ] ] ); ctx.fillRect( px, 0, 160, CH );
		rect( ctx, 0, 0, 92, CH, P.acc );
		if ( R.name ) {
			ctx.save(); ctx.translate( 46, CH - 60 ); ctx.rotate( -Math.PI / 2 );
			line( ctx, R.name, { x: 0, top: -30, lh: 60, size: 44, min: 24, weight: 700, fam: 'serif', color: P.accInk, maxW: CH - 300 } );
			ctx.restore();
		}
		logo( ctx, 140, 60, 160, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, 140, 140, 'left', { fill: hexA( '#FFFFFF', 0.14 ), color: '#FFFFFF' } );
		ukMarks66( ctx, 140, 230, 64, P.acc );
		var whoH = ukWhoH( R ), wTop = CH - 90 - whoH, top = 340;
		ukText( ctx, R, { x: 140, y: top, w: px - 140 + 40, h: wTop - 40 - top }, { ink: '#FFFFFF', hi: P.acc, max: 62, min: 24 } );
		ukWho( ctx, R, 140, wTop, px - 140, { name: P.acc, role: P.tint }, 'left' );
		ukSite( ctx, W - 40, CH - 56, '#FFFFFF', 'right' );
	}

	/* 30 · ঢেউ ও ছবি — the photo on top with a wavy lower edge, a white page under it with the quote */
	function ukWave( ctx, W, CH, R, P, o, A ) {
		var ph = Math.round( CH * ( ukLong( R ) ? 0.38 : 0.5 ) ), hi = nHi( P, true, o );
		rect( ctx, 0, 0, W, CH, '#FFFFFF' );
		var wave = function ( dy ) { ctx.beginPath(); ctx.moveTo( 0, 0 ); ctx.lineTo( W, 0 ); ctx.lineTo( W, ph - 60 + dy ); ctx.bezierCurveTo( W * 0.72, ph + 60 + dy, W * 0.36, ph - 130 + dy, 0, ph - 10 + dy ); ctx.closePath(); };
		ctx.fillStyle = P.acc; wave( 22 ); ctx.fill();
		ctx.fillStyle = P.b; wave( 10 ); ctx.fill();
		ctx.save(); wave( 0 ); ctx.clip(); ukImg( ctx, R, P, 0, 0, W, ph + 70 ); ctx.restore();
		logo( ctx, 56, 44, 160, '#FFFFFF', 'left', A );
		ukPill( ctx, R.tag, W - 56, 40, 'right', { fill: P.acc, color: P.accInk } );
		ukBadge( ctx, W - 130, ph + 10, 56, P.b, '#FFFFFF' );
		var top = ph + 90, whoH = ukWhoH( R ), wTop = CH - 90 - whoH;
		ukText( ctx, R, { x: 64, y: top, w: W - 128, h: wTop - 40 - top }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 66, min: 24 } );
		rect( ctx, 64, wTop - 18, 70, 5, P.acc );
		ukWho( ctx, R, 64, wTop, W - 128 - 220, { name: P.deep, role: UKM }, 'left' );
		ukSite( ctx, W - 64, CH - 60, UKM, 'right' );
	}

	/* লিংক (1200 × 630): one shared layout, the photo cut the design's way (circle or panel), light/dark/gold */
	function ukLand( ctx, W, CH, R, P, o, A, spec ) {
		var tone = spec.tone, gold = 'gold' === tone, light = 'light' === tone;
		var ink = gold ? '#F5EBD7' : ( light ? UKI : '#FFFFFF' ), sub = gold ? '#CFC3A8' : ( light ? UKM : P.tint ), acc = gold ? '#D9B55B' : P.acc;
		if ( gold ) { rect( ctx, 0, 0, W, CH, '#0E0C09' ); } else if ( light ) { rect( ctx, 0, 0, W, CH, ukLight( P ) ); } else { nGrad( ctx, P, 0, 0, W, CH, 160 ); }
		var tx;
		if ( 'circle' === spec.shape ) {
			var D = 380; ukCircle( ctx, R, P, 70, ( CH - D ) / 2, D, [ [ 8, gold ? acc : '#FFFFFF' ], [ 16, acc ] ] ); tx = 70 + D + 70;
		} else {
			var pw = 460;
			ctx.save(); ctx.beginPath();
			if ( 'slash' === spec.shape ) { ctx.moveTo( 0, 0 ); ctx.lineTo( pw + 60, 0 ); ctx.lineTo( pw - 60, CH ); ctx.lineTo( 0, CH ); } else { ctx.rect( 0, 0, pw, CH ); }
			ctx.closePath(); ctx.clip(); ukImg( ctx, R, P, 0, 0, pw + 60, CH, 'clip' === spec.id ); ctx.restore();
			rect( ctx, 'slash' === spec.shape ? 0 : pw - 4, 0, 'slash' === spec.shape ? 0 : 8, CH, acc );
			tx = pw + 80;
		}
		var tw = W - 60 - tx;
		logo( ctx, W - 60, 44, 150, gold ? acc : ( light ? P.b : '#FFFFFF' ), 'right', A );
		ukMark( ctx, tx - 6, 40, 120, acc );
		var whoH = ukWhoH( R, 0.85 ), whoTop = CH - 44 - whoH, hi = light ? nHi( P, true, o ) : { hi: acc };
		ukText( ctx, R, { x: tx, y: 140, w: tw, h: whoTop - 28 - 140 }, { ink: ink, hi: hi.hi, hiBg: hi.hiBg, max: 52, min: 20 } );
		ukWho( ctx, R, tx, whoTop, tw - 170, { name: gold ? '#E2C275' : ink, role: sub }, 'left', 0.85 );
		ukSite( ctx, W - 60, CH - 44 - 28, gold ? '#A89C82' : sub, 'right' );
	}

	/* id → [draw, label, meta]. meta: shape (circle | side | full | top | slash), tone (dark | light | gold),
	   cap (how much text it holds well: 1 short … 3 long), photo (need: looks bare without one) and wants
	   (the photo it suits: tall | wide | any). The studio's স্বয়ংক্রিয় কার্ড picks by these. */
	var UK = {
		ukring:     [ ukRing, 'গোল ছবি ও আলোর রিং', { shape: 'circle', tone: 'dark', cap: 2, photo: 'opt', wants: 'any' } ],
		uksplit:    [ ukSplit, 'আধাআধি ভাগ', { shape: 'side', tone: 'dark', cap: 2, photo: 'need', wants: 'tall' } ],
		ukslash:    [ ukSlash, 'তির্যক কাট', { shape: 'slash', tone: 'dark', cap: 2, photo: 'need', wants: 'any' } ],
		ukarch:     [ ukArch, 'খিলান জানালা', { shape: 'side', tone: 'light', cap: 2, photo: 'need', wants: 'tall' } ],
		ukduo:      [ ukDuo, 'নীল ডুয়োটোন', { shape: 'full', tone: 'dark', cap: 2, photo: 'need', wants: 'any' } ],
		ukpolaroid: [ ukPolaroid, 'পোলারয়েড ছবি', { shape: 'top', tone: 'dark', cap: 2, photo: 'need', wants: 'any' } ],
		ukcinema:   [ ukCinema, 'সিনেমাটিক', { shape: 'full', tone: 'dark', cap: 2, photo: 'need', wants: 'wide' } ],
		ukstrip:    [ ukStrip, 'পাশের ফিতা ও নামফলক', { shape: 'side', tone: 'light', cap: 3, photo: 'need', wants: 'tall' } ],
		ukhex:      [ ukHex, 'ষড়ভুজ ছবি', { shape: 'circle', tone: 'dark', cap: 1, photo: 'opt', wants: 'any' } ],
		ukblob:     [ ukBlob, 'নরম ব্লব', { shape: 'circle', tone: 'light', cap: 2, photo: 'need', wants: 'any' } ],
		uktorn:     [ ukTorn, 'ছেঁড়া কাগজ', { shape: 'top', tone: 'light', cap: 2, photo: 'need', wants: 'wide' } ],
		ukclip:     [ ukClip, 'খবরের কাগজের কাটিং', { shape: 'side', tone: 'light', cap: 3, photo: 'opt', wants: 'tall' } ],
		ukglass:    [ ukGlass, 'কাচের কার্ড', { shape: 'circle', tone: 'dark', cap: 2, photo: 'need', wants: 'any' } ],
		ukglyph:    [ ukGlyph, 'বড় উদ্ধৃতিচিহ্ন', { shape: 'side', tone: 'dark', cap: 2, photo: 'need', wants: 'tall' } ],
		ukmag:      [ ukMag, 'ম্যাগাজিন প্রচ্ছদ', { shape: 'full', tone: 'dark', cap: 1, photo: 'need', wants: 'tall' } ],
		ukmini:     [ ukMini, 'সাদা মিনিমাল ও স্বাক্ষর', { shape: 'circle', tone: 'light', cap: 3, photo: 'opt', wants: 'any' } ],
		ukgold:     [ ukGold, 'কালো-সোনালি রাজকীয়', { shape: 'circle', tone: 'gold', cap: 2, photo: 'opt', wants: 'any' } ],
		ukbubble:   [ ukBubble, 'কথার বুদবুদ', { shape: 'circle', tone: 'dark', cap: 2, photo: 'opt', wants: 'any' } ],
		/* 2.8.4 — two = also uses the second photo (who the quote is about) */
		ukduet:     [ ukDuet, 'দুই ছবি ও রঙিন পাটা', { shape: 'side', tone: 'light', cap: 2, photo: 'need', wants: 'tall', two: true, isNew: true } ],
		ukswoosh:   [ ukSwoosh, 'লাল বাঁক ও গোল ছবি', { shape: 'circle', tone: 'dark', cap: 2, photo: 'opt', wants: 'any', isNew: true } ],
		ukstage:    [ ukStage, 'মঞ্চে বক্তা', { shape: 'side', tone: 'light', cap: 2, photo: 'need', wants: 'tall', isNew: true } ],
		ukface:     [ ukFace, 'মুখোমুখি দুজন', { shape: 'side', tone: 'dark', cap: 2, photo: 'need', wants: 'tall', two: true, isNew: true } ],
		ukmelt:     [ ukMelt, 'ছবি থেকে সাদা পাতা', { shape: 'side', tone: 'light', cap: 2, photo: 'need', wants: 'tall', isNew: true } ],
		ukribbon:   [ ukRibbon, 'ফিতা ও গোল ছবি', { shape: 'circle', tone: 'light', cap: 2, photo: 'opt', wants: 'any', isNew: true } ],
		/* 2.8.11 (r60) */
		ukpanel:    [ ukPanel, 'খবরের পর্দা ও নামফলক', { shape: 'top', tone: 'dark', cap: 2, photo: 'need', wants: 'wide', isNew: true } ],
		ukbrush:    [ ukBrush, 'তুলির টান', { shape: 'circle', tone: 'light', cap: 2, photo: 'opt', wants: 'any', isNew: true } ],
		uknote:     [ ukNote, 'নোটবুকের পাতা', { shape: 'top', tone: 'light', cap: 2, photo: 'opt', wants: 'tall', isNew: true } ],
		ukbold:     [ ukBold, 'বড় হরফ', { shape: 'circle', tone: 'light', cap: 1, photo: 'opt', wants: 'any', isNew: true } ],
		ukvert:     [ ukVert, 'উল্লম্ব নামফলক', { shape: 'side', tone: 'dark', cap: 2, photo: 'need', wants: 'tall', isNew: true } ],
		ukwave:     [ ukWave, 'ঢেউ ও ছবি', { shape: 'top', tone: 'light', cap: 2, photo: 'need', wants: 'any', isNew: true } ]
	};
	function ukDraw( id, ctx, W, H, d, o, A ) {
		var CH = H - ( o.ad ? STRIP_H : 0 ), R = ukRoles( d, A ), P = ukPal( d, o ), spec = UK[ id ];
		if ( 1200 === W ) { ukLand( ctx, W, CH, R, P, o, A, Object.assign( { id: id }, spec[ 2 ] ) ); return; }
		spec[ 0 ]( ctx, W, CH, R, P, o, A );
	}

	/* ================================================================== registry */
	var templates = {
		morning:    { label: 'শুভ সকাল', ad: true, photo: true, presets: { bhor: 'মিহা ভোর', nilpar: 'নীল পাড়', side: 'পার্শ্ব-ফিতা' },
			fields: [ 'title', 'caption', 'credit', 'image', 'focus', 'zoom', 'dates{weekday,gregorian,bangla,hijri}' ], draw: morning },
		opinion:    { label: 'মতামত', ad: true, photo: false, presets: { blue: 'মিহা নীল', navy: 'রাতের নীল', paper: 'সাদা কাগজ', kagoj: 'কাগজের পাতা', potrika: 'খবরের কাগজ', moncho: 'নীল মঞ্চ', uddhriti: 'বড় উদ্ধৃতি', kolam: 'কলামের পাতা', lalrekha: 'লাল রেখা', shobuj: 'সবুজ-সোনালি', chhobi: 'ছবিতে লেখক' },
			fields: [ 'title', 'author_name', 'author_title', 'author_photo', 'show_photo', 'label' ], draw: opinion },
		feature:    { label: 'ফিচার', ad: true, photo: true, presets: { shade: 'ছায়া', vf2: 'দুই কোণ', band: 'নীল পাটাতন', dheu: 'মিহা ঢেউ' },
			fields: [ 'kicker', 'title', 'image', 'focus', 'zoom', 'byline' ], draw: function ( c, W, H, d, o, A ) { feature( c, W, H, d, o, A, false ); } },
		breaking:   { label: 'ব্রেকিং / সর্বশেষ', ad: true, photo: true, presets: { breaking: 'ব্রেকিং (লাল)', latest: 'সর্বশেষ (নীল)' },
			fields: [ 'variant(breaking|latest)', 'label', 'time', 'title', 'image', 'more' ], draw: breaking },
		quote:      { label: 'উক্তি', ad: true, photo: false, presets: { politics: 'রাজনীতি', faith: 'ধর্ম ও আধ্যাত্মিক', literature: 'সাহিত্য', inspire: 'অনুপ্রেরণা', history: 'ইতিহাস', sports: 'খেলা', opinion: 'মতামত' },
			fields: [ 'text', 'speaker', 'role', 'speaker_photo', 'type_label', 'frame', 'year' ], draw: quote },
		condolence: { label: 'শোক', ad: false, photo: true, presets: { dark: 'কালো', light: 'ধূসর-সাদা' },
			fields: [ 'pre', 'heading', 'name', 'role', 'dates_line', 'message', 'image' ], draw: condolence },
		category:   { label: 'বিভাগ ফ্রেম', ad: true, photo: true, presets: { shade: 'ছায়া', vf2: 'দুই কোণ', band: 'নীল পাটাতন', rongpata: 'রঙের পাটা', kona: 'রঙিন কোণ', chhapa: 'সাদা পাতা' },
			fields: [ 'category', 'color', 'title', 'image', 'focus', 'zoom' ], draw: function ( c, W, H, d, o, A ) { feature( c, W, H, d, o, A, true ); } }
	};
	templates.literature = { label: 'সাহিত্য', ad: true, photo: true, presets: { paper: 'কাগজ', window: 'জানালা ছবি', modern: 'আধুনিক', diary: 'ডায়েরির পাতা', split: 'ছবি পাশে', kalo: 'কালো মলাট' },
		fields: [ 'label', 'title', 'author', 'excerpt', 'image', 'focus', 'zoom' ], draw: literature };
	templates.poem = { label: 'কবিতা', ad: true, photo: true, presets: { paper: 'কাগজ ও লতা', night: 'রাতের আকাশ', photo: 'ছবির ওপর', nodi: 'নদী ও নৌকা', shada: 'সাদা মিনিমাল' },
		fields: [ 'label', 'title', 'author', 'poem', 'image', 'focus', 'zoom' ], draw: poem };
	templates.news = { label: 'নিউজ কার্ড', ad: true, photo: true, presets: NEWS_PRESETS,
		fields: [ 'title', 'category', 'date', 'image', 'focus', 'zoom', 'gallery[{image,focus,zoom}]', 'gallery_more' ], draw: news };
	templates.birthday = { label: 'জন্মদিন', ad: true, photo: true, presets: { confetti: 'উৎসব', night: 'তারার রাত', balloon: 'বেলুন' },
		fields: [ 'heading', 'name', 'role', 'message', 'image' ], draw: birthday };
	templates.day = { label: 'দিবস', ad: true, photo: true, presets: ( function () { var o = {}; Object.keys( DAY ).forEach( function ( k ) { o[ k ] = DAY[ k ].label; } ); return o; }() ),
		fields: [ 'title', 'subtitle', 'message', 'theme', 'image' ], draw: day };
	var ALIASES = { birth: 'birthday', 'news-card': 'news', dibos: 'day', shubho: 'morning', 'good-morning': 'morning', mot: 'opinion', latest: 'breaking', shok: 'condolence', cat: 'category', sahitya: 'literature', kobita: 'poem' };

	/* রেডিমেড নকশা: a built-in layout + a bundled transparent PNG (assets/frames/png/{file}-{W}x{H}.png) drawn where an
	   own frame would go (over the photo, under the text). Picked like any preset; the PHP list is meeha_studio_deco_presets(). */
	var DECO_NEWS = {
		surjo: [ 'classic', 'news-surjo-nil', 'সূর্য নীল' ], nokshi: [ 'overlay', 'news-nokshi-lalsobuj', 'নকশি লাল-সবুজ' ],
		sonali: [ 'band', 'news-bishesh-sonali', 'বিশেষ সোনালি' ], sorboshesh: [ 'band', 'news-sorboshesh', 'সর্বশেষ ট্যাগ' ],
		breakingband: [ 'overlay', 'news-breaking', 'ব্রেকিং ব্যান্ড' ], exclusive: [ 'classic', 'news-exclusive', 'এক্সক্লুসিভ ট্যাগ' ],
		special: [ 'classic', 'news-meeha-special', 'মিহা স্পেশাল' ], bracket: [ 'overlay', 'news-nil-bracket', 'নীল কর্নার ব্র্যাকেট' ]
	};
	var DECO = {
		news: DECO_NEWS,
		feature: ( function () { var o = {}; Object.keys( DECO_NEWS ).forEach( function ( k ) { o[ k ] = [ 'classic' === DECO_NEWS[ k ][ 0 ] ? 'band' : 'shade', DECO_NEWS[ k ][ 1 ], DECO_NEWS[ k ][ 2 ] ]; } ); return o; }() ),
		opinion: { sompadokiyo: [ 'paper', 'opinion-sompadokiyo', 'সম্পাদকীয়' ], bishleshon: [ 'blue', 'opinion-bishleshon', 'বিশ্লেষণ' ], kolom: [ 'blue', 'opinion-khola-kolom', 'খোলা কলম' ] }
	};
	DECO.category = DECO.feature;
	/* full-artwork types: the stock artwork stays (frameMode overlay), the PNG adds its border and ornaments */
	DECO.day = {
		bijoy: [ 'victory', 'bijoy-dibos', 'বিজয় দিবস (সবুজ পাড়)' ], swadhinota: [ 'independence', 'swadhinota-dibos', 'স্বাধীনতা দিবস (লাল-সবুজ পাড়)' ],
		ekushe: [ 'matribhasha', 'ekushe-february', 'অমর একুশে (বর্ণমালা ও মিনার)' ], boishakhpar: [ 'boishakh', 'pohela-boishakh', 'শুভ নববর্ষ (লাল ফোঁটা)' ],
		eidpar: [ 'eid', 'eid-mubarak', 'ঈদ মোবারক (সোনালি পাড়)' ], sharodiya: [ 'puja', 'sharodiya-shubhechha', 'শারদীয় শুভেচ্ছা (কাশফুল)' ]
	};
	DECO.birthday = { utsob: [ 'balloon', 'jonmodin-confetti', 'কনফেটি ও বেলুন' ], sonali: [ 'night', 'jonmodin-sonali', 'সোনালি পাড়' ] };
	DECO.condolence = { kalopar: [ 'light', 'shok-kalo-border', 'কালো পাড়' ], konafita: [ 'dark', 'shok-kona-fita', 'কোণের ফিতা (শ্রদ্ধাঞ্জলি)' ] };
	function decoOf( type, preset ) { var d = DECO[ type ]; return d && preset && Object.prototype.hasOwnProperty.call( d, preset ) ? d[ preset ] : null; }
	Object.keys( DECO ).forEach( function ( ty ) { if ( templates[ ty ] ) { var pr = Object.assign( {}, templates[ ty ].presets ); Object.keys( DECO[ ty ] ).forEach( function ( k ) { pr[ k ] = DECO[ ty ][ k ][ 2 ]; } ); templates[ ty ].presets = pr; } } );
	/* 2.4.4 নীল সংকলন on every tab: XDRAW entries + presets (after the old ones and the রেডিমেড ones) */
	Object.keys( NIL_FOR ).forEach( function ( ty ) {
		if ( ! templates[ ty ] ) { return; }
		var pr = Object.assign( {}, templates[ ty ].presets );
		XDRAW[ ty ] = XDRAW[ ty ] || {};
		NIL_FOR[ ty ].forEach( function ( id ) {
			if ( Object.prototype.hasOwnProperty.call( pr, id ) ) { return; }
			pr[ id ] = ( NIL_LABEL[ ty ] && NIL_LABEL[ ty ][ id ] ) || NIL[ id ][ 1 ];
			XDRAW[ ty ][ id ] = function ( c, W, H, d, o, A ) { nilDraw( ty, id, c, W, H, d, o, A ); };
		} );
		templates[ ty ].presets = pr;
	} );
	/* studio sections: which collapsible group a design belongs to */
	var GROUP_LABELS = { common: 'সাধারণ', minimal: 'মিনিমাল', breaking: 'ব্রেকিং', vibrant: 'উজ্জ্বল ও ভাইব্রেন্ট', collage: 'কোলাজ', circle: 'গোল ছবি ও উক্তি', ukti: 'উক্তি কার্ড', classic: 'আগের নকশা', readymade: 'রেডিমেড', own: 'নিজের ফ্রেম' };
	var OLD_GROUP = {
		news: { classic: 'common', overlay: 'common', band: 'common', dheu: 'common', chobi: 'common', frame: 'minimal', headline: 'minimal', dheubreaking: 'breaking', collage: 'collage' },
		breaking: { breaking: 'common', latest: 'common' },
		feature: { shade: 'common', band: 'common', dheu: 'common' },
		category: { shade: 'common', band: 'common', rongpata: 'common', chhapa: 'minimal' },
		opinion: { blue: 'common', navy: 'common', paper: 'minimal', uddhriti: 'circle' },
		literature: { paper: 'common', window: 'common', modern: 'common' },
		poem: { paper: 'common', night: 'common', photo: 'common', shada: 'minimal' }
	};
	var OPEN_TYPES = { quote: 1, morning: 1, day: 1, birthday: 1, condolence: 1 };
	function groupOf( type, preset ) {
		type = ALIASES[ type ] || type;
		if ( NOTUN[ type ] && NOTUN[ type ][ preset ] ) { return 'notun'; }
		if ( 'quote' === type && UK[ preset ] ) { return 'ukti'; }
		if ( decoOf( type, preset ) ) { return 'readymade'; }
		if ( NIL[ preset ] && NIL_FOR[ type ] && NIL_FOR[ type ].indexOf( preset ) > -1 ) { return NIL_COMMON[ type ] && NIL_COMMON[ type ][ preset ] ? 'common' : NIL[ preset ][ 2 ]; }
		if ( OPEN_TYPES[ type ] ) { return 'common'; }
		var g = OLD_GROUP[ type ] && OLD_GROUP[ type ][ preset ];
		return g || 'classic';
	}
	/* ================================================================== 2.8.4 (r53) · শুভ সকাল, new designs
	   Hafiz: only the minimal ones were usable, the rest looked empty. These fill the card: a big greeting,
	   the weekday, all three dates, a short message for the day (data.message; when empty one of MO_MSG is
	   picked by the date, so it changes every day), the photo and its credit. */
	var MO_MSG = [
		'নতুন দিন, নতুন আশা। দিনটি ভালো কাটুক।',
		'সঠিক খবরের সঙ্গে শুরু হোক আপনার সকাল।',
		'এক কাপ চা আর মিহা নিউজ—সকালটা হোক সুন্দর।',
		'আজকের দিনটি হোক কল্যাণের, সাফল্যের।',
		'সুস্থ থাকুন, সচেতন থাকুন।',
		'ভোরের আলোয় ভরে উঠুক আপনার দিন।',
		'হাসিমুখে শুরু হোক দিনের পথচলা।',
		'পরিবারের সবাইকে নিয়ে কাটুক একটি সুন্দর দিন।',
		'আজও থাকুক সততা, সাহস আর ভালোবাসা।',
		'রোদ্দুরের মতো উজ্জ্বল হোক আজকের দিন।'
	];
	function moMsg( d ) {
		var m = strKeepNl( d.message );
		if ( m ) { return m; }
		if ( false === d.auto_message ) { return ''; }
		var k = str( ( d.dates || {} ).gregorian ) || str( ( d.dates || {} ).weekday ), h = 0;
		for ( var i = 0; i < k.length; i++ ) { h = ( h * 31 + k.charCodeAt( i ) ) % 100003; }
		return MO_MSG[ h % MO_MSG.length ];
	}
	function moParts( d ) {
		var dt = d.dates || {}, g = str( dt.gregorian ).split( /\s+/ );
		return { wd: str( dt.weekday ), day: g[ 0 ] || '', month: g.slice( 1 ).join( ' ' ), greg: str( dt.gregorian ), bn: str( dt.bangla ), hj: str( dt.hijri ),
			title: str( d.title ) || 'শুভ সকাল', msg: moMsg( d ), credit: str( d.credit ), cap: str( d.caption ) };
	}
	/* a rising sun: disc + rays (r = disc radius) */
	function moSun( ctx, cx, cy, r, color, rays ) {
		ctx.save(); ctx.fillStyle = color; ctx.beginPath(); ctx.arc( cx, cy, r, 0, Math.PI * 2 ); ctx.fill();
		if ( rays ) {
			ctx.strokeStyle = color; ctx.lineWidth = Math.max( 3, r * 0.08 ); ctx.lineCap = 'round';
			for ( var i = 0; i < 12; i++ ) { var a = Math.PI * 2 * i / 12; ctx.beginPath(); ctx.moveTo( cx + Math.cos( a ) * r * 1.28, cy + Math.sin( a ) * r * 1.28 ); ctx.lineTo( cx + Math.cos( a ) * r * 1.55, cy + Math.sin( a ) * r * 1.55 ); ctx.stroke(); }
		}
		ctx.restore();
	}
	function moBirds( ctx, x, y, s, color, n ) {
		ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = Math.max( 2, s * 0.12 ); ctx.lineCap = 'round';
		var pos = [ [ 0, 0, 1 ], [ 1.6, -0.7, 0.8 ], [ 3.1, 0.3, 0.9 ], [ 0.9, 1.3, 0.65 ], [ 4.2, -1.1, 0.6 ] ].slice( 0, n || 4 );
		pos.forEach( function ( p ) {
			var bx = x + p[ 0 ] * s, by = y + p[ 1 ] * s, k = s * p[ 2 ];
			ctx.beginPath(); ctx.moveTo( bx - k * 0.6, by - k * 0.15 ); ctx.quadraticCurveTo( bx - k * 0.3, by - k * 0.45, bx, by ); ctx.quadraticCurveTo( bx + k * 0.3, by - k * 0.45, bx + k * 0.6, by - k * 0.15 ); ctx.stroke();
		} );
		ctx.restore();
	}
	/* the three dates as a row of chips; returns the bottom */
	function moDates( ctx, M, x, top, w, c ) {
		var rows = [ [ 'খ্রিষ্টাব্দ', M.greg ], [ 'বঙ্গাব্দ', M.bn ], [ 'হিজরি', M.hj ] ].filter( function ( r ) { return r[ 1 ]; } );
		if ( ! rows.length ) { return top; }
		var gap = 14, cw = ( w - gap * ( rows.length - 1 ) ) / rows.length, h = 92;
		rows.forEach( function ( r, i ) {
			var cx = x + i * ( cw + gap );
			rfill( ctx, cx, top, cw, h, 16, c.fill );
			if ( c.edge ) { rect( ctx, cx, top + 16, 5, h - 32, c.edge ); }
			line( ctx, r[ 0 ], { x: cx + cw / 2, top: top + 10, lh: 30, size: 21, color: c.label, align: 'center', maxW: cw - 20 } );
			line( ctx, r[ 1 ], { x: cx + cw / 2, top: top + 40, lh: 42, size: 29, min: 18, weight: 600, color: c.ink, align: 'center', maxW: cw - 20 } );
		} );
		return top + h;
	}
	function moGreeting( ctx, text, x, top, maxW, size, color, align, shadow ) {
		ctx.save();
		if ( shadow ) { ctx.shadowColor = shadow; ctx.shadowBlur = 24; ctx.shadowOffsetY = 4; }
		line( ctx, text, { x: x, top: top, lh: Math.round( size * 1.25 ), size: size, min: Math.round( size * 0.55 ), weight: 700, fam: 'serif', color: color, align: align || 'left', maxW: maxW } );
		ctx.restore();
	}
	function moMessage( ctx, msg, box, c ) {
		if ( ! msg ) { return 0; }
		var r = fit( ctx, msg, { w: box.w, h: box.h, maxLines: 3, max: c.max || 34, min: 22, lh: 1.42, weight: c.weight || 400, fam: c.fam || 'sans' } );
		drawFit( ctx, r, { x: box.x, y: box.y, w: box.w, h: box.h, valign: c.valign || 'top', align: c.align || 'left', color: c.ink } );
		return r.lines.length * r.lineH;
	}

	/* ১ · সূর্যোদয় — the photo full bleed, a warm dawn glow, a huge greeting over a rising sun, frosted date bar */
	function moSunrise( ctx, W, CH, M, A, d, o ) {
		if ( ! cover( ctx, A.image, 0, 0, W, CH, d.focus, d.zoom ) ) { ctx.fillStyle = cssLinear( ctx, 180, 0, 0, W, CH, [ [ 0, '#2B1B5A' ], [ 0.55, '#D9577A' ], [ 1, '#F7B267' ] ] ); ctx.fillRect( 0, 0, W, CH ); }
		shade( ctx, 0, 0, W, CH, [ [ 0, 'rgba(20,10,40,.35)' ], [ 0.35, 'rgba(20,10,40,0)' ], [ 0.55, 'rgba(60,20,10,.15)' ], [ 1, 'rgba(40,12,4,.85)' ] ] );
		var gy = CH - 470;
		ctx.save(); var sg = ctx.createRadialGradient( W * 0.74, gy + 40, 10, W * 0.74, gy + 40, 260 ); sg.addColorStop( 0, 'rgba(255,214,102,.95)' ); sg.addColorStop( 0.35, 'rgba(255,170,60,.55)' ); sg.addColorStop( 1, 'rgba(255,140,40,0)' );
		ctx.fillStyle = sg; ctx.fillRect( 0, 0, W, CH ); ctx.restore();
		logo( ctx, 60, 56, 180, '#FFFFFF', 'left', A );
		ukPill( ctx, M.wd, W - 60, 48, 'right', { fill: 'rgba(255,255,255,.18)', color: '#FFFFFF' } );
		moGreeting( ctx, M.title, 60, gy - 30, W - 120, 150, '#FFFFFF', 'left', 'rgba(0,0,0,.35)' );
		var my = gy + 160;
		my += moMessage( ctx, M.msg, { x: 64, y: my, w: W - 128, h: 110 }, { ink: '#FFE9C7', max: 36 } );
		ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.14)'; rrect( ctx, 40, CH - 150, W - 80, 112, 22 ); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
		moDates( ctx, M, 56, CH - 140, W - 112, { fill: 'rgba(0,0,0,0)', label: 'rgba(255,255,255,.75)', ink: '#FFFFFF' } );
		if ( M.credit ) { line( ctx, 'ছবি: ' + M.credit, { x: W - 60, top: CH - 190, lh: 30, size: 20, color: 'rgba(255,255,255,.7)', align: 'right', maxW: 420 } ); }
	}
	/* ২ · ক্যালেন্ডার পাতা — a torn-off calendar page with the big date beside the photo */
	function moCalendar( ctx, W, CH, M, A, d, o ) {
		rect( ctx, 0, 0, W, CH, '#FFF8EC' );
		var ph = Math.max( 400, CH - 620 );
		if ( ! cover( ctx, A.image, 0, 0, W, ph, d.focus, d.zoom ) ) { placeholder( ctx, 0, 0, W, ph ); }
		shade( ctx, 0, 0, W, 220, [ [ 0, 'rgba(0,0,0,.45)' ], [ 1, 'rgba(0,0,0,0)' ] ] );
		logo( ctx, 60, 50, 180, '#FFFFFF', 'left', A );
		if ( M.credit ) { line( ctx, 'ছবি: ' + M.credit, { x: W - 60, top: ph - 44, lh: 30, size: 20, color: 'rgba(255,255,255,.85)', align: 'right', maxW: 400 } ); }
		/* the page */
		var cw = 350, chh = 400, cx = 60, cy = ph - 150;
		ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12; rfill( ctx, cx, cy, cw, chh, 20, '#FFFFFF' ); ctx.restore();
		ctx.save(); ctx.beginPath(); rrect( ctx, cx, cy, cw, chh, 20 ); ctx.clip(); rect( ctx, cx, cy, cw, 96, C.red ); ctx.restore();
		[ 0.28, 0.72 ].forEach( function ( k ) { rfill( ctx, cx + cw * k - 9, cy - 22, 18, 46, 9, '#3B4250' ); } );
		line( ctx, M.wd, { x: cx + cw / 2, top: cy + 22, lh: 56, size: 38, min: 24, weight: 700, color: '#FFFFFF', align: 'center', maxW: cw - 30 } );
		line( ctx, M.day, { x: cx + cw / 2, top: cy + 104, lh: 170, size: 150, min: 80, weight: 700, fam: 'serif', color: C.ink, align: 'center', maxW: cw - 30 } );
		line( ctx, M.month, { x: cx + cw / 2, top: cy + 280, lh: 48, size: 32, min: 20, weight: 600, color: C.muted, align: 'center', maxW: cw - 30 } );
		var tx = cx + cw + 50, tw = W - 60 - tx;
		sunMark( ctx, tx, ph + 40 );
		moGreeting( ctx, M.title, tx + 90, ph + 14, tw - 90, 96, C.blue );
		var y = ph + 150;
		y += moMessage( ctx, M.msg, { x: tx, y: y, w: tw, h: 130 }, { ink: C.text, max: 36, weight: 600 } ) + 26;
		[ [ 'বঙ্গাব্দ', M.bn ], [ 'হিজরি', M.hj ] ].forEach( function ( r ) {
			if ( ! r[ 1 ] ) { return; }
			line( ctx, r[ 0 ], { x: tx, top: y, lh: 30, size: 21, color: C.muted } );
			line( ctx, r[ 1 ], { x: tx, top: y + 28, lh: 42, size: 31, min: 20, weight: 600, color: C.ink, maxW: tw } ); y += 82;
		} );
		rect( ctx, 0, CH - 14, W, 14, C.blue );
		line( ctx, watermark(), { x: W - 60, top: CH - 64, lh: 36, size: 22, weight: 600, color: C.blue, align: 'right' } );
	}
	/* ৩ · চায়ের কাপ — warm cream page, a drawn cup with steam, the photo in a round window */
	function moTea( ctx, W, CH, M, A, d, o ) {
		ctx.fillStyle = cssLinear( ctx, 160, 0, 0, W, CH, [ [ 0, '#FFF4E0' ], [ 1, '#F8DDB5' ] ] ); ctx.fillRect( 0, 0, W, CH );
		ukDots( ctx, W, CH, 'rgba(150,90,30,.08)', 30 );
		var D = A.image ? Math.round( Math.min( 420, CH * 0.32 ) ) : 0, px = W - 60 - D, py = 120;
		if ( D ) { circleImage( ctx, A.image, px, py, D, { rings: [ [ 10, '#FFFFFF' ], [ 18, '#E7A54B' ] ], focus: d.focus, zoom: d.zoom } ); }
		logo( ctx, 60, 54, 180, '#7A3E0E', 'left', A );
		/* cup */
		var ux = 60, uy = 236, uw = 200, uh = 150;
		ctx.save(); ctx.strokeStyle = 'rgba(122,62,14,.55)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
		[ 0.3, 0.5, 0.7 ].forEach( function ( k, i ) { var sx = ux + uw * k; ctx.beginPath(); ctx.moveTo( sx, uy - 10 ); ctx.bezierCurveTo( sx - 22, uy - 40 - i * 4, sx + 22, uy - 70, sx, uy - 100 - i * 6 ); ctx.stroke(); } );
		ctx.restore();
		ctx.fillStyle = '#C0392B'; ctx.beginPath(); ctx.moveTo( ux, uy ); ctx.lineTo( ux + uw, uy ); ctx.quadraticCurveTo( ux + uw - 6, uy + uh, ux + uw / 2, uy + uh ); ctx.quadraticCurveTo( ux + 6, uy + uh, ux, uy ); ctx.fill();
		ctx.strokeStyle = '#C0392B'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc( ux + uw + 4, uy + 52, 34, -Math.PI / 2, Math.PI / 2 ); ctx.stroke();
		rfill( ctx, ux - 30, uy + uh - 6, uw + 60, 18, 9, '#8E2A1F' );
		rect( ctx, ux + 30, uy + 30, uw - 60, 10, 'rgba(255,255,255,.35)' );
		var ty = Math.max( uy + uh + 60, py + D + 50 );
		moGreeting( ctx, M.title, 60, ty, W - 120, 132, '#7A3E0E' );
		ty += 170;
		if ( M.wd ) { line( ctx, M.wd, { x: 64, top: ty, lh: 56, size: 44, min: 28, weight: 700, fam: 'serif', color: '#C0392B', maxW: W - 128 } ); ty += 70; }
		ty += moMessage( ctx, M.msg, { x: 64, y: ty, w: W - 128, h: 110 }, { ink: '#5A3412', max: 34 } ) + 20;
		moDates( ctx, M, 60, Math.max( ty, CH - 60 - 92 - 50 ), W - 120, { fill: 'rgba(255,255,255,.7)', label: '#9A6A3A', ink: '#5A3412', edge: '#E7A54B' } );
		line( ctx, watermark(), { x: W - 60, top: CH - 54, lh: 32, size: 22, weight: 600, color: '#9A6A3A', align: 'right' } );
	}
	/* ৪ · ভোরের আকাশ — a drawn dawn sky with hills, the sun and birds; the photo (if any) as a tilted print */
	function moSky( ctx, W, CH, M, A, d, o ) {
		ctx.fillStyle = cssLinear( ctx, 180, 0, 0, W, CH, [ [ 0, '#1B2A6B' ], [ 0.45, '#7A4FA0' ], [ 0.7, '#F28C6B' ], [ 1, '#FFD27A' ] ] ); ctx.fillRect( 0, 0, W, CH );
		var hz = Math.round( CH * 0.78 ), tall = CH > 1150;
		moSun( ctx, W * ( tall ? 0.5 : 0.8 ), hz, tall ? 150 : 110, 'rgba(255,224,130,.95)', true );
		ctx.fillStyle = '#3D2C5E'; ctx.beginPath(); ctx.moveTo( 0, hz - 30 ); ctx.quadraticCurveTo( W * 0.25, hz - 120, W * 0.52, hz - 20 ); ctx.quadraticCurveTo( W * 0.78, hz + 60, W, hz - 60 ); ctx.lineTo( W, CH ); ctx.lineTo( 0, CH ); ctx.fill();
		ctx.fillStyle = '#271C40'; ctx.beginPath(); ctx.moveTo( 0, hz + 60 ); ctx.quadraticCurveTo( W * 0.4, hz - 10, W * 0.7, hz + 70 ); ctx.quadraticCurveTo( W * 0.88, hz + 110, W, hz + 50 ); ctx.lineTo( W, CH ); ctx.lineTo( 0, CH ); ctx.fill();
		moBirds( ctx, W * 0.62, CH * 0.2, 46, 'rgba(255,255,255,.8)', 5 );
		logo( ctx, 60, 56, 180, '#FFFFFF', 'left', A );
		if ( A.image ) {
			var pw = 360, ph = 270, px = W - 60 - pw, py = 150;
			ctx.save(); ctx.translate( px + pw / 2, py + ph / 2 ); ctx.rotate( 0.05 );
			ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 26; rfill( ctx, -pw / 2 - 14, -ph / 2 - 14, pw + 28, ph + 64, 6, '#FFFFFF' ); ctx.shadowColor = 'transparent';
			cover( ctx, A.image, -pw / 2, -ph / 2, pw, ph, d.focus, d.zoom );
			if ( M.cap ) { line( ctx, M.cap, { x: 0, top: ph / 2 + 4, lh: 40, size: 22, color: C.muted, align: 'center', maxW: pw } ); }
			ctx.restore();
		}
		var ty = A.image ? ( tall ? 470 : 380 ) : ( tall ? 220 : 170 );
		moGreeting( ctx, M.title, 60, ty, W - 120, 140, '#FFFFFF', 'left', 'rgba(0,0,0,.25)' );
		if ( M.wd ) { line( ctx, M.wd, { x: 64, top: ty + 176, lh: 56, size: 44, min: 28, weight: 700, color: '#FFE3A3', maxW: W - 128 } ); }
		moMessage( ctx, M.msg, { x: 64, y: ty + 246, w: W * ( tall ? 0.7 : 0.55 ), h: 100 }, { ink: '#FFFFFF', max: 32 } );
		moDates( ctx, M, 56, CH - 140, W - 112, { fill: 'rgba(255,255,255,.12)', label: 'rgba(255,255,255,.7)', ink: '#FFFFFF' } );
	}
	/* ৫ · ফুলের ফ্রেম — the photo in an arch window on a soft page, painted petals in the corners */
	function moArch( ctx, W, CH, M, A, d, o ) {
		ctx.fillStyle = cssLinear( ctx, 150, 0, 0, W, CH, [ [ 0, '#FDF2F5' ], [ 1, '#EAF4FF' ] ] ); ctx.fillRect( 0, 0, W, CH );
		var petal = function ( x, y, r, rot, col ) { ctx.save(); ctx.translate( x, y ); ctx.rotate( rot ); ctx.fillStyle = col; for ( var i = 0; i < 5; i++ ) { ctx.rotate( Math.PI * 2 / 5 ); ctx.beginPath(); ctx.ellipse( 0, -r * 0.6, r * 0.34, r * 0.6, 0, 0, Math.PI * 2 ); ctx.fill(); } ctx.fillStyle = '#F6C344'; ctx.beginPath(); ctx.arc( 0, 0, r * 0.22, 0, Math.PI * 2 ); ctx.fill(); ctx.restore(); };
		petal( 70, 70, 90, 0.2, 'rgba(240,120,150,.55)' ); petal( 170, 30, 50, 0.9, 'rgba(250,170,190,.6)' ); petal( W - 60, CH - 90, 100, 0.5, 'rgba(120,170,240,.45)' ); petal( W - 170, CH - 30, 54, 1.1, 'rgba(240,120,150,.5)' );
		var aw = Math.round( W * 0.44 ), ah = Math.round( CH * 0.66 ), ax = W - 70 - aw, ay = 120;
		ctx.save(); ctx.shadowColor = 'rgba(40,40,80,.2)'; ctx.shadowBlur = 30; ukPathArch( ctx, ax - 12, ay - 12, aw + 24, ah + 24 ); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.restore();
		ctx.save(); ukPathArch( ctx, ax, ay, aw, ah ); ctx.clip(); if ( ! cover( ctx, A.image, ax, ay, aw, ah, d.focus, d.zoom ) ) { placeholder( ctx, ax, ay, aw, ah ); } ctx.restore();
		logo( ctx, 64, 140, 190, C.blue, 'left', A );
		var tx = 64, tw = ax - 40 - tx;
		moGreeting( ctx, 'শুভ', tx, 230, tw, 128, '#D6336C' );
		moGreeting( ctx, M.title.replace( /^শুভ\s*/, '' ) || 'সকাল', tx, 380, tw, 128, C.blue );
		var y = 560;
		if ( M.wd ) { line( ctx, M.wd, { x: tx, top: y, lh: 54, size: 42, min: 26, weight: 700, color: C.ink, maxW: tw } ); y += 66; }
		y += moMessage( ctx, M.msg, { x: tx, y: y, w: tw, h: 150 }, { ink: C.text, max: 30 } ) + 18;
		[ [ 'খ্রিষ্টাব্দ', M.greg ], [ 'বঙ্গাব্দ', M.bn ], [ 'হিজরি', M.hj ] ].forEach( function ( r ) {
			if ( ! r[ 1 ] || y > CH - 120 ) { return; }
			rect( ctx, tx, y + 12, 8, 8, '#D6336C' );
			line( ctx, r[ 1 ], { x: tx + 22, top: y, lh: 38, size: 26, min: 18, weight: 600, color: C.ink, maxW: tw - 22 } ); y += 44;
		} );
		if ( M.credit ) { line( ctx, 'ছবি: ' + M.credit, { x: ax + aw, top: ay + ah + 22, lh: 30, size: 20, color: C.muted, align: 'right', maxW: aw } ); }
		line( ctx, watermark(), { x: 64, top: CH - 64, lh: 32, size: 22, weight: 600, color: C.blue } );
	}
	/* ৬ · নীল দিনপঞ্জি — the photo on top with a curved edge, the greeting on a blue page, three date chips */
	function moBlueDay( ctx, W, CH, M, A, d, o ) {
		var P = npal( d, o, 'royal' );
		ctx.fillStyle = cssLinear( ctx, 160, 0, 0, W, CH, [ [ 0, P.b ], [ 1, P.deep ] ] ); ctx.fillRect( 0, 0, W, CH );
		var ph = Math.round( CH * 0.5 );
		ctx.save(); ctx.beginPath(); ctx.moveTo( 0, 0 ); ctx.lineTo( W, 0 ); ctx.lineTo( W, ph - 60 ); ctx.quadraticCurveTo( W / 2, ph + 70, 0, ph - 60 ); ctx.closePath(); ctx.clip();
		if ( ! cover( ctx, A.image, 0, 0, W, ph + 40, d.focus, d.zoom ) ) { placeholder( ctx, 0, 0, W, ph + 40 ); }
		shade( ctx, 0, 0, W, 200, [ [ 0, 'rgba(0,0,0,.4)' ], [ 1, 'rgba(0,0,0,0)' ] ] );
		ctx.restore();
		ctx.strokeStyle = P.acc; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo( 0, ph - 56 ); ctx.quadraticCurveTo( W / 2, ph + 74, W, ph - 56 ); ctx.stroke();
		logo( ctx, 60, 50, 180, '#FFFFFF', 'left', A );
		ukPill( ctx, M.wd, W - 60, 48, 'right', { fill: P.acc, color: P.accInk } );
		moSun( ctx, W / 2, ph + 30, 34, P.acc, true );
		moGreeting( ctx, M.title, W / 2, ph + 90, W - 120, 130, '#FFFFFF', 'center' );
		var y = ph + 260;
		y += moMessage( ctx, M.msg, { x: 90, y: y, w: W - 180, h: 100 }, { ink: P.tint, max: 32, align: 'center' } );
		moDates( ctx, M, 56, CH - 60 - 92 - 40, W - 112, { fill: 'rgba(255,255,255,.1)', label: P.tint, ink: '#FFFFFF', edge: P.acc } );
		if ( M.credit ) { line( ctx, 'ছবি: ' + M.credit, { x: W - 60, top: ph - 110, lh: 30, size: 20, color: 'rgba(255,255,255,.8)', align: 'right', maxW: 400 } ); }
		line( ctx, watermark(), { x: W / 2, top: CH - 54, lh: 32, size: 22, weight: 600, color: 'rgba(255,255,255,.7)', align: 'center' } );
	}
	var MO = {
		surjo: [ moSunrise, 'সূর্যোদয় (নতুন)' ],
		calendar: [ moCalendar, 'ক্যালেন্ডার পাতা (নতুন)' ],
		cha: [ moTea, 'চায়ের কাপ (নতুন)' ],
		akash: [ moSky, 'ভোরের আকাশ (নতুন)' ],
		phul: [ moArch, 'ফুলের খিলান (নতুন)' ],
		dinponji: [ moBlueDay, 'নীল দিনপঞ্জি (নতুন)' ]
	};
	( function () {
		XDRAW.morning = XDRAW.morning || {};
		Object.keys( MO ).forEach( function ( id ) {
			templates.morning.presets[ id ] = MO[ id ][ 1 ];
			XDRAW.morning[ id ] = function ( ctx, W, H, d, o, A ) {
				var CH = H - ( o.ad ? STRIP_H : 0 ), M = moParts( d );
				if ( 1200 === W ) { landscape( 'morning', ctx, W, H, d, Object.assign( {}, o, { preset: 'bhor' } ), A ); return; }
				MO[ id ][ 0 ]( ctx, W, CH, M, A, d, o );
			};
		} );
		templates.morning.fields = templates.morning.fields.concat( [ 'message', 'auto_message' ] );
	}() );

	/* ================================================================== 2.9.3 (r70) · নতুন ১০
	   Ten more designs for the news family (নিউজ, ফিচার, বিভাগ, ব্রেকিং), ten for মতামত and ten উক্তি কার্ড. The studio
	   shows them in their own section ("নতুন ১০"). They use the same words and photos as every other design. */
	function zPath( ctx, pts ) { ctx.beginPath(); pts.forEach( function ( p, i ) { if ( i ) { ctx.lineTo( p[ 0 ], p[ 1 ] ); } else { ctx.moveTo( p[ 0 ], p[ 1 ] ); } } ); ctx.closePath(); }
	function zClip( ctx, draw, fill ) { ctx.save(); draw(); ctx.clip(); fill(); ctx.restore(); }
	function zShadow( ctx, a, b, y ) { ctx.shadowColor = 'rgba(8,20,36,' + ( a || 0.28 ) + ')'; ctx.shadowBlur = b || 30; ctx.shadowOffsetY = undefined === y ? 12 : y; }
	/* a row of kantha stitches and diamonds */
	function zStitch( ctx, x0, x1, y, c1, c2 ) {
		var n = Math.max( 1, Math.round( ( x1 - x0 ) / 54 ) ), st = ( x1 - x0 ) / n;
		for ( var i = 0; i < n; i++ ) {
			var cx = x0 + st * ( i + 0.5 );
			nPoly( ctx, [ [ cx - 15, y ], [ cx, y - 15 ], [ cx + 15, y ], [ cx, y + 15 ] ], i % 2 ? c1 : c2 );
			nPoly( ctx, [ [ cx - 6, y ], [ cx, y - 6 ], [ cx + 6, y ], [ cx, y + 6 ] ], '#FFFFFF' );
			ctx.fillStyle = c1; ctx.beginPath(); ctx.arc( cx + st / 2, y, 4, 0, Math.PI * 2 ); ctx.fill();
		}
	}
	/* kicker + title + foot on a panel: the news family's common ending */
	function zNews( ctx, R, P, W, CH, A, o, y, opt ) {
		opt = opt || {};
		var x = opt.x || 64, w = opt.w || W - 128, l = !! opt.light;
		if ( R.breaking ) { nBadge( ctx, R.tag, x, y, 52 ); y += 72; } else if ( R.tag ) { nTag( ctx, R.tag, x, y, P, l ? 'line' : ( opt.tag || 'amber' ) ); y += l ? 58 : 74; }
		nText( ctx, R, P, x, y, w, CH - ( opt.foot || 116 ), o, Object.assign( { light: l, max: 64, min: 36, maxLines: 4, by: R.long }, opt.t || {} ) );
		nFoot( ctx, R, P, W, CH, A, Object.assign( { light: l, rule: true }, opt.f || {} ) );
	}
	var ZN = {
		/* ১ · খবরের কাগজ */
		zkagoj: [ 'খবরের কাগজ', 'rule', function ( ctx, W, CH, R, P, o, A ) {
			paperBg( ctx, W, CH, '#F7F1E3' );
			logo( ctx, W / 2, 44, 300, '#1B1B1B', 'center', A );
			rect( ctx, 56, 116, W - 112, 5, '#1B1B1B' ); rect( ctx, 56, 126, W - 112, 1.5, '#1B1B1B' );
			line( ctx, R.breaking ? 'ব্রেকিং নিউজ' : R.tag, { x: 56, top: 132, lh: 44, size: 26, weight: 700, color: '#B3141B', maxW: 420 } );
			line( ctx, R.meta || watermark(), { x: W - 56, top: 132, lh: 44, size: 24, color: '#4A4334', align: 'right', maxW: 480 } );
			rect( ctx, 56, 180, W - 112, 1.5, '#1B1B1B' );
			var ph = Math.round( CH * ( CH > 1100 ? 0.42 : 0.37 ) ), py = CH - ph - 104;
			var r = fit( ctx, R.title, { w: W - 128, h: py - 236, maxLines: 4, max: 86, min: 40, lh: 1.24 } );
			drawFit( ctx, r, { x: 64, y: 206, w: W - 128, h: py - 236, valign: 'middle', align: 'center', color: '#15130E', hi: '#B3141B' } );
			nPhotoOr( ctx, R, 56, py, W - 112, ph, P );
			ctx.strokeStyle = '#1B1B1B'; ctx.lineWidth = 2; ctx.strokeRect( 56, py, W - 112, ph );
			rect( ctx, 56, CH - 84, W - 112, 1.5, '#1B1B1B' );
			if ( ! cta( ctx, R.cta, W / 2, CH - 72, { h: 50, size: 23, center: true, fill: '#1B1B1B', color: '#F7F1E3', maxW: 700 } ) ) { line( ctx, watermark(), { x: W / 2, top: CH - 68, lh: 40, size: 24, weight: 600, color: '#4A4334', align: 'center' } ); }
		} ],
		/* ২ · ম্যাগাজিন প্রচ্ছদ */
		zmag: [ 'ম্যাগাজিন প্রচ্ছদ', 'shade', function ( ctx, W, CH, R, P, o, A ) {
			nPhotoOr( ctx, R, 0, 0, W, CH, P ); nTopShade( ctx, W, 300, 0.7 );
			shade( ctx, 0, CH * 0.4, W, CH * 0.6, [ [ 0, hexA( P.deep, 0 ) ], [ 0.55, hexA( P.deep, 0.78 ) ], [ 1, hexA( P.deep, 0.97 ) ] ] );
			logo( ctx, W / 2, 56, 520, '#FFFFFF', 'center', A );
			ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.strokeRect( 28, 28, W - 56, CH - 56 );
			if ( R.tag ) { ctx.save(); ctx.translate( W - 28, CH * 0.26 ); ctx.rotate( Math.PI / 2 ); ctx.font = fontStr( 700, 26, 'sans' ); var tw = Math.min( CH * 0.4, width( ctx, R.tag ) + 48 ); rect( ctx, 0, 0, tw, 56, R.breaking ? '#D7261E' : P.acc ); line( ctx, R.tag, { x: 24, top: 0, lh: 56, size: 26, min: 18, weight: 700, color: R.breaking ? '#FFFFFF' : P.accInk, maxW: tw - 40 } ); ctx.restore(); }
			var t = nText( ctx, R, P, 72, Math.round( CH * 0.46 ), W - 200, CH - 150, o, { valign: 'bottom', max: 84, min: 42, maxLines: 4, lh: 1.22, by: R.long } );
			rect( ctx, 72, t.top - 26, 120, 8, P.acc );
			nFoot( ctx, R, P, W, CH - 24, A, { rule: false, left: 72 } );
		} ],
		/* ৩ · লাইনে লাইনে পাটা */
		zline: [ 'লাইনে লাইনে পাটা', 'shade', function ( ctx, W, CH, R, P, o, A ) {
			nPhotoOr( ctx, R, 0, 0, W, CH, P ); nTopShade( ctx, W, 200, 0.5 );
			shade( ctx, 0, CH * 0.5, W, CH * 0.5, [ [ 0, 'rgba(4,10,28,0)' ], [ 1, 'rgba(4,10,28,.7)' ] ] );
			logo( ctx, W - 56, 50, 190, '#FFFFFF', 'right', A );
			var r = fit( ctx, unmark( R.title ), { w: W - 176, h: CH * 0.44, maxLines: 4, max: 68, min: 36, lh: 1.5 } ), th = r.lines.length * r.lineH, y = CH - 124 - th;
			r.lines.forEach( function ( l, i ) {
				ctx.font = fontStr( r.weight, r.size, r.fam ); var lw = Math.round( width( ctx, l ) ), last = i === r.lines.length - 1;
				rect( ctx, 56, Math.round( y + i * r.lineH ), lw + 60, r.lineH - 8, last ? P.acc : '#FFFFFF' );
				line( ctx, l, { x: 86, top: y + i * r.lineH - 2, lh: r.lineH - 8, size: r.size, weight: r.weight, fam: r.fam, color: last ? P.accInk : P.deep } );
			} );
			if ( R.breaking ) { nBadge( ctx, R.tag, 56, y - 74, 56 ); } else if ( R.tag ) { rect( ctx, 56, y - 60, 8, 44, P.acc ); line( ctx, R.tag, { x: 78, top: y - 60, lh: 44, size: 30, weight: 700, color: '#FFFFFF', maxW: 700 } ); }
			nFoot( ctx, R, P, W, CH, A, { rule: false } );
		} ],
		/* ৪ · জানালা */
		zjanala: [ 'খিলান জানালা', 'minimal', function ( ctx, W, CH, R, P, o, A ) {
			rect( ctx, 0, 0, W, CH, ukLight( P ) );
			var pw = 640, ph = Math.round( CH * 0.5 ), px = W - pw - 56, py = 56;
			ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc( px + 20, py + ph - 70, 130, 0, Math.PI * 2 ); ctx.fill();
			ctx.save(); archPathR( ctx, px - 14, py - 14, pw + 28, ph + 14 ); ctx.fillStyle = P.b; ctx.fill(); ctx.restore();
			zClip( ctx, function () { archPathR( ctx, px, py, pw, ph ); }, function () { nPhotoOr( ctx, R, px, py, pw, ph, P ); } );
			logo( ctx, 56, 64, 200, P.b, 'left', A );
			line( ctx, R.meta, { x: 56, top: 120, lh: 40, size: 25, min: 18, color: UKM, maxW: px - 80 } );
			zNews( ctx, Object.assign( {}, R, { meta: '' } ), P, W, CH, A, o, py + ph + 44, { light: true, t: { max: 60, valign: 'top' } } );
		} ],
		/* ৫ · মোবাইলের নোটিফিকেশন */
		zphone: [ 'মোবাইল নোটিফিকেশন', 'block', function ( ctx, W, CH, R, P, o, A ) {
			if ( R.photo ) { ctx.save(); ctx.beginPath(); ctx.rect( 0, 0, W, CH ); ctx.clip(); if ( 'filter' in ctx ) { ctx.filter = 'blur(30px) brightness(.62) saturate(1.2)'; } var sv = MAINS; MAINS = null; cover( ctx, R.photo, -60, -60, W + 120, CH + 120, R.focus, 1 ); MAINS = sv; ctx.filter = 'none'; ctx.restore(); } else { nGrad( ctx, P, 0, 0, W, CH, 160 ); }
			logo( ctx, W / 2, 52, 220, '#FFFFFF', 'center', A );
			var x = 64, y = 128, w = W - 128, ph = Math.round( CH * 0.46 );
			ctx.save(); zShadow( ctx, 0.4, 44 ); rfill( ctx, x, y, w, ph, 40, '#FFFFFF' ); ctx.restore();
			zClip( ctx, function () { rrect( ctx, x, y, w, ph, 40 ); }, function () { nPhotoOr( ctx, R, x, y, w, ph, P ); } );
			var ny = y + ph + 34, nh = CH - 104 - ny;
			ctx.save(); zShadow( ctx, 0.35, 36 ); rfill( ctx, x, ny, w, nh, 40, 'rgba(255,255,255,.95)' ); ctx.restore();
			rfill( ctx, x + 32, ny + 28, 60, 60, 16, R.breaking ? '#D7261E' : P.b ); nQuoteDot( ctx, x + 62, ny + 58 );
			line( ctx, R.breaking ? 'ব্রেকিং নিউজ' : ( R.tag || 'মিহা নিউজ' ), { x: x + 112, top: ny + 30, lh: 56, size: 30, min: 20, weight: 700, color: R.breaking ? '#D7261E' : P.b, maxW: w - 440 } );
			line( ctx, R.meta || 'এইমাত্র', { x: x + w - 34, top: ny + 30, lh: 56, size: 24, min: 18, color: UKM, align: 'right', maxW: 280 } );
			nText( ctx, R, P, x + 34, ny + 100, w - 68, ny + nh - 26, o, { light: true, max: 58, min: 32, maxLines: 4, valign: 'middle', by: R.long } );
			if ( ! cta( ctx, R.cta, W / 2, CH - 82, { h: 52, size: 24, center: true, fill: P.acc, color: P.accInk, maxW: 760 } ) ) { line( ctx, watermark(), { x: W / 2, top: CH - 78, lh: 44, size: 26, weight: 600, color: '#FFFFFF', align: 'center' } ); }
		} ],
		/* ৬ · ডাকটিকিট */
		zticket: [ 'ডাকটিকিট', 'minimal', function ( ctx, W, CH, R, P, o, A ) {
			nGrad( ctx, P, 0, 0, W, CH, 150 ); ukDots( ctx, W, CH, 'rgba(255,255,255,.07)', 40 );
			var x = 70, y = 64, w = W - 140, h = Math.round( CH * 0.54 ), n, i;
			ctx.save(); zShadow( ctx, 0.4, 34 ); rect( ctx, x, y, w, h, '#FFFFFF' ); ctx.restore();
			ctx.fillStyle = P.b; n = Math.round( w / 44 ); for ( i = 0; i <= n; i++ ) { [ y, y + h ].forEach( function ( yy ) { ctx.beginPath(); ctx.arc( x + i * w / n, yy, 13, 0, Math.PI * 2 ); ctx.fill(); } ); }
			n = Math.round( h / 44 ); for ( i = 0; i <= n; i++ ) { [ x, x + w ].forEach( function ( xx ) { ctx.beginPath(); ctx.arc( xx, y + i * h / n, 13, 0, Math.PI * 2 ); ctx.fill(); } ); }
			nPhotoOr( ctx, R, x + 40, y + 40, w - 80, h - 80, P );
			/* the postmark */
			ctx.save(); ctx.translate( x + w - 150, y + h - 40 ); ctx.rotate( -0.2 ); ctx.strokeStyle = P.acc; ctx.lineWidth = 6; ctx.fillStyle = hexA( P.deep, 0.86 ); ctx.beginPath(); ctx.arc( 0, 0, 96, 0, Math.PI * 2 ); ctx.fill(); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc( 0, 0, 80, 0, Math.PI * 2 ); ctx.stroke();
			logo( ctx, 0, -34, 126, '#FFFFFF', 'center', A ); line( ctx, R.meta || watermark(), { x: 0, top: 2, lh: 34, size: 20, min: 13, weight: 600, color: P.acc, align: 'center', maxW: 134 } ); ctx.restore();
			zNews( ctx, Object.assign( {}, R, { meta: '' } ), P, W, CH, A, o, y + h + 40, { t: { max: 60 }, f: { rule: false } } );
		} ],
		/* ৭ · ফিল্মের ফিতা */
		zfilm: [ 'ফিল্মের ফিতা', 'block', function ( ctx, W, CH, R, P, o, A, d ) {
			rect( ctx, 0, 0, W, CH, '#0D0F14' );
			var fh = Math.round( CH * 0.56 ), y = 104, i;
			rect( ctx, 0, y, W, fh, '#1B1E26' );
			for ( i = 14; i < W; i += 62 ) { rfill( ctx, i, y + 14, 36, 26, 6, '#0D0F14' ); rfill( ctx, i, y + fh - 40, 36, 26, 6, '#0D0F14' ); }
			var t = collageTiles( d, A ).slice( 0, 3 ), py = y + 54, ph = fh - 108;
			if ( t.length < 2 ) { nPhotoOr( ctx, R, 24, py, W - 48, ph, P ); } else {
				var big = Math.round( ( W - 60 ) * 0.62 ), rest = t.length - 1, rh = Math.round( ( ph - 12 * ( rest - 1 ) ) / rest );
				nPhotoOr( ctx, R, 24, py, big, ph, P );
				t.slice( 1 ).forEach( function ( g, j ) { cover( ctx, g.img, 36 + big, py + j * ( rh + 12 ), W - 60 - big, rh, g.focus, g.zoom ); } );
			}
			logo( ctx, 56, 36, 190, '#FFFFFF', 'left', A );
			line( ctx, R.meta, { x: W - 56, top: 34, lh: 40, size: 25, color: 'rgba(255,255,255,.75)', align: 'right', maxW: 560 } );
			zNews( ctx, Object.assign( {}, R, { meta: '' } ), P, W, CH, A, o, y + fh + 32, { foot: 106, t: { max: 58, min: 32, maxLines: 3 }, f: { rule: false, h: 90 } } );
		} ],
		/* ৮ · ভাঁজ করা কোণ */
		zbhaj: [ 'ভাঁজ করা কোণ', 'rule', function ( ctx, W, CH, R, P, o, A ) {
			var ph = Math.round( CH * 0.6 ), top = ph - 60, f = 130;
			nPhotoOr( ctx, R, 0, 0, W, ph + 20, P ); nTopShade( ctx, W, 200, 0.5 );
			logo( ctx, W - 56, 50, 190, '#FFFFFF', 'right', A );
			rect( ctx, 0, ph + 20, W, CH - ph - 20, P.b );
			ctx.save(); zShadow( ctx, 0.32, 34, -6 ); zPath( ctx, [ [ 40, top ], [ W - 40 - f, top ], [ W - 40, top + f ], [ W - 40, CH - 40 ], [ 40, CH - 40 ] ] ); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.restore();
			ctx.save(); zShadow( ctx, 0.25, 16, 4 ); nPoly( ctx, [ [ W - 40 - f, top ], [ W - 40, top + f ], [ W - 40 - f, top + f ] ], P.acc ); ctx.restore();
			var y = top + 40;
			if ( R.breaking ) { nBadge( ctx, R.tag, 84, y, 50 ); } else if ( R.tag ) { nTag( ctx, R.tag, 84, y, P, 'line' ); }
			nText( ctx, R, P, 84, y + 66, W - 168, CH - 134, o, { light: true, max: 58, min: 34, maxLines: 4, by: R.long } );
			line( ctx, R.meta, { x: 84, top: CH - 112, lh: 48, size: 25, min: 18, color: UKM, maxW: 400 } );
			if ( ! cta( ctx, R.cta, W - 84, CH - 114, { h: 50, size: 23, align: 'right', fill: P.b, color: '#FFFFFF', maxW: 480 } ) ) { line( ctx, watermark(), { x: W - 84, top: CH - 110, lh: 44, size: 24, weight: 600, color: P.b, align: 'right' } ); }
		} ],
		/* ৯ · গোল ফোকাস */
		zfocus: [ 'সাদা-কালোয় রঙিন ফোকাস', 'circle', function ( ctx, W, CH, R, P, o, A ) {
			var ph = Math.round( CH * 0.66 ), D = Math.round( Math.min( W * 0.5, CH * 0.42 ) ), cy = Math.round( ph * 0.5 );
			rect( ctx, 0, 0, W, CH, P.deep );
			if ( R.photo ) {
				ctx.drawImage( grayscaleCopy( R.photo, W, ph, R.focus, R.zoom ), 0, 0 );
				rect( ctx, 0, 0, W, ph, hexA( P.deep, 0.45 ) );
				circleImage( ctx, R.photo, W / 2 - D / 2, cy - D / 2, D, { rings: [ [ 14, P.acc ], [ 5, '#FFFFFF' ] ], focus: R.focus, zoom: Math.max( 1, +R.zoom || 1 ) } );
			} else { nGrad( ctx, P, 0, 0, W, ph, 140 ); nGlow( ctx, P, W / 2, cy, D, 0.6 ); }
			ctx.fillStyle = cssLinear( ctx, 180, 0, ph - 160, W, 160, [ [ 0, hexA( P.deep, 0 ) ], [ 1, P.deep ] ] ); ctx.fillRect( 0, ph - 160, W, 162 );
			logo( ctx, 56, 50, 190, '#FFFFFF', 'left', A );
			var y = ph - 34;
			if ( R.breaking ) { nBadge( ctx, R.tag, W / 2 - 140, y, 54 ); } else if ( R.tag ) { nTag( ctx, R.tag, W / 2, y, P, 'amber', 'center' ); }
			nText( ctx, R, P, 72, y + 70, W - 144, CH - 112, o, { align: 'center', max: 58, min: 34, maxLines: 3, by: R.long } );
			nFoot( ctx, R, P, W, CH, A, { rule: false, h: 92 } );
		} ],
		/* ১০ · রঙের ধাপ */
		zdhap: [ 'রঙের ধাপ', 'diag', function ( ctx, W, CH, R, P, o, A ) {
			rect( ctx, 0, 0, W, CH, P.a );
			var ph = Math.round( CH * 0.56 );
			zClip( ctx, function () { zPath( ctx, [ [ 0, 0 ], [ W, 0 ], [ W, ph - 120 ], [ W * 0.66, ph - 120 ], [ W * 0.66, ph - 40 ], [ W * 0.33, ph - 40 ], [ W * 0.33, ph + 40 ], [ 0, ph + 40 ] ] ); }, function () { nPhotoOr( ctx, R, 0, 0, W, ph + 40, P ); nTopShade( ctx, W, 200, 0.45 ); } );
			rect( ctx, W * 0.66, ph - 120, W * 0.34 + 1, 14, P.acc ); rect( ctx, W * 0.33, ph - 40, W * 0.33 + 1, 14, P.soft ); rect( ctx, 0, ph + 40, W * 0.33 + 1, 14, '#FFFFFF' );
			ctx.fillStyle = hexA( P.mid, 0.4 ); ctx.fillRect( W * 0.66, ph - 106, W * 0.34, CH - ph + 106 );
			logo( ctx, 56, 50, 190, '#FFFFFF', 'left', A );
			zNews( ctx, R, P, W, CH, A, o, ph + 82, { t: { max: 60, min: 34 } } );
		} ]
	};
	function nQuoteDot( ctx, cx, cy ) { ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( cx, cy, 9, 0, Math.PI * 2 ); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc( cx, cy, 18, 0, Math.PI * 2 ); ctx.stroke(); }
	/* an arch whose round top is not deeper than the box allows */
	function archPathR( ctx, x, y, w, h ) { var r = Math.min( w / 2, h * 0.7 ); ctx.beginPath(); ctx.moveTo( x, y + h ); ctx.lineTo( x, y + r ); ctx.ellipse( x + w / 2, y + r, w / 2, r, 0, Math.PI, 0 ); ctx.lineTo( x + w, y + h ); ctx.closePath(); }

	/* ---- মতামত: each entry [ label, ink set, draw ]. The words are never cut: the size steps down until all fit. */
	function zoText( ctx, d, box, t, s ) {
		s = s || {};
		var r = ukFit( ctx, strKeepNl( d.title ), { w: box.w, h: box.h, max: s.max || 68, min: 26, fam: s.fam || 'serif', weight: s.weight || 700, lh: s.lh } );
		return drawFit( ctx, r, { x: box.x, y: box.y, w: box.w, h: box.h, valign: s.valign || 'middle', align: s.align || 'left', color: t.ink, hi: t.hi, hiBg: t.hiBg } );
	}
	function zoEnd( ctx, W, CH, t, ct, A, o ) {
		o = o || {};
		if ( ! cta( ctx, ct, W - ( o.m || 64 ), CH - ( o.y || 92 ), { h: 50, size: 23, align: 'right', fill: t.acc, color: t.accInk || '#FFFFFF', maxW: 460 } ) ) { line( ctx, watermark(), { x: W - ( o.m || 64 ), top: CH - ( o.y || 92 ) + 8, lh: 36, size: 23, weight: 600, color: t.sub, align: 'right' } ); }
	}
	var ZO = {
		khata: [ 'খাতার পাতা', { ink: '#1D2B4A', sub: '#5B6676', acc: '#C8102E', hi: '#C8102E', logo: '#025AB2', ring: '#C8102E', light: true }, function ( ctx, W, CH, d, A, t, label, ct ) {
			rect( ctx, 0, 0, W, CH, '#FFFDF5' );
			for ( var y = 220; y < CH - 110; y += 58 ) { rect( ctx, 0, y, W, 2, 'rgba(2,90,178,.13)' ); }
			rect( ctx, 128, 0, 3, CH, 'rgba(200,16,46,.45)' );
			ctx.fillStyle = '#E4DFD0'; [ 0.14, 0.5, 0.86 ].forEach( function ( k ) { ctx.beginPath(); ctx.arc( 62, CH * k, 24, 0, Math.PI * 2 ); ctx.fill(); } );
			logo( ctx, W - 64, 62, 180, t.logo, 'right', A ); line( ctx, label, { x: 164, top: 56, lh: 60, size: 44, min: 26, weight: 700, fam: 'serif', color: t.acc, maxW: 560 } );
			ctx.strokeStyle = t.acc; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo( 166, 126 ); ctx.quadraticCurveTo( 260, 114, 370, 128 ); ctx.stroke(); ctx.lineCap = 'butt';
			zoText( ctx, d, { x: 164, y: 170, w: W - 228, h: CH - 170 - 290 }, t, { fam: 'lit', weight: 400, max: 70 } );
			authorRow( ctx, d, A, 164, CH - 256, 120, t.ink, t.sub, t.ring, W - 228 ); zoEnd( ctx, W, CH, t, ct, A );
		} ],
		rongblock: [ 'রঙের ব্লক', { ink: '#101828', sub: '#475467', acc: '#E5252A', hi: '#025AB2', logo: '#FFFFFF', ring: '#FFFFFF', light: true }, function ( ctx, W, CH, d, A, t, label, ct ) {
			var bh = Math.round( CH * 0.3 ), hasPh = false !== d.show_photo;
			rect( ctx, 0, 0, W, CH, '#FFFFFF' ); rect( ctx, 0, 0, W * 0.5, bh, '#025AB2' ); rect( ctx, W * 0.5, 0, W * 0.25, bh / 2, '#FFC20E' ); rect( ctx, W * 0.75, 0, W * 0.25, bh / 2, '#E5252A' ); rect( ctx, W * 0.5, bh / 2, W * 0.5, bh / 2, '#0B2746' );
			ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( W * 0.75, 0, bh / 2, 0, Math.PI ); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
			logo( ctx, 56, 56, 200, '#FFFFFF', 'left', A ); line( ctx, label, { x: 56, top: bh - 100, lh: 64, size: 50, min: 28, weight: 700, fam: 'serif', color: '#FFFFFF', maxW: W * 0.5 - 90 } );
			if ( hasPh ) { circleImage( ctx, A.authorPhoto, W - 64 - 220, bh - 130, 220, { rings: [ [ 10, '#FFFFFF' ] ], name: d.author_name } ); }
			var y = bh + 40; line( ctx, d.author_name, { x: 64, top: y, lh: 52, size: 40, min: 26, weight: 700, fam: 'serif', color: t.ink, maxW: W - 400 } ); line( ctx, d.author_title, { x: 64, top: y + 52, lh: 38, size: 27, min: 18, color: t.sub, maxW: W - 400 } );
			zoText( ctx, d, { x: 64, y: bh + 160, w: W - 128, h: CH - bh - 160 - 120 }, t, { max: 66 } ); rect( ctx, 0, CH - 14, W, 14, '#025AB2' ); zoEnd( ctx, W, CH, t, ct, A, { y: 88 } );
		} ],
		shadaporisor: [ 'সাদা পরিসর', { ink: '#111827', sub: '#6B7280', acc: '#111827', hi: '#025AB2', logo: '#111827', ring: '#111827', light: true }, function ( ctx, W, CH, d, A, t, label, ct ) {
			rect( ctx, 0, 0, W, CH, '#FFFFFF' ); ctx.strokeStyle = '#111827'; ctx.lineWidth = 2; ctx.strokeRect( 36, 36, W - 72, CH - 72 );
			line( ctx, label, { x: 88, top: 84, lh: 44, size: 28, weight: 600, color: t.sub, maxW: 500 } ); logo( ctx, W - 88, 88, 170, t.logo, 'right', A ); rect( ctx, 88, 150, 90, 4, '#025AB2' );
			zoText( ctx, d, { x: 88, y: 190, w: W - 176, h: CH - 190 - 270 }, t, { max: 78 } );
			authorRow( ctx, d, A, 88, CH - 222, 110, t.ink, t.sub, '#025AB2', 560 ); zoEnd( ctx, W, CH, t, ct, A, { m: 88, y: 128 } );
		} ],
		raatkolam: [ 'রাতের কলাম', { ink: '#F8FAFC', sub: '#A9B8D0', acc: '#E9C46A', accInk: '#1A1305', hi: '#E9C46A', logo: '#E9C46A', ring: '#E9C46A' }, function ( ctx, W, CH, d, A, t, label, ct ) {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#0B1230' ], [ 0.7, '#1A2456' ], [ 1, '#2B2A5E' ] ] ); starField( ctx, W, CH * 0.6, 90, 21 );
			ctx.fillStyle = '#F4E3B2'; ctx.beginPath(); ctx.arc( W - 170, 170, 74, 0, Math.PI * 2 ); ctx.fill(); ctx.fillStyle = '#101A40'; ctx.beginPath(); ctx.arc( W - 200, 150, 66, 0, Math.PI * 2 ); ctx.fill();
			logo( ctx, 64, 64, 180, t.logo, 'left', A ); line( ctx, label, { x: 64, top: 126, lh: 50, size: 36, min: 24, weight: 700, fam: 'serif', color: '#FFFFFF', maxW: 560 } );
			zoText( ctx, d, { x: 64, y: 270, w: W - 128, h: CH - 270 - 270 }, t, { max: 70 } );
			rect( ctx, 64, CH - 236, W - 128, 1.5, 'rgba(233,196,106,.5)' ); authorRow( ctx, d, A, 64, CH - 206, 124, t.ink, t.sub, t.ring, 580 ); zoEnd( ctx, W, CH, t, ct, A );
		} ],
		chithi: [ 'খোলা চিঠি', { ink: '#3A2A1A', sub: '#8A6B4A', acc: '#A63D2F', hi: '#A63D2F', logo: '#A63D2F', ring: '#A63D2F', light: true }, function ( ctx, W, CH, d, A, t, label, ct ) {
			rect( ctx, 0, 0, W, CH, '#D9C3A0' ); var i;
			nPoly( ctx, [ [ 0, CH * 0.52 ], [ W / 2, CH * 0.8 ], [ W, CH * 0.52 ], [ W, CH ], [ 0, CH ] ], '#CDB38B' );
			ctx.save(); zShadow( ctx, 0.3, 34 ); rect( ctx, 70, 56, W - 140, CH - 230, '#FFFBF2' ); ctx.restore();
			for ( i = 70; i < W - 70; i += 60 ) { nPoly( ctx, [ [ i, 56 ], [ i + 26, 56 ], [ i + 16, 72 ], [ i - 10 < 70 ? 70 : i - 10, 72 ] ], ( i / 60 ) % 2 < 1 ? '#C8102E' : '#025AB2' ); }
			line( ctx, label, { x: 118, top: 104, lh: 56, size: 40, min: 24, weight: 700, fam: 'serif', color: t.acc, maxW: 520 } ); logo( ctx, W - 118, 114, 170, t.logo, 'right', A );
			zoText( ctx, d, { x: 118, y: 190, w: W - 236, h: CH - 230 + 56 - 190 - 40 }, t, { fam: 'lit', weight: 400, max: 64 } );
			rect( ctx, 0, CH - 158, W, 158, '#A63D2F' ); authorRow( ctx, d, A, 70, CH - 134, 110, '#FFFFFF', '#F3D9C9', '#FFFFFF', 540 );
			zoEnd( ctx, W, CH, { acc: '#FFFFFF', accInk: '#A63D2F', sub: '#F3D9C9' }, ct, A, { m: 70, y: 104 } );
		} ],
		typo: [ 'টাইপরাইটার', { ink: '#1C1C1C', sub: '#6B6B6B', acc: '#1C1C1C', accInk: '#FFFFFF', hi: '#C8102E', logo: '#1C1C1C', ring: '#1C1C1C', light: true }, function ( ctx, W, CH, d, A, t, label, ct ) {
			rect( ctx, 0, 0, W, CH, '#23272E' ); var by = CH - 210, i;
			ctx.save(); zShadow( ctx, 0.5, 30, 4 ); rect( ctx, 90, 48, W - 180, by - 20, '#FBFAF6' ); ctx.restore();
			rfill( ctx, 40, by, W - 80, 40, 20, '#0E1014' ); ctx.fillStyle = '#C8102E'; ctx.fillRect( W / 2 - 60, by + 14, 120, 12 );
			for ( i = 0; i < 12; i++ ) { ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.arc( 70 + i * 86, CH - 20, 26, 0, Math.PI * 2 ); ctx.fill(); }
			line( ctx, label, { x: 140, top: 92, lh: 50, size: 34, weight: 700, color: '#C8102E', maxW: 500 } ); logo( ctx, W - 140, 98, 170, t.logo, 'right', A );
			ctx.setLineDash( [ 12, 8 ] ); ctx.strokeStyle = '#9A9A9A'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo( 140, 156 ); ctx.lineTo( W - 140, 156 ); ctx.stroke(); ctx.setLineDash( [] );
			zoText( ctx, d, { x: 140, y: 180, w: W - 280, h: by - 210 }, t, { max: 62, lh: 1.5 } );
			authorRow( ctx, d, A, 64, CH - 146, 110, '#FFFFFF', '#B9C0CB', '#FFFFFF', 540 ); zoEnd( ctx, W, CH, { acc: '#FFFFFF', accInk: '#1C1C1C', sub: '#B9C0CB' }, ct, A, { y: 116 } );
		} ],
		lekhokjanala: [ 'লেখকের জানালা', { ink: '#0B1E3F', sub: '#4A5568', acc: '#025AB2', hi: '#025AB2', hiBg: 'rgba(255,194,14,.4)', logo: '#025AB2', ring: '#025AB2', light: true }, function ( ctx, W, CH, d, A, t, label, ct ) {
			rect( ctx, 0, 0, W, CH, '#EAF2FB' ); var has = false !== d.show_photo && A.authorPhoto, pw = 330, ph = Math.min( 460, Math.round( CH * 0.36 ) ), px = W - pw - 64, py = CH - ph - 24;
			ctx.fillStyle = '#FFC20E'; ctx.beginPath(); ctx.arc( W - 60, 60, 200, 0, Math.PI * 2 ); ctx.fill();
			logo( ctx, 64, 64, 190, t.logo, 'left', A ); pill( ctx, label, 64, 126, { fill: t.acc, color: '#FFFFFF', size: 28, h: 56, weight: 700 } );
			zoText( ctx, d, { x: 64, y: 230, w: W - 128, h: py - 270 }, t, { max: 68 } );
			if ( has ) { archPathR( ctx, px - 12, py - 12, pw + 24, ph + 36 ); ctx.fillStyle = t.acc; ctx.fill(); zClip( ctx, function () { archPathR( ctx, px, py, pw, ph + 24 ); }, function () { cover( ctx, A.authorPhoto, px, py, pw, ph + 24, d.author_focus, 1 ); } ); }
			var mw = has ? px - 110 : W - 128, ny = py + 40; rect( ctx, 64, ny - 14, 80, 6, '#FFC20E' );
			line( ctx, d.author_name, { x: 64, top: ny + 8, lh: 66, size: 50, min: 28, weight: 700, fam: 'serif', color: t.ink, maxW: mw } ); line( ctx, d.author_title, { x: 64, top: ny + 76, lh: 42, size: 28, min: 18, color: t.sub, maxW: mw } );
			if ( ! cta( ctx, ct, 64, CH - 92, { h: 50, size: 23, fill: t.acc, color: '#FFFFFF', maxW: mw } ) ) { line( ctx, watermark(), { x: 64, top: CH - 84, lh: 36, size: 23, weight: 600, color: t.sub } ); }
		} ],
		noromrong: [ 'নরম রং', { ink: '#2B2140', sub: '#6A5F80', acc: '#7A4FD0', hi: '#7A4FD0', logo: '#5B3BA8', ring: '#FFFFFF', light: true }, function ( ctx, W, CH, d, A, t, label, ct ) {
			rect( ctx, 0, 0, W, CH, '#FBF7FF' );
			[ [ 0.05, 0.08, 420, '#FFD6E8' ], [ 0.95, 0.2, 460, '#D9D2FF' ], [ 0.12, 0.92, 440, '#CFEFFF' ], [ 0.9, 0.95, 420, '#FFE9C7' ] ].forEach( function ( b ) { var g = ctx.createRadialGradient( W * b[ 0 ], CH * b[ 1 ], 0, W * b[ 0 ], CH * b[ 1 ], b[ 2 ] ); g.addColorStop( 0, b[ 3 ] ); g.addColorStop( 1, hexA( b[ 3 ], 0 ) ); ctx.fillStyle = g; ctx.fillRect( 0, 0, W, CH ); } );
			logo( ctx, W / 2, 60, 200, t.logo, 'center', A );
			var has = false !== d.show_photo, D = has ? 180 : 0, y = 130; if ( has ) { circleImage( ctx, A.authorPhoto, W / 2 - 90, y, D, { rings: [ [ 8, '#FFFFFF' ] ], name: d.author_name } ); y += D + 20; }
			line( ctx, d.author_name, { x: W / 2, top: y, lh: 52, size: 38, min: 24, weight: 700, fam: 'serif', color: t.ink, align: 'center', maxW: 800 } ); line( ctx, [ str( d.author_title ), label ].filter( Boolean ).join( ' · ' ), { x: W / 2, top: y + 52, lh: 38, size: 25, min: 17, color: t.sub, align: 'center', maxW: 840 } );
			y += 118; ctx.save(); zShadow( ctx, 0.12, 40 ); rfill( ctx, 56, y, W - 112, CH - y - 116, 36, 'rgba(255,255,255,.88)' ); ctx.restore();
			zoText( ctx, d, { x: 104, y: y + 30, w: W - 208, h: CH - y - 176 }, t, { max: 62, align: 'center' } );
			if ( ! cta( ctx, ct, W / 2, CH - 86, { h: 50, size: 23, center: true, fill: t.acc, color: '#FFFFFF', maxW: 700 } ) ) { line( ctx, watermark(), { x: W / 2, top: CH - 80, lh: 36, size: 23, weight: 600, color: t.sub, align: 'center' } ); }
		} ],
		prothompata: [ 'প্রথম পাতা', { ink: '#15130E', sub: '#5A5240', acc: '#B3141B', hi: '#B3141B', logo: '#15130E', ring: '#15130E', light: true }, function ( ctx, W, CH, d, A, t, label, ct ) {
			paperBg( ctx, W, CH, '#F7F1E3' ); logo( ctx, W / 2, 44, 300, t.logo, 'center', A ); rect( ctx, 56, 114, W - 112, 5, t.ink ); rect( ctx, 56, 124, W - 112, 1.5, t.ink );
			line( ctx, label, { x: W / 2, top: 130, lh: 50, size: 30, weight: 700, color: t.acc, align: 'center', maxW: 700 } ); rect( ctx, 56, 184, W - 112, 1.5, t.ink );
			var cw = 280, x = 56 + cw + 34, bot = CH - 110, has = false !== d.show_photo && A.authorPhoto, ph = Math.min( 360, Math.round( CH * 0.32 ) ), y = 216;
			rect( ctx, x - 17, 206, 1.5, bot - 206, t.ink );
			if ( has ) { ctx.drawImage( grayscaleCopy( A.authorPhoto, cw, ph, d.author_focus, 1 ), 56, y ); ctx.strokeStyle = t.ink; ctx.lineWidth = 2; ctx.strokeRect( 56, y, cw, ph ); y += ph + 20; }
			var r = fit( ctx, str( d.author_name ), { w: cw, maxLines: 2, max: 38, min: 24, lh: 1.25 } ), b = drawFit( ctx, r, { x: 56, y: y, w: cw, color: t.ink } ); r = fit( ctx, str( d.author_title ), { w: cw, maxLines: 4, max: 25, min: 18, lh: 1.4, weight: 400, fam: 'sans' } ); drawFit( ctx, r, { x: 56, y: b.bottom + 8, w: cw, color: t.sub } );
			zoText( ctx, d, { x: x, y: 212, w: W - 56 - x, h: bot - 230 }, t, { max: 62 } ); rect( ctx, 56, bot, W - 112, 3, t.ink ); zoEnd( ctx, W, CH, t, ct, A, { m: 56, y: 82 } );
		} ],
		kothabolun: [ 'কথার বুদবুদ', { ink: '#FFFFFF', sub: '#D7F5EC', acc: '#FFC20E', accInk: '#1B1400', hi: '#FFE08A', logo: '#FFFFFF', ring: '#FFC20E' }, function ( ctx, W, CH, d, A, t, label, ct ) {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#0E8F78' ], [ 1, '#075E54' ] ] ); ukDots( ctx, W, CH, 'rgba(255,255,255,.08)', 44 );
			logo( ctx, 64, 60, 190, '#FFFFFF', 'left', A ); line( ctx, label, { x: W - 64, top: 56, lh: 50, size: 34, min: 22, weight: 700, color: t.acc, align: 'right', maxW: 480 } );
			var bx = 56, by = 140, bw = W - 112, bh = CH - 140 - 290; ctx.save(); zShadow( ctx, 0.3, 30 ); ctx.fillStyle = '#FFFFFF'; rrect( ctx, bx, by, bw, bh, 44 ); ctx.fill(); nPoly( ctx, [ [ 130, by + bh - 4 ], [ 250, by + bh - 4 ], [ 142, by + bh + 58 ] ], '#FFFFFF' ); ctx.restore();
			zoText( ctx, d, { x: bx + 50, y: by + 34, w: bw - 100, h: bh - 68 }, { ink: '#0B2A26', hi: '#0E8F78', hiBg: 'rgba(255,194,14,.35)' }, { max: 68 } );
			authorRow( ctx, d, A, 64, CH - 206, 136, '#FFFFFF', t.sub, t.ring, 600 ); zoEnd( ctx, W, CH, t, ct, A );
		} ]
	};

	/* ---- উক্তি কার্ড ৩১–৪০ */
	function ukFoot( ctx, R, W, CH, x, maxW, c, al ) { var h = ukWhoH( R ), y = CH - 84 - h; ukWho( ctx, R, x, y, maxW, c, al ); return y; }
	Object.assign( UK, {
		ukkhaam: [ function ( ctx, W, CH, R, P, o, A ) {
			rect( ctx, 0, 0, W, CH, mixHex( P.tint, '#FFFFFF', 0.35 ) ); var hi = nHi( P, true, o ), i, x = 48, y = 48, w = W - 96, h = CH - 96;
			for ( i = 0; i < W + CH; i += 72 ) { zClip( ctx, function () { ctx.beginPath(); ctx.rect( x, y, w, h ); ctx.rect( x + w - 26, y + 26, -( w - 52 ), h - 52 ); }, function () { nPoly( ctx, [ [ i, 0 ], [ i + 36, 0 ], [ i + 36 - CH, CH ], [ i - CH, CH ] ], ( i / 72 ) % 2 ? P.b : '#D7261E' ); } ); }
			rect( ctx, x + 26, y + 26, w - 52, h - 52, '#FFFFFF' );
			var sw = 250, sh = 300, sx = W - 48 - 26 - 40 - sw, sy = 114; ctx.save(); zShadow( ctx, 0.22, 18, 6 ); rect( ctx, sx, sy, sw, sh, '#FFFFFF' ); ctx.restore(); ctx.fillStyle = '#FFFFFF';
			for ( i = 0; i <= 10; i++ ) { [ sy, sy + sh ].forEach( function ( yy ) { ctx.beginPath(); ctx.arc( sx + i * sw / 10, yy, 8, 0, 7 ); ctx.fill(); } ); }
			zClip( ctx, function () { ctx.beginPath(); ctx.rect( sx + 18, sy + 18, sw - 36, sh - 36 ); }, function () { ukImg( ctx, R, P, sx + 18, sy + 18, sw - 36, sh - 36 ); } );
			ctx.strokeStyle = hexA( P.a, 0.55 ); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc( sx - 6, sy + sh - 20, 70, 0, 7 ); ctx.stroke(); ctx.lineWidth = 3; [ 0, 16, 32 ].forEach( function ( k ) { ctx.beginPath(); ctx.moveTo( sx - 200, sy + sh - 40 + k ); ctx.bezierCurveTo( sx - 160, sy + sh - 60 + k, sx - 120, sy + sh - 20 + k, sx - 76, sy + sh - 40 + k ); ctx.stroke(); } );
			logo( ctx, 114, 122, 190, P.b, 'left', A ); ukPill( ctx, R.tag, 114, 190, 'left', { fill: P.acc, color: P.accInk } );
			var wt = CH - 130 - ukWhoH( R ), top = sy + sh + 56; ukText( ctx, R, { x: 114, y: top, w: W - 228, h: wt - 36 - top }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 62, min: 24 } );
			rect( ctx, 114, wt - 18, 70, 5, '#D7261E' ); ukWho( ctx, R, 114, wt, W - 460, { name: P.deep, role: UKM } ); ukSite( ctx, W - 114, CH - 138, UKM, 'right' );
		}, 'চিঠির খাম', { shape: 'side', tone: 'light', cap: 2, photo: 'opt', wants: 'tall', isNew: true } ],
		ukinbox: [ function ( ctx, W, CH, R, P, o, A ) {
			rect( ctx, 0, 0, W, CH, '#EEF2F7' ); rect( ctx, 0, 0, W, 176, P.b ); var hi = nHi( P, true, o );
			ukCircle( ctx, R, P, 56, 32, 112, [ [ 5, '#FFFFFF' ] ] ); line( ctx, R.name || 'উক্তি', { x: 196, top: 40, lh: 54, size: 38, min: 24, weight: 700, color: '#FFFFFF', maxW: W - 480 } ); line( ctx, R.role || R.tag, { x: 196, top: 94, lh: 38, size: 25, min: 17, color: P.tint, maxW: W - 480 } ); logo( ctx, W - 56, 68, 190, '#FFFFFF', 'right', A );
			var x = 56, y = 226, w = W - 150, h = CH - 226 - 190; ctx.save(); zShadow( ctx, 0.14, 24, 8 ); rfill( ctx, x, y, w, h, 44, '#FFFFFF' ); nPoly( ctx, [ [ x + 70, y + h - 2 ], [ x + 170, y + h - 2 ], [ x + 76, y + h + 46 ] ], '#FFFFFF' ); ctx.restore();
			ukText( ctx, R, { x: x + 48, y: y + 40, w: w - 96, h: h - 110 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 66, min: 24, fam: 'sans', weight: 600 } );
			line( ctx, R.src || watermark(), { x: x + w - 40, top: y + h - 58, lh: 36, size: 22, min: 16, color: UKM, align: 'right', maxW: w - 120 } );
			var by = CH - 146, bw = 300; rfill( ctx, W - 56 - bw, by, bw, 84, 42, P.b ); line( ctx, 'আপনি কী বলেন?', { x: W - 56 - bw / 2, top: by, lh: 84, size: 29, min: 20, weight: 600, color: '#FFFFFF', align: 'center', maxW: bw - 40 } ); ukSite( ctx, 56, CH - 118, UKM, 'left' );
		}, 'ইনবক্সের বার্তা', { shape: 'circle', tone: 'light', cap: 3, photo: 'opt', wants: 'any', isNew: true } ],
		uktorongo: [ function ( ctx, W, CH, R, P, o, A ) {
			nGrad( ctx, P, 0, 0, W, CH, 150 ); var rnd = ukRand( 41 ), my = Math.round( CH * 0.23 ), D = Math.round( Math.min( 270, CH * 0.24 ) ), i;
			for ( i = 0; i < 54; i++ ) { var bx = 20 + i * ( W - 40 ) / 54, far = Math.abs( bx - W / 2 ) / ( W / 2 ), bh = ( 24 + rnd() * 150 ) * ( 1 - far * 0.55 ); rfill( ctx, bx, my - bh / 2, 10, bh, 5, i % 5 ? hexA( '#FFFFFF', 0.28 ) : P.acc ); }
			ukCircle( ctx, R, P, W / 2 - D / 2, my - D / 2, D, [ [ 9, P.acc ], [ 24, hexA( P.deep, 0.75 ) ] ] ); logo( ctx, 60, 48, 170, '#FFFFFF', 'left', A ); ukPill( ctx, R.tag, W - 60, 40, 'right', { fill: hexA( '#FFFFFF', 0.16 ), color: '#FFFFFF' } );
			var wt = ukFoot( ctx, R, W, CH, W / 2, W - 200, { name: '#FFFFFF', role: P.tint }, 'center' ), top = my + D / 2 + 60; ukText( ctx, R, { x: 80, y: top, w: W - 160, h: wt - 34 - top }, { align: 'center', ink: '#FFFFFF', hi: P.acc, max: 66, min: 26 } ); ukSite( ctx, W / 2, CH - 62, 'rgba(255,255,255,.7)', 'center' );
		}, 'কণ্ঠের তরঙ্গ', { shape: 'circle', tone: 'dark', cap: 2, photo: 'opt', wants: 'any', isNew: true } ],
		uknokshi: [ function ( ctx, W, CH, R, P, o, A ) {
			rect( ctx, 0, 0, W, CH, '#FFF9EC' ); var hi = { hi: '#B3141B' }, m = 44;
			zStitch( ctx, m, W - m, m, '#B3141B', '#0A6B4B' ); zStitch( ctx, m, W - m, CH - m, '#B3141B', '#0A6B4B' ); ctx.save(); ctx.translate( m, 0 ); ctx.rotate( Math.PI / 2 ); zStitch( ctx, m + 30, CH - m - 30, 0, '#B3141B', '#0A6B4B' ); ctx.restore(); ctx.save(); ctx.translate( W - m, 0 ); ctx.rotate( Math.PI / 2 ); zStitch( ctx, m + 30, CH - m - 30, 0, '#B3141B', '#0A6B4B' ); ctx.restore();
			var D = Math.round( Math.min( 270, CH * 0.22 ) ), top = 150, i; logo( ctx, W / 2, 84, 190, '#0A6B4B', 'center', A );
			for ( i = 0; i < 16; i++ ) { ctx.save(); ctx.translate( W / 2, top + D / 2 + 20 ); ctx.rotate( i * Math.PI / 8 ); ctx.fillStyle = i % 2 ? '#E9A23B' : '#B3141B'; ctx.beginPath(); ctx.ellipse( 0, -D / 2 - 16, 17, 26, 0, 0, 7 ); ctx.fill(); ctx.restore(); }
			ukCircle( ctx, R, P, W / 2 - D / 2, top + 20, D, [ [ 8, '#FFF9EC' ] ] );
			var wt = CH - 122 - ukWhoH( R ), y = top + D + 84; ukText( ctx, R, { x: 120, y: y, w: W - 240, h: wt - 40 - y }, { align: 'center', ink: '#2A2115', hi: hi.hi, max: 60, min: 24 } ); flourish( ctx, W / 2, wt - 18, 200, '#0A6B4B' ); ukWho( ctx, R, W / 2, wt, W - 260, { name: '#B3141B', role: '#5F533C' }, 'center' ); ukSite( ctx, W / 2, CH - 112, '#5F533C', 'center' );
		}, 'নকশিকাঁথা', { shape: 'circle', tone: 'light', cap: 2, photo: 'opt', wants: 'any', isNew: true } ],
		ukneon: [ function ( ctx, W, CH, R, P, o, A ) {
			rect( ctx, 0, 0, W, CH, '#0A0B14' ); var c1 = o.palette && 'auto' !== o.palette ? P.soft : '#22D3EE', c2 = '#F472B6', i; for ( i = 0; i < CH; i += 90 ) { rect( ctx, 0, i, W, 1, 'rgba(255,255,255,.035)' ); }
			var glow = function ( c, lw, f ) { ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.shadowColor = c; ctx.shadowBlur = 38; f(); ctx.stroke(); ctx.shadowBlur = 14; ctx.stroke(); ctx.restore(); };
			var D = Math.round( Math.min( 290, CH * 0.25 ) ), x = 64, y = 130; glow( c1, 6, function () { rrect( ctx, 40, y + D / 2, W - 80, CH - y - D / 2 - 40, 46 ); } ); rect( ctx, x + 14, y + D / 2 - 20, D + 40, 40, '#0A0B14' ); ukCircle( ctx, R, P, x + 34, y, D, [] ); glow( c2, 7, function () { ctx.beginPath(); ctx.arc( x + 34 + D / 2, y + D / 2, D / 2 + 12, 0, 7 ); } );
			logo( ctx, W - 64, 56, 190, '#FFFFFF', 'right', A ); ukPill( ctx, R.tag, W - 84, y + D / 2 + 34, 'right', { border: c2, color: '#FFFFFF' } );
			var wt = CH - 84 - ukWhoH( R ), top = y + D + 50; ukText( ctx, R, { x: 90, y: top, w: W - 180, h: wt - 30 - top }, { ink: '#FFFFFF', hi: c1, max: 64, min: 24, fam: 'sans' } ); ukWho( ctx, R, 90, wt, W - 420, { name: c1, role: '#C7CBE0' } ); ukSite( ctx, W - 90, CH - 100, '#C7CBE0', 'right' );
		}, 'নিয়ন আলো', { shape: 'circle', tone: 'dark', cap: 2, photo: 'opt', wants: 'any', isNew: true } ],
		uktiket: [ function ( ctx, W, CH, R, P, o, A ) {
			nGrad( ctx, P, 0, 0, W, CH, 145 ); var hi = nHi( P, true, o ), x = 52, y = 124, w = W - 104, h = CH - 200, st = Math.round( h * 0.4 ), cy = y + st, i;
			logo( ctx, W / 2, 50, 220, '#FFFFFF', 'center', A ); ctx.save(); zShadow( ctx, 0.35, 34 ); rfill( ctx, x, y, w, h, 34, '#FFFFFF' ); ctx.restore();
			zClip( ctx, function () { rrect( ctx, x, y, w, h, 34 ); }, function () { nGrad( ctx, { a: P.deep, b: P.mid }, x, y, w, st, 200 ); zClip( ctx, function () { ctx.beginPath(); ctx.rect( x, y, w, st ); }, function () { nGlow( ctx, P, x + w * 0.74, y + st * 0.4, st * 0.9, 0.7 ); } ); if ( ! ukPerson( ctx, R.img, x + w * 0.5, y + 14, w * 0.48, st - 14, R.pf, R.pz ) ) { ukMarks66( ctx, x + w - 300, y + st * 0.3, 120, P.acc ); } } );
			ukWho( ctx, R, x + 44, cy - 34 - ukWhoH( R ), w * 0.5 - 50, { name: '#FFFFFF', role: '#E5ECF6' } ); ctx.fillStyle = P.b; [ x, x + w ].forEach( function ( q ) { ctx.beginPath(); ctx.arc( q, cy, 30, 0, 7 ); ctx.fill(); } );
			ctx.save(); ctx.setLineDash( [ 16, 14 ] ); ctx.strokeStyle = hexA( P.a, 0.4 ); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo( x + 44, cy + 14 ); ctx.lineTo( x + w - 44, cy + 14 ); ctx.stroke(); ctx.restore();
			ukText( ctx, R, { x: x + 50, y: cy + 40, w: w - 100, h: h - st - 130 }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 60, min: 22 } ); for ( i = 0; i < 30; i++ ) { rect( ctx, x + 50 + i * 8, y + h - 66, i % 3 ? 3 : 5, 40, UKI ); } line( ctx, R.tag, { x: x + w - 50, top: y + h - 66, lh: 40, size: 25, min: 18, weight: 700, color: P.b, align: 'right', maxW: 480 } ); ukSite( ctx, W / 2, CH - 56, 'rgba(255,255,255,.8)', 'center' );
		}, 'টিকিট', { shape: 'top', tone: 'dark', cap: 2, photo: 'need', wants: 'wide', isNew: true } ],
		ukdeyal: [ function ( ctx, W, CH, R, P, o, A ) {
			var wall = mixHex( P.b, '#FFFFFF', 0.12 ); rect( ctx, 0, 0, W, CH, wall ); nGlow( ctx, P, W / 2, 80, 620, 0.6 ); var fw = 400, fh = Math.round( Math.min( 470, CH * 0.36 ) ), x = ( W - fw ) / 2, y = 120;
			ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo( x + 40, y ); ctx.lineTo( W / 2, 40 ); ctx.lineTo( x + fw - 40, y ); ctx.stroke(); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( W / 2, 40, 9, 0, 7 ); ctx.fill();
			ctx.save(); zShadow( ctx, 0.45, 40, 20 ); rect( ctx, x, y, fw, fh, '#C79A3B' ); ctx.restore(); ctx.fillStyle = cssLinear( ctx, 135, x, y, fw, fh, [ [ 0, '#F1D58A' ], [ 0.5, '#A97B25' ], [ 1, '#E9C76F' ] ] ); ctx.fillRect( x, y, fw, fh ); rect( ctx, x + 20, y + 20, fw - 40, fh - 40, '#FFFDF6' ); zClip( ctx, function () { ctx.beginPath(); ctx.rect( x + 42, y + 42, fw - 84, fh - 84 ); }, function () { ukImg( ctx, R, P, x + 42, y + 42, fw - 84, fh - 84 ); } );
			logo( ctx, 56, 52, 170, '#FFFFFF', 'left', A ); ukPill( ctx, R.tag, W - 56, 46, 'right', { fill: P.acc, color: P.accInk } );
			var wt = ukFoot( ctx, R, W, CH, W / 2, W - 200, { name: P.acc, role: '#FFFFFF' }, 'center' ), top = y + fh + 46; ukText( ctx, R, { x: 76, y: top, w: W - 152, h: wt - 26 - top }, { align: 'center', ink: '#FFFFFF', hi: P.acc, max: 62, min: 24 } ); ukSite( ctx, W / 2, CH - 62, 'rgba(255,255,255,.8)', 'center' );
		}, 'দেয়ালের ছবি', { shape: 'top', tone: 'dark', cap: 2, photo: 'need', wants: 'tall', isNew: true } ],
		ukjyamiti: [ function ( ctx, W, CH, R, P, o, A ) {
			rect( ctx, 0, 0, W, CH, '#FFFFFF' ); var hi = nHi( P, true, o ), u = Math.round( W / 4 ), k = Math.min( u, Math.round( CH * 0.2 ) ), i; var cell = [ [ 0, 0, P.b ], [ 1, 0, P.acc ], [ 0, 1, '#E5252A' ], [ 1, 1, P.deep ] ];
			cell.forEach( function ( c ) { rect( ctx, c[ 0 ] * u, c[ 1 ] * k, u + 1, k + 1, c[ 2 ] ); } ); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo( 0, k ); ctx.arc( 0, 0, Math.min( u, k ), Math.PI / 2, 0, true ); ctx.lineTo( 0, 0 ); ctx.fill(); ctx.fillStyle = P.deep; ctx.beginPath(); ctx.arc( u * 1.5, k / 2, k * 0.3, 0, 7 ); ctx.fill(); nPoly( ctx, [ [ 0, 2 * k ], [ u, k ], [ u, 2 * k ] ], '#FFFFFF' ); for ( i = 0; i < 4; i++ ) { rect( ctx, u, k + 14 + i * k / 4, u, k / 8, P.soft ); }
			zClip( ctx, function () { ctx.beginPath(); ctx.rect( 2 * u, 0, 2 * u, 2 * k ); }, function () { ukImg( ctx, R, P, 2 * u, 0, 2 * u, 2 * k ); } );
			logo( ctx, 64, 2 * k + 40, 190, P.b, 'left', A ); ukPill( ctx, R.tag, W - 64, 2 * k + 32, 'right', { fill: '#E5252A', color: '#FFFFFF' } );
			var wt = CH - 80 - ukWhoH( R ), top = 2 * k + 116; ukText( ctx, R, { x: 64, y: top, w: W - 128, h: wt - 34 - top }, { ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 68, min: 24, fam: 'sans' } ); rect( ctx, 64, wt - 18, 40, 10, P.b ); rect( ctx, 104, wt - 18, 40, 10, P.acc ); rect( ctx, 144, wt - 18, 40, 10, '#E5252A' ); ukWho( ctx, R, 64, wt, W - 400, { name: P.deep, role: UKM } ); ukSite( ctx, W - 64, CH - 78, UKM, 'right' );
		}, 'জ্যামিতিক রং', { shape: 'side', tone: 'light', cap: 2, photo: 'need', wants: 'wide', isNew: true } ],
		uklalsobuj: [ function ( ctx, W, CH, R, P, o, A ) {
			shade( ctx, 0, 0, W, CH, [ [ 0, '#00745A' ], [ 1, '#00483A' ] ] ); var D = Math.round( Math.min( 560, CH * 0.5 ) ), cx = W - D / 2 - 30, cy = D / 2 + 70; ctx.fillStyle = '#E5252A'; ctx.beginPath(); ctx.arc( cx, cy, D / 2, 0, 7 ); ctx.fill();
			if ( R.img && ukAlpha( R.img ) ) { ukPerson( ctx, R.img, cx - D / 2, cy - D / 2 - 30, D, D + 30, R.pf, R.pz ); } else { ukCircle( ctx, R, P, cx - D * 0.42, cy - D * 0.42, D * 0.84, [] ); }
			logo( ctx, 64, 64, 200, '#FFFFFF', 'left', A ); ukPill( ctx, R.tag, 64, 130, 'left', { fill: '#FFFFFF', color: '#00614B' } ); ukMarks66( ctx, 64, cy - 60, 110, '#FFC20E' );
			var wt = CH - 74 - ukWhoH( R ), top = cy + D / 2 + 36; ukText( ctx, R, { x: 64, y: top, w: W - 128, h: wt - 40 - top }, { ink: '#FFFFFF', hi: '#FFC20E', max: 62, min: 22 } ); rect( ctx, 64, wt - 20, 90, 6, '#E5252A' ); ukWho( ctx, R, 64, wt, W - 400, { name: '#FFC20E', role: '#D3EDE5' } ); ukSite( ctx, W - 64, CH - 76, '#D3EDE5', 'right' );
		}, 'লাল-সবুজ', { shape: 'circle', tone: 'dark', cap: 2, photo: 'need', wants: 'any', isNew: true } ],
		ukardho: [ function ( ctx, W, CH, R, P, o, A ) {
			var hi = nHi( P, true, o ), rr = W * 0.62, cy = Math.round( CH * ( ukLong( R ) ? 1.1 : 1.04 ) ); rect( ctx, 0, 0, W, CH, ukLight( P ) ); [ [ 46, P.acc ], [ 24, P.b ] ].forEach( function ( q ) { ctx.fillStyle = q[ 1 ]; ctx.beginPath(); ctx.arc( W / 2, cy, rr * 0.8 + q[ 0 ], 0, 7 ); ctx.fill(); } );
			var top0 = cy - rr * 0.8; zClip( ctx, function () { ctx.beginPath(); ctx.arc( W / 2, cy, rr * 0.8, 0, 7 ); }, function () { nGrad( ctx, { a: P.deep, b: P.mid }, 0, top0, W, CH - top0, 180 ); if ( ! ukPerson( ctx, R.img, W * 0.24, top0 + 24, W * 0.52, CH - top0 - 60, R.pf, R.pz ) ) { ukMarks66( ctx, W / 2 - 105, top0 + 60, 104, P.acc ); } shade( ctx, 0, CH - 150, W, 150, [ [ 0, hexA( P.deep, 0 ) ], [ 1, P.deep ] ] ); } );
			logo( ctx, 64, 60, 190, P.b, 'left', A ); ukPill( ctx, R.tag, W - 64, 52, 'right', { fill: P.b, color: '#FFFFFF' } ); ukText( ctx, R, { x: 72, y: 136, w: W - 144, h: top0 - 84 - 136 - ukWhoH( R ) }, { align: 'center', ink: UKI, hi: hi.hi, hiBg: hi.hiBg, max: 70, min: 22 } );
			ukWho( ctx, R, W / 2, top0 - 62 - ukWhoH( R ), W - 200, { name: P.b, role: UKM }, 'center' ); ukSite( ctx, W / 2, CH - 50, 'rgba(255,255,255,.8)', 'center' );
		}, 'অর্ধবৃত্ত', { shape: 'top', tone: 'light', cap: 2, photo: 'need', wants: 'any', isNew: true } ]
	} );
	var NOTUN = { quote: {}, news: {}, feature: {}, category: {}, breaking: {}, opinion: {} };
	( function () {
		[ 'ukkhaam', 'ukinbox', 'uktorongo', 'uknokshi', 'ukneon', 'uktiket', 'ukdeyal', 'ukjyamiti', 'uklalsobuj', 'ukardho' ].forEach( function ( id ) { NOTUN.quote[ id ] = 1; } );
		[ 'news', 'feature', 'category', 'breaking' ].forEach( function ( ty ) {
			XDRAW[ ty ] = XDRAW[ ty ] || {};
			Object.keys( ZN ).forEach( function ( id ) {
				templates[ ty ].presets[ id ] = ZN[ id ][ 0 ]; NOTUN[ ty ][ id ] = 1;
				XDRAW[ ty ][ id ] = function ( c, W, H, d, o, A ) {
					var CH = H - ( o.ad ? STRIP_H : 0 ), R = nRoles( ty, d, A, o ), P = npal( d, o );
					if ( 1200 === W ) { nLand( ZN[ id ][ 1 ], c, W, CH, R, P, o, A, d, {}, ty ); return; }
					if ( R.breaking && R.tag === 'ব্রেকিং' ) { R.tag = 'ব্রেকিং নিউজ'; }
					ZN[ id ][ 2 ]( c, W, CH, R, P, o, A, d );
				};
			} );
		} );
		Object.keys( ZO ).forEach( function ( id ) {
			templates.opinion.presets[ id ] = ZO[ id ][ 0 ]; NOTUN.opinion[ id ] = 1;
			XDRAW.opinion[ id ] = function ( c, W, H, d, o, A ) {
				var CH = H - ( o.ad ? STRIP_H : 0 ), t = ZO[ id ][ 1 ], label = str( d.label ) || 'মতামত';
				if ( 1200 === W ) { rect( c, 0, 0, W, H, t.light ? '#FFFDF7' : '#0B1230' ); opinionXLand( c, W, H, d, o, A, t.light ? Object.assign( {}, t, { logo: '#FFFFFF' === t.logo ? '#025AB2' : t.logo } ) : t, label ); return; }
				ZO[ id ][ 2 ]( c, W, CH, d, A, t, label, ctaText( d, o ) );
			};
		} );
	}() );
	GROUP_LABELS.notun = 'নতুন ১০';

	/* 2.4.14 উক্তি কার্ড: after every older quote design, in their own section */
	( function () {
		var pr = Object.assign( {}, templates.quote.presets );
		XDRAW.quote = XDRAW.quote || {};
		Object.keys( UK ).forEach( function ( id ) {
			pr[ id ] = UK[ id ][ 1 ];
			XDRAW.quote[ id ] = function ( c, W, H, d, o, A ) { ukDraw( id, c, W, H, d, o, A ); };
		} );
		templates.quote.presets = pr;
		templates.quote.fields = templates.quote.fields.concat( [ 'source', 'speaker_focus{x,y}', 'speaker_zoom', 'second_photo', 'second_focus{x,y}', 'second_zoom' ] );
	}() );

	/* ================================================================== 2.8.6 (r54) · সাপ্তাহিক উক্তি
	   The week's quotes for a carousel or a single card. data: { title, range, cta, items: [ { text, speaker, role,
	   photo, focus{x,y}, type_label, poll: { a, b, ca, cb, total, closed } } ] }. A running poll shows only its total
	   (the site keeps the split hidden until the poll closes, and so do these cards). */
	function wkItems( d, A ) {
		var imgs = A.people || [];
		return ( Array.isArray( d.items ) ? d.items : [] ).slice( 0, 6 ).map( function ( it, i ) {
			it = it || {};
			var p = it.poll && 'object' === typeof it.poll ? it.poll : null;
			var q = strKeepNl( it.text ).replace( /^[“"'‘«]+\s*/, '' ).replace( /\s*[”"'’»]+$/, '' ).replace( /\s*\n+\s*/g, ' ' );
			return { q: q, name: str( it.speaker ), role: str( it.role ), tag: str( it.type_label ), img: imgs[ i ] || null,
				focus: it.focus && isFinite( it.focus.x ) ? it.focus : { x: 50, y: 35 },
				poll: p && ( +p.total > 0 || p.a ) ? { a: str( p.a ) || 'একমত', b: str( p.b ) || 'দ্বিমত', ca: Math.max( 0, +p.ca || 0 ), cb: Math.max( 0, +p.cb || 0 ), total: Math.max( 0, +p.total || 0 ), closed: !! p.closed } : null };
		} );
	}
	function wkPal( o ) { return o.palette && NP[ o.palette ] && 'shok' !== o.palette ? NP[ o.palette ] : UK_BLUE; }
	function wkNum( n ) { return bnDigits( String( Math.round( n ) ).replace( /\B(?=(\d{3})+(?!\d))/g, ',' ) ); }
	/* a vote line: the split of a closed poll, or "ভোট চলছে · N ভোট" while it runs */
	function wkVote( ctx, p, x, top, w, c ) {
		if ( ! p ) { return 0; }
		if ( ! p.closed || ! p.total ) {
			var t = p.closed ? 'ভোট শেষ · কোনো ভোট পড়েনি' : 'ভোট চলছে' + ( p.total ? ' · ' + wkNum( p.total ) + ' ভোট' : '' );
			line( ctx, t, { x: x, top: top, lh: 34, size: 23, min: 17, weight: 600, color: c.muted, maxW: w } );
			return 34;
		}
		var pa = Math.round( p.ca * 100 / p.total ), pb = 100 - pa, bh = 16, by = top + 40;
		line( ctx, p.a + ' ' + bnDigits( pa ) + '%', { x: x, top: top, lh: 34, size: 23, min: 16, weight: 700, color: c.a, maxW: w * 0.5 } );
		line( ctx, bnDigits( pb ) + '% ' + p.b, { x: x + w, top: top, lh: 34, size: 23, min: 16, weight: 700, color: c.b, maxW: w * 0.5, align: 'right' } );
		rfill( ctx, x, by, w, bh, bh / 2, c.b );
		if ( pa > 0 ) { ctx.save(); ctx.beginPath(); rrect( ctx, x, by, w, bh, bh / 2 ); ctx.clip(); rect( ctx, x, by, Math.round( w * pa / 100 ), bh, c.a ); ctx.restore(); }
		line( ctx, 'মোট ' + wkNum( p.total ) + ' ভোট', { x: x + w, top: by + bh + 6, lh: 28, size: 19, color: c.muted, align: 'right' } );
		return 40 + bh + 36;
	}
	function wkVoteLine( p ) {
		if ( ! p.closed ) { return 'ভোট চলছে' + ( p.total ? ' · ' + wkNum( p.total ) + ' ভোট' : '' ); }
		if ( ! p.total ) { return 'ভোট শেষ · কোনো ভোট পড়েনি'; }
		var pa = Math.round( p.ca * 100 / p.total );
		return 'রায়: ' + p.a + ' ' + bnDigits( pa ) + '% · ' + p.b + ' ' + bnDigits( 100 - pa ) + '% · ' + wkNum( p.total ) + ' ভোট';
	}
	function wkHead( ctx, W, P, d, A, h, sub ) {
		ctx.fillStyle = cssLinear( ctx, 120, 0, 0, W, h, [ [ 0, P.deep ], [ 1, P.b ] ] ); ctx.fillRect( 0, 0, W, h );
		ctx.save(); ctx.globalAlpha = 0.12; ukMarks66( ctx, W - 250, h - 190, 100, '#FFFFFF' ); ctx.restore();
		logo( ctx, 56, 42, 170, '#FFFFFF', 'left', A );
		line( ctx, str( d.title ) || 'সপ্তাহের আলোচিত উক্তি', { x: 56, top: h - 128, lh: 76, size: 58, min: 34, weight: 700, fam: 'serif', color: '#FFFFFF', maxW: W - 112 } );
		if ( sub ) { line( ctx, sub, { x: 58, top: h - 56, lh: 40, size: 27, min: 18, weight: 600, color: P.acc, maxW: W - 116 } ); }
	}
	/* ১ · এক কার্ডে সপ্তাহের সেরা উক্তি — a header, then one row per quote: face, the quote, who, the vote */
	function wkList( ctx, W, CH, d, o, A ) {
		var P = wkPal( o ), its = wkItems( d, A ), tall = CH > 1150, n = Math.min( its.length, tall ? 5 : 4 );
		rect( ctx, 0, 0, W, CH, '#F7F9FC' );
		var hh = 250; wkHead( ctx, W, P, d, A, hh, str( d.range ) );
		var top = hh + 26, foot = 70, rowH = n ? ( CH - top - foot ) / n : 0;
		its.slice( 0, n ).forEach( function ( R, i ) {
			var y = Math.round( top + i * rowH ), h = Math.round( rowH ) - 14, D = Math.min( 132, h - 30 );
			rfill( ctx, 36, y, W - 72, h, 22, '#FFFFFF' );
			ctx.save(); ctx.strokeStyle = '#E3E8EF'; ctx.lineWidth = 2; rrect( ctx, 37, y + 1, W - 74, h - 2, 21 ); ctx.stroke(); ctx.restore();
			rect( ctx, 36, y + 18, 8, h - 36, P.b );
			circleImage( ctx, R.img, 66, y + ( h - D ) / 2, D, { focus: R.focus, rings: [ [ 5, P.tint ] ], name: R.name, monoBg: P.tint, monoInk: P.b } );
			line( ctx, bnDigits( i + 1 ), { x: 66 + D - 8, top: y + ( h - D ) / 2 - 10, lh: 46, size: 30, weight: 700, color: P.b, align: 'center' } );
			var tx = 66 + D + 30, tw = W - 72 - tx - 24, vote = R.poll ? 34 : 0, nameH = R.name ? 36 : 0, th = h - 28 - nameH - vote;
			/* a long quote is cut with … here (the quote's own slide carries it whole) */
			var r = fit( ctx, '“' + R.q + '”', { w: tw, h: th, max: 34, min: 25, maxLines: Math.max( 1, Math.floor( th / 32 ) ), lh: 1.26, fam: 'serif', weight: 700 } );
			var b = drawFit( ctx, r, { x: tx, y: y + 14, w: tw, h: th, valign: 'top', color: C.ink } );
			var ny = b.bottom + 2;
			if ( R.name ) { line( ctx, '— ' + R.name + ( R.role ? ', ' + R.role : '' ), { x: tx, top: ny, lh: 34, size: 23, min: 17, weight: 600, color: P.b, maxW: tw } ); ny += nameH; }
			if ( R.poll ) { line( ctx, wkVoteLine( R.poll ), { x: tx, top: ny, lh: 32, size: 21, min: 16, weight: 600, color: C.muted, maxW: tw } ); }
		} );
		if ( ! n ) { line( ctx, 'এই সপ্তাহে কোনো উক্তি বাছা হয়নি', { x: W / 2, top: CH / 2 - 20, lh: 50, size: 34, color: C.muted, align: 'center' } ); }
		line( ctx, str( d.cta ) || 'প্রতিটি উক্তিতে আপনার মত দিন', { x: 48, top: CH - 58, lh: 40, size: 24, min: 18, weight: 600, color: C.text, maxW: W - 360 } );
		line( ctx, watermark(), { x: W - 48, top: CH - 58, lh: 40, size: 24, weight: 700, color: P.b, align: 'right' } );
	}
	/* ২ · ক্যারোসেল প্রচ্ছদ — the first slide: the title, the week, the faces in a row, "সোয়াইপ করুন" */
	function wkCover( ctx, W, CH, d, o, A ) {
		var P = wkPal( o ), its = wkItems( d, A ), tall = CH > 1150;
		ctx.fillStyle = cssLinear( ctx, 160, 0, 0, W, CH, [ [ 0, P.deep ], [ 0.6, P.a ], [ 1, P.b ] ] ); ctx.fillRect( 0, 0, W, CH );
		ctx.save(); ctx.globalAlpha = 0.08; ukMarks66( ctx, W - 470, 120, 210, '#FFFFFF' ); ctx.restore();
		ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = P.soft; ctx.beginPath(); ctx.arc( W * 0.1, CH * 0.92, W * 0.42, 0, Math.PI * 2 ); ctx.fill(); ctx.restore();
		logo( ctx, 64, 56, 190, '#FFFFFF', 'left', A );
		var y = tall ? 250 : 190;
		ukPill( ctx, str( d.kicker ) || 'সাপ্তাহিক সংকলন', 64, y, 'left', { fill: P.acc, color: P.accInk } );
		y += 80;
		var r = fit( ctx, str( d.title ) || 'সপ্তাহের আলোচিত উক্তি', { w: W - 128, h: tall ? 300 : 250, max: tall ? 108 : 96, min: 56, maxLines: 3, lh: 1.18, fam: 'serif', weight: 700 } );
		var b = drawFit( ctx, r, { x: 64, y: y, w: W - 128, h: tall ? 300 : 250, valign: 'top', color: '#FFFFFF' } );
		if ( str( d.range ) ) { line( ctx, d.range, { x: 66, top: b.bottom + 18, lh: 46, size: 34, min: 22, weight: 600, color: P.acc, maxW: W - 130 } ); }
		/* the faces, overlapping, at the bottom */
		var faces = its.filter( function ( R ) { return R.img || R.name; } ).slice( 0, 5 ), k = faces.length;
		if ( k ) {
			var D = Math.min( 230, Math.round( ( W - 128 ) / ( k * 0.78 + 0.22 ) ) ), step = Math.round( D * 0.78 ), fy = CH - D - ( tall ? 200 : 150 );
			var fx = Math.round( ( W - ( step * ( k - 1 ) + D ) ) / 2 );
			faces.forEach( function ( R, i ) { circleImage( ctx, R.img, fx + i * step, fy, D, { focus: R.focus, rings: [ [ 8, '#FFFFFF' ] ], name: R.name, monoBg: P.tint, monoInk: P.b } ); } );
			var names = faces.map( function ( R ) { return R.name; } ).filter( Boolean ).join( ' · ' );
			if ( names ) { line( ctx, names, { x: W / 2, top: fy + D + 22, lh: 40, size: 26, min: 17, weight: 600, color: 'rgba(255,255,255,.85)', align: 'center', maxW: W - 120 } ); }
		}
		line( ctx, 'সোয়াইপ করুন  →', { x: W - 64, top: CH - 78, lh: 44, size: 28, weight: 700, color: '#FFFFFF', align: 'right' } );
		line( ctx, watermark(), { x: 64, top: CH - 78, lh: 44, size: 26, weight: 600, color: 'rgba(255,255,255,.8)' } );
	}
	/* ৩ · পাঠকের রায় — every poll of the week: closed ones with their split, running ones with the count */
	function wkResult( ctx, W, CH, d, o, A ) {
		var P = wkPal( o ), its = wkItems( d, A ).filter( function ( R ) { return R.poll; } ), tall = CH > 1150, n = Math.min( its.length, tall ? 5 : 4 );
		rect( ctx, 0, 0, W, CH, '#FFFFFF' );
		var hh = 230; wkHead( ctx, W, P, { title: str( d.result_title ) || 'পাঠকের রায়' }, A, hh, str( d.range ) );
		var top = hh + 24, foot = 70, rowH = n ? ( CH - top - foot ) / n : 0;
		its.slice( 0, n ).forEach( function ( R, i ) {
			var y = Math.round( top + i * rowH ), h = Math.round( rowH ) - 12, D = Math.min( 96, h - 40 ), tx = 48 + D + 26, tw = W - 48 - tx;
			if ( i ) { rect( ctx, 48, y - 6, W - 96, 2, '#E6EAF0' ); }
			circleImage( ctx, R.img, 48, y + 14, D, { focus: R.focus, rings: [ [ 4, P.tint ] ], name: R.name, monoBg: P.tint, monoInk: P.b } );
			var qh = Math.max( 40, h - 150 );
			var r = ukFit( ctx, '“' + R.q + '”', { w: tw, h: qh, max: 28, min: 19, maxLines: 2, lh: 1.3 } );
			var b = drawFit( ctx, r, { x: tx, y: y + 10, w: tw, h: qh, valign: 'top', color: C.ink } );
			var ny = b.bottom + 2;
			if ( R.name ) { line( ctx, '— ' + R.name, { x: tx, top: ny, lh: 32, size: 21, min: 16, weight: 600, color: C.muted, maxW: tw } ); ny += 36; }
			wkVote( ctx, R.poll, tx, ny, tw, { a: P.b, b: UK_RED.b, muted: C.muted } );
		} );
		if ( ! n ) { line( ctx, 'এই সপ্তাহের উক্তিগুলোতে ভোট ছিল না', { x: W / 2, top: CH / 2 - 20, lh: 50, size: 32, color: C.muted, align: 'center' } ); }
		line( ctx, 'চলমান ভোটের ফল ভোট শেষে প্রকাশ হয়', { x: 48, top: CH - 58, lh: 40, size: 21, min: 16, color: C.muted, maxW: W - 360 } );
		line( ctx, watermark(), { x: W - 48, top: CH - 58, lh: 40, size: 24, weight: 700, color: P.b, align: 'right' } );
	}
	/* ৪ · শেষ পাতা — the last slide: a call to vote and follow */
	function wkEnd( ctx, W, CH, d, o, A ) {
		var P = wkPal( o );
		ctx.fillStyle = cssLinear( ctx, 200, 0, 0, W, CH, [ [ 0, P.b ], [ 1, P.deep ] ] ); ctx.fillRect( 0, 0, W, CH );
		ctx.save(); ctx.globalAlpha = 0.1; ukMarks66( ctx, W / 2 - 230, CH * 0.12, 210, '#FFFFFF' ); ctx.restore();
		var cy = CH * 0.42;
		var r = fit( ctx, str( d.end_title ) || 'আপনি কোন উক্তির সঙ্গে একমত?', { w: W - 160, h: 300, max: 84, min: 48, maxLines: 3, lh: 1.2, fam: 'serif', weight: 700 } );
		var b = drawFit( ctx, r, { x: 80, y: cy - 150, w: W - 160, h: 300, valign: 'middle', align: 'center', color: '#FFFFFF' } );
		line( ctx, str( d.cta ) || 'প্রতিটি উক্তিতে ভোট দিন, মত জানান', { x: W / 2, top: b.bottom + 34, lh: 50, size: 34, min: 22, weight: 600, color: P.acc, align: 'center', maxW: W - 140 } );
		pill( ctx, watermark(), W / 2, b.bottom + 130, { align: 'center', fill: '#FFFFFF', color: P.b, size: 32, h: 70, weight: 700 } );
		logo( ctx, W / 2, CH - 170, 220, '#FFFFFF', 'center', A );
	}
	templates.weekly = { label: 'সাপ্তাহিক উক্তি', ad: true, photo: false, presets: { list: 'এক কার্ডে সেরা উক্তি', cover: 'ক্যারোসেল প্রচ্ছদ', result: 'পাঠকের রায়', end: 'শেষ পাতা' },
		fields: [ 'title', 'kicker', 'range', 'cta', 'result_title', 'end_title', 'items[{text,speaker,role,photo,focus{x,y},type_label,poll{a,b,ca,cb,total,closed}}]' ],
		draw: function ( c, W, H, d, o, A ) { wkList( c, W, H - ( o.ad ? STRIP_H : 0 ), d, o, A ); } };
	( function () {
		var WK = { list: wkList, cover: wkCover, result: wkResult, end: wkEnd };
		XDRAW.weekly = {};
		Object.keys( WK ).forEach( function ( id ) {
			XDRAW.weekly[ id ] = function ( c, W, H, d, o, A ) {
				/* the link size has no room for a list: it gets the cover's look */
				var f = 1200 === W ? wkCover : WK[ id ];
				f( c, W, H - ( o.ad ? STRIP_H : 0 ), d, o, A );
			};
		} );
	}() );

	/* ================================================================== 2.8.7 (r55) · ক্যারোসেল
	   Slides cut from one article (মতামত, উপসম্পাদকীয়) or a set of quotes. One look runs through every slide;
	   data.kind = cover | line | end, data.n / data.total number them. data: { kind, n, total, kicker, title,
	   author, author_role, author_photo, author_focus, image, focus, zoom, text (** marks a highlight), url_text, cta } */
	var CR = {
		nil:   { label: 'মিহা নীল', dark: true },
		kagoj: { label: 'কাগজের পাতা', dark: false },
		lal:   { label: 'লাল', dark: true },
		sada:  { label: 'সাদা ও নীল', dark: false },
		kalo:  { label: 'কালো ও হলুদ', dark: true }
	};
	/* 2.9.3 (r70): ten more looks. `deco` paints the page, `lay` places the words: left, center or card (a white sheet). */
	var CRX = {
		akash:   { label: 'ভোরের আকাশ', bg: [ [ 0, '#BFE3FF' ], [ 0.6, '#FFF1DC' ], [ 1, '#FFD9B8' ] ], ink: '#14304D', sub: '#4B6480', acc: '#F0762B', hi: '#C2410C', logo: '#025AB2', deco: 'sun' },
		banglar: { label: 'লাল-সবুজ', bg: [ [ 0, '#00745A' ], [ 1, '#00483A' ] ], ink: '#FFFFFF', sub: '#CDEBE2', acc: '#E5252A', hi: '#FFD75E', logo: '#FFFFFF', swipe: '#FFD75E', deco: 'disc' },
		nokshi:  { label: 'নকশিকাঁথা', bg: [ [ 0, '#FFF9EC' ], [ 1, '#FBEFD6' ] ], ink: '#2A2115', sub: '#6B5C40', acc: '#B3141B', hi: '#B3141B', logo: '#0A6B4B', deco: 'stitch', lay: 'center' },
		khata:   { label: 'খাতার পাতা', bg: [ [ 0, '#FFFEF8' ], [ 1, '#FFFDF0' ] ], ink: '#1D2B4A', sub: '#5B6676', acc: '#025AB2', hi: '#C8102E', hiBg: 'rgba(255,214,90,.45)', logo: '#025AB2', deco: 'grid' },
		begun:   { label: 'বেগুনি আভা', bg: [ [ 0, '#2A0F5C' ], [ 0.55, '#6D28D9' ], [ 1, '#DB2777' ] ], ink: '#FFFFFF', sub: '#EBDDFF', acc: '#FDE047', accInk: '#2A0F5C', hi: '#FDE047', logo: '#FFFFFF', deco: 'mesh', lay: 'center' },
		komola:  { label: 'কমলা পোস্টার', bg: [ [ 0, '#FF7A1A' ], [ 1, '#F2500F' ] ], ink: '#FFFFFF', sub: '#FFE7D6', acc: '#1B1B1B', hi: '#1B1B1B', logo: '#FFFFFF', deco: 'number' },
		kachh:   { label: 'সাদা কার্ড', bg: [ [ 0, '#0A6FD1' ], [ 1, '#013A75' ] ], ink: '#0B1E3F', sub: '#4A5568', acc: '#FFC20E', accInk: '#1B1400', hi: '#025AB2', hiBg: 'rgba(255,194,14,.35)', logo: '#FFFFFF', deco: 'dots', lay: 'card' },
		mati:    { label: 'মাটির রং', bg: [ [ 0, '#F3E3D3' ], [ 1, '#E7CDB4' ] ], ink: '#43261A', sub: '#7B5A45', acc: '#A4492B', hi: '#A4492B', logo: '#A4492B', deco: 'hills' },
		neon:    { label: 'নিয়ন রাত', bg: [ [ 0, '#0A0B14' ], [ 1, '#14152A' ] ], ink: '#FFFFFF', sub: '#BFC5E6', acc: '#22D3EE', accInk: '#05202A', hi: '#F9A8D4', logo: '#FFFFFF', deco: 'neon' },
		sobuj:   { label: 'চায়ের বাগান', bg: [ [ 0, '#ECF8EC' ], [ 1, '#D2EBD3' ] ], ink: '#123524', sub: '#4B6B59', acc: '#1F7A46', hi: '#1F7A46', logo: '#1F7A46', deco: 'leaf', lay: 'card' }
	};
	function crxDark( t ) { return lum( t.bg[ 0 ][ 1 ] ) < 0.45; }
	function crxTheme( id ) {
		var t = CRX[ id ], dk = crxDark( t ) || 'komola' === id;
		return Object.assign( { accInk: '#FFFFFF', mark: hexA( dk ? '#FFFFFF' : t.acc, dk ? 0.18 : 0.2 ), pill: dk ? 'rgba(255,255,255,.18)' : hexA( t.ink, 0.08 ), line: dk ? 'rgba(255,255,255,.25)' : hexA( t.ink, 0.16 ) }, t, 'card' === t.lay && dk ? { outInk: '#FFFFFF', swipe: t.acc } : {} );
	}
	function crxDeco( ctx, W, H, T, d ) {
		var i, k = T.deco; ctx.save();
		if ( 'sun' === k ) { ctx.globalAlpha = 0.5; [ 260, 190, 120 ].forEach( function ( r, j ) { ctx.fillStyle = [ '#FFE3B8', '#FFD08A', '#FFB04D' ][ j ]; ctx.beginPath(); ctx.arc( W - 90, H - 40, r, 0, 7 ); ctx.fill(); } ); }
		else if ( 'disc' === k ) { ctx.fillStyle = '#E5252A'; ctx.beginPath(); ctx.arc( W - 40, H * 0.13, 210, 0, 7 ); ctx.fill(); ctx.globalAlpha = 0.08; ctx.fillStyle = '#FFFFFF'; for ( i = 0; i < 8; i++ ) { ctx.beginPath(); ctx.arc( i * W / 7, H + 30, 130, 0, 7 ); ctx.fill(); } }
		else if ( 'stitch' === k ) { zStitch( ctx, 30, W - 30, 26, '#B3141B', '#0A6B4B' ); zStitch( ctx, 30, W - 30, H - 36, '#0A6B4B', '#B3141B' ); }
		else if ( 'grid' === k ) { for ( i = 0; i < W; i += 40 ) { rect( ctx, i, 0, 1, H, 'rgba(37,99,235,.09)' ); } for ( i = 0; i < H; i += 40 ) { rect( ctx, 0, i, W, 1, 'rgba(37,99,235,.09)' ); } rect( ctx, 36, 0, 3, H, 'rgba(229,37,42,.4)' ); }
		else if ( 'mesh' === k ) { [ [ 0.1, 0.15, 480, '#F472B6' ], [ 0.95, 0.6, 520, '#38BDF8' ], [ 0.3, 1, 460, '#FB923C' ] ].forEach( function ( b ) { var g = ctx.createRadialGradient( W * b[ 0 ], H * b[ 1 ], 0, W * b[ 0 ], H * b[ 1 ], b[ 2 ] ); g.addColorStop( 0, hexA( b[ 3 ], 0.5 ) ); g.addColorStop( 1, hexA( b[ 3 ], 0 ) ); ctx.fillStyle = g; ctx.fillRect( 0, 0, W, H ); } ); }
		else if ( 'number' === k ) { ctx.globalAlpha = 0.16; line( ctx, bnDigits( Math.max( 1, +d.n || 1 ) ), { x: W + 20, top: H - 640, lh: 640, size: 720, weight: 700, color: '#FFFFFF', align: 'right' } ); ctx.globalAlpha = 1; rect( ctx, 0, 0, 22, H, '#1B1B1B' ); }
		else if ( 'dots' === k ) { ukDots( ctx, W, H, 'rgba(255,255,255,.12)', 40 ); }
		else if ( 'hills' === k ) { [ [ 0.86, '#D9B08C' ], [ 0.91, '#C78B62' ], [ 0.955, '#A4492B' ] ].forEach( function ( q, j ) { waveFill( ctx, 0, W, H * q[ 0 ], 24, j * 1.9, hexA( q[ 1 ], 0.38 ), H ); } ); }
		else if ( 'neon' === k ) { [ [ 26, '#22D3EE' ], [ 40, '#F472B6' ] ].forEach( function ( q ) { ctx.strokeStyle = q[ 1 ]; ctx.lineWidth = 4; ctx.shadowColor = q[ 1 ]; ctx.shadowBlur = 26; rrect( ctx, q[ 0 ], q[ 0 ], W - 2 * q[ 0 ], H - 2 * q[ 0 ], 40 ); ctx.stroke(); } ); }
		else if ( 'leaf' === k ) { vine( ctx, 0, 0, 1.5, 'rgba(31,122,70,.28)', 0 ); vine( ctx, W, H, 1.5, 'rgba(31,122,70,.28)', 2 ); }
		ctx.restore();
	}
	/* the cover and the last slide have no white sheet, so they use the ink for the page itself */
	function crxOut( T ) { return T.outInk ? Object.assign( {}, T, { ink: T.outInk, sub: 'rgba(255,255,255,.82)', hi: T.acc, hiBg: '' } ) : T; }
	/* a quote slide of the new looks */
	function crxLine( ctx, W, H, d, o, A, id ) {
		var T = crTheme( id, o ), tall = H > 1150, card = 'card' === T.lay, mid = 'center' === T.lay, out = T.outInk || T.ink, m = 76;
		crBg( ctx, W, H, T, id, d ); logo( ctx, m, 62, 170, T.logo, 'left', A ); crPage( ctx, W, H, Object.assign( {}, T, { ink: out } ), d );
		var tag = [ str( d.kicker ), str( d.title ) ].filter( Boolean ).join( ' · ' ), foot = tall ? 220 : 190, top = tall ? 250 : ( card ? 234 : 210 );
		if ( tag ) { line( ctx, tag, { x: mid ? W / 2 : m, top: 128, lh: 40, size: 24, min: 18, weight: 600, color: out, align: mid ? 'center' : 'left', maxW: W - 2 * m } ); }
		var bx = { x: m, y: top, w: W - 2 * m, h: H - top - foot };
		if ( card ) { ctx.save(); zShadow( ctx, 0.25, 34 ); rfill( ctx, 56, top - 50, W - 112, bx.h + 60, 40, '#FFFFFF' ); ctx.restore(); ukBadge( ctx, W - 140, top - 50, 46, T.acc, T.accInk ); bx = { x: 104, y: top + 14, w: W - 208, h: bx.h - 40 }; }
		else { ukMarks66( ctx, mid ? W / 2 - 74 : m - 4, top - ( tall ? 40 : 36 ), 72, 'number' === T.deco ? '#1B1B1B' : T.acc ); bx.y += 60; bx.h -= 70; }
		var len = unmark( str( d.text ) ).length, r = ukFit( ctx, strKeepNl( d.text ), { w: bx.w, h: bx.h, max: len < 70 ? 86 : len < 130 ? 72 : len < 200 ? 62 : 54, min: 28, lh: 1.36, fam: 'grid' === T.deco ? 'lit' : 'serif', weight: 'grid' === T.deco ? 400 : 700 } );
		drawFit( ctx, r, { x: bx.x, y: bx.y, w: bx.w, h: bx.h, valign: 'middle', align: mid ? 'center' : 'left', color: T.ink, hi: T.hi, hiBg: T.hiBg } );
		var To = Object.assign( {}, T, { ink: out, sub: T.outInk ? 'rgba(255,255,255,.82)' : T.sub } );
		crWho( ctx, m, H - foot + ( card ? 60 : 44 ), W - 2 * m - 290, To, d, A, 84 ); crSwipe( ctx, W - 12, H - foot + ( card ? 80 : 64 ), To, d );
	}
	Object.keys( CRX ).forEach( function ( k ) { CR[ k ] = { label: CRX[ k ].label, dark: crxDark( CRX[ k ] ), isNew: true }; } );
	function crTheme( id, o ) {
		if ( CRX[ id ] ) { return crxTheme( id ); }
		var P = o.palette && NP[ o.palette ] && 'shok' !== o.palette ? NP[ o.palette ] : ( 'lal' === id ? UK_RED : UK_BLUE );
		var T = {
			nil:   { bg: [ [ 0, P.deep ], [ 0.65, P.a ], [ 1, P.b ] ], ink: '#FFFFFF', sub: 'rgba(255,255,255,.78)', acc: P.acc, accInk: P.accInk, hi: P.acc, mark: 'rgba(255,255,255,.16)', logo: '#FFFFFF', pill: 'rgba(255,255,255,.16)', line: 'rgba(255,255,255,.22)' },
			lal:   { bg: [ [ 0, P.deep ], [ 0.6, P.a ], [ 1, P.b ] ], ink: '#FFFFFF', sub: 'rgba(255,255,255,.8)', acc: '#FFC20E', accInk: '#1B1400', hi: '#FFE08A', mark: 'rgba(255,255,255,.16)', logo: '#FFFFFF', pill: 'rgba(255,255,255,.16)', line: 'rgba(255,255,255,.25)' },
			kalo:  { bg: [ [ 0, '#0E1116' ], [ 1, '#1D232C' ] ], ink: '#FFFFFF', sub: 'rgba(255,255,255,.7)', acc: '#FFC20E', accInk: '#1B1400', hi: '#FFC20E', mark: 'rgba(255,194,14,.22)', logo: '#FFFFFF', pill: 'rgba(255,255,255,.1)', line: 'rgba(255,255,255,.15)' },
			kagoj: { bg: [ [ 0, '#FBF7EE' ], [ 1, '#F1E9D8' ] ], ink: '#1F2A37', sub: '#5B6676', acc: '#C4161C', accInk: '#FFFFFF', hi: '#C4161C', hiBg: 'rgba(242,163,58,.28)', mark: 'rgba(196,22,28,.16)', logo: C.blue, pill: 'rgba(31,42,55,.07)', line: 'rgba(31,42,55,.14)' },
			sada:  { bg: [ [ 0, '#FFFFFF' ], [ 1, '#EEF4FB' ] ], ink: C.ink, sub: C.muted, acc: P.b, accInk: '#FFFFFF', hi: P.b, hiBg: 'rgba(255,194,14,.35)', mark: 'rgba(2,90,178,.13)', logo: P.b, pill: 'rgba(2,90,178,.08)', line: C.line, bar: P.b }
		}[ id ] || null;
		return T || crTheme( 'nil', o );
	}
	var CR_STORY = 0;
	function crBg( ctx, W, H, T, id, d ) {
		if ( CR_STORY ) { return; }
		ctx.fillStyle = cssLinear( ctx, 160, 0, 0, W, H, T.bg ); ctx.fillRect( 0, 0, W, H );
		if ( T.deco ) { crxDeco( ctx, W, H, T, d || {} ); return; }
		if ( 'kagoj' === id ) { /* faint ruled lines, like a page */
			ctx.save(); ctx.strokeStyle = 'rgba(31,42,55,.05)'; ctx.lineWidth = 2;
			for ( var y = 140; y < H; y += 64 ) { ctx.beginPath(); ctx.moveTo( 0, y ); ctx.lineTo( W, y ); ctx.stroke(); }
			ctx.restore(); rect( ctx, 0, 0, 14, H, T.acc );
		} else if ( 'sada' === id ) { rect( ctx, 0, 0, W, 12, T.bar ); }
		else { ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc( W * 0.95, H * 0.08, W * 0.34, 0, Math.PI * 2 ); ctx.fill(); ctx.restore(); }
	}
	/* "২/৭" in the top corner, and a thin progress line along the bottom */
	function crPage( ctx, W, H, T, d, onPhoto ) {
		var n = Math.max( 1, +d.n || 1 ), t = Math.max( n, +d.total || 1 );
		if ( t > 1 ) {
			var s = bnDigits( n ) + '/' + bnDigits( t );
			ctx.font = fontStr( 700, 28, 'sans' ); var w = Math.round( width( ctx, s ) ) + 44;
			rfill( ctx, W - 56 - w, 46, w, 54, 27, onPhoto ? 'rgba(0,0,0,.45)' : T.pill );
			line( ctx, s, { x: W - 56 - w / 2, top: 46, lh: 54, size: 28, weight: 700, color: onPhoto ? '#FFFFFF' : T.ink, align: 'center' } );
			rect( ctx, 0, H - 10, W, 10, T.line ); rect( ctx, 0, H - 10, Math.round( W * n / t ), 10, T.acc );
		}
	}
	function crWho( ctx, x, y, maxW, T, d, A, D ) {
		D = D || 92; var name = str( d.author ), role = str( d.author_role ), img = A.authorPhoto || null;
		if ( ! name && ! img ) { return 0; }
		var tx = x;
		if ( img || name ) { circleImage( ctx, img, x, y, D, { focus: d.author_focus, rings: [ [ 4, T.acc ] ], name: name, monoBg: T.pill, monoInk: T.ink } ); tx = x + D + 24; }
		if ( name ) { line( ctx, name, { x: tx, top: y + ( role ? D / 2 - 44 : D / 2 - 24 ), lh: 46, size: 32, min: 22, weight: 700, color: T.ink, maxW: maxW - ( tx - x ) } ); }
		if ( role ) { line( ctx, role, { x: tx, top: y + D / 2 + 4, lh: 36, size: 24, min: 17, color: T.sub, maxW: maxW - ( tx - x ) } ); }
		return D;
	}
	function crSwipe( ctx, W, y, T, d ) {
		if ( ( +d.n || 1 ) >= ( +d.total || 1 ) ) { return; }
		var col = T.swipe || T.acc, ax = W - 64, ay = y + 22;
		/* the arrow is drawn, not typed: Bengali fonts often lack the → glyph */
		ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
		ctx.beginPath(); ctx.moveTo( ax - 44, ay ); ctx.lineTo( ax, ay ); ctx.moveTo( ax - 16, ay - 14 ); ctx.lineTo( ax, ay ); ctx.lineTo( ax - 16, ay + 14 ); ctx.stroke(); ctx.restore();
		line( ctx, 'সোয়াইপ করুন', { x: ax - 62, top: y, lh: 44, size: 27, weight: 700, color: col, align: 'right' } );
	}
	function crCover( ctx, W, H, d, o, A, id ) {
		var T = crxOut( crTheme( id, o ) ), tall = H > 1150;
		crBg( ctx, W, H, T, id, d );
		var ph = A.image ? Math.round( H * ( tall ? 0.46 : 0.42 ) ) : 0;
		if ( ph ) {
			if ( ! CR_STORY ) { cover( ctx, A.image, 0, 0, W, ph, d.focus, d.zoom ); }
			shade( ctx, 0, -CR_STORY, W, ph + CR_STORY, [ [ 0, 'rgba(0,0,0,.45)' ], [ 0.4, 'rgba(0,0,0,0)' ], [ 1, 'rgba(0,0,0,.15)' ] ] );
			rect( ctx, 0, ph, W, 8, T.acc );
		} else { ctx.save(); ctx.globalAlpha = 1; ukMarks66( ctx, W - 330, tall ? 220 : 170, 120, T.mark ); ctx.restore(); }
		logo( ctx, 64, 54, 180, ph ? '#FFFFFF' : T.logo, 'left', A );
		crPage( ctx, W, H, T, d, !! ph );
		var y = ph ? ph + 52 : ( tall ? 300 : 230 );
		if ( str( d.kicker ) ) { pill( ctx, d.kicker, 64, y, { fill: T.acc, color: T.accInk, size: 30, h: 58, weight: 700 } ); y += 90; }
		var bh = H - y - ( tall ? 250 : 210 );
		var r = fit( ctx, str( d.title ) || 'শিরোনাম', { w: W - 128, h: bh, max: ph ? ( tall ? 96 : 84 ) : 104, min: 40, maxLines: ph ? 4 : 5, lh: 1.24, fam: 'serif', weight: 700 } );
		var b = drawFit( ctx, r, { x: 64, y: y, w: W - 128, h: bh, valign: ph ? 'top' : 'middle', color: T.ink } );
		var wy = Math.max( b.bottom + 36, H - ( tall ? 220 : 190 ) );
		crWho( ctx, 64, wy, W - 128 - 260, T, d, A, 96 );
		crSwipe( ctx, W, H - 92, T, d );
	}
	function crLine( ctx, W, H, d, o, A, id ) {
		if ( CRX[ id ] ) { crxLine( ctx, W, H, d, o, A, id ); return; }
		var T = crTheme( id, o ), tall = H > 1150;
		crBg( ctx, W, H, T, id, d );
		logo( ctx, 64, 54, 160, T.logo, 'left', A );
		crPage( ctx, W, H, T, d );
		var y = 128;
		var tag = [ str( d.kicker ), str( d.title ) ].filter( Boolean ).join( ' · ' );
		if ( tag ) { line( ctx, tag, { x: 64, top: y, lh: 40, size: 24, min: 18, weight: 600, color: T.sub, maxW: W - 128 } ); }
		rect( ctx, 64, y + 52, 90, 6, T.acc );
		ukMarks66( ctx, 60, y + 96, tall ? 96 : 80, T.mark );
		var top = y + ( tall ? 200 : 180 ), foot = tall ? 210 : 180, bh = H - top - foot;
		var len = unmark( str( d.text ) ).length;
		var mx = len < 70 ? 84 : len < 130 ? 72 : len < 200 ? 62 : 54;
		var r = ukFit( ctx, strKeepNl( d.text ), { w: W - 144, h: bh, max: mx, min: 30, lh: 1.36 } );
		drawFit( ctx, r, { x: 72, y: top, w: W - 144, h: bh, valign: 'middle', color: T.ink, hi: T.hi, hiBg: T.hiBg } );
		rect( ctx, 64, H - foot + 10, W - 128, 2, T.line );
		crWho( ctx, 64, H - foot + 40, W - 128 - 280, T, d, A, 84 );
		crSwipe( ctx, W, H - foot + 60, T, d );
	}
	function crEnd( ctx, W, H, d, o, A, id ) {
		var T = crxOut( crTheme( id, o ) ), tall = H > 1150;
		crBg( ctx, W, H, T, id, d );
		crPage( ctx, W, H, T, d );
		/* measure first, then centre the block between the page number and the logo */
		var cta = str( d.cta ) || 'পুরো লেখাটি পড়ুন', tr = null, D = tall ? 150 : 120, who = str( d.author );
		if ( str( d.title ) ) { tr = fit( ctx, '“' + str( d.title ) + '”', { w: W - 200, h: tall ? 260 : 200, max: 52, min: 30, maxLines: 4, lh: 1.3, fam: 'serif', weight: 600 } ); }
		var trH = tr ? tr.lines.length * tr.lineH : 0, hCta = 128, hT = tr ? trH + 50 : 0, hU = 70 + 70, hW = who ? D + 16 + 46 + ( str( d.author_role ) ? 40 : 0 ) : 0;
		var top = 130, bottom = H - 170, y = top + Math.max( 0, ( bottom - top - ( hCta + hT + hU + hW ) ) / 2 );
		line( ctx, cta, { x: W / 2, top: y, lh: 100, size: 80, min: 44, weight: 700, fam: 'serif', color: T.ink, align: 'center', maxW: W - 140 } );
		y += hCta;
		if ( tr ) { var b = drawFit( ctx, tr, { x: 100, y: y, w: W - 200, h: trH, valign: 'top', align: 'center', color: T.sub } ); y = b.bottom + 50; }
		var ut = str( d.url_text ) || watermark(), us = 32;
		ctx.font = fontStr( 700, us, 'sans' );
		while ( us > 20 && width( ctx, ut ) > W - 260 ) { us -= 2; ctx.font = fontStr( 700, us, 'sans' ); } /* a long link shrinks, then is cut */
		if ( width( ctx, ut ) > W - 260 ) { ut = ellipsize( ctx, ut, W - 260 ); }
		pill( ctx, ut, W / 2, y, { align: 'center', fill: T.acc, color: T.accInk, size: us, h: 72, weight: 700 } );
		y += hU;
		if ( who ) {
			circleImage( ctx, A.authorPhoto || null, W / 2 - D / 2, y, D, { focus: d.author_focus, rings: [ [ 5, T.acc ] ], name: who, monoBg: T.pill, monoInk: T.ink } );
			line( ctx, who, { x: W / 2, top: y + D + 16, lh: 46, size: 34, min: 22, weight: 700, color: T.ink, align: 'center', maxW: W - 160 } );
			if ( str( d.author_role ) ) { line( ctx, d.author_role, { x: W / 2, top: y + D + 62, lh: 36, size: 25, min: 17, color: T.sub, align: 'center', maxW: W - 160 } ); }
		}
		logo( ctx, W / 2, H - 120, 210, T.logo, 'center', A );
	}
	templates.carousel = { label: 'ক্যারোসেল', ad: false, photo: true, presets: ( function () { var p = {}; Object.keys( CR ).forEach( function ( k ) { p[ k ] = CR[ k ].label; } ); return p; }() ),
		fields: [ 'kind(cover|line|end)', 'n', 'total', 'kicker', 'title', 'text', 'author', 'author_role', 'author_photo', 'author_focus{x,y}', 'image', 'focus', 'zoom', 'url_text', 'cta' ],
		draw: function ( c, W, H, d, o, A ) { crLine( c, W, H, d, o, A, 'nil' ); } };
	( function () {
		XDRAW.carousel = {};
		Object.keys( CR ).forEach( function ( id ) {
			XDRAW.carousel[ id ] = function ( c, W, H, d, o, A ) {
				var k = str( d.kind ), f = 'cover' === k ? crCover : ( 'end' === k ? crEnd : crLine );
				if ( H < 1800 ) { f( c, W, H, d, o, A, id ); return; }
				/* 9:16 story/reel: the same slide inside the safe zone (Facebook/Instagram bars cover about 250 px on top and
				   300 px at the bottom); the background runs edge to edge, the cover photo reaches the top edge */
				var top = 220, ih = H - top - 280, T = crTheme( id, o );
				crBg( c, W, H, T, id, d );
				if ( 'cover' === k && A.image ) { cover( c, A.image, 0, 0, W, top + Math.round( ih * 0.46 ), d.focus, d.zoom ); }
				c.save(); c.translate( 0, top ); CR_STORY = top;
				try { f( c, W, ih, d, o, A, id ); } finally { CR_STORY = 0; c.restore(); }
			};
		} );
	}() );

	function frameUrl( key, W, H ) {
		var c = cfg(), sfx = 1080 === W && 1080 === H ? '' : '-' + W + 'x' + H;
		if ( c.frames && c.frames[ key + sfx ] ) { return c.frames[ key + sfx ]; }
		return base() + 'assets/frames/quote-' + key + sfx + '.svg';
	}

	/* ================================================================== r57 · যাচাই QR
	   A small QR in a corner of every card made from a news / উক্তি (data.qr = the post's signed /v/ link from
	   meeha_card_verify_url()). Scanning it opens the news, which then shows "যাচাইকৃত ফটোকার্ড".
	   Encoder: QR model 2, ECC level M (or L when that gives a smaller grid), byte or alphanumeric mode, versions 1–10 (after Project Nayuki's MIT
	   reference). The link stays in small letters (byte mode): a few phone cameras do not offer to open a link
	   written in capitals, so the smaller alphanumeric code is not used for it. */
	var QR = ( function () {
		/* per version 1–10: error-correction codewords per block and number of blocks, for level M and level L */
		var T = {
			M: { ecc: [ 0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26 ], blk: [ 0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5 ], fb: 0 },
			L: { ecc: [ 0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18 ], blk: [ 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4 ], fb: 1 }
		}, ECC, BLK, FB;
		var AN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
		function raw( v ) { var r = ( 16 * v + 128 ) * v + 64; if ( v >= 2 ) { var n = Math.floor( v / 7 ) + 2; r -= ( 25 * n - 10 ) * n - 55; if ( v >= 7 ) { r -= 36; } } return r; }
		function dataCw( v ) { return Math.floor( raw( v ) / 8 ) - ECC[ v ] * BLK[ v ]; }
		function mul( x, y ) { var z = 0, i; for ( i = 7; i >= 0; i-- ) { z = ( z << 1 ) ^ ( ( z >>> 7 ) * 0x11D ); z ^= ( ( y >>> i ) & 1 ) * x; } return z; }
		function rsDiv( d ) { var r = [], i, j, root = 1; for ( i = 0; i < d - 1; i++ ) { r.push( 0 ); } r.push( 1 ); for ( i = 0; i < d; i++ ) { for ( j = 0; j < r.length; j++ ) { r[ j ] = mul( r[ j ], root ); if ( j + 1 < r.length ) { r[ j ] ^= r[ j + 1 ]; } } root = mul( root, 2 ); } return r; }
		function rsRem( data, div ) { var r = div.map( function () { return 0; } ); data.forEach( function ( b ) { var f = b ^ r.shift(); r.push( 0 ); div.forEach( function ( c, i ) { r[ i ] ^= mul( c, f ); } ); } ); return r; }
		function utf8( s ) { var out = [], i, b = unescape( encodeURIComponent( s ) ); for ( i = 0; i < b.length; i++ ) { out.push( b.charCodeAt( i ) ); } return out; }
		function encode( text, level ) {
			var t = T[ level ] || T.M; ECC = t.ecc; BLK = t.blk; FB = t.fb;
			var alnum = /^[0-9A-Z $%*+\-./:]*$/.test( text ), bytes = alnum ? null : utf8( text ), n = alnum ? text.length : bytes.length, v, bits = [], i;
			var push = function ( val, len ) { for ( var k = len - 1; k >= 0; k-- ) { bits.push( ( val >>> k ) & 1 ); } };
			for ( v = 1; v <= 10; v++ ) {
				var cc = alnum ? ( v < 10 ? 9 : 11 ) : ( v < 10 ? 8 : 16 ), need = 4 + cc + ( alnum ? 11 * Math.floor( n / 2 ) + 6 * ( n % 2 ) : 8 * n );
				if ( need <= dataCw( v ) * 8 ) { break; }
			}
			if ( v > 10 ) { return null; }
			push( alnum ? 2 : 4, 4 ); push( n, alnum ? ( v < 10 ? 9 : 11 ) : ( v < 10 ? 8 : 16 ) );
			if ( alnum ) { for ( i = 0; i + 1 < n; i += 2 ) { push( AN.indexOf( text[ i ] ) * 45 + AN.indexOf( text[ i + 1 ] ), 11 ); } if ( n % 2 ) { push( AN.indexOf( text[ n - 1 ] ), 6 ); } } else { bytes.forEach( function ( b ) { push( b, 8 ); } ); }
			var cap = dataCw( v ) * 8;
			push( 0, Math.min( 4, cap - bits.length ) ); push( 0, ( 8 - bits.length % 8 ) % 8 );
			for ( i = 0xEC; bits.length < cap; i ^= 0xEC ^ 0x11 ) { push( i, 8 ); }
			var data = [];
			for ( i = 0; i < bits.length; i += 8 ) { data.push( parseInt( bits.slice( i, i + 8 ).join( '' ), 2 ) ); }
			/* blocks + error correction, interleaved */
			var nb = BLK[ v ], ec = ECC[ v ], rc = Math.floor( raw( v ) / 8 ), nShort = nb - rc % nb, sLen = Math.floor( rc / nb ), div = rsDiv( ec ), blocks = [], k = 0;
			for ( i = 0; i < nb; i++ ) {
				var dat = data.slice( k, k + sLen - ec + ( i < nShort ? 0 : 1 ) ); k += dat.length;
				var blk = dat.concat( rsRem( dat, div ) ); if ( i < nShort ) { blk.splice( sLen - ec, 0, 0 ); }
				blocks.push( blk );
			}
			var all = [];
			for ( i = 0; i < blocks[ 0 ].length; i++ ) { blocks.forEach( function ( b, j ) { if ( i !== sLen - ec || j >= nShort ) { all.push( b[ i ] ); } } ); }
			return matrix( v, all );
		}
		function matrix( v, cw ) {
			var size = v * 4 + 17, M = [], F = [], x, y, i, j;
			for ( y = 0; y < size; y++ ) { M.push( new Array( size ).fill( false ) ); F.push( new Array( size ).fill( false ) ); }
			var set = function ( x, y, d ) { M[ y ][ x ] = d; F[ y ][ x ] = true; };
			for ( i = 0; i < size; i++ ) { set( 6, i, i % 2 === 0 ); set( i, 6, i % 2 === 0 ); }
			[ [ 3, 3 ], [ size - 4, 3 ], [ 3, size - 4 ] ].forEach( function ( c ) {
				for ( var dy = -4; dy <= 4; dy++ ) { for ( var dx = -4; dx <= 4; dx++ ) { var d = Math.max( Math.abs( dx ), Math.abs( dy ) ), xx = c[ 0 ] + dx, yy = c[ 1 ] + dy; if ( xx >= 0 && xx < size && yy >= 0 && yy < size ) { set( xx, yy, 2 !== d && 4 !== d ); } } }
			} );
			if ( v > 1 ) {
				var na = Math.floor( v / 7 ) + 2, step = Math.ceil( ( v * 4 + 4 ) / ( na * 2 - 2 ) ) * 2, pos = [ 6 ], p;
				for ( p = size - 7; pos.length < na; p -= step ) { pos.splice( 1, 0, p ); }
				for ( i = 0; i < na; i++ ) { for ( j = 0; j < na; j++ ) {
					if ( ( 0 === i && 0 === j ) || ( 0 === i && j === na - 1 ) || ( i === na - 1 && 0 === j ) ) { continue; }
					for ( var ay = -2; ay <= 2; ay++ ) { for ( var ax = -2; ax <= 2; ax++ ) { set( pos[ i ] + ax, pos[ j ] + ay, 1 !== Math.max( Math.abs( ax ), Math.abs( ay ) ) ); } }
				} }
			}
			var fmt = function ( mask ) {
				var d = ( FB << 3 ) | mask, r = d, b, k; /* level bits: L = 1, M = 0 */
				for ( k = 0; k < 10; k++ ) { r = ( r << 1 ) ^ ( ( r >>> 9 ) * 0x537 ); }
				b = ( ( d << 10 ) | r ) ^ 0x5412;
				var bit = function ( k ) { return 1 === ( ( b >>> k ) & 1 ); };
				for ( k = 0; k <= 5; k++ ) { set( 8, k, bit( k ) ); }
				set( 8, 7, bit( 6 ) ); set( 8, 8, bit( 7 ) ); set( 7, 8, bit( 8 ) );
				for ( k = 9; k < 15; k++ ) { set( 14 - k, 8, bit( k ) ); }
				for ( k = 0; k < 8; k++ ) { set( size - 1 - k, 8, bit( k ) ); }
				for ( k = 8; k < 15; k++ ) { set( 8, size - 15 + k, bit( k ) ); }
				set( 8, size - 8, true );
			};
			fmt( 0 );
			if ( v >= 7 ) {
				var r = v, bits, k;
				for ( k = 0; k < 12; k++ ) { r = ( r << 1 ) ^ ( ( r >>> 11 ) * 0x1F25 ); }
				bits = ( v << 12 ) | r;
				for ( k = 0; k < 18; k++ ) { var bt = 1 === ( ( bits >>> k ) & 1 ), a = size - 11 + k % 3, c = Math.floor( k / 3 ); set( a, c, bt ); set( c, a, bt ); }
			}
			/* data, zig-zag from the bottom right */
			var n = 0;
			for ( var right = size - 1; right >= 1; right -= 2 ) {
				if ( 6 === right ) { right = 5; }
				for ( var vert = 0; vert < size; vert++ ) { for ( j = 0; j < 2; j++ ) {
					x = right - j; y = 0 === ( ( right + 1 ) & 2 ) ? size - 1 - vert : vert;
					if ( ! F[ y ][ x ] && n < cw.length * 8 ) { M[ y ][ x ] = 1 === ( ( cw[ n >>> 3 ] >>> ( 7 - ( n & 7 ) ) ) & 1 ); n++; }
				} }
			}
			var inv = function ( m, x, y ) {
				switch ( m ) {
					case 0: return ( x + y ) % 2 === 0;
					case 1: return y % 2 === 0;
					case 2: return x % 3 === 0;
					case 3: return ( x + y ) % 3 === 0;
					case 4: return ( Math.floor( x / 3 ) + Math.floor( y / 2 ) ) % 2 === 0;
					case 5: return x * y % 2 + x * y % 3 === 0;
					case 6: return ( x * y % 2 + x * y % 3 ) % 2 === 0;
					default: return ( ( x + y ) % 2 + x * y % 3 ) % 2 === 0;
				}
			};
			var mask = function ( m ) { for ( var yy = 0; yy < size; yy++ ) { for ( var xx = 0; xx < size; xx++ ) { if ( ! F[ yy ][ xx ] && inv( m, xx, yy ) ) { M[ yy ][ xx ] = ! M[ yy ][ xx ]; } } } };
			var penalty = function () {
				var s = 0, dark = 0, a, b, run, prev, row, col;
				for ( a = 0; a < size; a++ ) {
					for ( var dir = 0; dir < 2; dir++ ) {
						run = 0; prev = null; var line = [];
						for ( b = 0; b < size; b++ ) {
							var cur = dir ? M[ b ][ a ] : M[ a ][ b ]; line.push( cur ? 1 : 0 );
							if ( cur === prev ) { run++; if ( 5 === run ) { s += 3; } else if ( run > 5 ) { s++; } } else { run = 1; prev = cur; }
						}
						var str2 = '0000' + line.join( '' ) + '0000', idx = -1;
						while ( ( idx = str2.indexOf( '1011101', idx + 1 ) ) !== -1 ) { if ( '0000' === str2.substr( idx - 4, 4 ) || '0000' === str2.substr( idx + 7, 4 ) ) { s += 40; } }
					}
				}
				for ( row = 0; row < size - 1; row++ ) { for ( col = 0; col < size - 1; col++ ) { var c0 = M[ row ][ col ]; if ( c0 === M[ row ][ col + 1 ] && c0 === M[ row + 1 ][ col ] && c0 === M[ row + 1 ][ col + 1 ] ) { s += 3; } } }
				for ( row = 0; row < size; row++ ) { for ( col = 0; col < size; col++ ) { if ( M[ row ][ col ] ) { dark++; } } }
				s += ( Math.ceil( Math.abs( dark * 20 - size * size * 10 ) / ( size * size ) ) - 1 ) * 10;
				return s;
			};
			var best = 0, low = Infinity;
			for ( i = 0; i < 8; i++ ) { mask( i ); fmt( i ); var pe = penalty(); if ( pe < low ) { low = pe; best = i; } mask( i ); }
			mask( best ); fmt( best );
			return M;
		}
		return { encode: encode };
	}() );
	var QR_CACHE = {};
	function qrMatrix( url ) {
		url = String( url || '' );
		var t = url; /* kept as is: some phone scanners do not open a link written in capitals */
		if ( ! QR_CACHE[ t ] ) {
			/* level M (15 % repair), unless level L (7 %) needs a smaller grid: fewer, bigger dots scan better on a small
			   plate, and a card picture has no dirt or tears to repair */
			try { var m = QR.encode( t, 'M' ), l = QR.encode( t, 'L' ); QR_CACHE[ t ] = m && l && l.length < m.length ? l : ( m || l ); } catch ( e ) { QR_CACHE[ t ] = null; }
		}
		return QR_CACHE[ t ];
	}
	/* the plate's measures for a wanted width S (px): whole-pixel dots (sharp edges scan best), a quiet edge of at
	   least 1.5 dots, and the "স্ক্যান করে যাচাই" line under it only when the plate is big enough to read it */
	function qrMeasure( n, S ) {
		var cell = Math.max( 2, Math.floor( S / ( n + 3 ) ) ), w = Math.max( S, n * cell + 3 * cell );
		var lab = w >= 120 ? Math.round( w * 0.12 ) : 0;
		return { cell: cell, w: w, q: ( w - n * cell ) / 2, lab: lab, h: w + lab };
	}
	/* the plate: white rounded square, navy dots, "স্ক্যান করে যাচাই" under them. Returns its box. */
	function qrPlate( ctx, x, y, url, S ) {
		var M = qrMatrix( url );
		if ( ! M ) { return null; }
		var n = M.length, g = qrMeasure( n, S ), cell = g.cell, q = g.q, w = g.w, h = g.h, qs = n * cell;
		var ox = Math.round( x + q ), oy = Math.round( y + q );
		ctx.save();
		ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = Math.max( 6, w * 0.08 ); ctx.shadowOffsetY = 2;
		rfill( ctx, x, y, w, h, Math.round( Math.max( 6, w * 0.075 ) ), '#FFFFFF' );
		ctx.restore();
		ctx.save();
		ctx.fillStyle = '#0B2746';
		for ( var r = 0; r < n; r++ ) { for ( var c = 0; c < n; c++ ) { if ( M[ r ][ c ] ) { ctx.fillRect( ox + c * cell, oy + r * cell, cell, cell ); } } }
		ctx.restore();
		if ( g.lab ) { line( ctx, 'স্ক্যান করে যাচাই', { x: x + w / 2, top: oy + qs + Math.round( q * 0.15 ), lh: g.lab, size: Math.round( g.lab * 0.62 ), weight: 700, color: '#0B2746', align: 'center', maxW: w - 8 } ); }
		return [ x, y, w, h ];
	}
	/* where it goes: the right corner of the card's content area (bottom, or top when the logo sits bottom right);
	   on a 9:16 slide inside the safe zone (the apps' bars cover about 280 px at the bottom). */
	function qrCorner( ctx, W, CH, url, o ) {
		o = o || {};
		var M = qrMatrix( url );
		if ( ! M ) { return; }
		/* the size from settings (plate width on a 1080 card, 70–220; publisher › সেটিংস or the theme's ফটোকার্ড tab) */
		var S0 = Math.max( 70, Math.min( 220, +( o.size || cfg().qrSize ) || 100 ) ), S = Math.round( S0 * Math.min( W / 1080, CH < 800 ? 0.8 : 1 ) );
		var g = qrMeasure( M.length, S ), w = g.w, h = g.h, m = Math.round( 60 * W / 1080 ); /* inside the studio's 60 px safe line */
		var top = 1920 === CH ? 230 : 0, bot = 1920 === CH ? 270 : 0, x = W - m - w;
		var yB = CH - m - h - bot, yT = m + top;
		/* the free right corner: bottom first (top when the logo was put bottom right), else the one that covers the
		   least text / logo; when both are covered it slides up / down the right edge to the first free place */
		var t = ctx.getTransform ? ctx.getTransform() : { a: 1, d: 1, e: 0, f: 0 }, fa = null;
		if ( o.frame && o.frameH ) {
			try {
				var fc = doc.createElement( 'canvas' ), fw = Math.ceil( W / 4 ), fh = Math.ceil( o.frameH / 4 );
				fc.width = fw; fc.height = fh; fc.getContext( '2d' ).drawImage( o.frame, 0, 0, fw, fh );
				fa = { w: fw, h: fh, d: fc.getContext( '2d' ).getImageData( 0, 0, fw, fh ).data };
			} catch ( e ) { fa = null; /* a frame from another site cannot be read: text only */ }
		}
		var hit = function ( y ) {
			var X = x * t.a + t.e - 8, Y = y * t.d + t.f - 18, Wd = w * t.a + 16, Hd = h * t.d + 36, a = 0;
			( INK || [] ).forEach( function ( b ) { var ix = Math.min( X + Wd, b[ 0 ] + b[ 2 ] ) - Math.max( X, b[ 0 ] ), iy = Math.min( Y + Hd, b[ 1 ] + b[ 3 ] ) - Math.max( Y, b[ 1 ] ); if ( ix > 0 && iy > 0 ) { a += ix * iy; } } );
			if ( fa ) { /* a রেডিমেড frame's own tags and corners (opaque pixels of the frame picture) */
				for ( var yy = Math.max( 0, Math.floor( ( y - 10 ) / 4 ) ); yy < Math.min( fa.h, Math.ceil( ( y + h + 10 ) / 4 ) ); yy++ ) {
					for ( var xx = Math.max( 0, Math.floor( ( x - 6 ) / 4 ) ); xx < Math.min( fa.w, Math.ceil( ( x + w + 6 ) / 4 ) ); xx++ ) { if ( fa.d[ ( yy * fa.w + xx ) * 4 + 3 ] > 60 ) { a += 16; } }
				}
			}
			return a;
		};
		var order = 'tr' === o.pos || ( 'br' !== o.pos && 'br' === o.logoPos ) ? [ yT, yB ] : [ yB, yT ], y = order[ 0 ];
		if ( 'tr' !== o.pos && 'br' !== o.pos ) {
			var best = null;
			order.forEach( function ( c ) { var a = hit( c ); if ( ! best || a < best[ 1 ] ) { best = [ c, a ]; } } );
			if ( best[ 1 ] > 0 ) {
				for ( var k = 1; k * 24 < ( yB - yT ) / 2; k++ ) {
					[ yB - k * 24, yT + k * 24 ].forEach( function ( c ) { if ( best[ 1 ] > 0 ) { var a = hit( c ); if ( a < best[ 1 ] ) { best = [ c, a ]; } } } );
				}
			}
			y = best[ 0 ];
		}
		var bb = qrPlate( ctx, x, y, url, S );
		if ( bb ) { reg( ctx, 'qr', 0, bb[ 0 ], bb[ 1 ], bb[ 2 ], bb[ 3 ] ); }
	}

	/**
	 * render( type, data, opts ) → Promise<HTMLCanvasElement>
	 * opts: size ('1080x1080'|'1080x1350'|'1200x630'), preset, ad (true | {url}), frame (custom PNG url),
	 *       canvas (reuse), logo ({mode:'vector'|'image', url}).
	 *       With `frame` on দিবস/জন্মদিন/শোক/উক্তি the frame is drawn standalone (no built-in artwork); then
	 *       frameText: { ink: 'auto'|'light'|'dark', pos: 'bottom'|'middle'|'top', hide: { key: true, logo: true } }.
	 *       frameMode: 'overlay' forces the old behaviour (frame over the built-in design).
	 */
	function render( type, data, opts ) {
		type = ALIASES[ type ] || type;
		var t = templates[ type ];
		if ( ! t ) { return Promise.reject( new Error( 'অজানা কার্ডের ধরন: ' + type ) ); }
		data = data || {}; opts = opts || {};
		/* on a story the design goes on the card inside it (story() renders that card at 1080 × 1350) */
		var dz = opts.frame || '1080x1920' === opts.size ? null : decoOf( type, opts.preset || ( 'news' === type ? cfg().newsDefault : '' ) );
		if ( dz ) {
			opts = Object.assign( {}, opts, { preset: dz[ 0 ], frameMode: 'overlay', frame: base() + 'assets/frames/png/' + dz[ 1 ] + '-' + ( SIZES[ opts.size ] ? opts.size : '1080x1080' ) + '.png' } );
			if ( 'day' === type ) { data = Object.assign( {}, data, { theme: dz[ 0 ] } ); }
		}
		var sz = SIZES[ opts.size ] || SIZES[ '1080x1080' ], W = sz[ 0 ], H = sz[ 1 ];
		if ( 1920 === H && ! soloMode( type, opts ) && 'carousel' !== type ) { return story( type, data, opts ); } /* carousel has its own 9:16 layout */
		var land = 1200 === W;
		var o = { preset: opts.preset, ad: !! opts.ad && t.ad && ! land, cta: opts.cta, type: type, palette: opts.palette, hiStyle: opts.hiStyle, accent: opts.accent };
		var solo = soloMode( type, opts ); /* own frame on a full-artwork type → the frame is the whole design */
		if ( 'condolence' === type || ( 'day' === type && ! solo && DAY[ dayTheme( data, o ) ].noAd ) ) { o.ad = false; } /* dignity rule */
		if ( solo && o.ad && ! adAllowed( type, data, opts ) ) { o.ad = false; }
		/* 2.4.4: the strip may go on top, at the bottom or both (an own full-artwork frame keeps it at the bottom) */
		var adPos = solo ? 'bottom' : ( 'top' === opts.adPos || 'both' === opts.adPos ? opts.adPos : 'bottom' );
		var topAd = o.ad && 'bottom' !== adPos, botAd = o.ad && 'top' !== adPos, adTopDesc = topAd ? ( opts.adTop || opts.ad ) : null;
		var adSrc = function ( a ) { return a && 'object' === typeof a ? ( a.house ? '' : [ a.url, a.fallback ] ) : ( 'string' === typeof a ? a : '' ); };
		var lg = opts.logo || cfg().logo || {};
		var qKey = 'quote' === type ? quoteScheme( data, o ).key : '';
		var layers = Array.isArray( opts.layers ) ? opts.layers : [];
		var jobs = {
			image: loadImage( data.image_fallback ? [ data.image, data.image_fallback ] : data.image ),
			authorPhoto: false !== data.show_photo ? loadImage( data.author_photo ) : Promise.resolve( null ),
			speakerPhoto: loadImage( data.speaker_photo ),
			secondPhoto: 'quote' === type && data.second_photo ? loadImage( data.second_photo ) : Promise.resolve( null ),
			people: 'weekly' === type && Array.isArray( data.items ) ? Promise.all( data.items.slice( 0, 6 ).map( function ( it ) { return loadImage( it && it.photo ); } ) ) : Promise.resolve( [] ),
			gallery: Array.isArray( data.gallery ) && data.gallery.length ? Promise.all( data.gallery.slice( 0, 3 ).map( function ( g ) { return loadImage( g && g.image ); } ) ) : Promise.resolve( [] ),
			frameImg: loadImage( opts.frame ),
			adImg: botAd ? loadImage( adSrc( opts.ad ) ) : Promise.resolve( null ),
			adTopImg: topAd ? loadImage( adSrc( adTopDesc ) ) : Promise.resolve( null ),
			layerImgs: Promise.all( layers.map( function ( l ) { return l && 'inset' === l.t ? loadImage( l.img ) : Promise.resolve( null ); } ) ),
			logoImg: 'image' === lg.mode && lg.url ? loadImage( [ lg.url, lg.fallback ] ) : Promise.resolve( null ),
			logoLight: 'image' === lg.mode && lg.url && lg.light && lg.light.url ? loadImage( [ lg.light.url, lg.light.fallback ] ) : Promise.resolve( null ),
			quoteFrame: qKey && false !== opts.builtinFrame && ! solo && QUOTE[ o.preset || qKey ] !== undefined && ! ( NIL[ o.preset ] ) ? loadImage( frameUrl( qKey, W, H ) ) : Promise.resolve( null )
		};
		var keys = Object.keys( jobs );
		return loadFonts().then( function () {
			return Promise.all( keys.map( function ( k ) { return jobs[ k ]; } ) );
		} ).then( function ( vals ) {
			var A = {};
			keys.forEach( function ( k, i ) { A[ k ] = vals[ i ]; } );
			var cv = opts.canvas || doc.createElement( 'canvas' );
			cv.width = W; cv.height = H;
			var ctx = cv.getContext( '2d' );
			ctx.setTransform( 1, 0, 0, 1, 0, 0 ); ctx.clearRect( 0, 0, W, H );
			ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
			if ( 'fontKerning' in ctx ) { ctx.fontKerning = 'normal'; }
			var ink = '';
			if ( solo && ! A.frameImg ) {
				/* the frame did not load: fall back to the built-in design (and its dignity rule) */
				solo = false;
				if ( 'day' === type && DAY[ dayTheme( data, o ) ].noAd ) { o.ad = false; topAd = botAd = false; }
			}
			var off = topAd ? STRIP_H : 0, DH = H - ( topAd && botAd ? STRIP_H : 0 ), CH = DH - ( o.ad ? STRIP_H : 0 );
			var pos = { tl: 1, tr: 1, bl: 1, br: 1, tc: 1, bc: 1, hide: 1 }[ opts.logoPos ] ? opts.logoPos : 'auto', lsc = Math.max( 0.5, Math.min( 1.8, +opts.logoScale || 1 ) );
			REG = []; CUR = cv; MAINS = [ A.image ].concat( A.gallery || [] ).filter( Boolean );
			INK = data.qr && false !== opts.qr ? [] : null;
			var unwatch = INK ? inkWatch( ctx ) : null;
			TSC = Math.max( 0.6, Math.min( 1.5, +opts.titleScale || 1 ) );
			toneIn( toneOf( opts ) );
			LOGO = 'auto' !== pos || 1 !== lsc ? { pos: pos, scale: lsc, seen: null, style: opts.logoStyle } : null;
			BRANDP = ( 'quote' === type && !! UK[ o.preset ] ) || 'weekly' === type || 'carousel' === type;
			try {
				ctx.save();
				if ( off ) { ctx.beginPath(); ctx.rect( 0, off, W, H - off - ( botAd ? STRIP_H : 0 ) ); ctx.clip(); ctx.translate( 0, off ); }
				ctx.save();
				NO_VF = !! dz && !! A.frameImg;
				try {
					var xd = ! solo && XDRAW[ type ] && Object.prototype.hasOwnProperty.call( XDRAW[ type ], o.preset ) ? XDRAW[ type ][ o.preset ] : null;
					if ( xd ) { xd( ctx, W, DH, data, o, A ); } else if ( solo ) { ink = standalone( type, ctx, W, DH, data, o, A, opts.frameText ); } else if ( land ) { landscape( type, ctx, W, DH, data, o, A ); } else { t.draw( ctx, W, DH, data, o, A ); }
				} finally { NO_VF = false; }
				ctx.restore();
				var L = LOGO;
				if ( L && 'auto' !== L.pos && 'hide' !== L.pos && ! solo ) { logoCorner( ctx, W, CH, L, A ); }
				LOGO = null;
				photoCredit( ctx, opts.credit );
				drawLayers( ctx, W, CH, layers, A.layerImgs );
				frameBorder( ctx, W, CH, opts.border );
				if ( data.qr && false !== opts.qr ) { qrCorner( ctx, W, CH, data.qr, { pos: opts.qrPos, size: opts.qrSize, logoPos: pos, frame: A.frameImg, frameH: DH } ); } /* r57 */
				ctx.restore();
				if ( topAd ) { adStrip( ctx, W, 0, A.adTopImg, adTopDesc ); }
				if ( botAd ) { adStrip( ctx, W, H - STRIP_H, A.adImg, opts.ad ); }
				cv.__regions = REG; cv.__content = { x: 0, y: off, w: W, h: CH };
				if ( INK ) { cv.__ink = INK.slice(); }
			} finally { toneOut(); REG = null; CUR = null; MAINS = null; TSC = 1; LOGO = null; BRANDP = false; INK = null; if ( unwatch ) { unwatch(); } }
			cv.setAttribute( 'data-card-type', type );
			if ( solo ) { cv.setAttribute( 'data-frame-mode', 'standalone' ); cv.setAttribute( 'data-ink', ink ); } else { cv.removeAttribute( 'data-frame-mode' ); cv.removeAttribute( 'data-ink' ); }
			return cv;
		} );
	}

	/* স্টোরি (1080 × 1920): the 1080 × 1350 card, scaled into the middle of a blurred copy of itself; logo above and a
	   short line below stay inside the safe zone (top ~250 px, bottom ~300 px are covered by the apps' own bars).
	   A 1080 × 1920 custom frame is drawn over everything; on দিবস/জন্মদিন/শোক/উক্তি it is the whole design instead. */
	function story( type, data, opts ) {
		var lg = opts.logo || cfg().logo || {}, img = 'image' === lg.mode && lg.url;
		return Promise.all( [
			render( type, data, Object.assign( {}, opts, { size: '1080x1350', canvas: null, frame: null } ) ),
			loadImage( opts.frame ),
			img ? loadImage( [ lg.url, lg.fallback ] ) : Promise.resolve( null ),
			img && lg.light && lg.light.url ? loadImage( [ lg.light.url, lg.light.fallback ] ) : Promise.resolve( null )
		] ).then( function ( v ) {
			var card = v[ 0 ], W = 1080, H = 1920, cv = opts.canvas || doc.createElement( 'canvas' ), mourn = 'condolence' === type;
			cv.width = W; cv.height = H;
			var ctx = cv.getContext( '2d' ), A = { logoImg: v[ 2 ], logoLight: v[ 3 ] };
			ctx.setTransform( 1, 0, 0, 1, 0, 0 ); ctx.clearRect( 0, 0, W, H );
			ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
			var blur = 'filter' in ctx;
			ctx.save(); if ( blur ) { ctx.filter = 'blur(38px) saturate(1.1)'; }
			cover( ctx, card, -60, -60, W + 120, H + 120, { x: 50, y: 50 }, 1 );
			ctx.restore();
			shade( ctx, 0, 0, W, H, [ [ 0, 'rgba(6,14,26,' + ( blur ? 0.55 : 0.75 ) + ')' ], [ 0.5, 'rgba(6,14,26,' + ( blur ? 0.28 : 0.6 ) + ')' ], [ 1, 'rgba(6,14,26,' + ( blur ? 0.6 : 0.78 ) + ')' ] ] );
			var cw = 1010, ch = Math.round( cw * card.height / card.width ), cx = ( W - cw ) / 2, cy = Math.round( ( H - ch ) / 2 ) - 6;
			ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18; ctx.fillStyle = '#FFFFFF';
			rrect( ctx, cx, cy, cw, ch, 28 ); ctx.fill(); ctx.restore();
			ctx.save(); rrect( ctx, cx, cy, cw, ch, 28 ); ctx.clip(); ctx.drawImage( card, cx, cy, cw, ch ); ctx.restore();
			BRANDP = 'quote' === type && !! UK[ opts.preset ];
			try { logo( ctx, W / 2, cy - 104, 230, mourn ? '#E8E2D6' : C.white, 'center', A ); } finally { BRANDP = false; }
			var foot = undefined !== data.story_cta && null !== data.story_cta ? str( data.story_cta ) : str( cfg().storyCta );
			if ( mourn ) { foot = ''; }
			if ( foot && CTA_TYPES[ type ] ) {
				cta( ctx, foot, W / 2 - 1, cy + ch + 48, { h: 64, size: 28, fill: C.white, color: C.blue900, shadow: true, maxW: 900, center: true } );
			} else {
				line( ctx, foot || watermark(), { x: W / 2, top: cy + ch + 52, lh: 50, size: 30, weight: 600, color: 'rgba(255,255,255,.88)', align: 'center', maxW: 900 } );
			}
			if ( v[ 1 ] ) { ctx.drawImage( v[ 1 ], 0, 0, W, H ); }
			var k = cw / card.width, map = function ( r ) { return r ? { k: r.k, i: r.i, x: cx + r.x * k, y: cy + r.y * k, w: r.w * k, h: r.h * k } : null; };
			cv.__regions = ( card.__regions || [] ).map( map ); cv.__content = map( card.__content );
			cv.setAttribute( 'data-card-type', type ); cv.setAttribute( 'data-story', '1' );
			cv.removeAttribute( 'data-frame-mode' ); cv.removeAttribute( 'data-ink' );
			return cv;
		} );
	}

	function toBlob( canvas, mime, quality ) {
		mime = mime || 'image/png';
		var src = canvas;
		if ( 'image/jpeg' === mime ) {
			/* JPG has no alpha: flatten on white */
			src = doc.createElement( 'canvas' ); src.width = canvas.width; src.height = canvas.height;
			var x = src.getContext( '2d' ); x.fillStyle = '#FFFFFF'; x.fillRect( 0, 0, src.width, src.height ); x.drawImage( canvas, 0, 0 );
		}
		return new Promise( function ( resolve, reject ) {
			src.toBlob( function ( b ) { if ( b ) { resolve( b ); } else { reject( new Error( 'ছবি তৈরি করা যায়নি' ) ); } }, mime, 'image/jpeg' === mime ? ( quality || 0.9 ) : undefined );
		} );
	}
	function download( canvas, filename, mime ) {
		mime = mime || ( /\.jpe?g$/i.test( filename || '' ) ? 'image/jpeg' : 'image/png' );
		filename = filename || 'meeha-card.png';
		if ( 'image/jpeg' === mime ) { filename = filename.replace( /\.png$/i, '.jpg' ); }
		return toBlob( canvas, mime ).then( function ( blob ) {
			var url = URL.createObjectURL( blob ), a = doc.createElement( 'a' );
			a.href = url; a.download = filename; a.rel = 'noopener'; a.style.display = 'none';
			doc.body.appendChild( a ); a.click();
			setTimeout( function () { URL.revokeObjectURL( url ); a.remove(); }, 4000 );
			return blob;
		} );
	}
	/* Bengali → Latin for ASCII-safe filenames (downloads with non-ASCII names are renamed "download" by some
	   browsers/apps). Inherent vowels are dropped: মাদুরো থেকে ক্রিমিয়া → maduro-theke-krimiya. */
	var TR = ( function () {
		var m = {}, i;
		var cons = 'ক:k খ:kh গ:g ঘ:gh ঙ:ng চ:ch ছ:chh জ:j ঝ:jh ঞ:n ট:t ঠ:th ড:d ঢ:dh ণ:n ত:t থ:th দ:d ধ:dh ন:n প:p ফ:f ব:b ভ:bh ম:m য:j র:r ল:l শ:sh ষ:sh স:s হ:h ড়:r ঢ়:rh য়:y ৎ:t';
		var vow = 'অ:o আ:a ই:i ঈ:i উ:u ঊ:u ঋ:ri এ:e ঐ:oi ও:o ঔ:ou া:a ি:i ী:i ু:u ূ:u ৃ:ri ে:e ৈ:oi ো:o ৌ:ou ং:ng ঃ:h ঁ: ্: ়:';
		( cons + ' ' + vow ).split( ' ' ).forEach( function ( p ) { var kv = p.split( ':' ); m[ kv[ 0 ] ] = kv[ 1 ]; } );
		for ( i = 0; i < 10; i++ ) { m[ '০১২৩৪৫৬৭৮৯'.charAt( i ) ] = String( i ); }
		return m;
	}() );
	function translit( s ) {
		var t = String( s ).normalize( 'NFD' )
			.replace( /\u09AF\u09BC/g, 'y' ).replace( /\u09A1\u09BC/g, 'r' ).replace( /\u09A2\u09BC/g, 'rh' ).replace( /\u09CD\u09AF/g, 'y' )
			.replace( /\u09C7\u09BE/g, '\u09CB' ).replace( /\u09C7\u09D7/g, '\u09CC' );
		var isCons = function ( c ) { return c >= '\u0995' && c <= '\u09B9'; };
		var out = '', prev = ' ';
		for ( var i = 0; i < t.length; i++ ) {
			var c = t.charAt( i ), n = t.charAt( i + 1 );
			out += Object.prototype.hasOwnProperty.call( TR, c ) ? TR[ c ] : c;
			/* inherent "o" only for a word-initial consonant followed by another consonant: সকাল → sokal */
			if ( isCons( c ) && ! /[\u0980-\u09FFa-z]/.test( prev ) && ( isCons( n ) || 'y' === n ) ) { out += 'o'; }
			prev = c;
		}
		return out;
	}
	/* meeha-{type}-{YYYYMMDD}-{slug}.png */
	function filename( type, title, date, ext ) {
		var d = date ? String( date ).replace( /[^0-9০-৯]/g, '' ) : '';
		d = translit( d ).slice( 0, 8 );
		if ( 8 !== d.length ) {
			try { d = new Intl.DateTimeFormat( 'en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' } ).format( new Date() ).replace( /-/g, '' ); } catch ( e ) { d = new Date().toISOString().slice( 0, 10 ).replace( /-/g, '' ); }
		}
		var slug = translit( str( title ).toLowerCase() ).normalize( 'NFKD' ).replace( /[\u0300-\u036f]/g, '' ).replace( /[^a-z0-9]+/g, '-' ).replace( /^-+|-+$/g, '' );
		slug = slug.slice( 0, 48 ).replace( /-+$/, '' ) || 'card';
		return 'meeha-' + ( ALIASES[ type ] || type ) + '-' + d + '-' + slug + '.' + ( ext || 'png' );
	}

	/* merge PHP-provided config (payload.config); call before the first render (fonts are loaded once) */
	function configure( c ) {
		if ( ! c || 'object' !== typeof c ) { return cfg(); }
		root.MeehaCardsConfig = Object.assign( {}, cfg(), c );
		return root.MeehaCardsConfig;
	}

	/* ------------------------------------------------------------------ preview dialog (front end) */
	function copyText( text ) {
		var fallback = function () {
			var t = doc.createElement( 'textarea' ), ok = false;
			t.value = text; t.setAttribute( 'readonly', '' ); t.style.position = 'fixed'; t.style.opacity = '0';
			doc.body.appendChild( t ); t.select();
			try { ok = doc.execCommand( 'copy' ); } catch ( e ) { /* ignore */ }
			t.remove(); return ok;
		};
		if ( root.navigator.clipboard && root.navigator.clipboard.writeText ) {
			return root.navigator.clipboard.writeText( text ).then( function () { return true; }, fallback );
		}
		return Promise.resolve( fallback() );
	}
	var pv = null;
	function previewDialog() {
		if ( pv ) { return pv; }
		var d = doc.createElement( 'dialog' );
		d.className = 'm-cardpv'; d.id = 'm-cardpv'; d.setAttribute( 'aria-labelledby', 'm-cardpv-h' );
		d.innerHTML = '<div class="m-cardpv__head"><h2 class="m-cardpv__title" id="m-cardpv-h" tabindex="-1">ফটোকার্ড</h2>'
			+ '<button type="button" class="m-cardpv__x" data-pv-close aria-label="বন্ধ করুন"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>'
			+ '<div class="m-cardpv__stage" aria-busy="true"><div class="m-cardpv__loading"><span class="m-cardpv__spin" aria-hidden="true"></span>তৈরি হচ্ছে…</div><img class="m-cardpv__img" alt="" hidden></div>'
			+ '<p class="m-cardpv__status" role="status" aria-live="polite"></p>'
			+ '<div class="m-cardpv__actions">'
			+ '<button type="button" class="m-btn m-cardpv__dl" data-pv-dl disabled>ডাউনলোড</button>'
			+ '<button type="button" class="m-btn m-btn--ghost m-cardpv__btn" data-pv-copyimg disabled hidden>ছবি কপি</button>'
			+ '<button type="button" class="m-btn m-btn--ghost m-cardpv__btn" data-pv-caption hidden>ক্যাপশন কপি</button>'
			+ '<button type="button" class="m-btn m-btn--ghost m-cardpv__btn" data-pv-close>বন্ধ করুন</button>'
			+ '</div>';
		doc.body.appendChild( d );
		var q = function ( sel ) { return d.querySelector( sel ); };
		pv = { el: d, img: q( '.m-cardpv__img' ), stage: q( '.m-cardpv__stage' ), loading: q( '.m-cardpv__loading' ), status: q( '.m-cardpv__status' ),
			title: q( '.m-cardpv__title' ), dl: q( '[data-pv-dl]' ), copyImg: q( '[data-pv-copyimg]' ), caption: q( '[data-pv-caption]' ), cur: null };
		d.addEventListener( 'click', function ( e ) {
			if ( e.target === d || e.target.closest( '[data-pv-close]' ) ) { d.close(); }
		} );
		d.addEventListener( 'close', function () {
			var c = pv.cur; pv.cur = null;
			if ( c && c.url ) { setTimeout( function () { URL.revokeObjectURL( c.url ); }, 1000 ); }
			pv.img.hidden = true; pv.img.removeAttribute( 'src' );
			if ( c && c.opener && c.opener.focus ) { try { c.opener.focus( { preventScroll: true } ); } catch ( e ) { c.opener.focus(); } }
		} );
		var flash = function ( btn, text ) { var o = btn.getAttribute( 'data-label' ) || btn.textContent; btn.setAttribute( 'data-label', o ); btn.textContent = text; setTimeout( function () { btn.textContent = o; }, 1800 ); };
		pv.dl.addEventListener( 'click', function () {
			var c = pv.cur; if ( ! c || ! c.blob ) { return; }
			var a = doc.createElement( 'a' ); a.href = c.url; a.download = c.filename; a.rel = 'noopener'; a.style.display = 'none';
			doc.body.appendChild( a ); a.click(); setTimeout( function () { a.remove(); }, 1000 );
			pv.status.textContent = 'ছবি ডাউনলোড হচ্ছে।'; flash( pv.dl, 'ডাউনলোড হয়েছে' );
			if ( c.onDownload ) { try { c.onDownload(); } catch ( e ) { /* ignore */ } }
			// r50 — the page's ad script counts a download that carries an advertiser's strip.
			try { doc.dispatchEvent( new root.CustomEvent( 'meeha:card-download', { detail: { type: c.type, ad: !! c.ad } } ) ); } catch ( e ) { /* old browsers */ }
		} );
		pv.copyImg.addEventListener( 'click', function () {
			var c = pv.cur; if ( ! c || ! c.blob ) { return; }
			root.navigator.clipboard.write( [ new root.ClipboardItem( { 'image/png': c.blob } ) ] ).then( function () {
				flash( pv.copyImg, 'কপি হয়েছে' ); pv.status.textContent = 'ছবি কপি হয়েছে — যেকোনো জায়গায় পেস্ট করুন।';
			}, function () { pv.status.textContent = 'এই ব্রাউজারে ছবি কপি করা গেল না; “ডাউনলোড” ব্যবহার করুন।'; } );
		} );
		pv.caption.addEventListener( 'click', function () {
			var c = pv.cur; if ( ! c || ! c.caption ) { return; }
			copyText( c.caption ).then( function ( ok ) {
				if ( ok ) { flash( pv.caption, 'কপি হয়েছে' ); pv.status.textContent = 'ক্যাপশন কপি হয়েছে।'; } else { pv.status.textContent = 'ক্যাপশন কপি করা যায়নি।'; }
			} );
		} );
		return pv;
	}
	/**
	 * preview( payload, { opener, onDownload } ) → Promise (resolves when the preview is ready or failed).
	 * payload: { type, data, opts, filename, caption, title, config }.
	 */
	function preview( pl, po ) {
		pl = pl || {}; po = po || {};
		if ( pl.config ) { configure( pl.config ); }
		var P = previewDialog(), d = P.el;
		var cur = { type: pl.type, ad: !! ( pl.opts && pl.opts.ad ), opener: po.opener || doc.activeElement, onDownload: po.onDownload, filename: pl.filename || filename( pl.type || 'card', pl.title || ( pl.data && pl.data.title ) ), caption: str( pl.caption ) ? strKeepNl( pl.caption ) : '' };
		if ( P.cur && P.cur.url ) { URL.revokeObjectURL( P.cur.url ); }
		P.cur = cur;
		P.title.textContent = 'quote' === pl.type ? 'উক্তির ছবি' : 'ফটোকার্ড';
		P.img.hidden = true; P.img.removeAttribute( 'src' ); P.img.alt = '';
		P.loading.hidden = false; P.loading.lastChild.textContent = 'তৈরি হচ্ছে…'; P.loading.classList.remove( 'is-error' );
		P.stage.setAttribute( 'aria-busy', 'true' ); P.status.textContent = 'ছবি তৈরি হচ্ছে…';
		P.dl.disabled = true; P.copyImg.disabled = true;
		P.copyImg.hidden = ! ( root.ClipboardItem && root.navigator.clipboard && root.navigator.clipboard.write );
		P.caption.hidden = ! cur.caption;
		if ( ! d.open ) { if ( d.showModal ) { d.showModal(); } else { d.setAttribute( 'open', '' ); } }
		P.title.focus();
		var wh = SIZES[ ( pl.opts && pl.opts.size ) || '1080x1080' ] || SIZES[ '1080x1080' ];
		P.stage.style.aspectRatio = wh[ 0 ] + ' / ' + wh[ 1 ];
		return render( pl.type, pl.data || {}, pl.opts || {} ).then( function ( canvas ) {
			return toBlob( canvas, 'image/png' );
		} ).then( function ( blob ) {
			if ( P.cur !== cur ) { return; }
			cur.blob = blob; cur.url = URL.createObjectURL( blob );
			P.img.onload = function () { P.loading.hidden = true; P.img.hidden = false; P.stage.removeAttribute( 'aria-busy' ); };
			P.img.alt = 'প্রিভিউ: ' + str( pl.title || ( pl.data && ( pl.data.title || pl.data.text ) ) );
			P.img.src = cur.url;
			P.dl.disabled = false; P.copyImg.disabled = false;
			P.status.textContent = 'প্রিভিউ তৈরি হয়েছে।';
			P.dl.focus();
		} ).catch( function () {
			if ( P.cur !== cur ) { return; }
			P.loading.classList.add( 'is-error' ); P.loading.lastChild.textContent = 'দুঃখিত, ছবি তৈরি করা যায়নি। পাতাটি আবার লোড করে চেষ্টা করুন।';
			P.stage.removeAttribute( 'aria-busy' ); P.status.textContent = 'দুঃখিত, ছবি তৈরি করা যায়নি।';
		} );
	}

	root.MeehaCards = {
		version: '2.4.4',
		configure: configure,
		preview: preview,
		render: render,
		download: download,
		toBlob: toBlob,
		filename: filename,
		loadFonts: loadFonts,
		templates: templates,
		quoteFrames: QUOTE,
		sizes: { '1080x1080': [ 1080, 1080 ], '1080x1350': [ 1080, 1350 ], '1200x630': [ 1200, 630 ], '1080x1920': [ 1080, 1920 ] },
		frameUrl: frameUrl,
		/* r78: can opts.tone recolour this news design? (picture frames, the newspaper and the film strip have colours of their own) */
		canTone: function ( preset ) { return ! decoOf( 'news', preset ) && 'zkagoj' !== preset && 'zfilm' !== preset; },
		isDeco: function ( type, preset ) { return !! decoOf( ALIASES[ type ] || type, preset ); },
		bnDigits: bnDigits,
		adAllowed: adAllowed,
		isStandalone: function ( type ) { return !! SOLO_TYPES[ ALIASES[ type ] || type ]; },
		/* 2.4.4 */
		groupOf: groupOf,
		isNil: function ( preset ) { return !! NIL[ preset ]; },
		/* 2.9.3: the designs added last, per type — the studios mark them "নতুন" */
		newDesigns: ( function () { var m = {}; Object.keys( NOTUN ).forEach( function ( k ) { m[ k ] = Object.keys( NOTUN[ k ] ); } ); m.carousel = Object.keys( CRX ); return m; }() ),
		quoteDesigns: ( function () { var m = {}; Object.keys( UK ).forEach( function ( k ) { m[ k ] = Object.assign( { label: UK[ k ][ 1 ] }, UK[ k ][ 2 ] ); } ); return m; }() ),
		groupLabels: GROUP_LABELS,
		palettes: ( function () { var o = {}; Object.keys( NP ).forEach( function ( k ) { if ( 'shok' !== k ) { o[ k ] = NP[ k ].label; } } ); return o; }() ),
		houseAds: HOUSE,
		drawHouseAd: function ( key, canvas, w, h ) { var c = canvas || doc.createElement( 'canvas' ); c.width = w || 1080; c.height = h || STRIP_H; houseAd( c.getContext( '2d' ), key, 0, 0, c.width, c.height ); return c; },
		stickers: ( function () { var o = {}; Object.keys( STICKERS ).forEach( function ( k ) { o[ k ] = STICKERS[ k ][ 0 ]; } ); return o; }() ),
		marks: MARKS,
		collageNeed: function ( type, preset ) { var n = NIL[ preset ]; if ( n && 'collage' === n[ 0 ] ) { return NK_NEED[ n[ 3 ].k ] || 4; } return 'news' === ( ALIASES[ type ] || type ) && 'collage' === preset ? 4 : 0; },
		standaloneText: SOLO_TEXT,
		qrMatrix: qrMatrix,
		_fit: fit
	};
	if ( doc && doc.dispatchEvent && root.CustomEvent ) { try { doc.dispatchEvent( new CustomEvent( 'meeha:cards-ready' ) ); } catch ( e ) { /* ignore */ } }
}( window ) );
