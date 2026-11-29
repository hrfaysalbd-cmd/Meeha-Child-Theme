<?php
/**
 * দেশচিত্র input for the publisher app (1.10.0).
 *
 * The data, rules and storage live in the Meeha theme (inc/deshchitro, theme 2.4.7+); this class only exposes the
 * theme's input sheet to the app's JWT login:
 *
 *   GET    /admin/deshchitro?date=Y-m-d     sheet for one day (config, geography, saved values, the day's news)
 *   POST   /admin/deshchitro {date, status, data}
 *   DELETE /admin/deshchitro?date=Y-m-d
 *   GET    /admin/deshchitro/fields         (1.12.0) the per-post input under the news editor: active indicators +
 *                                           title keywords. Posts carry their counts as `dc` (see NROS_Editorial).
 *
 *   r51 (1.33.0) — the automatic desk ("মিহার চোখে দেশচিত্র", theme 2.8.1+):
 *   GET  /admin/deshchitro/auto            status, types (with words), price rows (with feeds), last builds
 *   POST /admin/deshchitro/config          {indicators?, economy?, auto?, live?} whole lists
 *   POST /admin/deshchitro/rebuild         {scope: yesterday|all|day|from, date?}
 *   POST /admin/deshchitro/feeds/test      {feed, pick} → value found (nothing saved)
 *   POST /admin/deshchitro/feeds/run       read every feed now
 *
 * Staff only (edit_others_posts). Without the theme module every call answers 501 with a clear message.
 *
 * @package NewsroomOS
 */

defined( 'ABSPATH' ) || exit;

class NROS_Deshchitro {

