<?php
/**
 * সাক্ষাৎকার (r56) — the reader-facing side of the newsroom-os NROS_Interviews module.
 *
 *  - [meeha_interview id="…"]: one interview inside a news, the same design for an online (form) and a
 *    live interview: the journalist's thumb before every question, the guest's before every answer,
 *    icons, the pictures the guest sent. A live one keeps adding questions and answers on the reader's
 *    page (interview.js polls nros/v1/iv/view/{id}) with "লাইভ চলছে" and "উত্তর লেখা হচ্ছে…".
 *  - [meeha_interview_form] on the auto-created /interview/ page: the link a guest opens
 *    (/interview/?t=CODE). Name, পরিচয়, photo → "উত্তর দিতে প্রস্তুত" → one question at a time →
 *    the pictures asked for → "ধন্যবাদ {নাম} …"; or, for a live interview, the chat.
 *
 * Only what the desk made public is ever drawn (the plugin decides; the phone never reaches here).
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'meeha_reader_ensure_page' ) ) {
	require_once MEEHA_DIR . '/inc/saved/bootstrap.php';
}

require_once __DIR__ . '/archive.php'; // r64 সাক্ষাৎকার পাতা (/interviews/ + /interviews/{id}/)

/** The /interview/ page, made once (never overwritten). */
function meeha_interview_page_ensure() {
	if ( function_exists( 'meeha_reader_ensure_page' ) ) {
		meeha_reader_ensure_page( 'interview', 'সাক্ষাৎকার', '[meeha_interview_form]' );
	}
	update_option( 'meeha_interview_page_v', '1', false );
}
add_action( 'meeha_migrated', 'meeha_interview_page_ensure' );
add_action(
	'init',
	function () {
		if ( '1' !== get_option( 'meeha_interview_page_v' ) && did_action( 'wp_loaded' ) === 0 ) {
			add_action( 'wp_loaded', 'meeha_interview_page_ensure' );
		}
	}
);

add_action(
	'wp',
	function () {
		if ( ! is_singular() ) {
			return;
		}
		$p = get_queried_object();
		if ( ! $p instanceof WP_Post ) {
			return;
		}
		$c = (string) $p->post_content;
		if ( has_shortcode( $c, 'meeha_interview_form' ) ) {
			meeha_enqueue_bundle( 'interview' );
			// a guest types into this page: never cache it, and send no referrer outside
			nocache_headers();
			if ( ! defined( 'DONOTCACHEPAGE' ) ) {
				define( 'DONOTCACHEPAGE', true );
			}
			do_action( 'litespeed_control_set_nocache', 'meeha interview form' );
			header( 'Referrer-Policy: no-referrer' );
		} elseif ( has_shortcode( $c, 'meeha_interview' ) || false !== strpos( $c, 'm-iv-embed' ) ) {
			meeha_enqueue_bundle( 'interview' );
		}
	}
);

/* The link page is per person: out of search results. */
add_filter(
	'wp_robots',
	function ( $robots ) {
		if ( is_singular() && has_shortcode( (string) get_post_field( 'post_content', get_queried_object_id() ), 'meeha_interview_form' ) ) {
			$robots['noindex']  = true;
			$robots['nofollow'] = true;
		}
		return $robots;
	}
);

/**
 * Small inline icons (kept here so the module needs no sprite rebuild).
 *
 * @param string $name Icon.
 * @return string
 */
function meeha_iv_icon( $name ) {
	$p = array(
		'mic'    => '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
		'chat'   => '<path d="M4 5h16v10H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
		'q'      => '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
		'a'      => '<path d="M7 7h4v4H8c0 2 1 3 3 3v2c-3 0-4-2-4-5zM14 7h4v4h-3c0 2 1 3 3 3v2c-3 0-4-2-4-5z"/>',
		'camera' => '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
		'check'  => '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
		'play'   => '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
		'star'   => '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor"/>',
	);
	return '<svg class="m-iv__ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' . ( $p[ $name ] ?? '' ) . '</svg>';
}

/**
 * A round thumb (photo, else the first letter).
 *
 * @param string $url   Photo.
 * @param string $name  Name.
 * @param string $class Extra class.
 * @return string
 */
