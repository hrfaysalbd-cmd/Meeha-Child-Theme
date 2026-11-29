<?php
/**
 * দেশচিত্র wp-admin: "দেশচিত্র" menu → স্বয়ংক্রিয় হিসাব (r51 status page; the old hand-typed sheet is gone)
 * and সূচক ও সেটিংস (indicators, economy items, page texts, the page itself).
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

/** Menu. */
function meeha_dc_admin_menu() {
	$hook = add_menu_page( 'দেশচিত্র — স্বয়ংক্রিয় হিসাব', 'দেশচিত্র', 'edit_others_posts', 'meeha-deshchitro', 'meeha_dc_admin_auto_page', 'dashicons-chart-area', 27 );
	add_submenu_page( 'meeha-deshchitro', 'দেশচিত্র — স্বয়ংক্রিয় হিসাব', 'স্বয়ংক্রিয় হিসাব', 'edit_others_posts', 'meeha-deshchitro', 'meeha_dc_admin_auto_page' );
	$set = add_submenu_page( 'meeha-deshchitro', 'দেশচিত্র — সূচক ও সেটিংস', 'সূচক ও সেটিংস', 'edit_others_posts', 'meeha-deshchitro-settings', 'meeha_dc_admin_settings_page' );
	add_action( 'admin_print_styles-' . $hook, 'meeha_dc_admin_settings_assets' );
	add_action( 'admin_print_styles-' . $set, 'meeha_dc_admin_settings_assets' );
}
add_action( 'admin_menu', 'meeha_dc_admin_menu' );

/** Input sheet assets. */
function meeha_dc_admin_assets() {
	wp_enqueue_style( 'meeha-dc-admin', MEEHA_URI . '/assets/css/deshchitro-admin.css', array(), meeha_dc_asset_ver( 'assets/css/deshchitro-admin.css' ) );
	wp_enqueue_script( 'meeha-dc-icons', MEEHA_URI . '/assets/js/deshchitro-icons.js', array(), meeha_dc_asset_ver( 'assets/js/deshchitro-icons.js' ), true );
	wp_enqueue_script( 'meeha-dc-admin', MEEHA_URI . '/assets/js/deshchitro-admin.js', array( 'meeha-dc-icons' ), meeha_dc_asset_ver( 'assets/js/deshchitro-admin.js' ), true );
	wp_localize_script(
		'meeha-dc-admin',
		'MeehaDC',
		array(
			'rest'  => esc_url_raw( rest_url( 'meeha/v1/deshchitro/sheet' ) ),
			'nonce' => wp_create_nonce( 'wp_rest' ),
		)
	);
}

/** Settings screen assets (only the shared admin CSS). */
function meeha_dc_admin_settings_assets() {
	wp_enqueue_style( 'meeha-dc-admin', MEEHA_URI . '/assets/css/deshchitro-admin.css', array(), meeha_dc_asset_ver( 'assets/css/deshchitro-admin.css' ) );
}

/**
 * Asset version.
 *
 * @param string $rel Relative path.
 * @return string
 */
function meeha_dc_asset_ver( $rel ) {
	$p = MEEHA_DIR . '/' . $rel;
	return MEEHA_VERSION . ( is_readable( $p ) ? '.' . filemtime( $p ) : '' );
}

/** Input sheet page (the JS app mounts into #meeha-dc-admin). */
function meeha_dc_admin_sheet_page() {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$day = isset( $_GET['date'] ) && meeha_dc_is_date( sanitize_text_field( wp_unslash( $_GET['date'] ) ) ) ? sanitize_text_field( wp_unslash( $_GET['date'] ) ) : meeha_dc_shift( meeha_dc_today(), -1 );
	?>
	<div class="wrap dca-wrap">
		<h1 class="dca-h1">দেশচিত্র — দৈনিক হিসাব</h1>
		<p class="dca-lede">প্রতিদিন রাত ১২টার পর আগের দিনের হিসাব দিন। দিনের মধ্যেই খসড়া রাখতে পারেন; "প্রকাশ" দিলে দিন শেষ হওয়ামাত্র (রাত ১২টায়) পাঠক দেখবেন। চলতি দিনের হিসাব পাঠক কখনো দেখেন না।</p>
		<div id="meeha-dc-admin" data-date="<?php echo esc_attr( $day ); ?>"><p class="dca-loading">লোড হচ্ছে…</p></div>
		<noscript><p>এই পাতার জন্য জাভাস্ক্রিপ্ট চালু রাখুন।</p></noscript>
	</div>
	<?php
}

