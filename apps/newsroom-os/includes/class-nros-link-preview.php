<?php
/**
 * r61 — link preview for the news editor's "ভিডিও" block.
 *
 * GET /admin/link-preview?url=…  (staff only)
 *
 *  - A Meeha video link (/video/slug/, ?v=ID on the reels page) or a Meeha
 *    post link → the site's own title, picture and video (YouTube id or MP4).
 *  - A YouTube link → id + thumbnail (no network call).
 *  - Anything else → the page's og:title / og:image, fetched with
 *    wp_safe_remote_get (private / local addresses are refused by WordPress).
 *
 * @package NewsroomOS
 */

defined( 'ABSPATH' ) || exit;

class NROS_Link_Preview {

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}

	public static function register_routes() {
		register_rest_route(
			NROS_API_NS,
			'/admin/link-preview',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'preview' ),
				'permission_callback' => array( 'NROS_Core', 'require_staff' ),
				'args'                => array( 'url' => array( 'required' => true ) ),
			)
		);
	}

	/** YouTube video id from any of its link shapes, or ''. */
	public static function youtube_id( $url ) {
		if ( preg_match( '~(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/|live/|v/)|youtu\.be/)([A-Za-z0-9_-]{11})~', (string) $url, $m ) ) {
			return $m[1];
		}
		return '';
	}

	public static function preview( WP_REST_Request $req ) {
		$url = esc_url_raw( trim( (string) $req->get_param( 'url' ) ) );
		if ( ! $url || ! preg_match( '~^https?://~i', $url ) ) {
			return new WP_Error( 'nros_bad_url', 'সঠিক লিংক দিন (https:// দিয়ে শুরু)।', array( 'status' => 400 ) );
		}
		$out = array(
			'url'        => $url,
			'provider'   => 'link',
			'title'      => '',
			'thumbnail'  => '',
			'youtube_id' => '',
			'video_url'  => '',
			'link'       => $url,
			'post_id'    => 0,
			'orientation' => 'landscape',
		);

		// 1) Meeha's own link.
		$home = wp_parse_url( home_url(), PHP_URL_HOST );
		$host = wp_parse_url( $url, PHP_URL_HOST );
		if ( $home && $host && preg_replace( '/^www\./', '', strtolower( $host ) ) === preg_replace( '/^www\./', '', strtolower( $home ) ) ) {
			$pid   = 0;
			$query = (string) wp_parse_url( $url, PHP_URL_QUERY );
			parse_str( $query, $q );
			if ( ! empty( $q['v'] ) ) {
				$pid = absint( $q['v'] );
			}
			if ( ! $pid ) {
				$pid = url_to_postid( $url );
			}
			if ( ! $pid && preg_match( '~/video/([^/?#]+)~', $url, $m ) ) {
				$p   = get_page_by_path( sanitize_title( urldecode( $m[1] ) ), OBJECT, 'meeha_video' );
				$pid = $p ? $p->ID : 0;
			}
			$post = $pid ? get_post( $pid ) : null;
			if ( $post && 'publish' === $post->post_status ) {
				$out['provider'] = 'meeha';
				$out['post_id']  = $post->ID;
				$out['link']     = get_permalink( $post );
				$out['title']    = html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' );
				if ( 'meeha_video' === $post->post_type && class_exists( 'NROS_Videos' ) ) {
					$it                 = NROS_Videos::shape_public( $post );
					$out['youtube_id']  = (string) $it['youtube_id'];
					$out['video_url']   = (string) $it['video_url'];
					$out['thumbnail']   = (string) $it['thumbnail'];
					$out['orientation'] = (string) $it['orientation'];
				} else {
					$out['thumbnail'] = (string) get_the_post_thumbnail_url( $post, 'large' );
					// A news post with a YouTube video in it.
					$yt = self::youtube_id( $post->post_content );
					if ( $yt ) {
						$out['youtube_id'] = $yt;
					}
				}
				if ( ! $out['thumbnail'] && $out['youtube_id'] ) {
					$out['thumbnail'] = 'https://i.ytimg.com/vi/' . $out['youtube_id'] . '/hqdefault.jpg';
				}
				return rest_ensure_response( $out );
			}
			return new WP_Error( 'nros_not_found', 'মিহার এই লিংকে প্রকাশিত কোনো ভিডিও/সংবাদ পাওয়া যায়নি।', array( 'status' => 404 ) );
		}

		// 2) YouTube.
		$yt = self::youtube_id( $url );
		if ( $yt ) {
			$out['provider']   = 'youtube';
			$out['youtube_id'] = $yt;
			$out['thumbnail']  = 'https://i.ytimg.com/vi/' . $yt . '/hqdefault.jpg';
			$out['link']       = 'https://www.youtube.com/watch?v=' . $yt;
			if ( false !== strpos( $url, '/shorts/' ) ) {
				$out['orientation'] = 'portrait';
			}
			$oe = wp_safe_remote_get( 'https://www.youtube.com/oembed?format=json&url=' . rawurlencode( $out['link'] ), array( 'timeout' => 5 ) );
			if ( ! is_wp_error( $oe ) && 200 === wp_remote_retrieve_response_code( $oe ) ) {
				$j = json_decode( wp_remote_retrieve_body( $oe ), true );
				if ( ! empty( $j['title'] ) ) {
					$out['title'] = (string) $j['title'];
				}
			}
			return rest_ensure_response( $out );
		}

		// 3) Facebook and other pages: og tags.
		if ( preg_match( '~(facebook\.com|fb\.watch)~i', $url ) ) {
			$out['provider'] = 'facebook';
		}
		$res = wp_safe_remote_get(
			$url,
			array(
				'timeout'             => 6,
				'redirection'         => 3,
				'limit_response_size' => 600 * 1024,
				'user-agent'          => 'Mozilla/5.0 (compatible; LinkPreview/1.0)',
			)
		);
		if ( ! is_wp_error( $res ) && 200 === wp_remote_retrieve_response_code( $res ) ) {
			$html = (string) wp_remote_retrieve_body( $res );
			$og   = function ( $prop ) use ( $html ) {
				if ( preg_match( '~<meta[^>]+(?:property|name)=["\']' . preg_quote( $prop, '~' ) . '["\'][^>]*content=["\']([^"\']+)~i', $html, $m ) ) {
					return html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' );
				}
				if ( preg_match( '~<meta[^>]+content=["\']([^"\']+)["\'][^>]*(?:property|name)=["\']' . preg_quote( $prop, '~' ) . '["\']~i', $html, $m ) ) {
					return html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' );
				}
				return '';
			};
			$out['title']     = $og( 'og:title' );
			$out['thumbnail'] = esc_url_raw( $og( 'og:image' ) );
			if ( ! $out['title'] && preg_match( '~<title[^>]*>([^<]+)~i', $html, $m ) ) {
				$out['title'] = trim( html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' ) );
			}
			$vid = $og( 'og:video:url' ) ? $og( 'og:video:url' ) : $og( 'og:video' );
			if ( $vid && preg_match( '~\.mp4(\?|$)~i', $vid ) ) {
				$out['video_url'] = esc_url_raw( $vid );
			}
		}
		$out['title'] = wp_strip_all_tags( $out['title'] );
		return rest_ensure_response( $out );
	}
}
