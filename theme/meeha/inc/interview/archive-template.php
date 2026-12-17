<?php
/**
 * সাক্ষাৎকার page template (chosen by template_include on the [meeha_interviews] page): the list, or one
 * interview in full when the address is /interviews/{id}/.
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

meeha_enqueue_bundle( 'interview' );
meeha_enqueue_bundle( 'interviews' );
$meeha_iv_sid = meeha_iv_current();
get_header();

if ( $meeha_iv_sid ) :
	/* ================================================================ one interview */
	$meeha_ivc = meeha_iv_current_card();
	$meeha_ivp = $meeha_ivc && $meeha_ivc['post'] ? get_post( $meeha_ivc['post'] ) : null;
	$meeha_ivu = $meeha_ivc ? $meeha_ivc['url'] : meeha_iv_url( $meeha_iv_sid );
	$meeha_ivt = $meeha_ivc ? wp_strip_all_tags( $meeha_ivc['title'] ) : 'সাক্ষাৎকার';
	?>
	<main id="main" class="m-ivx m-ivx--one">
		<header class="m-ivx-hero m-ivx-hero--one<?php echo $meeha_ivc && $meeha_ivc['live'] ? ' is-live' : ''; ?>">
			<div class="m-container m-ivx-hero__inner">
				<nav class="m-ivx-crumbs" aria-label="অবস্থান">
					<a href="<?php echo esc_url( home_url( '/' ) ); ?>">প্রচ্ছদ</a><span aria-hidden="true">›</span><a href="<?php echo esc_url( meeha_iv_hub_url() ); ?>">সাক্ষাৎকার</a>
				</nav>
				<?php if ( $meeha_ivc ) : ?>
					<div class="m-ivx-one__head">
						<div class="m-ivx-one__portrait">
							<?php echo meeha_iv_face( $meeha_ivc['guest_pic'], $meeha_ivc['guest'], 'm-ivx-one__g' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
							<?php echo meeha_iv_face( $meeha_ivc['host_pic'], $meeha_ivc['host'], 'm-ivx-one__h' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						</div>
						<div class="m-ivx-one__meta">
							<p class="m-ivx__tags"><?php echo meeha_iv_kind_badge( $meeha_ivc ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></p>
							<p class="m-ivx-one__guest"><strong><?php echo esc_html( $meeha_ivc['guest'] ); ?></strong><?php echo $meeha_ivc['role'] ? '<span>' . esc_html( $meeha_ivc['role'] ) . '</span>' : ''; ?></p>
							<h1 class="m-ivx-one__title"><?php echo esc_html( $meeha_ivt ); ?></h1>
							<p class="m-ivx-one__by">সাক্ষাৎকার নিয়েছেন <strong><?php echo esc_html( $meeha_ivc['host'] ); ?></strong><?php echo $meeha_ivc['host_role'] ? ', ' . esc_html( $meeha_ivc['host_role'] ) : ''; ?> · <time datetime="<?php echo esc_attr( $meeha_ivc['date'] ); ?>"><?php echo esc_html( $meeha_ivc['date_bn'] ); ?></time><?php $meeha_ivn = meeha_iv_counts_line( $meeha_ivc ); echo $meeha_ivn ? ' · ' . esc_html( $meeha_ivn ) : ''; ?></p>
							<p class="m-ivx-share">
								<a class="m-ivx-share__b" href="<?php echo esc_url( 'https://www.facebook.com/sharer/sharer.php?u=' . rawurlencode( $meeha_ivu ) ); ?>" target="_blank" rel="noopener">ফেসবুকে শেয়ার</a>
								<a class="m-ivx-share__b" href="<?php echo esc_url( 'https://wa.me/?text=' . rawurlencode( $meeha_ivt . ' ' . $meeha_ivu ) ); ?>" target="_blank" rel="noopener">হোয়াটসঅ্যাপ</a>
								<button type="button" class="m-ivx-share__b" data-ivx-copy="<?php echo esc_attr( $meeha_ivu ); ?>">লিংক কপি</button>
							</p>
						</div>
					</div>
				<?php endif; ?>
			</div>
		</header>
		<div class="m-container m-ivx-one__body">
			<?php
			if ( current_user_can( 'edit_posts' ) && ! ( $meeha_ivc && $meeha_ivc['post'] ) ) {
				echo '<p class="m-iv-note">এই সাক্ষাৎকারটি এখনো কোনো প্রকাশিত খবরে নেই। পাঠকেরা পাতাটি দেখতে পাবেন না, শুধু আপনি (লগইন করা) দেখছেন।</p>';
			}
			echo meeha_interview_render( array( 'id' => $meeha_iv_sid, 'full' => '1', 'head' => '0' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			?>
			<?php if ( $meeha_ivp instanceof WP_Post ) : ?>
				<a class="m-ivx-news" href="<?php echo esc_url( get_permalink( $meeha_ivp ) ); ?>">
					<?php if ( has_post_thumbnail( $meeha_ivp ) ) : ?>
						<?php echo get_the_post_thumbnail( $meeha_ivp, 'medium', array( 'class' => 'm-ivx-news__img', 'alt' => '' ) ); ?>
					<?php endif; ?>
					<span class="m-ivx-news__txt"><span class="m-ivx-news__k">মূল খবর</span><strong><?php echo esc_html( get_the_title( $meeha_ivp ) ); ?></strong></span>
					<span class="m-ivx-news__go" aria-hidden="true">→</span>
				</a>
			<?php endif; ?>
		</div>
		<?php
		$meeha_ivm = meeha_iv_query( array( 'per' => 4, 'exclude' => $meeha_ivp ? array( $meeha_ivp->ID ) : array() ) );
		$meeha_ivh = '';
		foreach ( $meeha_ivm->posts as $meeha_ivx ) {
			$meeha_ivd = meeha_iv_card_data( $meeha_ivx );
			if ( $meeha_ivd && (int) $meeha_ivd['sid'] !== $meeha_iv_sid ) {
				$meeha_ivh .= meeha_iv_card_html( $meeha_ivd, 3 );
			}
		}
		if ( $meeha_ivh ) :
			?>
			<section class="m-ivx-more" aria-labelledby="m-ivx-more-h">
				<div class="m-container">
					<div class="m-ivx-more__head"><h2 id="m-ivx-more-h">আরও সাক্ষাৎকার</h2><a href="<?php echo esc_url( meeha_iv_hub_url() ); ?>">সব সাক্ষাৎকার →</a></div>
					<div class="m-ivx-grid"><?php echo $meeha_ivh; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></div>
				</div>
			</section>
		<?php endif; ?>
	</main>
	<?php
else :
	/* ================================================================ the list */
	$meeha_iv_kinds = meeha_iv_kinds();
	$meeha_iv_type  = sanitize_key( (string) ( $_GET['type'] ?? '' ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$meeha_iv_type  = isset( $meeha_iv_kinds[ $meeha_iv_type ] ) ? $meeha_iv_type : '';
	$meeha_iv_pg    = max( 1, absint( $_GET['pg'] ?? 1 ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	$meeha_iv_cnt   = meeha_iv_counts();
	$meeha_iv_feat  = 1 === $meeha_iv_pg ? meeha_iv_featured( $meeha_iv_type ) : null;
	$meeha_iv_excl  = $meeha_iv_feat ? array( $meeha_iv_feat['post'] ) : array();
	$meeha_iv_cards = function ( $q ) {
		$out = array();
		foreach ( $q->posts as $p ) {
			$d = meeha_iv_card_data( $p );
			if ( $d ) {
				$out[] = $d;
			}
		}
		return $out;
	};
	// the sections of the "সব" page (one per kind), or one kind's grid with pages
	$meeha_iv_sections = array();
	$meeha_iv_q        = null;
	if ( '' === $meeha_iv_type ) {
		foreach ( $meeha_iv_kinds as $meeha_ivk => $meeha_ivdef ) {
			if ( empty( $meeha_iv_cnt[ $meeha_ivk ] ) ) {
				continue;
			}
			$meeha_ivl = $meeha_iv_cards( meeha_iv_query( array( 'type' => $meeha_ivk, 'per' => 'video' === $meeha_ivk ? 4 : 6, 'exclude' => $meeha_iv_excl ) ) );
			if ( $meeha_ivl ) {
				$meeha_iv_sections[ $meeha_ivk ] = $meeha_ivl;
			}
		}
	} else {
		$meeha_iv_q    = meeha_iv_query( array( 'type' => $meeha_iv_type, 'page' => $meeha_iv_pg, 'exclude' => $meeha_iv_excl ) );
		$meeha_iv_grid = $meeha_iv_cards( $meeha_iv_q );
	}
	// faces in the header: the people on this page
	$meeha_iv_faces = array();
	$meeha_iv_all   = $meeha_iv_feat ? array( $meeha_iv_feat ) : array();
	foreach ( $meeha_iv_sections as $meeha_ivl ) {
		$meeha_iv_all = array_merge( $meeha_iv_all, $meeha_ivl );
	}
	if ( ! empty( $meeha_iv_grid ) ) {
		$meeha_iv_all = array_merge( $meeha_iv_all, $meeha_iv_grid );
	}
	foreach ( $meeha_iv_all as $meeha_ivd ) {
		if ( $meeha_ivd['guest_pic'] && count( $meeha_iv_faces ) < 6 ) {
			$meeha_iv_faces[ $meeha_ivd['guest_pic'] ] = $meeha_ivd['guest'];
		}
	}
	?>
	<main id="main" class="m-ivx m-ivx--list">
		<header class="m-ivx-hero">
			<div class="m-container m-ivx-hero__inner">
				<div class="m-ivx-hero__text">
					<p class="m-ivx-hero__kicker"><?php echo meeha_iv_icon( 'mic' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>মিহা নিউজ</p>
					<h1 class="m-ivx-hero__title"><?php echo $meeha_iv_type ? esc_html( $meeha_iv_kinds[ $meeha_iv_type ][0] ) : 'সাক্ষাৎকার'; ?></h1>
					<p class="m-ivx-hero__desc"><?php echo $meeha_iv_type ? esc_html( $meeha_iv_kinds[ $meeha_iv_type ][3] ) . '।' : 'যাঁদের কথা জানা জরুরি, তাঁদের মুখোমুখি মিহা নিউজ। ভিডিও, লাইভ, প্রশ্নোত্তর আর লিখিত সব সাক্ষাৎকার এক জায়গায়।'; ?></p>
					<ul class="m-ivx-hero__stats">
						<li><b><?php echo esc_html( meeha_bn_digits( (int) $meeha_iv_cnt[''] ) ); ?></b>সাক্ষাৎকার</li>
						<?php foreach ( $meeha_iv_kinds as $meeha_ivk => $meeha_ivdef ) : ?>
							<?php if ( ! empty( $meeha_iv_cnt[ $meeha_ivk ] ) ) : ?>
								<li><b><?php echo esc_html( meeha_bn_digits( (int) $meeha_iv_cnt[ $meeha_ivk ] ) ); ?></b><?php echo esc_html( $meeha_ivdef[1] ); ?></li>
							<?php endif; ?>
						<?php endforeach; ?>
					</ul>
				</div>
				<?php if ( count( $meeha_iv_faces ) > 1 ) : ?>
					<div class="m-ivx-hero__faces" aria-hidden="true">
						<?php foreach ( $meeha_iv_faces as $meeha_ivf => $meeha_ivn ) : ?>
							<img src="<?php echo esc_url( $meeha_ivf ); ?>" alt="" loading="lazy" decoding="async" width="56" height="56">
						<?php endforeach; ?>
					</div>
				<?php endif; ?>
			</div>
		</header>
		<div class="m-ivx-chipbar">
			<nav class="m-container m-ivx-chips" aria-label="ধরন অনুযায়ী সাক্ষাৎকার">
				<a class="m-ivx-chip" href="<?php echo esc_url( meeha_iv_hub_url() ); ?>"<?php echo '' === $meeha_iv_type ? ' aria-current="page"' : ''; ?>>সব <span><?php echo esc_html( meeha_bn_digits( (int) $meeha_iv_cnt[''] ) ); ?></span></a>
				<?php foreach ( $meeha_iv_kinds as $meeha_ivk => $meeha_ivdef ) : ?>
					<?php
					$meeha_ivn = (int) ( $meeha_iv_cnt[ $meeha_ivk ] ?? 0 );
					if ( ! $meeha_ivn && $meeha_ivk !== $meeha_iv_type ) {
						continue;
					}
					?>
					<a class="m-ivx-chip m-ivx-chip--<?php echo esc_attr( $meeha_ivk ); ?>" href="<?php echo esc_url( meeha_iv_hub_url( array( 'type' => $meeha_ivk ) ) ); ?>"<?php echo $meeha_ivk === $meeha_iv_type ? ' aria-current="page"' : ''; ?>><?php echo meeha_iv_icon( $meeha_ivdef[2] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><?php echo esc_html( $meeha_ivdef[1] ); ?> <span><?php echo esc_html( meeha_bn_digits( $meeha_ivn ) ); ?></span></a>
				<?php endforeach; ?>
			</nav>
		</div>
		<div class="m-container m-ivx-list">
			<?php if ( $meeha_iv_feat ) : ?>
				<?php echo meeha_iv_featured_html( $meeha_iv_feat ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<?php endif; ?>
		</div>

		<?php foreach ( $meeha_iv_sections as $meeha_ivk => $meeha_ivl ) : ?>
			<section class="m-ivx-sec m-ivx-sec--<?php echo esc_attr( $meeha_ivk ); ?>" aria-labelledby="m-ivx-sec-<?php echo esc_attr( $meeha_ivk ); ?>">
				<div class="m-container">
					<div class="m-ivx-sec__head">
						<span class="m-ivx-sec__ic"><?php echo meeha_iv_icon( $meeha_iv_kinds[ $meeha_ivk ][2] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
						<div>
							<h2 id="m-ivx-sec-<?php echo esc_attr( $meeha_ivk ); ?>"><?php echo esc_html( $meeha_iv_kinds[ $meeha_ivk ][0] ); ?></h2>
							<p><?php echo esc_html( $meeha_iv_kinds[ $meeha_ivk ][3] ); ?></p>
						</div>
						<?php if ( (int) $meeha_iv_cnt[ $meeha_ivk ] > count( $meeha_ivl ) ) : ?>
							<a class="m-ivx-sec__all" href="<?php echo esc_url( meeha_iv_hub_url( array( 'type' => $meeha_ivk ) ) ); ?>">সব দেখুন <span aria-hidden="true">→</span></a>
						<?php endif; ?>
					</div>
					<div class="m-ivx-grid m-ivx-grid--rail m-ivx-grid--<?php echo esc_attr( $meeha_ivk ); ?>">
						<?php
						foreach ( $meeha_ivl as $meeha_ivd ) {
							echo meeha_iv_card_html( $meeha_ivd, 3 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
						}
						?>
					</div>
				</div>
			</section>
		<?php endforeach; ?>

		<?php if ( null !== $meeha_iv_q ) : ?>
			<div class="m-container m-ivx-list">
				<?php if ( $meeha_iv_grid ) : ?>
					<h2 class="m-ivx-list__h"><?php echo 1 === $meeha_iv_pg ? 'আরও ' . esc_html( $meeha_iv_kinds[ $meeha_iv_type ][0] ) : esc_html( $meeha_iv_kinds[ $meeha_iv_type ][0] ) . ' — পাতা ' . esc_html( meeha_bn_digits( $meeha_iv_pg ) ); ?></h2>
					<div class="m-ivx-grid m-ivx-grid--<?php echo esc_attr( $meeha_iv_type ); ?>">
						<?php
						foreach ( $meeha_iv_grid as $meeha_ivd ) {
							echo meeha_iv_card_html( $meeha_ivd, 3 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
						}
						?>
					</div>
					<?php echo meeha_iv_pager( $meeha_iv_pg, (int) $meeha_iv_q->max_num_pages, $meeha_iv_type ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<?php endif; ?>
			</div>
		<?php endif; ?>

		<?php if ( ! $meeha_iv_feat && ! $meeha_iv_sections && empty( $meeha_iv_grid ) ) : ?>
			<div class="m-container m-ivx-list">
				<div class="m-ivx-empty">
					<?php echo meeha_iv_icon( 'mic' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<h2>এখনো কোনো সাক্ষাৎকার প্রকাশিত হয়নি</h2>
					<p>খবরে সাক্ষাৎকার বসিয়ে প্রকাশ করলে, বা ভিডিওর ক্যাটেগরি “সাক্ষাৎকার” দিলে, সেটি নিজে থেকেই এখানে চলে আসবে।</p>
					<?php if ( $meeha_iv_type ) : ?>
						<p><a href="<?php echo esc_url( meeha_iv_hub_url() ); ?>">সব সাক্ষাৎকার দেখুন</a></p>
					<?php endif; ?>
				</div>
			</div>
		<?php endif; ?>
	</main>
	<?php
endif;
get_footer();
