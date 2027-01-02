<?php
/**
 * RSS (2.9.4).
 *
 *  1. The feeds: Bengali language code, 30 newest posts, the featured picture (Media RSS), and the news summary
 *     instead of the full text, so that other sites cannot republish a whole story from the feed.
 *  2. WebSub: a minute after a news is published, tell Google's public hub that /feed/ has changed.
 *  3. [meeha_rss]: the readers' page with the main feed and one feed per category. The page "আরএসএস ফিড"
 *     (/rss-feeds/) is created once by the migration; /rss/ itself is a WordPress feed address.
 *
 * robots.txt opens only the main feed to crawlers — see meeha_robots_base_rules().
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

/** Posts in each feed (WordPress' own default, 10, can lose news on a busy day). */
const MEEHA_RSS_ITEMS = 30;

/** Google's public WebSub hub. */
const MEEHA_RSS_HUB = 'https://pubsubhubbub.appspot.com/';

/* ---------------------------------------------------------------------------
 * 1. Feed content
 * ------------------------------------------------------------------------- */

add_filter(
	'bloginfo_rss',
	function ( $value, $show = '' ) {
		return 'language' === $show ? 'bn-BD' : $value;
	},
	20,
	2
);

add_action(
	'pre_get_posts',
	function ( $q ) {
		if ( $q->is_main_query() && $q->is_feed() && ! $q->is_comment_feed() && ! $q->is_singular() ) {
			$q->set( 'posts_per_rss', MEEHA_RSS_ITEMS );
		}
	}
);

// Summary only: no <content:encoded>.
add_filter(
	'option_rss_use_excerpt',
	function ( $v ) {
		return is_feed() ? 1 : $v;
	}
);

/**
 * The feed's description: সারাংশ, else the excerpt, else the first 30 words.
 *
 * @param string $text Default excerpt.
 * @return string
 */
function meeha_rss_description( $text ) {
	$post = get_post();
	if ( ! $post instanceof WP_Post || 'post' !== $post->post_type || post_password_required( $post ) ) {
		return $text;
	}
	$sum = trim( wp_strip_all_tags( (string) meeha_get_summary( $post->ID ) ) );
	return esc_html( '' !== $sum ? $sum : meeha_seo_plain( $post ) );
}
add_filter( 'the_excerpt_rss', 'meeha_rss_description', 5 );

// The comment links in each item lead crawlers to one feed per post (<wfw:commentRss>): leave them out.
add_filter(
	'comments_open',
	function ( $open ) {
		return is_feed() && ! is_singular() ? false : $open;
	},
	99
);
add_filter(
	'get_comments_number',
	function ( $n ) {
		return is_feed() && ! is_singular() ? 0 : $n;
	},
	99
);

add_action(
	'rss2_ns',
	function () {
		echo 'xmlns:media="http://search.yahoo.com/mrss/"' . "\n";
	}
);

add_action(
	'rss2_item',
	function () {
		$post = get_post();
		if ( ! $post instanceof WP_Post || post_password_required( $post ) ) {
			return;
		}
		$id  = (int) get_post_thumbnail_id( $post );
		$src = $id ? wp_get_attachment_image_src( $id, 'large' ) : false;
		if ( ! $src ) {
			return;
		}
		printf(
			"\t\t<media:content url=\"%s\" medium=\"image\"><media:title type=\"plain\">%s</media:title></media:content>\n",
			esc_url( $src[0] ),
			esc_html( wp_strip_all_tags( get_the_title( $post ) ) )
		);
	}
);

/* ---------------------------------------------------------------------------
 * 2. WebSub
 * ------------------------------------------------------------------------- */

add_action(
	'rss2_head',
	function () {
		// Only the main feed is announced to the hub.
		if ( ! is_archive() && ! is_search() && ! is_singular() && ! is_comment_feed() ) {
			echo "\t" . '<atom:link rel="hub" href="' . esc_url( MEEHA_RSS_HUB ) . '" />' . "\n";
		}
	}
);

add_action(
	'transition_post_status',
	function ( $new, $old, $post ) {
		if ( 'publish' !== $new || 'publish' === $old || 'post' !== $post->post_type || ! get_option( 'blog_public' ) ) {
			return;
		}
		// One ping for everything published within the same minute.
		if ( ! wp_next_scheduled( 'meeha_rss_ping' ) ) {
			wp_schedule_single_event( time() + MINUTE_IN_SECONDS, 'meeha_rss_ping' );
		}
	},
	20,
	3
);

