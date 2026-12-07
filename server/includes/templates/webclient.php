<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

include BASE_PATH . 'server/includes/loader.php';
include BASE_PATH . 'server/includes/templates/serverinfo.php';
require_once BASE_PATH . 'server/includes/core/class.categorylist.php';

$loader = new FileLoader();

$versionInfo['webapp'] = $loader->getVersion();
$serverConfig = array_merge($serverConfig, [
	'base_url' => BASE_URL,
	'webapp_title' => $webappTitle,
	'using_sso' => false,
	'auth_method' => !empty($_SESSION['_keycloak_auth']) ? 'oidc' : 'basic',
	'disable_full_gab' => !ENABLE_FULL_GAB,
	'plugin_webappmanual_url' => PLUGIN_WEBAPPMANUAL_URL,
	'enable_shared_rules' => ENABLE_SHARED_RULES,
	'enable_directory_suggestions' => ENABLE_DIRECTORY_SUGGESTIONS,
	'enable_attachment_removal' => ENABLE_ATTACHMENT_REMOVAL,
	'enable_conversation_view' => !defined('ENABLE_CONVERSATION_VIEW') || ENABLE_CONVERSATION_VIEW,
	'enable_attachment_drag_out' => !defined('ENABLE_ATTACHMENT_DRAG_OUT') || ENABLE_ATTACHMENT_DRAG_OUT,
	'attachment_drag_out_max_size' => defined('ATTACHMENT_DRAG_OUT_MAX_SIZE') ? (int) ATTACHMENT_DRAG_OUT_MAX_SIZE : 26214400,
	'always_enabled_plugins' => $GLOBALS['PluginManager']->expandPluginList(ALWAYS_ENABLED_PLUGINS_LIST),
	'enable_advanced_settings' => ENABLE_ADVANCED_SETTINGS ? true : false,
	'post_max_size' => parsePhpIniValue('post_max_size'),
	'memory_limit' => parsePhpIniValue('memory_limit'),
	'max_file_uploads' => getMaxFileUploads(),
	'client_timeout' => defined('CLIENT_TIMEOUT') && is_numeric(CLIENT_TIMEOUT) && CLIENT_TIMEOUT > 0 ? CLIENT_TIMEOUT : false,
	'active_theme' => Theming::getActiveTheme(),
	'icons_primary_color' => Theming::getPrimaryIconColor(),
	'icons_secondary_color' => Theming::getSecondaryIconColor(),
	'json_themes' => Theming::getJsonThemes(),
	'iconsets' => Iconsets::getIconsets(),
	'active_iconset' => Iconsets::getActiveIconset(),
	'iconsets_about' => Iconsets::getAboutTexts(),
	'version_info' => $GLOBALS['PluginManager']->getPluginsVersion(),
	'unloaded_plugins' => $GLOBALS['PluginManager']->getUnloadedPluginsInfo(),
	'is_vcfimport_supported' => function_exists('mapi_vcftomapi'),
	'is_icsimport_supported' => function_exists('mapi_mapitoical'),
	'search_keywords' => function_exists('mapi_search_keywords') ?
		mapi_search_keywords($Language->getSelectedIetf()) : [],
	'color_schemes' => applyTranslation(json_decode(COLOR_SCHEMES)),
	'default_categories' => json_decode(DEFAULT_CATEGORIES),
	'category_color_palette' => CategoryList::getPalette(),
	'maximum_eml_files_in_zip' => MAX_EML_FILES_IN_ZIP,
	'profile_picture_max_edge' => PROFILE_PICTURE_MAX_EDGE,
	'profile_picture_max_bytes' => PROFILE_PICTURE_MAX_BYTES,
	'powerpaste' => [
		'powerpaste_word_import' => POWERPASTE_WORD_IMPORT,
		'powerpaste_html_import' => POWERPASTE_HTML_IMPORT,
		'powerpaste_allow_local_images' => POWERPASTE_ALLOW_LOCAL_IMAGES,
	],
	'paste_strip_styles' => PASTE_STRIP_STYLES,
	'shared_store_polling_interval' => SHARED_STORE_POLLING_INTERVAL,
	'enable_dompurify' => ENABLE_DOMPURIFY_FILTER,
	'enable_file_previewer' => ENABLE_FILE_PREVIEWER,
	'enable_bimi' => ENABLE_BIMI,
	'enable_themes' => ENABLE_THEMES,
	'enable_iconsets' => ENABLE_ICONSETS,
	'enable_widgets' => ENABLE_WIDGETS,
	'show_logout_button' => SHOW_LOGOUT_BUTTON,
]);
if (CONTACT_PREFIX) {
	$serverConfig['contact_prefix'] = json_decode((string) CONTACT_PREFIX);
}
if (CONTACT_SUFFIX) {
	$serverConfig['contact_suffix'] = json_decode((string) CONTACT_SUFFIX);
}
if (defined('ADDITIONAL_COLOR_SCHEMES')) {
	$serverConfig['additional_color_schemes'] = json_decode((string) ADDITIONAL_COLOR_SCHEMES);
}
if (defined('ADDITIONAL_CATEGORIES')) {
	$serverConfig['additional_default_categories'] = json_decode((string) ADDITIONAL_CATEGORIES);
}
if ($GLOBALS['settings']->get('grommunio/v1/contexts/mail/attachment_reminder_enable') === true) {
	$serverConfig['attachment_reminder_keywords'] = ATTACHMENT_REMINDER_KEYWORDS;
}
$darkMode = WebAppAuthentication::isAuthenticated() ? $GLOBALS['settings']->get('grommunio/v1/main/dark_mode') : 'light';
?>
<!DOCTYPE html>
<html lang="<?php echo $Language->getSelectedIetf(); ?>" data-host="<?php echo htmlspecialchars(Theming::getRequestHost(), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); ?>"<?php
// The system setting leaves the choice to the browser
if ($darkMode !== 'system') {
	echo ' data-theme="' . ($darkMode === 'dark' ? 'dark' : 'light') . '"';
}
?>>

	<head>
		<meta name="Generator" content="grommunio-web v<?php echo $loader->getVersion(); ?>">
