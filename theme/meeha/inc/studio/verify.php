<?php
/**
 * r57 — যাচাই QR on photocards, and the card caption.
 *
 * Every card made from a news (or an উক্তি) carries a small QR in its corner (cards.js draws it from
 * data.qr). The QR holds a short signed link:
 *
 *   https://meeha.news/v/{post id in base 36}{6-character signature}   (r57.1; the first r57 links had id-sig7)
 *
 * The signature is an HMAC of the post id with a key only this site has (option `meeha_card_qr_key`), so
 * a link for another id cannot be made up. Opening it:
 *  - right code, published post → straight to the post (utm_source=photocard&utm_medium=qr), with a
 *    short-lived cookie that makes the post page show "যাচাইকৃত ফটোকার্ড";
 *  - right code, post no longer public → a page saying the card is Meeha's but the news is not available;
 *  - wrong code → a warning page: the card may not be from Meeha News.
 *
 * The badge is drawn by a few lines of script on the post page (works behind the page cache: the
 * cookie is set by the uncached /v/ response and read in the browser).
 *
 * Caption (Hafiz, r57): "ক্যাপশন কপি" gives the title and hashtags only; the hashtags come from the
 * post's সারাংশ (words the summary shares with the title / tags first).
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

/** The signing key (made once). */
function meeha_card_qr_key() {
	$k = (string) get_option( 'meeha_card_qr_key', '' );
	if ( strlen( $k ) < 32 ) {
		$k = wp_generate_password( 48, true, true );
		update_option( 'meeha_card_qr_key', $k, false );
	}
	return $k;
}

/**
 * Signature part of a post's code, base 36: 6 characters (r57.1), or 7 in the first r57 links.
 *
 * @param int $post_id Post.
 * @param int $len     6 | 7.
 * @return string
 */
function meeha_card_qr_sig( $post_id, $len = 6 ) {
	$h = hash_hmac( 'sha256', 'meeha-card|' . (int) $post_id, meeha_card_qr_key() );
	return 7 === (int) $len
		? str_pad( base_convert( substr( $h, 0, 9 ), 16, 36 ), 7, '0', STR_PAD_LEFT )
		: str_pad( base_convert( substr( $h, 0, 7 ), 16, 36 ), 6, '0', STR_PAD_LEFT ); // 28 bits
}

/**
 * The code in the QR link of a post: id in base 36 followed by the 6-character signature, no separator
 * (r57.1 — one character less keeps the link at 32 characters for ids up to 1.6 million, the smallest QR grid).
 *
 * @param int $post_id Post.
 * @return string
 */
function meeha_card_verify_code( $post_id ) {
	$post_id = (int) $post_id;
	return $post_id > 0 ? base_convert( (string) $post_id, 10, 36 ) . meeha_card_qr_sig( $post_id ) : '';
}

/**
 * The QR link of a post ('' for none).
 *
 * @param WP_Post|int $post Post.
 * @return string
 */
function meeha_card_verify_url( $post ) {
	$post = get_post( $post );
	if ( ! $post || ! in_array( $post->post_type, array( 'post', 'meeha_photocard' ), true ) ) {
		return '';
	}
	return home_url( '/v/' . meeha_card_verify_code( $post->ID ) );
}

/**
 * Post id of a code, or 0 when the signature is wrong.
 *
 * @param string $code Code.
 * @return int
 */
function meeha_card_verify_parse( $code ) {
	$code = strtolower( (string) $code );
	if ( preg_match( '/^([0-9a-z]{1,8})-([0-9a-z]{7})$/', $code, $m ) ) { // the first r57 links (id-sig7)
		$id = (int) base_convert( $m[1], 36, 10 );
		return $id > 0 && hash_equals( meeha_card_qr_sig( $id, 7 ), $m[2] ) ? $id : 0;
	}
	if ( preg_match( '/^([0-9a-z]{1,8})([0-9a-z]{6})$/', $code, $m ) ) {
		$id = (int) base_convert( $m[1], 36, 10 );
		return $id > 0 && hash_equals( meeha_card_qr_sig( $id ), $m[2] ) ? $id : 0;
	}
	return 0;
}

