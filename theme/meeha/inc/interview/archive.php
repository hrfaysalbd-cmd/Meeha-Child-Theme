<?php
/**
 * সাক্ষাৎকার পাতা (r64) — the site's own place for interviews.
 *
 *  - /interviews/            every published interview: a featured one on top (a live one now, else a sticky
 *                            post, else the newest), filter chips (সব / অনলাইন / লাইভ / লিখিত), cards with the
 *                            guest's and the journalist's photos, the topic, the date and the first answer.
 *                            ?type=form|live|text, ?pg=2 …
 *  - /interviews/{id}/       one interview in full, on a page designed only for it (id = the interview's
 *                            session id, the same number the editor's "সাক্ষাৎকার" tool inserts).
 *  - Inside a news the interview now shows only the first questions and answers with "পুরো সাক্ষাৎকার
 *    পড়ুন" (bootstrap.php, meeha_interview_render). [meeha_interview id="…" full="1"] keeps it whole.
 *
 * The page is a normal WordPress page (slug `interviews`, content [meeha_interviews], made once) so it can be
 * renamed, put in a menu, or moved; the detail route follows the page's path.
 *
 * What counts as an interview (kept in post meta, so the list is one fast query):
 *  - a published post that embeds a public r56 interview (`_meeha_iv` = session id, one row each), and
 *  - a published post in the literature category "সাক্ষাৎকার" (slug `interview`), shown as "লিখিত", and
 *  - a published Meeha video (meeha_video) in a "সাক্ষাৎকার" category or with "সাক্ষাৎকার" in its title or
 *    tags, shown as "ভিডিও".
 * `_meeha_ivk` = form | live | text | video. Filled on every save and once for older posts (meeha_iv_backfill).
 * Only interviews inside a PUBLISHED post are listed or get a detail page (a draft's interview stays hidden;
 * the desk can still open the link while logged in).
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

const MEEHA_IV_PAGE_SLUG = 'interviews';
const MEEHA_IV_PER_PAGE  = 12;

/* ------------------------------------------------------------------ the page */

/** Make the page once (never overwritten, never re-made after the desk deletes it). */
function meeha_iv_hub_ensure() {
	if ( function_exists( 'meeha_reader_ensure_page' ) ) {
		$id = meeha_reader_ensure_page( MEEHA_IV_PAGE_SLUG, 'সাক্ষাৎকার', '[meeha_interviews]' );
		if ( $id ) {
			update_option( 'meeha_iv_hub', (int) $id, true );
		}
	}
	update_option( 'meeha_iv_hub_v', '1', true );
}
add_action( 'meeha_migrated', 'meeha_iv_hub_ensure' );
add_action(
	'init',
	function () {
		if ( '1' !== get_option( 'meeha_iv_hub_v' ) ) {
			add_action( 'wp_loaded', 'meeha_iv_hub_ensure' );
		}
	}
);

/**
 * The page that holds [meeha_interviews] (0 when there is none).
 *
 * @return int
 */
function meeha_iv_hub_id() {
	static $id = null;
	if ( null !== $id ) {
		return $id;
	}
	$id = (int) get_option( 'meeha_iv_hub' );
	$p  = $id ? get_post( $id ) : null;
	if ( ! $p || 'page' !== $p->post_type || 'publish' !== $p->post_status || ! has_shortcode( (string) $p->post_content, 'meeha_interviews' ) ) {
		$p  = get_page_by_path( MEEHA_IV_PAGE_SLUG );
		$id = ( $p instanceof WP_Post && 'publish' === $p->post_status ) ? (int) $p->ID : 0;
		if ( $id ) {
			update_option( 'meeha_iv_hub', $id, true );
		}
	}
	return $id;
}

/**
 * The list page's address.
 *
 * @param array $args Query args (type, pg).
 * @return string
 */
function meeha_iv_hub_url( $args = array() ) {
	$hub = meeha_iv_hub_id();
	$url = $hub ? get_permalink( $hub ) : home_url( '/' . MEEHA_IV_PAGE_SLUG . '/' );
	$args = array_filter( $args );
	return $args ? add_query_arg( $args, $url ) : $url;
}

/**
 * One interview's own page.
 *
 * @param int $sid Session id.
 * @return string
 */
function meeha_iv_url( $sid ) {
	$sid = (int) $sid;
	$hub = meeha_iv_hub_id();
	if ( ! $hub ) {
		return home_url( '/' . MEEHA_IV_PAGE_SLUG . '/' . $sid . '/' );
	}
	$base = get_permalink( $hub );
	if ( get_option( 'permalink_structure' ) && false === strpos( $base, '?' ) ) {
		return trailingslashit( $base ) . $sid . '/';
	}
	return add_query_arg( 'meeha_iv', $sid, $base );
}

add_filter(
	'query_vars',
	function ( $v ) {
		$v[] = 'meeha_iv';
		return $v;
	}
);

/** /{page path}/{id}/ → the page with meeha_iv={id}. */
function meeha_iv_rewrites() {
	$hub  = meeha_iv_hub_id();
	$path = $hub ? trim( (string) get_page_uri( $hub ), '/' ) : '';
	if ( '' !== $path ) {
		add_rewrite_rule( '^' . preg_quote( $path, '#' ) . '/([0-9]+)(?:-[^/]*)?/?$', 'index.php?page_id=' . $hub . '&meeha_iv=$matches[1]', 'top' );
	}
	if ( get_option( 'meeha_iv_rw_path' ) !== $path ) {
		update_option( 'meeha_iv_rw_path', $path, true );
		update_option( 'meeha_flush_rewrites', 1, false ); // flushed on the next init (inc/core/migrate.php)
	}
}
add_action( 'init', 'meeha_iv_rewrites', 20 );
add_action(
	'save_post_page',
	function ( $post_id ) {
		if ( (int) $post_id === (int) get_option( 'meeha_iv_hub' ) ) {
			delete_option( 'meeha_iv_rw_path' );
		}
	}
);

/**
 * Is this request the list page or an interview's page?
 *
 * @return bool
 */
