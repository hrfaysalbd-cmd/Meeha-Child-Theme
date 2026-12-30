<?php
/**
 * NROS_Social_API (r77, newsroom-os 1.48.0) — the talk with Meta for "সোশ্যালে দিন":
 * Facebook Page posts, Instagram posts, and the first comment.
 *
 * Everything goes through NROS_VI_Providers::http() → wp_remote_request(), so a test site can answer
 * with the core `pre_http_request` filter.
 *
 * Endpoints (checked against developers.facebook.com on 2026-12-30; Meta changes these often):
 *   Page       POST /{page}/photos (url, message) · POST /{page}/feed (message, link, attached_media)
 *              POST /{post}/comments (message)
 *   Instagram  POST /{ig}/media (image_url, caption | media_type=CAROUSEL) · GET /{container}?fields=status_code
 *              POST /{ig}/media_publish · POST /{media}/comments (message)
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NROS_Social_API {

	/** What a Facebook Page needs for posting and commenting as the Page. */
	const FB_SCOPES = array( 'pages_show_list', 'pages_read_engagement', 'pages_read_user_content', 'pages_manage_posts', 'pages_manage_engagement', 'business_management' );
	/** Asked for only when Instagram is wanted: an app without the Instagram product refuses the whole sign-in otherwise. */
	const IG_SCOPES = array( 'instagram_basic', 'instagram_content_publish', 'instagram_manage_comments' );

	/** Without these a post / a comment cannot work (business_management is only for Pages kept in a business portfolio). */
	const NEED = array(
		'facebook'  => array( 'pages_manage_posts' => 'পোস্ট', 'pages_manage_engagement' => 'কমেন্ট' ),
		'instagram' => array( 'instagram_content_publish' => 'পোস্ট', 'instagram_manage_comments' => 'কমেন্ট' ),
	);

	const CAPTION_MAX = array( 'facebook' => 60000, 'instagram' => 2200 );

	// ---------------------------------------------------------------------
	// HTTP
	// ---------------------------------------------------------------------

	protected static function url( $path ) {
		$v = NROS_VI_Providers::app( 'facebook' )['version'];
		return 'https://graph.facebook.com/' . rawurlencode( $v ) . '/' . ltrim( $path, '/' );
	}

	/** The token travels in a header, never in a URL that a log could keep. */
	public static function get( $path, $query, $token ) {
		return self::sorted( NROS_VI_Providers::http( 'GET', add_query_arg( array_map( 'rawurlencode', $query ), self::url( $path ) ), array( 'headers' => array( 'Authorization' => 'Bearer ' . $token ) ) ) );
	}

	public static function post( $path, $body, $token ) {
		return self::sorted( NROS_VI_Providers::http( 'POST', self::url( $path ), array( 'headers' => array( 'Authorization' => 'Bearer ' . $token ), 'body' => $body ) ) );
	}

	/**
	 * Adds `why` to an error: what the queue should do about it.
	 *   auth    the key no longer works: connect again
	 *   perm    a permission is missing
	 *   limit   too many calls or posts: wait longer
	 *   unknown no clear answer came (timeout, 5xx): the post may or may not be there
	 *   retry   a temporary fault, nothing was made
	 *   no      Meta refused this post: trying again gives the same answer
	 */
	protected static function sorted( $r ) {
		if ( ! is_wp_error( $r ) ) {
			return $r;
		}
		$d    = (array) $r->get_error_data();
		$code = isset( $d['api_code'] ) ? (string) $d['api_code'] : '';
		$http = isset( $d['http'] ) ? (int) $d['http'] : 0;
		$why  = 'no';
		if ( 'nros_vi_network' === $r->get_error_code() ) {
			$why = 'unknown';
		} elseif ( ! empty( $d['auth'] ) ) {
			$why = 'auth';
		} elseif ( in_array( $code, array( '10', '3', '200', '299' ), true ) ) {
			$why = 'perm';
		} elseif ( in_array( $code, array( '4', '17', '32', '341', '613', '80001', '80002', '80006', '9' ), true ) || 429 === $http ) {
			$why = 'limit';
		} elseif ( in_array( $code, array( '9007' ), true ) ) {
			$why = 'retry';
		} elseif ( in_array( $code, array( '1', '2' ), true ) || $http >= 500 || 'nros_vi_bad_reply' === $r->get_error_code() ) {
			$why = 'unknown';
		}
		$d['why'] = $why;
		return new WP_Error( $r->get_error_code(), $r->get_error_message(), $d );
	}

	public static function why( $e ) {
		$d = is_wp_error( $e ) ? (array) $e->get_error_data() : array();
		return isset( $d['why'] ) ? $d['why'] : 'no';
	}

	/** A clear Bengali line for the desk; Meta's own words stay behind it. */
	public static function explain( $e ) {
		$own = array(
			'auth'    => 'সংযোগের মেয়াদ শেষ বা বাতিল। "অ্যাকাউন্ট" থেকে আবার যোগ করুন।',
			'perm'    => 'এই কাজের অনুমতি নেই। Meta অ্যাপে অনুমতি যোগ করে আবার সংযোগ দিন।',
			'limit'   => 'Meta-র সীমা পার হয়েছে, পরে আবার চেষ্টা হবে।',
			'unknown' => 'Meta থেকে স্পষ্ট উত্তর আসেনি।',
			'retry'   => 'Meta এখনো প্রস্তুত নয়, আবার চেষ্টা হবে।',
			'no'      => 'Meta পোস্টটি নেয়নি।',
		);
		return $own[ self::why( $e ) ] . ' (' . $e->get_error_message() . ')';
	}

	// ---------------------------------------------------------------------
	// Sign-in
	// ---------------------------------------------------------------------

	/** Sign-in URL. Same return address as ভিউ/ইনসাইট, so nothing new has to be registered at Meta. */
	public static function auth_url( $state, $with_ig, $config_id ) {
		$a = NROS_VI_Providers::app( 'facebook' );
		$q = array(
			'client_id'     => $a['id'],
			'redirect_uri'  => NROS_VI_Providers::redirect_uri( 'facebook' ),
			'state'         => $state,
			'response_type' => 'code',
		);
		if ( '' !== $config_id ) {
			// "Facebook Login for Business" apps keep their permissions in a configuration.
			$q['config_id']                      = $config_id;
			$q['override_default_response_type'] = 'true';
		} else {
			$q['scope']     = implode( ',', $with_ig ? array_merge( self::FB_SCOPES, self::IG_SCOPES ) : self::FB_SCOPES );
			$q['auth_type'] = 'rerequest'; // ask again for a permission that was refused before
		}
		return add_query_arg( array_map( 'rawurlencode', $q ), 'https://www.facebook.com/' . rawurlencode( $a['version'] ) . '/dialog/oauth' );
	}

	/** Which permissions a Page key really carries. Null when Meta does not say. */
	public static function granted( $token ) {
		$a = NROS_VI_Providers::app( 'facebook' );
		$r = self::get( 'debug_token', array( 'input_token' => $token ), $a['id'] . '|' . $a['secret'] );
		if ( is_wp_error( $r ) || ! isset( $r['data']['scopes'] ) ) {
			return null;
		}
		return array_map( 'strval', (array) $r['data']['scopes'] );
	}

	/** The Instagram professional account linked to a Page, or null. */
	public static function instagram_of( $page_id, $token ) {
		$r = self::get( $page_id, array( 'fields' => 'instagram_business_account{id,username,name,profile_picture_url}' ), $token );
		if ( is_wp_error( $r ) || empty( $r['instagram_business_account']['id'] ) ) {
			return null;
		}
		$i = $r['instagram_business_account'];
		return array(
			'id'       => (string) $i['id'],
			'name'     => ! empty( $i['name'] ) ? (string) $i['name'] : ( isset( $i['username'] ) ? (string) $i['username'] : 'Instagram' ),
			'username' => isset( $i['username'] ) ? (string) $i['username'] : '',
			'picture'  => isset( $i['profile_picture_url'] ) ? (string) $i['profile_picture_url'] : '',
		);
	}

	// ---------------------------------------------------------------------
	// Facebook
	// ---------------------------------------------------------------------

	/**
	 * @param string   $page   Page id.
	 * @param string   $text   Post text.
	 * @param string[] $images Public image addresses.
	 * @param string   $link   Link for a link-preview post (only when there are no images).
	 * @return array{id:string,url:string}|WP_Error
	 */
	public static function fb_publish( $page, $text, $images, $link, $token ) {
		if ( 1 === count( $images ) ) {
			$r = self::post( $page . '/photos', array( 'url' => $images[0], 'message' => $text ), $token );
		} elseif ( $images ) {
			$body = array( 'message' => $text );
			foreach ( $images as $i => $u ) {
				// Unpublished pictures: nobody sees them until the post itself is made.
				$m = self::post( $page . '/photos', array( 'url' => $u, 'published' => 'false' ), $token );
				if ( is_wp_error( $m ) ) {
					$d = (array) $m->get_error_data();
					if ( 'unknown' === $d['why'] ) {
						$d['why'] = 'retry';
					}
					return new WP_Error( $m->get_error_code(), $m->get_error_message(), $d );
				}
				$body[ 'attached_media[' . $i . ']' ] = wp_json_encode( array( 'media_fbid' => (string) $m['id'] ) );
			}
			$r = self::post( $page . '/feed', $body, $token );
		} else {
			$r = self::post( $page . '/feed', array_filter( array( 'message' => $text, 'link' => $link ) ), $token );
		}
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		$id = ! empty( $r['post_id'] ) ? (string) $r['post_id'] : ( isset( $r['id'] ) ? (string) $r['id'] : '' );
		if ( '' === $id ) {
			return new WP_Error( 'nros_social_empty', 'পোস্টের আইডি আসেনি', array( 'why' => 'unknown' ) );
		}
		return array( 'id' => $id, 'url' => 'https://www.facebook.com/' . $id );
	}

	/** After an unclear answer: is the post already on the Page? Id, '' (no), or WP_Error (cannot tell). */
	public static function fb_find( $page, $text, $since, $token ) {
		$r = self::get( $page . '/published_posts', array( 'fields' => 'id,message,created_time', 'limit' => '15' ), $token );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		foreach ( (array) ( isset( $r['data'] ) ? $r['data'] : array() ) as $p ) {
			if ( isset( $p['created_time'] ) && strtotime( $p['created_time'] ) >= $since - 120 && self::same( isset( $p['message'] ) ? $p['message'] : '', $text ) ) {
				return (string) $p['id'];
			}
		}
		return '';
	}

	protected static function same( $a, $b ) {
		$n = function ( $s ) {
			return preg_replace( '/\s+/u', ' ', trim( (string) $s ) );
		};
		return $n( $a ) === $n( $b );
	}

	// ---------------------------------------------------------------------
	// Instagram
	// ---------------------------------------------------------------------

	/** Step 1: a container (not visible to anyone). Returns its id. */
	public static function ig_container( $ig, $text, $images, $token ) {
		if ( 1 === count( $images ) ) {
			$r = self::post( $ig . '/media', array( 'image_url' => $images[0], 'caption' => $text ), $token );
		} else {
			$kids = array();
			foreach ( array_slice( $images, 0, 10 ) as $u ) {
				$k = self::post( $ig . '/media', array( 'image_url' => $u, 'is_carousel_item' => 'true' ), $token );
				if ( is_wp_error( $k ) ) {
					return $k;
				}
				$kids[] = (string) $k['id'];
			}
			$r = self::post( $ig . '/media', array( 'media_type' => 'CAROUSEL', 'children' => implode( ',', $kids ), 'caption' => $text ), $token );
		}
		return is_wp_error( $r ) ? $r : ( isset( $r['id'] ) ? (string) $r['id'] : new WP_Error( 'nros_social_empty', 'কনটেইনার আসেনি', array( 'why' => 'retry' ) ) );
	}

	/** FINISHED | IN_PROGRESS | ERROR | EXPIRED | PUBLISHED */
	public static function ig_status( $container, $token ) {
		$r = self::get( $container, array( 'fields' => 'status_code,status' ), $token );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		return isset( $r['status_code'] ) ? (string) $r['status_code'] : 'IN_PROGRESS';
	}

	public static function ig_publish( $ig, $container, $token ) {
		$r = self::post( $ig . '/media_publish', array( 'creation_id' => $container ), $token );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		return isset( $r['id'] ) ? (string) $r['id'] : new WP_Error( 'nros_social_empty', 'পোস্টের আইডি আসেনি', array( 'why' => 'unknown' ) );
	}

	public static function ig_link( $media, $token ) {
		$r = self::get( $media, array( 'fields' => 'permalink' ), $token );
		return is_wp_error( $r ) || empty( $r['permalink'] ) ? '' : (string) $r['permalink'];
	}

	public static function ig_find( $ig, $text, $since, $token ) {
		$r = self::get( $ig . '/media', array( 'fields' => 'id,caption,timestamp', 'limit' => '15' ), $token );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		foreach ( (array) ( isset( $r['data'] ) ? $r['data'] : array() ) as $p ) {
			if ( isset( $p['timestamp'] ) && strtotime( $p['timestamp'] ) >= $since - 120 && self::same( isset( $p['caption'] ) ? $p['caption'] : '', $text ) ) {
				return (string) $p['id'];
			}
		}
		return '';
	}

	// ---------------------------------------------------------------------
	// First comment
	// ---------------------------------------------------------------------

	public static function comment( $object, $text, $token ) {
		$r = self::post( $object . '/comments', array( 'message' => $text ), $token );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		return isset( $r['id'] ) ? (string) $r['id'] : new WP_Error( 'nros_social_empty', 'কমেন্টের আইডি আসেনি', array( 'why' => 'unknown' ) );
	}

	/** After an unclear answer: is our comment already there? */
	public static function comment_find( $platform, $object, $text, $token ) {
		$key = 'instagram' === $platform ? 'text' : 'message';
		$r   = self::get( $object . '/comments', array( 'fields' => 'id,' . $key, 'limit' => '25' ), $token );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		foreach ( (array) ( isset( $r['data'] ) ? $r['data'] : array() ) as $c ) {
			if ( self::same( isset( $c[ $key ] ) ? $c[ $key ] : '', $text ) ) {
				return (string) $c['id'];
			}
		}
		return '';
	}
}