add_action(
	'init',
	function () {
		add_rewrite_rule( '^[vV]/([0-9A-Za-z]{7,14}|[0-9A-Za-z]{1,8}-[0-9A-Za-z]{7})/?$', 'index.php?meeha_qr=$matches[1]', 'top' );
		if ( get_option( 'meeha_qr_rewrite_v' ) !== '3' ) {
			update_option( 'meeha_qr_rewrite_v', '3', false );
			update_option( 'meeha_flush_rewrites', 1, false ); // flushed on the next init (inc/core/migrate.php).
		}
	}
);
add_filter(
	'query_vars',
	function ( $v ) {
		$v[] = 'meeha_qr';
		return $v;
	}
);

/** /v/{code}: check, then go to the post (or explain why not). Never cached. */
add_action(
	'template_redirect',
	function () {
		$code = (string) get_query_var( 'meeha_qr' );
		if ( '' === $code ) {
			return;
		}
		nocache_headers();
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		do_action( 'litespeed_control_set_nocache', 'meeha card qr' );
		header( 'X-Robots-Tag: noindex, nofollow' );
		$id   = meeha_card_verify_parse( $code );
		$post = $id ? get_post( $id ) : null;
		if ( $post && 'publish' === $post->post_status && empty( $post->post_password ) && is_post_type_viewable( $post->post_type ) ) {
			// the post page reads this to show "যাচাইকৃত ফটোকার্ড" (10 minutes, this site only)
			setcookie(
				'meeha_qr',
				(string) $post->ID,
				array(
					'expires'  => time() + 600,
					'path'     => COOKIEPATH ? COOKIEPATH : '/',
					'secure'   => is_ssl(),
					'httponly' => false,
					'samesite' => 'Lax',
				)
			);
			wp_safe_redirect( add_query_arg( array( 'utm_source' => 'photocard', 'utm_medium' => 'qr' ), get_permalink( $post ) ), 302 );
			exit;
		}
		meeha_card_verify_page( $id ? 'gone' : 'bad' );
		exit;
	},
	1
);

/**
 * The page for a QR that does not lead to a news.
 *
 * @param string $why 'bad' (not Meeha's) | 'gone' (Meeha's, but the news is not public).
 */
