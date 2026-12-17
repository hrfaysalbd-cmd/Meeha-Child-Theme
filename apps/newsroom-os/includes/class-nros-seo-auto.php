<?php
/**
 * r63 (1.42.0) — এসইও অটোমেশন and the editor's new news-block helpers.
 *
 *  - GET  /admin/posts/search?q=&exclude=        published news by headline (সম্পর্কিত খবর picker)
 *  - GET  /admin/posts/related?post=&tags=&category=&exclude=   three news of the same tag/category
 *  - POST /admin/posts/{id}/share-image {attachment_id}   the post's own 1200×630 share picture
 *  - featured image alt: filled from caption or headline when empty (any editor: app or wp-admin)
 *  - শেষ তারিখ বক্স: once a day, published news whose last date passed → desk reminder "হালনাগাদ করুন"
 *  - IndexNow (Bing, Yandex) ping on publish and on update of a published news; key file at /{key}.txt
 *  - ভাঙা লিংক: once a week the outside links of published news are checked; list at
 *    GET /admin/broken-links (+ POST /admin/broken-links/run, POST /admin/broken-links/ignore)
 *
 * Google is left as before (sitemaps); the Indexing API is not used (it is meant for job/live pages).
 *
 * @package NewsroomOS
 */

defined( 'ABSPATH' ) || exit;

class NROS_SEO_Auto {

	const SHARE_META      = '_meeha_share_image';
	const DEADLINE_META   = '_nros_deadline_reminded';
	const INDEXNOW_OPT    = 'nros_indexnow';
	const LINKS_OPT       = 'nros_broken_links';
	const LINKS_QUEUE_OPT = 'nros_linkcheck_queue';
	const CRON_DAILY      = 'nros_seo_daily';
	const CRON_WEEKLY     = 'nros_linkcheck_weekly';
	const CRON_BATCH      = 'nros_linkcheck_batch';
	const CRON_PING       = 'nros_indexnow_ping';

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
		add_action( 'init', array( __CLASS__, 'schedule' ) );
		add_action( self::CRON_DAILY, array( __CLASS__, 'deadline_reminders' ) );
		add_action( self::CRON_WEEKLY, array( __CLASS__, 'linkcheck_start' ) );
		add_action( self::CRON_BATCH, array( __CLASS__, 'linkcheck_batch' ) );
		add_action( self::CRON_PING, array( __CLASS__, 'indexnow_send' ) );

		// Featured image alt: when a picture becomes the featured image, or the post is saved.
		add_action( 'added_post_meta', array( __CLASS__, 'on_thumb_meta' ), 10, 4 );
		add_action( 'updated_post_meta', array( __CLASS__, 'on_thumb_meta' ), 10, 4 );
		add_action( 'save_post_post', array( __CLASS__, 'fill_featured_alt' ), 30 );

