<?php
/**
 * r51 — "মিহার চোখে দেশচিত্র": the daily figures build themselves from Meeha News.
 *
 *  - Types (indicators) carry their own words (`kw`). A published news post whose title or summary holds one of a
 *    type's words counts as one event of that type; counts the desk typed under a post (`_meeha_dc`) always win.
 *    The district comes from the post's area box, else from a district name in the title or summary.
 *  - Every night after 12 a.m. (hourly cron at :05) the previous day is built and published from those posts: district
 *    counts, a written summary, and the day's prices from the price feeds. Days whose posts change later are rebuilt.
 *  - "আগের সবগুলো": on first load the old days are copied to a backup table and rebuilt the same way, a few at a
 *    time in the background.
 *  - দর-দাম: each economy row may have a feed (RSS / Atom / JSON / web page) and a "pick" (the word the price follows,
 *    or a JSON path). The cron reads them every hour; the day's last good value is that day's price.
 *
 * Nothing here is typed by hand any more; the publisher app shows the status, the types and the feeds.
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

const MEEHA_DC_AUTO_VERSION = '1';

/** Is the automatic build on? */
function meeha_dc_auto_on() {
	return ! empty( meeha_dc_config()['auto'] );
}

/* =====================================================================
   Classifier
===================================================================== */

/**
 * Words of one type.
 *
 * @param string $kw "a|b|c".
 * @return string[]
 */
function meeha_dc_kw_words( $kw ) {
	return array_values( array_filter( array_map( 'trim', explode( '|', (string) $kw ) ), 'strlen' ) );
}

/**
 * Text the classifier reads: title + the summary (excerpt, else the first lines of the story).
 *
 * @param WP_Post $post Post.
 * @return string
 */
function meeha_dc_auto_text( $post ) {
	$sum = trim( (string) $post->post_excerpt );
	if ( '' === $sum ) {
		$sum = mb_substr( trim( preg_replace( '/\s+/u', ' ', wp_strip_all_tags( strip_shortcodes( (string) $post->post_content ) ) ) ), 0, 220 );
	}
	return html_entity_decode( $post->post_title . ' । ' . $sum, ENT_QUOTES, 'UTF-8' );
}

/**
 * Short summary shown with the post on the page.
 *
 * @param WP_Post $post Post.
 * @return string
 */
function meeha_dc_auto_excerpt( $post ) {
	$s = trim( (string) $post->post_excerpt );
	if ( '' === $s ) {
		$s = trim( preg_replace( '/\s+/u', ' ', wp_strip_all_tags( strip_shortcodes( (string) $post->post_content ) ) ) );
	}
	$s = html_entity_decode( $s, ENT_QUOTES, 'UTF-8' );
	return mb_strlen( $s ) > 150 ? rtrim( mb_substr( $s, 0, 148 ) ) . '…' : $s;
}

/**
 * Counts for one post: the desk's own counts if any, else one per matching type (auto mode only).
 *
 * @param WP_Post $post Post.
 * @return array key => int
 */
function meeha_dc_auto_counts( $post ) {
	$own = meeha_dc_post_counts( $post->ID );
	if ( $own || ! meeha_dc_auto_on() ) {
		return $own;
	}
	if ( apply_filters( 'meeha_dc_auto_skip', false, $post ) ) {
		return array();
	}
	$text = meeha_dc_auto_text( $post );
	$out  = array();
	foreach ( meeha_dc_active( 'indicators' ) as $r ) {
		foreach ( meeha_dc_kw_words( isset( $r['kw'] ) ? $r['kw'] : '' ) as $w ) {
			if ( false !== mb_stripos( $text, $w ) ) {
				$out[ $r['key'] ] = 1;
				break;
			}
		}
	}
	// Road deaths and injuries come from the same story; a fight's injuries are not road injuries.
	if ( isset( $out['sorok_ahoto'] ) && ! isset( $out['sorok_nihoto'] ) && false === mb_stripos( $text, 'দুর্ঘটনা' ) ) {
		unset( $out['sorok_ahoto'] );
	}
	// A number in the title ("দুইজন নিহত", "আহত ৫", "গ্রেপ্তার ৩") is the count; otherwise the story is one event.
	$title = html_entity_decode( $post->post_title, ENT_QUOTES, 'UTF-8' );
	$words = (array) apply_filters(
		'meeha_dc_count_words',
		array(
			'khun'         => 'খুন|হত্যা|নিহত',
			'sorok_nihoto' => 'নিহত|মৃত্যু|প্রাণহানি',
			'sorok_ahoto'  => 'আহত',
			'greftar'      => 'গ্রেপ্তার|গ্রেফতার|আটক',
			'dube'         => 'মৃত্যু|নিহত',
			'attohotya'    => 'আত্মহত্যা',
		)
	);
	if ( isset( $out['sorok_nihoto'] ) && ! isset( $out['sorok_ahoto'] ) && meeha_dc_title_number( $title, 'আহত' ) ) {
		$out['sorok_ahoto'] = 1;
	}
	foreach ( $out as $k => $n ) {
		if ( isset( $words[ $k ] ) ) {
			$num = meeha_dc_title_number( $title, $words[ $k ] );
			if ( $num ) {
				$out[ $k ] = $num;
			}
		}
	}
	return $out;
}

/**
 * A count right before or after a word in a title: "দুইজন নিহত", "৩ জন গ্রেপ্তার", "আহত ৫". 0 when none.
 *
 * @param string $title Title.
 * @param string $words "a|b".
 * @return int
 */
