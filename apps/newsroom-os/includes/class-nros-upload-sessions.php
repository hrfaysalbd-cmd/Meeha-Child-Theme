<?php
/**
 * NROS_Upload_Sessions — 1.13.0: resumable uploads for big files (videos,
 * recorded voice) over weak connections.
 *
 * One upload is many small requests: the app opens a session, sends the
 * file in pieces (a few MB each) appended to a temporary file, and asks the
 * server how much it has whenever a piece fails, so a dropped connection
 * costs one piece, never the whole upload. When every byte is there the
 * file is checked (real type from its bytes, size) and moved into the
 * media library exactly like the single-request uploads.
 *
 *   POST /media/upload-session            { kind: video|audio, name, size } → { id, received, chunk_size, max_bytes }
 *   GET  /media/upload-session/{id}       → { received, size, done }
 *   POST /media/upload-session/{id}/chunk?offset=N   raw bytes → { received }
 *   POST /media/upload-session/{id}/finish             → { id, url, mime, size }
 *
 * 1.28.0 — `parallel: true` on start: the pieces (2 MB) may arrive several
 * at a time and in any order; each is kept as its own file and they are
 * joined on finish. GET then also returns `have` (offsets stored). Older
 * apps that do not ask for it keep the one-after-another protocol.
 *
 * Because no single request carries the whole file, the size limit is the
 * plugin's own cap (200 MB for video, filter `nros_upload_session_max_bytes`),
 * not PHP's upload_max_filesize.
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NROS_Upload_Sessions {

	/** Video ceiling (same as NROS_Media::VIDEO_CAP_BYTES). */
	const VIDEO_MAX = 209715200; // 200MB.

	/** Recorded / uploaded voice. */
	const AUDIO_MAX = 52428800; // 50MB.

	/** Biggest piece the app may send in one request. */
	const CHUNK_MAX = 8388608; // 8MB.

	/** Sessions (and their temp files) older than this are removed. */
	const TTL = DAY_IN_SECONDS;

	/** Seconds a running finish keeps others waiting (then it is taken as dead). */
	const FINISH_LOCK = 600;

	const AUDIO_MIMES = array(
		'audio/mpeg'  => 'mp3',
		'audio/mp4'   => 'm4a',
		'audio/x-m4a' => 'm4a',
		'audio/aac'   => 'aac',
		'audio/x-hx-aac-adts' => 'aac',
		'audio/wav'   => 'wav',
		'audio/wave'  => 'wav',
		'audio/vnd.wave' => 'wav',
		'audio/x-wav' => 'wav',
		'audio/ogg'   => 'ogg',
		'audio/webm'  => 'webm',
		// a voice recorded in the browser (MediaRecorder) is a WebM/MP4 file that finfo often names as video
		'video/webm'  => 'webm',
		'video/mp4'   => 'mp4',
	);

	/**
	 * Registers hooks.
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
		add_action( 'nros_upload_sessions_cleanup', array( __CLASS__, 'cleanup' ) );
		if ( ! wp_next_scheduled( 'nros_upload_sessions_cleanup' ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'twicedaily', 'nros_upload_sessions_cleanup' );
		}
	}

	/**
	 * POST /media/speedtest — the body (≤ 1 MB) is read and thrown away.
	 * At most 20 checks an hour per person.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function speedtest( $request ) {
		$u   = NROS_Auth::get_user_from_request( $request );
		$key = 'nros_speedtest_' . (int) $u->ID;
		$n   = (int) get_transient( $key );
		if ( $n >= 20 ) {
			return new WP_Error( 'nros_slow_down', 'একটু পরে আবার চেষ্টা করুন।', array( 'status' => 429 ) );
		}
		set_transient( $key, $n + 1, HOUR_IN_SECONDS );
		$len = strlen( (string) $request->get_body() );
		return new WP_REST_Response( array( 'received' => min( $len, 1048576 ), 't' => microtime( true ) ), 200 );
	}

	/**
	 * Registers REST routes under nros/v1.
	 */
	public static function register_routes() {
		// 1.24.0 — a short upload-speed check, so the app can pick how small to
		// make a video before sending it on a weak connection
		register_rest_route(
			NROS_API_NS,
			'/media/speedtest',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'speedtest' ),
				'permission_callback' => array( 'NROS_Core', 'require_app_user' ),
			)
		);
		// 1.38.0 (r58) — the phone says where an HD original stands before/without bytes
		register_rest_route(
			NROS_API_NS,
			'/media/hd-status',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'hd_status' ),
				'permission_callback' => array( 'NROS_Core', 'require_app_user' ),
			)
		);
		register_rest_route(
			NROS_API_NS,
			'/media/upload-session',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'start' ),
				'permission_callback' => array( 'NROS_Core', 'require_app_user' ),
			)
		);
		register_rest_route(
			NROS_API_NS,
			'/media/upload-session/(?P<id>[a-f0-9]{32})',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'status' ),
				'permission_callback' => array( 'NROS_Core', 'require_app_user' ),
			)
		);
		register_rest_route(
			NROS_API_NS,
			'/media/upload-session/(?P<id>[a-f0-9]{32})/chunk',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'chunk' ),
				'permission_callback' => array( 'NROS_Core', 'require_app_user' ),
			)
		);
		register_rest_route(
			NROS_API_NS,
			'/media/upload-session/(?P<id>[a-f0-9]{32})/finish',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'finish' ),
				'permission_callback' => array( 'NROS_Core', 'require_app_user' ),
			)
		);
	}

	/**
	 * Largest file a session of `kind` may carry.
	 *
	 * @param string $kind video|audio.
	 * @return int
	 */
	public static function max_bytes( $kind ) {
		if ( 'pd' === $kind && class_exists( 'NROS_PD_Files' ) ) {
			return NROS_PD_Files::max_bytes();
		}
		$max = 'audio' === $kind ? self::AUDIO_MAX : self::VIDEO_MAX;
		return (int) apply_filters( 'nros_upload_session_max_bytes', $max, $kind );
	}

	/**
	 * 1.28.0 — largest full-quality original (sent after the quick copy): 1 GB.
	 *
	 * @return int
	 */
	public static function hd_max_bytes() {
		return (int) apply_filters( 'nros_upload_hd_max_bytes', 1073741824 );
	}

	/**
	 * Piece size the app should use: below PHP's post_max_size, at most 8 MB.
	 *
	 * @return int
	 */
	public static function chunk_size() {
		$post = function_exists( 'wp_convert_hr_to_bytes' ) ? wp_convert_hr_to_bytes( (string) ini_get( 'post_max_size' ) ) : 0;
		$size = self::CHUNK_MAX;
		if ( $post > 0 ) {
			$size = min( $size, max( 262144, $post - 65536 ) );
		}
		return (int) $size;
	}

	/**
	 * Folder that holds the pieces (not web-listable).
	 *
	 * @return string
	 */
	protected static function dir() {
		$up  = wp_upload_dir( null, false );
		$dir = trailingslashit( $up['basedir'] ) . 'nros-upload-sessions';
		if ( ! is_dir( $dir ) ) {
			wp_mkdir_p( $dir );
			// phpcs:disable WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
			@file_put_contents( $dir . '/index.php', "<?php\n// Silence is golden.\n" );
			@file_put_contents( $dir . '/.htaccess', "Require all denied\nDeny from all\n" );
			// phpcs:enable
		}
		return $dir;
	}

	/**
	 * Temp file of a session.
	 *
	 * @param string $id Session id.
	 * @return string
	 */
	protected static function part_path( $id ) {
		return self::dir() . '/' . $id . '.part';
	}

	/**
	 * 1.28.0 — folder of the pieces of a parallel upload (one file per piece, named by its offset).
	 *
	 * @param string $id Session id.
	 * @return string
	 */
	protected static function pieces_dir( $id ) {
		return self::dir() . '/' . $id . '.d';
	}

	/**
	 * Size of one piece in a parallel upload: 2 MB (below post_max_size).
	 *
	 * @return int
	 */
	public static function piece_size() {
		return (int) min( self::chunk_size(), (int) apply_filters( 'nros_upload_piece_size', 2097152 ) );
	}

	/**
	 * How many pieces the app may send at the same time.
	 *
	 * @return int
	 */
	public static function streams() {
		return (int) max( 1, min( 6, (int) apply_filters( 'nros_upload_streams', 4 ) ) );
	}

	/**
	 * Pieces already stored for a parallel upload: offset => length.
	 *
	 * @param string $id Session id.
	 * @return array<int,int>
	 */
	protected static function pieces( $id ) {
		$out = array();
		$dir = self::pieces_dir( $id );
		if ( ! is_dir( $dir ) ) {
			return $out;
		}
		foreach ( (array) scandir( $dir ) as $f ) {
			if ( is_string( $f ) && ctype_digit( $f ) ) {
				clearstatcache( true, $dir . '/' . $f );
				$out[ (int) $f ] = (int) filesize( $dir . '/' . $f );
			}
		}
		ksort( $out );
		return $out;
	}

	/**
	 * Bytes from the start with no gap (what a resume can trust).
	 *
	 * @param array<int,int> $pieces Pieces.
	 * @return int
	 */
	protected static function contiguous( $pieces ) {
		$at = 0;
		foreach ( $pieces as $off => $len ) {
			if ( $off > $at ) {
				break;
			}
			$at = max( $at, $off + $len );
		}
		return $at;
	}

	/**
	 * Removes a session's pieces folder.
	 *
	 * @param string $id Session id.
	 */
	protected static function drop_pieces( $id ) {
		$dir = self::pieces_dir( $id );
		if ( ! is_dir( $dir ) ) {
			return;
		}
		foreach ( (array) scandir( $dir ) as $f ) {
			if ( is_string( $f ) && '.' !== $f && '..' !== $f ) {
				wp_delete_file( $dir . '/' . $f );
			}
		}
		@rmdir( $dir ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged, WordPress.WP.AlternativeFunctions.file_system_operations_rmdir
	}

	/**
	 * Joins the pieces of a parallel upload into the .part file, in order.
	 *
	 * @param array $s Session state (with id).
	 * @return true|WP_Error
	 */
	protected static function assemble( $s ) {
		$id     = $s['id'];
		$pieces = self::pieces( $id );
		$size   = (int) $s['size'];
		if ( self::contiguous( $pieces ) < $size ) {
			return new WP_Error(
				'nros_upload_incomplete',
				'ফাইলের সব অংশ এখনও আসেনি।',
				array(
					'status'   => 409,
					'received' => self::contiguous( $pieces ),
					'have'     => array_keys( $pieces ),
				)
			);
		}
		$out = fopen( self::part_path( $id ), 'wb' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen
		if ( ! $out ) {
			return new WP_Error( 'nros_upload_failed', 'সার্ভারে লেখা যায়নি।', array( 'status' => 500 ) );
		}
		$at = 0;
		foreach ( $pieces as $off => $len ) {
			if ( $off + $len <= $at ) {
				continue; // a piece sent twice
			}
			$in = fopen( self::pieces_dir( $id ) . '/' . $off, 'rb' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen
			if ( ! $in ) {
				fclose( $out ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
				return new WP_Error( 'nros_upload_failed', 'সার্ভারে লেখা যায়নি।', array( 'status' => 500 ) );
			}
			if ( $off < $at ) {
				fseek( $in, $at - $off );
			}
			$copied = stream_copy_to_stream( $in, $out );
			fclose( $in ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
			if ( false === $copied ) {
				fclose( $out ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
				return new WP_Error( 'nros_upload_failed', 'সার্ভারে জায়গা নেই বা লেখা যায়নি।', array( 'status' => 507 ) );
			}
			$at = $off + $len;
			if ( $at >= $size ) {
				break;
			}
		}
		fclose( $out ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
		clearstatcache( true, self::part_path( $id ) );
		if ( (int) filesize( self::part_path( $id ) ) !== $size ) {
			// a piece overshot the end (not allowed by chunk()), or the disk is full
			$fh = fopen( self::part_path( $id ), 'r+b' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen
			if ( $fh && (int) filesize( self::part_path( $id ) ) > $size ) {
				ftruncate( $fh, $size );
			}
			if ( $fh ) {
				fclose( $fh ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
			}
			clearstatcache( true, self::part_path( $id ) );
			if ( (int) filesize( self::part_path( $id ) ) !== $size ) {
				return new WP_Error( 'nros_upload_failed', 'সার্ভারে জায়গা নেই বা লেখা যায়নি।', array( 'status' => 507 ) );
			}
		}
		self::drop_pieces( $id );
		return true;
	}

	/**
	 * Session state, or a REST error when it is missing or someone else's.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array|WP_Error
	 */
	protected static function session( $request ) {
		$id    = (string) $request->get_param( 'id' );
		$state = get_transient( 'nros_upsess_' . $id );
		$user  = NROS_Auth::get_user_from_request( $request );
		if ( ! is_array( $state ) || ! $user || is_wp_error( $user ) || (int) $state['user'] !== (int) $user->ID ) {
			return new WP_Error( 'nros_upload_session_missing', 'আপলোডটি খুঁজে পাওয়া যায়নি — নতুন করে শুরু করুন।', array( 'status' => 404 ) );
		}
		$state['id'] = $id;
		return $state;
	}

	/**
	 * Whether a "finish" for this session is running right now (saving a
	 * big file into the library can outlast the client's wait).
	 *
	 * @param string $id Session id.
	 * @return bool
	 */
	protected static function finishing( $id ) {
		$started = (int) get_option( 'nros_upfin_' . $id, 0 );
		return $started > 0 && $started > time() - self::FINISH_LOCK;
	}

	/**
	 * Bytes on disk for a session.
	 *
	 * @param string $id Session id.
	 * @return int
	 */
	protected static function received( $id ) {
		$path = self::part_path( $id );
		clearstatcache( true, $path );
		return file_exists( $path ) ? (int) filesize( $path ) : 0;
	}

	/**
	 * POST /media/upload-session — opens an upload.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function start( $request ) {
		$user = NROS_Auth::get_user_from_request( $request );
		$asked = (string) $request->get_param( 'kind' );
		$kind  = in_array( $asked, array( 'audio', 'pd' ), true ) ? $asked : 'video';
		$size = (int) $request->get_param( 'size' );
		$name = sanitize_file_name( (string) $request->get_param( 'name' ) );
		$pd   = null;
		// 1.28.0 — the app may send several pieces at once (any order)
		$parallel = (bool) $request->get_param( 'parallel' ) && (bool) apply_filters( 'nros_upload_parallel', true );
		// 1.28.0 — the full-quality original of a video already sent as a quick 720p copy
		$hd_for = 'video' === $kind ? (int) $request->get_param( 'hd_for' ) : 0;
		if ( $hd_for > 0 && ( 0 !== strpos( (string) get_post_mime_type( $hd_for ), 'video/' ) || ( ! user_can( $user, 'edit_others_posts' ) && ! NROS_Media::uploaded_by( $hd_for, $user->ID ) ) ) ) {
			return new WP_Error( 'nros_bad_request', 'যে ভিডিওর HD পাঠাচ্ছেন, সেটি পাওয়া যায়নি।', array( 'status' => 400 ) );
		}

		if ( 'audio' === $kind && ! user_can( $user, 'edit_others_posts' ) ) {
			return new WP_Error( 'nros_forbidden', 'এই অ্যাক্সেস নেই।', array( 'status' => 403 ) );
		}
		// 1.15.0 — a file for প্রোফাইল ডেস্ক (any type except web pages/scripts; encrypted on finish)
		if ( 'pd' === $kind ) {
			if ( ! class_exists( 'NROS_PD_Files' ) ) {
				return new WP_Error( 'nros_forbidden', 'এই অ্যাক্সেস নেই।', array( 'status' => 403 ) );
			}
			$pd = NROS_PD_Files::upload_target( $user, $request );
			if ( is_wp_error( $pd ) ) {
				return $pd;
			}
		}
		if ( 'video' === $kind ) {
			$allowed = NROS_Media::check_video_upload_allowed( $user );
			if ( is_wp_error( $allowed ) ) {
				return $allowed;
			}
		}
		// 1.28.2 — a phone that cannot make the quick copy (e.g. HEVC it cannot
		// decode) may send the untouched original up to the HD cap instead of
		// failing; the desk shrinks it in the studio later.
		$original = 'video' === $kind && (bool) $request->get_param( 'original' );
		$max      = ( $hd_for > 0 || $original ) ? self::hd_max_bytes() : self::max_bytes( $kind );
		if ( $size <= 0 ) {
			return new WP_Error( 'nros_bad_request', 'ফাইলের আকার জানা যায়নি।', array( 'status' => 400 ) );
		}
		if ( $size > $max ) {
			return new WP_Error(
				'nros_file_too_large',
				sprintf( 'ফাইলের আকার সর্বোচ্চ %s এমবি হতে পারবে।', NROS_Core::bn_digits( (string) round( $max / MB_IN_BYTES ) ) ),
				array(
					'status'    => 413,
					'max_bytes' => $max,
				)
			);
		}

		self::cleanup();
		self::drop_abandoned( (int) $user->ID );
		// r35 (1.27.0): say at once when the disk cannot take the file, instead
		// of failing on a later piece (the app used to retry that silently)
		$free = function_exists( 'disk_free_space' ) ? @disk_free_space( self::dir() ) : false; // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
		if ( is_numeric( $free ) && $free > 0 && $free < $size * 2 + 64 * MB_IN_BYTES ) {
			return new WP_Error( 'nros_upload_storage', 'সার্ভারে এখন যথেষ্ট জায়গা নেই। ডেস্ককে জানান।', array( 'status' => 507 ) );
		}
		$id = bin2hex( random_bytes( 16 ) );
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		if ( false === @file_put_contents( self::part_path( $id ), '' ) ) {
			return new WP_Error( 'nros_upload_failed', 'সার্ভারে অস্থায়ী ফাইল তৈরি করা যায়নি।', array( 'status' => 500 ) );
		}
		$open   = (array) get_user_meta( (int) $user->ID, 'nros_upsess_open', true );
		$open[] = $id;
		update_user_meta( (int) $user->ID, 'nros_upsess_open', array_slice( array_values( array_filter( $open ) ), -10 ) );
		set_transient(
			'nros_upsess_' . $id,
			array(
				'user'    => (int) $user->ID,
				'kind'    => $kind,
				'size'    => $size,
				'name'    => '' !== $name ? $name : 'meeha-' . $kind,
				'created' => time(),
				'result'  => null,
				'pd'      => $pd,
				'mode'    => $parallel ? 'p' : 's',
				'hd_for'  => $hd_for,
				'piece'   => $parallel ? self::piece_size() : 0,
			),
			self::TTL
		);
		if ( $parallel ) {
			wp_mkdir_p( self::pieces_dir( $id ) );
		}
		if ( $hd_for > 0 ) {
			self::hd_track(
				$hd_for,
				array(
					'state'    => 'sending',
					'size'     => $size,
					'received' => 0,
					'session'  => $id,
					'note'     => '',
				)
			);
		}

		return new WP_REST_Response(
			array(
				'id'         => $id,
				'received'   => 0,
				'chunk_size' => $parallel ? self::piece_size() : self::chunk_size(),
				'max_bytes'  => $max,
				'parallel'   => $parallel ? self::streams() : 0,
				'piece_size' => $parallel ? self::piece_size() : 0,
			),
			201
		);
	}

	/**
	 * GET /media/upload-session/{id} — how much the server already has.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function status( $request ) {
		$s = self::session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		$done       = is_array( $s['result'] );
		$processing = ! $done && self::finishing( $s['id'] );
		if ( ! $done && ! $processing && isset( $s['mode'] ) && 'p' === $s['mode'] ) {
			$pieces = self::pieces( $s['id'] );
			return new WP_REST_Response(
				array(
					'received'   => self::contiguous( $pieces ),
					'size'       => (int) $s['size'],
					'done'       => false,
					'processing' => false,
					'have'       => array_keys( $pieces ),
					'piece_size' => (int) $s['piece'],
					'parallel'   => self::streams(),
				),
				200
			);
		}
		return new WP_REST_Response(
			array(
				'received'   => $done || $processing ? (int) $s['size'] : self::received( $s['id'] ),
				'size'       => (int) $s['size'],
				'done'       => $done,
				'processing' => $processing,
			),
			200
		);
	}

	/**
	 * POST /media/upload-session/{id}/chunk?offset=N — appends one piece
	 * (the raw request body). A piece for the wrong offset (a retry of one
	 * that did arrive) is refused with 409 and the real count.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function chunk( $request ) {
		$s = self::session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		if ( ! empty( $s['hd_for'] ) ) {
			self::hd_touch( $s );
		}
		if ( isset( $s['mode'] ) && 'p' === $s['mode'] ) {
			return self::chunk_parallel( $request, $s );
		}
		$have   = self::received( $s['id'] );
		$offset = (int) $request->get_param( 'offset' );
		if ( $offset !== $have ) {
			return new WP_Error(
				'nros_upload_offset',
				'আপলোডের অবস্থান মেলেনি।',
				array(
					'status'   => 409,
					'received' => $have,
				)
			);
		}
		$body = $request->get_body();
		$len  = strlen( $body );
		if ( 0 === $len ) {
			return new WP_Error( 'nros_bad_request', 'খালি অংশ।', array( 'status' => 400 ) );
		}
		if ( $len > self::CHUNK_MAX + 1024 || $have + $len > (int) $s['size'] ) {
			return new WP_Error( 'nros_bad_request', 'অংশটি বড় বা ফাইলের আকারের বাইরে।', array( 'status' => 400 ) );
		}
		$fh = fopen( self::part_path( $s['id'] ), 'ab' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen
		if ( ! $fh ) {
			return new WP_Error( 'nros_upload_failed', 'সার্ভারে লেখা যায়নি।', array( 'status' => 500 ) );
		}
		flock( $fh, LOCK_EX );
		clearstatcache( true, self::part_path( $s['id'] ) );
		// a parallel retry may have written meanwhile
		if ( (int) filesize( self::part_path( $s['id'] ) ) !== $offset ) {
			flock( $fh, LOCK_UN );
			fclose( $fh ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
			return new WP_Error(
				'nros_upload_offset',
				'আপলোডের অবস্থান মেলেনি।',
				array(
					'status'   => 409,
					'received' => self::received( $s['id'] ),
				)
			);
		}
		$written = fwrite( $fh, $body ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite
		fflush( $fh );
		flock( $fh, LOCK_UN );
		fclose( $fh ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
		if ( $written !== $len ) {
			// leave the file as it was so the app can resend this piece
			$fh2 = fopen( self::part_path( $s['id'] ), 'r+b' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen
			if ( $fh2 ) {
				ftruncate( $fh2, $offset );
				fclose( $fh2 ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
			}
			return new WP_Error( 'nros_upload_failed', 'সার্ভারে জায়গা নেই বা লেখা যায়নি।', array( 'status' => 507 ) );
		}
		return new WP_REST_Response( array( 'received' => $offset + $len ), 200 );
	}

	/**
	 * 1.28.0 — one piece of a parallel upload: stored as its own file named
	 * by its offset (written to a temp name first, so a cut-off request never
	 * leaves half a piece). Sending a piece again simply replaces it.
	 *
	 * @param WP_REST_Request $request Request.
	 * @param array           $s       Session state (with id).
	 * @return WP_REST_Response|WP_Error
	 */
	protected static function chunk_parallel( $request, $s ) {
		$offset = (int) $request->get_param( 'offset' );
		$body   = $request->get_body();
		$len    = strlen( $body );
		$size   = (int) $s['size'];
		if ( 0 === $len ) {
			return new WP_Error( 'nros_bad_request', 'খালি অংশ।', array( 'status' => 400 ) );
		}
		if ( $offset < 0 || $len > self::CHUNK_MAX + 1024 || $offset + $len > $size ) {
			return new WP_Error( 'nros_bad_request', 'অংশটি বড় বা ফাইলের আকারের বাইরে।', array( 'status' => 400 ) );
		}
		$dir = self::pieces_dir( $s['id'] );
		if ( ! is_dir( $dir ) && ! wp_mkdir_p( $dir ) ) {
			return new WP_Error( 'nros_upload_failed', 'সার্ভারে অস্থায়ী ফোল্ডার তৈরি করা যায়নি।', array( 'status' => 500 ) );
		}
		$tmp = $dir . '/.' . $offset . '-' . bin2hex( random_bytes( 4 ) );
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		$written = @file_put_contents( $tmp, $body );
		if ( $written !== $len ) {
			if ( file_exists( $tmp ) ) {
				wp_delete_file( $tmp );
			}
			return new WP_Error( 'nros_upload_failed', 'সার্ভারে জায়গা নেই বা লেখা যায়নি।', array( 'status' => 507 ) );
		}
		// phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename
		if ( ! @rename( $tmp, $dir . '/' . $offset ) ) {
			wp_delete_file( $tmp );
			return new WP_Error( 'nros_upload_failed', 'সার্ভারে লেখা যায়নি।', array( 'status' => 500 ) );
		}
		@touch( self::part_path( $s['id'] ) ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- keeps drop_abandoned() from taking a live upload as idle
		return new WP_REST_Response(
			array(
				'received' => $offset + $len,
				'stored'   => $len,
			),
			200
		);
	}

	/**
	 * POST /media/upload-session/{id}/finish — checks the whole file and
	 * puts it in the media library. Repeating it (the answer was lost on a
	 * weak connection) returns the same attachment.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function finish( $request ) {
		$s = self::session( $request );
		if ( is_wp_error( $s ) ) {
			return $s;
		}
		if ( is_array( $s['result'] ) ) {
			return new WP_REST_Response( $s['result'], 200 );
		}
		// one finish at a time: a second call (the client's retry after a
		// timeout) waits for the first instead of saving the file twice
		$lock = 'nros_upfin_' . $s['id'];
		if ( self::finishing( $s['id'] ) ) {
			return new WP_REST_Response( array( 'processing' => true ), 202 );
		}
		delete_option( $lock );
		if ( ! add_option( $lock, time(), '', 'no' ) ) {
			return new WP_REST_Response( array( 'processing' => true ), 202 );
		}
		$out = self::finish_locked( $request, $s );
		delete_option( $lock );
		return $out;
	}

	/**
	 * The work of finish(), run while holding its lock.
	 *
	 * @param WP_REST_Request $request Request.
	 * @param array           $s       Session state (with id).
	 * @return WP_REST_Response|WP_Error
	 */
	protected static function finish_locked( $request, $s ) {
		$fresh = get_transient( 'nros_upsess_' . $s['id'] );
		if ( is_array( $fresh ) && is_array( $fresh['result'] ) ) {
			return new WP_REST_Response( $fresh['result'], 200 );
		}
		if ( isset( $s['mode'] ) && 'p' === $s['mode'] && is_dir( self::pieces_dir( $s['id'] ) ) ) {
			$joined = self::assemble( $s );
			if ( is_wp_error( $joined ) ) {
				return $joined;
			}
		}
		$path = self::part_path( $s['id'] );
		$have = self::received( $s['id'] );
		if ( $have !== (int) $s['size'] ) {
			return new WP_Error(
				'nros_upload_incomplete',
				'ফাইলের সব অংশ এখনও আসেনি।',
				array(
					'status'   => 409,
					'received' => $have,
				)
			);
		}

		// 1.15.0 — প্রোফাইল ডেস্ক: encrypted into the desk folder, never the media library
		if ( 'pd' === $s['kind'] ) {
			$result = NROS_PD_Files::store_upload( $path, $s, NROS_Auth::get_user_from_request( $request ) );
			if ( is_wp_error( $result ) ) {
				delete_transient( 'nros_upsess_' . $s['id'] );
				return $result;
			}
			$s['result'] = $result;
			$id          = $s['id'];
			unset( $s['id'] );
			set_transient( 'nros_upsess_' . $id, $s, HOUR_IN_SECONDS );
			return new WP_REST_Response( $result, 201 );
		}

		$finfo     = finfo_open( FILEINFO_MIME_TYPE );
		$real_mime = finfo_file( $finfo, $path );
		finfo_close( $finfo );
		$map = 'audio' === $s['kind'] ? self::AUDIO_MIMES : NROS_Media::VIDEO_MIMES;
		if ( ! isset( $map[ $real_mime ] ) ) {
			wp_delete_file( $path );
			delete_transient( 'nros_upsess_' . $s['id'] );
			return new WP_Error(
				'nros_bad_file_type',
				'audio' === $s['kind'] ? 'শুধুমাত্র MP3, M4A, WAV, OGG বা WEBM অডিও গ্রহণযোগ্য।' : 'শুধুমাত্র MP4, WEBM অথবা MOV ভিডিও গ্রহণযোগ্য।',
				array( 'status' => 400 )
			);
		}

		$base = sanitize_file_name( pathinfo( (string) $s['name'], PATHINFO_FILENAME ) );
		$base = '' !== $base && 'blob' !== $base ? $base : 'meeha-' . $s['kind'] . '-' . gmdate( 'Ymd-His' );
		$ext  = $map[ $real_mime ];

		require_once ABSPATH . 'wp-admin/includes/image.php';
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';

		if ( function_exists( 'set_time_limit' ) ) {
			@set_time_limit( 600 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
		}
		// WordPress decides the stored type from the extension; m4a/webm audio must be allowed.
		// WordPress only needs the major type (audio/video) to match what the file really is.
		$real_major   = 0 === strpos( (string) $real_mime, 'audio/' ) ? 'audio' : 'video';
		$mimes_filter = function ( $mimes ) use ( $real_major ) {
			$mimes['m4a']  = 'audio/mp4';
			$mimes['webm'] = $real_major . '/webm';
			$mimes['aac']  = 'audio/aac';
			return $mimes;
		};
		add_filter( 'upload_mimes', $mimes_filter );
		$attachment_id = media_handle_sideload(
			array(
				'name'     => $base . '.' . $ext,
				'tmp_name' => $path,
				'size'     => $have,
				'error'    => 0,
			),
			0
		);
		remove_filter( 'upload_mimes', $mimes_filter );

		if ( is_wp_error( $attachment_id ) ) {
			return new WP_Error( 'nros_upload_failed', 'ফাইল সংরক্ষণ করা যায়নি: ' . $attachment_id->get_error_message(), array( 'status' => 500 ) );
		}
		if ( file_exists( $path ) ) {
			wp_delete_file( $path );
		}
		$user = NROS_Auth::get_user_from_request( $request );
		update_post_meta( $attachment_id, '_nros_uploaded_by', (int) $user->ID );
		if ( 'audio' === $s['kind'] ) {
			// a recorded voice saved as WebM/MP4 is still a voice: keep it out of the video library
			$stored = (string) get_post_mime_type( $attachment_id );
			if ( 0 === strpos( $stored, 'video/' ) ) {
				wp_update_post(
					array(
						'ID'             => (int) $attachment_id,
						'post_mime_type' => 'audio/' . substr( $stored, 6 ),
					)
				);
			}
			update_post_meta( $attachment_id, '_nros_voice', 1 );
		}

		if ( ! empty( $s['hd_for'] ) ) {
			update_post_meta( (int) $s['hd_for'], '_nros_hd_id', (int) $attachment_id );
			update_post_meta( (int) $attachment_id, '_nros_hd_of', (int) $s['hd_for'] );
			self::hd_track(
				(int) $s['hd_for'],
				array(
					'state'    => 'done',
					'size'     => (int) $s['size'],
					'received' => (int) $s['size'],
					'note'     => '',
				)
			);
		}
		$result = array(
			'id'   => (int) $attachment_id,
			'url'  => wp_get_attachment_url( $attachment_id ),
			'mime' => (string) get_post_mime_type( $attachment_id ),
			'size' => $have,
		);
		$s['result'] = $result;
		$id          = $s['id'];
		unset( $s['id'] );
		set_transient( 'nros_upsess_' . $id, $s, HOUR_IN_SECONDS );
		return new WP_REST_Response( $result, 201 );
	}

	/**
	 * r35 (1.27.0) — a person's earlier uploads that stopped moving more than
	 * 30 minutes ago are thrown away when they start a new one. Each failed
	 * try of a big video used to stay on disk for a whole day, which could
	 * fill the host and make every later upload fail.
	 *
	 * @param int $uid User.
	 */
	protected static function drop_abandoned( $uid ) {
		$open = (array) get_user_meta( $uid, 'nros_upsess_open', true );
		$keep = array();
		foreach ( $open as $sid ) {
			$sid = preg_replace( '/[^a-f0-9]/', '', (string) $sid );
			if ( '' === $sid ) {
				continue;
			}
			$path  = self::part_path( $sid );
			$state = get_transient( 'nros_upsess_' . $sid );
			// 1.38.0 (r58): an HD original waits on the phone for hours (app asleep, no
			// Wi-Fi); throwing its pieces away after 30 minutes made it start from zero
			// every time. HD sessions are kept as long as the phone remembers them (20 h).
			$idle_for = ( is_array( $state ) && ! empty( $state['hd_for'] ) ) ? 20 * HOUR_IN_SECONDS : 1800;
			$idle     = ! file_exists( $path ) || filemtime( $path ) < time() - $idle_for;
			$done  = is_array( $state ) && ! empty( $state['result'] );
			if ( $done || ( $idle && ! self::finishing( $sid ) ) ) {
				if ( file_exists( $path ) ) {
					wp_delete_file( $path );
				}
				self::drop_pieces( $sid );
				if ( ! $done ) {
					delete_transient( 'nros_upsess_' . $sid );
				}
				continue;
			}
			$keep[] = $sid;
		}
		update_user_meta( $uid, 'nros_upsess_open', $keep );
	}

	// ------------------------------------------------------------------
	// 1.38.0 (r58) — where an HD original stands, for the desk
	// ------------------------------------------------------------------

	/**
	 * Merges into the quick copy's `_nros_hd_track` meta:
	 * { state: phone|wifi|sending|done|cancelled|failed, size, received, session,
	 *   seen (last word from the phone), started, note }.
	 *
	 * @param int   $for    Quick copy attachment id.
	 * @param array $fields Fields to set.
	 */
	public static function hd_track( $for, $fields ) {
		$t = get_post_meta( (int) $for, '_nros_hd_track', true );
		$t = is_array( $t ) ? $t : array();
		if ( empty( $t['started'] ) ) {
			$t['started'] = time();
		}
		$t         = array_merge( $t, $fields );
		$t['seen'] = time();
		update_post_meta( (int) $for, '_nros_hd_track', $t );
	}

	/**
	 * Bytes the server holds for a session (pieces summed in parallel mode).
	 * HD notes are written at most every 15 s, so a fast upload does not write
	 * the database on every piece.
	 *
	 * @param array $s Session state (with id).
	 * @return int
	 */
	protected static function got( $s ) {
		$have = self::received( $s['id'] );
		if ( isset( $s['mode'] ) && 'p' === $s['mode'] ) {
			// pieces until the finish joins them into the .part file
			return max( $have, (int) array_sum( self::pieces( $s['id'] ) ) );
		}
		return $have;
	}

	/**
	 * A piece of an HD session arrived (see hd_track).
	 *
	 * @param array $s Session state (with id).
	 */
	protected static function hd_touch( $s ) {
		$for = (int) $s['hd_for'];
		$t   = get_post_meta( $for, '_nros_hd_track', true );
		if ( is_array( $t ) && ! empty( $t['seen'] ) && time() - (int) $t['seen'] < 15 && ( $t['session'] ?? '' ) === $s['id'] ) {
			return;
		}
		self::hd_track(
			$for,
			array(
				'state'    => 'sending',
				'size'     => (int) $s['size'],
				'received' => min( (int) $s['size'], (int) self::got( $s ) ),
				'session'  => $s['id'],
			)
		);
	}

	/**
	 * POST /media/hd-status { for, state: phone|wifi|cancelled|failed, size, note? }
	 * — the phone's own word about an HD original that is not (or no longer) sending.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function hd_status( $request ) {
		$user  = NROS_Auth::get_user_from_request( $request );
		$for   = (int) $request->get_param( 'for' );
		$state = (string) $request->get_param( 'state' );
		if ( ! in_array( $state, array( 'phone', 'wifi', 'cancelled', 'failed' ), true ) ) {
			return new WP_Error( 'nros_bad_request', 'অজানা অবস্থা।', array( 'status' => 400 ) );
		}
		if ( $for <= 0 || 0 !== strpos( (string) get_post_mime_type( $for ), 'video/' ) || ( ! user_can( $user, 'edit_others_posts' ) && ! NROS_Media::uploaded_by( $for, $user->ID ) ) ) {
			return new WP_Error( 'nros_bad_request', 'ভিডিওটি পাওয়া যায়নি।', array( 'status' => 400 ) );
		}
		$t = get_post_meta( $for, '_nros_hd_track', true );
		// the HD is already here: nothing the phone says changes that
		if ( (int) get_post_meta( $for, '_nros_hd_id', true ) > 0 || ( is_array( $t ) && 'done' === ( $t['state'] ?? '' ) ) ) {
			return new WP_REST_Response( array( 'ok' => true, 'done' => true ), 200 );
		}
		$fields = array(
			'state' => $state,
			'size'  => max( 0, (int) $request->get_param( 'size' ) ),
			'note'  => sanitize_text_field( wp_html_excerpt( (string) $request->get_param( 'note' ), 120, '' ) ),
		);
		// "waiting on the phone" after some pieces arrived: keep what the server has
		if ( ! is_array( $t ) || empty( $t['received'] ) ) {
			$fields['received'] = 0;
		}
		self::hd_track( $for, $fields );
		return new WP_REST_Response( array( 'ok' => true ), 200 );
	}

	/**
	 * The desk's view of an HD original: null when there is nothing to say.
	 *
	 * @param int $for Quick copy attachment id.
	 * @return array|null { state, size, received, percent, seen, seen_ago, started, note }
	 */
	public static function hd_info( $for ) {
		$for = (int) $for;
		if ( $for <= 0 ) {
			return null;
		}
		$t = get_post_meta( $for, '_nros_hd_track', true );
		if ( ! is_array( $t ) || empty( $t['state'] ) ) {
			return null;
		}
		$size     = (int) ( $t['size'] ?? 0 );
		$received = (int) ( $t['received'] ?? 0 );
		// a live session may be further than the last note
		if ( 'sending' === $t['state'] && ! empty( $t['session'] ) ) {
			$sid = preg_replace( '/[^a-f0-9]/', '', (string) $t['session'] );
			$live = '' !== $sid ? get_transient( 'nros_upsess_' . $sid ) : false;
			if ( is_array( $live ) ) {
				$received = max( $received, (int) self::got( array_merge( $live, array( 'id' => $sid ) ) ) );
			}
		}
		$seen = (int) ( $t['seen'] ?? 0 );
		return array(
			'state'    => (string) $t['state'],
			'size'     => $size,
			'received' => min( $received, $size ? $size : $received ),
			'percent'  => $size > 0 ? (int) floor( min( 1, $received / $size ) * 100 ) : 0,
			'seen'     => $seen ? gmdate( 'c', $seen ) : null,
			'seen_ago' => $seen ? max( 0, time() - $seen ) : null,
			'started'  => ! empty( $t['started'] ) ? gmdate( 'c', (int) $t['started'] ) : null,
			'note'     => (string) ( $t['note'] ?? '' ),
		);
	}

	/**
	 * Removes pieces older than a day (abandoned uploads).
	 */
	public static function cleanup() {
		$dir = self::dir();
		foreach ( (array) glob( $dir . '/*.part' ) as $file ) {
			if ( is_string( $file ) && filemtime( $file ) < time() - self::TTL ) {
				wp_delete_file( $file );
				self::drop_pieces( basename( $file, '.part' ) );
			}
		}
		foreach ( (array) glob( $dir . '/*.d', GLOB_ONLYDIR ) as $d ) {
			if ( is_string( $d ) && filemtime( $d ) < time() - self::TTL && ! file_exists( substr( $d, 0, -2 ) . '.part' ) ) {
				self::drop_pieces( basename( $d, '.d' ) );
			}
		}
	}
}
