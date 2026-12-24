<?php
/**
 * r65 — Google buttons at the end of every post (settings tab "গুগল বাটন").
 *
 * 1. "Add to favorites" (Google Search, formerly "Preferred Sources"): favourite sources show up more often in the
 *    reader's Top Stories. Two modes: `link` = our own pill to Google's deeplink; `js` = Google's own button
 *    (publisher.js), with our pill shown until — and unless — Google's button has actually been drawn.
 *    Docs: https://developers.google.com/search/docs/appearance/preferred-sources
 * 2. Google News follow: a separate feature inside Google News. meeha.news has no publication page there yet, so the
 *    default URL is a Google News search for the site; the URL is a setting for the day the page exists.
 *
 * Only on single `post` views.
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

define( 'MEEHA_GFAV_URL', 'https://www.google.com/preferences/favorites?q=meeha.news' );
define( 'MEEHA_GNEWS_URL', 'https://news.google.com/search?q=site:meeha.news&hl=bn&gl=BD&ceid=BD:bn' );
define( 'MEEHA_GFAV_JS', 'https://news.google.com/swg/js/v1/publisher.js' );

meeha_register_settings_tab(
	'google',
	array(
		'title'  => 'গুগল বাটন',
		'order'  => 26,
		'cap'    => 'design',
		'desc'   => 'প্রতিটি পোস্টের লেখা শেষ হলে দুটি বাটন। গুগল ফেভারিট আর গুগল নিউজ ফলো এক জিনিস নয়: প্রথমটি গুগল সার্চের "শীর্ষ খবর"-এ মিহাকে বেশি দেখায়, দ্বিতীয়টি গুগল নিউজ অ্যাপ ও সাইটের জন্য। বদলানোর পর LiteSpeed ক্যাশ মুছুন।',
		'fields' => array(
			array( 'key' => 'enabled', 'type' => 'checkbox', 'label' => 'পোস্টের শেষে গুগল বাটন দেখান', 'default' => 1, 'desc' => 'বন্ধ করলে নিচের দুটি বাটনই চলে যাবে।' ),
			array( 'type' => 'heading', 'label' => 'গুগল ফেভারিট (গুগল সার্চ)' ),
			array( 'key' => 'fav_on', 'type' => 'checkbox', 'label' => 'ফেভারিট বাটন দেখান', 'default' => 1 ),
			array( 'key' => 'fav_label', 'type' => 'text', 'label' => 'বাটনের লেখা', 'default' => 'মিহা নিউজকে গুগল ফেভারিটে যুক্ত করুন', 'desc' => 'গুগল এই সুবিধার নাম "Preferred Sources" থেকে বদলে "Favorites" করেছে, তাই "পছন্দ" নয়, "ফেভারিট" লেখা।' ),
			array( 'key' => 'fav_url', 'type' => 'url', 'label' => 'বাটনের লিংক', 'default' => MEEHA_GFAV_URL, 'desc' => 'খালি রাখলে ডিফল্ট লিংক বসবে।' ),
			array(
				'key'     => 'fav_mode',
				'type'    => 'radio',
				'label'   => 'বাটনের ধরন',
				'default' => 'link',
				'options' => array(
					'link' => 'মিহার নিজের নকশার লিংক বাটন (বাইরের স্ক্রিপ্ট নেই)',
					'js'   => 'গুগলের অফিশিয়াল বাটন (গুগলের স্ক্রিপ্ট লোড হয়)',
				),
				'desc'    => 'অফিশিয়াল বাটনের চেহারা ও লেখা গুগল ঠিক করে। কোনো কারণে সেটি না এলে মিহার নিজের বাটনটিই দেখাবে।',
			),
			array( 'type' => 'heading', 'label' => 'গুগল নিউজ' ),
			array( 'key' => 'news_on', 'type' => 'checkbox', 'label' => 'গুগল নিউজ বাটন দেখান', 'default' => 1 ),
			array( 'key' => 'news_label', 'type' => 'text', 'label' => 'বাটনের লেখা', 'default' => 'গুগল নিউজে মিহা নিউজ ফলো করুন' ),
			array( 'key' => 'news_url', 'type' => 'url', 'label' => 'বাটনের লিংক', 'default' => MEEHA_GNEWS_URL, 'desc' => 'গুগল নিউজে মিহার নিজস্ব পাতা এখনো নেই, তাই আপাতত মিহার খবরের সার্চ পাতার লিংক। নিজস্ব পাতা হলে সেই লিংক এখানে বসান। খালি রাখলে ডিফল্ট লিংক বসবে।' ),
		),
	)
);

/**
 * A text/URL setting; an emptied field falls back to its default.
 *
 * @param string $key Key.
 * @return string
 */
function meeha_google_opt( $key ) {
	$v = trim( (string) meeha_opt( 'google', $key, '' ) );
	if ( '' === $v ) {
		$def = meeha_settings_defaults( 'google' );
		$v   = isset( $def[ $key ] ) ? (string) $def[ $key ] : '';
	}
	return $v;
}

