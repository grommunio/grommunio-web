<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace SuggestPersonalDistlistTest;

if (extension_loaded('mapi')) {
	echo "Personal distribution list suggestion checks skipped with php-mapi loaded\n";

	return;
}

defined('PR_EC_RECIPIENT_HISTORY_JSON') || define('PR_EC_RECIPIENT_HISTORY_JSON', 1);
defined('ENABLE_DIRECTORY_SUGGESTIONS') || define('ENABLE_DIRECTORY_SUGGESTIONS', true);

class Written {
	public static array $history = [];
}

abstract class ModuleStub {
	public function __construct($id, $data) {}

	protected function getExecutionLockName() {}

	public function execute() {}

	public function sendFeedback($success) {}
}

class SessionStub {
	public function getDefaultMessageStore() {
		return null;
	}

	public function get($path, $default = null) {
		return $default;
	}
}

$source = file_get_contents(dirname(__DIR__) . '/includes/modules/class.suggestemailaddressmodule.php');
$source = preg_replace('/^<\?php/', '', $source);
eval('namespace SuggestPersonalDistlistTest;
	use Override;
	function writeMapiPropStream($store, $tag, $value) { Written::$history = json_decode($value, true)["recipients"]; }
	function mapi_savechanges($store) {}
	class_alias(ModuleStub::class, "SuggestPersonalDistlistTest\Module");' . $source);

class SuggestModule extends suggestEmailAddressModule {
	public function getPersonalDistLists($query, $limit, $already) {
		return [['display_name' => 'Team own', 'smtp_address' => '', 'address_type' => 'MAPIPDL']];
	}

	public function getDirectoryRecipients($query, $limit, $known) {
		return array_map(fn ($i) => ['display_name' => "Team {$i}", 'smtp_address' => "team{$i}@example.com", 'address_type' => 'EX'], range(1, $limit));
	}
}

$saved = array_intersect_key($GLOBALS, ['mapisession' => 1, 'settings' => 1]);
$GLOBALS['mapisession'] = $GLOBALS['settings'] = new SessionStub();

try {
	$module = new SuggestModule(0, []);

	$results = $module->getRecipientList(['query' => 'team'], [])['results'];
	$names = array_column($results, 'display_name');
	if (count($names) !== 10 || !in_array('Team own', $names, true)) {
		throw new \RuntimeException('A full directory hides the own distribution list: ' . implode(', ', $names));
	}
	if (array_column($results, 'id') !== range(1, 10)) {
		throw new \RuntimeException('Suggestion ids are not consecutive');
	}

	$list = fn ($name) => ['display_name' => $name, 'email_address' => $name, 'smtp_address' => '', 'address_type' => 'MAPIPDL'];
	$history = ['recipients' => [$list('Team A'), $list('Team B'),
		['display_name' => 'User', 'email_address' => 'user', 'smtp_address' => 'user@example.com', 'address_type' => 'EX']]];
	$module->deleteRecipient($list('Team A'), $history);
	if (array_column(Written::$history, 'display_name') !== ['Team B', 'User']) {
		throw new \RuntimeException('Deleting a list left: ' . implode(', ', array_column(Written::$history, 'display_name')));
	}
	$module->deleteRecipient(['email_address' => 'other', 'smtp_address' => 'user@example.com'], $history);
	if (array_column(Written::$history, 'display_name') !== ['Team A', 'Team B']) {
		throw new \RuntimeException('Deleting by SMTP address failed');
	}
}
finally {
	unset($GLOBALS['mapisession'], $GLOBALS['settings']);
	foreach ($saved as $key => $value) {
		$GLOBALS[$key] = $value;
	}
}

echo "Personal distribution list suggestion checks passed\n";
