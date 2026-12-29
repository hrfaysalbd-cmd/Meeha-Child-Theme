<?php
/**
 * NROS_Civic — পাঠকের অংশগ্রহণ (r74 / newsroom-os 1.47.0, DB 27), used by the মিহা খেলা app.
 *
 * Three things readers send, all checked by a person on the desk before anyone else sees them:
 *   problem  পাঠক সাংবাদিক — a local problem (title, what happened, district, one photo). Others tap
 *            "আমিও ভুগছি"; when the votes pass a number the desk gets an alert. The desk can send a
 *            correspondent and marks progress: খোলা → প্রতিনিধি কাজ করছেন → খবর হয়েছে → সমাধান হয়েছে.
 *   claim    যাচাই কেন্দ্র — a claim / link / photo to check. Others tap "আমিও জানতে চাই". The desk gives a
 *            verdict (the theme's fact-check verdicts) and can link the fact-check post.
 *   hero     সমাধান কর্নার — a reader nominates someone who solved a problem; the desk turns it (or its own
 *            pick) into a nominee of a week, readers vote once a week for "এই সপ্তাহের নায়ক".
 * Plus read-only views for the app: আমার এলাকা (a district's news, problems, top players), the
 * fact-check hub (latest fact-checks + the week's rumours), the solutions corner (stories tagged
 * with the solutions tag + this week's heroes).
 *
 * Privacy: no phone, email or exact address is asked. The IP address is never stored, only a keyed
 * hash for the rate limit. Photos are re-encoded (EXIF/GPS removed), kept in the non-public
 * nros-private/civic folder and shown through /civic/photo/{id}: to everyone once the desk has
 * approved the item, to staff with a signed link before that.
 *
 * Routes (nros/v1):
 *   GET    /civic/list?kind=&district=&sort=&page=   public — approved problems / claims
 *   GET    /civic/item/{id}                       public — one approved item (+ my vote)
 *   POST   /civic/submit                          player — multipart or JSON {kind, title, body, district, link, photo}
 *   POST   /civic/vote                            player — {id}
 *   GET    /civic/mine                            player — what I sent and where it is
 *   GET    /civic/photo/{id}?t=                   public once approved / signed for staff
 *   GET    /civic/factcheck                       public — fact-check posts + this week's rumours
 *   GET    /civic/solutions                       public — solution stories, this week's heroes, last week's winner
 *   POST   /civic/hero-vote                       player — {id} one vote a week
 *   GET    /civic/area?district=                  public — আমার এলাকা
 *   GET    /admin/civic?kind=&status=&q=          staff — list + counts
 *   POST   /admin/civic                           staff — a nominee made by the desk
 *   PATCH  /admin/civic/{id}                      staff — status / reply / verdict / post / assignee / week / text
 *   DELETE /admin/civic/{id}                      publisher — erase the item and its photo
 *   GET    /admin/civic/settings                  staff
 *   POST   /admin/civic/settings                  publisher — {solutions_tag, escalate_votes, open}
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NROS_Civic {

	const MAX_PHOTO = 10 * MB_IN_BYTES;

	/** Public statuses per kind (everything else is only for the desk and the sender). */
	public static function statuses() {
		return array(
			'problem' => array(
				'pending'  => 'যাচাই হচ্ছে',
				'open'     => 'খোলা',
				'working'  => 'প্রতিনিধি কাজ করছেন',
				'reported' => 'খবর হয়েছে',
				'solved'   => 'সমাধান হয়েছে',
				'rejected' => 'প্রকাশ হয়নি',
			),
			'claim'   => array(
				'pending'  => 'জমা হয়েছে',
				'checking' => 'যাচাই চলছে',
				'done'     => 'রায় দেওয়া হয়েছে',
				'rejected' => 'যাচাই করা হবে না',
			),
			'hero'    => array(
				'pending'  => 'বিবেচনায়',
				'nominee'  => 'এই সপ্তাহের মনোনীত',
				'winner'   => 'সপ্তাহের নায়ক',
				'past'     => 'আগের মনোনীত',
				'rejected' => 'মনোনীত হয়নি',
			),
		);
	}

	protected static function public_statuses( $kind ) {
		$all = array(
			'problem' => array( 'open', 'working', 'reported', 'solved' ),
			'claim'   => array( 'checking', 'done' ),
			'hero'    => array( 'nominee', 'winner', 'past' ),
		);
		return $all[ $kind ] ?? array();
	}

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
	}

	// ------------------------------------------------------------------
	// tables
	// ------------------------------------------------------------------

	public static function t( $name = '' ) {
		global $wpdb;
		return $wpdb->prefix . 'nros_civic' . ( $name ? '_' . $name : '' );
	}

	public static function schema( $c ) {
		$i = self::t();
		$v = self::t( 'votes' );
		return array(
			"CREATE TABLE {$i} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			kind VARCHAR(10) NOT NULL,
			status VARCHAR(12) NOT NULL DEFAULT 'pending',
			player CHAR(24) NOT NULL DEFAULT '',
			nick VARCHAR(60) NOT NULL DEFAULT '',
			district VARCHAR(60) NOT NULL DEFAULT '',
			title VARCHAR(200) NOT NULL DEFAULT '',
			body TEXT,
			link VARCHAR(500) NOT NULL DEFAULT '',
			photo VARCHAR(120) NOT NULL DEFAULT '',
			votes INT NOT NULL DEFAULT 0,
			verdict VARCHAR(20) NOT NULL DEFAULT '',
			reply TEXT,
			post_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			assignee BIGINT UNSIGNED NOT NULL DEFAULT 0,
			week DATE NULL,
			alerted TINYINT NOT NULL DEFAULT 0,
			ip_hash CHAR(40) NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY kind_status (kind, status),
			KEY district (district),
			KEY player (player),
			KEY week (week)
		) {$c};",
			"CREATE TABLE {$v} (
			item_id BIGINT UNSIGNED NOT NULL,
			player CHAR(24) NOT NULL,
			week DATE NULL,
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (item_id, player),
			KEY player_week (player, week)
		) {$c};",
		);
	}

	protected static function ready() {
		global $wpdb;
		static $ok = null;
		if ( null === $ok ) {
			$ok = (bool) $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', self::t( 'votes' ) ) );
		}
		return $ok;
	}

	public static function routes() {
		$ns   = NROS_API_NS;
		$open = '__return_true';
		$stf  = array( 'NROS_Core', 'require_staff' );
		$pub  = array( 'NROS_Core', 'require_publisher' );
		$r    = function ( $path, $method, $cb, $perm ) use ( $ns ) {
			register_rest_route( $ns, $path, array( 'methods' => $method, 'callback' => array( __CLASS__, $cb ), 'permission_callback' => $perm ) );
		};
		$r( '/civic/list', 'GET', 'list_public', $open );
		$r( '/civic/item/(?P<id>\d+)', 'GET', 'item_public', $open );
		$r( '/civic/submit', 'POST', 'submit', $open );
		$r( '/civic/vote', 'POST', 'vote', $open );
		$r( '/civic/mine', 'GET', 'mine', $open );
		$r( '/civic/photo/(?P<id>\d+)', 'GET', 'photo', $open );
		$r( '/civic/factcheck', 'GET', 'factcheck', $open );
		$r( '/civic/solutions', 'GET', 'solutions', $open );
		$r( '/civic/hero-vote', 'POST', 'hero_vote', $open );
		$r( '/civic/area', 'GET', 'area', $open );

		$r( '/admin/civic', 'GET', 'admin_list', $stf );
		$r( '/admin/civic', 'POST', 'admin_create', $stf );
		$r( '/admin/civic/(?P<id>\d+)', 'PATCH', 'admin_update', $stf );
		$r( '/admin/civic/(?P<id>\d+)', 'DELETE', 'admin_delete', $pub );
		$r( '/admin/civic/settings', 'GET', 'settings_get', $stf );
		$r( '/admin/civic/settings', 'POST', 'settings_set', $pub );
	}

	// ------------------------------------------------------------------
	// helpers
	// ------------------------------------------------------------------

	protected static function now() {
		return current_time( 'mysql' );
	}

	protected static function err( $code, $msg, $status = 400 ) {
		return new WP_Error( 'nros_civic_' . $code, $msg, array( 'status' => $status ) );
	}

	protected static function fresh( $data ) {
		$res = rest_ensure_response( $data );
		$res->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0' );
		$res->header( 'X-LiteSpeed-Cache-Control', 'no-cache' );
		do_action( 'litespeed_control_set_nocache', 'meeha civic' );
		return $res;
	}

	protected static function clean( $s, $max = 500 ) {
		$s = wp_check_invalid_utf8( (string) $s );
		$s = trim( preg_replace( '/[ \t]+/u', ' ', wp_strip_all_tags( $s ) ) );
		$s = preg_replace( "/\n{3,}/", "\n\n", str_replace( "\r", '', $s ) );
		return mb_substr( (string) $s, 0, $max );
	}

	protected static function ip_hash() {
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? trim( sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) ) : '';
		return sha1( wp_salt( 'nonce' ) . '|nros-civic|' . $ip );
	}

	protected static function allow( $key, $max, $window ) {
		$k = 'nros_civic_rl_' . md5( $key );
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

	/** The player (same header and table as মিহা খেলা). */
	protected static function player( $request ) {
		global $wpdb;
		if ( ! class_exists( 'NROS_Play' ) ) {
			return null;
		}
		$h = (string) $request->get_header( 'x_meeha_player' );
		if ( ! preg_match( '/^([a-z0-9]{24})\.([a-z0-9]{32})$/', $h, $m ) ) {
			return null;
		}
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . NROS_Play::t( 'players' ) . ' WHERE player = %s', $m[1] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		if ( ! $row || ! hash_equals( (string) $row['secret_hash'], hash( 'sha256', $m[2] . wp_salt( 'auth' ) ) ) ) {
			return null;
		}
		return $row;
	}

	protected static function need_player( $request ) {
		$p = self::player( $request );
		return $p ? $p : self::err( 'player', 'আপনাকে চেনা যায়নি। পাতাটি আবার খুলুন।', 401 );
	}

	protected static function nick( $player ) {
		$n = trim( (string) ( $player['nick'] ?? '' ) );
		return '' !== $n ? $n : 'পাঠক ' . NROS_Play::bn( (string) ( crc32( (string) $player['player'] ) % 9000 + 1000 ) );
	}

	protected static function clean_district( $v ) {
		$v = self::clean( $v, 40 );
		return in_array( $v, NROS_Play::districts(), true ) ? $v : '';
	}

	/** The Saturday that starts the week a date falls in (the hero vote runs Saturday to Friday). */
	public static function week_of( $day = '' ) {
		$ts  = strtotime( ( $day ? $day : wp_date( 'Y-m-d' ) ) . ' 12:00:00' );
		$dow = (int) wp_date( 'w', $ts ); // 0 Sunday … 6 Saturday
		$off = ( $dow + 1 ) % 7;            // days since Saturday
		return wp_date( 'Y-m-d', $ts - $off * DAY_IN_SECONDS );
	}

	public static function settings() {
		$s = get_option( 'nros_civic_settings', array() );
		$s = is_array( $s ) ? $s : array();
		return array(
			'solutions_tag'  => isset( $s['solutions_tag'] ) ? (string) $s['solutions_tag'] : 'সমাধান',
			'escalate_votes' => isset( $s['escalate_votes'] ) ? max( 2, (int) $s['escalate_votes'] ) : 10,
			'open'           => isset( $s['open'] ) ? (bool) $s['open'] : true,
		);
	}

	protected static function row( $id ) {
		global $wpdb;
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t() . ' WHERE id = %d', (int) $id ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	protected static function is_public( $row ) {
		return $row && in_array( $row['status'], self::public_statuses( $row['kind'] ), true );
	}

	protected static function bn_ago( $mysql ) {
		$ts = strtotime( (string) $mysql . ' ' . wp_timezone_string() );
		if ( ! $ts ) {
			$ts = strtotime( (string) $mysql );
		}
		$d = max( 0, time() - $ts );
		if ( $d < HOUR_IN_SECONDS ) {
			return NROS_Play::bn( max( 1, (int) floor( $d / 60 ) ) ) . ' মিনিট আগে';
		}
		if ( $d < DAY_IN_SECONDS ) {
			return NROS_Play::bn( (int) floor( $d / HOUR_IN_SECONDS ) ) . ' ঘণ্টা আগে';
		}
		return NROS_Play::bn( (int) floor( $d / DAY_IN_SECONDS ) ) . ' দিন আগে';
	}

	protected static function verdicts() {
		if ( function_exists( 'meeha_fc_verdicts' ) ) {
			return (array) meeha_fc_verdicts();
		}
		return array(
			'true'       => array( 'সত্য', '#1E7B45', 5, '' ),
			'partly'     => array( 'আংশিক সত্য', '#8A6100', 3, '' ),
			'misleading' => array( 'বিভ্রান্তিকর', '#C2410C', 2, '' ),
			'false'      => array( 'মিথ্যা', '#CC2A1F', 1, '' ),
			'context'    => array( 'প্রেক্ষাপটহীন', '#6B4FA0', 2, '' ),
			'satire'     => array( 'ব্যঙ্গ', '#2C6E9B', 0, '' ),
		);
	}

	protected static function verdict_shape( $key ) {
		$v = self::verdicts();
		return isset( $v[ $key ] ) ? array( 'key' => $key, 'label' => (string) $v[ $key ][0], 'color' => (string) $v[ $key ][1], 'meaning' => (string) ( $v[ $key ][3] ?? '' ) ) : null;
	}

	/** The shape readers see. */
	protected static function shape( $row, $player = null, $voted = array() ) {
		$st  = self::statuses()[ $row['kind'] ] ?? array();
		$pid = (int) $row['post_id'];
		$out = array(
			'id'       => (int) $row['id'],
			'kind'     => (string) $row['kind'],
			'status'   => (string) $row['status'],
			'label'    => (string) ( $st[ $row['status'] ] ?? $row['status'] ),
			'nick'     => (string) $row['nick'],
			'district' => (string) $row['district'],
			'title'    => (string) $row['title'],
			'body'     => (string) $row['body'],
			'link'     => (string) $row['link'],
			'photo'    => $row['photo'] && self::is_public( $row ) ? rest_url( NROS_API_NS . '/civic/photo/' . (int) $row['id'] ) : '',
			'votes'    => (int) $row['votes'],
			'voted'    => in_array( (int) $row['id'], $voted, true ),
			'reply'    => (string) $row['reply'],
			'verdict'  => $row['verdict'] ? self::verdict_shape( $row['verdict'] ) : null,
			'post'     => $pid && 'publish' === get_post_status( $pid ) ? array( 'title' => html_entity_decode( wp_strip_all_tags( get_the_title( $pid ) ), ENT_QUOTES, 'UTF-8' ), 'url' => (string) get_permalink( $pid ) ) : null,
			'ago'      => self::bn_ago( $row['created_at'] ),
			'mine'     => $player && $player['player'] === $row['player'],
		);
		return $out;
	}

	protected static function my_votes( $player, $ids ) {
		global $wpdb;
		if ( ! $player || ! $ids ) {
			return array();
		}
		$ids = array_map( 'intval', $ids );
		$in  = implode( ',', $ids );
		return array_map( 'intval', (array) $wpdb->get_col( $wpdb->prepare( 'SELECT item_id FROM ' . self::t( 'votes' ) . " WHERE player = %s AND item_id IN ({$in})", $player['player'] ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	}

	// ------------------------------------------------------------------
	// photos
	// ------------------------------------------------------------------

	protected static function dir() {
		$dir = NROS_PRIVATE_DIR . '/civic';
		if ( ! is_dir( $dir ) ) {
			NROS_Core::create_private_dir();
			wp_mkdir_p( $dir );
		}
		// phpcs:disable WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		if ( ! file_exists( $dir . '/.htaccess' ) ) {
			@file_put_contents( $dir . '/.htaccess', "Require all denied\nDeny from all\n" );
		}
		if ( ! file_exists( $dir . '/index.php' ) ) {
			@file_put_contents( $dir . '/index.php', "<?php\n// Silence is golden.\n" );
		}
		// phpcs:enable
		return $dir;
	}

	protected static function path_of( $stored ) {
		return preg_match( '#^\d{4}/\d{2}/[a-f0-9]{32}\.jpg$#', (string) $stored ) ? self::dir() . '/' . $stored : '';
	}

	/** Saves the uploaded photo as a re-encoded JPEG (≤ 1600 px, no EXIF/GPS); '' when there is none. */
	protected static function save_photo( $request ) {
		$files = (array) $request->get_file_params();
		$f     = $files['photo'] ?? ( $files ? reset( $files ) : null );
		if ( ! is_array( $f ) || empty( $f['tmp_name'] ) || ! empty( $f['error'] ) ) {
			return '';
		}
		if ( (int) $f['size'] > self::MAX_PHOTO ) {
			return self::err( 'big', 'ছবিটি ১০ এমবির বেশি। ছোট ছবি দিন।' );
		}
		$mime = function_exists( 'mime_content_type' ) ? (string) mime_content_type( $f['tmp_name'] ) : '';
		if ( ! in_array( $mime, array( 'image/jpeg', 'image/png', 'image/webp', 'image/gif' ), true ) ) {
			return self::err( 'type', 'শুধু ছবি (JPG, PNG, WEBP) দেওয়া যাবে।' );
		}
		$ed = wp_get_image_editor( $f['tmp_name'] );
		if ( is_wp_error( $ed ) ) {
			return self::err( 'img', 'ছবিটি খোলা যায়নি। অন্য ছবি দিন।' );
		}
		$ed->resize( 1600, 1600, false );
		$ed->set_quality( 82 );
		$sub = wp_date( 'Y/m' );
		$dir = self::dir() . '/' . $sub;
		wp_mkdir_p( $dir );
		$name  = bin2hex( random_bytes( 16 ) ) . '.jpg';
		$saved = $ed->save( $dir . '/' . $name, 'image/jpeg' );
		if ( is_wp_error( $saved ) ) {
			return self::err( 'img', 'ছবিটি রাখা যায়নি।' );
		}
		if ( class_exists( 'NROS_Tips' ) ) {
			NROS_Tips::strip_metadata( $dir . '/' . $name, 'image/jpeg' );
		}
		return $sub . '/' . $name;
	}

	protected static function photo_sig( $id, $exp ) {
		return substr( hash_hmac( 'sha256', 'civic-photo|' . (int) $id . '|' . (int) $exp, wp_salt( 'auth' ) ), 0, 32 );
	}

	/** A two-hour link to a photo, for the desk (before the item is public). */
	protected static function staff_photo_url( $row ) {
		if ( ! $row['photo'] ) {
			return '';
		}
		$exp = time() + 2 * HOUR_IN_SECONDS;
		return add_query_arg( array( 'e' => $exp, 't' => self::photo_sig( $row['id'], $exp ) ), rest_url( NROS_API_NS . '/civic/photo/' . (int) $row['id'] ) );
	}

	public static function photo( $request ) {
		$row = self::row( $request['id'] );
		if ( ! $row || ! $row['photo'] ) {
			return self::err( 'none', 'ছবি নেই।', 404 );
		}
		$ok = self::is_public( $row );
		if ( ! $ok ) {
			$exp = (int) $request->get_param( 'e' );
			$sig = (string) $request->get_param( 't' );
			$ok  = $exp > time() && hash_equals( self::photo_sig( $row['id'], $exp ), $sig );
		}
		$path = self::path_of( $row['photo'] );
		if ( ! $ok || ! $path || ! file_exists( $path ) ) {
			return self::err( 'none', 'ছবি দেখা যাবে না।', 404 );
		}
		nocache_headers();
		header( 'Content-Type: image/jpeg' );
		header( 'Content-Length: ' . filesize( $path ) );
		header( 'X-Content-Type-Options: nosniff' );
		header( 'Cache-Control: ' . ( self::is_public( $row ) ? 'public, max-age=86400' : 'private, no-store' ) );
		readfile( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_readfile
		exit;
	}

	// ------------------------------------------------------------------
	// readers
	// ------------------------------------------------------------------

	public static function submit( $request ) {
		global $wpdb;
		if ( ! self::ready() ) {
			return self::err( 'off', 'এই সুবিধা এখনো চালু হয়নি।', 503 );
		}
		if ( ! self::settings()['open'] ) {
			return self::err( 'closed', 'এই মুহূর্তে নতুন কিছু জমা নেওয়া হচ্ছে না।', 403 );
		}
		$p = self::need_player( $request );
		if ( is_wp_error( $p ) ) {
			return $p;
		}
		if ( ! self::allow( 'sub|' . $p['player'], 6, DAY_IN_SECONDS ) || ! self::allow( 'subip|' . self::ip_hash(), 12, HOUR_IN_SECONDS ) ) {
			return self::err( 'slow', 'আজ অনেকগুলো পাঠিয়েছেন। কাল আবার পাঠাতে পারবেন।', 429 );
		}
		$kind = sanitize_key( (string) $request->get_param( 'kind' ) );
		if ( ! in_array( $kind, array( 'problem', 'claim', 'hero' ), true ) ) {
			return self::err( 'kind', 'কী পাঠাচ্ছেন, বেছে নিন।' );
		}
		if ( '' !== (string) $request->get_param( 'website' ) ) {
			return self::fresh( array( 'ok' => true ) ); // a bot filled the hidden field
		}
		$title = self::clean( $request->get_param( 'title' ), 160 );
		$body  = self::clean( $request->get_param( 'body' ), 2000 );
		$link  = esc_url_raw( trim( (string) $request->get_param( 'link' ) ) );
		$dist  = self::clean_district( $request->get_param( 'district' ) );
		if ( mb_strlen( $title ) < 6 ) {
			return self::err( 'title', 'claim' === $kind ? 'দাবিটি লিখুন (অন্তত কয়েকটি শব্দ)।' : ( 'hero' === $kind ? 'কার কথা বলছেন, নাম লিখুন।' : 'সমস্যাটির শিরোনাম লিখুন।' ) );
		}
		if ( 'problem' === $kind && ! $dist ) {
			return self::err( 'district', 'কোন জেলার সমস্যা, বেছে নিন।' );
		}
		if ( 'claim' !== $kind && mb_strlen( $body ) < 15 ) {
			return self::err( 'body', 'hero' === $kind ? 'তিনি কী করেছেন, একটু লিখুন।' : 'কী হয়েছে, একটু খুলে লিখুন।' );
		}
		$photo = self::save_photo( $request );
		if ( is_wp_error( $photo ) ) {
			return $photo;
		}
		// the same text twice in a day is a duplicate
		$dup = $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . self::t() . ' WHERE player = %s AND title = %s AND created_at > %s LIMIT 1', $p['player'], $title, wp_date( 'Y-m-d H:i:s', time() - DAY_IN_SECONDS ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		if ( $dup ) {
			return self::err( 'dup', 'এটি আগেই পাঠিয়েছেন। "আমার পাঠানো" অংশে দেখুন।', 409 );
		}
		$now = self::now();
		$wpdb->insert(
			self::t(),
			array(
				'kind'       => $kind,
				'status'     => 'pending',
				'player'     => $p['player'],
				'nick'       => self::nick( $p ),
				'district'   => $dist ? $dist : (string) $p['district'],
				'title'      => $title,
				'body'       => $body,
				'link'       => mb_substr( $link, 0, 500 ),
				'photo'      => (string) $photo,
				'ip_hash'    => self::ip_hash(),
				'reply'      => '',
				'created_at' => $now,
				'updated_at' => $now,
			)
		);
		$id = (int) $wpdb->insert_id;
		if ( class_exists( 'NROS_Notifications' ) ) {
			$what = array( 'problem' => 'পাঠক সাংবাদিক', 'claim' => 'যাচাই কেন্দ্র', 'hero' => 'সমাধান কর্নার' )[ $kind ];
			NROS_Notifications::add( NROS_Notifications::staff_ids(), 'civic', $what . ': নতুন জমা', $title, '/app/games?tab=civic', $id );
		}
		return self::fresh( array( 'ok' => true, 'id' => $id, 'msg' => 'ধন্যবাদ! মিহা ডেস্ক দেখে প্রকাশ করবে। "আমার পাঠানো" অংশে অবস্থা দেখতে পারবেন।' ) );
	}

	public static function list_public( $request ) {
		global $wpdb;
		if ( ! self::ready() ) {
			return self::fresh( array( 'rows' => array(), 'total' => 0 ) );
		}
		$kind = sanitize_key( (string) $request->get_param( 'kind' ) );
		$kind = in_array( $kind, array( 'problem', 'claim' ), true ) ? $kind : 'problem';
		$st   = self::public_statuses( $kind );
		$in   = "'" . implode( "','", $st ) . "'";
		$dist = self::clean_district( $request->get_param( 'district' ) );
		$sort = 'new' === $request->get_param( 'sort' ) ? 'created_at DESC' : 'votes DESC, created_at DESC';
		$page = max( 1, (int) $request->get_param( 'page' ) );
		$where = $wpdb->prepare( 'kind = %s', $kind ) . " AND status IN ({$in})" . ( $dist ? $wpdb->prepare( ' AND district = %s', $dist ) : '' );
		$t     = self::t();
		$total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t} WHERE {$where}" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$rows  = (array) $wpdb->get_results( "SELECT * FROM {$t} WHERE {$where} ORDER BY {$sort} LIMIT 20 OFFSET " . ( ( $page - 1 ) * 20 ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$p     = self::player( $request );
		$voted = self::my_votes( $p, wp_list_pluck( $rows, 'id' ) );
		return self::fresh(
			array(
				'kind'  => $kind,
				'rows'  => array_map( function ( $r ) use ( $p, $voted ) { return self::shape( $r, $p, $voted ); }, $rows ),
				'total' => $total,
				'page'  => $page,
				'more'  => $page * 20 < $total,
			)
		);
	}

	public static function item_public( $request ) {
		$row = self::row( $request['id'] );
		$p   = self::player( $request );
		if ( ! $row || ( ! self::is_public( $row ) && ! ( $p && $p['player'] === $row['player'] ) ) ) {
			return self::err( 'none', 'পাওয়া যায়নি।', 404 );
		}
		return self::fresh( array( 'item' => self::shape( $row, $p, self::my_votes( $p, array( $row['id'] ) ) ) ) );
	}

	public static function vote( $request ) {
		global $wpdb;
		$p = self::need_player( $request );
		if ( is_wp_error( $p ) ) {
			return $p;
		}
		$row = self::row( $request->get_param( 'id' ) );
		if ( ! self::is_public( $row ) || 'hero' === $row['kind'] ) {
			return self::err( 'none', 'পাওয়া যায়নি।', 404 );
		}
		if ( $row['player'] === $p['player'] ) {
			return self::err( 'own', 'নিজের পাঠানোয় ভোট দেওয়া যায় না।' );
		}
		if ( ! self::allow( 'vote|' . $p['player'], 60, HOUR_IN_SECONDS ) ) {
			return self::err( 'slow', 'একটু পরে আবার চেষ্টা করুন।', 429 );
		}
		$vt = self::t( 'votes' );
		$had = $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM {$vt} WHERE item_id = %d AND player = %s", $row['id'], $p['player'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( ! $had ) {
			$wpdb->insert( $vt, array( 'item_id' => (int) $row['id'], 'player' => $p['player'], 'created_at' => self::now() ) );
			$wpdb->query( $wpdb->prepare( 'UPDATE ' . self::t() . ' SET votes = votes + 1 WHERE id = %d', $row['id'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			$row = self::row( $row['id'] );
			// automation: a problem many readers share reaches the desk as an alert, once
			$lim = self::settings()['escalate_votes'];
			if ( 'problem' === $row['kind'] && (int) $row['votes'] >= $lim && ! (int) $row['alerted'] && class_exists( 'NROS_Notifications' ) ) {
				$wpdb->update( self::t(), array( 'alerted' => 1 ), array( 'id' => (int) $row['id'] ) );
				$to = NROS_Notifications::staff_ids();
				if ( (int) $row['assignee'] ) {
					$to[] = (int) $row['assignee'];
				}
				NROS_Notifications::add( $to, 'civic', 'পাঠক সাংবাদিক: ' . NROS_Play::bn( $row['votes'] ) . ' জন একই সমস্যায়', $row['title'] . ' (' . $row['district'] . ')', '/app/games?tab=civic', (int) $row['id'] );
			}
		}
		return self::fresh( array( 'id' => (int) $row['id'], 'votes' => (int) $row['votes'], 'voted' => true ) );
	}

	public static function mine( $request ) {
		global $wpdb;
		$p = self::need_player( $request );
		if ( is_wp_error( $p ) ) {
			return $p;
		}
		if ( ! self::ready() ) {
			return self::fresh( array( 'rows' => array() ) );
		}
		$rows = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . self::t() . ' WHERE player = %s ORDER BY id DESC LIMIT 50', $p['player'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		return self::fresh( array( 'rows' => array_map( function ( $r ) use ( $p ) { return self::shape( $r, $p ); }, $rows ) ) );
	}

	/** Fact-check posts as cards. */
	protected static function fc_posts( $args ) {
		$q = get_posts(
			array_merge(
				array(
					'post_type'        => 'post',
					'post_status'      => 'publish',
					'posts_per_page'   => 12,
					'meta_query'       => array( array( 'key' => '_meeha_fc', 'value' => '1' ) ), // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
					'suppress_filters' => true,
				),
				$args
			)
		);
		$out = array();
		foreach ( $q as $p ) {
			$v     = (string) get_post_meta( $p->ID, '_meeha_fc_verdict', true );
			$out[] = array(
				'title'   => html_entity_decode( wp_strip_all_tags( get_the_title( $p ) ), ENT_QUOTES, 'UTF-8' ),
				'claim'   => (string) get_post_meta( $p->ID, '_meeha_fc_claim', true ),
				'url'     => (string) get_permalink( $p ),
				'img'     => (string) get_the_post_thumbnail_url( $p, 'medium' ),
				'verdict' => self::verdict_shape( $v ),
				'ago'     => self::bn_ago( $p->post_date ),
			);
		}
		return $out;
	}

	public static function factcheck( $request ) {
		global $wpdb;
		$latest = self::fc_posts( array() );
		$week   = self::fc_posts(
			array(
				'posts_per_page' => 10,
				'date_query'     => array( array( 'after' => wp_date( 'Y-m-d H:i:s', time() - 7 * DAY_IN_SECONDS ) ) ),
				'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
					array( 'key' => '_meeha_fc', 'value' => '1' ),
					array( 'key' => '_meeha_fc_verdict', 'value' => array( 'false', 'misleading', 'context' ), 'compare' => 'IN' ),
				),
			)
		);
		// readers' claims the desk answered this week
		$claims = array();
		if ( self::ready() ) {
			$rows   = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . self::t() . " WHERE kind = 'claim' AND status = 'done' AND updated_at > %s ORDER BY votes DESC LIMIT 10", wp_date( 'Y-m-d H:i:s', time() - 7 * DAY_IN_SECONDS ) ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			$claims = array_map( function ( $r ) { return self::shape( $r ); }, $rows );
		}
		return self::fresh(
			array(
				'latest'   => $latest,
				'rumours'  => $week,
				'answered' => $claims,
				'verdicts' => array_values( array_filter( array_map( array( __CLASS__, 'verdict_shape' ), array_keys( self::verdicts() ) ) ) ),
				'archive'  => home_url( '/factcheck/' ),
			)
		);
	}

	/** Closes last week's vote: the nominee with the most votes becomes the winner, the others "past". */
	protected static function close_weeks() {
		global $wpdb;
		$now  = self::week_of();
		$t    = self::t();
		$old  = (array) $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT week FROM {$t} WHERE kind = 'hero' AND status = 'nominee' AND week < %s", $now ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		foreach ( $old as $w ) {
			$top = $wpdb->get_row( $wpdb->prepare( "SELECT id, votes FROM {$t} WHERE kind = 'hero' AND status = 'nominee' AND week = %s ORDER BY votes DESC, id ASC LIMIT 1", $w ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$wpdb->query( $wpdb->prepare( "UPDATE {$t} SET status = 'past', updated_at = %s WHERE kind = 'hero' AND status = 'nominee' AND week = %s", self::now(), $w ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( $top && (int) $top['votes'] > 0 ) {
				$wpdb->update( $t, array( 'status' => 'winner' ), array( 'id' => (int) $top['id'] ) );
			}
		}
	}

	public static function solutions( $request ) {
		global $wpdb;
		$tag   = self::settings()['solutions_tag'];
		$term  = $tag ? get_term_by( 'name', $tag, 'post_tag' ) : null;
		$term  = $term ? $term : ( $tag ? get_term_by( 'slug', sanitize_title( $tag ), 'post_tag' ) : null );
		$posts = array();
		if ( $term ) {
			foreach ( get_posts( array( 'post_type' => 'post', 'post_status' => 'publish', 'posts_per_page' => 10, 'tag_id' => (int) $term->term_id, 'suppress_filters' => true ) ) as $p ) {
				$posts[] = array(
					'title' => html_entity_decode( wp_strip_all_tags( get_the_title( $p ) ), ENT_QUOTES, 'UTF-8' ),
					'url'   => (string) get_permalink( $p ),
					'img'   => (string) get_the_post_thumbnail_url( $p, 'medium' ),
					'ago'   => self::bn_ago( $p->post_date ),
				);
			}
		}
		$heroes = array();
		$winner = null;
		$mine   = 0;
		if ( self::ready() ) {
			self::close_weeks();
			$week  = self::week_of();
			$p     = self::player( $request );
			$rows  = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . self::t() . " WHERE kind = 'hero' AND status = 'nominee' AND week = %s ORDER BY votes DESC, id ASC", $week ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			$voted = self::my_votes( $p, wp_list_pluck( $rows, 'id' ) );
			$mine  = $voted ? (int) $voted[0] : 0;
			$heroes = array_map( function ( $r ) use ( $p, $voted ) { return self::shape( $r, $p, $voted ); }, $rows );
			$w      = $wpdb->get_row( "SELECT * FROM " . self::t() . " WHERE kind = 'hero' AND status = 'winner' ORDER BY week DESC, id DESC LIMIT 1", ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$winner = $w ? self::shape( $w ) : null;
		}
		return self::fresh(
			array(
				'tag'     => $tag,
				'tag_url' => $term ? (string) get_term_link( $term ) : '',
				'stories' => $posts,
				'week'    => self::week_of(),
				'ends'    => wp_date( 'Y-m-d', strtotime( self::week_of() . ' +6 days' ) ),
				'heroes'  => $heroes,
				'my_vote' => $mine,
				'winner'  => $winner,
			)
		);
	}

	public static function hero_vote( $request ) {
		global $wpdb;
		$p = self::need_player( $request );
		if ( is_wp_error( $p ) ) {
			return $p;
		}
		$row  = self::row( $request->get_param( 'id' ) );
		$week = self::week_of();
		if ( ! $row || 'hero' !== $row['kind'] || 'nominee' !== $row['status'] || (string) $row['week'] !== $week ) {
			return self::err( 'none', 'এই সপ্তাহের মনোনীতদের মধ্যে পাওয়া যায়নি।', 404 );
		}
		$vt = self::t( 'votes' );
		if ( $wpdb->get_var( $wpdb->prepare( "SELECT item_id FROM {$vt} WHERE player = %s AND week = %s LIMIT 1", $p['player'], $week ) ) ) { // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			return self::err( 'done', 'এই সপ্তাহে ভোট দিয়েছেন। পরের শনিবার আবার ভোট দিতে পারবেন।', 409 );
		}
		$wpdb->insert( $vt, array( 'item_id' => (int) $row['id'], 'player' => $p['player'], 'week' => $week, 'created_at' => self::now() ) );
		$wpdb->query( $wpdb->prepare( 'UPDATE ' . self::t() . ' SET votes = votes + 1 WHERE id = %d', $row['id'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		return self::solutions( $request );
	}

	/** আমার এলাকা — one district: recent Meeha news from there, readers' problems, its best players this week. */
	public static function area( $request ) {
		global $wpdb;
		$p    = self::player( $request );
		$dist = self::clean_district( $request->get_param( 'district' ) );
		if ( ! $dist && $p ) {
			$dist = (string) $p['district'];
		}
		if ( ! $dist ) {
			return self::fresh( array( 'district' => '', 'districts' => NROS_Play::districts() ) );
		}
		$key  = 'nros_civic_area_' . md5( $dist );
		$news = get_transient( $key );
		if ( ! is_array( $news ) ) {
			$news = array();
			$q    = get_posts(
				array(
					'post_type'        => 'post',
					'post_status'      => 'publish',
					'posts_per_page'   => 15,
					'meta_query'       => array( array( 'key' => '_meeha_district', 'value' => $dist ) ), // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
					'date_query'       => array( array( 'after' => wp_date( 'Y-m-d H:i:s', time() - 45 * DAY_IN_SECONDS ) ) ),
					'suppress_filters' => true,
				)
			);
			foreach ( $q as $post ) {
				$c      = get_the_category( $post->ID );
				$news[] = array(
					'title' => html_entity_decode( wp_strip_all_tags( get_the_title( $post ) ), ENT_QUOTES, 'UTF-8' ),
					'url'   => (string) get_permalink( $post ),
					'img'   => (string) get_the_post_thumbnail_url( $post, 'medium' ),
					'cat'   => $c ? (string) $c[0]->name : '',
					'ago'   => self::bn_ago( $post->post_date ),
				);
			}
			set_transient( $key, $news, 10 * MINUTE_IN_SECONDS );
		}
		$problems = array();
		$players  = 0;
		$top      = array();
		if ( self::ready() ) {
			$rows     = (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . self::t() . " WHERE kind = 'problem' AND status IN ('open','working','reported','solved') AND district = %s ORDER BY (status = 'solved') ASC, votes DESC, id DESC LIMIT 6", $dist ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			$voted    = self::my_votes( $p, wp_list_pluck( $rows, 'id' ) );
			$problems = array_map( function ( $r ) use ( $p, $voted ) { return self::shape( $r, $p, $voted ); }, $rows );
		}
		if ( class_exists( 'NROS_Play' ) ) {
			$pt      = NROS_Play::t( 'players' );
			$rt      = NROS_Play::t( 'runs' );
			$players = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$pt} WHERE district = %s AND days > 0", $dist ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$from    = wp_date( 'Y-m-d', strtotime( wp_date( 'Y-m-d' ) . ' -6 days' ) );
			foreach ( (array) $wpdb->get_results( $wpdb->prepare( "SELECT p.player, p.nick, SUM(r.score) AS score FROM {$rt} r JOIN {$pt} p ON p.player = r.player WHERE p.district = %s AND r.play_date >= %s GROUP BY p.player, p.nick HAVING SUM(r.score) > 0 ORDER BY score DESC LIMIT 5", $dist, $from ), ARRAY_A ) as $i => $r ) { // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				$top[] = array( 'rank' => $i + 1, 'nick' => self::nick( $r ), 'score' => (int) $r['score'], 'me' => $p && $p['player'] === $r['player'] );
			}
		}
		$price = array();
		$live  = get_option( 'meeha_dc_eco_live', array() );
		if ( is_array( $live ) && function_exists( 'meeha_dc_active' ) ) {
			foreach ( (array) meeha_dc_active( 'economy' ) as $row ) {
				$k = (string) ( $row['key'] ?? '' );
				if ( $k && isset( $live[ $k ]['v'] ) && in_array( (string) ( $row['group'] ?? '' ), array( 'market' ), true ) && count( $price ) < 4 ) {
					$price[] = array( 'name' => (string) ( $row['name'] ?? $row['label'] ?? $k ), 'value' => (float) $live[ $k ]['v'], 'unit' => (string) ( $row['unit'] ?? '' ) );
				}
			}
		}
		return self::fresh(
			array(
				'district'  => $dist,
				'division'  => '',
				'news'      => $news,
				'problems'  => $problems,
				'players'   => $players,
				'top'       => $top,
				'prices'    => $price,
				'site'      => add_query_arg( 's', $dist, home_url( '/' ) ),
				'districts' => NROS_Play::districts(),
			)
		);
	}

	// ------------------------------------------------------------------
	// desk
	// ------------------------------------------------------------------

	protected static function admin_shape( $row ) {
		$out             = self::shape( $row );
		$out['photo']    = self::staff_photo_url( $row );
		$out['player']   = substr( (string) $row['player'], 0, 6 );
		$out['week']     = (string) $row['week'];
		$out['assignee'] = (int) $row['assignee'];
		$out['post_id']  = (int) $row['post_id'];
		$out['verdict']  = (string) $row['verdict'];
		$out['created']  = (string) $row['created_at'];
		if ( (int) $row['assignee'] ) {
			$u                    = get_userdata( (int) $row['assignee'] );
			$out['assignee_name'] = $u ? $u->display_name : '';
		}
		// how many items this reader sent, and how many the desk published (helps spot spam)
		global $wpdb;
		if ( $row['player'] ) {
			$c = $wpdb->get_row( $wpdb->prepare( "SELECT COUNT(*) AS n, SUM(status <> 'pending' AND status <> 'rejected') AS ok FROM " . self::t() . ' WHERE player = %s', $row['player'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
			$out['sender'] = array( 'sent' => (int) $c['n'], 'published' => (int) $c['ok'] );
		}
		return $out;
	}

	public static function admin_list( $request ) {
		global $wpdb;
		if ( ! self::ready() ) {
			return self::err( 'off', 'ডেটাবেস আপডেট হয়নি। প্লাগইনটি একবার নিষ্ক্রিয় করে আবার সক্রিয় করুন।', 503 );
		}
		self::close_weeks();
		$kind   = sanitize_key( (string) $request->get_param( 'kind' ) );
		$kind   = in_array( $kind, array( 'problem', 'claim', 'hero' ), true ) ? $kind : 'problem';
		$status = sanitize_key( (string) $request->get_param( 'status' ) );
		$q      = self::clean( $request->get_param( 'q' ), 80 );
		$t      = self::t();
		$where  = $wpdb->prepare( 'kind = %s', $kind );
		if ( $status && isset( self::statuses()[ $kind ][ $status ] ) ) {
			$where .= $wpdb->prepare( ' AND status = %s', $status );
		}
		if ( '' !== $q ) {
			$like   = '%' . $wpdb->esc_like( $q ) . '%';
			$where .= $wpdb->prepare( ' AND (title LIKE %s OR body LIKE %s OR district LIKE %s)', $like, $like, $like );
		}
		$rows   = (array) $wpdb->get_results( "SELECT * FROM {$t} WHERE {$where} ORDER BY (status = 'pending') DESC, id DESC LIMIT 100", ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$counts = array();
		foreach ( (array) $wpdb->get_results( "SELECT kind, status, COUNT(*) AS n FROM {$t} GROUP BY kind, status", ARRAY_A ) as $r ) { // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$counts[ $r['kind'] ][ $r['status'] ] = (int) $r['n'];
		}
		return self::fresh(
			array(
				'kind'     => $kind,
				'rows'     => array_map( array( __CLASS__, 'admin_shape' ), $rows ),
				'counts'   => (object) $counts,
				'statuses' => self::statuses(),
				'verdicts' => array_values( array_filter( array_map( array( __CLASS__, 'verdict_shape' ), array_keys( self::verdicts() ) ) ) ),
				'week'     => self::week_of(),
				'settings' => self::settings(),
			)
		);
	}

	/** A nominee the desk adds itself (name, what they did, district, link to the story). */
	public static function admin_create( $request ) {
		global $wpdb;
		$title = self::clean( $request->get_param( 'title' ), 160 );
		$body  = self::clean( $request->get_param( 'body' ), 2000 );
		if ( mb_strlen( $title ) < 3 || mb_strlen( $body ) < 10 ) {
			return self::err( 'text', 'নাম ও কী করেছেন, দুটোই লিখুন।' );
		}
		$now = self::now();
		$wpdb->insert(
			self::t(),
			array(
				'kind'       => 'hero',
				'status'     => 'nominee',
				'nick'       => 'মিহা ডেস্ক',
				'district'   => self::clean_district( $request->get_param( 'district' ) ),
				'title'      => $title,
				'body'       => $body,
				'link'       => esc_url_raw( (string) $request->get_param( 'link' ) ),
				'post_id'    => self::post_from( $request ),
				'week'       => self::week_of(),
				'reply'      => '',
				'created_at' => $now,
				'updated_at' => $now,
			)
		);
		return self::fresh( array( 'item' => self::admin_shape( self::row( $wpdb->insert_id ) ) ) );
	}

	/** A post id from post_id, or from a Meeha link (post_url). */
	protected static function post_from( $request ) {
		$pid = (int) $request->get_param( 'post_id' );
		if ( ! $pid && $request->get_param( 'post_url' ) ) {
			$pid = (int) url_to_postid( esc_url_raw( (string) $request->get_param( 'post_url' ) ) );
		}
		return $pid && get_post( $pid ) ? $pid : 0;
	}

	public static function admin_update( $request ) {
		global $wpdb;
		$row = self::row( $request['id'] );
		if ( ! $row ) {
			return self::err( 'none', 'পাওয়া যায়নি।', 404 );
		}
		$set = array( 'updated_at' => self::now() );
		$st  = sanitize_key( (string) $request->get_param( 'status' ) );
		if ( $st && isset( self::statuses()[ $row['kind'] ][ $st ] ) ) {
			$set['status'] = $st;
			if ( 'hero' === $row['kind'] && 'nominee' === $st && ! $row['week'] ) {
				$set['week'] = self::week_of();
			}
		}
		foreach ( array( 'title' => 160, 'body' => 2000, 'reply' => 1000 ) as $k => $max ) {
			if ( null !== $request->get_param( $k ) ) {
				$set[ $k ] = self::clean( $request->get_param( $k ), $max );
			}
		}
		if ( null !== $request->get_param( 'district' ) ) {
			$set['district'] = self::clean_district( $request->get_param( 'district' ) );
		}
		if ( null !== $request->get_param( 'verdict' ) ) {
			$v              = sanitize_key( (string) $request->get_param( 'verdict' ) );
			$set['verdict'] = isset( self::verdicts()[ $v ] ) ? $v : '';
			if ( $set['verdict'] && 'claim' === $row['kind'] && ! isset( $set['status'] ) ) {
				$set['status'] = 'done';
			}
		}
		if ( null !== $request->get_param( 'post_id' ) || null !== $request->get_param( 'post_url' ) ) {
			$set['post_id'] = self::post_from( $request );
			if ( $set['post_id'] && 'problem' === $row['kind'] && in_array( $row['status'], array( 'open', 'working' ), true ) && ! isset( $set['status'] ) ) {
				$set['status'] = 'reported'; // linking the published story moves the problem on by itself
			}
		}
		if ( null !== $request->get_param( 'week' ) ) {
			$w           = (string) $request->get_param( 'week' );
			$set['week'] = preg_match( '/^\d{4}-\d{2}-\d{2}$/', $w ) ? self::week_of( $w ) : null;
		}
		if ( null !== $request->get_param( 'assignee' ) ) {
			$uid = (int) $request->get_param( 'assignee' );
			$u   = $uid ? get_userdata( $uid ) : null;
			$set['assignee'] = $u ? $uid : 0;
			if ( $u && $uid !== (int) $row['assignee'] ) {
				if ( 'problem' === $row['kind'] && in_array( $row['status'], array( 'pending', 'open' ), true ) && ! isset( $set['status'] ) ) {
					$set['status'] = 'working';
				}
				if ( class_exists( 'NROS_Notifications' ) ) {
					NROS_Notifications::add( array( $uid ), 'civic', 'পাঠকের পাঠানো সমস্যা আপনাকে দেওয়া হয়েছে', $row['title'] . ( $row['district'] ? ' (' . $row['district'] . ')' : '' ), '', (int) $row['id'] );
				}
			}
		}
		if ( 'hero' === $row['kind'] && 'nominee' === ( $set['status'] ?? '' ) ) {
			$set['week'] = $set['week'] ?? self::week_of();
		}
		$wpdb->update( self::t(), $set, array( 'id' => (int) $row['id'] ) );
		return self::fresh( array( 'item' => self::admin_shape( self::row( $row['id'] ) ) ) );
	}

	public static function admin_delete( $request ) {
		global $wpdb;
		$row = self::row( $request['id'] );
		if ( $row ) {
			$path = self::path_of( $row['photo'] );
			if ( $path && file_exists( $path ) ) {
				wp_delete_file( $path );
			}
			$wpdb->delete( self::t(), array( 'id' => (int) $row['id'] ) );
			$wpdb->delete( self::t( 'votes' ), array( 'item_id' => (int) $row['id'] ) );
		}
		return self::fresh( array( 'ok' => true ) );
	}

	public static function settings_get( $request ) {
		return self::fresh( self::settings() );
	}

	public static function settings_set( $request ) {
		$s = get_option( 'nros_civic_settings', array() );
		$s = is_array( $s ) ? $s : array();
		if ( null !== $request->get_param( 'solutions_tag' ) ) {
			$s['solutions_tag'] = self::clean( $request->get_param( 'solutions_tag' ), 60 );
		}
		if ( null !== $request->get_param( 'escalate_votes' ) ) {
			$s['escalate_votes'] = max( 2, min( 1000, (int) $request->get_param( 'escalate_votes' ) ) );
		}
		if ( null !== $request->get_param( 'open' ) ) {
			$s['open'] = (bool) $request->get_param( 'open' );
		}
		update_option( 'nros_civic_settings', $s, false );
		return self::settings_get( $request );
	}
}
