<?php
/**
 * r51 — English "category + post number" links for every post type.
 *
 * WordPress news posts already use /{category}/{post id}/. Quotes and video news now follow the same rule
 * automatically:
 *
 *   উক্তি       /quote/{quote type}/{id}/     e.g. /quote/politics/10812/
 *   ভিডিও নিউজ  /video/{category}/{id}/       e.g. /video/world-politics/10790/
 *
 * Old links (/quote/{slug}/, /video/{slug}/) keep working and answer with a 301 to the new one, so shared links
 * and search results are never lost. The stored slug (post_name) of a post, quote or video whose slug is not plain
 * English (a Bangla title) becomes "{category}-{id}" when it is saved; the old slug is kept for WordPress's own
 * old-slug redirect.
 *
 * Filter `meeha_id_permalink_types` changes or switches off the list.
 *
 * @package meeha
 */

defined( 'ABSPATH' ) || exit;

const MEEHA_IDLINK_VERSION = '1';

/**
 * Post types with an id link: type => array( base, taxonomy ).
 *
 * @return array
 */
function meeha_idlink_types() {
	$types = array(
		'meeha_photocard' => array( 'quote', 'meeha_quote_type' ),
		'meeha_video'     => array( 'video', 'category' ),
	);
	return (array) apply_filters( 'meeha_id_permalink_types', $types );
}

/**
 * Is a slug plain English (lowercase letters, digits, dashes)?
 *
 * @param string $s Slug.
 * @return bool
 */
function meeha_idlink_is_ascii( $s ) {
	return (bool) preg_match( '/^[a-z0-9][a-z0-9-]*$/', (string) $s );
}

/**
 * The English term part of a link ('' when the post has no term with an English slug).
 *
 * @param int    $post_id Post.
 * @param string $tax     Taxonomy.
 * @return string
 */
function meeha_idlink_term( $post_id, $tax ) {
	$terms = get_the_terms( $post_id, $tax );
	if ( ! $terms || is_wp_error( $terms ) ) {
		return '';
	}
	// Yoast / Rank Math primary category first, then the first term with an English slug.
	$primary = (int) get_post_meta( $post_id, '_yoast_wpseo_primary_' . $tax, true );
	if ( ! $primary ) {
		$primary = (int) get_post_meta( $post_id, 'rank_math_primary_' . $tax, true );
	}
	usort(
		$terms,
		function ( $a, $b ) use ( $primary ) {
			if ( (int) $a->term_id === $primary ) {
				return -1;
			}
			if ( (int) $b->term_id === $primary ) {
				return 1;
			}
			return (int) $a->term_id - (int) $b->term_id;
		}
	);
	foreach ( $terms as $t ) {
		$slug = rawurldecode( (string) $t->slug );
		if ( 'uncategorized' !== $slug && meeha_idlink_is_ascii( $slug ) ) {
			return $slug;
		}
	}
	return '';
}

/**
 * Link for an id-link post.
 *
 * @param string  $link Default link.
 * @param WP_Post $post Post.
 * @return string
 */
function meeha_idlink_filter( $link, $post ) {
	$types = meeha_idlink_types();
	if ( ! $post instanceof WP_Post || ! isset( $types[ $post->post_type ] ) || ! get_option( 'permalink_structure' ) ) {
		return $link;
	}
	if ( in_array( $post->post_status, array( 'draft', 'pending', 'auto-draft', 'future' ), true ) && empty( $post->post_name ) ) {
		return $link; // previews keep WordPress's ?p= link.
	}
	list( $base, $tax ) = $types[ $post->post_type ];
	$term               = meeha_idlink_term( $post->ID, $tax );
	return home_url( user_trailingslashit( $base . '/' . ( '' !== $term ? $term . '/' : '' ) . (int) $post->ID ) );
}
add_filter( 'post_type_link', 'meeha_idlink_filter', 20, 2 );

