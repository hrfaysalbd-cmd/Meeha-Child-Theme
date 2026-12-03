<?php
/**
 * NROS_Quote_Insights — r54: the উক্তি ভোটের ড্যাশবোর্ড and the সাপ্তাহিক উক্তি সংকলন.
 *
 * Reads the theme's own vote table (meeha_poll_votes: post_id, choice a|b, created_at in site time).
 * Only counts leave this file: no voter's name, phone or e-mail is ever returned.
 *
 * Routes (staff):
 *   GET /admin/quote-polls?days=30&status=all|open|closed&type=&sort=votes|recent|range|closing&page=
 *       → totals, votes per day, per hour, per type, and the quotes with polls (30 a page)
 *   GET /admin/quotes/weekly?end=YYYY-MM-DD&days=7&sort=votes|views|recent
 *       → the week's quotes (published in the window, or voted on in it), best first, for the
 *         publisher's carousel / single round-up card
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NROS_Quote_Insights extends NROS_Quotes {

	/**
	 * Registers routes.
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_insight_routes' ) );
	}

	/**
	 * Routes.
	 */
	public static function register_insight_routes() {
		register_rest_route(
			NROS_API_NS,
			'/admin/quote-polls',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'polls' ),
				'permission_callback' => array( 'NROS_Core', 'require_staff' ),
			)
		);
		register_rest_route(
			NROS_API_NS,
			'/admin/quotes/weekly',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'weekly' ),
				'permission_callback' => array( 'NROS_Core', 'require_staff' ),
			)
		);
	}

	/**
	 * The vote table, '' when it does not exist yet (no vote was ever possible).
	 *
	 * @return string
	 */
	protected static function table() {
		global $wpdb;
		$t = function_exists( 'meeha_poll_table' ) ? meeha_poll_table() : $wpdb->prefix . 'meeha_poll_votes';
		static $ok = null;
		if ( null === $ok ) {
			$ok = (string) $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $t ) ) === $t; // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		}
		return $ok ? $t : '';
	}

	/**
	 * Poll days of a quote (its own, else the theme's default).
	 *
	 * @param int $id Quote.
	 * @return int
	 */
	protected static function poll_days( $id ) {
		$days = absint( get_post_meta( $id, '_meeha_poll_duration_days', true ) );
		if ( ! $days ) {
			$days = function_exists( 'meeha_opt' ) ? max( 1, (int) meeha_opt( 'quotes', 'poll_days', 7 ) ) : 7;
		}
		return $days;
	}

	/**
	 * Counts a/b per quote: [ id => [ 'a' => n, 'b' => n ] ]. With $since (site time) only votes from then on.
	 *
	 * @param int[]  $ids   Quotes.
	 * @param string $since 'Y-m-d H:i:s' or ''.
	 * @param string $until 'Y-m-d H:i:s' or ''.
	 * @return array
	 */
	protected static function counts( $ids, $since = '', $until = '' ) {
		global $wpdb;
		$t   = self::table();
		$out = array();
		if ( ! $t || ! $ids ) {
			return $out;
		}
		foreach ( array_chunk( array_map( 'intval', $ids ), 400 ) as $chunk ) {
			$in    = implode( ',', $chunk );
			$where = "post_id IN ($in)";
			$args  = array();
			if ( $since ) {
				$where .= ' AND created_at >= %s';
				$args[] = $since;
			}
			if ( $until ) {
				$where .= ' AND created_at <= %s';
				$args[] = $until;
			}
			$sql  = "SELECT post_id, choice, COUNT(*) AS n FROM $t WHERE $where GROUP BY post_id, choice";
			$rows = $wpdb->get_results( $args ? $wpdb->prepare( $sql, $args ) : $sql ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared,WordPress.DB.DirectDatabaseQuery
			foreach ( (array) $rows as $r ) {
				$id = (int) $r->post_id;
				if ( ! isset( $out[ $id ] ) ) {
					$out[ $id ] = array(
						'a' => 0,
						'b' => 0,
					);
				}
				if ( 'a' === $r->choice || 'b' === $r->choice ) {
					$out[ $id ][ $r->choice ] = (int) $r->n;
				}
			}
		}
		return $out;
	}

	/**
	 * Lifetime reach of a quote from the theme's counters.
	 *
	 * @param int $id Quote.
	 * @return array views, downloads, shares
	 */
	protected static function reach( $id ) {
		$sh = get_post_meta( $id, '_meeha_share_counts', true );
		$s  = 0;
		if ( is_array( $sh ) ) {
			foreach ( $sh as $v ) {
				$s += max( 0, (int) $v );
			}
		}
		return array(
			'views'     => max( 0, (int) get_post_meta( $id, '_meeha_views', true ) ),
			'downloads' => max( 0, (int) get_post_meta( $id, '_meeha_download_count', true ) ),
			'shares'    => $s,
		);
	}

	/**
	 * One quote for the dashboard / round-up.
	 *
	 * @param WP_Post $post   Post.
	 * @param array   $all    a/b counts, all time.
	 * @param int     $window Votes in the asked window.
	 * @return array
	 */
	protected static function item( $post, $all, $window ) {
		$base  = self::shape( $post );
		$on    = '1' === (string) get_post_meta( $post->ID, '_meeha_poll_enabled', true );
		$end   = (int) get_post_time( 'U', true, $post ) + self::poll_days( $post->ID ) * DAY_IN_SECONDS;
		$ca    = isset( $all['a'] ) ? (int) $all['a'] : 0;
		$cb    = isset( $all['b'] ) ? (int) $all['b'] : 0;
		$a     = trim( (string) get_post_meta( $post->ID, '_meeha_poll_option_a', true ) );
		$b     = trim( (string) get_post_meta( $post->ID, '_meeha_poll_option_b', true ) );
		$swatch = '';
		$frames = self::frames();
		if ( isset( $frames[ $base['frame'] ] ) ) {
			$swatch = $frames[ $base['frame'] ][1];
		}
		return array(
			'id'         => $base['id'],
			'text'       => $base['text'],
			'speaker'    => $base['speaker'],
			'role'       => $base['role'],
			'type_id'    => $base['type_id'],
			'type_name'  => $base['type_name'],
			'frame'      => $base['frame'],
			'swatch'     => $swatch,
			'photo_id'   => $base['photo_id'],
			'photo_url'  => $base['photo_id'] ? (string) wp_get_attachment_image_url( $base['photo_id'], 'large' ) : '',
			'status'     => $base['status'],
			'date'       => $base['date'],
			'url'        => $base['url'],
			'poll'       => $on ? array(
				'a'       => '' !== $a ? $a : 'একমত',
				'b'       => '' !== $b ? $b : 'দ্বিমত',
				'ca'      => $ca,
				'cb'      => $cb,
				'total'   => $ca + $cb,
				'window'  => (int) $window,
				'ends_at' => gmdate( 'c', $end ),
				'closed'  => time() >= $end,
			) : null,
			'reach'      => self::reach( $post->ID ),
		);
	}

	/**
	 * Local midnight (site time) n days before today, as 'Y-m-d H:i:s'.
	 *
	 * @param int $days_back Days.
	 * @return string
	 */
	protected static function local_start( $days_back ) {
		$tz = wp_timezone();
		$d  = new DateTimeImmutable( 'now', $tz );
		return $d->setTime( 0, 0 )->modify( '-' . max( 0, (int) $days_back ) . ' days' )->format( 'Y-m-d H:i:s' );
	}

	/**
	 * GET /admin/quote-polls.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function polls( $request ) {
		$err = self::unavailable();
		if ( $err ) {
			return $err;
		}
		global $wpdb;
		$days   = min( 365, max( 1, absint( $request->get_param( 'days' ) ? $request->get_param( 'days' ) : 30 ) ) );
		$status = sanitize_key( (string) $request->get_param( 'status' ) );
		$type   = absint( $request->get_param( 'type' ) );
		$sort   = sanitize_key( (string) $request->get_param( 'sort' ) );
		$page   = max( 1, absint( $request->get_param( 'page' ) ) );
		$since  = self::local_start( $days - 1 );

		$q = array(
			'post_type'              => self::POST_TYPE,
			'post_status'            => array( 'publish', 'future', 'draft', 'pending', 'private' ),
			'posts_per_page'         => 1000,
			'orderby'                => 'date',
			'order'                  => 'DESC',
			'no_found_rows'          => true,
			'update_post_term_cache' => true,
			'meta_query'             => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
				array(
					'key'   => '_meeha_poll_enabled',
					'value' => '1',
				),
			),
		);
		$posts = get_posts( $q );
		$ids   = wp_list_pluck( $posts, 'ID' );
		$all   = self::counts( $ids );
		$win   = self::counts( $ids, $since );

		$items = array();
		foreach ( $posts as $p ) {
			$w       = isset( $win[ $p->ID ] ) ? $win[ $p->ID ]['a'] + $win[ $p->ID ]['b'] : 0;
			$items[] = self::item( $p, isset( $all[ $p->ID ] ) ? $all[ $p->ID ] : array(), $w );
		}

		// totals and per type: every poll, before the list's own filters
		$tot     = array(
			'polls'        => count( $items ),
			'open'         => 0,
			'closed'       => 0,
			'votes'        => 0,
			'votes_window' => 0,
			'no_votes'     => 0,
			'voters'       => 0,
		);
		$by_type = array();
		foreach ( $items as $it ) {
			$p = $it['poll'];
			$tot[ $p['closed'] ? 'closed' : 'open' ]++;
			$tot['votes']        += $p['total'];
			$tot['votes_window'] += $p['window'];
			if ( ! $p['total'] ) {
				$tot['no_votes']++;
			}
			$k = $it['type_id'] ? (string) $it['type_id'] : '0';
			if ( ! isset( $by_type[ $k ] ) ) {
				$by_type[ $k ] = array(
					'type_id' => (int) $it['type_id'],
					'name'    => $it['type_name'] ? $it['type_name'] : 'ধরন নেই',
					'swatch'  => $it['swatch'],
					'polls'   => 0,
					'votes'   => 0,
					'window'  => 0,
				);
			}
			$by_type[ $k ]['polls']++;
			$by_type[ $k ]['votes']  += $p['total'];
			$by_type[ $k ]['window'] += $p['window'];
		}
		$by_type = array_values( $by_type );
		usort(
			$by_type,
			function ( $x, $y ) {
				return $y['votes'] - $x['votes'];
			}
		);

		// per day and per hour (site time), and distinct voters, in the window
		$daily  = array();
		$hourly = array_fill( 0, 24, 0 );
		$t      = self::table();
		if ( $t ) {
			$tot['voters'] = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(DISTINCT voter_phone) FROM $t WHERE created_at >= %s", $since ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.DirectDatabaseQuery
			$rows          = $wpdb->get_results( $wpdb->prepare( "SELECT SUBSTRING(created_at, 1, 13) AS dh, COUNT(*) AS n FROM $t WHERE created_at >= %s GROUP BY dh", $since ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.DirectDatabaseQuery
			$per_day       = array();
			foreach ( (array) $rows as $r ) {
				$d = substr( (string) $r->dh, 0, 10 );
				$h = (int) substr( (string) $r->dh, 11, 2 );
				$per_day[ $d ] = ( isset( $per_day[ $d ] ) ? $per_day[ $d ] : 0 ) + (int) $r->n;
				if ( $h >= 0 && $h < 24 ) {
					$hourly[ $h ] += (int) $r->n;
				}
			}
			$tz  = wp_timezone();
			$cur = new DateTimeImmutable( $since, $tz );
			for ( $i = 0; $i < $days; $i++ ) {
				$k       = $cur->modify( "+$i days" )->format( 'Y-m-d' );
				$daily[] = array(
					'date'  => $k,
					'votes' => isset( $per_day[ $k ] ) ? $per_day[ $k ] : 0,
				);
			}
		}

		// the list: filters, sort, page
		$list = array_values(
			array_filter(
				$items,
				function ( $it ) use ( $status, $type ) {
					if ( 'open' === $status && $it['poll']['closed'] ) {
						return false;
					}
					if ( 'closed' === $status && ! $it['poll']['closed'] ) {
						return false;
					}
					return ! $type || (int) $it['type_id'] === $type;
				}
			)
		);
		usort(
			$list,
			function ( $x, $y ) use ( $sort ) {
				if ( 'recent' === $sort ) {
					return strcmp( $y['date'], $x['date'] );
				}
				if ( 'range' === $sort ) {
					return $y['poll']['window'] - $x['poll']['window'];
				}
				if ( 'closing' === $sort ) {
					// running polls that end soonest first, then the closed ones
					if ( $x['poll']['closed'] !== $y['poll']['closed'] ) {
						return $x['poll']['closed'] ? 1 : -1;
					}
					return strcmp( $x['poll']['ends_at'], $y['poll']['ends_at'] );
				}
				return $y['poll']['total'] - $x['poll']['total'];
			}
		);
		$total_items = count( $list );
		$list        = array_slice( $list, ( $page - 1 ) * self::PER_PAGE, self::PER_PAGE );

		return rest_ensure_response(
			array(
				'days'    => $days,
				'since'   => mysql_to_rfc3339( $since ),
				'totals'  => $tot,
				'daily'   => $daily,
				'hourly'  => $hourly,
				'by_type' => $by_type,
				'items'   => $list,
				'total'   => $total_items,
				'pages'   => max( 1, (int) ceil( $total_items / self::PER_PAGE ) ),
			)
		);
	}

	/**
	 * GET /admin/quotes/weekly.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function weekly( $request ) {
		$err = self::unavailable();
		if ( $err ) {
			return $err;
		}
		global $wpdb;
		$tz   = wp_timezone();
		$days = min( 31, max( 1, absint( $request->get_param( 'days' ) ? $request->get_param( 'days' ) : 7 ) ) );
		$endp = (string) $request->get_param( 'end' );
		$end  = preg_match( '/^\d{4}-\d{2}-\d{2}$/', $endp ) ? DateTimeImmutable::createFromFormat( '!Y-m-d', $endp, $tz ) : false;
		if ( ! $end ) {
			$end = ( new DateTimeImmutable( 'now', $tz ) )->setTime( 0, 0 );
		}
		$start = $end->modify( '-' . ( $days - 1 ) . ' days' );
		$from  = $start->format( 'Y-m-d 00:00:00' );
		$to    = $end->format( 'Y-m-d 23:59:59' );
		$sort  = sanitize_key( (string) $request->get_param( 'sort' ) );

		// published in the window …
		$ids = get_posts(
			array(
				'post_type'      => self::POST_TYPE,
				'post_status'    => 'publish',
				'posts_per_page' => 200,
				'fields'         => 'ids',
				'no_found_rows'  => true,
				'date_query'     => array(
					array(
						'after'     => $from,
						'before'    => $to,
						'inclusive' => true,
					),
				),
			)
		);
		// … or voted on in it
		$t = self::table();
		if ( $t ) {
			$voted = $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT post_id FROM $t WHERE created_at >= %s AND created_at <= %s", $from, $to ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.DirectDatabaseQuery
			$ids   = array_values( array_unique( array_merge( array_map( 'intval', $ids ), array_map( 'intval', (array) $voted ) ) ) );
		}
		$all   = self::counts( $ids );
		$win   = self::counts( $ids, $from, $to );
		$items = array();
		foreach ( $ids as $id ) {
			$p = get_post( $id );
			if ( ! $p || self::POST_TYPE !== $p->post_type || 'publish' !== $p->post_status ) {
				continue;
			}
			$w  = isset( $win[ $id ] ) ? $win[ $id ]['a'] + $win[ $id ]['b'] : 0;
			$it = self::item( $p, isset( $all[ $id ] ) ? $all[ $id ] : array(), $w );
			$it['week_votes']   = $w;
			$it['in_week']      = $p->post_date >= $from && $p->post_date <= $to;
			$items[]            = $it;
		}
		usort(
			$items,
			function ( $x, $y ) use ( $sort ) {
				if ( 'recent' === $sort ) {
					return strcmp( $y['date'], $x['date'] );
				}
				if ( 'views' === $sort ) {
					return $y['reach']['views'] - $x['reach']['views'];
				}
				$d = $y['week_votes'] - $x['week_votes'];
				return $d ? $d : $y['reach']['views'] - $x['reach']['views'];
			}
		);
		return rest_ensure_response(
			array(
				'from'  => $start->format( 'Y-m-d' ),
				'to'    => $end->format( 'Y-m-d' ),
				'days'  => $days,
				'items' => array_slice( $items, 0, 30 ),
				'total' => count( $items ),
			)
		);
	}
}