function meeha_dc_title_number( $title, $words ) {
	$t   = meeha_en_digits( $title );
	$num = '([0-9]{1,3}|এক|দুই|দু|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ|এগারো|বারো)';
	$w   = implode( '|', array_map( 'preg_quote', meeha_dc_kw_words( $words ) ) );
	if ( '' === $w ) {
		return 0;
	}
	$map = array( 'এক' => 1, 'দুই' => 2, 'দু' => 2, 'তিন' => 3, 'চার' => 4, 'পাঁচ' => 5, 'ছয়' => 6, 'সাত' => 7, 'আট' => 8, 'নয়' => 9, 'দশ' => 10, 'এগারো' => 11, 'বারো' => 12 );
	if ( preg_match( '/' . $num . '\s*(?:জন|জনের|জনকে|ব্যক্তি|জনই)?\s*(?:যাত্রী|শিশু|নারী|শ্রমিক|ভাই|বোন|বন্ধু|সহোদর)?\s*(?:' . $w . ')/u', $t, $m ) || preg_match( '/(?:' . $w . ')\s*(?:আরও)?\s*' . $num . '(?:\s*জন)?(?![0-9])/u', $t, $m ) ) {
		$n = isset( $map[ $m[1] ] ) ? $map[ $m[1] ] : (int) $m[1];
		return $n > 0 && $n <= 300 ? $n : 0;
	}
	return 0;
}

/**
 * District of a post: the area box first, then a district name in the title / summary.
 *
 * @param WP_Post $post Post.
 * @return string
 */
function meeha_dc_auto_district( $post ) {
	$d = meeha_dc_post_district( $post->ID );
	if ( $d || ! meeha_dc_auto_on() ) {
		return $d;
	}
	static $names = null;
	if ( null === $names ) {
		$names = array();
		foreach ( meeha_dc_districts() as $k => $v ) {
			$names[ $v[0] ] = $k;
		}
		foreach ( array( 'চট্টগ্রাম' => 'chattogram', 'কুমিল্লা' => 'cumilla', 'বগুড়া' => 'bogura', 'যশোহর' => 'jashore', 'কক্স বাজার' => 'coxsbazar', 'চাঁপাই নবাবগঞ্জ' => 'chapainawabganj', 'রাঙামাটি' => 'rangamati', 'নেত্রকোনা' => 'netrokona', 'মৌলভী বাজার' => 'moulvibazar', 'ঝালকাঠী' => 'jhalakathi' ) as $n => $k ) {
			$names[ $n ] = $k;
		}
		uksort(
			$names,
			function ( $a, $b ) {
				return mb_strlen( $b ) - mb_strlen( $a );
			}
		);
	}
	$title = html_entity_decode( $post->post_title, ENT_QUOTES, 'UTF-8' );
	foreach ( array( $title, meeha_dc_auto_text( $post ) ) as $t ) {
		$best = '';
		$at   = PHP_INT_MAX;
		foreach ( $names as $n => $k ) {
			$p = mb_strpos( $t, $n );
			if ( false !== $p && $p < $at ) {
				$at   = $p;
				$best = $k;
			}
		}
		if ( $best ) {
			return $best;
		}
	}
	return '';
}

/* =====================================================================
   Day build
===================================================================== */

/**
 * Words of a title for "same story" checks.
 *
 * @param string $t Title.
 * @return string[]
 */
function meeha_dc_title_words( $t ) {
	$w = preg_split( '/[\s\p{P}]+/u', mb_strtolower( (string) $t ), -1, PREG_SPLIT_NO_EMPTY );
	return array_values( array_unique( array_filter( (array) $w, function ( $x ) { return mb_strlen( $x ) > 1; } ) ) );
}

/**
 * Follow-ups: a later post from the same district with mostly the same title words counts only types the earlier
 * story did not have. Counts the desk typed under a post are never trimmed.
 *
 * @param array[] $posts From meeha_dc_posts_in() (newest first).
 * @return array[]
 */
function meeha_dc_auto_dedupe( $posts ) {
	$kept = array();
	foreach ( array_reverse( $posts ) as $p ) {
		$w = meeha_dc_title_words( $p['title'] );
		foreach ( $kept as $k ) {
			if ( $k['d'] !== $p['d'] || ! empty( $p['own'] ) ) {
				continue;
			}
			$kw     = meeha_dc_title_words( $k['title'] );
			$shared = count( array_intersect( $w, $kw ) );
			$small  = max( 1, min( count( $w ), count( $kw ) ) );
			if ( $shared >= 3 && $shared / $small >= 0.6 ) {
				// A follow-up of the same story only adds what is new (e.g. the arrests after a murder).
				$p['c'] = array_diff_key( $p['c'], $k['c'] );
			}
		}
		if ( $p['c'] ) {
			$kept[] = $p;
		}
	}
	return array_reverse( $kept );
}

/**
 * Written summary of a built day.
 *
 * @param string $day Y-m-d.
 * @param array  $sum From meeha_dc_posts_sum().
 * @return string
 */