/**
 * Which buttons show on this request.
 *
 * @return array fav, news, js (bool each).
 */
function meeha_google_state() {
	$on  = is_singular( 'post' ) && ! is_feed() && ! is_embed() && meeha_opt( 'google', 'enabled', 1 );
	$fav = $on && meeha_opt( 'google', 'fav_on', 1 );
	return array(
		'fav'  => $fav,
		'news' => $on && meeha_opt( 'google', 'news_on', 1 ),
		'js'   => $fav && 'js' === meeha_opt( 'google', 'fav_mode', 'link' ),
	);
}

/**
 * One pill link.
 *
 * @param string $url   URL.
 * @param string $icon  SVG markup (trusted).
 * @param string $label Text.
 * @return string
 */
function meeha_google_pill( $url, $icon, $label ) {
	return '<a class="m-gbtn" href="' . esc_url( $url ) . '" target="_blank" rel="noopener nofollow">' . $icon . '<span>' . esc_html( $label ) . '</span></a>';
}

/**
 * Print the buttons (called by the single templates after the article text).
 */
function meeha_google_buttons() {
	$s = meeha_google_state();
	if ( ! $s['fav'] && ! $s['news'] ) {
		return;
	}
	$g    = '<svg class="m-gbtn__i" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
	$news = '<svg class="m-gbtn__i" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false"><path fill="#34A853" d="M12 4h24a2 2 0 0 1 2 2v10H10V6a2 2 0 0 1 2-2z"/><path fill="#FBBC05" d="M4.6 14.9 33 7.3a2 2 0 0 1 2.4 1.4L39 22 6 27 3.2 17.3a2 2 0 0 1 1.4-2.4z"/><path fill="#EA4335" d="m43.4 14.9-28.4-7.6a2 2 0 0 0-2.4 1.4L9 22l33 5 2.8-9.7a2 2 0 0 0-1.4-2.4z"/><path fill="#4285F4" d="M6 18h36a2 2 0 0 1 2 2v22a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V20a2 2 0 0 1 2-2z"/><path fill="#fff" d="M26 25h12v3H26zm0 5h12v3H26zm0 5h12v3H26zM17 29.6v3.2h4.4A4.7 4.7 0 1 1 20 28l2.3-2.3A8 8 0 1 0 25 31.5q0-1-.2-1.9z"/></svg>';

	echo '<div class="m-gbtns" role="group" aria-label="গুগলে মিহা নিউজ">';
	if ( $s['fav'] ) {
		$pill = meeha_google_pill( meeha_google_opt( 'fav_url' ), $g, meeha_google_opt( 'fav_label' ) );
		if ( $s['js'] ) {
			echo '<div class="m-gfav"><div google-favorites-btn data-lang="bn" data-label="source" data-theme="light"></div>';
			// Runs before Google's async script can draw: match the site's dark mode, then swap our pill out once
			// Google's button really takes up space (works for light and shadow DOM alike).
			echo "<script data-no-optimize=\"1\" data-no-defer=\"1\">(function(w){var b=w.firstElementChild,t=document.documentElement.getAttribute('data-theme');if(t==='dark'||(t!=='light'&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches))b.setAttribute('data-theme','dark');if(window.ResizeObserver)new ResizeObserver(function(){w.classList.toggle('is-official',b.offsetHeight>20)}).observe(b)})(document.currentScript.parentNode)</script>";
			echo $pill . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in meeha_google_pill().
		} else {
			echo $pill; // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in meeha_google_pill().
		}
	}
	if ( $s['news'] ) {
		echo meeha_google_pill( meeha_google_opt( 'news_url' ), $news, meeha_google_opt( 'news_label' ) ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in meeha_google_pill().
	}
	echo '</div>';
}

/* Google's script: async, in <head>, only where its button is on the page. */
add_action(
	'wp_enqueue_scripts',
	function () {
		$s = meeha_google_state();
		if ( $s['js'] ) {
			wp_enqueue_script( 'meeha-google-favorites', MEEHA_GFAV_JS, array(), null, array( 'strategy' => 'async', 'in_footer' => false ) ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- Google's URL.
		}
	}
);

/* Keep LiteSpeed Cache from combining, deferring or delaying it. */
add_filter(
	'script_loader_tag',
	function ( $tag, $handle ) {
		return 'meeha-google-favorites' === $handle ? str_replace( '<script ', '<script data-no-optimize="1" data-no-defer="1" ', $tag ) : $tag;
	},
	10,
	2
);
foreach ( array( 'litespeed_optimize_js_excludes', 'litespeed_optm_js_defer_exc', 'litespeed_optm_gm_js_exc' ) as $meeha_ls_filter ) {
	add_filter(
		$meeha_ls_filter,
		function ( $list ) {
			if ( is_array( $list ) ) {
				$list[] = 'news.google.com/swg/js';
			}
			return $list;
		}
	);
}
unset( $meeha_ls_filter );
