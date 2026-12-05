<?php
/**
 * NROS_Interviews — সাক্ষাৎকার (r56 / newsroom-os 1.36.0, DB 22).
 *
 * Two ways to interview someone without sitting with them:
 *
 *  - ফর্ম (অনলাইন সাক্ষাৎকার): the desk writes the questions (from ready-made sets or its own), plus the
 *    pictures it wants at the end ("ঘটনার ছবি"). One link can go to many people. Each person gives
 *    name, পরিচয় and a photo, presses "প্রস্তুত", and gets the questions one at a time; every answer is
 *    saved the moment it is written (a lost connection loses nothing), then the photos, then
 *    "ধন্যবাদ {নাম} …". Each person's answers are one session.
 *  - লাইভ: one link, one guest. The journalist sends questions from the publisher app's console and
 *    the guest answers in a chat; both sides see "লিখছেন…" and whether the other is there.
 *
 * Either kind ends up as the same thing: a session with a list of question/answer items. The theme
 * shows it with one design ([meeha_interview id="…"]); a live one keeps updating on the reader's
 * page. Only sessions the desk marks public are ever shown; hidden items never leave the desk.
 *
 * Privacy: the guest's phone stays with the desk (never in a public payload); photos are re-encoded
 * on arrival so EXIF/GPS is gone (NROS_Tips::strip_metadata) and saved under random names; the IP
 * is never stored, only a keyed hash for the rate limit.
 *
 * Routes (nros/v1):
 *   GET    /iv/open?t=                       public — the interview behind a link
 *   POST   /iv/start                         public (origin-checked) — name, role, phone, photo → session token
 *   GET    /iv/me?s=                         public — the session (resume after a reload)
 *   POST   /iv/answer                        public — {s, k, text}
 *   POST   /iv/photo                         public — {s, k, file}
 *   POST   /iv/photo/remove                  public — {s, id}
 *   POST   /iv/submit                        public — {s}
 *   GET    /iv/feed?s=&since=                public — live: new messages, typing, host online
 *   POST   /iv/say                           public — live: {s, text}
 *   POST   /iv/typing                        public — live: {s}
 *   GET    /iv/view/{id}?since=              public — a public session as the site shows it
 *   GET    /admin/iv                         staff — interviews
 *   POST   /admin/iv                         staff — create (a live one gets its session at once)
 *   GET    /admin/iv/{id}                    staff — one, with its sessions
 *   PATCH  /admin/iv/{id}                    staff
 *   DELETE /admin/iv/{id}                    staff — with its sessions and items (photos stay in the library)
 *   POST   /admin/iv/{id}/relink             staff — a new link (the old one stops working)
 *   GET    /admin/iv-sessions                staff — every session (filter: review, kind, iv)
 *   GET    /admin/iv-sessions/{id}           staff — one, all items (marks it read)
 *   PATCH  /admin/iv-sessions/{id}           staff — review / public / guest name & role
 *   DELETE /admin/iv-sessions/{id}           staff
 *   GET    /admin/iv-sessions/{id}/feed      staff — live console poll
 *   POST   /admin/iv-sessions/{id}/say       staff — a question (or any message) from the journalist
 *   POST   /admin/iv-sessions/{id}/typing    staff
 *   POST   /admin/iv-sessions/{id}/end       staff — ends a live interview
 *   POST   /admin/iv-sessions/{id}/draft     staff — a draft post with the interview in it
 *   PATCH  /admin/iv-items/{id}              staff — edit the shown text / hide
 *   GET    /admin/iv-settings                staff — {correspondents}
 *   POST   /admin/iv-settings                publisher — open it to correspondents (off by default)
 *
 * Access (Hafiz): Publisher and Editor ("staff" above). Correspondents only when the publisher turns
 * it on, and then only for interviews they made themselves.
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NROS_Interviews {

	const MAX_PHOTO        = 12 * MB_IN_BYTES;
	const MAX_PHOTOS       = 20;
	const MAX_ANSWER       = 8000;
	const MAX_SAY          = 4000;
	const TYPING_SECONDS   = 6;
	const ONLINE_SECONDS   = 15;
	const CODE_ABC         = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	const DEFAULT_THANKS   = 'ধন্যবাদ {নাম}, আপনার সাক্ষাৎকারটি গ্রহণ করা হয়েছে। কোনো তথ্যের প্রয়োজন হলে আবার যোগাযোগ করা হবে।';
	const SEQ_PHOTOS       = 9000;

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
	}

	// ------------------------------------------------------------------
	// tables
	// ------------------------------------------------------------------

	public static function t( $name = '' ) {
		global $wpdb;
		return $wpdb->prefix . 'nros_iv' . ( $name ? '_' . $name : '' );
	}

	public static function schema( $c ) {
		$t = self::t();
		$s = self::t( 'sessions' );
		$i = self::t( 'items' );
		return array(
			"CREATE TABLE {$t} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			kind VARCHAR(10) NOT NULL DEFAULT 'form',
			token VARCHAR(20) NOT NULL,
			title VARCHAR(255) NOT NULL DEFAULT '',
			intro TEXT,
			questions LONGTEXT,
			photo_asks TEXT,
			ask_phone TINYINT(1) NOT NULL DEFAULT 1,
			ask_photo TINYINT(1) NOT NULL DEFAULT 1,
			thanks TEXT,
			status VARCHAR(10) NOT NULL DEFAULT 'open',
			closes_at DATETIME NULL,
			host_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			host_name VARCHAR(190) NOT NULL DEFAULT '',
			host_role VARCHAR(190) NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY token (token),
			KEY kind (kind),
			KEY host_id (host_id)
		) {$c};",
			"CREATE TABLE {$s} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			iv_id BIGINT UNSIGNED NOT NULL,
			kind VARCHAR(10) NOT NULL DEFAULT 'form',
			token CHAR(32) NOT NULL,
			claimed TINYINT(1) NOT NULL DEFAULT 0,
			guest_name VARCHAR(190) NOT NULL DEFAULT '',
			guest_role VARCHAR(255) NOT NULL DEFAULT '',
			guest_phone VARCHAR(40) NOT NULL DEFAULT '',
			guest_photo_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			status VARCHAR(12) NOT NULL DEFAULT 'answering',
			review VARCHAR(10) NOT NULL DEFAULT 'new',
			is_public TINYINT(1) NOT NULL DEFAULT 0,
			unread TINYINT(1) NOT NULL DEFAULT 0,
			post_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			ip_hash CHAR(40) NOT NULL DEFAULT '',
			last_guest_at DATETIME NULL,
			last_host_at DATETIME NULL,
			typing_guest_at DATETIME NULL,
			typing_host_at DATETIME NULL,
			created_at DATETIME NOT NULL,
			started_at DATETIME NULL,
			submitted_at DATETIME NULL,
			ended_at DATETIME NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY token (token),
			KEY iv_id (iv_id),
			KEY review (review),
			KEY status (status)
		) {$c};",
			"CREATE TABLE {$i} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			session_id BIGINT UNSIGNED NOT NULL,
			role VARCHAR(6) NOT NULL DEFAULT 'guest',
			q_key VARCHAR(24) NOT NULL DEFAULT '',
			seq INT NOT NULL DEFAULT 0,
			body TEXT,
			body_edit TEXT,
			photos TEXT,
			hidden TINYINT(1) NOT NULL DEFAULT 0,
			user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY session_id (session_id),
			KEY q_key (q_key)
		) {$c};",
		);
	}

	protected static function ready() {
		global $wpdb;
		static $ok = null;
		if ( null === $ok ) {
			$ok = (bool) $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', self::t( 'items' ) ) );
		}
		return $ok;
	}

	// ------------------------------------------------------------------
	// routes
	// ------------------------------------------------------------------

	public static function routes() {
		$ns   = NROS_API_NS;
		$open = '__return_true';
		$stf  = array( __CLASS__, 'can_use' );
		$pub  = array( 'NROS_Core', 'require_publisher' );
		$r    = function ( $path, $method, $cb, $perm ) use ( $ns ) {
			register_rest_route( $ns, $path, array( 'methods' => $method, 'callback' => array( __CLASS__, $cb ), 'permission_callback' => $perm ) );
		};
		$r( '/iv/open', 'GET', 'open', $open );
		$r( '/iv/start', 'POST', 'start', $open );
		$r( '/iv/me', 'GET', 'me', $open );
		$r( '/iv/answer', 'POST', 'answer', $open );
		$r( '/iv/photo', 'POST', 'photo', $open );
		$r( '/iv/photo/remove', 'POST', 'photo_remove', $open );
		$r( '/iv/submit', 'POST', 'submit', $open );
		$r( '/iv/feed', 'GET', 'guest_feed', $open );
		$r( '/iv/say', 'POST', 'guest_say', $open );
		$r( '/iv/typing', 'POST', 'guest_typing', $open );
		$r( '/iv/view/(?P<id>\d+)', 'GET', 'view', $open );

		$r( '/admin/iv', 'GET', 'admin_list', $stf );
		$r( '/admin/iv', 'POST', 'admin_create', $stf );
		$r( '/admin/iv/(?P<id>\d+)', 'GET', 'admin_get', $stf );
		$r( '/admin/iv/(?P<id>\d+)', 'PATCH', 'admin_update', $stf );
		$r( '/admin/iv/(?P<id>\d+)', 'DELETE', 'admin_delete', $stf );
		$r( '/admin/iv/(?P<id>\d+)/relink', 'POST', 'admin_relink', $stf );
		$r( '/admin/iv-sessions', 'GET', 'admin_sessions', $stf );
		$r( '/admin/iv-sessions/(?P<id>\d+)', 'GET', 'admin_session', $stf );
		$r( '/admin/iv-sessions/(?P<id>\d+)', 'PATCH', 'admin_session_update', $stf );
		$r( '/admin/iv-sessions/(?P<id>\d+)', 'DELETE', 'admin_session_delete', $stf );
		$r( '/admin/iv-sessions/(?P<id>\d+)/feed', 'GET', 'host_feed', $stf );
		$r( '/admin/iv-sessions/(?P<id>\d+)/say', 'POST', 'host_say', $stf );
		$r( '/admin/iv-sessions/(?P<id>\d+)/typing', 'POST', 'host_typing', $stf );
		$r( '/admin/iv-sessions/(?P<id>\d+)/end', 'POST', 'host_end', $stf );
		$r( '/admin/iv-sessions/(?P<id>\d+)/draft', 'POST', 'admin_draft', $stf );
		$r( '/admin/iv-items/(?P<id>\d+)', 'PATCH', 'admin_item_update', $stf );
		$r( '/admin/iv-settings', 'GET', 'settings_get', $stf );
		$r( '/admin/iv-settings', 'POST', 'settings_set', $pub );
	}

	// ------------------------------------------------------------------
	// small helpers
	// ------------------------------------------------------------------

	protected static function now() {
		return current_time( 'mysql' );
	}

	protected static function iso( $local ) {
		return $local ? mysql_to_rfc3339( get_gmt_from_date( $local ) ) . 'Z' : null;
	}

	protected static function bn( $v ) {
		return NROS_Core::bn_digits( $v );
	}

	/** "৪ ডিসেম্বর ২০২৬, বিকাল ২:১২" */
	public static function bn_when( $local, $with_date = true ) {
		if ( ! $local ) {
			return '';
		}
		$ts = strtotime( $local );
		$m  = array( 'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর' );
		$h  = (int) gmdate( 'G', $ts );
		$pd = $h < 5 ? 'রাত' : ( $h < 12 ? 'সকাল' : ( $h < 15 ? 'দুপুর' : ( $h < 18 ? 'বিকাল' : ( $h < 20 ? 'সন্ধ্যা' : 'রাত' ) ) ) );
		$t  = $pd . ' ' . self::bn( ( $h % 12 ) ? $h % 12 : 12 ) . ':' . self::bn( gmdate( 'i', $ts ) );
		if ( ! $with_date ) {
			return $t;
		}
		return self::bn( gmdate( 'j', $ts ) ) . ' ' . $m[ (int) gmdate( 'n', $ts ) - 1 ] . ' ' . self::bn( gmdate( 'Y', $ts ) ) . ', ' . $t;
	}

	protected static function ip_hash() {
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? trim( sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) ) : '';
		return sha1( wp_salt( 'nonce' ) . '|nros-iv|' . $ip );
	}

	/** Public POSTs come from the website (or the apps): Origin, else Referer, must name an allowed host. */
	protected static function origin_ok( $request ) {
		$hosts = array( wp_parse_url( home_url(), PHP_URL_HOST ), wp_parse_url( site_url(), PHP_URL_HOST ) );
		foreach ( NROS_Core::allowed_origins() as $o ) {
			$hosts[] = wp_parse_url( $o, PHP_URL_HOST );
		}
		$hosts  = array_filter( array_map( 'strtolower', (array) apply_filters( 'nros_tips_allowed_hosts', $hosts ) ) );
		$origin = (string) $request->get_header( 'origin' );
		if ( '' === $origin || 'null' === $origin ) {
			$origin = (string) $request->get_header( 'referer' );
		}
		$host = strtolower( (string) wp_parse_url( $origin, PHP_URL_HOST ) );
		if ( '' === $host ) {
			return false;
		}
		$port = wp_parse_url( $origin, PHP_URL_PORT );
		$home = wp_parse_url( home_url() );
		if ( $port && isset( $home['host'] ) && strtolower( $home['host'] ) === $host ) {
			return isset( $home['port'] ) && (int) $home['port'] === (int) $port;
		}
		return in_array( $host, $hosts, true );
	}

	protected static function err( $code, $msg, $status = 400 ) {
		return new WP_Error( 'nros_iv_' . $code, $msg, array( 'status' => $status ) );
	}

	/** A response no cache (LiteSpeed, a CDN, the browser) may keep. */
	protected static function fresh( $data ) {
		$res = rest_ensure_response( $data );
		$res->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0' );
		$res->header( 'X-LiteSpeed-Cache-Control', 'no-cache' );
		do_action( 'litespeed_control_set_nocache', 'meeha interview' );
		return $res;
	}

	/** Sliding-window rate limit; true when one more is allowed (and counts it). */
	protected static function allow( $key, $max, $window ) {
		$k = 'nros_iv_rl_' . md5( $key );
		$h = get_transient( $k );
		$h = is_array( $h ) ? $h : array();
		$h = array_values( array_filter( $h, function ( $t ) use ( $window ) { return time() - (int) $t < $window; } ) );
		if ( count( $h ) >= $max ) {
			return false;
		}
		$h[] = time();
		set_transient( $k, $h, $window );
		return true;
	}

	protected static function new_form_token() {
		global $wpdb;
		$abc = self::CODE_ABC;
		for ( $try = 0; $try < 10; $try++ ) {
			$s = '';
			for ( $i = 0; $i < 10; $i++ ) {
				$s .= $abc[ random_int( 0, strlen( $abc ) - 1 ) ];
			}
			if ( ! $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . self::t() . ' WHERE token = %s', $s ) ) ) { // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
				return $s;
			}
		}
		return strtoupper( wp_generate_password( 12, false ) );
	}

	protected static function new_session_token() {
		return bin2hex( random_bytes( 16 ) );
	}

	protected static function clean_text( $s, $max ) {
		$s = (string) $s;
		$s = wp_check_invalid_utf8( $s );
		$s = str_replace( array( "\r\n", "\r" ), "\n", $s );
		$s = wp_strip_all_tags( $s );
		$s = preg_replace( "/\n{3,}/", "\n\n", $s );
		return trim( mb_substr( $s, 0, $max ) );
	}

	protected static function link_of( $iv ) {
		return add_query_arg( 't', $iv['token'], home_url( '/interview/' ) );
	}

	protected static function iv_row( $id ) {
		global $wpdb;
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t() . ' WHERE id = %d', $id ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	protected static function iv_by_token( $token ) {
		global $wpdb;
		$token = strtoupper( preg_replace( '/[^A-Za-z0-9]/', '', (string) $token ) );
		if ( strlen( $token ) < 8 ) {
			return null;
		}
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t() . ' WHERE token = %s', $token ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	protected static function session_row( $id ) {
		global $wpdb;
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'sessions' ) . ' WHERE id = %d', $id ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	protected static function session_by_token( $token ) {
		global $wpdb;
		$token = strtolower( preg_replace( '/[^a-f0-9]/i', '', (string) $token ) );
		if ( 32 !== strlen( $token ) ) {
			return null;
		}
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'sessions' ) . ' WHERE token = %s', $token ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	protected static function touch_session( $id, $data ) {
		global $wpdb;
		$wpdb->update( self::t( 'sessions' ), $data, array( 'id' => (int) $id ) );
	}

	protected static function decode_list( $json ) {
		$v = json_decode( (string) $json, true );
		return is_array( $v ) ? $v : array();
	}

	/** Questions as stored: [{k, text, long, required, hint}] (keys made here when missing). */
	protected static function clean_questions( $raw ) {
		$out  = array();
		$seen = array();
		foreach ( (array) $raw as $q ) {
			if ( ! is_array( $q ) ) {
				continue;
			}
			$text = self::clean_text( $q['text'] ?? '', 600 );
			if ( '' === $text ) {
				continue;
			}
			$k = preg_replace( '/[^a-z0-9]/', '', strtolower( (string) ( $q['k'] ?? '' ) ) );
			if ( '' === $k || isset( $seen[ $k ] ) ) {
				$k = 'q' . strtolower( wp_generate_password( 6, false ) );
			}
			$seen[ $k ] = true;
			$out[]      = array(
				'k'        => substr( $k, 0, 20 ),
				'text'     => $text,
				'long'     => ! empty( $q['long'] ),
				'required' => ! empty( $q['required'] ),
				'hint'     => self::clean_text( $q['hint'] ?? '', 300 ),
			);
			if ( count( $out ) >= 40 ) {
				break;
			}
		}
		return $out;
	}

	/** Pictures asked for at the end: [{k, label, hint, max, required}]. */
	protected static function clean_photo_asks( $raw ) {
		$out  = array();
		$seen = array();
		foreach ( (array) $raw as $p ) {
			if ( ! is_array( $p ) ) {
				continue;
			}
			$label = self::clean_text( $p['label'] ?? '', 120 );
			if ( '' === $label ) {
				continue;
			}
			$k = preg_replace( '/[^a-z0-9]/', '', strtolower( (string) ( $p['k'] ?? '' ) ) );
			if ( '' === $k || isset( $seen[ $k ] ) ) {
				$k = 'p' . strtolower( wp_generate_password( 6, false ) );
			}
			$seen[ $k ] = true;
			$out[]      = array(
				'k'        => substr( $k, 0, 20 ),
				'label'    => $label,
				'hint'     => self::clean_text( $p['hint'] ?? '', 300 ),
				'max'      => max( 1, min( 10, (int) ( $p['max'] ?? 3 ) ) ),
				'required' => ! empty( $p['required'] ),
			);
			if ( count( $out ) >= 5 ) {
				break;
			}
		}
		return $out;
	}

	/** Whether a form still takes answers. */
	protected static function is_open( $iv ) {
		if ( 'open' !== $iv['status'] ) {
			return false;
		}
		return empty( $iv['closes_at'] ) || strtotime( $iv['closes_at'] ) > strtotime( self::now() );
	}

	protected static function photo_of( $aid, $size = 'medium_large' ) {
		$aid = (int) $aid;
		if ( ! $aid || 'attachment' !== get_post_type( $aid ) ) {
			return null;
		}
		$u = wp_get_attachment_image_url( $aid, $size );
		$f = wp_get_attachment_image_url( $aid, 'large' );
		return $u ? array( 'id' => $aid, 'url' => (string) $u, 'full' => (string) ( $f ? $f : $u ) ) : null;
	}

	protected static function host_photo( $iv ) {
		$uid = (int) $iv['host_id'];
		return $uid && class_exists( 'NROS_Media' ) ? (string) NROS_Media::avatar_url( $uid ) : '';
	}

	protected static function recent( $local, $seconds ) {
		return $local && ( strtotime( self::now() ) - strtotime( $local ) ) <= $seconds;
	}

	// ------------------------------------------------------------------
	// photos
	// ------------------------------------------------------------------

	/**
	 * One uploaded picture into the media library: images only, size-checked, metadata gone, a random
	 * file name (the person's name never ends up in a URL).
	 *
	 * @return int|WP_Error Attachment id.
	 */
	protected static function store_photo( $f, $alt, $session_id ) {
		if ( empty( $f ) || ! isset( $f['tmp_name'] ) ) {
			return self::err( 'file', 'ছবি আসেনি, আবার চেষ্টা করুন।' );
		}
		if ( ! empty( $f['error'] ) ) {
			$big = in_array( (int) $f['error'], array( UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE ), true );
			return self::err( 'file', $big ? 'ছবিটি খুব বড়। সর্বোচ্চ ' . self::bn( (int) ( self::MAX_PHOTO / MB_IN_BYTES ) ) . ' এমবি হতে পারে।' : 'ছবি ঠিকমতো আসেনি, আবার চেষ্টা করুন।', $big ? 413 : 400 );
		}
		if ( ! is_uploaded_file( $f['tmp_name'] ) || (int) $f['size'] <= 0 ) {
			return self::err( 'file', 'ছবি আসেনি, আবার চেষ্টা করুন।' );
		}
		if ( (int) $f['size'] > self::MAX_PHOTO ) {
			return self::err( 'file', 'ছবিটি খুব বড়। সর্বোচ্চ ' . self::bn( (int) ( self::MAX_PHOTO / MB_IN_BYTES ) ) . ' এমবি হতে পারে।', 413 );
		}
		$mime = function_exists( 'mime_content_type' ) ? (string) mime_content_type( $f['tmp_name'] ) : '';
		if ( '' === $mime ) {
			$info = @getimagesize( $f['tmp_name'] ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
			$mime = $info ? (string) $info['mime'] : '';
		}
		$ext = array(
			'image/jpeg' => 'jpg',
			'image/png'  => 'png',
			'image/webp' => 'webp',
		);
		if ( ! isset( $ext[ $mime ] ) ) {
			return self::err( 'file', 'শুধু ছবি দেওয়া যাবে (JPG, PNG বা WebP)।', 415 );
		}
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';
		$tmp = wp_tempnam( 'iv.' . $ext[ $mime ] );
		if ( ! $tmp || ! @copy( $f['tmp_name'], $tmp ) ) { // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
			return self::err( 'file', 'ছবি রাখা যায়নি, আবার চেষ্টা করুন।', 500 );
		}
		if ( class_exists( 'NROS_Tips' ) ) {
			NROS_Tips::strip_metadata( $tmp, $mime );
		}
		$aid = media_handle_sideload(
			array(
				'name'     => 'iv-' . strtolower( wp_generate_password( 12, false ) ) . '.' . $ext[ $mime ],
				'tmp_name' => $tmp,
			),
			0,
			$alt
		);
		if ( is_wp_error( $aid ) ) {
			wp_delete_file( $tmp );
			return self::err( 'file', 'ছবি রাখা যায়নি: ' . $aid->get_error_message(), 500 );
		}
		update_post_meta( $aid, '_wp_attachment_image_alt', $alt );
		update_post_meta( $aid, '_nros_iv_session', (int) $session_id );
		return (int) $aid;
	}

	protected static function photo_count( $sid ) {
		global $wpdb;
		$n    = 0;
		$rows = $wpdb->get_col( $wpdb->prepare( 'SELECT photos FROM ' . self::t( 'items' ) . " WHERE session_id = %d AND photos <> ''", $sid ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		foreach ( $rows as $p ) {
			$n += count( self::decode_list( $p ) );
		}
		return $n;
	}

	// ------------------------------------------------------------------
	// items
	// ------------------------------------------------------------------

	protected static function items( $sid, $public = false, $since = 0 ) {
		global $wpdb;
		$sql = 'SELECT * FROM ' . self::t( 'items' ) . ' WHERE session_id = %d' . ( $public ? ' AND hidden = 0' : '' ) . ( $since ? ' AND id > %d' : '' ) . ' ORDER BY seq ASC, id ASC';
		$arg = $since ? array( $sid, $since ) : array( $sid );
		return $wpdb->get_results( $wpdb->prepare( $sql, $arg ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	/** One item for a screen. $desk adds the original text and the hidden flag. */
	protected static function item_out( $it, $desk = false ) {
		$photos = array();
		foreach ( self::decode_list( $it['photos'] ) as $aid ) {
			$p = self::photo_of( $aid );
			if ( $p ) {
				$photos[] = $p;
			}
		}
		$shown = null !== $it['body_edit'] && '' !== (string) $it['body_edit'] ? (string) $it['body_edit'] : (string) $it['body'];
		$out   = array(
			'id'      => (int) $it['id'],
			'role'    => $it['role'],
			'k'       => $it['q_key'],
			'kind'    => 0 === strpos( (string) $it['q_key'], 'p:' ) ? 'photos' : ( 'host' === $it['role'] ? 'q' : 'a' ),
			'text'    => $shown,
			'photos'  => $photos,
			'at'      => self::iso( $it['created_at'] ),
			'time_bn' => self::bn_when( $it['created_at'], false ),
		);
		if ( $desk ) {
			$out['original'] = (string) $it['body'];
			$out['edited']   = null !== $it['body_edit'] && '' !== (string) $it['body_edit'];
			$out['hidden']   = (bool) $it['hidden'];
		}
		return $out;
	}

	protected static function upsert_item( $sid, $role, $k, $seq, $body, $photos = null, $uid = 0 ) {
		global $wpdb;
		$t   = self::t( 'items' );
		$now = self::now();
		$id  = (int) $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$t} WHERE session_id = %d AND role = %s AND q_key = %s", $sid, $role, $k ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$row = array(
			'body'       => $body,
			'seq'        => (int) $seq,
			'updated_at' => $now,
		);
		if ( null !== $photos ) {
			$row['photos'] = wp_json_encode( array_values( array_map( 'intval', $photos ) ) );
		}
		if ( $id ) {
			$wpdb->update( $t, $row, array( 'id' => $id ) );
			return $id;
		}
		$wpdb->insert(
			$t,
			array_merge(
				array(
					'session_id' => (int) $sid,
					'role'       => $role,
					'q_key'      => $k,
					'photos'     => '',
					'hidden'     => 0,
					'user_id'    => (int) $uid,
					'created_at' => $now,
				),
				$row
			)
		);
		return (int) $wpdb->insert_id;
	}

	protected static function add_message( $sid, $role, $body, $photos = array(), $uid = 0 ) {
		global $wpdb;
		$now = self::now();
		$wpdb->insert(
			self::t( 'items' ),
			array(
				'session_id' => (int) $sid,
				'role'       => $role,
				'q_key'      => '',
				'seq'        => 0,
				'body'       => $body,
				'photos'     => $photos ? wp_json_encode( array_values( array_map( 'intval', $photos ) ) ) : '',
				'hidden'     => 0,
				'user_id'    => (int) $uid,
				'created_at' => $now,
				'updated_at' => $now,
			)
		);
		return (int) $wpdb->insert_id;
	}

	// ------------------------------------------------------------------
	// payloads
	// ------------------------------------------------------------------

	/** The interview as the person behind the link sees it (no desk details). */
	protected static function iv_public( $iv ) {
		return array(
			'kind'       => $iv['kind'],
			'title'      => $iv['title'],
			'intro'      => (string) $iv['intro'],
			'open'       => self::is_open( $iv ),
			'questions'  => 'form' === $iv['kind'] ? self::decode_list( $iv['questions'] ) : array(),
			'photo_asks' => 'form' === $iv['kind'] ? self::decode_list( $iv['photo_asks'] ) : array(),
			'ask_phone'  => (int) $iv['ask_phone'],
			'ask_photo'  => (int) $iv['ask_photo'],
			'host'       => array(
				'name'  => $iv['host_name'],
				'role'  => $iv['host_role'],
				'photo' => self::host_photo( $iv ),
			),
			'max_photo'  => self::MAX_PHOTO,
		);
	}

	/** A session for its guest (what they answered so far). */
	protected static function session_for_guest( $s, $iv ) {
		$answers = array();
		$photos  = array();
		$msgs    = array();
		foreach ( self::items( (int) $s['id'] ) as $it ) {
			if ( 'live' === $s['kind'] ) {
				$msgs[] = self::item_out( $it );
				continue;
			}
			if ( 'guest' !== $it['role'] ) {
				continue;
			}
			if ( 0 === strpos( $it['q_key'], 'p:' ) ) {
				$o                                 = self::item_out( $it );
				$photos[ substr( $it['q_key'], 2 ) ] = $o['photos'];
			} else {
				$answers[ $it['q_key'] ] = (string) $it['body'];
			}
		}
		return array(
			'status'   => $s['status'],
			'name'     => $s['guest_name'],
			'role'     => $s['guest_role'],
			'photo'    => self::photo_of( $s['guest_photo_id'], 'thumbnail' ),
			'answers'  => (object) $answers,
			'photos'   => (object) $photos,
			'messages' => $msgs,
			'last_id'  => $msgs ? (int) end( $msgs )['id'] : 0,
			'thanks'   => in_array( $s['status'], array( 'submitted', 'ended' ), true ) ? self::thanks_text( $iv, $s ) : '',
		);
	}

	protected static function thanks_text( $iv, $s ) {
		$t = trim( (string) $iv['thanks'] );
		$t = '' !== $t ? $t : self::DEFAULT_THANKS;
		return str_replace( array( '{নাম}', '{name}' ), $s['guest_name'] ? $s['guest_name'] : 'আপনাকে', $t );
	}

	/**
	 * A session the way the website shows it — used by the theme's [meeha_interview] and /iv/view.
	 * Returns null unless the desk made it public (hidden items and the phone never appear).
	 *
	 * @param int  $sid   Session id.
	 * @param int  $since Only items after this id.
	 * @param bool $force Draw it even when not public (a staff preview).
	 * @return array|null
	 */
	public static function public_payload( $sid, $since = 0, $force = false ) {
		if ( ! self::ready() ) {
			return null;
		}
		$s = self::session_row( (int) $sid );
		if ( ! $s || ( ! $force && ( ! (int) $s['is_public'] || 'rejected' === $s['review'] ) ) ) {
			return null;
		}
		$iv = self::iv_row( (int) $s['iv_id'] );
		if ( ! $iv ) {
			return null;
		}
		$items = array_map(
			function ( $it ) {
				return self::item_out( $it );
			},
			self::items( (int) $s['id'], true, (int) $since )
		);
		// a form's empty answers (skipped questions) are left out together with their question
		if ( 'form' === $s['kind'] ) {
			$has = array();
			foreach ( $items as $it ) {
				if ( 'guest' === $it['role'] && ( '' !== trim( $it['text'] ) || $it['photos'] ) ) {
					$has[ $it['k'] ] = true;
				}
			}
			$items = array_values(
				array_filter(
					$items,
					function ( $it ) use ( $has ) {
						return 'photos' === $it['kind'] ? ! empty( $it['photos'] ) : isset( $has[ $it['k'] ] );
					}
				)
			);
		}
		$live = 'live' === $s['kind'] && in_array( $s['status'], array( 'waiting', 'live' ), true );
		$when = $s['submitted_at'] ? $s['submitted_at'] : ( $s['started_at'] ? $s['started_at'] : $s['created_at'] );
		$typ  = '';
		if ( $live ) {
			$typ = self::recent( $s['typing_guest_at'], self::TYPING_SECONDS ) ? 'guest' : ( self::recent( $s['typing_host_at'], self::TYPING_SECONDS ) ? 'host' : '' );
		}
		$last = 0;
		foreach ( $items as $it ) {
			$last = max( $last, (int) $it['id'] );
		}
		return array(
			'id'      => (int) $s['id'],
			'kind'    => $s['kind'],
			'title'   => $iv['title'],
			'intro'   => (string) $iv['intro'],
			'live'    => $live,
			'status'  => $s['status'],
			'host'    => array(
				'name'  => $iv['host_name'],
				'role'  => $iv['host_role'],
				'photo' => self::host_photo( $iv ),
			),
			'guest'   => array(
				'name'  => $s['guest_name'],
				'role'  => $s['guest_role'],
				'photo' => self::photo_of( $s['guest_photo_id'], 'medium' ),
			),
			'date'    => self::iso( $when ),
			'date_bn' => self::bn_when( $when ),
			'ended_bn' => $s['ended_at'] ? self::bn_when( $s['ended_at'] ) : '',
			'typing'  => $typ,
			'items'   => $items,
			'last_id' => $last,
		);
	}

	// ------------------------------------------------------------------
	// public — the link
	// ------------------------------------------------------------------

	public static function open( $request ) {
		if ( ! self::ready() ) {
			return self::err( 'off', 'সাক্ষাৎকারের ব্যবস্থা এখনো চালু হয়নি।', 503 );
		}
		$iv = self::iv_by_token( $request->get_param( 't' ) );
		if ( ! $iv ) {
			return self::err( 'not_found', 'লিংকটি ঠিক নেই, অথবা সাক্ষাৎকারটি সরিয়ে নেওয়া হয়েছে।', 404 );
		}
		$out = self::iv_public( $iv );
		if ( 'live' === $iv['kind'] ) {
			global $wpdb;
			$s             = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'sessions' ) . ' WHERE iv_id = %d ORDER BY id DESC LIMIT 1', $iv['id'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			$out['taken']  = $s && (int) $s['claimed'];
			$out['ended']  = $s && 'ended' === $s['status'];
			$out['guest_name_hint'] = $s ? $s['guest_name'] : '';
		}
		return self::fresh( $out );
	}

	public static function start( $request ) {
		global $wpdb;
		if ( ! self::ready() ) {
			return self::err( 'off', 'সাক্ষাৎকারের ব্যবস্থা এখনো চালু হয়নি।', 503 );
		}
		if ( ! self::origin_ok( $request ) ) {
			return self::err( 'origin', 'এই ফর্মটি শুধু মিহা নিউজের ওয়েবসাইট থেকে পাঠানো যায়।', 403 );
		}
		if ( '' !== trim( (string) $request->get_param( 'website' ) ) ) {
			return self::err( 'spam', 'পাঠানো যায়নি।', 400 ); // honeypot
		}
		$iv = self::iv_by_token( $request->get_param( 't' ) );
		if ( ! $iv ) {
			return self::err( 'not_found', 'লিংকটি ঠিক নেই, অথবা সাক্ষাৎকারটি সরিয়ে নেওয়া হয়েছে।', 404 );
		}
		if ( ! self::is_open( $iv ) ) {
			return self::err( 'closed', 'এই সাক্ষাৎকারের সময় শেষ হয়ে গেছে।', 410 );
		}
		$ip = self::ip_hash();
		if ( ! self::allow( 'start|' . $ip, 15, HOUR_IN_SECONDS ) ) {
			return self::err( 'slow', 'অল্প সময়ে অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।', 429 );
		}
		$name  = self::clean_text( $request->get_param( 'name' ), 120 );
		$role  = self::clean_text( $request->get_param( 'role' ), 200 );
		$phone = preg_replace( '/[^0-9+\- ]/', '', strtr( (string) $request->get_param( 'phone' ), array( '০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9' ) ) );
		$phone = substr( trim( $phone ), 0, 30 );
		if ( mb_strlen( $name ) < 2 ) {
			return self::err( 'name', 'আপনার নাম লিখুন।' );
		}
		if ( 2 === (int) $iv['ask_phone'] && strlen( preg_replace( '/\D/', '', $phone ) ) < 10 ) {
			return self::err( 'phone', 'একটি ফোন নম্বর দিন।' );
		}
		$files = $request->get_file_params();
		$pf    = isset( $files['photo'] ) && UPLOAD_ERR_NO_FILE !== (int) ( $files['photo']['error'] ?? UPLOAD_ERR_NO_FILE ) ? $files['photo'] : null;
		if ( 2 === (int) $iv['ask_photo'] && ! $pf ) {
			return self::err( 'photo', 'আপনার একটি ছবি দিন।' );
		}

		$now = self::now();
		if ( 'live' === $iv['kind'] ) {
			$s = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'sessions' ) . ' WHERE iv_id = %d ORDER BY id DESC LIMIT 1', $iv['id'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			if ( ! $s ) {
				$s = self::new_session( $iv, 'waiting' );
			}
			if ( (int) $s['claimed'] ) {
				return self::err( 'taken', 'এই লিংক দিয়ে আগেই একজন যুক্ত হয়েছেন। নতুন লিংক চাইতে সাংবাদিকের সঙ্গে যোগাযোগ করুন।', 409 );
			}
			if ( 'ended' === $s['status'] ) {
				return self::err( 'closed', 'এই সাক্ষাৎকারটি শেষ হয়ে গেছে।', 410 );
			}
		} else {
			$s = self::new_session( $iv, 'answering' );
		}
		$photo_id = 0;
		if ( $pf ) {
			$photo_id = self::store_photo( $pf, $name, (int) $s['id'] );
			if ( is_wp_error( $photo_id ) ) {
				if ( 'form' === $iv['kind'] ) {
					$wpdb->delete( self::t( 'sessions' ), array( 'id' => (int) $s['id'] ) );
				}
				return $photo_id;
			}
		}
		self::touch_session(
			(int) $s['id'],
			array(
				'claimed'        => 1,
				'guest_name'     => $name,
				'guest_role'     => $role,
				'guest_phone'    => $phone,
				'guest_photo_id' => (int) $photo_id,
				'status'         => 'live' === $iv['kind'] ? 'live' : 'answering',
				'ip_hash'        => $ip,
				'started_at'     => $now,
				'last_guest_at'  => $now,
			)
		);
		if ( 'live' === $iv['kind'] ) {
			self::notify( (int) $iv['host_id'], 'iv_joined', $name . ' লাইভ সাক্ষাৎকারে যুক্ত হয়েছেন', $iv['title'], (int) $s['id'] );
		}
		$s = self::session_row( (int) $s['id'] );
		return self::fresh(
			array(
				's'       => $s['token'],
				'session' => self::session_for_guest( $s, $iv ),
			)
		);
	}

	protected static function new_session( $iv, $status ) {
		global $wpdb;
		$wpdb->insert(
			self::t( 'sessions' ),
			array(
				'iv_id'      => (int) $iv['id'],
				'kind'       => $iv['kind'],
				'token'      => self::new_session_token(),
				'claimed'    => 0,
				'status'     => $status,
				'review'     => 'new',
				'is_public'  => 0,
				'unread'     => 0,
				'created_at' => self::now(),
			)
		);
		return self::session_row( (int) $wpdb->insert_id );
	}

	/** The guest's session from ?s= / body s, with its interview. @return array|WP_Error [session, iv] */
	protected static function guest_session( $request, $need_origin = true ) {
		if ( ! self::ready() ) {
			return self::err( 'off', 'সাক্ষাৎকারের ব্যবস্থা এখনো চালু হয়নি।', 503 );
		}
		if ( $need_origin && ! self::origin_ok( $request ) ) {
			return self::err( 'origin', 'এই ফর্মটি শুধু মিহা নিউজের ওয়েবসাইট থেকে পাঠানো যায়।', 403 );
		}
		$s = self::session_by_token( $request->get_param( 's' ) );
		if ( ! $s ) {
			return self::err( 'session', 'আপনার সাক্ষাৎকারটি খুঁজে পাওয়া যায়নি। লিংকটি আবার খুলুন।', 404 );
		}
		$iv = self::iv_row( (int) $s['iv_id'] );
		if ( ! $iv ) {
			return self::err( 'not_found', 'সাক্ষাৎকারটি সরিয়ে নেওয়া হয়েছে।', 404 );
		}
		return array( $s, $iv );
	}

	public static function me( $request ) {
		$g = self::guest_session( $request, false );
		if ( is_wp_error( $g ) ) {
			return $g;
		}
		list( $s, $iv ) = $g;
		return self::fresh( self::session_for_guest( $s, $iv ) );
	}

	public static function answer( $request ) {
		$g = self::guest_session( $request );
		if ( is_wp_error( $g ) ) {
			return $g;
		}
		list( $s, $iv ) = $g;
		if ( 'answering' !== $s['status'] ) {
			return self::err( 'done', 'সাক্ষাৎকারটি আগেই জমা হয়ে গেছে।', 409 );
		}
		if ( ! self::allow( 'ans|' . $s['id'], 300, HOUR_IN_SECONDS ) ) {
			return self::err( 'slow', 'একটু পরে আবার চেষ্টা করুন।', 429 );
		}
		$k  = preg_replace( '/[^a-z0-9]/', '', strtolower( (string) $request->get_param( 'k' ) ) );
		$qs = self::decode_list( $iv['questions'] );
		$at = -1;
		foreach ( $qs as $i => $q ) {
			if ( $q['k'] === $k ) {
				$at = $i;
				break;
			}
		}
		if ( $at < 0 ) {
			return self::err( 'question', 'প্রশ্নটি পাওয়া যায়নি। পাতাটি আবার খুলুন।', 404 );
		}
		$text = self::clean_text( $request->get_param( 'text' ), self::MAX_ANSWER );
		// the question as it was asked (a later edit of the form does not change an answered interview)
		self::upsert_item( (int) $s['id'], 'host', $k, $at * 2, $qs[ $at ]['text'], null, (int) $iv['host_id'] );
		self::upsert_item( (int) $s['id'], 'guest', $k, $at * 2 + 1, $text );
		self::touch_session( (int) $s['id'], array( 'last_guest_at' => self::now() ) );
		return self::fresh( array( 'ok' => true, 'k' => $k ) );
	}

	public static function photo( $request ) {
		global $wpdb;
		$g = self::guest_session( $request );
		if ( is_wp_error( $g ) ) {
			return $g;
		}
		list( $s, $iv ) = $g;
		$live = 'live' === $s['kind'];
		if ( $live ? 'live' !== $s['status'] : 'answering' !== $s['status'] ) {
			return self::err( 'done', $live ? 'সাক্ষাৎকারটি শেষ হয়ে গেছে।' : 'সাক্ষাৎকারটি আগেই জমা হয়ে গেছে।', 409 );
		}
		if ( self::photo_count( (int) $s['id'] ) >= self::MAX_PHOTOS || ! self::allow( 'ph|' . $s['id'], 40, HOUR_IN_SECONDS ) ) {
			return self::err( 'many', 'আর ছবি দেওয়া যাবে না।', 429 );
		}
		$files = $request->get_file_params();
		$f     = $files['file'] ?? ( $files['photo'] ?? null );
		if ( $live ) {
			$aid = self::store_photo( $f, $s['guest_name'], (int) $s['id'] );
			if ( is_wp_error( $aid ) ) {
				return $aid;
			}
			$cap = self::clean_text( $request->get_param( 'text' ), 600 );
			$id  = self::add_message( (int) $s['id'], 'guest', $cap, array( $aid ) );
			self::touch_session( (int) $s['id'], array( 'last_guest_at' => self::now(), 'typing_guest_at' => null ) );
			return self::fresh( array( 'item' => self::item_out( array_merge( self::items_one( $id ) ) ) ) );
		}
		$k    = preg_replace( '/[^a-z0-9]/', '', strtolower( (string) $request->get_param( 'k' ) ) );
		$asks = self::decode_list( $iv['photo_asks'] );
		$ask  = null;
		$at   = 0;
		foreach ( $asks as $i => $a ) {
			if ( $a['k'] === $k ) {
				$ask = $a;
				$at  = $i;
				break;
			}
		}
		if ( ! $ask ) {
			return self::err( 'ask', 'ছবির ঘরটি পাওয়া যায়নি। পাতাটি আবার খুলুন।', 404 );
		}
		$cur  = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . self::t( 'items' ) . " WHERE session_id = %d AND role = 'guest' AND q_key = %s", $s['id'], 'p:' . $k ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		$list = $cur ? self::decode_list( self::items_one( $cur )['photos'] ) : array();
		if ( count( $list ) >= (int) $ask['max'] ) {
			return self::err( 'many', 'এখানে সর্বোচ্চ ' . self::bn( (int) $ask['max'] ) . 'টি ছবি দেওয়া যায়।', 409 );
		}
		$aid = self::store_photo( $f, $ask['label'] . ' — ' . $s['guest_name'], (int) $s['id'] );
		if ( is_wp_error( $aid ) ) {
			return $aid;
		}
		$list[] = $aid;
		self::upsert_item( (int) $s['id'], 'guest', 'p:' . $k, self::SEQ_PHOTOS + $at, $ask['label'], $list );
		self::touch_session( (int) $s['id'], array( 'last_guest_at' => self::now() ) );
		return self::fresh( array( 'photo' => self::photo_of( $aid, 'thumbnail' ), 'k' => $k ) );
	}

	protected static function items_one( $id ) {
		global $wpdb;
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'items' ) . ' WHERE id = %d', $id ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	public static function photo_remove( $request ) {
		global $wpdb;
		$g = self::guest_session( $request );
		if ( is_wp_error( $g ) ) {
			return $g;
		}
		list( $s ) = $g;
		if ( 'answering' !== $s['status'] ) {
			return self::err( 'done', 'সাক্ষাৎকারটি আগেই জমা হয়ে গেছে।', 409 );
		}
		$aid = (int) $request->get_param( 'id' );
		foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'items' ) . " WHERE session_id = %d AND role = 'guest' AND q_key LIKE %s", $s['id'], 'p:%' ), ARRAY_A ) as $it ) { // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			$list = array_map( 'intval', self::decode_list( $it['photos'] ) );
			if ( in_array( $aid, $list, true ) ) {
				$list = array_values( array_diff( $list, array( $aid ) ) );
				$wpdb->update( self::t( 'items' ), array( 'photos' => wp_json_encode( $list ), 'updated_at' => self::now() ), array( 'id' => (int) $it['id'] ) );
				if ( (int) get_post_meta( $aid, '_nros_iv_session', true ) === (int) $s['id'] ) {
					wp_delete_attachment( $aid, true );
				}
				return self::fresh( array( 'ok' => true ) );
			}
		}
		return self::err( 'photo', 'ছবিটি পাওয়া যায়নি।', 404 );
	}

	public static function submit( $request ) {
		$g = self::guest_session( $request );
		if ( is_wp_error( $g ) ) {
			return $g;
		}
		list( $s, $iv ) = $g;
		if ( 'answering' !== $s['status'] ) {
			return self::fresh( self::session_for_guest( $s, $iv ) ); // already in: same thank-you again
		}
		$me = self::session_for_guest( $s, $iv );
		foreach ( self::decode_list( $iv['questions'] ) as $i => $q ) {
			if ( ! empty( $q['required'] ) && '' === trim( (string) ( ( (array) $me['answers'] )[ $q['k'] ] ?? '' ) ) ) {
				return self::err( 'required', 'প্রশ্ন ' . self::bn( $i + 1 ) . '-এর উত্তর দেওয়া জরুরি।', 422 );
			}
		}
		foreach ( self::decode_list( $iv['photo_asks'] ) as $a ) {
			if ( ! empty( $a['required'] ) && empty( ( (array) $me['photos'] )[ $a['k'] ] ) ) {
				return self::err( 'required', '“' . $a['label'] . '” অংশে অন্তত একটি ছবি দিন।', 422 );
			}
		}
		$now = self::now();
		self::touch_session(
			(int) $s['id'],
			array(
				'status'        => 'submitted',
				'submitted_at'  => $now,
				'unread'        => 1,
				'last_guest_at' => $now,
			)
		);
		$n = count( array_filter( (array) $me['answers'], function ( $a ) { return '' !== trim( (string) $a ); } ) );
		self::notify( (int) $iv['host_id'], 'iv_submitted', $s['guest_name'] . ' সাক্ষাৎকার জমা দিয়েছেন', $iv['title'] . ' · ' . self::bn( $n ) . 'টি উত্তর', (int) $s['id'] );
		return self::fresh( self::session_for_guest( self::session_row( (int) $s['id'] ), $iv ) );
	}

	// ------------------------------------------------------------------
	// public — live chat, guest side
	// ------------------------------------------------------------------

	protected static function live_state( $s, $since, $for ) {
		$items = array_map(
			function ( $it ) {
				return self::item_out( $it );
			},
			self::items( (int) $s['id'], false, (int) $since )
		);
		$other = 'guest' === $for ? 'host' : 'guest';
		return array(
			'status'  => $s['status'],
			'items'   => $items,
			'typing'  => self::recent( $s[ 'typing_' . $other . '_at' ], self::TYPING_SECONDS ),
			'online'  => self::recent( $s[ 'last_' . $other . '_at' ], self::ONLINE_SECONDS ),
		);
	}

	public static function guest_feed( $request ) {
		$g = self::guest_session( $request, false );
		if ( is_wp_error( $g ) ) {
			return $g;
		}
		list( $s ) = $g;
		if ( 'live' !== $s['kind'] ) {
			return self::err( 'kind', 'এটি লাইভ সাক্ষাৎকার নয়।', 400 );
		}
		if ( 'live' === $s['status'] ) {
			self::touch_session( (int) $s['id'], array( 'last_guest_at' => self::now() ) );
		}
		return self::fresh( self::live_state( $s, (int) $request->get_param( 'since' ), 'guest' ) );
	}

	public static function guest_say( $request ) {
		$g = self::guest_session( $request );
		if ( is_wp_error( $g ) ) {
			return $g;
		}
		list( $s ) = $g;
		if ( 'live' !== $s['kind'] || 'live' !== $s['status'] ) {
			return self::err( 'done', 'সাক্ষাৎকারটি শেষ হয়ে গেছে।', 409 );
		}
		if ( ! self::allow( 'say|' . $s['id'], 150, 10 * MINUTE_IN_SECONDS ) ) {
			return self::err( 'slow', 'একটু ধীরে লিখুন।', 429 );
		}
		$text = self::clean_text( $request->get_param( 'text' ), self::MAX_SAY );
		if ( '' === $text ) {
			return self::err( 'empty', 'কিছু লিখুন।' );
		}
		$id = self::add_message( (int) $s['id'], 'guest', $text );
		self::touch_session( (int) $s['id'], array( 'last_guest_at' => self::now(), 'typing_guest_at' => null ) );
		return self::fresh( array( 'item' => self::item_out( self::items_one( $id ) ) ) );
	}

	public static function guest_typing( $request ) {
		$g = self::guest_session( $request );
		if ( is_wp_error( $g ) ) {
			return $g;
		}
		list( $s ) = $g;
		if ( 'live' === $s['status'] ) {
			$now = self::now();
			self::touch_session( (int) $s['id'], array( 'typing_guest_at' => $now, 'last_guest_at' => $now ) );
		}
		return self::fresh( array( 'ok' => true ) );
	}

	/** GET /iv/view/{id} — a public session for the reader's page (live ones are polled). */
	public static function view( $request ) {
		$id    = (int) $request['id'];
		$since = (int) $request->get_param( 'since' );
		$key   = 'nros_iv_view_' . $id . '_' . $since;
		$p     = get_transient( $key );
		if ( false === $p ) {
			$p = self::public_payload( $id, $since );
			// a crowd of readers polling a live interview costs one query set every 2 seconds
			if ( $p ) {
				set_transient( $key, $p, 2 );
			}
		}
		if ( ! $p ) {
			return self::err( 'not_found', 'সাক্ষাৎকারটি পাওয়া যায়নি।', 404 );
		}
		return self::fresh( $p );
	}

	// ------------------------------------------------------------------
	// who may use it (Hafiz, r56: Publisher and Editor first; correspondents only when the publisher
	// turns it on in Settings, and then only their own interviews)
	// ------------------------------------------------------------------

	const OPT_CORRESPONDENTS = 'nros_iv_for_correspondents';

	public static function for_correspondents() {
		return (bool) get_option( self::OPT_CORRESPONDENTS, false );
	}

	public static function can_use( $request ) {
		$user = NROS_Auth::get_user_from_request( $request );
		if ( ! $user || is_wp_error( $user ) ) {
			return new WP_Error( 'nros_unauthorized', 'লগইন প্রয়োজন।', array( 'status' => 401 ) );
		}
		if ( user_can( $user, 'edit_others_posts' ) ) {
			return true;
		}
		if ( in_array( 'correspondent', (array) $user->roles, true ) && self::for_correspondents() ) {
			return true;
		}
		return new WP_Error( 'nros_forbidden', 'সাক্ষাৎকার এখন শুধু পাবলিশার ও এডিটরের জন্য চালু।', array( 'status' => 403 ) );
	}

	/** 0 for staff (sees everything), else the user's id (sees only their own). */
	protected static function owner_scope( $request ) {
		$u = self::me_user( $request );
		return ( $u && ! user_can( $u, 'edit_others_posts' ) ) ? (int) $u->ID : 0;
	}

	protected static function may_touch( $request, $iv ) {
		$own = self::owner_scope( $request );
		return ! $own || ( $iv && (int) $iv['host_id'] === $own );
	}

	public static function settings_get() {
		return rest_ensure_response( array( 'correspondents' => self::for_correspondents() ) );
	}

	public static function settings_set( $request ) {
		$p = (array) $request->get_json_params();
		if ( array_key_exists( 'correspondents', $p ) ) {
			update_option( self::OPT_CORRESPONDENTS, $p['correspondents'] ? 1 : 0, false );
		}
		return self::settings_get();
	}

	// ------------------------------------------------------------------
	// staff
	// ------------------------------------------------------------------

	protected static function me_user( $request ) {
		$u = NROS_Auth::get_user_from_request( $request );
		return ( $u && ! is_wp_error( $u ) ) ? $u : null;
	}

	protected static function notify( $uid, $type, $title, $body, $sid ) {
		if ( $uid && class_exists( 'NROS_Notifications' ) ) {
			NROS_Notifications::add( array( $uid ), $type, $title, $body, '/app/interviews/session/' . (int) $sid, (int) $sid );
		}
	}

	/** Unread finished interviews (sidebar badge). */
	public static function badge() {
		global $wpdb;
		if ( ! self::ready() ) {
			return 0;
		}
		return (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . self::t( 'sessions' ) . ' WHERE unread = 1' ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	protected static function iv_out( $iv, $with_counts = true ) {
		global $wpdb;
		$out = array(
			'id'         => (int) $iv['id'],
			'kind'       => $iv['kind'],
			'title'      => $iv['title'],
			'intro'      => (string) $iv['intro'],
			'questions'  => self::decode_list( $iv['questions'] ),
			'photo_asks' => self::decode_list( $iv['photo_asks'] ),
			'ask_phone'  => (int) $iv['ask_phone'],
			'ask_photo'  => (int) $iv['ask_photo'],
			'thanks'     => '' !== trim( (string) $iv['thanks'] ) ? (string) $iv['thanks'] : self::DEFAULT_THANKS,
			'status'     => $iv['status'],
			'open'       => self::is_open( $iv ),
			'closes_at'  => $iv['closes_at'] ? substr( $iv['closes_at'], 0, 10 ) : '',
			'host'       => array(
				'id'    => (int) $iv['host_id'],
				'name'  => $iv['host_name'],
				'role'  => $iv['host_role'],
				'photo' => self::host_photo( $iv ),
			),
			'link'       => self::link_of( $iv ),
			'created_at' => self::iso( $iv['created_at'] ),
		);
		if ( $with_counts ) {
			$c                = $wpdb->get_row( $wpdb->prepare( "SELECT COUNT(*) AS n, SUM(status IN ('submitted','ended')) AS done, SUM(unread) AS unread, MAX(id) AS last FROM " . self::t( 'sessions' ) . ' WHERE iv_id = %d AND claimed = 1', $iv['id'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			$out['sessions']  = (int) $c['n'];
			$out['done']      = (int) $c['done'];
			$out['unread']    = (int) $c['unread'];
			if ( 'live' === $iv['kind'] ) {
				$sid                = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . self::t( 'sessions' ) . ' WHERE iv_id = %d ORDER BY id DESC LIMIT 1', $iv['id'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
				$out['session_id']  = $sid;
				$ls                 = $sid ? self::session_row( $sid ) : null;
				$out['live_status'] = $ls ? $ls['status'] : '';
			}
		}
		return $out;
	}

	protected static function session_out( $s, $iv = null, $desk_items = false ) {
		$iv  = $iv ? $iv : self::iv_row( (int) $s['iv_id'] );
		$out = array(
			'id'           => (int) $s['id'],
			'iv_id'        => (int) $s['iv_id'],
			'iv_title'     => $iv ? $iv['title'] : '',
			'kind'         => $s['kind'],
			'status'       => $s['status'],
			'review'       => $s['review'],
			'public'       => (bool) $s['is_public'],
			'unread'       => (bool) $s['unread'],
			'post_id'      => (int) $s['post_id'],
			'guest'        => array(
				'name'  => $s['guest_name'],
				'role'  => $s['guest_role'],
				'phone' => $s['guest_phone'],
				'photo' => self::photo_of( $s['guest_photo_id'], 'medium' ),
			),
			'host'         => $iv ? array(
				'name'  => $iv['host_name'],
				'role'  => $iv['host_role'],
				'photo' => self::host_photo( $iv ),
			) : null,
			'online'       => self::recent( $s['last_guest_at'], self::ONLINE_SECONDS ),
			'answers'      => 0,
			'created_at'   => self::iso( $s['created_at'] ),
			'started_at'   => self::iso( $s['started_at'] ),
			'submitted_at' => self::iso( $s['submitted_at'] ),
			'ended_at'     => self::iso( $s['ended_at'] ),
			'when_bn'      => self::bn_when( $s['submitted_at'] ? $s['submitted_at'] : ( $s['started_at'] ? $s['started_at'] : $s['created_at'] ) ),
			'link'         => $iv ? self::link_of( $iv ) : '',
			'shortcode'    => '[meeha_interview id="' . (int) $s['id'] . '"]',
		);
		global $wpdb;
		$out['answers'] = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( 'items' ) . " WHERE session_id = %d AND role = 'guest' AND q_key NOT LIKE %s AND body <> ''", $s['id'], 'p:%' ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		if ( $desk_items ) {
			$out['items'] = array_map(
				function ( $it ) {
					return self::item_out( $it, true );
				},
				self::items( (int) $s['id'] )
			);
			$out['last_id'] = $out['items'] ? (int) max( array_column( $out['items'], 'id' ) ) : 0;
		}
		return $out;
	}

	public static function admin_list( $request ) {
		global $wpdb;
		if ( ! self::ready() ) {
			return rest_ensure_response( array( 'items' => array() ) );
		}
		$kind  = in_array( $request->get_param( 'kind' ), array( 'form', 'live' ), true ) ? $request->get_param( 'kind' ) : '';
		$own   = self::owner_scope( $request );
		$conds = array();
		if ( $kind ) {
			$conds[] = $wpdb->prepare( 'kind = %s', $kind );
		}
		if ( $own ) {
			$conds[] = $wpdb->prepare( 'host_id = %d', $own );
		}
		$where = $conds ? ' WHERE ' . implode( ' AND ', $conds ) : '';
		$rows  = $wpdb->get_results( 'SELECT * FROM ' . self::t() . $where . ' ORDER BY id DESC LIMIT 200', ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		return rest_ensure_response( array( 'items' => array_map( array( __CLASS__, 'iv_out' ), $rows ) ) );
	}

	/** Fields shared by create and update. */
	protected static function iv_fields( $request, $create ) {
		$p   = $request->get_json_params();
		$p   = is_array( $p ) ? $p : $request->get_params();
		$row = array();
		if ( $create || array_key_exists( 'title', $p ) ) {
			$row['title'] = self::clean_text( $p['title'] ?? '', 250 );
		}
		if ( array_key_exists( 'intro', $p ) ) {
			$row['intro'] = self::clean_text( $p['intro'], 2000 );
		}
		if ( array_key_exists( 'questions', $p ) ) {
			$row['questions'] = wp_json_encode( self::clean_questions( $p['questions'] ) );
		}
		if ( array_key_exists( 'photo_asks', $p ) ) {
			$row['photo_asks'] = wp_json_encode( self::clean_photo_asks( $p['photo_asks'] ) );
		}
		foreach ( array( 'ask_phone', 'ask_photo' ) as $f ) {
			if ( array_key_exists( $f, $p ) ) {
				$row[ $f ] = max( 0, min( 2, (int) $p[ $f ] ) );
			}
		}
		if ( array_key_exists( 'thanks', $p ) ) {
			$row['thanks'] = self::clean_text( $p['thanks'], 600 );
		}
		if ( array_key_exists( 'status', $p ) ) {
			$row['status'] = 'closed' === $p['status'] ? 'closed' : 'open';
		}
		if ( array_key_exists( 'closes_at', $p ) ) {
			$d                 = preg_match( '/^\d{4}-\d{2}-\d{2}$/', (string) $p['closes_at'] ) ? $p['closes_at'] . ' 23:59:59' : null;
			$row['closes_at']  = $d;
		}
		if ( array_key_exists( 'host_name', $p ) ) {
			$row['host_name'] = self::clean_text( $p['host_name'], 150 );
		}
		if ( array_key_exists( 'host_role', $p ) ) {
			$row['host_role'] = self::clean_text( $p['host_role'], 150 );
		}
		return array( $row, $p );
	}

	public static function admin_create( $request ) {
		global $wpdb;
		if ( ! self::ready() ) {
			return self::err( 'off', 'ডেটাবেজ টেবিল এখনো তৈরি হয়নি। প্লাগইন আবার চালু করুন।', 503 );
		}
		$me                = self::me_user( $request );
		list( $row, $p )   = self::iv_fields( $request, true );
		$kind              = 'live' === ( $p['kind'] ?? '' ) ? 'live' : 'form';
		if ( '' === ( $row['title'] ?? '' ) ) {
			return self::err( 'title', 'সাক্ষাৎকারের একটি শিরোনাম দিন।' );
		}
		if ( 'form' === $kind && empty( self::decode_list( $row['questions'] ?? '' ) ) ) {
			return self::err( 'questions', 'অন্তত একটি প্রশ্ন দিন।' );
		}
		$now = self::now();
		$row = array_merge(
			array(
				'kind'       => $kind,
				'token'      => self::new_form_token(),
				'intro'      => '',
				'questions'  => wp_json_encode( array() ),
				'photo_asks' => wp_json_encode( array() ),
				'ask_phone'  => 1,
				'ask_photo'  => 1,
				'thanks'     => '',
				'status'     => 'open',
				'host_id'    => $me ? (int) $me->ID : 0,
				'host_name'  => $me ? $me->display_name : '',
				'host_role'  => $me ? (string) get_user_meta( $me->ID, 'meeha_author_title', true ) : '',
				'created_at' => $now,
				'updated_at' => $now,
			),
			$row
		);
		if ( '' === $row['host_role'] ) {
			$row['host_role'] = 'মিহা নিউজ';
		}
		$wpdb->insert( self::t(), $row );
		$iv = self::iv_row( (int) $wpdb->insert_id );
		if ( ! $iv ) {
			return self::err( 'db', 'সাক্ষাৎকারটি রাখা যায়নি।', 500 );
		}
		if ( 'live' === $kind ) {
			self::new_session( $iv, 'waiting' );
		}
		return rest_ensure_response( self::iv_out( $iv ) );
	}

	public static function admin_get( $request ) {
		global $wpdb;
		$iv = self::ready() ? self::iv_row( (int) $request['id'] ) : null;
		if ( ! $iv ) {
			return self::err( 'not_found', 'সাক্ষাৎকারটি পাওয়া যায়নি।', 404 );
		}
		if ( ! self::may_touch( $request, $iv ) ) {
			return self::err( 'forbidden', 'এটি আপনার সাক্ষাৎকার নয়।', 403 );
		}
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'sessions' ) . ' WHERE iv_id = %d ORDER BY id DESC LIMIT 300', $iv['id'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		$out  = self::iv_out( $iv );
		$out['list'] = array_map(
			function ( $s ) use ( $iv ) {
				return self::session_out( $s, $iv );
			},
			array_values( array_filter( $rows, function ( $s ) use ( $iv ) { return (int) $s['claimed'] || 'live' === $iv['kind']; } ) )
		);
		return rest_ensure_response( $out );
	}

	public static function admin_update( $request ) {
		global $wpdb;
		$iv = self::ready() ? self::iv_row( (int) $request['id'] ) : null;
		if ( ! $iv ) {
			return self::err( 'not_found', 'সাক্ষাৎকারটি পাওয়া যায়নি।', 404 );
		}
		if ( ! self::may_touch( $request, $iv ) ) {
			return self::err( 'forbidden', 'এটি আপনার সাক্ষাৎকার নয়।', 403 );
		}
		list( $row ) = self::iv_fields( $request, false );
		if ( isset( $row['title'] ) && '' === $row['title'] ) {
			return self::err( 'title', 'সাক্ষাৎকারের একটি শিরোনাম দিন।' );
		}
		if ( 'form' === $iv['kind'] && isset( $row['questions'] ) && ! self::decode_list( $row['questions'] ) ) {
			return self::err( 'questions', 'অন্তত একটি প্রশ্ন দিন।' );
		}
		$row['updated_at'] = self::now();
		$wpdb->update( self::t(), $row, array( 'id' => (int) $iv['id'] ) );
		return rest_ensure_response( self::iv_out( self::iv_row( (int) $iv['id'] ) ) );
	}

	public static function admin_delete( $request ) {
		global $wpdb;
		$iv = self::ready() ? self::iv_row( (int) $request['id'] ) : null;
		if ( ! $iv ) {
			return self::err( 'not_found', 'সাক্ষাৎকারটি পাওয়া যায়নি।', 404 );
		}
		if ( ! self::may_touch( $request, $iv ) ) {
			return self::err( 'forbidden', 'এটি আপনার সাক্ষাৎকার নয়।', 403 );
		}
		$sids = array_map( 'intval', $wpdb->get_col( $wpdb->prepare( 'SELECT id FROM ' . self::t( 'sessions' ) . ' WHERE iv_id = %d', $iv['id'] ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		foreach ( $sids as $sid ) {
			$wpdb->delete( self::t( 'items' ), array( 'session_id' => $sid ) );
		}
		$wpdb->delete( self::t( 'sessions' ), array( 'iv_id' => (int) $iv['id'] ) );
		$wpdb->delete( self::t(), array( 'id' => (int) $iv['id'] ) );
		return rest_ensure_response( array( 'ok' => true, 'sessions' => count( $sids ) ) );
	}

	public static function admin_relink( $request ) {
		global $wpdb;
		$iv = self::ready() ? self::iv_row( (int) $request['id'] ) : null;
		if ( ! $iv ) {
			return self::err( 'not_found', 'সাক্ষাৎকারটি পাওয়া যায়নি।', 404 );
		}
		if ( ! self::may_touch( $request, $iv ) ) {
			return self::err( 'forbidden', 'এটি আপনার সাক্ষাৎকার নয়।', 403 );
		}
		$wpdb->update( self::t(), array( 'token' => self::new_form_token(), 'updated_at' => self::now() ), array( 'id' => (int) $iv['id'] ) );
		if ( 'live' === $iv['kind'] ) {
			// the guest may join again from another phone; the old browser loses its access
			$sid = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . self::t( 'sessions' ) . ' WHERE iv_id = %d ORDER BY id DESC LIMIT 1', $iv['id'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			if ( $sid ) {
				$s = self::session_row( $sid );
				self::touch_session( $sid, array( 'token' => self::new_session_token(), 'claimed' => 0, 'status' => 'ended' === $s['status'] ? 'ended' : 'waiting' ) );
			}
		}
		return rest_ensure_response( self::iv_out( self::iv_row( (int) $iv['id'] ) ) );
	}

	public static function admin_sessions( $request ) {
		global $wpdb;
		if ( ! self::ready() ) {
			return rest_ensure_response( array( 'items' => array(), 'total' => 0 ) );
		}
		$w = array( 's.claimed = 1' );
		$a = array();
		if ( self::owner_scope( $request ) ) {
			$w[] = 'i.host_id = %d';
			$a[] = self::owner_scope( $request );
		}
		if ( in_array( $request->get_param( 'review' ), array( 'new', 'approved', 'rejected' ), true ) ) {
			$w[] = 's.review = %s';
			$a[] = $request->get_param( 'review' );
		}
		if ( in_array( $request->get_param( 'kind' ), array( 'form', 'live' ), true ) ) {
			$w[] = 's.kind = %s';
			$a[] = $request->get_param( 'kind' );
		}
		if ( (int) $request->get_param( 'iv' ) ) {
			$w[] = 's.iv_id = %d';
			$a[] = (int) $request->get_param( 'iv' );
		}
		if ( $request->get_param( 'done' ) ) {
			$w[] = "s.status IN ('submitted','ended','live')";
		}
		$q = trim( (string) $request->get_param( 'search' ) );
		if ( '' !== $q ) {
			$w[] = '(s.guest_name LIKE %s OR i.title LIKE %s OR s.id = %d)';
			$l   = '%' . $wpdb->esc_like( $q ) . '%';
			$a[] = $l;
			$a[] = $l;
			$a[] = (int) preg_replace( '/\D/', '', strtr( $q, array( '০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9' ) ) );
		}
		$sql  = 'SELECT s.* FROM ' . self::t( 'sessions' ) . ' s LEFT JOIN ' . self::t() . ' i ON i.id = s.iv_id WHERE ' . implode( ' AND ', $w ) . ' ORDER BY s.id DESC LIMIT 100';
		$rows = $a ? $wpdb->get_results( $wpdb->prepare( $sql, $a ), ARRAY_A ) : $wpdb->get_results( $sql, ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		$ivs  = array();
		$out  = array();
		foreach ( $rows as $s ) {
			$iid = (int) $s['iv_id'];
			if ( ! isset( $ivs[ $iid ] ) ) {
				$ivs[ $iid ] = self::iv_row( $iid );
			}
			$out[] = self::session_out( $s, $ivs[ $iid ] );
		}
		return rest_ensure_response( array( 'items' => $out, 'total' => count( $out ) ) );
	}

	protected static function staff_session( $request ) {
		$s = self::ready() ? self::session_row( (int) $request['id'] ) : null;
		if ( ! $s ) {
			return self::err( 'not_found', 'সাক্ষাৎকারটি পাওয়া যায়নি।', 404 );
		}
		if ( self::owner_scope( $request ) && ! self::may_touch( $request, self::iv_row( (int) $s['iv_id'] ) ) ) {
			return self::err( 'forbidden', 'এটি আপনার সাক্ষাৎকার নয়।', 403 );
		}
		return $s;
	}

	public static function admin_session( $request ) {
		$s = self::staff_session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		if ( (int) $s['unread'] ) {
			self::touch_session( (int) $s['id'], array( 'unread' => 0 ) );
			$s['unread'] = 0;
		}
		return rest_ensure_response( self::session_out( $s, null, true ) );
	}

	public static function admin_session_update( $request ) {
		$s = self::staff_session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		$p   = (array) $request->get_json_params();
		$row = array();
		if ( isset( $p['review'] ) && in_array( $p['review'], array( 'new', 'approved', 'rejected' ), true ) ) {
			$row['review'] = $p['review'];
			if ( 'rejected' === $p['review'] ) {
				$row['is_public'] = 0;
			}
		}
		if ( array_key_exists( 'public', $p ) ) {
			$row['is_public'] = $p['public'] ? 1 : 0;
			if ( $p['public'] && 'new' === ( $row['review'] ?? $s['review'] ) ) {
				$row['review'] = 'approved';
			}
		}
		if ( isset( $p['guest_name'] ) ) {
			$row['guest_name'] = self::clean_text( $p['guest_name'], 120 );
		}
		if ( isset( $p['guest_role'] ) ) {
			$row['guest_role'] = self::clean_text( $p['guest_role'], 200 );
		}
		if ( isset( $p['guest_photo_id'] ) && 'attachment' === get_post_type( (int) $p['guest_photo_id'] ) ) {
			$row['guest_photo_id'] = (int) $p['guest_photo_id'];
		}
		if ( $row ) {
			self::touch_session( (int) $s['id'], $row );
		}
		return rest_ensure_response( self::session_out( self::session_row( (int) $s['id'] ), null, true ) );
	}

	public static function admin_session_delete( $request ) {
		global $wpdb;
		$s = self::staff_session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		$wpdb->delete( self::t( 'items' ), array( 'session_id' => (int) $s['id'] ) );
		if ( 'live' === $s['kind'] ) {
			// a live interview keeps one session: start it afresh rather than leave the link with none
			$iv = self::iv_row( (int) $s['iv_id'] );
			$wpdb->delete( self::t( 'sessions' ), array( 'id' => (int) $s['id'] ) );
			if ( $iv ) {
				self::new_session( $iv, 'waiting' );
			}
		} else {
			$wpdb->delete( self::t( 'sessions' ), array( 'id' => (int) $s['id'] ) );
		}
		return rest_ensure_response( array( 'ok' => true ) );
	}

	public static function host_feed( $request ) {
		$s = self::staff_session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		if ( 'live' === $s['status'] || 'waiting' === $s['status'] ) {
			self::touch_session( (int) $s['id'], array( 'last_host_at' => self::now() ) );
		}
		$st             = self::live_state( $s, (int) $request->get_param( 'since' ), 'host' );
		$st['items']    = array_map(
			function ( $it ) {
				return self::item_out( $it, true );
			},
			self::items( (int) $s['id'], false, (int) $request->get_param( 'since' ) )
		);
		$st['guest']    = array(
			'name'  => $s['guest_name'],
			'role'  => $s['guest_role'],
			'photo' => self::photo_of( $s['guest_photo_id'], 'thumbnail' ),
		);
		$st['claimed']  = (bool) $s['claimed'];
		$st['public']   = (bool) $s['is_public'];
		return self::fresh( $st );
	}

	public static function host_say( $request ) {
		$s = self::staff_session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		if ( 'ended' === $s['status'] ) {
			return self::err( 'done', 'সাক্ষাৎকারটি শেষ হয়ে গেছে।', 409 );
		}
		$text = self::clean_text( $request->get_param( 'text' ), self::MAX_SAY );
		if ( '' === $text ) {
			return self::err( 'empty', 'কিছু লিখুন।' );
		}
		$me = self::me_user( $request );
		$id = self::add_message( (int) $s['id'], 'host', $text, array(), $me ? (int) $me->ID : 0 );
		self::touch_session( (int) $s['id'], array( 'last_host_at' => self::now(), 'typing_host_at' => null ) );
		return self::fresh( array( 'item' => self::item_out( self::items_one( $id ), true ) ) );
	}

	public static function host_typing( $request ) {
		$s = self::staff_session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		$now = self::now();
		self::touch_session( (int) $s['id'], array( 'typing_host_at' => $now, 'last_host_at' => $now ) );
		return self::fresh( array( 'ok' => true ) );
	}

	public static function host_end( $request ) {
		$s = self::staff_session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		if ( 'live' !== $s['kind'] ) {
			return self::err( 'kind', 'এটি লাইভ সাক্ষাৎকার নয়।' );
		}
		self::touch_session( (int) $s['id'], array( 'status' => 'ended', 'ended_at' => self::now(), 'typing_host_at' => null, 'typing_guest_at' => null ) );
		return rest_ensure_response( self::session_out( self::session_row( (int) $s['id'] ), null, true ) );
	}

	public static function admin_item_update( $request ) {
		global $wpdb;
		$it = self::ready() ? self::items_one( (int) $request['id'] ) : null;
		if ( ! $it ) {
			return self::err( 'not_found', 'অংশটি পাওয়া যায়নি।', 404 );
		}
		$ss = self::session_row( (int) $it['session_id'] );
		if ( self::owner_scope( $request ) && ( ! $ss || ! self::may_touch( $request, self::iv_row( (int) $ss['iv_id'] ) ) ) ) {
			return self::err( 'forbidden', 'এটি আপনার সাক্ষাৎকার নয়।', 403 );
		}
		$p   = (array) $request->get_json_params();
		$row = array( 'updated_at' => self::now() );
		if ( array_key_exists( 'text', $p ) ) {
			$t                = self::clean_text( $p['text'], self::MAX_ANSWER );
			$row['body_edit'] = ( '' === $t || $t === (string) $it['body'] ) ? null : $t;
		}
		if ( array_key_exists( 'hidden', $p ) ) {
			$row['hidden'] = $p['hidden'] ? 1 : 0;
		}
		$wpdb->update( self::t( 'items' ), $row, array( 'id' => (int) $it['id'] ) );
		return rest_ensure_response( self::item_out( self::items_one( (int) $it['id'] ), true ) );
	}

	/**
	 * POST /admin/iv-sessions/{id}/draft — a draft news with the interview in it: the title, the
	 * interview's intro, the interview block, the guest's photo as the featured image. The session
	 * becomes public (the post is still a draft until the desk publishes it).
	 */
	public static function admin_draft( $request ) {
		$s = self::staff_session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		if ( (int) $s['post_id'] && get_post( (int) $s['post_id'] ) && 'trash' !== get_post_status( (int) $s['post_id'] ) ) {
			return rest_ensure_response( array( 'post_id' => (int) $s['post_id'], 'existing' => true ) );
		}
		$iv    = self::iv_row( (int) $s['iv_id'] );
		$me    = self::me_user( $request );
		$title = $s['guest_name'] ? ( $iv && $iv['title'] ? $iv['title'] . ' | ' . $s['guest_name'] : 'সাক্ষাৎকার: ' . $s['guest_name'] ) : ( $iv ? $iv['title'] : 'সাক্ষাৎকার' );
		$intro = $iv && '' !== trim( (string) $iv['intro'] ) ? '<p>' . esc_html( $iv['intro'] ) . '</p>' : '';
		$block = self::embed_html( (int) $s['id'] );
		$pid   = wp_insert_post(
			array(
				'post_type'    => 'post',
				'post_status'  => 'draft',
				'post_title'   => $title,
				'post_content' => $intro . "\n" . $block,
				'post_author'  => $me ? (int) $me->ID : 0,
			),
			true
		);
		if ( is_wp_error( $pid ) ) {
			return self::err( 'post', 'খসড়া তৈরি করা যায়নি।', 500 );
		}
		$cat = get_term_by( 'name', 'সাক্ষাৎকার', 'category' );
		if ( $cat ) {
			wp_set_post_categories( $pid, array( (int) $cat->term_id ) );
		}
		if ( (int) $s['guest_photo_id'] ) {
			set_post_thumbnail( $pid, (int) $s['guest_photo_id'] );
		}
		self::touch_session(
			(int) $s['id'],
			array(
				'post_id'   => (int) $pid,
				'is_public' => 1,
				'review'    => 'rejected' === $s['review'] ? 'rejected' : 'approved',
			)
		);
		return rest_ensure_response( array( 'post_id' => (int) $pid, 'existing' => false ) );
	}

	/** How the editor (and a draft) stores an interview in a post body. */
	public static function embed_html( $sid ) {
		return '<div class="m-iv-embed" data-iv="' . (int) $sid . '">[meeha_interview id="' . (int) $sid . '"]</div>';
	}
}