function meeha_dc_auto_summary( $day, $sum ) {
	if ( ! $sum['n'] ) {
		return '';
	}
	$labels = array();
	foreach ( meeha_dc_active( 'indicators' ) as $r ) {
		$labels[ $r['key'] ] = $r['short'];
	}
	$tot = array_intersect_key( $sum['tot'], $labels );
	arsort( $tot );
	$bits = array();
	foreach ( array_slice( $tot, 0, 6, true ) as $k => $n ) {
		$bits[] = $labels[ $k ] . ' ' . meeha_bn_digits( $n );
	}
	$by = array();
	foreach ( $sum['inc'] as $d => $vals ) {
		$by[ $d ] = array_sum( $vals );
	}
	arsort( $by );
	$names = meeha_dc_districts();
	$top   = array();
	foreach ( array_slice( $by, 0, 3, true ) as $d => $n ) {
		$top[] = $names[ $d ][0] . ' (' . meeha_bn_digits( $n ) . ')';
	}
	$s = meeha_dc_bn_date( $day ) . ' মিহা নিউজে দেশের নানা প্রান্তের ' . meeha_bn_digits( $sum['n'] ) . 'টি খবরে এই হিসাব মিলেছে';
	$s .= $bits ? ': ' . implode( ', ', $bits ) . '।' : '।';
	if ( $top ) {
		$s .= ' সবচেয়ে বেশি খবর এসেছে ' . implode( ', ', $top ) . ' থেকে।';
	}
	return $s;
}

/**
 * Build one day from Meeha's posts and the price feeds, and publish it.
 *
 * @param string $day Y-m-d (before today).
 * @return array { day, n, status }
 */
function meeha_dc_auto_build_day( $day ) {
	if ( ! meeha_dc_is_date( $day ) || $day >= meeha_dc_today() ) {
		return array( 'day' => $day, 'n' => 0, 'status' => 'skip' );
	}
	$posts = meeha_dc_auto_dedupe( meeha_dc_posts_in( $day, $day, 500 ) );
	$sum   = meeha_dc_posts_sum( $posts );
	$old   = meeha_dc_get_day( $day );
	$hist  = get_option( 'meeha_dc_eco_hist', array() );
	$eco   = isset( $hist[ $day ] ) && is_array( $hist[ $day ] ) ? $hist[ $day ] : array();
	if ( $old ) {
		$eco += (array) $old['data']['eco']; // prices typed in earlier stay where no feed value exists.
	}
	$any_post = $sum['n'] || meeha_dc_day_has_posts( $day );
	if ( ! $any_post ) {
		if ( $old && 'publish' === $old['status'] ) {
			meeha_dc_save_day( $day, $old['data'], 'draft', 0 ); // no Meeha news that day: hidden, not zero.
		}
		meeha_dc_auto_mark( $day, 0 );
		return array( 'day' => $day, 'n' => 0, 'status' => 'empty' );
	}
	$data = array(
		'inc'     => $sum['inc'],
		'unk'     => $sum['unk'],
		'notes'   => array(),
		'eco'     => $eco,
		'hl'      => array(),
		'summary' => meeha_dc_auto_summary( $day, $sum ),
		'sources' => 'মিহা নিউজে প্রকাশিত খবর (নিজে থেকে হিসাব)',
	);
	meeha_dc_save_day( $day, $data, 'publish', 0 );
	meeha_dc_auto_mark( $day, $sum['n'] );
	return array( 'day' => $day, 'n' => $sum['n'], 'status' => 'publish' );
}

/**
 * Any published news that day?
 *
 * @param string $day Y-m-d.
 * @return bool
 */
function meeha_dc_day_has_posts( $day ) {
	$q = new WP_Query(
		array(
			'post_type'      => 'post',
			'post_status'    => 'publish',
			'posts_per_page' => 1,
			'fields'         => 'ids',
			'no_found_rows'  => true,
			'date_query'     => array(
				array(
					'after'     => $day . ' 00:00:00',
					'before'    => $day . ' 23:59:59',
					'inclusive' => true,
				),
			),
		)
	);
	return (bool) $q->posts;
}

/**
 * Remember when a day was built.
 *
 * @param string $day Day.
 * @param int    $n   Posts counted.
 */
function meeha_dc_auto_mark( $day, $n ) {
	$log         = get_option( 'meeha_dc_auto_log', array() );
	$log         = is_array( $log ) ? $log : array();
	$log[ $day ] = array( time(), (int) $n );
	krsort( $log );
	update_option( 'meeha_dc_auto_log', array_slice( $log, 0, 120, true ), false );
}

/* =====================================================================
   Dirty days: a post of an earlier day was published, edited or removed
===================================================================== */

/**
 * Queue a post's day for a rebuild.
 *
 * @param int|WP_Post $post Post.
 */
function meeha_dc_auto_dirty( $post ) {
	$post = get_post( $post );
	if ( ! $post || 'post' !== $post->post_type ) {
		return;
	}
	$day = substr( (string) $post->post_date, 0, 10 );
	if ( ! meeha_dc_is_date( $day ) || $day >= meeha_dc_today() ) {
		return;
	}
	$q         = get_option( 'meeha_dc_dirty', array() );
	$q         = is_array( $q ) ? $q : array();
	$q[ $day ] = 1;
	update_option( 'meeha_dc_dirty', array_slice( $q, -60, null, true ), false );
}
add_action(
	'transition_post_status',
	function ( $new, $old, $post ) {
		if ( 'publish' === $new || 'publish' === $old ) {
			meeha_dc_auto_dirty( $post );
		}
	},
	10,
	3
);
add_action(
	'post_updated',
	function ( $id, $after, $before ) {
		if ( 'publish' === $after->post_status ) {
			meeha_dc_auto_dirty( $after );
			if ( substr( $before->post_date, 0, 10 ) !== substr( $after->post_date, 0, 10 ) ) {
				meeha_dc_auto_dirty( $before );
			}
		}
	},
	10,
	3
);
add_action(
	'updated_post_meta',
	function ( $mid, $post_id, $key ) {
		if ( MEEHA_DC_POST_META === $key || '_meeha_district' === $key ) {
			meeha_dc_auto_dirty( $post_id );
		}
	},
	10,
	3
);

