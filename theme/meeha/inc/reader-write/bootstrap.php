<?php
/**
 * পাঠকের লেখা পাঠান (r63) — built-in reader submission form that replaces the Forminator form on /write/.
 *
 * [meeha_reader_write] renders the form. It posts multipart to the newsroom-os route nros/v1/reader-drafts
 * (no nonce — the page may be cached — origin-checked, honeypot and rate-limited server-side). Each submission
 * becomes a DRAFT post; the writer's name, phone and email are stored encrypted for verification only and are
 * never printed on the site. The desk sees them in the publisher under এডিটোরিয়াল কিউ › রিডার ড্রাফট.
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

add_shortcode( 'meeha_reader_write', 'meeha_reader_write_render' );

add_action(
	'wp',
	function () {
		if ( ! is_singular() ) {
			return;
		}
		$p = get_queried_object();
		if ( $p instanceof WP_Post && has_shortcode( (string) $p->post_content, 'meeha_reader_write' ) ) {
			meeha_enqueue_bundle( 'readerwrite' );
			nocache_headers(); // a reader may have typed into it
		}
	}
);

/**
 * One-time: swap the Forminator form on the /write/ page for the built-in one. WordPress keeps a revision, so
 * the old content can be restored from the page's revisions screen. Runs only when the plugin route exists.
 */
add_action(
	'admin_init',
	function () {
		if ( get_option( 'meeha_r63_reader_write' ) || ! class_exists( 'NROS_Reader_Drafts' ) || ! current_user_can( 'edit_pages' ) ) {
			return;
		}
		update_option( 'meeha_r63_reader_write', time(), false );
		$page = get_page_by_path( 'write' );
		if ( ! $page instanceof WP_Post ) {
			return;
		}
		$c = (string) $page->post_content;
		if ( has_shortcode( $c, 'meeha_reader_write' ) ) {
			return;
		}
		if ( preg_match( '/\[forminator_form[^\]]*\]/', $c ) ) {
			$new = preg_replace( '/\[forminator_form[^\]]*\]/', '[meeha_reader_write]', $c, 1 );
			wp_update_post( array( 'ID' => $page->ID, 'post_content' => $new ) );
		}
	}
);

/**
 * [meeha_reader_write].
 *
 * @return string
 */