function meeha_iv_is_hub() {
	$hub = meeha_iv_hub_id();
	return $hub && is_page( $hub );
}

/**
 * The interview opened on this request (0 on the list page).
 *
 * @return int
 */
function meeha_iv_current() {
	return meeha_iv_is_hub() ? absint( get_query_var( 'meeha_iv' ) ) : 0;
}

/* ------------------------------------------------------------------ the index (post meta) */

/**
 * Session ids embedded in a post's content (editor embed and the bare shortcode, Bengali digits too).
 *
 * @param string $content Content.
 * @return int[]
 */
function meeha_iv_ids_in( $content ) {
	$content = (string) $content;
	if ( false === strpos( $content, 'm-iv-embed' ) && false === strpos( $content, 'meeha_interview' ) ) {
		return array();
	}
	$ids = array();
	if ( preg_match_all( '/data-iv=["\']([0-9]+)["\']/', $content, $m ) ) {
		$ids = array_merge( $ids, $m[1] );
	}
	if ( preg_match_all( '/\[meeha_interview\s+[^\]]*id=["\']?([0-9০-৯]+)/u', $content, $m ) ) {
		foreach ( $m[1] as $v ) {
			$ids[] = function_exists( 'meeha_en_digits' ) ? meeha_en_digits( $v ) : $v;
		}
	}
	return array_values( array_unique( array_filter( array_map( 'intval', $ids ) ) ) );
}

/**
 * Kind of an r56 session: form | live ('' when unknown).
 *
 * @param int $sid Session id.
 * @return string
 */
