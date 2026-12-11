<?php
/**
 * r61 — নিউজ ব্লক: graphs and infographics inside a news.
 *
 * The publisher's editor saves plain HTML (<div class="m-nb …" data-nb data-mb>), readable
 * without JavaScript. This module:
 *  - loads the `newsblocks` bundle (CSS + the small script that draws charts, plays videos and
 *    runs the before/after slider) only on singles whose body has a block;
 *  - adds FAQPage structured data for the "প্রশ্ন ও উত্তর" blocks.
 *
 * @package Meeha
 */

defined( 'ABSPATH' ) || exit;

/** Decoded data of every block of one kind in a post body. */
function meeha_nb_blocks( $content, $kind ) {
	$out = array();
	if ( false === strpos( (string) $content, 'm-nb' ) ) {
		return $out;
	}
	if ( preg_match_all( '~data-nb="' . preg_quote( $kind, '~' ) . '"[^>]*data-mb="([^"]+)"~', (string) $content, $m ) ) {
		foreach ( $m[1] as $raw ) {
			$d = json_decode( rawurldecode( html_entity_decode( $raw, ENT_QUOTES, 'UTF-8' ) ), true );
			if ( is_array( $d ) ) {
				$out[] = $d;
			}
		}
	}
	return $out;
}

add_action(
	'wp',
	function () {
		if ( ! is_singular() ) {
			return;
		}
		$p = get_queried_object();
		if ( $p instanceof WP_Post && false !== strpos( (string) $p->post_content, 'class="m-nb ' ) ) {
			meeha_enqueue_bundle( 'newsblocks' );
		}
	}
);

add_action(
	'wp_head',
	function () {
		if ( ! is_singular() ) {
			return;
		}
		$p = get_queried_object();
		if ( ! $p instanceof WP_Post ) {
			return;
		}
		$qa = array();
		foreach ( meeha_nb_blocks( $p->post_content, 'faq' ) as $d ) {
			foreach ( (array) ( $d['items'] ?? array() ) as $it ) {
				$q = trim( wp_strip_all_tags( (string) ( $it['q'] ?? '' ) ) );
				$a = trim( wp_strip_all_tags( (string) ( $it['a'] ?? '' ) ) );
				if ( '' !== $q && '' !== $a ) {
					$qa[] = array(
						'@type'          => 'Question',
						'name'           => $q,
						'acceptedAnswer' => array( '@type' => 'Answer', 'text' => $a ),
					);
				}
			}
		}
		if ( ! $qa ) {
			return;
		}
		$ld = array(
			'@context'   => 'https://schema.org',
			'@type'      => 'FAQPage',
			'inLanguage' => 'bn-BD',
			'url'        => get_permalink( $p ),
			'mainEntity' => array_slice( $qa, 0, 30 ),
		);
		echo '<script type="application/ld+json">' . wp_json_encode( $ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG ) . "</script>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	},
	30
);

/*
 * wpautop (priority 10) would wrap the text inside a block's <summary>, <li> and <figcaption> in
 * extra <p> tags. Blocks are lifted out before it and put back right after it.
 */
$GLOBALS['meeha_nb_hold'] = array();

/** Byte range [start, end) of each top-level <div class="m-nb …">…</div>. */
function meeha_nb_ranges( $html ) {
	$out = array();
	$off = 0;
	while ( false !== ( $s = strpos( $html, '<div class="m-nb ', $off ) ) ) {
		$depth = 0;
		$p     = $s;
		$end   = false;
		while ( preg_match( '~<(/?)div\b[^>]*>~i', $html, $m, PREG_OFFSET_CAPTURE, $p ) ) {
			$at = $m[0][1];
			$p  = $at + strlen( $m[0][0] );
			$depth += '/' === $m[1][0] ? -1 : 1;
			if ( 0 === $depth ) {
				$end = $p;
				break;
			}
		}
		if ( false === $end ) {
			break;
		}
		$out[] = array( $s, $end );
		$off   = $end;
	}
	return $out;
}

add_filter(
	'the_content',
	function ( $html ) {
		if ( false === strpos( (string) $html, '<div class="m-nb ' ) ) {
			return $html;
		}
		$ranges = meeha_nb_ranges( $html );
		foreach ( array_reverse( $ranges ) as $r ) {
			$i                               = count( $GLOBALS['meeha_nb_hold'] );
			$GLOBALS['meeha_nb_hold'][ $i ] = substr( $html, $r[0], $r[1] - $r[0] );
			$html                            = substr( $html, 0, $r[0] ) . "\n\n<div class=\"m-nb-hold\" data-i=\"" . $i . "\"></div>\n\n" . substr( $html, $r[1] );
		}
		return $html;
	},
	9
);
add_filter(
	'the_content',
	function ( $html ) {
		if ( empty( $GLOBALS['meeha_nb_hold'] ) || false === strpos( (string) $html, 'm-nb-hold' ) ) {
			return $html;
		}
		return preg_replace_callback(
			'~(?:<p>\s*)?<div class="m-nb-hold" data-i="(\d+)"></div>(?:\s*</p>)?~',
			function ( $m ) {
				return isset( $GLOBALS['meeha_nb_hold'][ (int) $m[1] ] ) ? $GLOBALS['meeha_nb_hold'][ (int) $m[1] ] : '';
			},
			$html
		);
	},
	11
);
