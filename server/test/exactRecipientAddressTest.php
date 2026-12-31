<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// The name check asks for an exact match of a complete address, or it would turn
// into the entry of somebody whose address contains it.
if (function_exists('mapi_msgstore_openentry')) {
	echo "Exact recipient address checks skipped with php-mapi loaded\n";

	return;
}

$sources = '';
foreach (['includes/core/class.operations.php', 'includes/modules/class.resolvenamesmodule.php'] as $file) {
	$sources .= file_get_contents(dirname(__DIR__) . '/' . $file);
}
preg_match_all('/\b((?:PR|MAPI|DT|EMS_AB|recip)_?[A-Za-z0-9_]+)\b/', $sources, $matches);
foreach (array_values(array_unique($matches[1])) as $index => $name) {
	defined($name) || define($name, $index + 100);
}

class Module {
	protected function getExecutionLockName() {}

	public function execute() {}

	public function handleException(&$e, $actionType = null, $store = null, $parententryid = null, $entryid = null, $action = null) {}
}

$GLOBALS['directory'] = [[
	PR_ENTRYID => 'joann-id', PR_ACCOUNT => 'joann@example.test', PR_DISPLAY_NAME => 'Joann', PR_SMTP_ADDRESS => 'joann@example.test',
	PR_EMAIL_ADDRESS => '/o=x/cn=joann', PR_ADDRTYPE => 'EX', PR_SEARCH_KEY => 'key', PR_OBJECT_TYPE => MAPI_MAILUSER,
	PR_EMS_AB_PROXY_ADDRESSES => ['SMTP:joann@example.test', 'smtp:info@example.test'],
]];

if (!function_exists('mapi_ab_resolvename')) {
	class MAPIException extends Exception {
		public function setHandled() {}
	}

	function mapi_ab_resolvename($ab, $names, $flags) {
		foreach ($GLOBALS['directory'] as $entry) {
			$own = array_merge([$entry[PR_DISPLAY_NAME], $entry[PR_EMAIL_ADDRESS]], preg_replace('/^smtp:/i', '', $entry[PR_EMS_AB_PROXY_ADDRESSES]));
			$needle = strtolower(current($names[0]));
			$found = $flags === EMS_AB_ADDRESS_LOOKUP ? in_array($needle, array_map('strtolower', $own), true) : stripos(implode(' ', $own), $needle) !== false;
			if ($found) {
				return [$entry];
			}
		}

		throw new MAPIException('Not found', MAPI_E_NOT_FOUND);
	}
	function mapi_ab_openentry($ab, $entryid) {
		return $entryid;
	}
	function mapi_createoneoff($name, $type, $address) {
		return "oneoff:{$address}";
	}
}

require_once dirname(__DIR__) . '/includes/core/class.operations.php';
require_once dirname(__DIR__) . '/includes/modules/class.resolvenamesmodule.php';

$GLOBALS['operations'] = new Operations();
$GLOBALS['entryid'] = new class {
	public function hasContactProviderGUID($entryid) {
		return false;
	}
};

$resolver = new class extends ResolveNamesModule {
	public function __construct() {}

	public function searchContactsFolders($ab, $ab_dir, $searchstr, &$rows) {}
};

foreach ([
	// typed address, address type of the request, resolved address
	['joann@example.test', 'SMTP', 'joann@example.test'],
	['JOANN@example.test', 'SMTP', 'joann@example.test'],
	['info@example.test', 'SMTP', 'info@example.test'],
	['info@example.test', 'EX', 'joann@example.test'],
	['ann@example.test', 'SMTP', 'ann@example.test'],
	['joann@example.te', 'SMTP', 'joann@example.te'],
	['joann@example', 'SMTP', 'joann@example.test'],
	['joan', 'SMTP', 'joann@example.test'],
	['ann@example.test', 'EX', null],
] as [$typed, $type, $resolved]) {
	$result = $resolver->searchAddressBook('addressbook', 'dir', ['display_name' => $typed, 'email_address' => $typed, 'address_type' => $type], false);
	if (array_column($result, 'smtp_address') !== ($resolved === null ? [] : [$resolved])) {
		throw new RuntimeException("{$typed} ({$type}): resolved to " . json_encode(array_column($result, 'smtp_address')));
	}
}

echo "Exact recipient address checks passed\n";
