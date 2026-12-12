<?php
/**
 * r60 (1.39.0, DB 23) — সনদ (certificates) with a public যাচাই page.
 *
 * The publisher's ডিজাইন স্টুডিও draws the certificates in the browser. This
 * class only gives each person a serial number and a short token, so the QR on
 * the certificate opens /sonod/{token} and anyone can check that the
 * certificate is real (name, event, date, role) — or that it was revoked.
 *
 * Tables: nros_cert_events (one row per event/workshop) and nros_certs (one row
 * per person). Issuing is idempotent per event + name, so downloading the same
 * batch again gives the same serials instead of new ones.
 *
 * @package NewsroomOS
 */

defined( 'ABSPATH' ) || exit;

class NROS_Certificates {

	const REWRITE_OPTION = 'nros_cert_rewrite';
	const REWRITE_REV    = '1';
	const SEQ            = 'nros_cert_seq';
	const QV             = 'meeha_sonod';

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
		add_action( 'init', array( __CLASS__, 'rewrite' ), 20 );
		add_action( 'init', array( __CLASS__, 'maybe_flush' ), 99 );
		add_filter( 'query_vars', array( __CLASS__, 'query_vars' ) );
		add_action( 'template_redirect', array( __CLASS__, 'verify_page' ), 1 );
	}

	public static function t( $t ) {
		global $wpdb;
		return $wpdb->prefix . 'nros_cert' . ( 'events' === $t ? '_events' : 's' );
	}

	/**
	 * @param string $c Charset.
	 * @return string[]
	 */
	public static function schema( $c ) {
		$e = self::t( 'events' );
		$k = self::t( 'certs' );
		return array(
			"CREATE TABLE {$e} (
				id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
				title VARCHAR(255) NOT NULL DEFAULT '',
				kind VARCHAR(30) NOT NULL DEFAULT '',
				event_date VARCHAR(40) NOT NULL DEFAULT '',
				venue VARCHAR(255) NOT NULL DEFAULT '',
				template VARCHAR(40) NOT NULL DEFAULT '',
				issued INT UNSIGNED NOT NULL DEFAULT 0,
				created_by BIGINT UNSIGNED NOT NULL DEFAULT 0,
				created_at DATETIME NOT NULL,
				updated_at DATETIME NOT NULL,
				PRIMARY KEY  (id),
				KEY title (title(100))
			) {$c};",
			"CREATE TABLE {$k} (
				id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
				event_id BIGINT UNSIGNED NOT NULL,
				cert_no VARCHAR(30) NOT NULL,
				token VARCHAR(16) NOT NULL,
				name VARCHAR(190) NOT NULL DEFAULT '',
				role VARCHAR(190) NOT NULL DEFAULT '',
				title VARCHAR(190) NOT NULL DEFAULT '',
				status VARCHAR(10) NOT NULL DEFAULT 'active',
				revoke_reason VARCHAR(255) NOT NULL DEFAULT '',
				scans INT UNSIGNED NOT NULL DEFAULT 0,
				created_by BIGINT UNSIGNED NOT NULL DEFAULT 0,
				created_at DATETIME NOT NULL,
				updated_at DATETIME NOT NULL,
				PRIMARY KEY  (id),
				UNIQUE KEY cert_no (cert_no),
				UNIQUE KEY token (token),
				KEY event_name (event_id,name(100))
			) {$c};",
		);
	}

	// ---------------------------------------------------------------------
	// Public page: /sonod/{token} and /sonod/?no=SERIAL
	// ---------------------------------------------------------------------

	public static function verify_url( $token ) {
		$pretty = (bool) get_option( 'permalink_structure' );
		if ( '' === $token ) {
			return $pretty ? home_url( '/sonod/' ) : add_query_arg( self::QV, '_', home_url( '/' ) );
		}
		return $pretty ? home_url( '/sonod/' . rawurlencode( $token ) ) : add_query_arg( self::QV, rawurlencode( $token ), home_url( '/' ) );
	}

	public static function rewrite() {
		add_rewrite_rule( '^sonod/?$', 'index.php?' . self::QV . '=_', 'top' );
		add_rewrite_rule( '^sonod/([A-Za-z0-9-]{4,30})/?$', 'index.php?' . self::QV . '=$matches[1]', 'top' );
	}

	public static function maybe_flush() {
		if ( get_option( self::REWRITE_OPTION ) !== self::REWRITE_REV ) {
			flush_rewrite_rules( false );
			update_option( self::REWRITE_OPTION, self::REWRITE_REV, true );
		}
	}

	public static function query_vars( $v ) {
		$v[] = self::QV;
		return $v;
	}

	/** Certificate (joined with its event) by token or serial. */
	public static function find( $code ) {
		global $wpdb;
		$code = trim( (string) $code );
		if ( '' === $code || strlen( $code ) > 30 ) {
			return null;
		}
		$k = self::t( 'certs' );
		$e = self::t( 'events' );
		$r = $wpdb->get_row( $wpdb->prepare( "SELECT c.*, e.title AS event_title, e.event_date, e.venue, e.kind FROM {$k} c LEFT JOIN {$e} e ON e.id = c.event_id WHERE c.token = %s OR c.cert_no = %s LIMIT 1", strtolower( $code ), strtoupper( $code ) ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return $r ? $r : null;
	}

	public static function public_view( $r ) {
		return array(
			'status'     => 'revoked' === $r['status'] ? 'revoked' : 'active',
			'name'       => (string) $r['name'],
			'role'       => (string) $r['role'],
			'title'      => (string) $r['title'],
			'serial'     => (string) $r['cert_no'],
			'event'      => (string) $r['event_title'],
			'event_date' => (string) $r['event_date'],
			'venue'      => (string) $r['venue'],
			'issued_at'  => substr( (string) $r['created_at'], 0, 10 ),
		);
	}

	public static function verify_page() {
		$code = (string) get_query_var( self::QV );
		if ( '' === $code ) {
			return;
		}
		$code = '_' === $code ? '' : $code;
		if ( '' === $code && isset( $_GET['no'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			$code = sanitize_text_field( wp_unslash( $_GET['no'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		}
		nocache_headers();
		header( 'X-Robots-Tag: noindex, nofollow' );
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		do_action( 'litespeed_control_set_nocache', 'meeha sonod' ); // phpcs:ignore WordPress.NamingConventions.ValidHookName
		$r = $code ? self::find( $code ) : null;
		if ( $r ) {
			global $wpdb;
			$wpdb->query( $wpdb->prepare( 'UPDATE ' . self::t( 'certs' ) . ' SET scans = scans + 1 WHERE id = %d', $r['id'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		}
		status_header( $r || '' === $code ? 200 : 404 );
		header( 'Content-Type: text/html; charset=utf-8' );
		self::render( $r ? self::public_view( $r ) : null, $code );
		exit;
	}

	protected static function bn( $s ) {
		return strtr( (string) $s, array( '0' => '০', '1' => '১', '2' => '২', '3' => '৩', '4' => '৪', '5' => '৫', '6' => '৬', '7' => '৭', '8' => '৮', '9' => '৯' ) );
	}

	protected static function bn_date( $d ) {
		if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})/', (string) $d, $m ) ) {
			return (string) $d;
		}
		$months = array( 'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর' );
		return self::bn( (int) $m[3] ) . ' ' . $months[ (int) $m[2] - 1 ] . ' ' . self::bn( $m[1] );
	}

	protected static function render( $v, $code ) {
		$org  = NROS_Brand::get();
		$blue = $org['color_primary'];
		$st   = $v ? $v['status'] : 'unknown';
		$tone = array(
			'active'  => array( '#047857', '#ecfdf5', '✓', 'সনদটি আসল — ' . $org['name_bn'] . ' দিয়েছে' ),
			'revoked' => array( '#b91c1c', '#fef2f2', '✕', 'সনদটি বাতিল করা হয়েছে' ),
			'unknown' => array( '#475569', '#f1f5f9', '?', 'এই নম্বরের কোনো সনদ নেই' ),
		);
		$t    = $tone[ $st ];
		$font = esc_url( NROS_URL . 'assets/brand/' );
		$home = esc_url( home_url( '/' ) );
		?><!doctype html>
<html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title><?php echo esc_html( ( $v ? $v['name'] . ' — ' : '' ) . 'সনদ যাচাই · ' . $org['name_bn'] ); ?></title>
<style>
@font-face{font-family:"MS";src:url("<?php echo $font; // phpcs:ignore ?>meeha-sans-bn-400.woff2") format("woff2");font-weight:400}
@font-face{font-family:"MS";src:url("<?php echo $font; // phpcs:ignore ?>meeha-sans-bn-600.woff2") format("woff2");font-weight:600}
*{box-sizing:border-box}body{margin:0;font-family:"MS","Noto Sans Bengali",system-ui,sans-serif;background:linear-gradient(160deg,#0b1f3a,#062a57 55%,#0b1f3a);min-height:100vh;color:#0f172a;display:flex;justify-content:center;padding:28px 14px}
.w{width:100%;max-width:440px}.top{display:flex;align-items:center;justify-content:space-between;color:#fff;margin-bottom:16px}.top b{font-size:20px}.top span{font-size:12px;opacity:.75}
.c{background:#fff;border-radius:22px;overflow:hidden;box-shadow:0 30px 60px rgba(0,0,0,.35)}
.st{display:flex;align-items:center;gap:12px;padding:16px 18px;background:<?php echo esc_attr( $t[1] ); ?>;color:<?php echo esc_attr( $t[0] ); ?>;font-weight:600;font-size:16px}
.st i{font-style:normal;flex:none;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:<?php echo esc_attr( $t[0] ); ?>;color:#fff;font-size:18px}
.p{padding:22px 20px;text-align:center}.seal{width:64px;height:64px;margin:0 auto 10px;border-radius:50%;background:radial-gradient(circle,#f6e7ad,#c9a24a);display:flex;align-items:center;justify-content:center;font-size:30px}
h1{font-size:23px;margin:4px 0 4px}.r{color:#475569;font-size:14px}.ev{display:inline-block;margin-top:12px;padding:6px 14px;border-radius:12px;background:<?php echo esc_attr( $blue ); ?>;color:#fff;font-size:14px;line-height:1.5}
dl{margin:18px 0 0;text-align:left;border-top:1px solid #e2e8f0}dl div{display:flex;justify-content:space-between;gap:10px;padding:10px 2px;border-bottom:1px solid #f1f5f9;font-size:14px}dt{color:#64748b;flex:none}dd{margin:0;font-weight:600;text-align:right}
.f{padding:14px 20px 18px;font-size:12.5px;color:#64748b;text-align:center;background:#f8fafc}.f a{color:<?php echo esc_attr( $blue ); ?>;font-weight:600;text-decoration:none}
form{display:flex;gap:8px;margin-top:14px}input{flex:1;min-width:0;padding:11px 12px;border-radius:12px;border:1px solid #cbd5e1;font:inherit}button{padding:11px 16px;border:0;border-radius:12px;background:<?php echo esc_attr( $blue ); ?>;color:#fff;font:inherit;font-weight:600}
.warn{margin-top:14px;padding:10px 12px;border-radius:12px;background:#fef2f2;color:#b91c1c;font-size:13px}
</style></head><body><div class="w">
<div class="top"><b><?php echo esc_html( $org['name_bn'] ); ?></b><span>সনদ যাচাই</span></div>
<div class="c">
<div class="st"><i><?php echo esc_html( $t[2] ); ?></i><?php echo esc_html( $t[3] ); ?></div>
<div class="p">
<?php if ( $v ) : ?>
	<div class="seal">🏅</div>
	<h1><?php echo esc_html( $v['name'] ); ?></h1>
	<?php if ( $v['role'] ) : ?><div class="r"><?php echo esc_html( $v['role'] ); ?></div><?php endif; ?>
	<?php if ( $v['event'] ) : ?><div class="ev"><?php echo esc_html( $v['event'] ); ?></div><?php endif; ?>
	<dl>
		<?php if ( $v['title'] ) : ?><div><dt>সনদ</dt><dd><?php echo esc_html( $v['title'] ); ?></dd></div><?php endif; ?>
		<?php if ( $v['event_date'] ) : ?><div><dt>তারিখ</dt><dd><?php echo esc_html( self::bn_date( $v['event_date'] ) ); ?></dd></div><?php endif; ?>
		<?php if ( $v['venue'] ) : ?><div><dt>স্থান</dt><dd><?php echo esc_html( $v['venue'] ); ?></dd></div><?php endif; ?>
		<div><dt>সনদ নম্বর</dt><dd><?php echo esc_html( $v['serial'] ); ?></dd></div>
		<div><dt>দিয়েছে</dt><dd><?php echo esc_html( $org['name_bn'] ); ?></dd></div>
	</dl>
	<?php if ( 'active' !== $st ) : ?><div class="warn">এই সনদটি এখন বৈধ নয়। সন্দেহ হলে <?php echo esc_html( $org['name_bn'] ); ?>-এর অফিসে যোগাযোগ করুন।</div><?php endif; ?>
<?php else : ?>
	<p style="margin:0;color:#475569"><?php echo $code ? 'এই নম্বর বা কোডের কোনো সনদ পাওয়া যায়নি। সনদের নিচের নম্বরটি ঠিক করে আবার লিখুন। ভুয়া সনদ হলে আমাদের জানান।' : 'সনদের নিচে লেখা নম্বর দিয়ে যাচাই করুন।'; ?></p>
	<form method="get" action="<?php echo esc_url( self::verify_url( '' ) ); ?>"><?php if ( ! get_option( 'permalink_structure' ) ) : ?><input type="hidden" name="<?php echo esc_attr( self::QV ); ?>" value="_"><?php endif; ?><input name="no" placeholder="যেমন MS-26-0001" value="<?php echo esc_attr( $code ); ?>"><button>যাচাই</button></form>
<?php endif; ?>
</div>
<div class="f">যাচাই করেছে <a href="<?php echo $home; // phpcs:ignore ?>"><?php echo esc_html( $org['website'] ); ?></a><?php echo $org['phone'] ? ' · ফোন ' . esc_html( $org['phone'] ) : ''; ?><br><?php echo esc_html( current_time( 'j/n/Y g:i a' ) ); ?></div>
</div></div></body></html>
		<?php
	}

	// ---------------------------------------------------------------------
	// REST
	// ---------------------------------------------------------------------

	public static function register_routes() {
		$ns  = NROS_API_NS;
		$stf = array( 'NROS_Core', 'require_staff' );
		$pub = array( 'NROS_Core', 'require_publisher' );
		$r   = function ( $path, $method, $cb, $perm ) use ( $ns ) {
			register_rest_route( $ns, $path, array( 'methods' => $method, 'callback' => array( __CLASS__, $cb ), 'permission_callback' => $perm ) );
		};
		$r( '/certs/verify/(?P<code>[A-Za-z0-9-]{4,30})', 'GET', 'verify_json', '__return_true' );
		$r( '/admin/certs/events', 'GET', 'events', $stf );
		$r( '/admin/certs/events/(?P<id>\d+)', 'GET', 'event_certs', $stf );
		$r( '/admin/certs/issue', 'POST', 'issue', $stf );
		$r( '/admin/certs/(?P<id>\d+)/revoke', 'POST', 'revoke', $pub );
	}

	public static function verify_json( $request ) {
		$r = self::find( (string) $request['code'] );
		if ( ! $r ) {
			return new WP_REST_Response( array( 'found' => false ), 404 );
		}
		return array( 'found' => true, 'cert' => self::public_view( $r ) );
	}

	public static function events() {
		global $wpdb;
		$rows = $wpdb->get_results( 'SELECT * FROM ' . self::t( 'events' ) . ' ORDER BY id DESC LIMIT 100', ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		return array( 'items' => array_map( array( __CLASS__, 'shape_event' ), (array) $rows ) );
	}

	protected static function shape_event( $e ) {
		return array(
			'id'         => (int) $e['id'],
			'title'      => (string) $e['title'],
			'kind'       => (string) $e['kind'],
			'event_date' => (string) $e['event_date'],
			'venue'      => (string) $e['venue'],
			'template'   => (string) $e['template'],
			'issued'     => (int) $e['issued'],
			'created_at' => (string) $e['created_at'],
		);
	}

	protected static function shape_cert( $c ) {
		return array(
			'id'     => (int) $c['id'],
			'serial' => (string) $c['cert_no'],
			'token'  => (string) $c['token'],
			'name'   => (string) $c['name'],
			'role'   => (string) $c['role'],
			'status' => (string) $c['status'],
			'scans'  => (int) $c['scans'],
			'url'    => self::verify_url( (string) $c['token'] ),
		);
	}

	public static function event_certs( $request ) {
		global $wpdb;
		$id = (int) $request['id'];
		$e  = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'events' ) . ' WHERE id = %d', $id ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		if ( ! $e ) {
			return new WP_Error( 'nros_not_found', 'ইভেন্ট পাওয়া যায়নি।', array( 'status' => 404 ) );
		}
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'certs' ) . ' WHERE event_id = %d ORDER BY id ASC', $id ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		return array( 'event' => self::shape_event( $e ), 'items' => array_map( array( __CLASS__, 'shape_cert' ), (array) $rows ) );
	}

	/** MS-26-0001: prefix from the org's short name, the year, a running number per year. */
	protected static function next_serial() {
		$year = gmdate( 'y' );
		$seq  = get_option( self::SEQ, array() );
		$seq  = is_array( $seq ) ? $seq : array();
		$n    = isset( $seq[ $year ] ) ? (int) $seq[ $year ] + 1 : 1;
		$seq[ $year ] = $n;
		update_option( self::SEQ, $seq, false );
		$pre = apply_filters( 'nros_cert_serial_prefix', 'MS' );
		return sprintf( '%s-%s-%04d', $pre, $year, $n );
	}

	protected static function new_token() {
		global $wpdb;
		$k = self::t( 'certs' );
		for ( $i = 0; $i < 8; $i++ ) {
			$tok = strtolower( wp_generate_password( 8, false, false ) );
			if ( ! $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$k} WHERE token = %s", $tok ) ) ) { // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				return $tok;
			}
		}
		return strtolower( wp_generate_password( 12, false, false ) );
	}

	/**
	 * POST /admin/certs/issue { event_id?, event:{title,kind,date,venue,template}, title, people:[{name,role}] }
	 * Returns each person's serial + verify URL (same as before for names already issued).
	 */
	public static function issue( $request ) {
		global $wpdb;
		$p      = (array) $request->get_json_params();
		$ev     = isset( $p['event'] ) && is_array( $p['event'] ) ? $p['event'] : array();
		$people = isset( $p['people'] ) && is_array( $p['people'] ) ? array_slice( $p['people'], 0, 500 ) : array();
		if ( ! $people ) {
			return new WP_Error( 'nros_bad', 'নামের তালিকা খালি।', array( 'status' => 400 ) );
		}
		$now   = current_time( 'mysql' );
		$uid   = get_current_user_id();
		$et    = self::t( 'events' );
		$kt    = self::t( 'certs' );
		$title = sanitize_text_field( (string) ( $ev['title'] ?? '' ) );
		$date  = sanitize_text_field( (string) ( $ev['date'] ?? '' ) );
		$eid   = (int) ( $p['event_id'] ?? 0 );
		if ( ! $eid && '' !== $title ) {
			$eid = (int) $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$et} WHERE title = %s AND event_date = %s ORDER BY id DESC LIMIT 1", $title, $date ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		}
		$row = array(
			'title'      => $title,
			'kind'       => sanitize_key( (string) ( $ev['kind'] ?? '' ) ),
			'event_date' => $date,
			'venue'      => sanitize_text_field( (string) ( $ev['venue'] ?? '' ) ),
			'template'   => sanitize_key( (string) ( $ev['template'] ?? '' ) ),
			'updated_at' => $now,
		);
		if ( $eid ) {
			$wpdb->update( $et, $row, array( 'id' => $eid ) );
		} else {
			$wpdb->insert( $et, $row + array( 'created_by' => $uid, 'created_at' => $now ) );
			$eid = (int) $wpdb->insert_id;
		}
		if ( ! $eid ) {
			return new WP_Error( 'nros_db', 'ইভেন্ট সেভ করা যায়নি।', array( 'status' => 500 ) );
		}
		$ctitle = sanitize_text_field( (string) ( $p['title'] ?? '' ) );
		$out    = array();
		foreach ( $people as $pp ) {
			$name = sanitize_text_field( (string) ( is_array( $pp ) ? ( $pp['name'] ?? '' ) : $pp ) );
			$role = sanitize_text_field( (string) ( is_array( $pp ) ? ( $pp['role'] ?? '' ) : '' ) );
			if ( '' === $name ) {
				continue;
			}
			$have = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$kt} WHERE event_id = %d AND name = %s LIMIT 1", $eid, $name ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( $have ) {
				if ( $have['role'] !== $role || $have['title'] !== $ctitle ) {
					$wpdb->update( $kt, array( 'role' => $role, 'title' => $ctitle, 'updated_at' => $now ), array( 'id' => $have['id'] ) );
					$have['role'] = $role;
				}
				$out[] = self::shape_cert( $have );
				continue;
			}
			$c = array(
				'event_id'   => $eid,
				'cert_no'    => self::next_serial(),
				'token'      => self::new_token(),
				'name'       => $name,
				'role'       => $role,
				'title'      => $ctitle,
				'status'     => 'active',
				'created_by' => $uid,
				'created_at' => $now,
				'updated_at' => $now,
			);
			if ( $wpdb->insert( $kt, $c ) ) {
				$c['id']    = (int) $wpdb->insert_id;
				$c['scans'] = 0;
				$out[]      = self::shape_cert( $c );
			}
		}
		$n = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$kt} WHERE event_id = %d", $eid ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$wpdb->update( $et, array( 'issued' => $n ), array( 'id' => $eid ) );
		return array( 'event_id' => $eid, 'items' => $out, 'verify_base' => self::verify_url( '' ) );
	}

	public static function revoke( $request ) {
		global $wpdb;
		$p      = (array) $request->get_json_params();
		$undo   = ! empty( $p['undo'] );
		$reason = sanitize_text_field( (string) ( $p['reason'] ?? '' ) );
		$ok     = $wpdb->update( self::t( 'certs' ), array( 'status' => $undo ? 'active' : 'revoked', 'revoke_reason' => $undo ? '' : $reason, 'updated_at' => current_time( 'mysql' ) ), array( 'id' => (int) $request['id'] ) );
		return array( 'ok' => false !== $ok );
	}
}