/** Rewrite rules for /{base}/{term}/{id}/ and /{base}/{id}/ (never /{base}/page/{n}/). */
function meeha_idlink_rules() {
	foreach ( meeha_idlink_types() as $type => $def ) {
		$base = preg_quote( $def[0], '#' );
		add_rewrite_rule( '^' . $base . '/(?!page/)([a-z0-9-]+)/([0-9]+)/?$', 'index.php?post_type=' . $type . '&p=$matches[2]', 'top' );
		add_rewrite_rule( '^' . $base . '/([0-9]+)/?$', 'index.php?post_type=' . $type . '&p=$matches[1]', 'top' );
		add_rewrite_rule( '^' . $base . '/(?!page/)([a-z0-9-]+)/([0-9]+)/comment-page-([0-9]+)/?$', 'index.php?post_type=' . $type . '&p=$matches[2]&cpage=$matches[3]', 'top' );
	}
	if ( get_option( 'meeha_idlink_version' ) !== MEEHA_IDLINK_VERSION ) {
		update_option( 'meeha_idlink_version', MEEHA_IDLINK_VERSION, true );
		add_action( 'wp_loaded', 'flush_rewrite_rules' ); // once, after every module registered its own rules.
	}
}
add_action( 'init', 'meeha_idlink_rules', 30 );

/** An old (slug) link, or a wrong term in the link → 301 to the one true link. */
function meeha_idlink_redirect() {
	if ( ! is_singular( array_keys( meeha_idlink_types() ) ) || is_preview() || ! get_option( 'permalink_structure' ) ) {
		return;
	}
	$post = get_queried_object();
	if ( ! $post instanceof WP_Post || 'publish' !== $post->post_status ) {
		return;
	}
	$want = wp_parse_url( get_permalink( $post ), PHP_URL_PATH );
	$have = wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '', PHP_URL_PATH ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
	if ( ! $want || ! $have || untrailingslashit( rawurldecode( $want ) ) === untrailingslashit( rawurldecode( $have ) ) ) {
		return;
	}
	if ( preg_match( '#/comment-page-\d+/?$#', $have ) ) {
		return;
	}
	$qs = isset( $_SERVER['QUERY_STRING'] ) ? (string) wp_unslash( $_SERVER['QUERY_STRING'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
	wp_safe_redirect( get_permalink( $post ) . ( '' !== $qs ? '?' . $qs : '' ), 301 );
	exit;
}
add_action( 'template_redirect', 'meeha_idlink_redirect', 1 );

/**
 * A Bangla (non-English) slug becomes "{category}-{id}" on save — news posts, quotes and videos alike.
 *
 * @param int     $post_id Post.
 * @param WP_Post $post    Post.
 */
function meeha_idlink_english_slug( $post_id, $post ) {
	global $wpdb;
	$types = meeha_idlink_types();
	if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) || ! $post instanceof WP_Post ) {
		return;
	}
	if ( 'post' !== $post->post_type && ! isset( $types[ $post->post_type ] ) ) {
		return;
	}
	if ( in_array( $post->post_status, array( 'auto-draft', 'trash', 'inherit' ), true ) ) {
		return;
	}
	$old = rawurldecode( (string) $post->post_name );
	if ( '' !== $old && meeha_idlink_is_ascii( $old ) ) {
		return;
	}
	$tax  = 'post' === $post->post_type ? 'category' : $types[ $post->post_type ][1];
	$term = meeha_idlink_term( $post_id, $tax );
	$slug = ( '' !== $term ? $term : ( 'post' === $post->post_type ? 'news' : $types[ $post->post_type ][0] ) ) . '-' . $post_id;
	$slug = wp_unique_post_slug( $slug, $post_id, $post->post_status, $post->post_type, $post->post_parent );
	$wpdb->update( $wpdb->posts, array( 'post_name' => $slug ), array( 'ID' => $post_id ) ); // phpcs:ignore WordPress.DB
	if ( '' !== $old && 'publish' === $post->post_status ) {
		add_post_meta( $post_id, '_wp_old_slug', $post->post_name ); // WordPress's own old-slug redirect keeps old links alive.
	}
	clean_post_cache( $post_id );
}
add_action( 'save_post', 'meeha_idlink_english_slug', 99, 2 );