/** r51 — the automatic desk: status, rebuild buttons, price feeds (no hand-typed sheet any more). */
function meeha_dc_admin_auto_page() {
	$st = meeha_dc_auto_status();
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$msg  = isset( $_GET['dc_msg'] ) ? sanitize_key( $_GET['dc_msg'] ) : '';
	$msgs = array(
		'yday'  => 'গতকালের হিসাব আবার তৈরি হয়েছে।',
		'all'   => 'আগের সব দিনের হিসাব আবার তৈরি শুরু হয়েছে; কয়েক মিনিটে পেছনে নিজে শেষ হবে।',
		'feeds' => 'দর-দাম ফিড এইমাত্র পড়া হয়েছে।',
	);
	$bf = $st['backfill'];
	?>
	<div class="wrap dca-wrap">
		<h1 class="dca-h1">দেশচিত্র — মিহার চোখে, নিজে থেকে</h1>
		<?php if ( isset( $msgs[ $msg ] ) ) : ?>
			<div class="notice notice-success is-dismissible"><p><?php echo esc_html( $msgs[ $msg ] ); ?></p></div>
		<?php endif; ?>
		<p class="dca-lede">হাতে হিসাব লেখা আর লাগে না। প্রতিদিন রাত ১২টার পর আগের দিনের মিহা নিউজের সব খবর পড়ে জেলা ধরে হিসাব, সারাংশ আর ছবিসহ খবরের তালিকা নিজে তৈরি ও প্রকাশ হয়। কোনো খবরের নিচে ডেস্ক নিজে সংখ্যা দিলে সেটাই নেওয়া হয়।</p>
		<div class="dca-card">
			<h2>অবস্থা</h2>
			<p>স্বয়ংক্রিয় হিসাব: <strong><?php echo $st['auto'] ? 'চালু' : 'বন্ধ'; ?></strong> · শেষবার চলেছে: <?php echo esc_html( $st['last'] ? $st['last'] : 'এখনো না' ); ?> · পরের বার: <?php echo esc_html( $st['next'] ); ?></p>
			<p>আজ এখন পর্যন্ত হিসাবে এসেছে <?php echo esc_html( meeha_bn_digits( $st['todayCount'] ) ); ?>টি খবর (লাইভ অংশে দেখায়; পুরো দিনের হিসাব রাত ১২টার পর)।</p>
			<?php if ( $bf ) : ?>
				<p>আগের দিনগুলো: <?php echo esc_html( meeha_dc_bn_date( $bf['from'] ) . ' থেকে ' . meeha_dc_bn_date( $bf['to'] ) ); ?> — <?php echo esc_html( meeha_bn_digits( $bf['done'] ) . '/' . meeha_bn_digits( $bf['total'] ) ); ?> দিন <?php echo $bf['ended'] ? 'শেষ' : 'চলছে…'; ?></p>
			<?php endif; ?>
			<?php if ( $st['backup'] ) : ?>
				<p class="description">আগের হাতে-লেখা হিসাবের কপি রাখা আছে (<?php echo esc_html( $st['backup']['where'] ); ?>, <?php echo esc_html( meeha_bn_digits( $st['backup']['rows'] ) ); ?> দিন)।</p>
			<?php endif; ?>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="meeha_dc_auto">
				<?php wp_nonce_field( 'meeha_dc_auto' ); ?>
				<button class="button button-primary" name="do" value="yday">গতকাল আবার তৈরি করুন</button>
				<button class="button" name="do" value="all">আগের সব দিন আবার তৈরি করুন</button>
				<button class="button" name="do" value="feeds">দর-দাম ফিড এখনই পড়ুন</button>
				<?php if ( $st['pageUrl'] ) : ?>&nbsp; <a href="<?php echo esc_url( $st['pageUrl'] ); ?>" target="_blank" rel="noopener">পাতা দেখুন ↗</a><?php endif; ?>
			</form>
		</div>
		<div class="dca-card">
			<h2>শেষ কয়েক দিন</h2>
			<table class="widefat striped"><thead><tr><th>দিন</th><th>হিসাবে আসা খবর</th><th>তৈরি হয়েছে</th></tr></thead><tbody>
			<?php foreach ( $st['days'] as $d ) : ?>
				<tr><td><?php echo esc_html( $d['label'] ); ?></td><td><?php echo esc_html( meeha_bn_digits( $d['n'] ) ); ?></td><td><?php echo esc_html( $d['at'] ); ?></td></tr>
			<?php endforeach; ?>
			</tbody></table>
		</div>
		<div class="dca-card">
			<h2>দর-দাম ফিড</h2>
			<table class="widefat striped"><thead><tr><th>নাম</th><th>সর্বশেষ মান</th><th>কখন</th><th>সমস্যা</th></tr></thead><tbody>
			<?php foreach ( $st['economy'] as $e ) : if ( empty( $e['feed'] ) ) { continue; } ?>
				<tr><td><?php echo esc_html( $e['label'] ); ?></td><td><?php echo null === $e['live'] ? '—' : esc_html( $e['live'] ); ?></td><td><?php echo esc_html( $e['liveAt'] ); ?></td><td><?php echo esc_html( $e['liveErr'] ); ?></td></tr>
			<?php endforeach; ?>
			</tbody></table>
			<p class="description">ফিডের লিংক ও "কোথা থেকে নেবে" দিন "সূচক ও সেটিংস" পাতায় বা পাবলিশার অ্যাপের দেশচিত্র পাতায় (সেখানে সেটাপ গাইড ও "পরীক্ষা করুন" বোতাম আছে)।</p>
		</div>
	</div>
	<?php
}

