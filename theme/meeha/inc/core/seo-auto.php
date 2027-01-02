<?php
/**
 * r63 (theme 2.9.0) — small SEO fixes that run by themselves.
 *
 *  1. Tag feeds off: no tag-feed <link> in <head>, and an old /tag/{slug}/feed/ answers 301 → the tag page.
 *     Category feeds and the main /feed/ stay for readers. Since 2.9.4 robots.txt also closes every feed
 *     except the main one to crawlers (see meeha_robots_base_rules()); the redirect serves everyone else.
 *  2. Tag pages with fewer than 3 published news: noindex, follow (and out of Rank Math's sitemap).
 *     They come back on their own once the tag has 3 news.
 *  3. The post's own 1200 × 630 share picture (made in the publisher app on publish) for the no-SEO-plugin
 *     fallback; with Rank Math the plugin writes it into Rank Math's own Facebook/X image fields.
 *  4. Links with a generic text ("আরও পড়ুন", "বিস্তারিত", "এখানে") inside a news get the linked news'
 *     headline as aria-label and title, so screen readers and search engines know where they go.
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

/** Fewest published news a tag needs before its page is indexed. */
const MEEHA_TAG_MIN_POSTS = 3;

/* ---------------------------------------------------------------------------
 * 1. Tag feeds
 * ------------------------------------------------------------------------- */

add_filter( 'feed_links_extra_show_tag_feed', '__return_false' );

add_action(
	'template_redirect',
	function () {
		if ( is_feed() && is_tag() ) {
			$link = get_tag_link( get_queried_object_id() );
			if ( $link && ! is_wp_error( $link ) ) {
				wp_safe_redirect( $link, 301, 'Meeha' );
				exit;
			}
		}
	},
	0
);

/* ---------------------------------------------------------------------------
 * 2. Thin tag pages
 * ------------------------------------------------------------------------- */

/** True on a tag page whose tag has fewer than MEEHA_TAG_MIN_POSTS published news. */
function meeha_is_thin_tag() {
	if ( ! is_tag() ) {
		return false;
	}
	$t = get_queried_object();
	return $t instanceof WP_Term && (int) $t->count < MEEHA_TAG_MIN_POSTS;
}

add_filter(
	'wp_robots',
	function ( $robots ) {
		if ( meeha_is_thin_tag() ) {
			unset( $robots['index'], $robots['max-image-preview'], $robots['max-snippet'], $robots['max-video-preview'] );
			$robots['noindex'] = true;
			$robots['follow']  = true;
		}
		return $robots;
	},
	40
);

add_filter(
	'rank_math/frontend/robots',
	function ( $robots ) {
		if ( meeha_is_thin_tag() ) {
			$robots          = is_array( $robots ) ? $robots : array();
			$robots['index'] = 'noindex';
			$robots['follow'] = 'follow';
			unset( $robots['max-image-preview'], $robots['max-snippet'], $robots['max-video-preview'] );
		}
		return $robots;
	},
	40
);

// Rank Math sitemap: leave thin tags out (they are noindex, so listing them only wastes crawl).
// `rank_math/sitemap/entry` gets ($url, $type, $object); returning false drops the entry.
add_filter(
	'rank_math/sitemap/entry',
	function ( $url, $type, $object ) {
		if ( 'term' === $type && $object instanceof WP_Term && 'post_tag' === $object->taxonomy && (int) $object->count < MEEHA_TAG_MIN_POSTS ) {
			return false;
		}
		return $url;
	},
	10,
	3
);
// WordPress' own sitemap (only when no SEO plugin replaces it).
add_filter(
	'wp_sitemaps_taxonomies_query_args',
	function ( $args, $taxonomy ) {
		if ( 'post_tag' === $taxonomy ) {
			$ids = get_terms(
				array(
					'taxonomy'   => 'post_tag',
					'fields'     => 'ids',
					'hide_empty' => true,
					'number'     => 2000,
					'count'      => true,
				)
			);
			$thin = array();
			foreach ( (array) $ids as $id ) {
				$t = get_term( (int) $id, 'post_tag' );
				if ( $t && ! is_wp_error( $t ) && (int) $t->count < MEEHA_TAG_MIN_POSTS ) {
					$thin[] = (int) $id;
				}
			}
			if ( $thin ) {
				$args['exclude'] = array_merge( (array) ( $args['exclude'] ?? array() ), $thin );
			}
		}
		return $args;
	},
	10,
	2
);

/* ---------------------------------------------------------------------------
 * 3. Own share picture (no-SEO-plugin fallback in inc/core/seo.php reads this)
 * ------------------------------------------------------------------------- */

/**
 * [url, width, height] of the post's automatic share picture, or null.
 *
 * @param int $post_id Post.
 * @return array|null
 */