function meeha_iv_face( $url, $name, $class = '' ) {
	$cls = 'm-iv__face' . ( $class ? ' ' . $class : '' );
	if ( $url ) {
		return '<img class="' . esc_attr( $cls ) . '" src="' . esc_url( $url ) . '" alt="' . esc_attr( $name ) . '" loading="lazy" decoding="async" width="48" height="48">';
	}
	$ch = $name ? mb_substr( trim( $name ), 0, 1 ) : '?';
	return '<span class="' . esc_attr( $cls . ' m-iv__face--mono' ) . '" aria-hidden="true">' . esc_html( $ch ) . '</span>';
}

/**
 * One question / answer / pictures row.
 *
 * @param array $it Item from the plugin's payload.
 * @param array $d  The payload.
 * @return string
 */
function meeha_iv_item_html( $it, $d ) {
	$host  = $d['host'];
	$guest = $d['guest'];
	$gph   = ! empty( $guest['photo']['url'] ) ? $guest['photo']['url'] : '';
	$id    = 'iv-' . (int) $d['id'] . '-' . (int) $it['id'];
	$pics  = '';
	if ( ! empty( $it['photos'] ) ) {
		$pics = '<div class="m-iv__pics m-iv__pics--' . min( 3, count( $it['photos'] ) ) . '">';
		foreach ( $it['photos'] as $ph ) {
			$pics .= '<a class="m-iv__pic" href="' . esc_url( $ph['full'] ) . '" target="_blank" rel="noopener"><img src="' . esc_url( $ph['url'] ) . '" alt="' . esc_attr( 'photos' === $it['kind'] ? $it['text'] : $guest['name'] ) . '" loading="lazy" decoding="async"></a>';
		}
		$pics .= '</div>';
	}
	$time = 'live' === $d['kind'] && ! empty( $it['time_bn'] ) ? '<time class="m-iv__time" datetime="' . esc_attr( $it['at'] ) . '">' . esc_html( $it['time_bn'] ) . '</time>' : '';
	if ( 'photos' === $it['kind'] ) {
		return '<li class="m-iv__msg m-iv__msg--a m-iv__msg--photos" id="' . esc_attr( $id ) . '">' . meeha_iv_face( $gph, $guest['name'], 'm-iv__av' ) . '<div class="m-iv__bubble"><span class="m-iv__label">' . meeha_iv_icon( 'camera' ) . esc_html( $it['text'] ) . '</span>' . $pics . '</div></li>';
	}
	$q     = 'host' === $it['role'];
	$who   = $q ? $host['name'] : $guest['name'];
	$label = $q ? 'প্রশ্ন' : 'উত্তর';
	$text  = '' !== trim( (string) $it['text'] ) ? '<div class="m-iv__text">' . wpautop( esc_html( $it['text'] ) ) . '</div>' : '';
	return '<li class="m-iv__msg m-iv__msg--' . ( $q ? 'q' : 'a' ) . '" id="' . esc_attr( $id ) . '">'
		. meeha_iv_face( $q ? $host['photo'] : $gph, $who, 'm-iv__av' )
		. '<div class="m-iv__bubble"><span class="m-iv__label">' . meeha_iv_icon( $q ? 'q' : 'a' ) . '<b>' . esc_html( $label ) . '</b><span class="m-iv__name">' . esc_html( $who ) . '</span>' . $time . '</span>'
		. $text . $pics . '</div></li>';
}

add_shortcode( 'meeha_interview', 'meeha_interview_render' );

/**
 * [meeha_interview id="…"].
 *
 * @param array $atts Attributes.
 * @return string
 */
