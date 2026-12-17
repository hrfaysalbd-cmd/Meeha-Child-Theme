<?php
/**
 * r63 (1.42.0) — পাঠকের লেখা (reader drafts): the site's own "লেখা প্রেরণ" form instead of Forminator.
 *
 * A reader sends a headline, the text, one optional photo and a topic, with name + phone (email optional).
 * The piece becomes a WordPress DRAFT (never published by itself). Name / phone / email are kept
 * encrypted in post meta, shown only to staff in the publisher app, and never printed on the site.
 *
 *  POST /reader-drafts                         public (origin-checked, honeypot, rate limit) — submit
 *  GET  /admin/reader-drafts?status=new|done|all   staff — the "রিডার ড্রাফট" queue
 *  POST /admin/reader-drafts/{id}/reject       staff — not used: to the trash (restorable), reason kept
 *  POST /admin/reader-drafts/{id}/seen         staff — marked as looked at
 *
 * The theme renders the form ([meeha_reader_write], theme 2.9.0).
 *
 * @package NewsroomOS
 */

defined( 'ABSPATH' ) || exit;

class NROS_Reader_Drafts {

	const META       = '_nros_reader_draft';   // 1 on every reader piece
	const META_WHO   = '_nros_reader_contact'; // encrypted JSON {name, phone, email}
	const META_STATE = '_nros_reader_state';   // new | seen | rejected
	const META_NOTE  = '_nros_reader_reject';
	const MAX_IMAGE  = 8388608; // 8 MB
	const PER_HOUR   = 4;
	const PER_DAY    = 12;

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
	}

	public static function routes() {
		register_rest_route(
			NROS_API_NS,
			'/reader-drafts',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'submit' ),
				// Public: the page is cached, so no nonce; the origin is checked instead.
				'permission_callback' => '__return_true',
			)
		);
		register_rest_route( NROS_API_NS, '/reader-drafts/form', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'form_config' ), 'permission_callback' => '__return_true' ) );
		$staff = array( 'NROS_Core', 'require_staff' );
		register_rest_route( NROS_API_NS, '/admin/reader-drafts', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'admin_list' ), 'permission_callback' => $staff ) );
		register_rest_route( NROS_API_NS, '/admin/reader-drafts/(?P<id>\d+)/reject', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'reject' ), 'permission_callback' => $staff ) );
		register_rest_route( NROS_API_NS, '/admin/reader-drafts/(?P<id>\d+)/seen', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'seen' ), 'permission_callback' => $staff ) );
	}

	/** Topics a reader can pick: the site's top-level categories (publisher may narrow with a filter). */
	public static function categories() {
		$out = array();
		foreach ( get_categories( array( 'hide_empty' => false, 'parent' => 0, 'orderby' => 'name' ) ) as $c ) {
			if ( 'uncategorized' === $c->slug || (int) get_option( 'default_category' ) === (int) $c->term_id && 0 === (int) $c->count ) {
				continue;
			}
			$out[] = array(
				'id'   => (int) $c->term_id,
				'name' => html_entity_decode( $c->name, ENT_QUOTES, 'UTF-8' ),
			);
		}
		return apply_filters( 'nros_reader_categories', $out );
	}

	public static function form_config() {
		return new WP_REST_Response(
			array(
				'endpoint'   => rest_url( NROS_API_NS . '/reader-drafts' ),
				'categories' => self::categories(),
				'max_image'  => self::MAX_IMAGE,
			),
			200
		);
	}

	protected static function ip_hash() {
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? trim( sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) ) : '';
		return sha1( wp_salt( 'nonce' ) . '|nros-reader|' . $ip );
	}

	protected static function origin_ok( $request ) {
		$hosts = array( wp_parse_url( home_url(), PHP_URL_HOST ), wp_parse_url( site_url(), PHP_URL_HOST ) );
		foreach ( NROS_Core::allowed_origins() as $o ) {
			$hosts[] = wp_parse_url( $o, PHP_URL_HOST );
		}
		$hosts  = array_filter( array_map( 'strtolower', $hosts ) );
		$origin = (string) $request->get_header( 'origin' );
		if ( '' === $origin || 'null' === $origin ) {
			$origin = (string) $request->get_header( 'referer' );
		}
		$host = strtolower( (string) wp_parse_url( $origin, PHP_URL_HOST ) );
		return '' !== $host && in_array( $host, $hosts, true );
	}

	/** Bengali digits → ASCII, keeps + and digits. */
	public static function phone_digits( $s ) {
		$s = strtr( (string) $s, array( '০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9' ) );
		return preg_replace( '/[^0-9+]/', '', $s );
	}

	/** The user the draft is filed under (the desk), never the reader. */
	protected static function desk_author() {
		$id = (int) get_option( 'nros_reader_author', 0 );
		if ( $id && get_userdata( $id ) ) {
			return $id;
		}
		foreach ( array( 'meeha_publisher', 'administrator' ) as $role ) {
			$u = get_users( array( 'role' => $role, 'number' => 1, 'orderby' => 'ID', 'fields' => 'ID' ) );
			if ( $u ) {
				return (int) $u[0];
			}
		}
		return 1;
	}

	public static function submit( $request ) {
		if ( ! self::origin_ok( $request ) ) {
			return new WP_Error( 'nros_reader_origin', 'এই ফর্মটি শুধু মিহা নিউজের ওয়েবসাইট থেকে পাঠানো যায়।', array( 'status' => 403 ) );
		}
		$key  = 'nros_reader_rl_' . substr( self::ip_hash(), 0, 32 );
		$hits = get_transient( $key );
		$hits = array_values( array_filter( is_array( $hits ) ? $hits : array(), function ( $t ) { return time() - (int) $t < DAY_IN_SECONDS; } ) );
		$hour = count( array_filter( $hits, function ( $t ) { return time() - (int) $t < HOUR_IN_SECONDS; } ) );
		if ( $hour >= self::PER_HOUR || count( $hits ) >= self::PER_DAY ) {
			return new WP_Error( 'nros_reader_rate', 'খুব অল্প সময়ে অনেক লেখা পাঠানো হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।', array( 'status' => 429 ) );
		}

		$name  = mb_substr( trim( sanitize_text_field( (string) $request->get_param( 'name' ) ) ), 0, 120 );
		$phone = mb_substr( trim( sanitize_text_field( (string) $request->get_param( 'phone' ) ) ), 0, 30 );
		$email = trim( sanitize_email( (string) $request->get_param( 'email' ) ) );
		$title = mb_substr( trim( sanitize_text_field( (string) $request->get_param( 'title' ) ) ), 0, 250 );
		$body  = (string) $request->get_param( 'body' );
		$cat   = (int) $request->get_param( 'category' );
		$hp    = trim( (string) $request->get_param( 'website' ) );

		$digits = self::phone_digits( $phone );
		if ( '' === $name ) {
			return new WP_Error( 'nros_reader_name', 'আপনার নাম লিখুন।', array( 'status' => 400 ) );
		}
		if ( strlen( preg_replace( '/\D/', '', $digits ) ) < 10 ) {
			return new WP_Error( 'nros_reader_phone', 'সঠিক ফোন নম্বর দিন (যেমন ০১৭১২-৩৪৫৬৭৮)।', array( 'status' => 400 ) );
		}
		if ( '' !== (string) $request->get_param( 'email' ) && ! is_email( $email ) ) {
			return new WP_Error( 'nros_reader_email', 'ইমেইল ঠিকানাটি সঠিক নয় — না দিলেও চলবে।', array( 'status' => 400 ) );
		}
		if ( '' === $title ) {
			return new WP_Error( 'nros_reader_title', 'লেখার শিরোনাম দিন।', array( 'status' => 400 ) );
		}
		// Only simple formatting survives (paragraphs, bold, italic, lists, quotes, links).
		$allowed = array(
			'p'          => array(),
			'br'         => array(),
			'strong'     => array(),
			'b'          => array(),
			'em'         => array(),
			'i'          => array(),
			'ul'         => array(),
			'ol'         => array(),
			'li'         => array(),
			'blockquote' => array(),
			'h2'         => array(),
			'h3'         => array(),
			'a'          => array( 'href' => true ),
		);
		$body  = wp_kses( $body, $allowed );
		$plain = trim( wp_strip_all_tags( $body ) );
		if ( mb_strlen( $plain ) < 80 ) {
			return new WP_Error( 'nros_reader_short', 'লেখাটি খুব ছোট — অন্তত কয়েকটি বাক্য লিখুন।', array( 'status' => 400 ) );
		}
		if ( mb_strlen( $plain ) > 60000 ) {
			return new WP_Error( 'nros_reader_long', 'লেখাটি খুব বড়। ছোট করে পাঠান বা ইমেইলে যোগাযোগ করুন।', array( 'status' => 400 ) );
		}
		if ( false === strpos( $body, '<p' ) ) {
			$body = wpautop( $body );
		}

		$hits[] = time();
		set_transient( $key, $hits, DAY_IN_SECONDS );
		if ( '' !== $hp ) {
			// A bot filled the hidden field: answer "ok" and keep nothing.
			return new WP_REST_Response( array( 'ok' => true ), 201 );
		}

		$valid_cats = wp_list_pluck( self::categories(), 'id' );
		$post_id    = wp_insert_post(
			array(
				'post_type'    => 'post',
				'post_status'  => 'draft',
				'post_title'   => $title,
				'post_content' => $body,
				'post_author'  => self::desk_author(),
				'post_category' => in_array( $cat, $valid_cats, true ) ? array( $cat ) : array(),
			),
			true
		);
		if ( is_wp_error( $post_id ) ) {
			return new WP_Error( 'nros_reader_save', 'লেখাটি রাখা যায়নি, একটু পরে আবার চেষ্টা করুন।', array( 'status' => 500 ) );
		}
		update_post_meta( $post_id, self::META, 1 );
		update_post_meta( $post_id, self::META_STATE, 'new' );
		update_post_meta(
			$post_id,
			self::META_WHO,
			NROS_Core::encrypt(
				wp_json_encode(
					array(
						'name'  => $name,
						'phone' => $phone,
						'email' => $email,
					),
					JSON_UNESCAPED_UNICODE
				)
			)
		);

		// One optional photo → the featured image (metadata stripped like the tipline does).
		$files = $request->get_file_params();
		$img   = isset( $files['image'] ) ? $files['image'] : null;
		$warn  = '';
		if ( $img && ! empty( $img['tmp_name'] ) && UPLOAD_ERR_NO_FILE !== (int) $img['error'] ) {
			$ok = UPLOAD_ERR_OK === (int) $img['error'] && is_uploaded_file( $img['tmp_name'] ) && (int) $img['size'] <= self::MAX_IMAGE;
			$mime = $ok && function_exists( 'mime_content_type' ) ? (string) mime_content_type( $img['tmp_name'] ) : '';
			if ( $ok && in_array( $mime, array( 'image/jpeg', 'image/png', 'image/webp' ), true ) ) {
				if ( class_exists( 'NROS_Tips' ) ) {
					NROS_Tips::strip_metadata( $img['tmp_name'], $mime );
				}
				require_once ABSPATH . 'wp-admin/includes/image.php';
				require_once ABSPATH . 'wp-admin/includes/file.php';
				require_once ABSPATH . 'wp-admin/includes/media.php';
				$_FILES['nros_reader_image'] = $img;
				$att                         = media_handle_upload( 'nros_reader_image', $post_id, array( 'post_title' => $title ), array( 'test_form' => false ) );
				unset( $_FILES['nros_reader_image'] );
				if ( ! is_wp_error( $att ) ) {
					set_post_thumbnail( $post_id, $att );
				} else {
					$warn = 'ছবিটি রাখা যায়নি; লেখাটি পৌঁছেছে।';
				}
			} else {
				$warn = 'ছবিটি নেওয়া যায়নি (JPG, PNG বা WebP, সর্বোচ্চ ৮ এমবি); লেখাটি পৌঁছেছে।';
			}
		}

		if ( class_exists( 'NROS_Notifications' ) ) {
			NROS_Notifications::add(
				NROS_Notifications::staff_ids(),
				'reader_draft',
				'নতুন পাঠকের লেখা: ' . $title,
				'রিডার ড্রাফটে জমা পড়েছে — যাচাই করে সম্পাদনা করুন।',
				'/app/reader-drafts',
				$post_id
			);
		}

		return new WP_REST_Response(
			array(
				'ok'   => true,
				'warn' => $warn,
			),
			201
		);
	}

	/** Contact of a reader piece (staff only), or null. */
	public static function contact_of( $post_id ) {
		if ( ! get_post_meta( $post_id, self::META, true ) ) {
			return null;
		}
		$raw = NROS_Core::decrypt( (string) get_post_meta( $post_id, self::META_WHO, true ) );
		$c   = json_decode( (string) $raw, true );
		return array(
			'name'  => is_array( $c ) ? (string) ( $c['name'] ?? '' ) : '',
			'phone' => is_array( $c ) ? (string) ( $c['phone'] ?? '' ) : '',
			'email' => is_array( $c ) ? (string) ( $c['email'] ?? '' ) : '',
			'state' => (string) get_post_meta( $post_id, self::META_STATE, true ),
		);
	}

	protected static function row( $p ) {
		$thumb = get_post_thumbnail_id( $p->ID );
		$img   = $thumb ? wp_get_attachment_image_src( $thumb, 'medium' ) : false;
		$cats  = get_the_category( $p->ID );
		$c     = self::contact_of( $p->ID );
		return array(
			'id'       => (int) $p->ID,
			'title'    => html_entity_decode( get_the_title( $p ), ENT_QUOTES, 'UTF-8' ),
			'excerpt'  => wp_html_excerpt( trim( preg_replace( '/\s+/u', ' ', wp_strip_all_tags( $p->post_content ) ) ), 220, '…' ),
			'words'    => count( preg_split( '/\s+/u', trim( wp_strip_all_tags( $p->post_content ) ) ) ),
			'image'    => $img ? (string) $img[0] : null,
			'category' => $cats ? html_entity_decode( $cats[0]->name, ENT_QUOTES, 'UTF-8' ) : '',
			'status'   => $p->post_status,
			'state'    => 'trash' === $p->post_status ? 'rejected' : ( 'publish' === $p->post_status || 'future' === $p->post_status ? 'published' : ( $c['state'] ?: 'new' ) ),
			'reason'   => (string) get_post_meta( $p->ID, self::META_NOTE, true ),
			'contact'  => $c,
			'created'  => mysql_to_rfc3339( $p->post_date_gmt && '0000-00-00 00:00:00' !== $p->post_date_gmt ? $p->post_date_gmt : get_gmt_from_date( $p->post_date ) ) . 'Z',
			'link'     => 'publish' === $p->post_status ? get_permalink( $p ) : null,
		);
	}

	public static function admin_list( $request ) {
		$status = sanitize_key( (string) $request->get_param( 'status' ) );
		$page   = max( 1, (int) $request->get_param( 'page' ) );
		$args   = array(
			'post_type'      => 'post',
			'posts_per_page' => 30,
			'paged'          => $page,
			'meta_key'       => self::META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
			'orderby'        => 'date',
			'order'          => 'DESC',
		);
		if ( 'done' === $status ) {
			$args['post_status'] = array( 'publish', 'future', 'trash' );
		} elseif ( 'all' === $status ) {
			$args['post_status'] = array( 'draft', 'pending', 'publish', 'future', 'trash' );
		} else {
			$args['post_status'] = array( 'draft', 'pending' );
		}
		$q      = new WP_Query( $args );
		$counts = array( 'new' => self::badge() );
		return new WP_REST_Response(
			array(
				'items'  => array_map( array( __CLASS__, 'row' ), $q->posts ),
				'total'  => (int) $q->found_posts,
				'pages'  => (int) $q->max_num_pages,
				'counts' => $counts,
			),
			200
		);
	}

	/** Reader pieces still waiting and not opened yet (sidebar badge). */
	public static function badge() {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->posts} p JOIN {$wpdb->postmeta} m ON m.post_id = p.ID AND m.meta_key = %s JOIN {$wpdb->postmeta} s ON s.post_id = p.ID AND s.meta_key = %s AND s.meta_value = 'new' WHERE p.post_status IN ('draft','pending')", self::META, self::META_STATE ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	}

	protected static function reader_post( $request ) {
		$p = get_post( (int) $request['id'] );
		if ( ! $p || ! get_post_meta( $p->ID, self::META, true ) ) {
			return new WP_Error( 'nros_not_found', 'লেখাটি পাওয়া যায়নি।', array( 'status' => 404 ) );
		}
		return $p;
	}

	public static function seen( $request ) {
		$p = self::reader_post( $request );
		if ( is_wp_error( $p ) ) {
			return $p;
		}
		if ( 'new' === get_post_meta( $p->ID, self::META_STATE, true ) ) {
			update_post_meta( $p->ID, self::META_STATE, 'seen' );
		}
		return new WP_REST_Response( self::row( get_post( $p->ID ) ), 200 );
	}

	public static function reject( $request ) {
		$p = self::reader_post( $request );
		if ( is_wp_error( $p ) ) {
			return $p;
		}
		if ( in_array( $p->post_status, array( 'publish', 'future' ), true ) ) {
			return new WP_Error( 'nros_bad_request', 'প্রকাশিত লেখা এখান থেকে বাতিল করা যায় না।', array( 'status' => 400 ) );
		}
		update_post_meta( $p->ID, self::META_NOTE, mb_substr( sanitize_text_field( (string) $request->get_param( 'reason' ) ), 0, 300 ) );
		update_post_meta( $p->ID, self::META_STATE, 'rejected' );
		wp_trash_post( $p->ID );
		return new WP_REST_Response( self::row( get_post( $p->ID ) ), 200 );
	}
}