/* =====================================================================
   Backfill ("আগের সবগুলো")
===================================================================== */

/**
 * Copy every saved day once (option meeha_dc_backup_rows_r51) before old days are rebuilt.
 *
 * @return bool
 */
function meeha_dc_auto_backup() {
	global $wpdb;
	if ( get_option( 'meeha_dc_backup_r51' ) ) {
		return true;
	}
	meeha_dc_maybe_install();
	$t    = meeha_dc_table();
	$rows = (array) $wpdb->get_results( "SELECT * FROM {$t} ORDER BY day ASC", ARRAY_A ); // phpcs:ignore WordPress.DB
	$has  = count( $rows );
	$b    = 'option:meeha_dc_backup_rows_r51';
	if ( $rows ) {
		update_option( 'meeha_dc_backup_rows_r51', $rows, false );
	}
	$ok = ! $rows || false !== get_option( 'meeha_dc_backup_rows_r51' );
	if ( $ok ) {
		update_option(
			'meeha_dc_backup_r51',
			array(
				'where' => $b,
				'rows'  => (int) $has,
				'at'    => current_time( 'mysql' ),
			),
			false
		);
	}
	return $ok;
}

/**
 * Start (or restart) a rebuild of a range of days.
 *
 * @param string $from Y-m-d ('' = the first saved day, else 90 days back).
 * @param string $to   Y-m-d ('' = yesterday).
 * @return array Backfill state.
 */
function meeha_dc_auto_backfill_start( $from = '', $to = '' ) {
	global $wpdb;
	$yday = meeha_dc_shift( meeha_dc_today(), -1 );
	if ( ! meeha_dc_is_date( $to ) || $to > $yday ) {
		$to = $yday;
	}
	if ( ! meeha_dc_is_date( $from ) ) {
		meeha_dc_maybe_install();
		$t    = meeha_dc_table();
		$from = substr( (string) $wpdb->get_var( "SELECT MIN(day) FROM {$t}" ), 0, 10 ); // phpcs:ignore WordPress.DB
		if ( ! meeha_dc_is_date( $from ) ) {
			$from = meeha_dc_shift( $to, -89 );
		}
	}
	$from = min( $from, $to );
	meeha_dc_auto_backup();
	$state = array(
		'from'    => $from,
		'to'      => $to,
		'next'    => $from,
		'done'    => 0,
		'total'   => meeha_dc_span( $from, $to ),
		'counted' => 0,
		'started' => current_time( 'mysql' ),
		'ended'   => '',
	);
	update_option( 'meeha_dc_backfill', $state, false );
	if ( ! wp_next_scheduled( 'meeha_dc_auto_backfill' ) ) {
		wp_schedule_single_event( time() + 30, 'meeha_dc_auto_backfill' );
	}
	return $state;
}

/**
 * Rebuild the next few days of a running backfill.
 *
 * @param int $max Days in this run.
 * @return array State.
 */
function meeha_dc_auto_backfill_step( $max = 15 ) {
	$s = get_option( 'meeha_dc_backfill', array() );
	if ( ! is_array( $s ) || empty( $s['next'] ) || '' !== $s['ended'] ) {
		return is_array( $s ) ? $s : array();
	}
	$t0 = microtime( true );
	for ( $i = 0; $i < $max && $s['next'] <= $s['to']; $i++ ) {
		$r            = meeha_dc_auto_build_day( $s['next'] );
		$s['counted'] += $r['n'];
		$s['done']++;
		$s['next'] = meeha_dc_shift( $s['next'], 1 );
		if ( microtime( true ) - $t0 > 20 ) {
			break;
		}
	}
	if ( $s['next'] > $s['to'] ) {
		$s['ended'] = current_time( 'mysql' );
	}
	update_option( 'meeha_dc_backfill', $s, false );
	if ( '' === $s['ended'] && ! wp_next_scheduled( 'meeha_dc_auto_backfill' ) ) {
		wp_schedule_single_event( time() + 60, 'meeha_dc_auto_backfill' );
	}
	return $s;
}
add_action(
	'meeha_dc_auto_backfill',
	function () {
		meeha_dc_auto_backfill_step( 25 );
	}
);

/* =====================================================================
   Cron: every hour at :05 (so the first run of a day is at 12:05 a.m.)
===================================================================== */

/** Schedule the hourly tick and run the one-time r51 migration. */
function meeha_dc_auto_schedule() {
	if ( ! wp_next_scheduled( 'meeha_dc_auto_tick' ) ) {
		$now  = new DateTime( 'now', wp_timezone() );
		$next = new DateTime( $now->format( 'Y-m-d H:05:00' ), wp_timezone() );
		if ( $next <= $now ) {
			$next->modify( '+1 hour' );
		}
		wp_schedule_event( $next->getTimestamp(), 'hourly', 'meeha_dc_auto_tick' );
	}
	if ( MEEHA_DC_AUTO_VERSION !== get_option( 'meeha_dc_auto_version' ) ) {
		update_option( 'meeha_dc_auto_version', MEEHA_DC_AUTO_VERSION, false );
		meeha_dc_auto_migrate();
	}
}
add_action( 'init', 'meeha_dc_auto_schedule', 40 );