function meeha_interview_render( $atts ) {
	$atts = shortcode_atts( array( 'id' => 0, 'full' => '', 'show' => '', 'head' => '1' ), (array) $atts, 'meeha_interview' );
	$id   = (int) preg_replace( '/\D/', '', strtr( (string) $atts['id'], array( '০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9' ) ) );
	if ( ! $id || ! class_exists( 'NROS_Interviews' ) ) {
		return '';
	}
	$d = NROS_Interviews::public_payload( $id );
	if ( ! $d ) {
		// the desk sees why nothing shows; readers see nothing
		return current_user_can( 'edit_posts' ) ? '<p class="m-iv-note">সাক্ষাৎকার #' . esc_html( meeha_bn_digits( $id ) ) . ' এখনো প্রকাশযোগ্য করা হয়নি (পাবলিশার অ্যাপে "সাইটে দেখান" চালু করুন)।</p>' : '';
	}
	meeha_enqueue_bundle( 'interview' );
	$host  = $d['host'];
	$guest = $d['guest'];
	$gph   = ! empty( $guest['photo']['url'] ) ? $guest['photo']['url'] : '';
	$live  = 'live' === $d['kind'];
	/*
	 * r64: inside a news only the first questions and answers show, with "পুরো সাক্ষাৎকার পড়ুন" to the
	 * interview's own page (/interviews/{id}/). full="1" keeps the whole interview in the news; show="3"
	 * sets how many questions show (default 2, filter meeha_iv_teaser_questions).
	 */
	$full  = in_array( strtolower( (string) $atts['full'] ), array( '1', 'yes', 'true' ), true ) || ! function_exists( 'meeha_iv_url' ) || is_feed();
	$show  = '' !== (string) $atts['show'] ? max( 1, (int) $atts['show'] ) : (int) apply_filters( 'meeha_iv_teaser_questions', 2 );
	$items = '';
	$shown = 0;
	$left  = 0;
	$q_n   = 0;
	foreach ( $d['items'] as $it ) {
		$is_q = 'host' === $it['role'] && 'photos' !== $it['kind'];
		if ( $is_q ) {
			++$q_n;
		}
		if ( ! $full && ( $q_n > $show || ( 'photos' === $it['kind'] && $q_n >= $show && $shown ) ) ) {
			$left += $is_q ? 1 : 0;
			continue;
		}
		++$shown;
		$items .= meeha_iv_item_html( $it, $d );
	}
	$teaser = ! $full && ( $left > 0 || $shown < count( $d['items'] ) || $d['live'] );
	$page   = function_exists( 'meeha_iv_url' ) ? meeha_iv_url( $d['id'] ) : '';
	$cfg = array(
		'id'    => (int) $d['id'],
		'src'   => rest_url( NROS_API_NS . '/iv/view/' . (int) $d['id'] ),
		'last'  => (int) $d['last_id'],
		'kind'  => $d['kind'],
		'host'  => $host,
		'guest' => array(
			'name'  => $guest['name'],
			'role'  => $guest['role'],
			'photo' => $gph,
		),
	);
	ob_start();
	?>
	<section class="m-iv m-iv--<?php echo esc_attr( $d['kind'] ); ?><?php echo $d['live'] && ! $teaser ? ' is-live' : ''; ?><?php echo $teaser ? ' m-iv--teaser' : ''; ?><?php echo '0' === (string) $atts['head'] ? ' m-iv--bare' : ''; ?>" data-iv="<?php echo esc_attr( wp_json_encode( $cfg, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) ); ?>" aria-label="<?php echo esc_attr( 'সাক্ষাৎকার: ' . $guest['name'] ); ?>">
		<?php if ( '0' !== (string) $atts['head'] ) : ?>
		<header class="m-iv__head">
			<div class="m-iv__faces">
				<?php echo meeha_iv_face( $gph, $guest['name'], 'm-iv__face--guest' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<?php echo meeha_iv_face( $host['photo'], $host['name'], 'm-iv__face--host' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</div>
			<div class="m-iv__meta">
				<p class="m-iv__tags">
					<span class="m-iv__badge"><?php echo meeha_iv_icon( $live ? 'mic' : 'chat' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php echo $live ? 'লাইভ সাক্ষাৎকার' : 'প্রশ্নোত্তর সাক্ষাৎকার'; ?></span>
					<span class="m-iv__onair"<?php echo $d['live'] ? '' : ' hidden'; ?>><i></i>লাইভ চলছে</span>
				</p>
				<p class="m-iv__guest"><strong><?php echo esc_html( $guest['name'] ); ?></strong><?php echo $guest['role'] ? '<span>' . esc_html( $guest['role'] ) . '</span>' : ''; ?></p>
				<p class="m-iv__by">সাক্ষাৎকার নিয়েছেন <strong><?php echo esc_html( $host['name'] ); ?></strong><?php echo $host['role'] ? ', ' . esc_html( $host['role'] ) : ''; ?><?php echo $d['date_bn'] ? ' · <time datetime="' . esc_attr( $d['date'] ) . '">' . esc_html( $d['date_bn'] ) . '</time>' : ''; ?></p>
			</div>
		</header>
		<?php endif; ?>
		<?php if ( '' !== trim( $d['intro'] ) ) : ?>
			<p class="m-iv__intro"><?php echo esc_html( $d['intro'] ); ?></p>
		<?php endif; ?>
		<ol class="m-iv__thread" aria-live="<?php echo $d['live'] ? 'polite' : 'off'; ?>">
			<?php echo $items; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</ol>
		<?php if ( $teaser ) : ?>
			<div class="m-iv__more">
				<a class="m-iv__more-btn" href="<?php echo esc_url( $page ); ?>"><?php echo $d['live'] ? 'লাইভ সাক্ষাৎকারটি সরাসরি দেখুন' : 'পুরো সাক্ষাৎকার পড়ুন'; ?> <span aria-hidden="true">→</span></a>
				<p class="m-iv__more-note">
					<?php
					if ( $left ) {
						echo esc_html( 'আরও ' . meeha_bn_digits( $left ) . 'টি প্রশ্ন ও উত্তর সাক্ষাৎকারের পাতায়' );
					} elseif ( $d['live'] ) {
						echo 'নতুন প্রশ্ন ও উত্তর সাক্ষাৎকারের পাতায় নিজে থেকে যোগ হচ্ছে';
					} else {
						echo 'ছবিসহ পুরো সাক্ষাৎকার আলাদা পাতায়';
					}
					?>
					· <a href="<?php echo esc_url( meeha_iv_hub_url() ); ?>">সব সাক্ষাৎকার</a>
				</p>
			</div>
		<?php else : ?>
		<p class="m-iv__typing" hidden><span class="m-iv__dots"><i></i><i></i><i></i></span><span class="m-iv__typing-text"></span></p>
		<footer class="m-iv__foot">
			<?php if ( $d['live'] ) : ?>
				<span class="m-iv__foot-live">নতুন প্রশ্ন ও উত্তর এখানে নিজে থেকে যোগ হচ্ছে।</span>
			<?php elseif ( $live && $d['ended_bn'] ) : ?>
				<span><?php echo meeha_iv_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>লাইভ সাক্ষাৎকারটি শেষ হয়েছে · <?php echo esc_html( $d['ended_bn'] ); ?></span>
			<?php else : ?>
				<span><?php echo meeha_iv_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>সাক্ষাৎকারটি মিহা নিউজের অনলাইন সাক্ষাৎকার ফর্মে নেওয়া।</span>
			<?php endif; ?>
			<?php if ( function_exists( 'meeha_iv_hub_url' ) && ( ! function_exists( 'meeha_iv_current' ) || ! meeha_iv_current() ) ) : ?>
				<a class="m-iv__foot-all" href="<?php echo esc_url( meeha_iv_hub_url() ); ?>">সব সাক্ষাৎকার →</a>
			<?php endif; ?>
		</footer>
		<?php endif; ?>
	</section>
	<?php
	return trim( ob_get_clean() );
}

add_shortcode( 'meeha_interview_form', 'meeha_interview_form_render' );

/**
 * [meeha_interview_form] — a shell; interview.js reads ?t= and draws the steps (the page may be cached
 * by a proxy, so nothing personal is put in the HTML).
 *
 * @return string
 */
function meeha_interview_form_render() {
	meeha_enqueue_bundle( 'interview' );
	if ( ! class_exists( 'NROS_Interviews' ) ) {
		return '<div class="m-ivf"><p class="m-ivf__err">সাক্ষাৎকারের ব্যবস্থাটি এই মুহূর্তে বন্ধ আছে। পরে আবার চেষ্টা করুন।</p></div>';
	}
	$cfg = array(
		'api'  => rest_url( NROS_API_NS . '/iv/' ),
		'home' => home_url( '/' ),
	);
	return '<div class="m-ivf" data-ivf="' . esc_attr( wp_json_encode( $cfg, JSON_UNESCAPED_SLASHES ) ) . '"><div class="m-ivf__loading" role="status"><span class="m-iv__dots"><i></i><i></i><i></i></span> সাক্ষাৎকার খোলা হচ্ছে…</div><noscript><p class="m-ivf__err">সাক্ষাৎকার দিতে ব্রাউজারে জাভাস্ক্রিপ্ট চালু রাখুন।</p></noscript></div>';
}

/**
 * The guest's link page is a working screen: no pop-up or floating ads and no reader assistant over it
 * (they covered the chat box on a phone). Normal in-page ad places stay.
 *
 * @return bool
 */
function meeha_interview_is_form_page() {
	return is_singular() && has_shortcode( (string) get_post_field( 'post_content', get_queried_object_id() ), 'meeha_interview_form' );
}
add_filter(
	'meeha_ads_floating_allowed',
	function ( $ok ) {
		return meeha_interview_is_form_page() ? false : $ok;
	}
);
add_filter(
	'meeha_assistant_show',
	function ( $ok ) {
		return meeha_interview_is_form_page() ? false : $ok;
	}
);
