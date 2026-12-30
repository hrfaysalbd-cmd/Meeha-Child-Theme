<?php
/**
 * NROS_Social (r77, newsroom-os 1.48.0) — "সোশ্যালে দিন": from the publisher to Facebook Pages and
 * Instagram in one press, the news link as the first comment, a queue with times, retries that never
 * post twice, and the daily শুভ সকাল card.
 *
 *   accounts  Pages / Instagram accounts and their (encrypted) keys. Separate from ভিউ/ইনসাইট, so
 *             disconnecting one never breaks the other; the Meta app's id and secret are shared.
 *   posts     one row per account per post. `batch` (made by the app) + account is unique: pressing
 *             twice, or two cron runs at once, cannot make a second row.
 *
 * Never twice: just before the call that makes a post visible the row is marked "asked". If no clear
 * answer comes (timeout, 5xx, the server stops), the next try first looks on the Page for that post.
 *
 * শুভ সকাল cards are drawn in the browser (only it shapes Bengali letters) for days ahead; the
 * server only posts the finished picture at the chosen time.
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NROS_Social {

	const CRON_HOOK = 'nros_social_tick';
	/** Waits (seconds) between tries. */
	const WAITS     = array( 60, 300, 900, 3600, 10800 );
	/** A post this late is not sent any more (the server was down): the desk decides. */
	const LATE_NEWS    = 43200;
	const LATE_MORNING = 10800;
	const LOCK         = 600;

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
		add_action( self::CRON_HOOK, array( __CLASS__, 'tick' ) );
		add_filter(
			'cron_schedules',
			function ( $s ) {
				$s['nros_social_min'] = array( 'interval' => 60, 'display' => 'Newsroom OS social (1 min)' );
				return $s;
			}
		);
		add_action(
			'init',
			function () {
				if ( ! wp_next_scheduled( self::CRON_HOOK ) ) {
					wp_schedule_event( time() + 60, 'nros_social_min', self::CRON_HOOK );
				}
			}
		);
	}

	public static function table( $name ) {
		global $wpdb;
		return $wpdb->prefix . 'nros_social_' . $name;
	}

	public static function schema( $cc ) {
		$a = self::table( 'accounts' );
		$p = self::table( 'posts' );
		return array(
			"CREATE TABLE {$a} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			platform VARCHAR(20) NOT NULL,
			ext_id VARCHAR(100) NOT NULL,
			page_id VARCHAR(100) NOT NULL DEFAULT '',
			name VARCHAR(200) NOT NULL DEFAULT '',
			handle VARCHAR(120) NOT NULL DEFAULT '',
			url VARCHAR(400) NOT NULL DEFAULT '',
			avatar TEXT NULL,
			token_enc TEXT NULL,
			missing VARCHAR(300) NOT NULL DEFAULT '',
			status VARCHAR(20) NOT NULL DEFAULT 'ok',
			last_error VARCHAR(500) NOT NULL DEFAULT '',
			picked TINYINT(1) NOT NULL DEFAULT 1,
			created_by BIGINT UNSIGNED NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY platform_ext (platform, ext_id)
		) {$cc};",
			"CREATE TABLE {$p} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			batch VARCHAR(40) NOT NULL,
			account_id BIGINT UNSIGNED NOT NULL,
			platform VARCHAR(20) NOT NULL,
			account_name VARCHAR(200) NOT NULL DEFAULT '',
			kind VARCHAR(20) NOT NULL DEFAULT 'news',
			post_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			title VARCHAR(300) NOT NULL DEFAULT '',
			caption MEDIUMTEXT NULL,
			images TEXT NULL,
			link VARCHAR(800) NOT NULL DEFAULT '',
			link_mode VARCHAR(12) NOT NULL DEFAULT 'comment',
			comment_text TEXT NULL,
			scheduled_at DATETIME NOT NULL,
			next_try DATETIME NOT NULL,
			status VARCHAR(12) NOT NULL DEFAULT 'queued',
			attempts INT NOT NULL DEFAULT 0,
			asked_at DATETIME NULL,
			container VARCHAR(100) NOT NULL DEFAULT '',
			container_at DATETIME NULL,
			ext_id VARCHAR(120) NOT NULL DEFAULT '',
			ext_url VARCHAR(500) NOT NULL DEFAULT '',
			last_error VARCHAR(500) NOT NULL DEFAULT '',
			comment_status VARCHAR(12) NOT NULL DEFAULT 'none',
			comment_attempts INT NOT NULL DEFAULT 0,
			comment_asked TINYINT(1) NOT NULL DEFAULT 0,
			comment_id VARCHAR(120) NOT NULL DEFAULT '',
			comment_error VARCHAR(500) NOT NULL DEFAULT '',
			lock_key VARCHAR(20) NOT NULL DEFAULT '',
			lock_until DATETIME NULL,
			created_by BIGINT UNSIGNED NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			posted_at DATETIME NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY batch_account (batch, account_id),
			KEY due (status, next_try),
			KEY post_idx (post_id),
			KEY sched (scheduled_at)
		) {$cc};",
		);
	}

	// ---------------------------------------------------------------------
	// Access + settings
	// ---------------------------------------------------------------------

	public static function settings() {
		$s = get_option( 'nros_social_settings', array() );
		$s = is_array( $s ) ? $s : array();
		return array(
			'editors'      => ! empty( $s['editors'] ),
			'link_mode'    => isset( $s['link_mode'] ) && in_array( $s['link_mode'], array( 'comment', 'body', 'none' ), true ) ? $s['link_mode'] : 'comment',
			'comment_text' => ! empty( $s['comment_text'] ) ? (string) $s['comment_text'] : 'বিস্তারিত পড়ুন: {link}',
			'ask'          => ! isset( $s['ask'] ) || ! empty( $s['ask'] ), // open "সোশ্যালে দিন" by itself after a news is published
			'config_id'    => isset( $s['config_id'] ) ? (string) $s['config_id'] : '',
		);
	}

	public static function is_boss( $user ) {
		return $user instanceof WP_User && ( user_can( $user, 'nros_publisher' ) || user_can( $user, 'manage_options' ) );
	}

	public static function can_post( $user ) {
		return $user instanceof WP_User && ( self::is_boss( $user ) || ( user_can( $user, 'edit_others_posts' ) && self::settings()['editors'] ) );
	}

	public static function perm_post( $request ) {
		$user = NROS_Auth::get_user_from_request( $request );
		if ( ! $user || is_wp_error( $user ) ) {
			return new WP_Error( 'nros_unauthorized', 'লগইন প্রয়োজন।', array( 'status' => 401 ) );
		}
		return self::can_post( $user ) ? true : new WP_Error( 'nros_forbidden', 'সোশ্যালে পোস্ট করার অনুমতি নেই। পাবলিশার সেটিংস থেকে চালু করতে পারেন।', array( 'status' => 403 ) );
	}

	protected static function uid( $request ) {
		$u = NROS_Auth::get_user_from_request( $request );
		return $u instanceof WP_User ? (int) $u->ID : 0;
	}

	protected static function bad( $msg, $status = 400 ) {
		return new WP_Error( 'nros_social', $msg, array( 'status' => $status ) );
	}

	protected static function out( $data, $status = 200 ) {
		$r = new WP_REST_Response( $data, $status );
		$r->header( 'Cache-Control', 'no-store' );
		return $r;
	}

	protected static function now( $plus = 0 ) {
		return gmdate( 'Y-m-d H:i:s', time() + $plus );
	}

	protected static function ts( $gmt ) {
		return $gmt ? (int) strtotime( $gmt . ' UTC' ) : 0;
	}

	protected static function iso( $gmt ) {
		return $gmt ? gmdate( 'c', self::ts( $gmt ) ) : null;
	}

	public static function register_routes() {
		$ns   = NROS_API_NS;
		$desk = array( __CLASS__, 'perm_post' );
		$boss = array( 'NROS_Core', 'require_publisher' );
		$r    = function ( $path, $method, $cb, $perm ) use ( $ns ) {
			register_rest_route( $ns, $path, array( 'methods' => $method, 'callback' => array( __CLASS__, $cb ), 'permission_callback' => $perm ) );
		};
		$r( '/social/state', 'GET', 'state', $desk );
		$r( '/social/settings', 'POST', 'save_settings', $boss );
		$r( '/social/connect', 'POST', 'connect', $boss );
		$r( '/social/pending', 'GET', 'pending', $boss );
		$r( '/social/pending', 'POST', 'pending_add', $boss );
		$r( '/social/accounts/(?P<id>\d+)', 'PATCH', 'patch_account', $boss );
		$r( '/social/accounts/(?P<id>\d+)', 'DELETE', 'delete_account', $boss );
		$r( '/social/accounts/(?P<id>\d+)/check', 'POST', 'check_account', $boss );
		$r( '/social/posts', 'GET', 'list_posts', $desk );
		$r( '/social/posts', 'POST', 'create_posts', $desk );
		$r( '/social/posts/run', 'POST', 'run_batch', $desk );
		$r( '/social/posts/(?P<id>\d+)', 'PATCH', 'patch_post', $desk );
		$r( '/social/morning', 'GET', 'get_morning', $boss );
		$r( '/social/morning', 'POST', 'save_morning', $boss );
		$r( '/social/morning/day', 'POST', 'save_morning_day', $boss );
	}

	// ---------------------------------------------------------------------
	// Accounts
	// ---------------------------------------------------------------------

	public static function account( $id ) {
		global $wpdb;
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::table( 'accounts' ) . ' WHERE id = %d', (int) $id ) ); // phpcs:ignore WordPress.DB.PreparedSQL
	}

	protected static function accounts() {
		global $wpdb;
		return (array) $wpdb->get_results( 'SELECT * FROM ' . self::table( 'accounts' ) . ' ORDER BY platform, id' ); // phpcs:ignore WordPress.DB.PreparedSQL
	}

	/** Never the key. */
	protected static function shape_account( $a ) {
		return array(
			'id'         => (int) $a->id,
			'platform'   => (string) $a->platform,
			'name'       => (string) $a->name,
			'handle'     => (string) $a->handle,
			'url'        => (string) $a->url,
			'avatar'     => (string) $a->avatar,
			'status'     => (string) $a->status,
			'last_error' => (string) $a->last_error,
			'missing'    => '' !== (string) $a->missing ? explode( ',', (string) $a->missing ) : array(),
			'picked'     => (bool) $a->picked,
		);
	}

	public static function state( $request ) {
		$user = NROS_Auth::get_user_from_request( $request );
		$boss = self::is_boss( $user );
		$set  = self::settings();
		$out  = array(
			'accounts' => array_map( array( __CLASS__, 'shape_account' ), self::accounts() ),
			'settings' => $set,
			'boss'     => $boss,
			'ready'    => NROS_VI_Providers::app_ready( 'facebook' ),
			'last_run' => get_option( 'nros_social_last_run' ) ? gmdate( 'c', (int) get_option( 'nros_social_last_run' ) ) : null,
		);
		if ( $boss ) {
			$out['app'] = array(
				'id'       => NROS_VI_Providers::app( 'facebook' )['id'],
				'redirect' => NROS_VI_Providers::redirect_uri( 'facebook' ),
				'version'  => NROS_VI_Providers::app( 'facebook' )['version'],
				'privacy'  => get_privacy_policy_url(),
			);
		} else {
			unset( $out['settings']['config_id'] );
		}
		return self::out( $out );
	}

	public static function save_settings( $request ) {
		$p   = (array) $request->get_json_params();
		$cur = self::settings();
		foreach ( array( 'editors', 'ask' ) as $k ) {
			if ( isset( $p[ $k ] ) ) {
				$cur[ $k ] = (bool) $p[ $k ];
			}
		}
		if ( isset( $p['link_mode'] ) && in_array( $p['link_mode'], array( 'comment', 'body', 'none' ), true ) ) {
			$cur['link_mode'] = $p['link_mode'];
		}
		if ( isset( $p['comment_text'] ) ) {
			$cur['comment_text'] = mb_substr( sanitize_textarea_field( (string) $p['comment_text'] ), 0, 500 );
		}
		if ( isset( $p['config_id'] ) ) {
			$cur['config_id'] = preg_replace( '/\D/', '', (string) $p['config_id'] );
		}
		update_option( 'nros_social_settings', $cur, false );
		return self::state( $request );
	}

	public static function connect( $request ) {
		if ( ! NROS_VI_Providers::app_ready( 'facebook' ) ) {
			return self::bad( 'আগে Meta অ্যাপের App ID ও App Secret বসান।' );
		}
		$p     = (array) $request->get_json_params();
		$ig    = ! empty( $p['instagram'] );
		$state = wp_generate_password( 32, false, false );
		set_transient(
			'nros_vi_st_' . $state,
			array(
				'provider' => 'facebook',
				'purpose'  => 'social',
				'ig'       => $ig,
				'user'     => self::uid( $request ),
				'return'   => NROS_VI::safe_return( isset( $p['return'] ) ? $p['return'] : '' ),
			),
			15 * MINUTE_IN_SECONDS
		);
		return self::out( array( 'url' => NROS_Social_API::auth_url( $state, $ig, self::settings()['config_id'] ) ) );
	}

	/** Called by NROS_VI::oauth_callback() when the sign-in was started here. Always redirects. */
	public static function oauth_return( $request, $st ) {
		$back = $st['return'];
		$err  = $request->get_param( 'error' );
		if ( $err ) {
			$d = $request->get_param( 'error_description' );
			NROS_VI::bounce( $back, array( 'so_error' => mb_substr( sanitize_text_field( (string) ( $d ? $d : $err ) ), 0, 200 ) ) );
		}
		$pages = NROS_VI_Providers::facebook_exchange( (string) $request->get_param( 'code' ) );
		if ( is_wp_error( $pages ) ) {
			NROS_VI::bounce( $back, array( 'so_error' => mb_substr( $pages->get_error_message(), 0, 200 ) ) );
		}
		if ( ! $pages ) {
			NROS_VI::bounce( $back, array( 'so_error' => 'কোনো পেজ পাওয়া যায়নি। পেজের অ্যাডমিন হতে হবে, আর সাইন-ইনের সময় পেজগুলো টিক দিতে হবে।' ) );
		}
		$list = array();
		foreach ( array_slice( $pages, 0, 40 ) as $pg ) {
			$tok    = NROS_Core::encrypt( $pg['token'] );
			$list[] = array( 'platform' => 'facebook', 'id' => $pg['id'], 'page' => $pg['id'], 'name' => $pg['name'], 'handle' => '', 'url' => $pg['link'], 'picture' => $pg['picture'], 'token' => $tok );
			if ( ! empty( $st['ig'] ) ) {
				$ig = NROS_Social_API::instagram_of( $pg['id'], $pg['token'] );
				if ( $ig ) {
					$list[] = array( 'platform' => 'instagram', 'id' => $ig['id'], 'page' => $pg['id'], 'name' => $ig['name'], 'handle' => $ig['username'], 'url' => 'https://www.instagram.com/' . rawurlencode( $ig['username'] ) . '/', 'picture' => $ig['picture'], 'token' => $tok );
				}
			}
		}
		$key = wp_generate_password( 24, false, false );
		set_transient( 'nros_so_pd_' . $key, array( 'user' => (int) $st['user'], 'list' => $list, 'ig' => ! empty( $st['ig'] ) ), 30 * MINUTE_IN_SECONDS );
		NROS_VI::bounce( $back, array( 'so_pick' => $key ) );
	}

	protected static function read_pending( $request, $key ) {
		$key = sanitize_text_field( (string) $key );
		$p   = $key ? get_transient( 'nros_so_pd_' . $key ) : false;
		return $p && (int) $p['user'] === self::uid( $request ) ? $p : null;
	}

	public static function pending( $request ) {
		$p = self::read_pending( $request, $request->get_param( 'key' ) );
		if ( ! $p ) {
			return self::bad( 'তালিকার মেয়াদ শেষ। আবার "যোগ করুন" চাপুন।', 404 );
		}
		$have = array();
		foreach ( self::accounts() as $a ) {
			$have[ $a->platform . $a->ext_id ] = true;
		}
		return self::out(
			array(
				'instagram' => $p['ig'],
				'items'     => array_map(
					function ( $x ) use ( $have ) {
						return array( 'key' => $x['platform'] . ':' . $x['id'], 'platform' => $x['platform'], 'name' => $x['name'], 'handle' => $x['handle'], 'picture' => $x['picture'], 'connected' => isset( $have[ $x['platform'] . $x['id'] ] ) );
					},
					$p['list']
				),
			)
		);
	}

	public static function pending_add( $request ) {
		global $wpdb;
		$b = (array) $request->get_json_params();
		$k = isset( $b['key'] ) ? (string) $b['key'] : '';
		$p = self::read_pending( $request, $k );
		if ( ! $p ) {
			return self::bad( 'তালিকার মেয়াদ শেষ। আবার "যোগ করুন" চাপুন।', 404 );
		}
		$want = isset( $b['items'] ) ? array_map( 'strval', (array) $b['items'] ) : array();
		$t    = self::table( 'accounts' );
		$n    = 0;
		foreach ( $p['list'] as $x ) {
			if ( ! in_array( $x['platform'] . ':' . $x['id'], $want, true ) ) {
				continue;
			}
			$row = array(
				'page_id'    => $x['page'],
				'name'       => mb_substr( $x['name'], 0, 190 ),
				'handle'     => mb_substr( $x['handle'], 0, 110 ),
				'url'        => esc_url_raw( $x['url'] ),
				'avatar'     => esc_url_raw( $x['picture'] ),
				'token_enc'  => $x['token'],
				'status'     => 'ok',
				'last_error' => '',
				'updated_at' => self::now(),
			);
			$id = (int) $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$t} WHERE platform = %s AND ext_id = %s", $x['platform'], $x['id'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL
			if ( $id ) {
				$wpdb->update( $t, $row, array( 'id' => $id ) );
			} else {
				$wpdb->insert( $t, $row + array( 'platform' => $x['platform'], 'ext_id' => $x['id'], 'created_by' => self::uid( $request ), 'created_at' => self::now() ) );
				$id = (int) $wpdb->insert_id;
			}
			self::check( self::account( $id ) );
			++$n;
		}
		delete_transient( 'nros_so_pd_' . sanitize_text_field( $k ) );
		return self::out( array( 'added' => $n ) );
	}

	/** Does the key still work, and may it post and comment? */
	protected static function check( $acc ) {
		global $wpdb;
		$tok = NROS_Core::decrypt( (string) $acc->token_enc );
		$r   = NROS_Social_API::get( $acc->ext_id, array( 'fields' => 'id' ), $tok );
		$set = array( 'updated_at' => self::now() );
		if ( is_wp_error( $r ) ) {
			$set['status']     = 'auth' === NROS_Social_API::why( $r ) ? 'expired' : 'error';
			$set['last_error'] = mb_substr( NROS_Social_API::explain( $r ), 0, 480 );
		} else {
			$set['status']     = 'ok';
			$set['last_error'] = '';
			$have              = NROS_Social_API::granted( $tok );
			$set['missing']    = null === $have ? '' : implode( ',', array_values( array_diff( array_keys( NROS_Social_API::NEED[ $acc->platform ] ), $have ) ) );
		}
		$wpdb->update( self::table( 'accounts' ), $set, array( 'id' => (int) $acc->id ) );
	}

	public static function check_account( $request ) {
		$a = self::account( $request['id'] );
		if ( ! $a ) {
			return self::bad( 'অ্যাকাউন্ট নেই।', 404 );
		}
		self::check( $a );
		return self::out( self::shape_account( self::account( $a->id ) ) );
	}

	public static function patch_account( $request ) {
		global $wpdb;
		$p = (array) $request->get_json_params();
		if ( isset( $p['picked'] ) ) {
			$wpdb->update( self::table( 'accounts' ), array( 'picked' => $p['picked'] ? 1 : 0 ), array( 'id' => (int) $request['id'] ) );
		}
		$a = self::account( $request['id'] );
		return $a ? self::out( self::shape_account( $a ) ) : self::bad( 'অ্যাকাউন্ট নেই।', 404 );
	}

	public static function delete_account( $request ) {
		global $wpdb;
		$id = (int) $request['id'];
		$wpdb->update( self::table( 'posts' ), array( 'status' => 'cancelled', 'last_error' => 'অ্যাকাউন্ট সরানো হয়েছে।' ), array( 'account_id' => $id, 'status' => 'queued' ) );
		$wpdb->delete( self::table( 'accounts' ), array( 'id' => $id ) );
		return self::out( array( 'deleted' => true ) );
	}

	// ---------------------------------------------------------------------
	// Making posts
	// ---------------------------------------------------------------------

	/** Public address of a picture. Instagram takes only JPG, so another kind gets a JPG copy. */
	protected static function image_url( $id, $platform ) {
		$url = wp_get_attachment_url( $id );
		if ( ! $url || ! wp_attachment_is_image( $id ) ) {
			return new WP_Error( 'nros_social_img', 'ছবিটি আর পাওয়া যাচ্ছে না', array( 'why' => 'no' ) );
		}
		if ( 'instagram' !== $platform || 'image/jpeg' === get_post_mime_type( $id ) ) {
			return $url;
		}
		$file = get_attached_file( $id );
		$name = preg_replace( '/\.\w+$/', '', (string) $file ) . '-social.jpg';
		if ( ! file_exists( $name ) ) {
			$ed = wp_get_image_editor( $file );
			$ok = is_wp_error( $ed ) ? $ed : $ed->save( $name, 'image/jpeg' );
			if ( is_wp_error( $ok ) ) {
				return new WP_Error( 'nros_social_img', 'ইনস্টাগ্রামের জন্য JPG বানানো যায়নি', array( 'why' => 'no' ) );
			}
		}
		return preg_replace( '/[^\/]+$/', rawurlencode( basename( $name ) ), $url );
	}

	/**
	 * @param array $d batch, accounts[], kind, post_id, title, caption, captions{id:text}, images[], link, link_mode, comment_text, at (timestamp), user.
	 * @return true|WP_Error
	 */
	protected static function enqueue( $d ) {
		global $wpdb;
		$rows = array();
		foreach ( $d['accounts'] as $id ) {
			$a = self::account( $id );
			if ( ! $a ) {
				return self::bad( 'বাছাই করা একটি অ্যাকাউন্ট আর নেই। পাতাটি আবার খুলুন।' );
			}
			$cap  = isset( $d['captions'][ $a->id ] ) ? $d['captions'][ $a->id ] : $d['caption'];
			$mode = $d['link'] || $d['post_id'] ? $d['link_mode'] : 'none';
			if ( 'instagram' === $a->platform ) {
				if ( ! $d['images'] ) {
					return self::bad( 'ইনস্টাগ্রামে ছবি ছাড়া পোস্ট হয় না।' );
				}
				$link = 'body' === $mode ? ( $d['post_id'] ? get_permalink( $d['post_id'] ) : $d['link'] ) : '';
				if ( mb_strlen( $cap . $link ) + 2 > NROS_Social_API::CAPTION_MAX['instagram'] ) {
					return self::bad( 'ইনস্টাগ্রামে ক্যাপশন সর্বোচ্চ ২২০০ অক্ষর।' );
				}
				if ( preg_match_all( '/#[\p{L}\p{M}\p{N}_]+/u', $cap ) > 30 ) {
					return self::bad( 'ইনস্টাগ্রামে সর্বোচ্চ ৩০টি হ্যাশট্যাগ দেওয়া যায়।' );
				}
			}
			$rows[] = array(
				'batch'          => $d['batch'],
				'account_id'     => (int) $a->id,
				'platform'       => $a->platform,
				'account_name'   => $a->name,
				'kind'           => $d['kind'],
				'post_id'        => $d['post_id'],
				'title'          => mb_substr( $d['title'], 0, 290 ),
				'caption'        => $cap,
				'images'         => wp_json_encode( $d['images'] ),
				'link'           => $d['link'],
				'link_mode'      => $mode,
				'comment_text'   => $d['comment_text'],
				'comment_status' => 'comment' === $mode ? 'pending' : 'none',
				'scheduled_at'   => gmdate( 'Y-m-d H:i:s', $d['at'] ),
				'next_try'       => gmdate( 'Y-m-d H:i:s', $d['at'] ),
				'created_by'     => $d['user'],
				'created_at'     => self::now(),
			);
		}
		// The unique key (batch, account) makes a second press or a second cron run a no-op.
		$hush = $wpdb->suppress_errors( true );
		foreach ( $rows as $r ) {
			$wpdb->insert( self::table( 'posts' ), $r );
		}
		$wpdb->suppress_errors( $hush );
		return count( self::batch_rows( $d['batch'] ) ) >= count( $rows ) ? true : self::bad( 'পোস্ট সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।', 500 );
	}

	protected static function batch_rows( $batch ) {
		global $wpdb;
		return (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . self::table( 'posts' ) . ' WHERE batch = %s ORDER BY id', $batch ) ); // phpcs:ignore WordPress.DB.PreparedSQL
	}

	protected static function clean_link( $u ) {
		$u = esc_url_raw( trim( (string) $u ), array( 'http', 'https' ) );
		return strlen( $u ) <= 780 ? $u : '';
	}

	public static function create_posts( $request ) {
		$p     = (array) $request->get_json_params();
		$batch = isset( $p['batch'] ) ? (string) $p['batch'] : '';
		if ( ! preg_match( '/^[A-Za-z0-9-]{12,40}$/', $batch ) || 0 === strpos( $batch, 'morning-' ) ) {
			return self::bad( 'পোস্টের চিহ্ন ঠিক নেই। পাতাটি আবার খুলুন।' );
		}
		$old = self::batch_rows( $batch );
		if ( $old ) {
			return self::out( array( 'items' => self::shape_posts( $old ) ) );
		}
		$accounts = array_values( array_unique( array_filter( array_map( 'intval', (array) ( isset( $p['accounts'] ) ? $p['accounts'] : array() ) ) ) ) );
		if ( ! $accounts ) {
			return self::bad( 'অন্তত একটি পেজ বা অ্যাকাউন্ট বাছুন।' );
		}
		$images = array_slice( array_values( array_filter( array_map( 'intval', (array) ( isset( $p['images'] ) ? $p['images'] : array() ) ) ) ), 0, 10 );
		foreach ( $images as $i ) {
			if ( ! wp_attachment_is_image( $i ) ) {
				return self::bad( 'ছবিটি পাওয়া যায়নি।' );
			}
		}
		$post_id = isset( $p['post_id'] ) ? (int) $p['post_id'] : 0;
		$title   = sanitize_text_field( isset( $p['title'] ) ? (string) $p['title'] : '' );
		if ( $post_id ) {
			$post = get_post( $post_id );
			if ( ! $post || ! in_array( $post->post_status, array( 'publish', 'future' ), true ) || '' !== $post->post_password ) {
				return self::bad( 'খবরটি এখনো প্রকাশিত নয়, তাই সোশ্যালে দেওয়া যাবে না।' );
			}
			$title = '' !== $title ? $title : html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' );
		}
		$caption  = trim( sanitize_textarea_field( isset( $p['caption'] ) ? (string) $p['caption'] : '' ) );
		$captions = array();
		foreach ( (array) ( isset( $p['captions'] ) ? $p['captions'] : array() ) as $k => $v ) {
			$captions[ (int) $k ] = trim( sanitize_textarea_field( (string) $v ) );
		}
		$link = self::clean_link( isset( $p['link'] ) ? $p['link'] : '' );
		if ( ! $images && ! $post_id && '' === $link && '' === $caption ) {
			return self::bad( 'পোস্টে লেখা, ছবি বা লিংক কিছুই নেই।' );
		}
		$at = ! empty( $p['at'] ) ? strtotime( (string) $p['at'] ) : time();
		if ( ! $at || $at > time() + 180 * DAY_IN_SECONDS ) {
			return self::bad( 'সময়টি ঠিক নেই।' );
		}
		$set  = self::settings();
		$mode = isset( $p['link_mode'] ) && in_array( $p['link_mode'], array( 'comment', 'body', 'none', 'preview' ), true ) ? $p['link_mode'] : $set['link_mode'];
		if ( 'preview' === $mode && $images ) {
			$mode = 'body';
		}
		$ok = self::enqueue(
			array(
				'batch'        => $batch,
				'accounts'     => $accounts,
				'kind'         => isset( $p['kind'] ) && in_array( $p['kind'], array( 'news', 'card', 'carousel' ), true ) ? $p['kind'] : 'news',
				'post_id'      => $post_id,
				'title'        => $title,
				'caption'      => $caption,
				'captions'     => $captions,
				'images'       => $images,
				'link'         => $link,
				'link_mode'    => $mode,
				'comment_text' => mb_substr( sanitize_textarea_field( ! empty( $p['comment_text'] ) ? (string) $p['comment_text'] : $set['comment_text'] ), 0, 1000 ),
				'at'           => max( time(), $at ),
				'user'         => self::uid( $request ),
			)
		);
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		return self::out( array( 'items' => self::shape_posts( self::batch_rows( $batch ) ) ), 201 );
	}

	/** "এখনই দিন": the app calls this until every row has its answer; if the app is closed, cron goes on. */
	public static function run_batch( $request ) {
		$p     = (array) $request->get_json_params();
		$batch = isset( $p['batch'] ) ? (string) $p['batch'] : '';
		if ( function_exists( 'set_time_limit' ) ) {
			@set_time_limit( 120 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
		}
		$end = time() + 20;
		do {
			$busy = false;
			foreach ( self::batch_rows( $batch ) as $row ) {
				if ( self::due( $row ) && time() < $end ) {
					self::work( $row->id );
				}
			}
			foreach ( self::batch_rows( $batch ) as $row ) {
				// Instagram is still preparing the picture: a few seconds more.
				$busy = $busy || ( 'queued' === $row->status && '' !== $row->container && self::ts( $row->next_try ) <= time() + 4 );
			}
			if ( $busy ) {
				sleep( 3 );
			}
		} while ( $busy && time() < $end );
		return self::out( array( 'items' => self::shape_posts( self::batch_rows( $batch ) ) ) );
	}

	protected static function due( $row ) {
		return self::ts( $row->next_try ) <= time() && ( 'queued' === $row->status || ( 'posted' === $row->status && 'pending' === $row->comment_status ) );
	}

	// ---------------------------------------------------------------------
	// The worker
	// ---------------------------------------------------------------------

	public static function tick() {
		global $wpdb;
		update_option( 'nros_social_last_run', time(), false );
		self::morning_tick();
		$end = time() + 50;
		$ids = (array) $wpdb->get_col( $wpdb->prepare( 'SELECT id FROM ' . self::table( 'posts' ) . " WHERE next_try <= %s AND ( status = 'queued' OR ( status = 'posted' AND comment_status = 'pending' ) ) ORDER BY next_try LIMIT 30", self::now() ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		foreach ( $ids as $id ) {
			if ( time() > $end ) {
				break;
			}
			self::work( (int) $id );
		}
	}

	protected static function row( $id ) {
		global $wpdb;
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::table( 'posts' ) . ' WHERE id = %d', (int) $id ) ); // phpcs:ignore WordPress.DB.PreparedSQL
	}

	protected static function set( $id, $fields ) {
		global $wpdb;
		foreach ( array( 'last_error', 'comment_error' ) as $k ) {
			if ( isset( $fields[ $k ] ) ) {
				$fields[ $k ] = mb_substr( $fields[ $k ], 0, 480 );
			}
		}
		$wpdb->update( self::table( 'posts' ), $fields, array( 'id' => (int) $id ) );
	}

	/** One row, one step further; only one process at a time holds a row. */
	public static function work( $id ) {
		global $wpdb;
		$t   = self::table( 'posts' );
		$key = wp_generate_password( 16, false, false );
		$got = $wpdb->query( $wpdb->prepare( "UPDATE {$t} SET lock_key = %s, lock_until = %s WHERE id = %d AND ( lock_until IS NULL OR lock_until < %s )", $key, self::now( self::LOCK ), (int) $id, self::now() ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		if ( 1 !== (int) $got ) {
			return;
		}
		$row = self::row( $id );
		if ( $row && self::due( $row ) ) {
			if ( 'queued' === $row->status ) {
				self::send( $row );
				$row = self::row( $id );
			}
			if ( 'posted' === $row->status && 'pending' === $row->comment_status && self::ts( $row->next_try ) <= time() ) {
				self::send_comment( $row );
			}
		}
		$wpdb->query( $wpdb->prepare( "UPDATE {$t} SET lock_key = '', lock_until = NULL WHERE id = %d AND lock_key = %s", (int) $id, $key ) ); // phpcs:ignore WordPress.DB.PreparedSQL
	}

	protected static function link_of( $row ) {
		return $row->post_id ? (string) get_permalink( (int) $row->post_id ) : (string) $row->link;
	}

	protected static function text_of( $row ) {
		$t = (string) $row->caption;
		return 'body' === $row->link_mode ? trim( $t . "\n\n" . self::link_of( $row ) ) : $t;
	}

	protected static function send( $row ) {
		$acc = self::account( $row->account_id );
		if ( ! $acc ) {
			self::set( $row->id, array( 'status' => 'cancelled', 'last_error' => 'অ্যাকাউন্ট সরানো হয়েছে।' ) );
			return;
		}
		$tok = NROS_Core::decrypt( (string) $acc->token_enc );
		$txt = self::text_of( $row );

		// An earlier try ended without a clear answer: look before posting again.
		if ( $row->asked_at ) {
			$since = self::ts( $row->asked_at );
			$found = 'instagram' === $row->platform ? NROS_Social_API::ig_find( $acc->ext_id, $txt, $since, $tok ) : NROS_Social_API::fb_find( $acc->ext_id, $txt, $since, $tok );
			if ( is_wp_error( $found ) ) {
				self::again( $row, $acc, $found, true );
				return;
			}
			if ( '' !== $found ) {
				self::posted( $row, $found, 'instagram' === $row->platform ? NROS_Social_API::ig_link( $found, $tok ) : 'https://www.facebook.com/' . $found );
				return;
			}
			self::set( $row->id, array( 'asked_at' => null, 'container' => '' ) );
			$row->asked_at  = null;
			$row->container = '';
		}

		if ( $row->post_id ) {
			$post = get_post( (int) $row->post_id );
			if ( $post && 'future' === $post->post_status ) {
				// The news itself is scheduled: go out right after it.
				$when = max( time() + 60, (int) strtotime( $post->post_date_gmt . ' UTC' ) + 5 );
				self::set( $row->id, array( 'next_try' => gmdate( 'Y-m-d H:i:s', $when ), 'scheduled_at' => gmdate( 'Y-m-d H:i:s', $when ) ) );
				return;
			}
			if ( ! $post || 'publish' !== $post->post_status ) {
				self::fail( $row, 'খবরটি আর প্রকাশিত নেই, তাই পোস্ট হয়নি।', 'cancelled' );
				return;
			}
		}
		if ( time() - self::ts( $row->scheduled_at ) > ( 'morning' === $row->kind ? self::LATE_MORNING : self::LATE_NEWS ) ) {
			self::fail( $row, 'নির্ধারিত সময় অনেক আগে পেরিয়ে গেছে, তাই নিজে থেকে দেওয়া হয়নি।' . ( $row->last_error ? ' ' . $row->last_error : '' ), 'missed' );
			return;
		}

		$images = array();
		foreach ( (array) json_decode( (string) $row->images, true ) as $i ) {
			$u = self::image_url( (int) $i, $row->platform );
			if ( is_wp_error( $u ) ) {
				self::again( $row, $acc, $u );
				return;
			}
			$images[] = $u;
		}

		if ( 'instagram' === $row->platform ) {
			self::send_instagram( $row, $acc, $txt, $images, $tok );
			return;
		}
		self::set( $row->id, array( 'asked_at' => self::now() ) );
		$r = NROS_Social_API::fb_publish( $acc->ext_id, $txt, $images, 'preview' === $row->link_mode ? self::link_of( $row ) : '', $tok );
		if ( is_wp_error( $r ) ) {
			self::again( $row, $acc, $r );
			return;
		}
		self::posted( $row, $r['id'], $r['url'] );
	}

	protected static function send_instagram( $row, $acc, $txt, $images, $tok ) {
		if ( '' === $row->container || self::ts( $row->container_at ) < time() - 20 * HOUR_IN_SECONDS ) {
			$c = NROS_Social_API::ig_container( $acc->ext_id, $txt, $images, $tok );
			if ( is_wp_error( $c ) ) {
				self::again( $row, $acc, $c );
				return;
			}
			$row->container = $c;
			self::set( $row->id, array( 'container' => $c, 'container_at' => self::now() ) );
		}
		$st = NROS_Social_API::ig_status( $row->container, $tok );
		if ( is_wp_error( $st ) ) {
			self::again( $row, $acc, $st );
			return;
		}
		if ( 'IN_PROGRESS' === $st ) {
			self::set( $row->id, array( 'next_try' => self::now( 3 ) ) );
			return;
		}
		if ( 'FINISHED' !== $st ) {
			self::set( $row->id, array( 'container' => '' ) );
			self::again( $row, $acc, new WP_Error( 'nros_social_ig', 'Instagram: ' . $st, array( 'why' => 'retry' ) ) );
			return;
		}
		self::set( $row->id, array( 'asked_at' => self::now() ) );
		$id = NROS_Social_API::ig_publish( $acc->ext_id, $row->container, $tok );
		if ( is_wp_error( $id ) ) {
			self::again( $row, $acc, $id );
			return;
		}
		self::posted( $row, $id, NROS_Social_API::ig_link( $id, $tok ) );
	}

	protected static function posted( $row, $ext, $url ) {
		self::set( $row->id, array( 'status' => 'posted', 'ext_id' => $ext, 'ext_url' => $url, 'posted_at' => self::now(), 'last_error' => '', 'asked_at' => null, 'next_try' => self::now() ) );
		self::account_ok( $row->account_id );
	}

	protected static function account_ok( $id ) {
		global $wpdb;
		$wpdb->update( self::table( 'accounts' ), array( 'status' => 'ok', 'last_error' => '' ), array( 'id' => (int) $id ) );
	}

	/** After an error: wait and try again, or stop and tell the desk. */
	protected static function again( $row, $acc, $e, $looking = false ) {
		global $wpdb;
		$why = NROS_Social_API::why( $e );
		$msg = NROS_Social_API::explain( $e );
		$n   = (int) $row->attempts + 1;
		$set = array( 'attempts' => $n, 'last_error' => $msg );
		if ( 'unknown' !== $why && ! $looking ) {
			$set['asked_at'] = null; // a clear "no": nothing was posted
		}
		if ( 'auth' === $why ) {
			$wpdb->update( self::table( 'accounts' ), array( 'status' => 'expired', 'last_error' => mb_substr( $msg, 0, 480 ) ), array( 'id' => (int) $acc->id ) );
		}
		if ( in_array( $why, array( 'auth', 'perm', 'no' ), true ) || $n > count( self::WAITS ) ) {
			self::set( $row->id, $set );
			if ( 'unknown' === $why || $looking ) {
				$msg .= ' পোস্টটি হয়েছে কি না পেজে একবার দেখে নিন।';
			}
			self::fail( $row, $msg, 'failed' );
			return;
		}
		$wait            = 'limit' === $why ? max( 1800, self::WAITS[ $n - 1 ] ) : self::WAITS[ $n - 1 ];
		$set['next_try'] = self::now( $wait );
		self::set( $row->id, $set );
	}

	protected static function fail( $row, $msg, $status ) {
		self::set( $row->id, array( 'status' => $status, 'last_error' => $msg ) );
		self::tell( $row, $row->account_name . ' পেজে পোস্ট হয়নি', $msg );
	}

	protected static function tell( $row, $title, $msg ) {
		if ( class_exists( 'NROS_Notifications' ) && $row->created_by ) {
			NROS_Notifications::add( array( (int) $row->created_by ), 'social_failed', $title, ( $row->title ? $row->title . '। ' : '' ) . $msg, '/app/social', (int) $row->id );
		}
	}

	protected static function comment_of( $row ) {
		$link = self::link_of( $row );
		$t    = trim( (string) $row->comment_text );
		return trim( false !== strpos( $t, '{link}' ) ? str_replace( '{link}', $link, $t ) : $t . ' ' . $link );
	}

	protected static function send_comment( $row ) {
		$acc = self::account( $row->account_id );
		if ( ! $acc ) {
			self::set( $row->id, array( 'comment_status' => 'failed', 'comment_error' => 'অ্যাকাউন্ট সরানো হয়েছে।' ) );
			return;
		}
		$tok = NROS_Core::decrypt( (string) $acc->token_enc );
		$txt = self::comment_of( $row );
		if ( (int) $row->comment_asked ) {
			$r = NROS_Social_API::comment_find( $row->platform, $row->ext_id, $txt, $tok );
			if ( '' === $r ) {
				$r = NROS_Social_API::comment( $row->ext_id, $txt, $tok );
			}
		} else {
			self::set( $row->id, array( 'comment_asked' => 1 ) );
			$r = NROS_Social_API::comment( $row->ext_id, $txt, $tok );
		}
		if ( ! is_wp_error( $r ) ) {
			self::set( $row->id, array( 'comment_status' => 'done', 'comment_id' => $r, 'comment_error' => '' ) );
			return;
		}
		$why = NROS_Social_API::why( $r );
		$n   = (int) $row->comment_attempts + 1;
		$msg = NROS_Social_API::explain( $r );
		$set = array( 'comment_attempts' => $n, 'comment_error' => $msg );
		if ( in_array( $why, array( 'auth', 'perm', 'no' ), true ) || $n > count( self::WAITS ) ) {
			$set['comment_status'] = 'failed';
			self::set( $row->id, $set );
			self::tell( $row, $row->account_name . ': পোস্ট হয়েছে, লিংকের কমেন্ট যায়নি', $msg );
			return;
		}
		$set['next_try'] = self::now( 'limit' === $why ? max( 1800, self::WAITS[ $n - 1 ] ) : self::WAITS[ $n - 1 ] );
		self::set( $row->id, $set );
	}

	// ---------------------------------------------------------------------
	// Lists and changes
	// ---------------------------------------------------------------------

	protected static function shape_posts( $rows ) {
		$out = array();
		foreach ( $rows as $r ) {
			$thumbs = array();
			foreach ( (array) json_decode( (string) $r->images, true ) as $i ) {
				$u = wp_get_attachment_image_url( (int) $i, 'medium' );
				if ( $u ) {
					$thumbs[] = $u;
				}
			}
			$by    = $r->created_by ? get_userdata( (int) $r->created_by ) : null;
			$out[] = array(
				'id'             => (int) $r->id,
				'batch'          => (string) $r->batch,
				'account_id'     => (int) $r->account_id,
				'account'        => (string) $r->account_name,
				'platform'       => (string) $r->platform,
				'kind'           => (string) $r->kind,
				'post_id'        => (int) $r->post_id,
				'title'          => (string) $r->title,
				'caption'        => (string) $r->caption,
				'thumbs'         => $thumbs,
				'link_mode'      => (string) $r->link_mode,
				'scheduled_at'   => self::iso( $r->scheduled_at ),
				'next_try'       => self::iso( $r->next_try ),
				'posted_at'      => self::iso( $r->posted_at ),
				'status'         => (string) $r->status,
				'attempts'       => (int) $r->attempts,
				'url'            => (string) $r->ext_url,
				'error'          => (string) $r->last_error,
				'comment_status' => (string) $r->comment_status,
				'comment_error'  => (string) $r->comment_error,
				'by'             => $by ? $by->display_name : '',
			);
		}
		return $out;
	}

	public static function list_posts( $request ) {
		global $wpdb;
		$t    = self::table( 'posts' );
		$tab  = (string) $request->get_param( 'tab' );
		$w    = array(
			'queue'  => "status = 'queued'",
			'done'   => "status = 'posted'",
			'failed' => "( status IN ('failed','missed') OR ( status = 'posted' AND comment_status = 'failed' ) )",
		);
		$cond = isset( $w[ $tab ] ) ? $w[ $tab ] : '1=1';
		$post = (int) $request->get_param( 'post_id' );
		if ( $post ) {
			$cond .= $wpdb->prepare( " AND post_id = %d AND status <> 'cancelled'", $post );
		}
		$page  = max( 1, (int) $request->get_param( 'page' ) );
		$order = 'queue' === $tab ? 'scheduled_at ASC, id ASC' : 'COALESCE(posted_at, scheduled_at) DESC, id DESC';
		$rows  = (array) $wpdb->get_results( "SELECT * FROM {$t} WHERE {$cond} ORDER BY {$order} LIMIT 30 OFFSET " . ( ( $page - 1 ) * 30 ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		$count = array();
		foreach ( $w as $k => $c ) {
			$count[ $k ] = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t} WHERE {$c}" ); // phpcs:ignore WordPress.DB.PreparedSQL
		}
		return self::out( array( 'items' => self::shape_posts( $rows ), 'counts' => $count, 'more' => 30 === count( $rows ) ) );
	}

	public static function patch_post( $request ) {
		global $wpdb;
		$row = self::row( $request['id'] );
		if ( ! $row ) {
			return self::bad( 'পোস্টটি নেই।', 404 );
		}
		$p  = (array) $request->get_json_params();
		$do = isset( $p['action'] ) ? (string) $p['action'] : '';
		// Changes only when no process is sending the row right now.
		$free = "( lock_until IS NULL OR lock_until < '" . self::now() . "' )";
		$t    = self::table( 'posts' );
		$n    = 0;
		if ( 'cancel' === $do ) {
			$n = $wpdb->query( $wpdb->prepare( "UPDATE {$t} SET status = 'cancelled' WHERE id = %d AND status IN ('queued','failed','missed') AND {$free}", $row->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		} elseif ( 'retry' === $do ) {
			$n = $wpdb->query( $wpdb->prepare( "UPDATE {$t} SET status = 'queued', attempts = 0, scheduled_at = %s, next_try = %s, last_error = '' WHERE id = %d AND status IN ('failed','missed','queued') AND {$free}", self::now(), self::now(), $row->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		} elseif ( 'retry_comment' === $do ) {
			$n = $wpdb->query( $wpdb->prepare( "UPDATE {$t} SET comment_status = 'pending', comment_attempts = 0, next_try = %s, comment_error = '' WHERE id = %d AND status = 'posted' AND comment_status = 'failed' AND {$free}", self::now(), $row->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		} elseif ( 'edit' === $do ) {
			$at  = ! empty( $p['at'] ) ? strtotime( (string) $p['at'] ) : self::ts( $row->scheduled_at );
			$cap = isset( $p['caption'] ) ? trim( sanitize_textarea_field( (string) $p['caption'] ) ) : (string) $row->caption;
			if ( ! $at || $at > time() + 180 * DAY_IN_SECONDS ) {
				return self::bad( 'সময়টি ঠিক নেই।' );
			}
			if ( 'instagram' === $row->platform && mb_strlen( $cap ) > NROS_Social_API::CAPTION_MAX['instagram'] ) {
				return self::bad( 'ইনস্টাগ্রামে ক্যাপশন সর্বোচ্চ ২২০০ অক্ষর।' );
			}
			$at = gmdate( 'Y-m-d H:i:s', max( time(), $at ) );
			// asked_at set = perhaps already on the Page: its words must stay findable.
			$n = $wpdb->query( $wpdb->prepare( "UPDATE {$t} SET caption = %s, scheduled_at = %s, next_try = %s, container = '' WHERE id = %d AND status = 'queued' AND asked_at IS NULL AND {$free}", $cap, $at, $at, $row->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		} else {
			return self::bad( 'অজানা কাজ।' );
		}
		if ( ! $n && 'edit' !== $do ) {
			return self::bad( 'এখন বদলানো গেল না, পোস্টটি হয়তো এই মুহূর্তে যাচ্ছে। তালিকা আবার দেখুন।', 409 );
		}
		if ( ! $n && $row->asked_at ) {
			return self::bad( 'পোস্টটি হয়তো চলে গেছে, তাই আর বদলানো যাবে না।', 409 );
		}
		return self::out( self::shape_posts( array( self::row( $row->id ) ) )[0] );
	}

	// ---------------------------------------------------------------------
	// শুভ সকাল
	// ---------------------------------------------------------------------

	protected static function morning() {
		$m = get_option( 'nros_social_morning', array() );
		$m = is_array( $m ) ? $m : array();
		return array(
			'on'       => ! empty( $m['on'] ),
			'time'     => isset( $m['time'] ) ? (string) $m['time'] : '07:00',
			'accounts' => isset( $m['accounts'] ) ? array_map( 'intval', (array) $m['accounts'] ) : array(),
			'user'     => isset( $m['user'] ) ? (int) $m['user'] : 0,
			'days'     => isset( $m['days'] ) && is_array( $m['days'] ) ? $m['days'] : array(),
			'told'     => isset( $m['told'] ) ? (string) $m['told'] : '',
			// Switched on, or the time moved, at this moment: an hour that had already passed is not made up for.
			'since'    => isset( $m['since'] ) ? (int) $m['since'] : 0,
		);
	}

	public static function get_morning( $request ) {
		$m     = self::morning();
		$today = current_datetime()->format( 'Y-m-d' );
		$days  = array();
		foreach ( $m['days'] as $d => $x ) {
			if ( $d < $today ) {
				continue;
			}
			$days[] = array( 'day' => $d, 'image' => (int) $x['image'], 'thumb' => (string) wp_get_attachment_image_url( (int) $x['image'], 'medium' ), 'caption' => (string) $x['caption'], 'off' => ! empty( $x['off'] ), 'sent' => (bool) self::batch_rows( 'morning-' . $d ) );
		}
		return self::out( array( 'on' => $m['on'], 'time' => $m['time'], 'accounts' => $m['accounts'], 'days' => $days, 'today' => $today ) );
	}

	public static function save_morning( $request ) {
		$p   = (array) $request->get_json_params();
		$m   = self::morning();
		$was = $m['on'] ? $m['time'] : '';
		if ( isset( $p['time'] ) ) {
			if ( ! preg_match( '/^([01]\d|2[0-3]):[0-5]\d$/', (string) $p['time'] ) ) {
				return self::bad( 'সময়টি ঠিক নেই।' );
			}
			$m['time'] = (string) $p['time'];
		}
		if ( isset( $p['accounts'] ) ) {
			$m['accounts'] = array_values( array_unique( array_filter( array_map( 'intval', (array) $p['accounts'] ) ) ) );
		}
		if ( isset( $p['on'] ) ) {
			$m['on'] = (bool) $p['on'];
		}
		if ( $m['on'] && ! $m['accounts'] ) {
			return self::bad( 'আগে অন্তত একটি পেজ বাছুন।' );
		}
		if ( $m['on'] && $was !== $m['time'] ) {
			$m['since'] = time();
		}
		$m['user'] = self::uid( $request );
		update_option( 'nros_social_morning', $m, false );
		return self::get_morning( $request );
	}

	/** One day's finished card, its words, or "এই দিন বন্ধ". */
	public static function save_morning_day( $request ) {
		$p   = (array) $request->get_json_params();
		$day = isset( $p['day'] ) ? (string) $p['day'] : '';
		$dt  = DateTime::createFromFormat( '!Y-m-d', $day );
		if ( ! $dt || $dt->format( 'Y-m-d' ) !== $day ) {
			return self::bad( 'তারিখ ঠিক নেই।' );
		}
		$m   = self::morning();
		$cur = isset( $m['days'][ $day ] ) ? $m['days'][ $day ] : array( 'image' => 0, 'caption' => '', 'off' => false );
		if ( isset( $p['image'] ) ) {
			if ( ! wp_attachment_is_image( (int) $p['image'] ) ) {
				return self::bad( 'কার্ডের ছবি পাওয়া যায়নি।' );
			}
			$cur['image'] = (int) $p['image'];
		}
		if ( isset( $p['caption'] ) ) {
			$cur['caption'] = mb_substr( trim( sanitize_textarea_field( (string) $p['caption'] ) ), 0, 2000 );
		}
		if ( isset( $p['off'] ) ) {
			$cur['off'] = (bool) $p['off'];
		}
		if ( ! $cur['image'] ) {
			return self::bad( 'এই দিনের কার্ড এখনো বানানো হয়নি।' );
		}
		$m['days'][ $day ] = $cur;
		ksort( $m['days'] );
		$old = current_datetime()->modify( '-7 days' )->format( 'Y-m-d' );
		foreach ( array_keys( $m['days'] ) as $d ) {
			if ( $d < $old ) {
				unset( $m['days'][ $d ] );
			}
		}
		update_option( 'nros_social_morning', $m, false );
		return self::get_morning( $request );
	}

	protected static function morning_tick() {
		$m = self::morning();
		if ( ! $m['on'] || ! $m['accounts'] ) {
			return;
		}
		$now  = current_datetime();
		$day  = $now->format( 'Y-m-d' );
		$when = new DateTimeImmutable( $day . ' ' . $m['time'] . ':00', wp_timezone() );
		$late = $now->getTimestamp() - $when->getTimestamp();
		if ( $late < 0 || $late > self::LATE_MORNING || $when->getTimestamp() < $m['since'] ) {
			return;
		}
		$x = isset( $m['days'][ $day ] ) ? $m['days'][ $day ] : null;
		if ( $x && empty( $x['off'] ) && ! self::batch_rows( 'morning-' . $day ) ) {
			// An account removed since then must not stop the others.
			$live = array_values( array_filter( $m['accounts'], array( __CLASS__, 'account' ) ) );
			if ( $live ) {
				self::enqueue( array( 'batch' => 'morning-' . $day, 'accounts' => $live, 'kind' => 'morning', 'post_id' => 0, 'title' => 'শুভ সকাল', 'caption' => $x['caption'], 'captions' => array(), 'images' => array( (int) $x['image'] ), 'link' => '', 'link_mode' => 'none', 'comment_text' => '', 'at' => $when->getTimestamp(), 'user' => $m['user'] ) );
			}
		}
		if ( $m['told'] === $day || ! $m['user'] ) {
			return;
		}
		$left = 0;
		foreach ( array_keys( $m['days'] ) as $d ) {
			$left += $d > $day ? 1 : 0;
		}
		if ( $left <= 3 || ! $x ) {
			// Read again: a save from the app may have come in between.
			$m         = self::morning();
			$m['told'] = $day;
			update_option( 'nros_social_morning', $m, false );
			NROS_Notifications::add( array( $m['user'] ), 'social_morning', $x ? 'শুভ সকাল কার্ড শেষ হয়ে আসছে' : 'আজ শুভ সকাল পোস্ট হয়নি, কার্ড নেই', $left ? 'আর ' . NROS_Core::bn_digits( $left ) . ' দিনের কার্ড আছে। নতুন কার্ড বানিয়ে রাখুন।' : 'সামনের কোনো দিনের কার্ড নেই। নতুন কার্ড বানিয়ে রাখুন।', '/app/social?tab=morning', 0 );
		}
	}
}