	/** Registers routes. */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}

	/** Routes. */
	public static function register_routes() {
		register_rest_route(
			NROS_API_NS,
			'/admin/deshchitro',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'get_sheet' ),
					'permission_callback' => array( 'NROS_Core', 'require_staff' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'save' ),
					'permission_callback' => array( 'NROS_Core', 'require_staff' ),
				),
				array(
					'methods'             => 'DELETE',
					'callback'            => array( __CLASS__, 'delete' ),
					'permission_callback' => array( 'NROS_Core', 'require_staff' ),
				),
			)
		);
		register_rest_route(
			NROS_API_NS,
			'/admin/deshchitro/fields',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'fields' ),
				'permission_callback' => array( 'NROS_Core', 'require_staff' ),
			)
		);
		$routes = array(
			'/admin/deshchitro/auto'       => array( 'GET', 'auto_status' ),
			'/admin/deshchitro/config'     => array( 'POST', 'auto_config' ),
			'/admin/deshchitro/rebuild'    => array( 'POST', 'auto_rebuild' ),
			'/admin/deshchitro/feeds/test' => array( 'POST', 'feed_test' ),
			'/admin/deshchitro/feeds/run'  => array( 'POST', 'feeds_run' ),
		);
		foreach ( $routes as $path => $def ) {
			register_rest_route(
				NROS_API_NS,
				$path,
				array(
					'methods'             => $def[0],
					'callback'            => array( __CLASS__, $def[1] ),
					'permission_callback' => array( 'NROS_Core', 'require_staff' ),
				)
			);
		}
	}

	/**
	 * Theme has the r51 automatic desk?
	 *
	 * @return true|WP_Error
	 */
	private static function auto_ready() {
		if ( function_exists( 'meeha_dc_auto_status' ) ) {
			return true;
		}
		return new WP_Error( 'nros_deshchitro_auto', 'স্বয়ংক্রিয় দেশচিত্রের জন্য মিহা থিম ২.৮.১ বা নতুন সংস্করণ লাগবে।', array( 'status' => 501 ) );
	}

	/** GET auto. */
	public static function auto_status() {
		$ok = self::auto_ready();
		return is_wp_error( $ok ) ? $ok : meeha_dc_auto_status();
	}

	/**
	 * POST config.
	 *
	 * @param WP_REST_Request $r Request.
	 */
	public static function auto_config( $r ) {
		$ok = self::auto_ready();
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		$in = array();
		foreach ( array( 'indicators', 'economy', 'auto', 'live' ) as $k ) {
			if ( null !== $r->get_param( $k ) ) {
				$in[ $k ] = $r->get_param( $k );
			}
		}
		return meeha_dc_auto_save_config( $in );
	}

	/**
	 * POST rebuild. "all"/"from" start a background rebuild and run its first days now; call again to go on.
	 *
	 * @param WP_REST_Request $r Request.
	 */
	public static function auto_rebuild( $r ) {
		$ok = self::auto_ready();
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		$scope = sanitize_key( (string) $r->get_param( 'scope' ) );
		$date  = (string) $r->get_param( 'date' );
		$res   = array();
		if ( 'day' === $scope && meeha_dc_is_date( $date ) ) {
			$res = meeha_dc_auto_build_day( $date );
		} elseif ( 'all' === $scope || 'from' === $scope ) {
			meeha_dc_auto_backfill_start( 'from' === $scope ? $date : '' );
			$res = meeha_dc_auto_backfill_step( 10 );
		} elseif ( 'continue' === $scope ) {
			$res = meeha_dc_auto_backfill_step( 15 );
		} else {
			$res = meeha_dc_auto_build_day( meeha_dc_shift( meeha_dc_today(), -1 ) );
		}
		return array(
			'result' => $res,
			'status' => meeha_dc_auto_status(),
		);
	}

	/**
	 * POST feeds/test.
	 *
	 * @param WP_REST_Request $r Request.
	 */
	public static function feed_test( $r ) {
		$ok = self::auto_ready();
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		$url = esc_url_raw( trim( (string) $r->get_param( 'feed' ) ) );
		if ( ! $url ) {
			return new WP_Error( 'nros_feed', 'ফিডের লিংক দিন।', array( 'status' => 400 ) );
		}
		$body = meeha_dc_feed_get( $url );
		if ( is_wp_error( $body ) ) {
			return array(
				'ok'  => false,
				'err' => $body->get_error_message(),
			);
		}
		$got           = meeha_dc_feed_pick( $body, sanitize_text_field( (string) $r->get_param( 'pick' ) ) );
		$got['sample'] = mb_substr( meeha_dc_feed_text( $body ), 0, 300 );
		return $got;
	}

	/** POST feeds/run. */
	public static function feeds_run() {
		$ok = self::auto_ready();
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		meeha_dc_feeds_run();
		return meeha_dc_auto_status();
	}

	/**
	 * GET fields: what the post editor's দেশচিত্র box shows. Never an error — an older theme just says unavailable.
	 *
	 * @return array
	 */
	public static function fields() {
		if ( ! function_exists( 'meeha_dc_sanitize_post_counts' ) ) {
			return array(
				'available'  => false,
				'indicators' => array(),
				'keywords'   => new stdClass(),
			);
		}
		$inds = array();
		foreach ( meeha_dc_active( 'indicators' ) as $r ) {
			$inds[] = array(
				'key'   => $r['key'],
				'label' => $r['label'],
				'short' => $r['short'],
				'icon'  => $r['icon'],
				'tone'  => $r['tone'],
			);
		}
		return array(
			'available'  => true,
			'indicators' => $inds,
			'keywords'   => (object) meeha_dc_keywords(),
			'live'       => function_exists( 'meeha_dc_live_on' ) && meeha_dc_live_on(),
			'pageUrl'    => meeha_dc_page_url(),
		);
	}

	/**
	 * Theme module present?
	 *
	 * @return true|WP_Error
	 */
	private static function ready() {
		if ( function_exists( 'meeha_dc_sheet' ) && function_exists( 'meeha_dc_save_day' ) ) {
			return true;
		}
		return new WP_Error( 'nros_deshchitro_theme', 'দেশচিত্রের জন্য মিহা থিম ২.৪.৭ বা নতুন সংস্করণ চালু থাকতে হবে।', array( 'status' => 501 ) );
	}

	/**
	 * GET.
	 *
	 * @param WP_REST_Request $r Request.
	 * @return array|WP_Error
	 */
	public static function get_sheet( $r ) {
		$ok = self::ready();
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		return meeha_dc_sheet( (string) $r->get_param( 'date' ) );
	}

	/**
	 * POST.
	 *
	 * @param WP_REST_Request $r Request.
	 * @return array|WP_Error
	 */
	public static function save( $r ) {
		$ok = self::ready();
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		$user = NROS_Auth::get_user_from_request( $r );
		$day  = (string) $r->get_param( 'date' );
		$res  = meeha_dc_save_day( $day, (array) $r->get_param( 'data' ), (string) $r->get_param( 'status' ), $user && ! is_wp_error( $user ) ? (int) $user->ID : 0 );
		return is_wp_error( $res ) ? $res : meeha_dc_sheet( $day );
	}

	/**
	 * DELETE.
	 *
	 * @param WP_REST_Request $r Request.
	 * @return array|WP_Error
	 */
	public static function delete( $r ) {
		$ok = self::ready();
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		$day = (string) $r->get_param( 'date' );
		meeha_dc_delete_day( $day );
		return meeha_dc_sheet( $day );
	}
}