/** Buttons of the automatic desk (admin-post). */
function meeha_dc_admin_auto_action() {
	if ( ! meeha_dc_can_edit() ) {
		wp_die( 'অনুমতি নেই।', 403 );
	}
	check_admin_referer( 'meeha_dc_auto' );
	$do = isset( $_POST['do'] ) ? sanitize_key( $_POST['do'] ) : '';
	if ( 'yday' === $do ) {
		meeha_dc_auto_build_day( meeha_dc_shift( meeha_dc_today(), -1 ) );
	} elseif ( 'all' === $do ) {
		meeha_dc_auto_backfill_start();
		meeha_dc_auto_backfill_step( 10 );
	} elseif ( 'feeds' === $do ) {
		meeha_dc_feeds_run();
	}
	wp_safe_redirect( admin_url( 'admin.php?page=meeha-deshchitro&dc_msg=' . $do ) );
	exit;
}
add_action( 'admin_post_meeha_dc_auto', 'meeha_dc_admin_auto_action' );

/** Save settings (admin-post). */
function meeha_dc_admin_save_settings() {
	if ( ! meeha_dc_can_edit() ) {
		wp_die( 'অনুমতি নেই।', 403 );
	}
	check_admin_referer( 'meeha_dc_settings' );
	// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- sanitised field by field below.
	$raw = isset( $_POST['dc'] ) ? wp_unslash( $_POST['dc'] ) : array();
	$raw = is_array( $raw ) ? $raw : array();
	foreach ( array( 'indicators', 'economy' ) as $k ) {
		$raw[ $k ] = isset( $raw[ $k ] ) && is_array( $raw[ $k ] ) ? array_values( $raw[ $k ] ) : array();
		usort(
			$raw[ $k ],
			function ( $x, $y ) {
				return (int) ( isset( $x['order'] ) ? $x['order'] : 0 ) - (int) ( isset( $y['order'] ) ? $y['order'] : 0 );
			}
		);
	}
	$msg = 'saved';
	if ( ! empty( $_POST['dc_create_page'] ) ) {
		$id = wp_insert_post(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_title'   => 'দৈনিক দেশচিত্র',
				'post_name'    => 'deshchitro',
				'post_content' => '<!-- wp:shortcode -->[meeha_deshchitro]<!-- /wp:shortcode -->',
			),
			true
		);
		if ( ! is_wp_error( $id ) ) {
			update_post_meta( $id, '_meeha_hide_title', 1 );
			update_post_meta( $id, '_wp_page_template', 'page-full.php' );
			$raw['page_id'] = $id;
			$msg            = 'page';
		}
	}
	if ( ! empty( $_POST['dc_reset'] ) ) {
		$keep            = meeha_dc_config();
		$raw             = array(
			'indicators' => meeha_dc_default_indicators(),
			'economy'    => meeha_dc_default_economy(),
			'text'       => array(),
			'page_id'    => $keep['page_id'],
			'live'       => 1,
			'auto'       => 1,
		);
		$msg             = 'reset';
	}
	if ( ! isset( $raw['auto'] ) ) {
		$raw['auto'] = 0; // an unticked box sends nothing.
	}
	update_option( 'meeha_dc_config', meeha_dc_sanitize_config( $raw ), false );
	meeha_dc_config( true );
	meeha_dc_cache_bump();
	meeha_dc_posts_bump();
	wp_safe_redirect( admin_url( 'admin.php?page=meeha-deshchitro-settings&dc_msg=' . $msg ) );
	exit;
}
add_action( 'admin_post_meeha_dc_settings', 'meeha_dc_admin_save_settings' );