		// IndexNow.
		add_action( 'transition_post_status', array( __CLASS__, 'on_transition' ), 20, 3 );
		add_action( 'post_updated', array( __CLASS__, 'on_updated' ), 20, 3 );
		add_action( 'parse_request', array( __CLASS__, 'serve_key' ), 0 );
	}

	public static function schedule() {
		if ( ! wp_next_scheduled( self::CRON_DAILY ) ) {
			// 09:00 Bangladesh time (03:00 UTC).
			$t = strtotime( 'tomorrow 03:00 UTC' );
			wp_schedule_event( $t ? $t : time() + HOUR_IN_SECONDS, 'daily', self::CRON_DAILY );
		}
		if ( ! wp_next_scheduled( self::CRON_WEEKLY ) ) {
			// Friday night (fewest editors working), 23:00 Bangladesh time.
			$t = strtotime( 'next friday 17:00 UTC' );
			wp_schedule_event( $t ? $t : time() + DAY_IN_SECONDS, 'weekly', self::CRON_WEEKLY );
		}
	}

	public static function unschedule() {
		foreach ( array( self::CRON_DAILY, self::CRON_WEEKLY, self::CRON_BATCH, self::CRON_PING ) as $h ) {
			wp_clear_scheduled_hook( $h );
		}
	}

	public static function routes() {
		$staff = array( 'NROS_Core', 'require_staff' );
		register_rest_route( NROS_API_NS, '/admin/posts/search', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'search' ), 'permission_callback' => $staff ) );
		register_rest_route( NROS_API_NS, '/admin/posts/related', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'related' ), 'permission_callback' => $staff ) );
		register_rest_route( NROS_API_NS, '/admin/posts/(?P<id>\d+)/share-image', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'set_share_image' ), 'permission_callback' => $staff ) );
		register_rest_route(
			NROS_API_NS,
			'/admin/broken-links',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'broken_links' ),
				'permission_callback' => $staff,
			)
		);
		register_rest_route( NROS_API_NS, '/admin/broken-links/run', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'run_now' ), 'permission_callback' => array( 'NROS_Core', 'require_publisher' ) ) );
		register_rest_route( NROS_API_NS, '/admin/broken-links/ignore', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'ignore_link' ), 'permission_callback' => $staff ) );
	}

	// ---------------------------------------------------------------- search + related

	/** One card row for the সম্পর্কিত খবর block. */
	public static function card_row( $p ) {
		$cats  = get_the_category( $p->ID );
		$thumb = get_post_thumbnail_id( $p->ID );
		$img   = $thumb ? wp_get_attachment_image_src( $thumb, 'medium' ) : false;
		return array(
			'id'    => (int) $p->ID,
			't'     => html_entity_decode( wp_strip_all_tags( get_the_title( $p ) ), ENT_QUOTES, 'UTF-8' ),
			'u'     => get_permalink( $p ),
			'img'   => $img ? (string) $img[0] : '',
			'c'     => $cats ? html_entity_decode( $cats[0]->name, ENT_QUOTES, 'UTF-8' ) : '',
			'date'  => get_post_time( 'c', true, $p ),
			'tags'  => wp_get_post_tags( $p->ID, array( 'fields' => 'names' ) ),
		);
	}

	protected static function ids_param( $v ) {
		if ( is_string( $v ) ) {
			$v = explode( ',', $v );
		}
		return array_values( array_filter( array_map( 'intval', (array) $v ) ) );
	}

	public static function search( $request ) {
		$q       = sanitize_text_field( (string) $request->get_param( 'q' ) );
		$exclude = self::ids_param( $request->get_param( 'exclude' ) );
		$args    = array(
			'post_type'           => 'post',
			'post_status'         => 'publish',
			'posts_per_page'      => 12,
			'post__not_in'        => $exclude,
			'ignore_sticky_posts' => true,
			'no_found_rows'       => true,
		);
		if ( '' !== $q ) {
			if ( preg_match( '~/(\d{2,})/?(?:[?#].*)?$~', $q, $m ) || ctype_digit( $q ) ) {
				// A pasted Meeha link or id.
				$args['p'] = (int) ( ctype_digit( $q ) ? $q : $m[1] );
				unset( $args['post__not_in'] );
			} else {
				$args['s']              = $q;
				$args['search_columns'] = array( 'post_title' );
			}
		}
		$query = new WP_Query( $args );
		return new WP_REST_Response( array( 'items' => array_map( array( __CLASS__, 'card_row' ), $query->posts ) ), 200 );
	}

	/** Three published news sharing the most tags, then the same category, newest first. */
	public static function related( $request ) {
		$post_id  = (int) $request->get_param( 'post' );
		$exclude  = array_merge( self::ids_param( $request->get_param( 'exclude' ) ), $post_id ? array( $post_id ) : array() );
		$tags     = array_filter( array_map( 'sanitize_text_field', (array) ( is_string( $request->get_param( 'tags' ) ) ? explode( ',', (string) $request->get_param( 'tags' ) ) : $request->get_param( 'tags' ) ) ) );
		$category = (int) $request->get_param( 'category' );
		$picked   = array();

		if ( $tags ) {
			$tag_ids = array();
			foreach ( $tags as $name ) {
				$t = get_term_by( 'name', $name, 'post_tag' );
				if ( $t ) {
					$tag_ids[] = (int) $t->term_id;
				}
			}
			if ( $tag_ids ) {
				$cand   = get_posts(
					array(
						'post_type'      => 'post',
						'post_status'    => 'publish',
						'posts_per_page' => 30,
						'post__not_in'   => $exclude,
						'tag__in'        => $tag_ids,
						'date_query'     => array( array( 'after' => '-18 months' ) ),
					)
				);
				$scored = array();
				foreach ( $cand as $p ) {
					$own      = wp_get_post_tags( $p->ID, array( 'fields' => 'ids' ) );
					$scored[] = array( count( array_intersect( $tag_ids, $own ) ), strtotime( $p->post_date_gmt ), $p );
				}
				usort(
					$scored,
					function ( $a, $b ) {
						return $b[0] <=> $a[0] ?: $b[1] <=> $a[1];
					}
				);
				foreach ( $scored as $s ) {
					$picked[ $s[2]->ID ] = $s[2];
				}
			}
		}
		if ( count( $picked ) < 3 && $category ) {
			foreach ( get_posts(
				array(
					'post_type'      => 'post',
					'post_status'    => 'publish',
					'posts_per_page' => 6,
					'post__not_in'   => array_merge( $exclude, array_keys( $picked ) ),
					'cat'            => $category,
				)
			) as $p ) {
				$picked[ $p->ID ] = $p;
			}
		}
		$rows = array_map( array( __CLASS__, 'card_row' ), array_slice( array_values( $picked ), 0, 3 ) );
		return new WP_REST_Response( array( 'items' => $rows ), 200 );
	}

	// ---------------------------------------------------------------- share image

	public static function share_image_of( $post_id ) {
		$id = (int) get_post_meta( $post_id, self::SHARE_META, true );
		return $id && wp_attachment_is_image( $id ) ? $id : 0;
	}

	public static function set_share_image( $request ) {
		$post_id = (int) $request['id'];
		$post    = get_post( $post_id );
		if ( ! $post || 'post' !== $post->post_type ) {
			return new WP_Error( 'nros_not_found', 'পোস্টটি পাওয়া যায়নি।', array( 'status' => 404 ) );
		}
		$att = (int) $request->get_param( 'attachment_id' );
		if ( $att && ! wp_attachment_is_image( $att ) ) {
			return new WP_Error( 'nros_bad_request', 'শেয়ার ছবিটি পাওয়া যায়নি।', array( 'status' => 400 ) );
		}
		$old = (int) get_post_meta( $post_id, self::SHARE_META, true );
		if ( $att ) {
			update_post_meta( $post_id, self::SHARE_META, $att );
		} else {
			delete_post_meta( $post_id, self::SHARE_META );
		}
		// Rank Math reads its own per-post Facebook/X picture. It is filled only when empty or when it
		// still holds our previous automatic picture, so an image an editor chose in Rank Math stays.
		$rm_id = (int) get_post_meta( $post_id, 'rank_math_facebook_image_id', true );
		if ( ! $rm_id || $rm_id === $old ) {
			if ( $att ) {
				update_post_meta( $post_id, 'rank_math_facebook_image_id', $att );
				update_post_meta( $post_id, 'rank_math_facebook_image', (string) wp_get_attachment_url( $att ) );
				if ( '' === (string) get_post_meta( $post_id, 'rank_math_twitter_use_facebook', true ) ) {
					update_post_meta( $post_id, 'rank_math_twitter_use_facebook', 'on' );
				}
			} else {
				delete_post_meta( $post_id, 'rank_math_facebook_image_id' );
				delete_post_meta( $post_id, 'rank_math_facebook_image' );
			}
		}
		// The older automatic picture of this post is not needed any more (only our own, never an editor's upload).
		if ( $old && $old !== $att && 'share' === get_post_meta( $old, '_meeha_card_type', true ) && (int) get_post_meta( $old, '_meeha_card_post', true ) === $post_id ) {
			wp_delete_attachment( $old, true );
		}
		$src = $att ? wp_get_attachment_image_src( $att, 'full' ) : false;
		return new WP_REST_Response(
			array(
				'id'  => $att ?: null,
				'url' => $src ? (string) $src[0] : null,
			),
			200
		);
	}

	// ---------------------------------------------------------------- featured alt

	public static function on_thumb_meta( $meta_id, $post_id, $meta_key, $value ) {
		if ( '_thumbnail_id' === $meta_key && 'post' === get_post_type( $post_id ) ) {
			self::fill_featured_alt( $post_id );
		}
	}

	/** Empty alt of the featured image → its caption, else the headline (the editor can still change it). */
	public static function fill_featured_alt( $post_id ) {
		if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}
		$thumb = (int) get_post_thumbnail_id( $post_id );
		if ( ! $thumb || '' !== trim( (string) get_post_meta( $thumb, '_wp_attachment_image_alt', true ) ) ) {
			return;
		}
		$alt = trim( wp_strip_all_tags( (string) wp_get_attachment_caption( $thumb ) ) );
		if ( '' === $alt ) {
			$alt = trim( html_entity_decode( wp_strip_all_tags( get_the_title( $post_id ) ), ENT_QUOTES, 'UTF-8' ) );
		}
		if ( '' !== $alt ) {
			update_post_meta( $thumb, '_wp_attachment_image_alt', mb_substr( $alt, 0, 180 ) );
		}
	}

	// ---------------------------------------------------------------- deadline reminders

	/** Latest শেষ সময় (unix) of the deadline boxes in a body, 0 when none. */
	public static function deadline_last( $content ) {
		$last = 0;
		if ( false === strpos( (string) $content, 'data-nb="deadline"' ) ) {
			return 0;
		}
		if ( preg_match_all( '~data-nb="deadline"[^>]*data-mb="([^"]+)"~', (string) $content, $m ) ) {
			foreach ( $m[1] as $raw ) {
				$d = json_decode( rawurldecode( html_entity_decode( $raw, ENT_QUOTES, 'UTF-8' ) ), true );
				if ( is_array( $d ) && ! empty( $d['last'] ) && preg_match( '~^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?~', (string) $d['last'], $t ) ) {
					$time = isset( $t[4] ) && '' !== $t[4] ? $t[4] . ':' . $t[5] . ':00' : '23:59:59';
					$ts   = strtotime( "{$t[1]}-{$t[2]}-{$t[3]} {$time} +06:00" );
					$last = max( $last, (int) $ts );
				}
			}
		}
		return $last;
	}

	public static function deadline_reminders() {
		global $wpdb;
		$ids = $wpdb->get_col( "SELECT ID FROM {$wpdb->posts} WHERE post_type = 'post' AND post_status = 'publish' AND post_content LIKE '%data-nb=\"deadline\"%' ORDER BY ID DESC LIMIT 300" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$staff = class_exists( 'NROS_Notifications' ) ? NROS_Notifications::staff_ids() : array();
		foreach ( $ids as $id ) {
			$p    = get_post( (int) $id );
			$last = $p ? self::deadline_last( $p->post_content ) : 0;
			if ( ! $last || time() < $last ) {
				continue;
			}
			// One reminder per last date (a new date typed later reminds again when it passes).
			if ( (int) get_post_meta( $p->ID, self::DEADLINE_META, true ) === $last ) {
				continue;
			}
			update_post_meta( $p->ID, self::DEADLINE_META, $last );
			if ( $staff ) {
				$who = array_unique( array_filter( array_merge( array( (int) $p->post_author ), $staff ) ) );
				NROS_Notifications::add(
					$who,
					'deadline_passed',
					'শেষ তারিখ পেরিয়েছে — হালনাগাদ করুন',
					'“' . html_entity_decode( get_the_title( $p ), ENT_QUOTES, 'UTF-8' ) . '” খবরের আবেদনের সময় শেষ। সাইটে "আবেদনের সময় শেষ" দেখাচ্ছে; নতুন তারিখ বা ফল থাকলে খবরটি হালনাগাদ করুন।',
					'/app/write/' . $p->ID,
					$p->ID
				);
			}
		}
	}

	// ---------------------------------------------------------------- IndexNow

	/** Key (created once, 32 hex characters). */
	public static function indexnow_key() {
		$o = get_option( self::INDEXNOW_OPT, array() );
		if ( empty( $o['key'] ) || ! preg_match( '~^[a-f0-9]{32}$~', (string) $o['key'] ) ) {
			$o        = is_array( $o ) ? $o : array();
			$o['key'] = bin2hex( random_bytes( 16 ) );
			update_option( self::INDEXNOW_OPT, $o, false );
		}
		return $o['key'];
	}

	/** Off when Rank Math's own "Instant Indexing" module already pings (no double pings). */
	public static function indexnow_on() {
		$on = (bool) apply_filters( 'nros_indexnow_enabled', true );
		$rm = get_option( 'rank_math_modules', array() );
		if ( is_array( $rm ) && in_array( 'instant-indexing', $rm, true ) ) {
			$on = false;
		}
		return $on && 'production' === wp_get_environment_type();
	}

	public static function serve_key( $wp ) {
		$path = trim( (string) wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '', PHP_URL_PATH ), '/' ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		if ( ! preg_match( '~^[a-f0-9]{32}\.txt$~', $path ) ) {
			return;
		}
		$o = get_option( self::INDEXNOW_OPT, array() );
		if ( empty( $o['key'] ) || $path !== $o['key'] . '.txt' ) {
			return;
		}
		nocache_headers();
		header( 'Content-Type: text/plain; charset=utf-8' );
		header( 'X-Robots-Tag: noindex' );
		echo esc_html( $o['key'] );
		exit;
	}

	protected static function queue_ping( $post_id ) {
		if ( ! self::indexnow_on() ) {
			return;
		}
		$o   = get_option( self::INDEXNOW_OPT, array() );
		$o   = is_array( $o ) ? $o : array();
		$url = get_permalink( $post_id );
		if ( ! $url ) {
			return;
		}
		// The same link at most once in 10 minutes (many quick re-saves while fixing a typo).
		$last = isset( $o['sent'][ $post_id ] ) ? (int) $o['sent'][ $post_id ] : 0;
		if ( time() - $last < 10 * MINUTE_IN_SECONDS ) {
			return;
		}
		$o['queue']   = array_values( array_unique( array_merge( (array) ( $o['queue'] ?? array() ), array( $url ) ) ) );
		$o['sent']    = array_slice( (array) ( $o['sent'] ?? array() ), -200, null, true );
		$o['sent'][ $post_id ] = time();
		update_option( self::INDEXNOW_OPT, $o, false );
		if ( ! wp_next_scheduled( self::CRON_PING ) ) {
			wp_schedule_single_event( time() + 60, self::CRON_PING );
		}
	}

	public static function on_transition( $new, $old, $post ) {
		if ( 'publish' === $new && 'publish' !== $old && $post instanceof WP_Post && 'post' === $post->post_type ) {
			self::queue_ping( $post->ID );
		}
	}

	public static function on_updated( $post_id, $after, $before ) {
		if ( 'post' === $after->post_type && 'publish' === $after->post_status && 'publish' === $before->post_status && ( $after->post_content !== $before->post_content || $after->post_title !== $before->post_title ) ) {
			self::queue_ping( $post_id );
		}
	}

	/** Cron: one POST per engine with every queued link. */
	public static function indexnow_send() {
		$o    = get_option( self::INDEXNOW_OPT, array() );
		$urls = array_slice( (array) ( $o['queue'] ?? array() ), 0, 500 );
		if ( ! $urls ) {
			return;
		}
		$o['queue'] = array();
		update_option( self::INDEXNOW_OPT, $o, false );
		$key  = self::indexnow_key();
		$host = (string) wp_parse_url( home_url(), PHP_URL_HOST );
		$body = wp_json_encode(
			array(
				'host'        => $host,
				'key'         => $key,
				'keyLocation' => home_url( '/' . $key . '.txt' ),
				'urlList'     => $urls,
			)
		);
		$log = array();
		foreach ( array( 'bing' => 'https://www.bing.com/indexnow', 'yandex' => 'https://yandex.com/indexnow' ) as $name => $endpoint ) {
			$r            = wp_remote_post(
				$endpoint,
				array(
					'timeout' => 15,
					'headers' => array( 'Content-Type' => 'application/json; charset=utf-8' ),
					'body'    => $body,
				)
			);
			$log[ $name ] = is_wp_error( $r ) ? $r->get_error_message() : (int) wp_remote_retrieve_response_code( $r );
		}
		$o            = get_option( self::INDEXNOW_OPT, array() );
		$o['last']    = array(
			'at'     => time(),
			'count'  => count( $urls ),
			'result' => $log,
		);
		update_option( self::INDEXNOW_OPT, $o, false );
	}

	// ---------------------------------------------------------------- broken links

	/** Outside (http/https, not this site) links in a body. */
	public static function outside_links( $html ) {
		$out  = array();
		$home = strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
		if ( preg_match_all( '~<a\s[^>]*href=("|\')(https?://[^"\']+)\1~i', (string) $html, $m ) ) {
			foreach ( $m[2] as $u ) {
				$u    = html_entity_decode( $u, ENT_QUOTES, 'UTF-8' );
				$host = strtolower( (string) wp_parse_url( $u, PHP_URL_HOST ) );
				if ( '' === $host || $host === $home || str_ends_with( $host, '.' . $home ) ) {
					continue;
				}
				// Share buttons and social profiles are not news sources.
				if ( preg_match( '~(^|\.)(facebook\.com|twitter\.com|x\.com|wa\.me|t\.me|instagram\.com|tiktok\.com)$~', $host ) && false === strpos( $u, '/posts/' ) && false === strpos( $u, '/status/' ) ) {
					continue;
				}
				$out[] = $u;
			}
		}
		return array_values( array_unique( $out ) );
	}

	public static function linkcheck_start() {
		$ids = get_posts(
			array(
				'post_type'      => 'post',
				'post_status'    => 'publish',
				'posts_per_page' => 1500,
				'fields'         => 'ids',
				'orderby'        => 'date',
				'order'          => 'DESC',
			)
		);
		update_option(
			self::LINKS_QUEUE_OPT,
			array(
				'ids'     => array_map( 'intval', $ids ),
				'started' => time(),
				'seen'    => array(),
				'found'   => array(),
			),
			false
		);
		wp_clear_scheduled_hook( self::CRON_BATCH );
		wp_schedule_single_event( time() + 30, self::CRON_BATCH );
	}

	/** One gentle step: about 25 links, then the next step 3 minutes later. */
	public static function linkcheck_batch() {
		$q = get_option( self::LINKS_QUEUE_OPT, array() );
		if ( empty( $q['ids'] ) && empty( $q['pending'] ) ) {
			return;
		}
		$q['pending'] = (array) ( $q['pending'] ?? array() );
		while ( count( $q['pending'] ) < 25 && ! empty( $q['ids'] ) ) {
			$pid = (int) array_shift( $q['ids'] );
			$p   = get_post( $pid );
			if ( ! $p ) {
				continue;
			}
			foreach ( self::outside_links( $p->post_content ) as $u ) {
				$q['pending'][] = array( $u, $pid );
			}
		}
		$done    = 0;
		$ignored = (array) get_option( self::LINKS_OPT . '_ignored', array() );
		while ( $q['pending'] && $done < 25 ) {
			list( $u, $pid ) = array_shift( $q['pending'] );
			$h = md5( $u );
			if ( isset( $ignored[ $h ] ) ) {
				continue;
			}
			if ( ! isset( $q['seen'][ $h ] ) ) {
				$q['seen'][ $h ] = self::check_url( $u );
				++$done;
			}
			$status = $q['seen'][ $h ];
			if ( $status ) {
				if ( ! isset( $q['found'][ $h ] ) ) {
					$q['found'][ $h ] = array(
						'url'    => $u,
						'status' => $status,
						'posts'  => array(),
					);
				}
				$q['found'][ $h ]['posts'][] = $pid;
				$q['found'][ $h ]['posts']   = array_values( array_unique( $q['found'][ $h ]['posts'] ) );
			}
		}
		if ( $q['ids'] || $q['pending'] ) {
			update_option( self::LINKS_QUEUE_OPT, $q, false );
			wp_schedule_single_event( time() + 3 * MINUTE_IN_SECONDS, self::CRON_BATCH );
			return;
		}
		self::linkcheck_finish( $q );
	}

	protected static function linkcheck_finish( $q ) {
		$before = (array) get_option( self::LINKS_OPT, array() );
		$known  = array();
		foreach ( (array) ( $before['items'] ?? array() ) as $it ) {
			$known[ md5( $it['url'] ) ] = true;
		}
		$items = array();
		$new   = 0;
		foreach ( $q['found'] as $h => $it ) {
			$it['posts'] = array_map(
				function ( $pid ) {
					return array(
						'id'    => (int) $pid,
						'title' => html_entity_decode( get_the_title( $pid ), ENT_QUOTES, 'UTF-8' ),
						'link'  => get_permalink( $pid ),
					);
				},
				array_slice( $it['posts'], 0, 10 )
			);
			$items[] = $it;
			if ( ! isset( $known[ $h ] ) ) {
				++$new;
			}
		}
		update_option(
			self::LINKS_OPT,
			array(
				'checked_at' => time(),
				'links'      => count( $q['seen'] ),
				'items'      => $items,
			),
			false
		);
		delete_option( self::LINKS_QUEUE_OPT );
		if ( $new && class_exists( 'NROS_Notifications' ) ) {
			NROS_Notifications::add(
				NROS_Notifications::staff_ids(),
				'broken_links',
				'খবরে ' . self::bn( $new ) . 'টি নতুন ভাঙা লিংক',
				'সাপ্তাহিক লিংক পরীক্ষায় পাওয়া গেছে। তালিকা দেখে খবরগুলোর লিংক ঠিক করুন।',
				'/app/broken-links'
			);
		}
	}

	/**
	 * 0 when the link works; else the HTTP status (or 1 for "no answer").
	 * HEAD first; some sites refuse HEAD (405/403) or close it, then a small GET.
	 */
	public static function check_url( $u ) {
		$args = array(
			'timeout'     => 10,
			'redirection' => 5,
			'user-agent'  => 'Mozilla/5.0 (compatible; MeehaLinkCheck/1.0; +' . home_url( '/' ) . ')',
			'sslverify'   => true,
		);
		$r    = wp_remote_head( $u, $args );
		$code = is_wp_error( $r ) ? 0 : (int) wp_remote_retrieve_response_code( $r );
		if ( 0 === $code || in_array( $code, array( 400, 403, 405, 429, 500, 501, 503 ), true ) ) {
			$args['limit_response_size'] = 4096;
			$r                           = wp_remote_get( $u, $args );
			$code                        = is_wp_error( $r ) ? 0 : (int) wp_remote_retrieve_response_code( $r );
		}
		if ( $code >= 200 && $code < 400 ) {
			return 0;
		}
		// 401/403/429: the page exists but blocks robots — not reported as broken.
		if ( in_array( $code, array( 401, 403, 429 ), true ) ) {
			return 0;
		}
		return $code ? $code : 1;
	}

	public static function broken_links( $request ) {
		$o       = (array) get_option( self::LINKS_OPT, array() );
		$q       = get_option( self::LINKS_QUEUE_OPT, array() );
		$ignored = (array) get_option( self::LINKS_OPT . '_ignored', array() );
		$items   = array_values(
			array_filter(
				(array) ( $o['items'] ?? array() ),
				function ( $it ) use ( $ignored ) {
					return ! isset( $ignored[ md5( $it['url'] ) ] );
				}
			)
		);
		return new WP_REST_Response(
			array(
				'checked_at' => ! empty( $o['checked_at'] ) ? gmdate( 'c', (int) $o['checked_at'] ) : null,
				'links'      => (int) ( $o['links'] ?? 0 ),
				'running'    => ! empty( $q ),
				'left'       => $q ? count( (array) ( $q['ids'] ?? array() ) ) : 0,
				'next_run'   => wp_next_scheduled( self::CRON_WEEKLY ) ? gmdate( 'c', (int) wp_next_scheduled( self::CRON_WEEKLY ) ) : null,
				'items'      => $items,
			),
			200
		);
	}

	public static function run_now( $request ) {
		$q = get_option( self::LINKS_QUEUE_OPT, array() );
		if ( empty( $q ) ) {
			self::linkcheck_start();
		}
		return self::broken_links( $request );
	}

	public static function ignore_link( $request ) {
		$u = trim( (string) $request->get_param( 'url' ) );
		if ( '' === $u ) {
			return new WP_Error( 'nros_bad_request', 'লিংক দিন।', array( 'status' => 400 ) );
		}
		$ignored               = (array) get_option( self::LINKS_OPT . '_ignored', array() );
		$ignored[ md5( $u ) ] = time();
		update_option( self::LINKS_OPT . '_ignored', $ignored, false );
		return self::broken_links( $request );
	}

	protected static function bn( $n ) {
		return strtr( (string) $n, array_combine( range( 0, 9 ), array( '০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯' ) ) );
	}
}
