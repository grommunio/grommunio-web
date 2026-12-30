<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// The row count of a list is read before a multi-instance sort, which reports one
// row per value afterwards. Before any other sort it must not be read: the server
// would load the whole unsorted table for it, and then once more sorted.
if (function_exists('mapi_msgstore_openentry')) {
	echo "Table row count checks skipped with php-mapi loaded\n";

	return;
}

foreach ([
	'PR_SUBJECT' => 0x0037001F, 'PR_NORMALIZED_SUBJECT' => 0x0E1D001F, 'PR_MESSAGE_DELIVERY_TIME' => 0x0E060040,
	'PR_ENTRYID' => 0x0FFF0102, 'TABLE_SORT_DESCEND' => 1, 'TBL_BATCH' => 2, 'MV_INSTANCE' => 0x2000, 'MAPI_DEFERRED_ERRORS' => 0x8,
] as $name => $value) {
	defined($name) || define($name, $value);
}

// 5 items; sorted per value of a multi-value property they are 7 rows
if (!function_exists('mapi_msgstore_openentry')) {
	function mapi_msgstore_openentry($store, $entryid = null) {
		return 'folder';
	}

	function mapi_folder_getcontentstable($folder, $flags = 0) {
		return 'table';
	}

	function mapi_table_sort($table, $sort, $flags = 0) {
		$GLOBALS['tableCalls'][] = 'sort';
		$GLOBALS['instances'] = ((int) array_key_first($sort) & MV_INSTANCE) === MV_INSTANCE;
	}

	function mapi_table_getrowcount($table) {
		$GLOBALS['tableCalls'][] = 'count';

		return $GLOBALS['instances'] ? 7 : 5;
	}

	function mapi_table_queryrows($table, $properties = [], $start = 0, $count = 0) {
		$GLOBALS['tableCalls'][] = 'rows';

		return [];
	}
}

require_once dirname(__DIR__) . '/includes/core/class.operations.php';

foreach ([
	'no sort' => [[], ['rows', 'count']],
	'sort by date' => [[PR_MESSAGE_DELIVERY_TIME => TABLE_SORT_DESCEND], ['sort', 'rows', 'count']],
	'sort by subject' => [[PR_SUBJECT => TABLE_SORT_DESCEND], ['sort', 'rows', 'count']],
	'sort by category' => [[0x8001301F => TABLE_SORT_DESCEND], ['count', 'sort', 'rows']],
] as $case => [$sort, $expected]) {
	$GLOBALS['tableCalls'] = [];
	$GLOBALS['instances'] = false;
	$data = (new Operations())->getTable('store', 'folder', [], $sort, 0, 50);
	if ($data['page']['totalrowcount'] !== 5) {
		throw new RuntimeException("{$case}: {$data['page']['totalrowcount']} items reported instead of 5.");
	}
	if (array_values(array_unique($GLOBALS['tableCalls'])) !== $expected) {
		throw new RuntimeException("{$case}: calls in the order " . implode(', ', $GLOBALS['tableCalls']) . '.');
	}
}

echo "Table row count checks passed\n";