/** Settings page. */
function meeha_dc_admin_settings_page() {
	$c     = meeha_dc_config();
	$icons = meeha_dc_icons();
	$tones = meeha_dc_tones();
	$grps  = meeha_dc_economy_groups();
	$url   = meeha_dc_page_url();
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$msg = isset( $_GET['dc_msg'] ) ? sanitize_key( $_GET['dc_msg'] ) : '';
	$msgs = array(
		'saved' => 'সংরক্ষণ হয়েছে।',
		'page'  => 'পাতা তৈরি হয়েছে এবং যুক্ত করা হয়েছে।',
		'reset' => 'সূচক ও লেখা আগের (ডিফল্ট) অবস্থায় ফিরেছে।',
	);
	?>
	<div class="wrap dca-wrap">
		<h1 class="dca-h1">দেশচিত্র — সূচক ও সেটিংস</h1>
		<?php if ( isset( $msgs[ $msg ] ) ) : ?>
			<div class="notice notice-success is-dismissible"><p><?php echo esc_html( $msgs[ $msg ] ); ?></p></div>
		<?php endif; ?>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="dca-settings">
			<input type="hidden" name="action" value="meeha_dc_settings">
			<?php wp_nonce_field( 'meeha_dc_settings' ); ?>

			<div class="dca-card">
				<h2>পাতা</h2>
				<p>যেকোনো পাতায় শর্টকোড <code>[meeha_deshchitro]</code> বসালেই পুরো দেশচিত্র দেখাবে। টেমপ্লেট "পাতা — পূর্ণ প্রস্থ" আর "শিরোনাম লুকান" দিলে সবচেয়ে ভালো দেখায়।</p>
				<p>
					<label>পাতার আইডি <input type="number" min="0" name="dc[page_id]" value="<?php echo esc_attr( $c['page_id'] ); ?>" class="small-text"></label>
					<?php if ( $url ) : ?>
						&nbsp; <a href="<?php echo esc_url( $url ); ?>" target="_blank" rel="noopener">পাতা দেখুন ↗</a>
					<?php else : ?>
						&nbsp; <button type="submit" name="dc_create_page" value="1" class="button">"দৈনিক দেশচিত্র" পাতা নিজে তৈরি করুন</button>
					<?php endif; ?>
				</p>
			</div>

			<div class="dca-card">
				<h2>স্বয়ংক্রিয় ও লাইভ</h2>
				<p><label><input type="checkbox" name="dc[auto]" value="1" <?php checked( ! empty( $c['auto'] ) ); ?>> প্রতিদিন রাত ১২টার পর মিহা নিউজের খবর থেকে নিজে হিসাব তৈরি ও প্রকাশ করুন</label></p>
				<p><label><input type="checkbox" name="dc[live]" value="1" <?php checked( ! empty( $c['live'] ) ); ?>> পাতার ওপরে "আজ সরাসরি" লাইভ অংশ দেখান</label></p>
				<p class="description">লাইভ অংশে শুধু আজ মিহা নিউজে প্রকাশিত খবরের "দেশচিত্র" ঘরের সংখ্যা যোগ হয়ে দেখায়, প্রতি মিনিটে নিজে হালনাগাদ হয়। ডেস্কের রাত ১২টার হিসাব আগের মতোই আলাদা থাকে।</p>
			</div>

			<div class="dca-card">
				<h2>লেখা</h2>
				<?php
				$labels = array(
					'title'      => 'শিরোনাম',
					'kicker'     => 'ওপরের ছোট লেখা',
					'subtitle'   => 'উপশিরোনাম',
					'disclaimer' => 'নিচের ঘোষণা (দায় স্বীকার)',
					'method'     => 'পদ্ধতির নোট',
				);
				foreach ( $labels as $k => $label ) :
					?>
					<p class="dca-field"><label><strong><?php echo esc_html( $label ); ?></strong><br>
						<textarea name="dc[text][<?php echo esc_attr( $k ); ?>]" rows="<?php echo in_array( $k, array( 'title', 'kicker' ), true ) ? 1 : 2; ?>" class="large-text" placeholder="<?php echo esc_attr( meeha_dc_text_defaults()[ $k ] ); ?>"><?php echo esc_textarea( $c['text'][ $k ] === meeha_dc_text_defaults()[ $k ] ? '' : $c['text'][ $k ] ); ?></textarea></label></p>
				<?php endforeach; ?>
				<p class="description">খালি রাখলে ধূসর লেখাটিই (ডিফল্ট) দেখাবে।</p>
			</div>

			<div class="dca-card">
				<h2>ঘটনার সূচক (জেলা ধরে)</h2>
				<p class="description">সর্বোচ্চ ৪০টি। "শব্দ" ঘরে সেই ধরনের খবর চেনার শব্দ দিন, | বা কমা দিয়ে আলাদা করে (যেমন দুর্নীতি|ঘুষ|আত্মসাৎ)। "কী" একবার ঠিক করার পর বদলাবেন না — পুরোনো দিনের হিসাব এই কী দিয়েই রাখা। কোনো সূচক বাদ দিতে চাইলে মুছবেন না, "চালু" টিক তুলে দিন।</p>
				<table class="widefat dca-cfg">
					<thead><tr><th>ক্রম</th><th>চালু</th><th>কী (ইংরেজি)</th><th>পুরো নাম</th><th>ছোট নাম</th><th>চিহ্ন</th><th>রং/ধরন</th><th>শব্দ (খবর চেনার)</th></tr></thead>
					<tbody>
					<?php
					$rows = $c['indicators'];
					for ( $i = 0; $i < 3; $i++ ) {
						$rows[] = array( 'key' => '', 'label' => '', 'short' => '', 'icon' => 'alert', 'tone' => 'bad', 'kw' => '', 'on' => 1 );
					}
					foreach ( $rows as $i => $r ) :
						$n = 'dc[indicators][' . $i . ']';
						?>
						<tr>
							<td><input type="number" name="<?php echo esc_attr( $n ); ?>[order]" value="<?php echo esc_attr( $i + 1 ); ?>" class="small-text"></td>
							<td><input type="checkbox" name="<?php echo esc_attr( $n ); ?>[on]" value="1" <?php checked( ! empty( $r['on'] ) ); ?>></td>
							<td><input type="text" name="<?php echo esc_attr( $n ); ?>[key]" value="<?php echo esc_attr( $r['key'] ); ?>" <?php echo $r['key'] ? 'readonly' : 'placeholder="নতুন: যেমন nikhoj"'; ?> class="regular-text code" style="width:9em"></td>
							<td><input type="text" name="<?php echo esc_attr( $n ); ?>[label]" value="<?php echo esc_attr( $r['label'] ); ?>" class="regular-text"></td>
							<td><input type="text" name="<?php echo esc_attr( $n ); ?>[short]" value="<?php echo esc_attr( $r['short'] ); ?>" style="width:9em"></td>
							<td><select name="<?php echo esc_attr( $n ); ?>[icon]"><?php foreach ( $icons as $k => $l ) : ?><option value="<?php echo esc_attr( $k ); ?>" <?php selected( $r['icon'], $k ); ?>><?php echo esc_html( $l ); ?></option><?php endforeach; ?></select></td>
							<td><select name="<?php echo esc_attr( $n ); ?>[tone]"><?php foreach ( $tones as $k => $l ) : ?><option value="<?php echo esc_attr( $k ); ?>" <?php selected( $r['tone'], $k ); ?>><?php echo esc_html( $l ); ?></option><?php endforeach; ?></select></td>
							<td><textarea name="<?php echo esc_attr( $n ); ?>[kw]" rows="2" style="width:16em"><?php echo esc_textarea( isset( $r['kw'] ) ? $r['kw'] : '' ); ?></textarea></td>
						</tr>
					<?php endforeach; ?>
					</tbody>
				</table>
				<p class="description">ম্যাপে "সব নেতিবাচক ঘটনা" স্তরে লাল ও হলুদ ধরনের সূচকগুলো যোগ হয়। নীল (যেমন গ্রেপ্তার) ও সবুজ (সাফল্য) আলাদা দেখায়।</p>
			</div>

			<div class="dca-card">
				<h2>অর্থনীতির সূচক (জাতীয়)</h2>
				<table class="widefat dca-cfg">
					<thead><tr><th>ক্রম</th><th>চালু</th><th>কী</th><th>নাম</th><th>দল</th><th>একক</th><th>দশমিক</th><th>বাড়লে</th><th>কোড</th><th>ফিড লিংক</th><th>কোথা থেকে নেবে</th></tr></thead>
					<tbody>
					<?php
					$rows = $c['economy'];
					for ( $i = 0; $i < 3; $i++ ) {
						$rows[] = array( 'key' => '', 'label' => '', 'group' => 'market', 'unit' => '৳', 'dec' => 0, 'good' => '', 'code' => '', 'feed' => '', 'pick' => '', 'on' => 1 );
					}
					foreach ( $rows as $i => $r ) :
						$n = 'dc[economy][' . $i . ']';
						?>
						<tr>
							<td><input type="number" name="<?php echo esc_attr( $n ); ?>[order]" value="<?php echo esc_attr( $i + 1 ); ?>" class="small-text"></td>
							<td><input type="checkbox" name="<?php echo esc_attr( $n ); ?>[on]" value="1" <?php checked( ! empty( $r['on'] ) ); ?>></td>
							<td><input type="text" name="<?php echo esc_attr( $n ); ?>[key]" value="<?php echo esc_attr( $r['key'] ); ?>" <?php echo $r['key'] ? 'readonly' : 'placeholder="যেমন sugar"'; ?> class="code" style="width:7em"></td>
							<td><input type="text" name="<?php echo esc_attr( $n ); ?>[label]" value="<?php echo esc_attr( $r['label'] ); ?>" class="regular-text"></td>
							<td><select name="<?php echo esc_attr( $n ); ?>[group]"><?php foreach ( $grps as $k => $l ) : ?><option value="<?php echo esc_attr( $k ); ?>" <?php selected( $r['group'], $k ); ?>><?php echo esc_html( $l ); ?></option><?php endforeach; ?></select></td>
							<td><input type="text" name="<?php echo esc_attr( $n ); ?>[unit]" value="<?php echo esc_attr( $r['unit'] ); ?>" style="width:6em"></td>
							<td><input type="number" min="0" max="4" name="<?php echo esc_attr( $n ); ?>[dec]" value="<?php echo esc_attr( $r['dec'] ); ?>" class="small-text"></td>
							<td><select name="<?php echo esc_attr( $n ); ?>[good]">
								<option value="" <?php selected( $r['good'], '' ); ?>>নিরপেক্ষ</option>
								<option value="up" <?php selected( $r['good'], 'up' ); ?>>ভালো খবর (সবুজ)</option>
								<option value="down" <?php selected( $r['good'], 'down' ); ?>>খারাপ খবর (লাল)</option>
							</select></td>
							<td><input type="text" name="<?php echo esc_attr( $n ); ?>[code]" value="<?php echo esc_attr( $r['code'] ); ?>" style="width:4.5em" placeholder="USD"></td>
							<td><input type="url" name="<?php echo esc_attr( $n ); ?>[feed]" value="<?php echo esc_attr( isset( $r['feed'] ) ? $r['feed'] : '' ); ?>" style="width:14em" placeholder="https://…"></td>
							<td><input type="text" name="<?php echo esc_attr( $n ); ?>[pick]" value="<?php echo esc_attr( isset( $r['pick'] ) ? $r['pick'] : '' ); ?>" style="width:10em" placeholder="২২ ক্যারেট / rates.BDT"></td>
						</tr>
					<?php endforeach; ?>
					</tbody>
				</table>
			</div>

			<p class="submit">
				<button type="submit" class="button button-primary">সংরক্ষণ করুন</button>
				&nbsp; <button type="submit" name="dc_reset" value="1" class="button" onclick="return confirm('সূচক ও লেখা ডিফল্টে ফিরবে। আগের দিনের হিসাব মুছবে না। চালিয়ে যাবেন?');">ডিফল্টে ফিরুন</button>
			</p>
		</form>
	</div>
	<?php
}