function meeha_share_image( $post_id ) {
	$id = (int) get_post_meta( (int) $post_id, '_meeha_share_image', true );
	if ( ! $id || ! wp_attachment_is_image( $id ) ) {
		return null;
	}
	$src = wp_get_attachment_image_src( $id, 'full' );
	return $src ? array( $src[0], (int) $src[1], (int) $src[2] ) : null;
}

/* ---------------------------------------------------------------------------
 * 4. Generic link texts inside a news
 * ------------------------------------------------------------------------- */

/** Link texts that say nothing about where they go. */
function meeha_generic_link_text( $text ) {
	$t = trim( preg_replace( '/[\s:：।\.\-–—»›→…]+/u', ' ', wp_strip_all_tags( html_entity_decode( (string) $text, ENT_QUOTES, 'UTF-8' ) ) ) );
	return (bool) preg_match( '/^(আরও পড়ুন|আরো পড়ুন|আরও পড়তে|বিস্তারিত|বিস্তারিত পড়ুন|বিস্তারিত দেখুন|এখানে|এখানে ক্লিক করুন|ক্লিক করুন|লিংক|এই লিংকে|পড়ুন|দেখুন|read more|more|click here|here|details)$/iu', $t );
}

add_filter(
	'the_content',
	function ( $html ) {
		if ( ! is_singular() || false === strpos( (string) $html, '<a ' ) ) {
			return $html;
		}
		$home    = wp_parse_url( home_url(), PHP_URL_HOST );
		$lookups = 0;
		return preg_replace_callback(
			'~<a\s([^>]*?)href=("|\')([^"\']+)\2([^>]*)>(.*?)</a>~is',
			function ( $m ) use ( $home, &$lookups ) {
				if ( stripos( $m[1] . $m[4], 'aria-label' ) !== false || ! meeha_generic_link_text( $m[5] ) ) {
					return $m[0];
				}
				$href  = html_entity_decode( $m[3], ENT_QUOTES, 'UTF-8' );
				$host  = wp_parse_url( $href, PHP_URL_HOST );
				$label = '';
				if ( ( ! $host || $host === $home ) && $lookups < 12 ) {
					++$lookups;
					$pid = url_to_postid( $href );
					if ( ! $pid && preg_match( '~/(\d{2,})/?(?:[?#].*)?$~', $href, $mm ) ) {
						$pid = (int) $mm[1];
					}
					if ( $pid && 'publish' === get_post_status( $pid ) ) {
						$label = html_entity_decode( wp_strip_all_tags( get_the_title( $pid ) ), ENT_QUOTES, 'UTF-8' );
					}
				} elseif ( $host && $host !== $home ) {
					$label = preg_replace( '/^www\./', '', (string) $host );
				}
				if ( '' === $label ) {
					return $m[0];
				}
				$text = trim( wp_strip_all_tags( $m[5] ) );
				$aria = $text . ': ' . $label;
				$add  = ' aria-label="' . esc_attr( $aria ) . '"' . ( stripos( $m[1] . $m[4], 'title=' ) === false ? ' title="' . esc_attr( $label ) . '"' : '' );
				return '<a ' . $m[1] . 'href=' . $m[2] . $m[3] . $m[2] . $m[4] . $add . '>' . $m[5] . '</a>';
			},
			$html
		);
	},
	25
);

/* ---------------------------------------------------------------------------
 * 5. One time (r63): the footer's contact row gets all three newsroom numbers and both e-mails.
 *    Only when the field is empty or still holds just one of these same numbers / addresses,
 *    so anything else typed in মিহা থিম › ফুটার is never overwritten.
 * ------------------------------------------------------------------------- */

add_action(
	'init',
	function () {
		if ( get_option( 'meeha_r63_contacts' ) ) {
			return;
		}
		update_option( 'meeha_r63_contacts', 1, false );
		$o      = get_option( 'meeha_opt_footer', array() );
		$o      = is_array( $o ) ? $o : array();
		$phones = array( '+৮৮০ ১৭১৫-৬৬৭১১৬', '+৮৮০ ১৩২৩-৭০৫৪৮৪', '+৮৮০ ১৩৫৩-৪৯৩৭৪৯' );
		$known  = array( '1715667116', '1323705484', '1353493749' );
		$digits = preg_replace( '/\D/', '', meeha_en_digits( (string) ( $o['phone'] ?? '' ) ) );
		$digits = preg_replace( '/^(?:880|0)/', '', $digits );
		$change = false;
		if ( '' === $digits || in_array( $digits, $known, true ) ) {
			$o['phone'] = implode( ', ', $phones );
			$change     = true;
		}
		$mail = strtolower( trim( (string) ( $o['email'] ?? '' ) ) );
		if ( '' === $mail || in_array( $mail, array( 'info@meeha.news', 'hello@meeha.news' ), true ) ) {
			$o['email'] = 'info@meeha.news, hello@meeha.news';
			$change     = true;
		}
		if ( $change ) {
			update_option( 'meeha_opt_footer', $o );
			unset( $GLOBALS['meeha_opt_cache']['footer'] );
		}
	},
	20
);