/** r51 one-time: new preset types into a saved list, the new page texts, then rebuild all old days. */
function meeha_dc_auto_migrate() {
	$saved = get_option( 'meeha_dc_config', array() );
	if ( is_array( $saved ) && ! empty( $saved['indicators'] ) ) {
		$have = wp_list_pluck( $saved['indicators'], 'key' );
		foreach ( meeha_dc_default_indicators() as $r ) {
			if ( in_array( $r['key'], array( 'durniti', 'sohingsota' ), true ) && ! in_array( $r['key'], $have, true ) ) {
				$saved['indicators'][] = $r;
			}
		}
		$old_texts = array( 'দৈনিক দেশচিত্র', 'গতকাল সারা দেশে কী ঘটেছে — অপরাধ, দুর্ঘটনা, সাফল্য আর অর্থনীতির হিসাব, জেলা ধরে এক নজরে।', 'এই প্রতিবেদন সংবাদমাধ্যম, প্রশাসন ও গোয়েন্দা সংস্থার প্রতিবেদনের ভিত্তিতে তৈরি।' );
		foreach ( array( 'title', 'subtitle', 'disclaimer', 'method' ) as $k ) {
			if ( isset( $saved['text'][ $k ] ) && ( in_array( $saved['text'][ $k ], $old_texts, true ) || 'method' === $k && false !== mb_strpos( $saved['text'][ $k ], 'চলতি দিনের হিসাব দেখানো হয় না' ) ) ) {
				$saved['text'][ $k ] = '';
			}
		}
		$saved['auto'] = 1;
		update_option( 'meeha_dc_config', $saved, false );
		meeha_dc_config( true );
	}
	meeha_dc_auto_backfill_start();
}