function meeha_reader_write_render() {
	meeha_enqueue_bundle( 'readerwrite' );
	if ( ! class_exists( 'NROS_Reader_Drafts' ) ) {
		return '<div class="m-rw m-rw--off"><p>লেখা পাঠানোর ব্যবস্থাটি এই মুহূর্তে বন্ধ আছে। পরে আবার চেষ্টা করুন।</p></div>';
	}
	$cats = NROS_Reader_Drafts::categories();
	$max  = (int) NROS_Reader_Drafts::MAX_IMAGE;
	$cfg  = array(
		'endpoint' => rest_url( NROS_API_NS . '/reader-drafts' ),
		'maxImage' => $max,
	);
	$mb   = (int) floor( $max / MB_IN_BYTES );
	$bn   = function ( $n ) {
		return function_exists( 'meeha_bn_digits' ) ? meeha_bn_digits( $n ) : (string) $n;
	};
	ob_start();
	?>
	<div class="m-rw" data-rw="<?php echo esc_attr( wp_json_encode( $cfg, JSON_UNESCAPED_SLASHES ) ); ?>">
		<form class="m-rw__form" method="post" enctype="multipart/form-data" action="<?php echo esc_url( $cfg['endpoint'] ); ?>" novalidate>
			<fieldset class="m-rw__who">
				<legend>আপনার পরিচয়</legend>
				<div class="m-rw__row">
					<div class="m-rw__field">
						<label for="m-rw-name">নাম <span class="m-rw__req" aria-hidden="true">*</span></label>
						<input class="m-input" id="m-rw-name" name="name" required maxlength="120" autocomplete="name">
					</div>
					<div class="m-rw__field">
						<label for="m-rw-phone">ফোন নম্বর <span class="m-rw__req" aria-hidden="true">*</span></label>
						<input class="m-input" id="m-rw-phone" name="phone" required maxlength="30" inputmode="tel" autocomplete="tel" placeholder="০১৭XX-XXXXXX">
					</div>
					<div class="m-rw__field">
						<label for="m-rw-email">ইমেইল <span class="m-rw__opt">(ঐচ্ছিক)</span></label>
						<input class="m-input" id="m-rw-email" name="email" type="email" maxlength="120" autocomplete="email">
					</div>
				</div>
				<p class="m-rw__note" role="note">
					<?php echo meeha_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<span>নাম, ফোন নাম্বার বা যোগাযোগ তথ্য শুধু যাচাইয়ের জন্য। সাইটে প্রকাশ হবে না।</span>
				</p>
			</fieldset>

			<div class="m-rw__field">
				<label for="m-rw-title">নিউজ টাইটেল <span class="m-rw__req" aria-hidden="true">*</span></label>
				<input class="m-input" id="m-rw-title" name="title" required maxlength="250">
			</div>

			<div class="m-rw__field">
				<label for="m-rw-body">সম্পূর্ণ নিউজ লিখুন <span class="m-rw__req" aria-hidden="true">*</span></label>
				<p class="m-rw__hint" id="m-rw-body-hint">কী, কোথায়, কখন, কারা — যতটা জানেন লিখুন। নতুন অনুচ্ছেদের জন্য মাঝে একটা লাইন ফাঁকা রাখুন।</p>
				<textarea class="m-input m-rw__body" id="m-rw-body" name="body" rows="12" required minlength="80" maxlength="60000" aria-describedby="m-rw-body-hint m-rw-count"></textarea>
				<p class="m-rw__count" id="m-rw-count" data-count aria-live="polite"></p>
			</div>

			<div class="m-rw__row m-rw__row--2">
				<div class="m-rw__field">
					<label for="m-rw-image">ছবি সংযুক্ত করুন <span class="m-rw__opt">(ঐচ্ছিক)</span></label>
					<input class="m-rw__file" type="file" id="m-rw-image" name="image" accept="image/jpeg,image/png,image/webp" aria-describedby="m-rw-image-hint">
					<p class="m-rw__hint" id="m-rw-image-hint">JPG, PNG বা WebP, সর্বোচ্চ <?php echo esc_html( $bn( $mb ) ); ?> এমবি। ছবির ভেতরের লোকেশন ও ক্যামেরার তথ্য মুছে ফেলা হয়।</p>
					<img class="m-rw__thumb" data-thumb alt="" hidden>
				</div>
				<div class="m-rw__field">
					<label for="m-rw-cat">বিষয় নির্বাচন করুন</label>
					<select class="m-input" id="m-rw-cat" name="category">
						<option value="">— বিষয় বাছুন —</option>
						<?php foreach ( $cats as $c ) : ?>
							<option value="<?php echo esc_attr( (string) $c['id'] ); ?>"><?php echo esc_html( $c['name'] ); ?></option>
						<?php endforeach; ?>
					</select>
				</div>
			</div>

			<div class="m-rw__hp" aria-hidden="true"><label for="m-rw-website">ওয়েবসাইট</label><input id="m-rw-website" name="website" tabindex="-1" autocomplete="off"></div>

			<p class="m-rw__err" role="alert" data-err hidden></p>
			<div class="m-rw__progress" data-progress hidden><span></span></div>
			<button type="submit" class="m-btn m-rw__submit">নিউজ পাঠিয়ে দিন</button>
			<p class="m-rw__small">পাঠানোর পর লেখাটি সম্পাদকের কাছে খসড়া হিসেবে যাবে। যাচাই ও সম্পাদনার পরই প্রকাশ হবে।</p>
		</form>

		<section class="m-rw__done" data-done hidden tabindex="-1" aria-labelledby="m-rw-done-h">
			<h2 id="m-rw-done-h">ধন্যবাদ, আপনার লেখা পৌঁছেছে</h2>
			<p>সম্পাদক লেখাটি যাচাই করবেন। দরকার হলে আপনার দেওয়া ফোন নম্বরে যোগাযোগ করা হতে পারে।</p>
			<p class="m-rw__warn" data-warn hidden></p>
			<button type="button" class="m-btn m-btn--ghost" data-again>আরেকটি লেখা পাঠান</button>
		</section>
	</div>
	<?php
	return (string) ob_get_clean();
}
