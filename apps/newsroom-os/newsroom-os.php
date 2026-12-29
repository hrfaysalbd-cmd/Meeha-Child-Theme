<?php
/**
 * Plugin Name:       Newsroom OS — Correspondent API
 * Description:       Headless REST API backend for the Meeha News correspondent
 *                     portal (correspondent.meeha.news) and future publisher/ads
 *                     apps. Exposes authenticated endpoints under the nros/v1
 *                     namespace: JWT auth, KYC applications, article submissions,
 *                     media uploads, earnings/withdraw ledger, engagement analytics,
 *                     and area (division/upazila) lookups. Reuses the active theme's
 *                     existing data (engagement meta, area helpers, edit-request CPT,
 *                     submission safety-net) wherever possible instead of duplicating it.
 * Version:           1.47.0
 * Author:             Meeha News
 * Text Domain:        newsroom-os
 *
 * @package NewsroomOS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// ---------------------------------------------------------------------------
// Core constants
// ---------------------------------------------------------------------------

define( 'NROS_VERSION', '1.47.0' );
// Bumped whenever create_tables()/register_roles() need to re-run on an
// already-active install (see NROS_Core::maybe_upgrade()) — bump this any
// time a future change adds/changes a table or role.
define( 'NROS_DB_VERSION', '27' ); // 27 — r74 মিহা খেলা phase 3–4 (nros_play_stats, nros_civic, nros_civic_votes). 26 — r72 মিহা খেলা (nros_play_items, nros_play_runs, nros_play_players). 25 — r66 ভিডিও স্টুডিও project backups (nros_studio_projects). 24 — r62 withdraw requests: account snapshot, TrxID, reject reason, processing/cancelled. 23 — r60 সনদ (nros_cert_events, nros_certs). 22 — r56 সাক্ষাৎকার (nros_iv, nros_iv_sessions, nros_iv_items). 21 — r51 nros_ad_runs (videos/photocards that carried a client's ad). 20 — r50 nros_ad_stats.srv + nros_ad_dims (ad insight). 19 — r49 nros_ad_stats (ad views/clicks). Was: 18 — r47 মিহা কলম: applications.track/writer_group/institution/designation/pen_name/genres/sample
// 17 — r46 গোপন তথ্য (nros_tips, nros_tips_files, nros_tips_notes)
define( 'NROS_DIR', plugin_dir_path( __FILE__ ) );
define( 'NROS_URL', plugin_dir_url( __FILE__ ) );
define( 'NROS_PRIVATE_DIR', WP_CONTENT_DIR . '/nros-private' );
define( 'NROS_API_NS', 'nros/v1' );

// ---------------------------------------------------------------------------
// Load plugin classes
// ---------------------------------------------------------------------------

require_once NROS_DIR . 'includes/class-nros-core.php';
require_once NROS_DIR . 'includes/class-nros-jwt.php';
require_once NROS_DIR . 'includes/class-nros-auth.php';
require_once NROS_DIR . 'includes/class-nros-applications.php';
require_once NROS_DIR . 'includes/class-nros-submissions.php';
require_once NROS_DIR . 'includes/class-nros-media.php';
require_once NROS_DIR . 'includes/class-nros-upload-sessions.php';
require_once NROS_DIR . 'includes/class-nros-ledger.php';
require_once NROS_DIR . 'includes/class-nros-analytics.php';
require_once NROS_DIR . 'includes/class-nros-areas.php';
require_once NROS_DIR . 'includes/class-nros-categories.php';
require_once NROS_DIR . 'includes/class-nros-admin.php';
require_once NROS_DIR . 'includes/class-nros-admin-api.php';
require_once NROS_DIR . 'includes/class-nros-admin-posts.php';
require_once NROS_DIR . 'includes/class-nros-ad-leads.php';
require_once NROS_DIR . 'includes/class-nros-ads-manager.php';
require_once NROS_DIR . 'includes/class-nros-ad-stats.php'; // r49 বিজ্ঞাপনের দেখা/ক্লিক (DB 19)
require_once NROS_DIR . 'includes/class-nros-ad-insight.php'; // r50 বিজ্ঞাপনের ইনসাইট পাতা (DB 20)
require_once NROS_DIR . 'includes/class-nros-alerts.php';
require_once NROS_DIR . 'includes/class-nros-campus.php';
require_once NROS_DIR . 'includes/class-nros-prompts.php';
require_once NROS_DIR . 'includes/class-nros-videos.php';
require_once NROS_DIR . 'includes/class-nros-editorial.php';
require_once NROS_DIR . 'includes/class-nros-guest-authors.php';
require_once NROS_DIR . 'includes/class-nros-notifications.php';
require_once NROS_DIR . 'includes/class-nros-quotes.php';
require_once NROS_DIR . 'includes/class-nros-quote-insights.php';
require_once NROS_DIR . 'includes/class-nros-carousel.php';
require_once NROS_DIR . 'includes/class-nros-interviews.php';
require_once NROS_DIR . 'includes/class-nros-quote-people.php'; // r49 উক্তির ব্যক্তি (টিম / CRM / আগের উক্তি)
require_once NROS_DIR . 'includes/class-nros-insights.php';
require_once NROS_DIR . 'includes/class-nros-video-kit.php';
require_once NROS_DIR . 'includes/class-nros-studio-projects.php'; // r66 ভিডিও স্টুডিওর প্রজেক্ট ব্যাকআপ (শুধু রেসিপি, ভিডিও নয়)
require_once NROS_DIR . 'includes/class-nros-photocard.php';
require_once NROS_DIR . 'includes/class-nros-live.php';
require_once NROS_DIR . 'includes/class-nros-deshchitro.php';
require_once NROS_DIR . 'includes/class-nros-profile-desk.php';
require_once NROS_DIR . 'includes/class-nros-pd-files.php';
require_once NROS_DIR . 'includes/class-nros-pd-feeds.php';
require_once NROS_DIR . 'includes/class-nros-pd-work.php';
require_once NROS_DIR . 'includes/class-nros-vi.php';
require_once NROS_DIR . 'includes/class-nros-vi-providers.php';
require_once NROS_DIR . 'includes/class-nros-chat.php';
require_once NROS_DIR . 'includes/class-nros-push.php';
require_once NROS_DIR . 'includes/class-nros-app-landing.php'; // 1.22.0 [meeha_app_landing]
require_once NROS_DIR . 'includes/class-nros-chat-tasks.php'; // 1.23.0 টু-ডু + chat automation
require_once NROS_DIR . 'includes/class-nros-chat-briefing.php'; // r47 — ৮টার ব্রিফিং + রিমাইন্ডার
require_once NROS_DIR . 'includes/class-nros-writers.php'; // r47 — মিহা কলম (writer track)
require_once NROS_DIR . 'includes/class-nros-chat-templates.php'; // 1.24.0 message templates + “/” news
require_once NROS_DIR . 'includes/class-nros-brand.php'; // 1.26.0 মিহার তথ্য + স্টেশনারি
require_once NROS_DIR . 'includes/class-nros-idcards.php'; // 1.26.0 সাংবাদিক আইডি কার্ড
require_once NROS_DIR . 'includes/class-nros-field.php'; // 1.27.0 মাঠ: কাজের বোর্ড, নিরাপত্তা, তথ্য অধিকার, কভারেজ
require_once NROS_DIR . 'includes/class-nros-tips.php'; // r46 (DB 17) গোপন তথ্য পাঠান — secure tipline
require_once NROS_DIR . 'includes/class-nros-storage.php'; // r48 স্টোরেজ ম্যানেজার
require_once NROS_DIR . 'includes/class-nros-certificates.php'; // r60 সনদ + /sonod/ যাচাই
require_once NROS_DIR . 'includes/class-nros-play.php'; // r72 মিহা খেলা — news games API (DB 26)
require_once NROS_DIR . 'includes/class-nros-civic.php'; // r74 পাঠকের অংশগ্রহণ — reader reports, claims, heroes (DB 27)
require_once NROS_DIR . 'includes/class-nros-link-preview.php'; // r61 এডিটরের ভিডিও ব্লকের লিংক প্রিভিউ
require_once NROS_DIR . 'includes/class-nros-reader-drafts.php'; // r63 পাঠকের লেখা (Forminator-এর বদলে)
require_once NROS_DIR . 'includes/class-nros-seo-auto.php'; // r63 এসইও অটোমেশন, সম্পর্কিত খবর, IndexNow, ভাঙা লিংক

// Round 10 — public reels/carousel shortcodes and the /video/{slug}/ page
// live in their own class, shipped separately; guarded so the plugin keeps
// working whether or not that file is present.
if ( file_exists( NROS_DIR . 'includes/class-nros-video-frontend.php' ) ) {
	require_once NROS_DIR . 'includes/class-nros-video-frontend.php';
}

// ---------------------------------------------------------------------------
// Activation / deactivation
// ---------------------------------------------------------------------------

register_activation_hook( __FILE__, array( 'NROS_Core', 'activate' ) );
register_deactivation_hook( __FILE__, array( 'NROS_Core', 'deactivate' ) );

// ---------------------------------------------------------------------------
// Bootstrap — every class with route registrations/hooks gets its init()
// called once all plugins have loaded.
// ---------------------------------------------------------------------------

add_action(
	'plugins_loaded',
	function () {
		NROS_Core::init();
		NROS_Auth::init();
		NROS_Applications::init();
		NROS_Submissions::init();
		NROS_Media::init();
		NROS_Upload_Sessions::init();
		NROS_Ledger::init();
		NROS_Analytics::init();
		NROS_Areas::init();
		NROS_Categories::init();
		NROS_Admin::init();
		NROS_Admin_API::init();
		NROS_Admin_Posts::init();
		NROS_Ad_Leads::init();
		NROS_Ads_Manager::init();
		NROS_Ad_Stats::init();
		NROS_Ad_Insight::init();
		NROS_Alerts::init();
		NROS_Campus::init();
		NROS_Prompts::init();
		NROS_Videos::init();
		NROS_Editorial::init();
		NROS_Guest_Authors::init();
		NROS_Notifications::init();
		NROS_Quotes::init();
		NROS_Quote_Insights::init();
		NROS_Carousel::init();
		NROS_Interviews::init();
		NROS_Quote_People::init();
		NROS_Insights::init();
		NROS_Video_Kit::init();
		NROS_Studio_Projects::init();
		NROS_Photocard::init();
		NROS_Live::init();
		NROS_Deshchitro::init();
		NROS_Profile_Desk::init();
		NROS_PD_Files::init();
		NROS_PD_Feeds::init();
		NROS_PD_Work::init();
		NROS_VI::init();
		NROS_Chat::init();
		NROS_Push::init();
		NROS_App_Landing::init();
		NROS_Chat_Tasks::init();
		NROS_Chat_Briefing::init();
		NROS_Writers::init();
		NROS_Chat_Templates::init();
		NROS_Brand::init();
		NROS_ID_Cards::init();
		NROS_Field::init();
		NROS_Tips::init();
		NROS_Storage::init();
		NROS_Certificates::init();
		NROS_Link_Preview::init();
		NROS_Play::init();
		NROS_Civic::init();
		NROS_SEO_Auto::init();
		NROS_Reader_Drafts::init();
		if ( class_exists( 'NROS_Video_Frontend' ) ) {
			NROS_Video_Frontend::init();
		}
	}
);