function meeha_card_verify_page( $why ) {
	status_header( 'bad' === $why ? 404 : 410 );
	add_filter(
		'wp_robots',
		function ( $r ) {
			$r['noindex'] = true;
			return $r;
		}
	);
	add_filter(
		'document_title_parts',
		function ( $t ) use ( $why ) {
			$t['title'] = 'bad' === $why ? 'QR কোড যাচাই করা যায়নি' : 'সংবাদটি পাওয়া যাচ্ছে না';
			return $t;
		}
	);
	meeha_enqueue_bundle( '404' );
	get_header();
	$bad = 'bad' === $why;
	?>
	<main id="main" class="m-page m-qrcheck">
		<div class="m-container m-container--narrow">
			<header class="m-page__head">
				<p class="m-qrcheck__icon m-qrcheck__icon--<?php echo esc_attr( $why ); ?>" aria-hidden="true"><?php echo $bad ? '!' : '✓'; ?></p>
				<h1 class="m-page__title"><?php echo $bad ? 'এই QR কোডটি যাচাই করা যায়নি' : 'কার্ডটি মিহা নিউজের, তবে সংবাদটি এখন পাওয়া যাচ্ছে না'; ?></h1>
				<p class="m-page__lede">
					<?php
					echo $bad
						? 'যে ফটোকার্ডের QR কোডটি স্ক্যান করেছেন, সেটি মিহা নিউজের তৈরি নাও হতে পারে। কার্ডে লেখা খবরটি বিশ্বাস করার আগে মিহা নিউজের ওয়েবসাইটে খুঁজে মিলিয়ে নিন। মিহা নিউজের আসল ফটোকার্ডের QR স্ক্যান করলে সরাসরি সংবাদটি খোলে, সঙ্গে "যাচাইকৃত ফটোকার্ড" লেখা থাকে।'
						: 'সংবাদটি হয়তো সরিয়ে নেওয়া বা হালনাগাদের জন্য সাময়িকভাবে বন্ধ রাখা হয়েছে। সর্বশেষ খবর দেখতে প্রথম পাতায় যান।';
					?>
				</p>
			</header>
			<p><a class="m-btn" href="<?php echo esc_url( home_url( '/' ) ); ?>">মিহা নিউজের প্রথম পাতা</a></p>
		</div>
	</main>
	<style>.m-qrcheck__icon{display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;margin:0 0 12px;border-radius:50%;font:700 34px/1 sans-serif;color:#fff}.m-qrcheck__icon--bad{background:#CC2A1F}.m-qrcheck__icon--gone{background:#8A6100}</style>
	<?php
	get_footer();
}

/** The "যাচাইকৃত ফটোকার্ড" badge on a post opened from a card's QR. */
add_action(
	'wp_footer',
	function () {
		if ( ! is_singular( array( 'post', 'meeha_photocard' ) ) ) {
			return;
		}
		$id   = (int) get_queried_object_id();
		$date = function_exists( 'meeha_bengali_date' ) ? wp_strip_all_tags( (string) meeha_bengali_date( get_post( $id ) ) ) : get_the_date( '', $id );
		$cfg  = wp_json_encode(
			array(
				'id'   => $id,
				'date' => $date,
			),
			JSON_UNESCAPED_UNICODE
		);
		?>
<script>(function(c){var m=document.cookie.match(/(?:^|;\s*)meeha_qr=(\d+)/);if(!m||+m[1]!==c.id)return;document.cookie='meeha_qr=;Max-Age=0;path=/';
var s=document.createElement('style');s.textContent='.m-qrbadge{display:flex;gap:12px;align-items:flex-start;margin:0 0 16px;padding:12px 14px;border:1px solid #BFE3CC;border-radius:12px;background:#EEF8F1;color:#1C3B28;font-size:15px;line-height:1.6;animation:m-qrb .4s ease-out both}.m-qrbadge__i{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:#1E7B45;color:#fff}.m-qrbadge b{display:block;color:#145A32;font-size:16px}.m-qrbadge button{margin-left:auto;flex:none;border:0;background:none;color:#1C3B28;font-size:22px;line-height:1;cursor:pointer;padding:0 4px}@keyframes m-qrb{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}@media (prefers-color-scheme:dark){.m-qrbadge{background:#10261A;border-color:#24563A;color:#CDEBD8}.m-qrbadge b{color:#8FE0B0}.m-qrbadge button{color:#CDEBD8}}';document.head.appendChild(s);
var b=document.createElement('div');b.className='m-qrbadge';b.setAttribute('role','status');
b.innerHTML='<span class="m-qrbadge__i" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg></span><span><b>যাচাইকৃত ফটোকার্ড</b>আপনি যে ফটোকার্ডের QR কোড স্ক্যান করেছেন, সেটি মিহা নিউজের এই সংবাদ থেকেই তৈরি। প্রকাশ: '+c.date.replace(/[<>&]/g,'')+'। কার্ডের লেখা এই সংবাদের সঙ্গে মিলিয়ে নিন।</span><button type="button" aria-label="বন্ধ করুন">×</button>';
b.querySelector('button').onclick=function(){b.remove();};
var h=document.querySelector('main h1')||document.querySelector('h1');if(h&&h.parentNode){h.parentNode.insertBefore(b,h);}else{(document.querySelector('main')||document.body).prepend(b);}
})(<?php echo $cfg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- json ?>);</script>
		<?php
	},
	50
);

// ---------------------------------------------------------------------------
// caption: title + hashtags from the সারাংশ
// ---------------------------------------------------------------------------

/** Bengali words that never make a hashtag. */
function meeha_card_tag_stopwords() {
	static $s = null;
	if ( null === $s ) {
		$s = array_flip(
			preg_split(
				'/\s+/u',
				'এবং ও এ এই সেই যে যা যার যাদের যিনি যারা তার তাঁর তাদের তাঁদের তিনি তারা তাঁরা আমি আমরা আমাদের আপনি আপনার করে করা করেন করেছে করেছেন করবে করবেন করার করতে হয় হয়েছে হয়েছেন হবে হচ্ছে হলো হল হলে হওয়া থেকে জন্য নিয়ে দিয়ে দিয়েছে দিয়েছেন পর পরে আগে মধ্যে ভেতরে বলে বলেন বলেছেন জানান জানিয়েছেন জানা গেছে গেছে এক একটি একজন দুই তিন না নয় নেই কিন্তু তবে আর বা অথবা সঙ্গে সাথে কাছে মতো মত ছিল ছিলেন আছে আছেন রয়েছে রয়েছেন শুরু প্রায় অনেক সব সকল কোনো কোন কেউ কিছু এখন এখনো আজ গতকাল আগামী বিষয়ে বিষয় ওই ওপর উপর পর্যন্ত ধরে বিভিন্ন এমন তেমন কেন কী কি যখন তখন এবার এদিকে অন্য অন্যদিকে প্রতি এরই মধ্যেই সম্পর্কে নিজের নিজ সময় দিন বছর মাস হাজার লাখ কোটি টাকা জন সামনে পেছনে পাশে মাঝে নিচে ওপরে বাইরে ঘটনা ঘটনায় ঘটনার পরিস্থিতি সংবাদ খবর জানান দাবি এলাকা এলাকায় স্থানীয় স্থানীয়রা সূত্র'
			)
		);
	}
	return $s;
}

/**
 * Up to $max hashtags (without #) from a post's সারাংশ.
 *
 * @param WP_Post|int $post Post.
 * @param int         $max  Count.
 * @return string[]
 */
function meeha_card_hashtags( $post, $max = 5 ) {
	$post = get_post( $post );
	if ( ! $post ) {
		return array();
	}
	$summary = function_exists( 'meeha_get_summary' ) ? (string) meeha_get_summary( $post->ID ) : (string) get_post_meta( $post->ID, '_meeha_summary', true );
	$summary = trim( html_entity_decode( wp_strip_all_tags( $summary ), ENT_QUOTES, 'UTF-8' ) );
	$title   = html_entity_decode( wp_strip_all_tags( get_the_title( $post ) ), ENT_QUOTES, 'UTF-8' );
	if ( '' === $summary ) {
		$summary = $title; // no summary yet: the title's own words
	}
	$tags  = array();
	$terms = get_the_terms( $post, 'post_tag' );
	if ( $terms && ! is_wp_error( $terms ) ) {
		foreach ( $terms as $t ) {
			$tags[] = html_entity_decode( $t->name, ENT_QUOTES, 'UTF-8' );
		}
	}
	$out  = array();
	$seen = array();
	$add  = function ( $w ) use ( &$out, &$seen ) {
		$w = preg_replace( '/[^\p{L}\p{M}\p{N}_]+/u', '', str_replace( array( ' ', '-' ), '_', trim( $w ) ) );
		$k = mb_strtolower( $w );
		if ( mb_strlen( $w ) < 2 || isset( $seen[ $k ] ) || preg_match( '/^[\p{N}০-৯_]+$/u', $w ) ) {
			return;
		}
		$seen[ $k ] = true;
		$out[]      = $w;
	};
	// 1. the post's tags that the summary talks about
	foreach ( $tags as $t ) {
		if ( '' !== $t && false !== mb_stripos( $summary, $t ) ) {
			$add( $t );
		}
	}
	// 2. the summary's own words: shared with the title first, then the longer / repeated ones
	$stop  = meeha_card_tag_stopwords();
	$words = preg_split( '/[^\p{L}\p{M}]+/u', $summary, -1, PREG_SPLIT_NO_EMPTY );
	$known = array_flip( preg_split( '/[^\p{L}\p{M}]+/u', $summary . ' ' . $title . ' ' . implode( ' ', $tags ), -1, PREG_SPLIT_NO_EMPTY ) );
	$score = array();
	$first = array();
	foreach ( $words as $i => $w ) {
		$base = meeha_card_tag_stem( $w, $known );
		// verbs (হারিয়েছে, করছেন, বাড়ানো, নেওয়ার …) never make a tag
		if ( mb_strlen( $base ) < 3 || isset( $stop[ $base ] ) || isset( $stop[ $w ] ) || preg_match( '/(?:েছে|েছেন|েছিল|েছিলেন|চ্ছে|চ্ছেন|ছেন|বেন|লেন|তেন|ানো|ানোর|নোর|ওয়ার|ওয়ার|ওয়া|ওয়া|ছিল)$/u', $w ) ) {
			continue;
		}
		if ( ! isset( $score[ $base ] ) ) {
			$score[ $base ] = 0;
			$first[ $base ] = $i;
		}
		$pts = 1 + min( 3, mb_strlen( $base ) / 4 );
		if ( $base === $w && preg_match( '/(?:ে|কে|তে|য়|য়)$/u', $w ) && ! isset( $known[ $w ] ) ) {
			$pts *= 0.35; // still carries a case ending we could not cut safely (রোমাঞ্চে, উন্নয়নে): only when nothing better
		}
		$score[ $base ] += $pts;
		if ( preg_match( '/(?:^|[^\p{L}\p{M}])' . preg_quote( $base, '/' ) . '/u', $title ) ) {
			$score[ $base ] += 4; // the title says it too
		}
	}
	uksort(
		$score,
		function ( $a, $b ) use ( $score, $first ) {
			return $score[ $b ] <=> $score[ $a ] ?: $first[ $a ] <=> $first[ $b ];
		}
	);
	foreach ( array_keys( $score ) as $w ) {
		if ( count( $out ) >= $max ) {
			break;
		}
		foreach ( $out as $o ) { // দক্ষতা and দক্ষ, বাংলাদেশ and বাংলা: one is enough
			$o = str_replace( '_', ' ', $o );
			if ( 0 === mb_strpos( $o, $w ) || 0 === mb_strpos( $w, $o ) || false !== mb_strpos( $o, ' ' . $w ) ) {
				continue 2;
			}
		}
		$add( $w );
	}
	return array_slice( $out, 0, $max );
}

/**
 * A word without its case ending (দেশের → দেশ, শিক্ষার্থীদের → শিক্ষার্থী, ঢাকার → ঢাকা when "ঢাকা" is
 * also written somewhere). Endings that are also plain letters of a word (র, য়, ে, টি …: সরকার, বিষয়,
 * মেয়ে, পার্টি) are only cut when the shorter word itself appears in the title / summary / tags.
 *
 * @param string $w     Word.
 * @param array  $known Words (as keys) seen in the title, summary and tags.
 * @return string
 */
function meeha_card_tag_stem( $w, $known = array() ) {
	$sure = array( 'গুলোর', 'গুলো', 'গুলি', 'দেরকে', 'দের', 'ের' );
	$soft = array( 'টির', 'টি', 'টা', 'কে', 'তে', 'রা', 'র', "\u{09DF}", "\u{09AF}\u{09BC}", 'ে' );
	foreach ( array_merge( $sure, $soft ) as $suf ) {
		$n = mb_strlen( $suf );
		if ( mb_strlen( $w ) - $n < 2 || mb_substr( $w, -$n ) !== $suf ) {
			continue;
		}
		$base = mb_substr( $w, 0, -$n );
		$bl   = mb_strlen( $base );
		// objective / locative endings on a long enough word (জিম্বাবুয়েকে, অফিসে, উন্নয়নে); not after য় (মেয়ে, দিয়ে)
		$long = ( in_array( $suf, array( 'কে', 'তে' ), true ) && $bl >= 3 ) || ( 'ে' === $suf && $bl >= 4 && ! preg_match( '/(?:\x{09DF}|\x{09AF}\x{09BC}|[\x{09BE}-\x{09CC}])$/u', $base ) );
		if ( in_array( $suf, $sure, true ) || $long || isset( $known[ $base ] ) ) {
			return $base;
		}
	}
	return $w;
}

/**
 * "ক্যাপশন কপি": the title, then the hashtags.
 *
 * @param WP_Post|int $post Post.
 * @return string
 */
function meeha_card_caption( $post ) {
	$post = get_post( $post );
	if ( ! $post ) {
		return '';
	}
	$title = html_entity_decode( wp_strip_all_tags( get_the_title( $post ) ), ENT_QUOTES, 'UTF-8' );
	$tags  = meeha_card_hashtags( $post );
	return $tags ? $title . "\n\n#" . implode( ' #', $tags ) : $title;
}
