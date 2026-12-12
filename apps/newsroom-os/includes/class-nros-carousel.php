<?php
/**
 * NROS_Carousel — r55: ক্যারোসেল স্টুডিও. Gives the publisher the lines of an article (মতামত, উপসম্পাদকীয়,
 * any post) that make good carousel slides, best first:
 *   1. the editor's own highlight box (blockquote.is-style-meeha-highlight)   — "হাইলাইট"
 *   2. any other blockquote                                                    — "উদ্ধৃতি"
 *   3. text marked in the editor (<mark>)                                      — "চিহ্নিত"
 *   4. a bold sentence                                                          — "মোটা হরফ"
 *   5. a sentence inside quotation marks                                        — "উদ্ধৃতিচিহ্ন"
 *   6. other sentences of a good length (about one to three card lines)         — "বাক্য"
 * Marked and bold parts come back inside their sentence as **part**, which the card draws highlighted.
 * The publisher picks, edits and orders them; nothing is written here.
 *
 * Route (staff): GET /admin/carousel/lines?post=ID|URL
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NROS_Carousel {

	const MIN_LEN = 40;
	const MAX_LEN = 260;

	/**
	 * Registers routes.
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}

	/**
	 * Routes.
	 */
	public static function register_routes() {
		register_rest_route(
			NROS_API_NS,
			'/admin/carousel/lines',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'lines' ),
				'permission_callback' => array( 'NROS_Core', 'require_staff' ),
			)
		);
	}

	/**
	 * Plain text of a DOM node, spaces tidied.
	 *
	 * @param DOMNode $n Node.
	 * @return string
	 */
	protected static function text( $n ) {
		return trim( preg_replace( '/\s+/u', ' ', html_entity_decode( (string) $n->textContent, ENT_QUOTES, 'UTF-8' ) ) );
	}

	/**
	 * Sentences of a paragraph (Bengali দাড়ি, ? ! and the English full stop end a sentence, also just before a closing quote mark).
	 *
	 * @param string $t Text.
	 * @return string[]
	 */
	public static function sentences( $t ) {
		$parts = preg_split( '/(?<=[।?!])\s+|(?<=[।?!][”"’])\s+|(?<=[^\d\s.]\.)\s+(?=\S)/u', $t );
		$out   = array();
		foreach ( (array) $parts as $p ) {
			$p = trim( $p );
			if ( '' !== $p ) {
				$out[] = $p;
			}
		}
		return $out;
	}

	/**
	 * The sentence with one part highlighted for the card (**part**), unless the part is the whole sentence.
	 *
	 * @param string $s    Sentence.
	 * @param string $part Part of it.
	 * @return string
	 */
	protected static function wrap( $s, $part ) {
		$part = trim( $part, " \t,;:" );
		$at   = mb_strpos( $s, $part );
		if ( false === $at || mb_strlen( $part ) >= mb_strlen( trim( $s, " \t\"'“”‘’।.?!" ) ) - 2 ) {
			return $s;
		}
		return mb_substr( $s, 0, $at ) . '**' . $part . '**' . mb_substr( $s, $at + mb_strlen( $part ) );
	}

	/**
	 * How well a plain sentence suits a slide: best around 70–170 characters.
	 *
	 * @param string $s Sentence.
	 * @return int 0–40
	 */
	protected static function length_score( $s ) {
		$n = mb_strlen( $s );
		if ( $n < self::MIN_LEN || $n > self::MAX_LEN ) {
			return 0;
		}
		if ( $n >= 70 && $n <= 170 ) {
			return 40;
		}
		return $n < 70 ? 20 + (int) ( ( $n - self::MIN_LEN ) * 20 / 30 ) : max( 10, 40 - (int) ( ( $n - 170 ) / 3 ) );
	}

	/**
	 * GET /admin/carousel/lines.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function lines( $request ) {
		$in = trim( (string) $request->get_param( 'post' ) );
		$in = strtr( $in, array( '০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9' ) );
		$id = ctype_digit( $in ) ? (int) $in : url_to_postid( $in );
		$p  = $id ? get_post( $id ) : null;
		if ( ! $p || ! in_array( $p->post_type, array( 'post', 'page' ), true ) ) {
			return new WP_Error( 'nros_not_found', 'লেখাটি পাওয়া যায়নি।', array( 'status' => 404 ) );
		}
		if ( 'publish' !== $p->post_status ) {
			$user = NROS_Auth::get_user_from_request( $request );
			if ( ! $user || is_wp_error( $user ) || ! user_can( $user, 'edit_post', $p->ID ) ) {
				return new WP_Error( 'nros_forbidden', 'এই লেখাটি দেখার অনুমতি নেই।', array( 'status' => 403 ) );
			}
		}

		$html  = (string) $p->post_content;
		$html  = function_exists( 'do_blocks' ) ? do_blocks( $html ) : $html;
		$html  = wpautop( strip_shortcodes( $html ) );
		$picks = array();
		$seen  = array();
		$add   = function ( $t, $why, $score ) use ( &$picks, &$seen ) {
			$t = trim( preg_replace( '/\s+/u', ' ', $t ) );
			if ( preg_match( '/^["\'“‘](.*)["\'”’]$/us', $t, $qm ) ) {
				$t = trim( $qm[1] ); // the card draws its own quote marks
			}
			if ( substr_count( $t, '“' ) > substr_count( $t, '”' ) ) {
				$t .= '”'; // a quotation cut at its sentence end keeps its closing mark
			}
			$n = mb_strlen( $t );
			if ( $n < 12 || $n > 600 ) {
				return;
			}
			$k = mb_strtolower( preg_replace( '/[^\p{L}\p{N}]+/u', '', $t ) );
			if ( isset( $seen[ $k ] ) ) {
				// keep the stronger reason for the same line
				$i = $seen[ $k ];
				if ( $picks[ $i ]['score'] < $score ) {
					$picks[ $i ]['score'] = $score;
					$picks[ $i ]['why']   = $why;
				}
				return;
			}
			$seen[ $k ] = count( $picks );
			$picks[]    = array(
				'text'  => $t,
				'why'   => $why,
				'score' => $score,
				'order' => count( $picks ),
			);
		};

		$paras = array();
		if ( class_exists( 'DOMDocument' ) && '' !== trim( $html ) ) {
			$doc  = new DOMDocument();
			$prev = libxml_use_internal_errors( true );
			$doc->loadHTML( '<?xml encoding="utf-8"?><div id="nros-c">' . $html . '</div>' );
			libxml_clear_errors();
			libxml_use_internal_errors( $prev );
			$xp = new DOMXPath( $doc );
			foreach ( $xp->query( '//blockquote' ) as $bq ) {
				$hi = false !== strpos( ' ' . $bq->getAttribute( 'class' ) . ' ', 'is-style-meeha-highlight' );
				$add( self::text( $bq ), $hi ? 'highlight' : 'quote', $hi ? 100 : 90 );
			}
			// marked text: the whole sentence goes on the slide with the marked part highlighted (**…**);
			// a mark longer than one sentence (or outside a paragraph) stands on its own
			$marks = array();
			foreach ( $xp->query( '//mark[not(ancestor::blockquote)]' ) as $m ) {
				$mt = self::text( $m );
				if ( mb_strlen( $mt ) >= 12 ) {
					$marks[ $mt ] = false;
				}
			}
			foreach ( $xp->query( '//p' ) as $pn ) {
				if ( $xp->query( 'ancestor::blockquote|ancestor::figure|ancestor::table', $pn )->length ) {
					continue;
				}
				$t = self::text( $pn );
				if ( '' === $t ) {
					continue;
				}
				$paras[] = $t;
				$bold    = array();
				foreach ( $xp->query( './/strong|.//b', $pn ) as $b ) {
					$bold[] = self::text( $b );
				}
				foreach ( self::sentences( $t ) as $s ) {
					$ls = self::length_score( $s );
					foreach ( $marks as $mt => $used ) {
						if ( false !== mb_strpos( $s, $mt ) ) {
							$marks[ $mt ] = true;
							$add( self::wrap( $s, $mt ), 'mark', 85 );
							continue 2;
						}
					}
					foreach ( $bold as $b ) {
						if ( mb_strlen( $b ) >= 20 && false !== mb_strpos( $s, $b ) ) {
							$add( self::wrap( $s, $b ), 'bold', 70 + (int) ( $ls / 4 ) );
							continue 2;
						}
						if ( mb_strlen( $b ) >= 20 && false !== mb_strpos( $b, $s ) ) {
							// the whole sentence is bold: no highlight needed
							$add( $s, 'bold', 70 + (int) ( $ls / 4 ) );
							continue 2;
						}
					}
					if ( preg_match( '/[“"‘]([^”"’]{25,})[”"’]/u', $s, $mm ) ) {
						$add( $s, 'quotemark', 55 + (int) ( $ls / 4 ) );
						continue;
					}
					if ( $ls ) {
						$add( $s, 'sentence', $ls );
					}
				}
			}
			foreach ( $marks as $mt => $used ) {
				if ( ! $used ) {
					$add( $mt, 'mark', 85 );
				}
			}
		} else {
			foreach ( preg_split( '/\n\s*\n/u', wp_strip_all_tags( $html ) ) as $t ) {
				$t = trim( preg_replace( '/\s+/u', ' ', $t ) );
				if ( '' === $t ) {
					continue;
				}
				$paras[] = $t;
				foreach ( self::sentences( $t ) as $s ) {
					$ls = self::length_score( $s );
					if ( $ls ) {
						$add( $s, 'sentence', $ls );
					}
				}
			}
		}

		// best first; the same score keeps the article's order
		usort(
			$picks,
			function ( $a, $b ) {
				return $b['score'] === $a['score'] ? $a['order'] - $b['order'] : $b['score'] - $a['score'];
			}
		);
		$picks = array_slice( $picks, 0, 40 );
		foreach ( $picks as &$pk ) {
			unset( $pk['order'] );
		}
		unset( $pk );

		return rest_ensure_response(
			array(
				'id'         => (int) $p->ID,
				'title'      => html_entity_decode( get_the_title( $p ), ENT_QUOTES, 'UTF-8' ),
				'lines'      => $picks,
				'paragraphs' => count( $paras ),
				// r57: the যাচাই QR link of the article (theme 2.8.9+), drawn in a corner of every slide
				'verify_url' => function_exists( 'meeha_card_verify_url' ) ? meeha_card_verify_url( $p ) : '',
			)
		);
	}
}