/**
 * Clear the cached feed, then tell the hub it has changed.
 */
function meeha_rss_ping() {
	$feed = get_feed_link( 'rss2' );
	do_action( 'litespeed_purge_url', $feed );
	wp_remote_post(
		MEEHA_RSS_HUB,
		array(
			'timeout' => 10,
			'body'    => array(
				'hub.mode' => 'publish',
				'hub.url'  => $feed,
			),
		)
	);
}
add_action( 'meeha_rss_ping', 'meeha_rss_ping' );

/* ---------------------------------------------------------------------------
 * 3. The readers' page
 * ------------------------------------------------------------------------- */

/**
 * One row: name, address, copy button.
 *
 * @param string $name Name.
 * @param string $url  Feed.
 * @return string
 */
function meeha_rss_row( $name, $url ) {
	return '<li class="m-rss__row"><b>' . esc_html( $name ) . '</b><a href="' . esc_url( $url ) . '">' . esc_html( rawurldecode( $url ) ) . '</a>'
		. '<button type="button" data-rss="' . esc_url( $url ) . '" aria-label="' . esc_attr( $name . ' ফিডের লিংক কপি করুন' ) . '">কপি</button></li>';
}

/**
 * [meeha_rss]
 *
 * @return string
 */
function meeha_rss_shortcode() {
	$rows = '';
	$cats = get_categories(
		array(
			'hide_empty' => true,
			'parent'     => 0,
			'orderby'    => 'count',
			'order'      => 'DESC',
		)
	);
	foreach ( $cats as $c ) {
		if ( 'uncategorized' === $c->slug ) {
			continue;
		}
		$rows .= meeha_rss_row( $c->name, get_category_feed_link( $c->term_id ) );
	}
	$css = '.m-prose .m-rss__list{list-style:none;padding:0;margin:1em 0}.m-prose .m-rss__row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;align-items:center;margin:0;padding:12px 0;border-bottom:1px solid var(--m-line)}'
		. '.m-rss__row b{color:var(--m-ink)}.m-rss__row a{grid-row:2;min-width:0;overflow-wrap:anywhere;font-size:var(--m-fs-sm)}'
		. '.m-rss__row button{grid-row:1/3;grid-column:2;min-width:64px;min-height:44px;padding:0 14px;border:1px solid var(--m-blue);border-radius:var(--m-r-sm);background:none;color:var(--m-blue);font:inherit;font-size:var(--m-fs-sm);cursor:pointer}';
	$js  = 'document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-rss]");if(!b)return;var u=b.getAttribute("data-rss");'
		. 'function ok(){b.textContent="কপি হয়েছে";setTimeout(function(){b.textContent="কপি"},2000)}function no(){window.prompt("লিংকটি কপি করুন",u)}'
		. 'if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(ok,no)}else{no()}});';
	return '<style>' . $css . '</style><div class="m-rss">'
		. '<p>আরএসএস দিয়ে মিহা নিউজের নতুন খবর নিজের পছন্দের অ্যাপে পাবেন, ওয়েবসাইটে বারবার আসতে হবে না। নিচের একটি লিংক কপি করে Feedly বা Inoreader-এর মতো যেকোনো আরএসএস অ্যাপে যোগ করুন।</p>'
		. '<h2>সব খবর</h2><ul class="m-rss__list">' . meeha_rss_row( 'মিহা নিউজ', get_feed_link( 'rss2' ) ) . '</ul>'
		. ( $rows ? '<h2>বিভাগ অনুযায়ী</h2><ul class="m-rss__list">' . $rows . '</ul>' : '' )
		. '<h2>ব্যবহারের নিয়ম</h2><p>ফিডে শিরোনাম, সারাংশ, ছবি ও মূল খবরের লিংক থাকে। ব্যক্তিগতভাবে পড়ার জন্য এটি সবার জন্য খোলা। অন্য ওয়েবসাইটে দেখালে মিহা নিউজের নাম ও মূল খবরের লিংক রাখতে হবে।</p>'
		. '</div><script>' . $js . '</script>';
}
add_shortcode( 'meeha_rss', 'meeha_rss_shortcode' );

/**
 * Content of the page the migration creates.
 *
 * @return string
 */
function meeha_rss_page_html() {
	return '[meeha_rss]';
}
