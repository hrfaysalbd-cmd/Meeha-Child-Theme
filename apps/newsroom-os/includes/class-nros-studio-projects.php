<?php
/**
 * NROS_Studio_Projects — r66 (1.43.0): backups of the publisher app's ভিডিও স্টুডিও projects.
 *
 * A studio project lives in a folder on the user's own computer. Only its recipe — which
 * files, where each clip starts, the texts and settings — comes here, a few KB of JSON, so a lost
 * folder or a new computer does not lose the edit. Videos, pictures and finished films are
 * never sent.
 *
 * - GET    /admin/studio/projects        — the user's own backups (without the data)
 * - GET    /admin/studio/projects/{pid}  — one backup
 * - POST   /admin/studio/projects/{pid}  — save it ({ name, data })
 * - DELETE /admin/studio/projects/{pid}
 *
 * Everyone sees and changes only their own.
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NROS_Studio_Projects {

	const MAX_BYTES = 524288;
	const MAX_EACH  = 100;

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
		add_action( 'deleted_user', array( __CLASS__, 'forget_user' ) );
	}

	private static function table() {
		global $wpdb;
		return $wpdb->prefix . 'nros_studio_projects';
	}

	public static function schema( $charset_collate ) {
		$t = self::table();
		return "CREATE TABLE {$t} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			pid varchar(24) NOT NULL,
			name varchar(190) NOT NULL DEFAULT '',
			data longtext NOT NULL,
			updated datetime NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY user_pid (user_id,pid),
			KEY user_updated (user_id,updated)
		) {$charset_collate};";
	}

	public static function register_routes() {
		$staff = array( 'NROS_Core', 'require_staff' );
		register_rest_route(
			NROS_API_NS,
			'/admin/studio/projects',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'index' ),
				'permission_callback' => $staff,
			)
		);
		register_rest_route(
			NROS_API_NS,
			'/admin/studio/projects/(?P<pid>[a-z0-9]{6,24})',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'show' ),
					'permission_callback' => $staff,
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'save' ),
					'permission_callback' => $staff,
				),
				array(
					'methods'             => 'DELETE',
					'callback'            => array( __CLASS__, 'remove' ),
					'permission_callback' => $staff,
				),
			)
		);
	}

	private static function uid( $request ) {
		$user = NROS_Auth::get_user_from_request( $request );
		return $user && ! is_wp_error( $user ) ? (int) $user->ID : 0;
	}

	public static function index( WP_REST_Request $request ) {
		global $wpdb;
		$t    = self::table();
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT pid, name, updated, LENGTH(data) AS bytes FROM {$t} WHERE user_id = %d ORDER BY updated DESC LIMIT %d", self::uid( $request ), self::MAX_EACH ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return rest_ensure_response(
			array(
				'items' => array_map(
					function ( $r ) {
						return array(
							'pid'     => $r->pid,
							'name'    => $r->name,
							'updated' => mysql_to_rfc3339( $r->updated ) . 'Z',
							'bytes'   => (int) $r->bytes,
						);
					},
					(array) $rows
				),
			)
		);
	}

	public static function show( WP_REST_Request $request ) {
		global $wpdb;
		$t   = self::table();
		$row = $wpdb->get_row( $wpdb->prepare( "SELECT pid, name, data, updated FROM {$t} WHERE user_id = %d AND pid = %s", self::uid( $request ), $request['pid'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( ! $row ) {
			return new WP_Error( 'nros_not_found', 'এই প্রজেক্টের ব্যাকআপ পাওয়া যায়নি।', array( 'status' => 404 ) );
		}
		return rest_ensure_response(
			array(
				'pid'     => $row->pid,
				'name'    => $row->name,
				'updated' => mysql_to_rfc3339( $row->updated ) . 'Z',
				'data'    => json_decode( $row->data, true ),
			)
		);
	}

	public static function save( WP_REST_Request $request ) {
		global $wpdb;
		$t    = self::table();
		$uid  = self::uid( $request );
		$pid  = (string) $request['pid'];
		$data = $request->get_param( 'data' );
		if ( ! is_array( $data ) || ! isset( $data['tracks'], $data['clips'] ) || ! is_array( $data['tracks'] ) || ! is_array( $data['clips'] ) ) {
			return new WP_Error( 'nros_bad_request', 'প্রজেক্টের তথ্য সঠিক নয়।', array( 'status' => 400 ) );
		}
		$json = wp_json_encode( $data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
		if ( ! $json || strlen( $json ) > self::MAX_BYTES ) {
			return new WP_Error( 'nros_too_large', 'প্রজেক্টটি ব্যাকআপের সীমার চেয়ে বড়। আপনার ফোল্ডারে তা ঠিকই সেভ আছে।', array( 'status' => 413 ) );
		}
		$name = mb_substr( sanitize_text_field( (string) $request->get_param( 'name' ) ), 0, 120 );
		$now  = current_time( 'mysql', true );
		$ok   = $wpdb->query( $wpdb->prepare( "INSERT INTO {$t} (user_id, pid, name, data, updated) VALUES (%d, %s, %s, %s, %s) ON DUPLICATE KEY UPDATE name = VALUES(name), data = VALUES(data), updated = VALUES(updated)", $uid, $pid, $name, $json, $now ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( false === $ok ) {
			return new WP_Error( 'nros_db', 'ব্যাকআপ রাখা যায়নি।', array( 'status' => 500 ) );
		}
		// Only a new row can push someone over the limit; the oldest backups make room.
		if ( 1 === (int) $ok ) {
			$old = $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$t} WHERE user_id = %d ORDER BY updated DESC, id DESC LIMIT 50 OFFSET %d", $uid, self::MAX_EACH ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			foreach ( (array) $old as $id ) {
				$wpdb->delete( $t, array( 'id' => (int) $id ), array( '%d' ) );
			}
		}
		return rest_ensure_response(
			array(
				'ok'      => true,
				'updated' => mysql_to_rfc3339( $now ) . 'Z',
			)
		);
	}

	public static function remove( WP_REST_Request $request ) {
		global $wpdb;
		$wpdb->delete(
			self::table(),
			array(
				'user_id' => self::uid( $request ),
				'pid'     => (string) $request['pid'],
			),
			array( '%d', '%s' )
		);
		return rest_ensure_response( array( 'ok' => true ) );
	}

	public static function forget_user( $user_id ) {
		global $wpdb;
		$wpdb->delete( self::table(), array( 'user_id' => (int) $user_id ), array( '%d' ) );
	}
}