<?php
// The canvas is dark before any stylesheet arrives, so a reload does not flash white
if ($darkMode === 'dark') {
	echo "\t\t<style>html { background: #121212; }</style>\n";
}
elseif ($darkMode === 'system') {
	echo "\t\t<style>@media (prefers-color-scheme: dark) { html { background: #121212; } }</style>\n";
}
?>
		<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
		<title><?php echo $webappTitle; ?></title>
		<link rel="icon" href="<?php echo $favicon; ?>" type="image/x-icon">
		<link rel="shortcut icon" href="<?php echo $favicon; ?>" type="image/x-icon">
		<link rel="manifest" href="<?php echo versionedUrl('manifest.webmanifest'); ?>">

		<script><?php require BASE_PATH . 'client/fingerprint.js'; ?></script>
		<script>
		// Resolve system dark mode preference before CSS loads to prevent flash
		(function() {
			document.addEventListener('DOMContentLoaded', function() {
				if (document.body.classList.contains('dark-mode-system') && window.matchMedia('(prefers-color-scheme: dark)').matches) {
					document.body.classList.add('dark-mode');
				}
			});
		})();
		</script>

		<!-- load the login css first as we need it immediately! -->
		<link rel="stylesheet" href="client/resources/css/external/login.css?version=<?php echo getWebappVersion(); ?>" >
		<link rel="stylesheet" href="client/resources/css/darkmode.css?version=<?php echo getWebappVersion(); ?>" >
		<?php
			$loader->cssOrder();
echo Theming::getStyles($theme);
$iconsetStylesheet = Iconsets::getActiveStylesheet();
?>
		<link id="grommunio-iconset-stylesheet" rel="stylesheet" href="<?php echo $iconsetStylesheet; ?>" >
		<link rel="stylesheet" href="/brand/brand.css">
	</head>

	<body class="grommunio-webclient theme-<?php echo strtolower((string) $theme ?: 'basic');
echo ' ' . $hideFavorites;
echo ' ' . $scrollFavorites;
echo ' ' . $unreadBorders;
if ($darkMode === 'dark') {
	echo ' dark-mode';
}
elseif ($darkMode === 'system') {
	echo ' dark-mode-system';
}
?>">
		<script>
		// Resolve the system dark mode before anything renders; waiting for
		// DOMContentLoaded showed the light loading screen until the scripts ran
		if (document.body.classList.contains('dark-mode-system') && window.matchMedia('(prefers-color-scheme: dark)').matches) {
			document.body.classList.add('dark-mode');
		}
		</script>
		<a class="skip-link" href="#grommunio-mainpanel"><?php echo _("Skip to main content"); ?></a>
		<div id="loading-mask" class="theme-<?php echo strtolower(THEME !== "" ? THEME : 'basic'); ?>" role="status" aria-label="<?php echo _("Loading"); ?>">
			<div id="form-container" class="loading">
				<div id="bg"></div>
				<span class="product-badge" aria-hidden="true"></span>
				<div id="content">
					<div class="left">
						<div id="logo" role="img" aria-label="grommunio"></div>
					</div>
					<div class="product-chip"><span class="icon"></span>Web</div>
					<div class="right">
					</div>
				</div>
			</div>
		</div>

		<!-- Translations -->
		<script src="index.php?version=<?php echo $loader->getVersion(); ?>&load=translations.js&lang=<?php echo $Language->getSelected(); ?>&v=<?php echo $Language->getTranslationsEtag(); ?>"></script>
<?php
if ($GLOBALS['settings']->get('grommunio/v1/main/datetime_display_format') === 'iso') {
	echo "\t\t<script>Translations.isoDates = true;</script>\n";
}
?>
		<!-- JS Files -->
		<?php
		$loader->jsOrder();
?>

		<script><?php require BASE_PATH . 'client/resize.js'; ?></script>
		<script>
			settings 		= <?php echo $GLOBALS["settings"]->getJSON(); ?>;
			persistentsettings      = <?php echo $GLOBALS["settings"]->getPersistentSettingsJSON(); ?>;
			languages 		= <?php echo $Language->getJSON(); ?>;
			user 			= <?php echo json_encode($GLOBALS['mapisession']->getUserInfo()); ?>;
			version 		= <?php echo json_encode($versionInfo); ?>;
			serverconfig 		= <?php echo json_encode($serverConfig); ?>;
			urlActionData 		= <?php echo json_encode($urlActionData); ?>;
<?php if (!empty($prefetchedHierarchy)) { ?>
			prefetchedHierarchy	= <?php echo json_encode($prefetchedHierarchy); ?>;
<?php } ?>

			Ext.onReady(Grommunio.loadWebclient, Grommunio);
		</script>
	</body>
</html>
