<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

if (extension_loaded('mapi')) {
	echo "Empty folder checks skipped with php-mapi loaded\n";

	return;
}

$constants = ['DEL_ASSOCIATED', 'DELETE_HARD_DELETE', 'MAPI_ASSOCIATED', 'MAPI_DEFERRED_ERRORS', 'PR_ENTRYID', 'PR_STORE_ENTRYID'];
foreach ($constants as $index => $constant) {
	defined($constant) || define($constant, 1 << $index);
}

if (!function_exists('mapi_folder_emptyfolder')) {
	$GLOBALS['calls'] = [];

	function mapi_msgstore_openentry($store, $entryid) {
		return $entryid;
	}

	function mapi_getprops($folder, $tags) {
		return [PR_ENTRYID => $folder, PR_STORE_ENTRYID => 'store'];
	}

	function mapi_folder_emptyfolder($folder, $flags) {
		$GLOBALS['calls'][] = ['emptyfolder', $flags];

		return true;
	}

	function mapi_folder_getcontentstable($folder, $flags) {
		return ($flags & MAPI_ASSOCIATED) ? ['hidden'] : ['a', 'b'];
	}

	function mapi_table_queryallrows($table, $tags) {
		return array_map(fn ($entryid) => [PR_ENTRYID => $entryid], $table);
	}

	function mapi_folder_deletemessages($folder, $entryids, $flags) {
		$GLOBALS['calls'][] = ['deletemessages', $flags, $entryids];

		return true;
	}
}

require_once dirname(__DIR__) . '/includes/core/class.operations.php';

$operations = new Operations();
$expected = [
	[false, true, ['emptyfolder', 0]],
	[true, true, ['emptyfolder', DELETE_HARD_DELETE]],
	[false, false, ['deletemessages', 0, ['a', 'b']]],
	[true, false, ['deletemessages', DELETE_HARD_DELETE, ['a', 'b']]],
];

foreach ($expected as [$hardDelete, $emptySubFolders, $call]) {
	$GLOBALS['calls'] = [];
	$props = [];
	if ($operations->emptyFolder('store', 'folder', $props, $hardDelete, $emptySubFolders) !== true || $props[PR_ENTRYID] !== 'folder') {
		throw new RuntimeException('Emptying a folder was not reported as done.');
	}
	if ($GLOBALS['calls'] !== [$call]) {
		throw new RuntimeException('Emptying a folder must delete its normal messages only: ' . json_encode($GLOBALS['calls']));
	}
}

echo "Empty folder checks passed\n";
