<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Server-Sent-Events endpoint for the AI Assistant plugin.
 *
 * Streams the model's output token-by-token so summaries and translations
 * appear as they are generated. It bootstraps the grommunio-web environment,
 * authenticates the existing session, reads the requested message via MAPI, and
 * relays provider deltas as SSE events. It is strictly read-only (no MAPI
 * writes) and the API key — held server-side in config.php — never leaves here.
 *
 * Reached at: <webroot>/plugins/ai/php/stream.php (POST, JSON body).
 * Events: `delta` {text}, `done` {text, model}, `error` {message}.
 *
 * The client tries this endpoint first and falls back to the pluginaimodule
 * (buffered) path on any transport failure.
 */

$root = dirname(__DIR__, 3);
// LANGUAGE_DIR and other config.php paths are relative to the web root
chdir($root);
require_once $root . '/server/includes/bootstrap.php';

// The plugin's own config.php (PLUGIN_AI_* constants) is normally loaded by the
// PluginManager; this standalone entry point loads it and the libs directly.
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/lib/class.aiconfig.php';
require_once __DIR__ . '/lib/class.aiprovider.php';
require_once __DIR__ . '/lib/class.openaiprovider.php';
require_once __DIR__ . '/lib/class.anthropicprovider.php';
require_once __DIR__ . '/lib/class.aimailreader.php';
require_once __DIR__ . '/lib/class.aiprompts.php';
require_once __DIR__ . '/lib/class.airequest.php';
require_once __DIR__ . '/lib/class.aijob.php';

// This endpoint performs authenticated, potentially billable work. Requiring
// JSON prevents a foreign site from triggering it with a CORS-simple form POST.
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
	header('Allow: POST');
	http_response_code(405);

	exit;
}

$contentType = strtolower(trim(explode(';', (string) ($_SERVER['CONTENT_TYPE'] ?? ''), 2)[0]));
if ($contentType !== 'application/json') {
	http_response_code(415);

	exit;
}

// Authenticate using the existing session. A transport-level failure here makes
// the client fall back to the buffered module path.
WebAppAuthentication::authenticate();
if (!WebAppAuthentication::isAuthenticated()) {
	http_response_code(401);
	header('Content-Type: text/plain; charset=utf-8');
	echo 'Unauthorized';

	exit;
}
$mapisession = WebAppAuthentication::getMAPISession();
$GLOBALS['mapisession'] = $mapisession;

(new Language())->setLanguage($_SESSION['lang'] ?? LANG);

// Read the JSON request body.
$input = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($input)) {
	http_response_code(400);

	exit;
}
// The outcome of an earlier request of this user, for an assistant window whose
// stream broke; and a cancel, when the window was closed or asked again.
$jobId = (string) ($input['job'] ?? '');
if (!empty($input['poll']) || !empty($input['cancel'])) {
	session_write_close();
	while (ob_get_level() > 0) {
		ob_end_clean();
	}
	if (!empty($input['cancel'])) {
		AIJob::cancel((string) $mapisession->getUserName(), $jobId);
		http_response_code(204);

		exit;
	}
	$outcome = AIJob::read((string) $mapisession->getUserName(), $jobId);
	header('Content-Type: application/json; charset=utf-8');
	header('Cache-Control: no-store');
	if ($outcome === null) {
		http_response_code(404);
		echo '{}';

		exit;
	}
	echo json_encode($outcome, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);

	exit;
}

// NOTE: this script runs in the global scope, so local names must not collide
// with grommunio's globals. In particular `$entryid` would clobber the global
// EntryId helper ($GLOBALS['entryid']) that MAPISession::openMessageStore() uses.
$feature = (string) ($input['feature'] ?? '');
$storeEntryidHex = (string) ($input['store_entryid'] ?? '');
$entryidHex = (string) ($input['entryid'] ?? '');

// Release the session lock so other requests are not blocked while we stream.
session_write_close();

// Drop the output buffer started by bootstrap.php and switch to streaming.
while (ob_get_level() > 0) {
	ob_end_clean();
}
@ini_set('zlib.output_compression', '0');
ob_implicit_flush(true);

header('Content-Type: text/event-stream; charset=utf-8');
header('Cache-Control: no-cache, no-transform');
header('Connection: keep-alive');
header('X-Accel-Buffering: no');

// The request goes on when the browser goes away, and its progress and outcome
// are kept for the window to fetch (AIJob). Without an id (an older client) it
// ends with the connection, as before.
$jobSeconds = 150;
try {
	$jobSeconds = AIConfig::get()->timeout + 30;
}
catch (Throwable $e) {
	// reported below, where the configuration is read again
}
$job = AIJob::start((string) $mapisession->getUserName(), $jobId, $feature, $jobSeconds);
if ($job !== null) {
	ignore_user_abort(true);
	register_shutdown_function(static function () use ($job): void {
		$job->close();
	});
}

/**
 * Emit one SSE event and push it to the client.
 */
$emit = static function (string $event, array $data) use ($job): void {
	$job?->record($event, $data);
	echo 'event: ' . $event . "\n";
	echo 'data: ' . json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n\n";
	flush();
};

// A reasoning model sends no text while it thinks, and a request may wait in
// the service's queue first: without traffic, nginx (fastcgi_read_timeout) or a
// proxy on the way ends the quiet stream. An SSE comment every 5 s keeps it open.
$keepAlive = time();
// Checked at the same pace: once the window cancelled the request, every
// further call to the model ends at once.
$cancelled = false;
AIProvider::$onProgress = static function () use (&$keepAlive, &$cancelled, $job): bool {
	if (time() - $keepAlive >= 5) {
		echo ": keep-alive\n\n";
		flush();
		$keepAlive = time();
		$cancelled = $cancelled || ($job !== null && $job->cancelled());
	}

	return !$cancelled;
};

try {
	$config = AIConfig::get();
	if (!$config->isConfigured()) {
		$emit('error', ['message' => $config->missingReason()]);

		exit;
	}
	if (!$config->featureEnabled($feature)) {
		$emit('error', ['message' => _('This AI feature has been disabled by your administrator.')]);

		exit;
	}

	$store = false;
	$entryidBin = '';
	if (AIRequest::needsMessage($feature)) {
		$store = ($storeEntryidHex !== '' && ctype_xdigit($storeEntryidHex))
			? $mapisession->openMessageStore(hex2bin($storeEntryidHex))
			: false;
		if ($store === false || $entryidHex === '' || !ctype_xdigit($entryidHex)) {
			$emit('error', ['message' => _('No message was selected for the AI request.')]);

			exit;
		}
		$entryidBin = hex2bin($entryidHex);
	}

	if (!@set_time_limit($config->timeout + 30)) {
		error_log('Unable to extend the AI request time limit.');
	}

	$built = AIRequest::build($feature, $config, $store, $entryidBin, $input);
	$provider = AIProvider::create($config);

	$full = $provider->chatFull(
		$built['messages'],
		['model' => $built['model']],
		static function (string $piece) use ($emit): void {
			$emit('delta', ['text' => $piece]);
		}
	);

	$emit('done', ['text' => $full['text'], 'truncated' => $full['truncated'], 'model' => $built['model']]);
}
catch (AIException $e) {
	$emit('error', ['message' => $e->getMessage()]);
}
catch (Throwable $e) {
	// Log the real cause server-side for the administrator; never leak internals
	// (which could include the endpoint) to the browser.
	error_log('grommunio AI plugin (stream.php): ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
	$emit('error', ['message' => _('The AI request failed.')]);
}

exit;