function meeha_iv_session_kind( $sid ) {
	if ( ! class_exists( 'NROS_Interviews' ) || ! method_exists( 'NROS_Interviews', 't' ) ) {
		return '';
	}
	global $wpdb;
	$k = $wpdb->get_var( $wpdb->prepare( 'SELECT kind FROM ' . NROS_Interviews::t( 'sessions' ) . ' WHERE id = %d', (int) $sid ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared,WordPress.DB.DirectDatabaseQuery
	return in_array( $k, array( 'form', 'live' ), true ) ? $k : '';
}

/**
 * Is this post in the literature category "সাক্ষাৎকার" (a written interview)?
 *
 * @param WP_Post|int $post Post.
 * @return bool
 */
function meeha_iv_is_text_interview( $post ) {
	return function_exists( 'meeha_in_category_tree' ) && meeha_in_category_tree( $post, array( 'interview' ) );
}

/** Post types that can hold an interview. */
function meeha_iv_post_types() {
	return post_type_exists( 'meeha_video' ) ? array( 'post', 'meeha_video' ) : array( 'post' );
}

/**
 * Is this Meeha video an interview? A category or tag named/slugged সাক্ষাৎকার / interview, or the word in
 * the title.
 *
 * @param WP_Post $post Video.
 * @return bool
 */
function meeha_iv_is_video_interview( $post ) {
	if ( ! $post || 'meeha_video' !== $post->post_type ) {
		return false;
	}
	$hay = array( (string) $post->post_title );
	foreach ( array( 'category', 'post_tag' ) as $tax ) {
		if ( ! is_object_in_taxonomy( $post->post_type, $tax ) ) {
			continue;
		}
		$terms = get_the_terms( $post, $tax );
		foreach ( is_array( $terms ) ? $terms : array() as $t ) {
			$hay[] = $t->name . ' ' . $t->slug;
		}
	}
	$hay = implode( ' ', $hay );
	return (bool) preg_match( '/সাক্ষাৎকার|সাক্ষাতকার|interview|sakkhatkar/iu', $hay );
}

/**
 * Refresh one post's interview meta.
 *
 * @param int $post_id Post.
 */
function meeha_iv_index_post( $post_id ) {
	$post = get_post( $post_id );
	if ( ! $post || ! in_array( $post->post_type, meeha_iv_post_types(), true ) || wp_is_post_revision( $post ) || wp_is_post_autosave( $post ) ) {
		return;
	}
	if ( 'meeha_video' === $post->post_type ) {
		$was = get_post_meta( $post->ID, '_meeha_ivk', true );
		if ( meeha_iv_is_video_interview( $post ) ) {
			update_post_meta( $post->ID, '_meeha_ivk', 'video' );
		} else {
			delete_post_meta( $post->ID, '_meeha_ivk' );
		}
		if ( $was || meeha_iv_is_video_interview( $post ) ) {
			delete_transient( 'meeha_iv_counts' );
			do_action( 'litespeed_purge_url', meeha_iv_hub_url() );
		}
		return;
	}
	$ids = meeha_iv_ids_in( $post->post_content );
	$old = array_map( 'intval', (array) get_post_meta( $post->ID, '_meeha_iv' ) );
	sort( $old );
	$new = $ids;
	sort( $new );
	if ( $old !== $new ) {
		delete_post_meta( $post->ID, '_meeha_iv' );
		foreach ( $ids as $sid ) {
			add_post_meta( $post->ID, '_meeha_iv', $sid );
		}
	}
	$kind = '';
	foreach ( $ids as $sid ) {
		$kind = meeha_iv_session_kind( $sid );
		if ( $kind ) {
			break;
		}
	}
	if ( ! $kind && meeha_iv_is_text_interview( $post ) ) {
		$kind = 'text';
	}
	if ( $kind ) {
		update_post_meta( $post->ID, '_meeha_ivk', $kind );
	} else {
		delete_post_meta( $post->ID, '_meeha_ivk' );
	}
	if ( $kind || $old ) {
		wp_cache_delete( 'counts', 'meeha_iv' );
		delete_transient( 'meeha_iv_counts' );
		if ( 'publish' === $post->post_status ) {
			do_action( 'litespeed_purge_url', meeha_iv_hub_url() );
			foreach ( $ids as $sid ) {
				do_action( 'litespeed_purge_url', meeha_iv_url( $sid ) );
			}
		}
	}
}
add_action(
	'save_post_post',
	function ( $post_id ) {
		meeha_iv_index_post( $post_id );
	},
	30
);
add_action(
	'save_post_meeha_video',
	function ( $post_id ) {
		meeha_iv_index_post( $post_id );
	},
	30
);
add_action(
	'set_object_terms',
	function ( $object_id ) {
		if ( 'meeha_video' === get_post_type( $object_id ) ) {
			meeha_iv_index_post( $object_id );
		}
	}
);
add_action(
	'transition_post_status',
	function ( $new, $old, $post ) {
		if ( $new !== $old && in_array( $post->post_type, meeha_iv_post_types(), true ) && ( 'publish' === $new || 'publish' === $old ) && get_post_meta( $post->ID, '_meeha_ivk', true ) ) {
			delete_transient( 'meeha_iv_counts' );
			do_action( 'litespeed_purge_url', meeha_iv_hub_url() );
		}
	},
	10,
	3
);

/**
 * One-time: index the posts made before r64 (embeds and the literature interviews).
 */
function meeha_iv_backfill() {
	if ( '2' === get_option( 'meeha_iv_index_v' ) ) {
		return;
	}
	update_option( 'meeha_iv_index_v', '2', true );
	global $wpdb;
	$ids = $wpdb->get_col( "SELECT ID FROM {$wpdb->posts} WHERE post_type = 'post' AND post_status IN ('publish','draft','pending','future','private') AND ( post_content LIKE '%m-iv-embed%' OR post_content LIKE '%[meeha\\_interview %' ) LIMIT 2000" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$t   = get_category_by_slug( 'interview' );
	if ( $t ) {
		$cats = array_merge( array( (int) $t->term_id ), array_map( 'intval', get_term_children( $t->term_id, 'category' ) ) );
		$ids  = array_merge(
			$ids,
			get_posts(
				array(
					'post_type'      => 'post',
					'post_status'    => 'any',
					'category__in'   => $cats,
					'posts_per_page' => 2000,
					'fields'         => 'ids',
					'no_found_rows'  => true,
				)
			)
		);
	}
	if ( post_type_exists( 'meeha_video' ) ) {
		$ids = array_merge( $ids, get_posts( array( 'post_type' => 'meeha_video', 'post_status' => 'any', 'posts_per_page' => 3000, 'fields' => 'ids', 'no_found_rows' => true ) ) );
	}
	foreach ( array_unique( array_map( 'intval', $ids ) ) as $id ) {
		meeha_iv_index_post( $id );
	}
}
add_action( 'wp_loaded', 'meeha_iv_backfill', 20 ); // after the video post type is registered

/* ------------------------------------------------------------------ reading the list */

/**
 * The kinds, in the order the page shows them, with their names.
 *
 * @return array kind => [label, short label, icon, section intro]
 */
function meeha_iv_kinds() {
	return array(
		'video' => array( 'ভিডিও সাক্ষাৎকার', 'ভিডিও', 'play', 'ক্যামেরার সামনে মুখোমুখি' ),
		'live'  => array( 'লাইভ সাক্ষাৎকার', 'লাইভ', 'mic', 'সরাসরি প্রশ্ন, সরাসরি উত্তর' ),
		'form'  => array( 'প্রশ্নোত্তর সাক্ষাৎকার', 'প্রশ্নোত্তর', 'chat', 'আগে থেকে প্রশ্ন পাঠিয়ে নেওয়া, অতিথির নিজের লেখা উত্তর' ),
		'text'  => array( 'লিখিত সাক্ষাৎকার', 'লিখিত', 'q', 'সাহিত্য, সংস্কৃতি ও ভাবনার আলাপ' ),
	);
}

/** @return string[] */
function meeha_iv_types() {
	return array_keys( meeha_iv_kinds() );
}

/**
 * Published interview posts.
 *
 * @param array $args type, page, per, exclude.
 * @return WP_Query
 */
function meeha_iv_query( $args = array() ) {
	$args = wp_parse_args( $args, array( 'type' => '', 'page' => 1, 'per' => MEEHA_IV_PER_PAGE, 'exclude' => array() ) );
	$meta = array(
		'key'     => '_meeha_ivk',
		'compare' => 'EXISTS',
	);
	if ( in_array( $args['type'], meeha_iv_types(), true ) ) {
		$meta = array(
			'key'   => '_meeha_ivk',
			'value' => $args['type'],
		);
	}
	return new WP_Query(
		array(
			'post_type'           => meeha_iv_post_types(),
			'post_status'         => 'publish',
			'has_password'        => false,
			'meta_query'          => array( $meta ), // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
			'posts_per_page'      => max( 1, (int) $args['per'] ),
			'paged'               => max( 1, (int) $args['page'] ),
			'post__not_in'        => array_map( 'intval', (array) $args['exclude'] ),
			'ignore_sticky_posts' => true,
			'orderby'             => 'date',
			'order'               => 'DESC',
		)
	);
}

/**
 * How many per kind ('' = all), cached 10 minutes.
 *
 * @return array
 */
function meeha_iv_counts() {
	$c = get_transient( 'meeha_iv_counts' );
	if ( is_array( $c ) ) {
		return $c;
	}
	global $wpdb;
	$rows = $wpdb->get_results( "SELECT m.meta_value AS k, COUNT(DISTINCT p.ID) AS n FROM {$wpdb->posts} p JOIN {$wpdb->postmeta} m ON m.post_id = p.ID AND m.meta_key = '_meeha_ivk' WHERE p.post_type IN ('post','meeha_video') AND p.post_status = 'publish' AND p.post_password = '' GROUP BY m.meta_value", ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$c    = array( '' => 0, 'video' => 0, 'live' => 0, 'form' => 0, 'text' => 0 );
	foreach ( (array) $rows as $r ) {
		if ( isset( $c[ $r['k'] ] ) ) {
			$c[ $r['k'] ] = (int) $r['n'];
			$c['']       += (int) $r['n'];
		}
	}
	set_transient( 'meeha_iv_counts', $c, 10 * MINUTE_IN_SECONDS );
	return $c;
}

/**
 * The published post that carries an interview (0 = none).
 *
 * @param int $sid Session id.
 * @return int
 */
function meeha_iv_post_of( $sid ) {
	$ids = get_posts(
		array(
			'post_type'      => 'post',
			'post_status'    => 'publish',
			'meta_key'       => '_meeha_iv', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
			'meta_value'     => (string) (int) $sid, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
			'posts_per_page' => 1,
			'orderby'        => 'date',
			'order'          => 'ASC',
			'fields'         => 'ids',
			'no_found_rows'  => true,
		)
	);
	return $ids ? (int) $ids[0] : 0;
}

/**
 * Short plain text.
 *
 * @param string $s     Text.
 * @param int    $words Words.
 * @return string
 */
function meeha_iv_trim( $s, $words ) {
	return wp_trim_words( wp_strip_all_tags( (string) $s ), $words, '…' );
}

/**
 * Everything a card needs, for one interview post (null when there is nothing public to show).
 *
 * @param WP_Post|int $post Post.
 * @return array|null
 */
function meeha_iv_card_data( $post ) {
	$post = get_post( $post );
	if ( ! $post ) {
		return null;
	}
	$hit = wp_cache_get( 'card_' . $post->ID, 'meeha_iv' );
	if ( is_array( $hit ) ) {
		return $hit;
	}
	$kind  = (string) get_post_meta( $post->ID, '_meeha_ivk', true );
	$thumb = get_post_thumbnail_id( $post );
	$out   = null;
	if ( 'text' !== $kind && class_exists( 'NROS_Interviews' ) ) {
		foreach ( array_map( 'intval', (array) get_post_meta( $post->ID, '_meeha_iv' ) ) as $sid ) {
			$d = NROS_Interviews::public_payload( $sid );
			if ( ! $d ) {
				continue;
			}
			$q   = 0;
			$fq  = '';
			$fa  = '';
			$pic = 0;
			foreach ( $d['items'] as $it ) {
				if ( 'host' === $it['role'] && 'photos' !== $it['kind'] ) {
					++$q;
					if ( '' === $fq ) {
						$fq = $it['text'];
					}
				} elseif ( 'guest' === $it['role'] && '' === $fa && '' !== trim( (string) $it['text'] ) && 'photos' !== $it['kind'] ) {
					$fa = $it['text'];
				}
				$pic += empty( $it['photos'] ) ? 0 : count( $it['photos'] );
			}
			$out = array(
				'post'       => (int) $post->ID,
				'sid'        => (int) $d['id'],
				'kind'       => $d['kind'],
				'live'       => (bool) $d['live'],
				'url'        => meeha_iv_url( $d['id'] ),
				'news_url'   => get_permalink( $post ),
				'title'      => get_the_title( $post ),
				'topic'      => (string) $d['title'],
				'guest'      => $d['guest']['name'],
				'role'       => $d['guest']['role'],
				'guest_pic'  => ! empty( $d['guest']['photo']['url'] ) ? $d['guest']['photo']['url'] : '',
				'host'       => $d['host']['name'],
				'host_role'  => $d['host']['role'],
				'host_pic'   => (string) $d['host']['photo'],
				'date'       => get_post_time( 'c', true, $post ),
				'date_bn'    => function_exists( 'meeha_bengali_date' ) ? meeha_bengali_date( $post, false ) : get_the_date( '', $post ),
				'questions'  => $q,
				'photos'     => $pic,
				'first_q'    => meeha_iv_trim( $fq, 24 ),
				'first_a'    => meeha_iv_trim( $fa, 34 ),
				'intro'      => meeha_iv_trim( $d['intro'], 40 ),
				'thumb'      => (int) $thumb,
			);
			break;
		}
	}
	if ( ! $out && 'meeha_video' === $post->post_type ) {
		$yt  = function_exists( 'meeha_home_youtube_id' ) ? meeha_home_youtube_id( (string) get_post_meta( $post->ID, '_meeha_video_url', true ) ) : '';
		$img = $thumb ? (string) wp_get_attachment_image_url( $thumb, 'large' ) : ( $yt ? 'https://i.ytimg.com/vi/' . $yt . '/hqdefault.jpg' : '' );
		$sec = (int) get_post_meta( $post->ID, '_meeha_video_duration', true );
		$lit = function_exists( 'meeha_lit_field' );
		$out = array(
			'post'      => (int) $post->ID,
			'sid'       => 0,
			'kind'      => 'video',
			'live'      => false,
			'url'       => get_permalink( $post ),
			'news_url'  => get_permalink( $post ),
			'title'     => get_the_title( $post ),
			'topic'     => '',
			'guest'     => $lit ? meeha_lit_field( $post, 'interviewee' ) : '',
			'role'      => $lit ? meeha_lit_field( $post, 'designation' ) : '',
			'guest_pic' => '',
			'host'      => get_the_author_meta( 'display_name', $post->post_author ),
			'host_role' => '',
			'host_pic'  => (string) get_avatar_url( $post->post_author, array( 'size' => 96 ) ),
			'date'      => get_post_time( 'c', true, $post ),
			'date_bn'   => function_exists( 'meeha_bengali_date' ) ? meeha_bengali_date( $post, false ) : get_the_date( '', $post ),
			'questions' => 0,
			'photos'    => 0,
			'first_q'   => '',
			'first_a'   => meeha_iv_trim( has_excerpt( $post ) ? $post->post_excerpt : $post->post_content, 26 ),
			'intro'     => '',
			'thumb'     => (int) $thumb,
			'image'     => $img,
			'duration'  => $sec > 0 ? ( function_exists( 'meeha_home_duration' ) ? meeha_home_duration( $sec ) : meeha_bn_digits( floor( $sec / 60 ) . ':' . str_pad( (string) ( $sec % 60 ), 2, '0', STR_PAD_LEFT ) ) ) : '',
		);
	}
	if ( ! $out && ( 'text' === $kind || meeha_iv_is_text_interview( $post ) ) ) {
		$lit   = function_exists( 'meeha_lit_field' );
		$guest = $lit ? meeha_lit_field( $post, 'interviewee' ) : '';
		$quote = $lit ? meeha_lit_field( $post, 'pullquote' ) : '';
		$out   = array(
			'post'      => (int) $post->ID,
			'sid'       => 0,
			'kind'      => 'text',
			'live'      => false,
			'url'       => get_permalink( $post ),
			'news_url'  => get_permalink( $post ),
			'title'     => get_the_title( $post ),
			'topic'     => '',
			'guest'     => '' !== $guest ? $guest : get_the_title( $post ),
			'role'      => $lit ? meeha_lit_field( $post, 'designation' ) : '',
			'guest_pic' => $thumb ? (string) wp_get_attachment_image_url( $thumb, 'medium' ) : '',
			'host'      => get_the_author_meta( 'display_name', $post->post_author ),
			'host_role' => function_exists( 'meeha_author_designation' ) ? (string) meeha_author_designation( $post->post_author ) : '',
			'host_pic'  => (string) get_avatar_url( $post->post_author, array( 'size' => 96 ) ),
			'date'      => get_post_time( 'c', true, $post ),
			'date_bn'   => function_exists( 'meeha_bengali_date' ) ? meeha_bengali_date( $post, false ) : get_the_date( '', $post ),
			'questions' => 0,
			'photos'    => 0,
			'first_q'   => '',
			'first_a'   => '' !== $quote ? meeha_iv_trim( $quote, 34 ) : ( function_exists( 'meeha_post_dek' ) ? meeha_iv_trim( meeha_post_dek( $post, 34 ), 34 ) : meeha_iv_trim( $post->post_content, 34 ) ),
			'intro'     => '',
			'thumb'     => (int) $thumb,
		);
	}
	wp_cache_set( 'card_' . $post->ID, $out ? $out : array(), 'meeha_iv', 300 );
	return $out;
}

/**
 * The featured interview: one live right now, else the newest sticky one, else the newest.
 *
 * @param string $type Filter.
 * @return array|null Card data.
 */
function meeha_iv_featured( $type = '' ) {
	$q      = meeha_iv_query( array( 'type' => $type, 'per' => 24 ) );
	$sticky = array_map( 'intval', (array) get_option( 'sticky_posts', array() ) );
	$first  = null;
	$pin    = null;
	foreach ( $q->posts as $p ) {
		$c = meeha_iv_card_data( $p );
		if ( ! $c ) {
			continue;
		}
		if ( $c['live'] ) {
			return $c;
		}
		if ( ! $pin && in_array( (int) $p->ID, $sticky, true ) ) {
			$pin = $c;
		}
		if ( ! $first ) {
			$first = $c;
		}
	}
	return $pin ? $pin : $first;
}

/* ------------------------------------------------------------------ drawing */

/**
 * Kind label + icon.
 *
 * @param array $c Card.
 * @return string
 */
function meeha_iv_kind_badge( $c ) {
	$all = meeha_iv_kinds();
	$k   = isset( $all[ $c['kind'] ] ) ? $all[ $c['kind'] ] : $all['form'];
	$out = '<span class="m-ivx__kind m-ivx__kind--' . esc_attr( $c['kind'] ) . '">' . meeha_iv_icon( $k[2] ) . esc_html( $k[0] ) . '</span>';
	if ( ! empty( $c['live'] ) ) {
		$out .= '<span class="m-ivx__onair"><i></i>লাইভ চলছে</span>';
	}
	return $out;
}

/**
 * The link text of a card.
 *
 * @param array $c Card.
 * @return string
 */
function meeha_iv_more_label( $c ) {
	if ( ! empty( $c['live'] ) ) {
		return 'লাইভ দেখুন';
	}
	return 'video' === $c['kind'] ? 'সম্পূর্ণ সাক্ষাৎকার দেখুন' : 'সম্পূর্ণ সাক্ষাৎকার পড়ুন';
}

/**
 * Picture of a card (featured image, the video's picture, else the guest's photo).
 *
 * @param array  $c     Card.
 * @param string $size  Size.
 * @param string $class Class.
 * @param bool   $eager Load now.
 * @return string
 */
function meeha_iv_picture( $c, $size, $class, $eager = false ) {
	$alt = '' !== $c['guest'] ? $c['guest'] : wp_strip_all_tags( $c['title'] );
	if ( $c['thumb'] ) {
		$img = wp_get_attachment_image( $c['thumb'], $size, false, array( 'class' => $class, 'loading' => $eager ? 'eager' : 'lazy', 'alt' => $alt ) );
		if ( $img ) {
			return $img;
		}
	}
	$src = ! empty( $c['image'] ) ? $c['image'] : $c['guest_pic'];
	if ( $src ) {
		return '<img class="' . esc_attr( $class . ( empty( $c['image'] ) ? ' is-face' : '' ) ) . '" src="' . esc_url( $src ) . '" alt="' . esc_attr( $alt ) . '" loading="' . ( $eager ? 'eager' : 'lazy' ) . '" decoding="async">';
	}
	return '<span class="' . esc_attr( $class . ' is-mono' ) . '" aria-hidden="true">' . esc_html( mb_substr( trim( '' !== $c['guest'] ? $c['guest'] : 'সা' ), 0, 1 ) ) . '</span>';
}

/**
 * "১২টি প্রশ্ন · ৩টি ছবি".
 *
 * @param array $c Card.
 * @return string
 */
function meeha_iv_counts_line( $c ) {
	$bits = array();
	if ( $c['questions'] ) {
		$bits[] = meeha_bn_digits( $c['questions'] ) . 'টি প্রশ্ন';
	}
	if ( $c['photos'] ) {
		$bits[] = meeha_bn_digits( $c['photos'] ) . 'টি ছবি';
	}
	return implode( ' · ', $bits );
}

/**
 * The big card on top of the list.
 *
 * @param array $c Card.
 * @return string
 */
function meeha_iv_featured_html( $c ) {
	$video = 'video' === $c['kind'];
	$count = meeha_iv_counts_line( $c );
	ob_start();
	?>
	<article class="m-ivx-feat m-ivx-feat--<?php echo esc_attr( $c['kind'] ); ?><?php echo $c['live'] ? ' is-live' : ''; ?>">
		<a class="m-ivx-feat__media" href="<?php echo esc_url( $c['url'] ); ?>" tabindex="-1" aria-hidden="true">
			<?php echo meeha_iv_picture( $c, 'large', 'm-ivx-feat__img', true ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<span class="m-ivx-feat__shade"></span>
			<span class="m-ivx-feat__flag"><?php echo meeha_iv_icon( 'star' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>ফিচার্ড সাক্ষাৎকার</span>
			<?php if ( $video ) : ?>
				<span class="m-ivx-play m-ivx-play--lg"><?php echo meeha_iv_icon( 'play' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
				<?php if ( ! empty( $c['duration'] ) ) : ?><span class="m-ivx-dur"><?php echo esc_html( $c['duration'] ); ?></span><?php endif; ?>
			<?php elseif ( $c['guest_pic'] && $c['thumb'] ) : ?>
				<span class="m-ivx-feat__duo"><?php echo meeha_iv_face( $c['guest_pic'], $c['guest'], 'm-ivx-feat__dg' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php echo meeha_iv_face( $c['host_pic'], $c['host'], 'm-ivx-feat__dh' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
			<?php endif; ?>
		</a>
		<div class="m-ivx-feat__body">
			<p class="m-ivx__tags"><?php echo meeha_iv_kind_badge( $c ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
			<?php if ( '' !== $c['guest'] ) : ?>
				<p class="m-ivx-feat__guest"><strong><?php echo esc_html( $c['guest'] ); ?></strong><?php echo $c['role'] ? '<span>' . esc_html( $c['role'] ) . '</span>' : ''; ?></p>
			<?php endif; ?>
			<h2 class="m-ivx-feat__title"><a href="<?php echo esc_url( $c['url'] ); ?>"><?php echo esc_html( $c['title'] ); ?></a></h2>
			<?php if ( $c['first_q'] ) : ?>
				<p class="m-ivx-feat__q"><?php echo meeha_iv_icon( 'q' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span><?php echo esc_html( $c['first_q'] ); ?></span></p>
			<?php endif; ?>
			<?php if ( $c['first_a'] ) : ?>
				<blockquote class="m-ivx-feat__a"><p><?php echo esc_html( $c['first_a'] ); ?></p></blockquote>
			<?php endif; ?>
			<div class="m-ivx__byline">
				<?php echo meeha_iv_face( $c['host_pic'], $c['host'], 'm-ivx__hface' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<p>সাক্ষাৎকার নিয়েছেন <strong><?php echo esc_html( $c['host'] ); ?></strong><br><time datetime="<?php echo esc_attr( $c['date'] ); ?>"><?php echo esc_html( $c['date_bn'] ); ?></time><?php echo $count ? ' · ' . esc_html( $count ) : ''; ?></p>
			</div>
			<a class="m-ivx__btn" href="<?php echo esc_url( $c['url'] ); ?>"><?php echo esc_html( meeha_iv_more_label( $c ) ); ?> <span aria-hidden="true">→</span></a>
		</div>
	</article>
	<?php
	return trim( ob_get_clean() );
}

/**
 * One card. Video interviews get a 16:9 picture with a play button; the others the guest's and the
 * journalist's photos, the first answer as a quote. Every card ends in "সম্পূর্ণ সাক্ষাৎকার".
 *
 * @param array $c       Card.
 * @param int   $heading Heading level.
 * @return string
 */
function meeha_iv_card_html( $c, $heading = 3 ) {
	$h     = 'h' . max( 2, min( 4, (int) $heading ) );
	$count = meeha_iv_counts_line( $c );
	$video = 'video' === $c['kind'];
	ob_start();
	?>
	<article class="m-ivx-card m-ivx-card--<?php echo esc_attr( $c['kind'] ); ?><?php echo $c['live'] ? ' is-live' : ''; ?>">
		<?php if ( $video ) : ?>
			<div class="m-ivx-card__media">
				<?php echo meeha_iv_picture( $c, 'medium_large', 'm-ivx-card__img' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<span class="m-ivx-play"><?php echo meeha_iv_icon( 'play' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
				<?php if ( ! empty( $c['duration'] ) ) : ?><span class="m-ivx-dur"><?php echo esc_html( $c['duration'] ); ?></span><?php endif; ?>
			</div>
			<div class="m-ivx-card__in">
				<p class="m-ivx__tags"><?php echo meeha_iv_kind_badge( $c ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
				<?php if ( '' !== $c['guest'] ) : ?>
					<p class="m-ivx-card__guest"><strong><?php echo esc_html( $c['guest'] ); ?></strong><?php echo $c['role'] ? '<span>' . esc_html( $c['role'] ) . '</span>' : ''; ?></p>
				<?php endif; ?>
		<?php else : ?>
			<div class="m-ivx-card__band">
				<span class="m-ivx-card__qmark" aria-hidden="true">“</span>
				<div class="m-ivx-card__faces">
					<?php echo meeha_iv_face( $c['guest_pic'], $c['guest'], 'm-ivx-card__g' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<?php echo meeha_iv_face( $c['host_pic'], $c['host'], 'm-ivx-card__h' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				</div>
			</div>
			<div class="m-ivx-card__in">
				<p class="m-ivx__tags"><?php echo meeha_iv_kind_badge( $c ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
				<p class="m-ivx-card__guest"><strong><?php echo esc_html( $c['guest'] ); ?></strong><?php echo $c['role'] ? '<span>' . esc_html( $c['role'] ) . '</span>' : ''; ?></p>
		<?php endif; ?>
				<<?php echo $h; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> class="m-ivx-card__title"><a href="<?php echo esc_url( $c['url'] ); ?>"><?php echo esc_html( $c['title'] ); ?></a></<?php echo $h; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
				<?php if ( $c['first_a'] && ! $video ) : ?>
					<p class="m-ivx-card__quote"><?php echo esc_html( $c['first_a'] ); ?></p>
				<?php endif; ?>
				<p class="m-ivx-card__foot">
					<span><?php echo esc_html( $c['host'] ); ?> · <time datetime="<?php echo esc_attr( $c['date'] ); ?>"><?php echo esc_html( $c['date_bn'] ); ?></time></span>
					<?php if ( $count ) : ?><span><?php echo esc_html( $count ); ?></span><?php endif; ?>
				</p>
				<span class="m-ivx-card__go"><?php echo esc_html( meeha_iv_more_label( $c ) ); ?> <span aria-hidden="true">→</span></span>
			</div>
	</article>
	<?php
	return trim( ob_get_clean() );
}

/**
 * Simple "আগের / পরের" pager with page numbers (?pg=).
 *
 * @param int    $page  Current.
 * @param int    $pages Total.
 * @param string $type  Filter.
 * @return string
 */
function meeha_iv_pager( $page, $pages, $type ) {
	if ( $pages < 2 ) {
		return '';
	}
	$link = function ( $n ) use ( $type ) {
		return meeha_iv_hub_url( array( 'type' => $type, 'pg' => $n > 1 ? $n : 0 ) );
	};
	$out = '<nav class="m-ivx-pager" aria-label="আরও সাক্ষাৎকার">';
	if ( $page > 1 ) {
		$out .= '<a class="m-ivx-pager__step" href="' . esc_url( $link( $page - 1 ) ) . '" rel="prev">← আগের</a>';
	}
	for ( $n = max( 1, $page - 2 ); $n <= min( $pages, $page + 2 ); $n++ ) {
		$out .= $n === $page
			? '<span class="m-ivx-pager__n" aria-current="page">' . esc_html( meeha_bn_digits( $n ) ) . '</span>'
			: '<a class="m-ivx-pager__n" href="' . esc_url( $link( $n ) ) . '">' . esc_html( meeha_bn_digits( $n ) ) . '</a>';
	}
	if ( $page < $pages ) {
		$out .= '<a class="m-ivx-pager__step" href="' . esc_url( $link( $page + 1 ) ) . '" rel="next">পরের →</a>';
	}
	return $out . '</nav>';
}

/** [meeha_interviews] — only a marker: the page is drawn by archive-template.php. */
add_shortcode(
	'meeha_interviews',
	function () {
		return '';
	}
);

/* ------------------------------------------------------------------ routing, 404, template, cache */

add_action(
	'template_redirect',
	function () {
		// the guest's link page opened without a link → the interviews page
		if ( function_exists( 'meeha_interview_is_form_page' ) && meeha_interview_is_form_page() && empty( $_GET['t'] ) && meeha_iv_hub_id() ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			wp_safe_redirect( meeha_iv_hub_url(), 302 );
			exit;
		}
		if ( ! meeha_iv_is_hub() ) {
			return;
		}
		$sid = meeha_iv_current();
		if ( $sid ) {
			$ok = class_exists( 'NROS_Interviews' ) && ( meeha_iv_post_of( $sid ) || current_user_can( 'edit_posts' ) ) && NROS_Interviews::public_payload( $sid, 0, current_user_can( 'edit_posts' ) );
			if ( ! $ok ) {
				global $wp_query;
				$wp_query->set_404();
				status_header( 404 );
				nocache_headers();
				return;
			}
		}
		meeha_enqueue_bundle( 'interview' );
		meeha_enqueue_bundle( 'interviews' );
		// new interviews and live ones change the page: keep proxy copies short
		do_action( 'litespeed_control_set_ttl', $sid ? 300 : 600 );
	},
	5
);

add_filter(
	'template_include',
	function ( $t ) {
		if ( meeha_iv_is_hub() && ! is_404() ) {
			return __DIR__ . '/archive-template.php';
		}
		return $t;
	},
	50
);

add_filter(
	'meeha_template_key',
	function ( $key ) {
		return meeha_iv_is_hub() ? 'interviews' : $key;
	}
);

/* ------------------------------------------------------------------ SEO */

/**
 * Card data of the interview opened on this request (cached for the request).
 *
 * @return array|null
 */
function meeha_iv_current_card() {
	static $c = false;
	if ( false !== $c ) {
		return $c;
	}
	$c   = null;
	$sid = meeha_iv_current();
	if ( $sid ) {
		$pid = meeha_iv_post_of( $sid );
		if ( $pid ) {
			$card = meeha_iv_card_data( $pid );
			$c    = ( $card && (int) $card['sid'] === $sid ) ? $card : null;
		}
		if ( ! $c && class_exists( 'NROS_Interviews' ) ) {
			// the post embeds more than one interview, or a staff preview: draw from the payload alone
			$d = NROS_Interviews::public_payload( $sid, 0, current_user_can( 'edit_posts' ) );
			if ( $d ) {
				$c = array(
					'post'      => $pid,
					'sid'       => $sid,
					'kind'      => $d['kind'],
					'live'      => (bool) $d['live'],
					'url'       => meeha_iv_url( $sid ),
					'news_url'  => $pid ? get_permalink( $pid ) : '',
					'title'     => $pid ? get_the_title( $pid ) : ( '' !== $d['title'] ? $d['title'] : 'সাক্ষাৎকার: ' . $d['guest']['name'] ),
					'topic'     => (string) $d['title'],
					'guest'     => $d['guest']['name'],
					'role'      => $d['guest']['role'],
					'guest_pic' => ! empty( $d['guest']['photo']['url'] ) ? $d['guest']['photo']['url'] : '',
					'host'      => $d['host']['name'],
					'host_role' => $d['host']['role'],
					'host_pic'  => (string) $d['host']['photo'],
					'date'      => $d['date'],
					'date_bn'   => $d['date_bn'],
					'questions' => count( array_filter( $d['items'], function ( $it ) { return 'host' === $it['role'] && 'photos' !== $it['kind']; } ) ),
					'photos'    => 0,
					'first_q'   => '',
					'first_a'   => '',
					'intro'     => meeha_iv_trim( $d['intro'], 40 ),
					'thumb'     => $pid ? (int) get_post_thumbnail_id( $pid ) : 0,
				);
			}
		}
	}
	return $c;
}

/**
 * Document title.
 *
 * @param string $title Title.
 * @return string
 */
function meeha_iv_doc_title( $title ) {
	if ( ! meeha_iv_is_hub() ) {
		return $title;
	}
	$c = meeha_iv_current_card();
	if ( $c ) {
		return 'সাক্ষাৎকার: ' . $c['guest'] . ' — ' . wp_strip_all_tags( $c['title'] ) . ' | ' . get_bloginfo( 'name' );
	}
	$pg = max( 1, absint( $_GET['pg'] ?? 1 ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	return 'সাক্ষাৎকার' . ( $pg > 1 ? ' — পাতা ' . meeha_bn_digits( $pg ) : '' ) . ' | ' . get_bloginfo( 'name' );
}
add_filter( 'pre_get_document_title', 'meeha_iv_doc_title', 20 );
add_filter( 'rank_math/frontend/title', 'meeha_iv_doc_title', 20 );
add_filter( 'wpseo_title', 'meeha_iv_doc_title', 20 );

/**
 * Description.
 *
 * @param string $desc Description.
 * @return string
 */
function meeha_iv_desc( $desc ) {
	if ( ! meeha_iv_is_hub() ) {
		return $desc;
	}
	$c = meeha_iv_current_card();
	if ( $c ) {
		$who = $c['guest'] . ( $c['role'] ? ', ' . $c['role'] : '' );
		return wp_html_excerpt( $who . '। ' . ( $c['first_a'] ? $c['first_a'] : ( $c['intro'] ? $c['intro'] : wp_strip_all_tags( $c['title'] ) ) ), 155, '…' );
	}
	return 'মিহা নিউজের সব সাক্ষাৎকার এক জায়গায়: অনলাইন, লাইভ ও লিখিত সাক্ষাৎকার, অতিথি ও সাংবাদিকের ছবি, বিষয় আর তারিখসহ।';
}
add_filter( 'rank_math/frontend/description', 'meeha_iv_desc', 20 );
add_filter( 'wpseo_metadesc', 'meeha_iv_desc', 20 );

/**
 * Canonical: the interview's own address, or the list page (with its page number).
 *
 * @param string $url URL.
 * @return string
 */
function meeha_iv_canonical( $url ) {
	if ( ! meeha_iv_is_hub() ) {
		return $url;
	}
	$sid = meeha_iv_current();
	if ( $sid ) {
		return meeha_iv_url( $sid );
	}
	$type = sanitize_key( (string) ( $_GET['type'] ?? '' ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$pg   = max( 1, absint( $_GET['pg'] ?? 1 ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	return meeha_iv_hub_url( array( 'type' => in_array( $type, meeha_iv_types(), true ) ? $type : '', 'pg' => $pg > 1 ? $pg : 0 ) );
}
add_filter( 'get_canonical_url', 'meeha_iv_canonical', 20 );
add_filter( 'rank_math/frontend/canonical', 'meeha_iv_canonical', 20 );
add_filter( 'wpseo_canonical', 'meeha_iv_canonical', 20 );
add_filter( 'rank_math/opengraph/url', 'meeha_iv_canonical', 20 );
add_filter(
	'rank_math/opengraph/facebook/og_title',
	function ( $t ) {
		$c = meeha_iv_is_hub() ? meeha_iv_current_card() : null;
		return $c ? 'সাক্ষাৎকার: ' . $c['guest'] . ' — ' . wp_strip_all_tags( $c['title'] ) : $t;
	},
	20
);
add_filter( 'rank_math/opengraph/facebook/og_description', 'meeha_iv_desc', 20 );

/** No SEO plugin: a description and the share tags of the interview. */
add_action(
	'wp_head',
	function () {
		if ( ! meeha_iv_is_hub() || defined( 'WPSEO_VERSION' ) || class_exists( 'RankMath' ) || defined( 'AIOSEO_VERSION' ) ) {
			return;
		}
		echo '<meta name="description" content="' . esc_attr( meeha_iv_desc( '' ) ) . '">' . "\n";
	},
	2
);

/** JSON-LD: the list as an ItemList, one interview as a NewsArticle about the guest. */
add_action(
	'wp_head',
	function () {
		if ( ! meeha_iv_is_hub() || is_404() ) {
			return;
		}
		$c = meeha_iv_current_card();
		if ( $c ) {
			$ld = array(
				'@context'      => 'https://schema.org',
				'@type'         => 'NewsArticle',
				'@id'           => $c['url'] . '#interview',
				'url'           => $c['url'],
				'headline'      => wp_html_excerpt( wp_strip_all_tags( $c['title'] ), 110 ),
				'genre'         => 'Interview',
				'inLanguage'    => 'bn-BD',
				'datePublished' => $c['date'],
				'about'         => array_filter(
					array(
						'@type'    => 'Person',
						'name'     => $c['guest'],
						'jobTitle' => $c['role'],
					)
				),
				'author'        => array(
					'@type' => 'Person',
					'name'  => $c['host'],
				),
				'publisher'     => array(
					'@type' => 'NewsMediaOrganization',
					'name'  => get_bloginfo( 'name' ),
					'url'   => home_url( '/' ),
				),
			);
			if ( $c['thumb'] ) {
				$ld['image'] = wp_get_attachment_image_url( $c['thumb'], 'large' );
			} elseif ( $c['guest_pic'] ) {
				$ld['image'] = $c['guest_pic'];
			}
			if ( $c['news_url'] ) {
				$ld['isBasedOn'] = $c['news_url'];
			}
		} else {
			$q    = meeha_iv_query( array( 'per' => 20 ) );
			$list = array();
			foreach ( $q->posts as $i => $p ) {
				$cd = meeha_iv_card_data( $p );
				if ( $cd ) {
					$list[] = array(
						'@type'    => 'ListItem',
						'position' => count( $list ) + 1,
						'url'      => $cd['url'],
						'name'     => wp_strip_all_tags( $cd['title'] ),
					);
				}
			}
			$ld = array(
				'@context'   => 'https://schema.org',
				'@type'      => 'CollectionPage',
				'name'       => 'সাক্ষাৎকার',
				'url'        => meeha_iv_hub_url(),
				'inLanguage' => 'bn-BD',
				'mainEntity' => array(
					'@type'           => 'ItemList',
					'itemListElement' => $list,
				),
			);
		}
		echo '<script type="application/ld+json">' . wp_json_encode( $ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG ) . "</script>\n";
	},
	31
);