/** The hourly tick: prices, yesterday (and the day before), changed days, catch-up, backfill. */
function meeha_dc_auto_tick() {
	if ( function_exists( 'set_time_limit' ) ) {
		@set_time_limit( 120 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
	}
	meeha_dc_feeds_run();
	if ( ! meeha_dc_auto_on() ) {
		return;
	}
	$today = meeha_dc_today();
	$days  = array( meeha_dc_shift( $today, -1 ) => 1 );
	if ( (int) wp_date( 'G' ) < 3 ) {
		$days[ meeha_dc_shift( $today, -2 ) ] = 1; // late posts filed just before midnight.
	}
	$log = get_option( 'meeha_dc_auto_log', array() );
	for ( $i = 2; $i <= 7; $i++ ) {
		$d = meeha_dc_shift( $today, -$i );
		if ( ! isset( $log[ $d ] ) ) {
			$days[ $d ] = 1; // catch up when the site slept through a night.
		}
	}
	$dirty = get_option( 'meeha_dc_dirty', array() );
	update_option( 'meeha_dc_dirty', array(), false );
	foreach ( array_slice( (array) $dirty, 0, 20, true ) as $d => $one ) {
		$days[ $d ] = 1;
	}
	ksort( $days );
	foreach ( array_keys( $days ) as $d ) {
		meeha_dc_auto_build_day( $d );
	}
	update_option( 'meeha_dc_auto_last', time(), false );
	meeha_dc_auto_backfill_step( 15 );
}
add_action( 'meeha_dc_auto_tick', 'meeha_dc_auto_tick' );

/* =====================================================================
   দর-দাম feeds
===================================================================== */

/**
 * Fetch a feed body.
 *
 * @param string $url URL.
 * @return string|WP_Error
 */
function meeha_dc_feed_get( $url ) {
	// 2.8.2: some government sites refuse requests without the usual browser headers (403). Send the headers a
	// browser sends, while still naming Meeha in the user agent; never pretend to be a person.
	$args = array(
		'timeout'             => 15,
		'redirection'         => 4,
		'limit_response_size' => 2 * MB_IN_BYTES,
		'user-agent'          => 'Mozilla/5.0 (compatible; MeehaNews-Deshchitro/1.1; +' . home_url( '/' ) . ')',
		'headers'             => array(
			'Accept'          => 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.9,*/*;q=0.8',
			'Accept-Language' => 'bn-BD,bn;q=0.9,en;q=0.8',
			'Cache-Control'   => 'no-cache',
		),
	);
	$res = wp_safe_remote_get( $url, $args );
	if ( is_wp_error( $res ) ) {
		return new WP_Error( 'feed', 'ফিড খোলা যায়নি: ' . $res->get_error_message() );
	}
	$code = (int) wp_remote_retrieve_response_code( $res );
	if ( $code < 200 || $code > 299 ) {
		// What the site said, so the desk can tell a firewall page from a wrong link.
		$why = trim( preg_replace( '/\s+/u', ' ', wp_strip_all_tags( preg_replace( '#<(script|style)\b[^>]*>.*?</\1>#is', ' ', (string) wp_remote_retrieve_body( $res ) ) ) ) );
		$srv = (string) wp_remote_retrieve_header( $res, 'server' );
		$msg = 'ফিড উত্তর দিয়েছে কোড ' . $code;
		if ( 403 === $code ) {
			$msg .= ' — সাইটটি আপনার সার্ভারকে ঢুকতে দিচ্ছে না (সম্ভবত সাইটের ফায়ারওয়াল বা দেশের বাইরের সার্ভার আটকানো)।';
		}
		if ( '' !== $srv ) {
			$msg .= ' সার্ভার: ' . mb_substr( $srv, 0, 40 ) . '।';
		}
		if ( '' !== $why ) {
			$msg .= ' সাইটের বার্তা: ' . mb_substr( $why, 0, 140 );
		}
		return new WP_Error( 'feed', $msg );
	}
	return (string) wp_remote_retrieve_body( $res );
}

/**
 * Plain text of a feed / page body: RSS & Atom items (title + description) in order, else the page's text.
 *
 * @param string $body Body.
 * @return string
 */
function meeha_dc_feed_text( $body ) {
	$body = preg_replace( '#<(script|style|noscript)\b[^>]*>.*?</\1>#is', ' ', $body );
	if ( preg_match_all( '#<(item|entry)\b[^>]*>(.*?)</\1>#is', $body, $m ) ) {
		$parts = array();
		foreach ( $m[2] as $item ) {
			foreach ( array( 'title', 'description', 'summary', 'content', 'content:encoded' ) as $tag ) {
				if ( preg_match( '#<' . preg_quote( $tag, '#' ) . '\b[^>]*>(.*?)</' . preg_quote( $tag, '#' ) . '>#is', $item, $mm ) ) {
					$parts[] = preg_replace( '#<!\[CDATA\[(.*?)\]\]>#s', '$1', $mm[1] );
				}
			}
		}
		$body = implode( ' । ', $parts );
	}
	$body = html_entity_decode( html_entity_decode( $body, ENT_QUOTES, 'UTF-8' ), ENT_QUOTES, 'UTF-8' );
	$body = wp_strip_all_tags( $body );
	return trim( preg_replace( '/\s+/u', ' ', meeha_en_digits( $body ) ) );
}

/**
 * A value from decoded JSON by a path such as `rates.BDT` or `$.data[0].price`.
 *
 * @param mixed  $json Decoded.
 * @param string $path Path.
 * @return float|null
 */
function meeha_dc_json_path( $json, $path ) {
	$path = preg_replace( '/^\$\.?/', '', trim( $path ) );
	$cur  = $json;
	foreach ( preg_split( '/\.|\[|\]/', $path, -1, PREG_SPLIT_NO_EMPTY ) as $seg ) {
		if ( is_array( $cur ) && array_key_exists( $seg, $cur ) ) {
			$cur = $cur[ $seg ];
		} elseif ( is_array( $cur ) && preg_match( '/^([^=]+)=(.+)$/', $seg, $kv ) ) {
			// 2.8.3: the list item whose field has this value — `series[key=gold_22k].value`.
			$hit = null;
			foreach ( $cur as $item ) {
				if ( is_array( $item ) && isset( $item[ $kv[1] ] ) && (string) $item[ $kv[1] ] === trim( $kv[2], '\'" ' ) ) {
					$hit = $item;
					break;
				}
			}
			if ( null === $hit ) {
				return null;
			}
			$cur = $hit;
		} elseif ( is_array( $cur ) && ctype_digit( $seg ) && array_key_exists( (int) $seg, $cur ) ) {
			$cur = $cur[ (int) $seg ];
		} else {
			return null;
		}
	}
	if ( is_string( $cur ) ) {
		$cur = str_replace( array( ',', ' ' ), '', meeha_en_digits( $cur ) );
	}
	return is_numeric( $cur ) ? (float) $cur : null;
}

/**
 * Pick the price out of a body.
 *
 * Pick rules:
 *  - JSON: a path (`rates.BDT`, `data[0].close`, `series[key=gold_22k].value`), two paths divided / multiplied
 *    (`rates.BDT / rates.EUR`), or the middle of two (`avg(a, b)`).
 *  - Text, RSS, web page: the word the price follows (`২২ ক্যারেট`); `#2` after it takes the 2nd number.
 *  - Empty: the first number in the feed.
 *
 * @param string $body Body.
 * @param string $pick Pick.
 * @return array { ok, value?, err?, near? }
 */
function meeha_dc_feed_pick( $body, $pick ) {
	$pick = trim( (string) $pick );
	$trim = ltrim( $body );
	if ( '' !== $trim && ( '{' === $trim[0] || '[' === $trim[0] ) ) {
		$json = json_decode( $trim, true );
		if ( null !== $json ) {
			if ( '' === $pick ) {
				return array( 'ok' => false, 'err' => 'JSON ফিডে "কোথা থেকে নেবে" ঘরে পথ দিন, যেমন rates.BDT' );
			}
			if ( preg_match( '/^avg\s*\((.+),(.+)\)$/i', $pick, $m ) ) {
				// 2.8.3: the middle of a low–high pair, e.g. avg(series[key=tcb_rice_coarse_min].value, series[key=tcb_rice_coarse_max].value).
				$a = meeha_dc_json_path( $json, $m[1] );
				$b = meeha_dc_json_path( $json, $m[2] );
				if ( null === $a || null === $b ) {
					return array( 'ok' => false, 'err' => 'JSON-এ পথটি পাওয়া যায়নি: ' . $pick );
				}
				return array( 'ok' => true, 'value' => ( $a + $b ) / 2, 'near' => $pick );
			}
			if ( preg_match( '#^(.+?)\s*([/*])\s*(.+)$#', $pick, $m ) ) {
				$a = meeha_dc_json_path( $json, $m[1] );
				$b = meeha_dc_json_path( $json, $m[3] );
				if ( null === $a || null === $b || ( '/' === $m[2] && 0.0 === $b ) ) {
					return array( 'ok' => false, 'err' => 'JSON-এ পথটি পাওয়া যায়নি: ' . $pick );
				}
				return array( 'ok' => true, 'value' => '/' === $m[2] ? $a / $b : $a * $b, 'near' => $pick );
			}
			$v = meeha_dc_json_path( $json, $pick );
			return null === $v ? array( 'ok' => false, 'err' => 'JSON-এ পথটি পাওয়া যায়নি: ' . $pick ) : array( 'ok' => true, 'value' => $v, 'near' => $pick );
		}
	}
	$text = meeha_dc_feed_text( $body );
	$nth  = 1;
	if ( preg_match( '/^(.*?)\s*#\s*([0-9]+)$/u', meeha_en_digits( $pick ), $m ) ) {
		$pick = trim( $m[1] );
		$nth  = max( 1, min( 9, (int) $m[2] ) );
	}
	$from = 0;
	if ( '' !== $pick ) {
		$p = mb_stripos( $text, meeha_en_digits( $pick ) );
		if ( false === $p ) {
			return array( 'ok' => false, 'err' => 'ফিডে "' . $pick . '" লেখাটি পাওয়া যায়নি।' );
		}
		$from = $p + mb_strlen( meeha_en_digits( $pick ) );
	}
	$rest = mb_substr( $text, $from, 400 );
	if ( ! preg_match_all( '/(?<![0-9.])([0-9]{1,3}(?:,[0-9]{2,3})+|[0-9]+)(\.[0-9]+)?/u', $rest, $mm, PREG_SET_ORDER ) || count( $mm ) < $nth ) {
		return array( 'ok' => false, 'err' => 'লেখাটির পরে কোনো সংখ্যা পাওয়া যায়নি।' );
	}
	$num = str_replace( ',', '', $mm[ $nth - 1 ][1] ) . ( isset( $mm[ $nth - 1 ][2] ) ? $mm[ $nth - 1 ][2] : '' );
	return array(
		'ok'    => true,
		'value' => (float) $num,
		'near'  => mb_substr( $text, max( 0, $from - mb_strlen( $pick ) ), 90 ),
	);
}

/**
 * Read every economy feed once; store the live values and the day's history.
 *
 * @return array key => { v, at, err }
 */
function meeha_dc_feeds_run() {
	$rows = array_filter(
		meeha_dc_active( 'economy' ),
		function ( $r ) {
			return ! empty( $r['feed'] );
		}
	);
	$live = get_option( 'meeha_dc_eco_live', array() );
	$live = is_array( $live ) ? $live : array();
	if ( ! $rows ) {
		return $live;
	}
	$hist   = get_option( 'meeha_dc_eco_hist', array() );
	$hist   = is_array( $hist ) ? $hist : array();
	$today  = meeha_dc_today();
	$bodies = array();
	foreach ( $rows as $r ) {
		$k = $r['key'];
		if ( ! isset( $bodies[ $r['feed'] ] ) ) {
			$bodies[ $r['feed'] ] = meeha_dc_feed_get( $r['feed'] );
		}
		$body = $bodies[ $r['feed'] ];
		$prev = isset( $live[ $k ]['v'] ) ? (float) $live[ $k ]['v'] : null;
		$cell = array(
			'v'   => $prev,
			'at'  => isset( $live[ $k ]['at'] ) ? $live[ $k ]['at'] : 0,
			'try' => time(),
			'err' => '',
		);
		if ( is_wp_error( $body ) ) {
			$cell['err'] = $body->get_error_message();
		} else {
			$got = meeha_dc_feed_pick( $body, $r['pick'] );
			if ( ! $got['ok'] ) {
				$cell['err'] = $got['err'];
			} elseif ( $got['value'] <= 0 ) {
				$cell['err'] = 'শূন্য বা ঋণাত্মক মান, নেওয়া হয়নি।';
			} elseif ( null !== $prev && $prev > 0 && abs( $got['value'] - $prev ) / $prev > 0.5 && ( ! isset( $live[ $k ]['sus'] ) || abs( $live[ $k ]['sus'][0] - $got['value'] ) > 0.0001 || $live[ $k ]['sus'][1] < 2 ) ) {
				// A jump of more than half is held back until three reads in a row agree.
				$n           = isset( $live[ $k ]['sus'] ) && abs( $live[ $k ]['sus'][0] - $got['value'] ) < 0.0001 ? $live[ $k ]['sus'][1] + 1 : 1;
				$cell['sus'] = array( $got['value'], $n );
				$cell['err'] = 'আগের মানের চেয়ে অনেক আলাদা (' . $got['value'] . '), পরপর তিনবার একই এলে নেওয়া হবে।';
			} else {
				$cell['v']             = round( (float) $got['value'], 4 );
				$cell['at']            = time();
				$hist[ $today ][ $k ] = $cell['v'];
			}
		}
		$live[ $k ] = $cell;
	}
	krsort( $hist );
	update_option( 'meeha_dc_eco_hist', array_slice( $hist, 0, 120, true ), false );
	update_option( 'meeha_dc_eco_live', $live, false );
	return $live;
}

/* =====================================================================
   Status for the publisher app / wp-admin
===================================================================== */

/**
 * Everything the automatic-desk screen shows.
 *
 * @return array
 */
function meeha_dc_auto_status() {
	$c    = meeha_dc_config();
	$log  = get_option( 'meeha_dc_auto_log', array() );
	$live = get_option( 'meeha_dc_eco_live', array() );
	$yday = meeha_dc_shift( meeha_dc_today(), -1 );
	$prev = meeha_dc_posts_day( meeha_dc_today() );
	$days = array();
	foreach ( array_slice( (array) $log, 0, 14, true ) as $d => $v ) {
		$days[] = array(
			'day'   => $d,
			'label' => meeha_dc_bn_date( $d ),
			'at'    => wp_date( 'j M, g:i a', (int) $v[0] ),
			'n'     => (int) $v[1],
		);
	}
	$eco = array();
	foreach ( $c['economy'] as $r ) {
		$l     = isset( $live[ $r['key'] ] ) ? $live[ $r['key'] ] : array();
		$eco[] = $r + array(
			'live'    => isset( $l['v'] ) ? $l['v'] : null,
			'liveAt'  => ! empty( $l['at'] ) ? wp_date( 'j M, g:i a', (int) $l['at'] ) : '',
			'liveErr' => isset( $l['err'] ) ? $l['err'] : '',
		);
	}
	$next = wp_next_scheduled( 'meeha_dc_auto_tick' );
	$bf   = get_option( 'meeha_dc_backfill', array() );
	return array(
		'available'  => true,
		'auto'       => (int) $c['auto'],
		'live'       => (int) $c['live'],
		'pageUrl'    => meeha_dc_page_url(),
		'yesterday'  => $yday,
		'last'       => get_option( 'meeha_dc_auto_last' ) ? wp_date( 'j M, g:i a', (int) get_option( 'meeha_dc_auto_last' ) ) : '',
		'next'       => $next ? wp_date( 'j M, g:i a', $next ) : '',
		'days'       => $days,
		'todayCount' => (int) $prev['n'],
		'todayTot'   => $prev['tot'],
		'backfill'   => is_array( $bf ) && $bf ? $bf : null,
		'backup'     => get_option( 'meeha_dc_backup_r51' ) ? get_option( 'meeha_dc_backup_r51' ) : null,
		'indicators' => $c['indicators'],
		'economy'    => $eco,
		'icons'      => meeha_dc_icons(),
		'tones'      => meeha_dc_tones(),
		'groups'     => meeha_dc_economy_groups(),
	);
}

/**
 * Save types / feeds / switches from the app (whole lists; fields left out keep their saved values).
 *
 * @param array $in { indicators?, economy?, auto?, live? }.
 * @return array Status.
 */
function meeha_dc_auto_save_config( $in ) {
	$c   = meeha_dc_config( true );
	$raw = array(
		'indicators' => isset( $in['indicators'] ) && is_array( $in['indicators'] ) ? array_values( $in['indicators'] ) : $c['indicators'],
		'economy'    => isset( $in['economy'] ) && is_array( $in['economy'] ) ? array_values( $in['economy'] ) : $c['economy'],
		'text'       => $c['text'],
		'page_id'    => $c['page_id'],
		'live'       => isset( $in['live'] ) ? (int) $in['live'] : $c['live'],
		'auto'       => isset( $in['auto'] ) ? (int) $in['auto'] : $c['auto'],
	);
	$labels = array();
	foreach ( $raw['indicators'] as $i => $r ) {
		$lab = isset( $r['label'] ) ? trim( (string) $r['label'] ) : '';
		if ( empty( $r['key'] ) && isset( $labels[ $lab ] ) ) {
			unset( $raw['indicators'][ $i ] ); // the same new type sent twice.
			continue;
		}
		$labels[ $lab ] = 1;
		if ( empty( $r['key'] ) && '' !== $lab ) {
			$raw['indicators'][ $i ]['key'] = meeha_dc_new_key( $r['label'], wp_list_pluck( $raw['indicators'], 'key' ) );
		}
	}
	$old_kw = wp_list_pluck( $c['indicators'], 'kw', 'key' );
	update_option( 'meeha_dc_config', meeha_dc_sanitize_config( $raw ), false );
	$c = meeha_dc_config( true );
	meeha_dc_cache_bump();
	meeha_dc_posts_bump();
	if ( wp_list_pluck( $c['indicators'], 'kw', 'key' ) !== $old_kw ) {
		update_option( 'meeha_dc_kw_changed', time(), false ); // the app offers "আগের দিনগুলোও নতুন শব্দে হিসাব করুন".
	}
	return meeha_dc_auto_status();
}

/**
 * A key for a new type ("নিখোঁজ" → t_1a2b3c, stable and English).
 *
 * @param string   $label Label.
 * @param string[] $taken Keys in use.
 * @return string
 */
function meeha_dc_new_key( $label, $taken ) {
	$base = sanitize_key( remove_accents( $label ) );
	if ( ! $base || ! preg_match( '/^[a-z]/', $base ) ) {
		$base = 't_' . substr( md5( $label ), 0, 6 );
	}
	$key = substr( $base, 0, 20 );
	$n   = 2;
	while ( in_array( $key, (array) $taken, true ) ) {
		$key = substr( $base, 0, 18 ) . $n++;
	}
	return $key;
}
