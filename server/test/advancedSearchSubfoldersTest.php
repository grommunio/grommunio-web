<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// A search without a search folder (public or shared store) covers the chosen
// folder and its subfolders, or the inbox and its subfolders when the chosen
// folder cannot be opened.
if (function_exists('mapi_msgstore_openentry')) {
	echo "Advanced search subfolder checks skipped with php-mapi loaded\n";

	return;
}

defined('BASE_PATH') || define('BASE_PATH', dirname(__DIR__, 2) . '/');
defined('PR_ENTRYID') || define('PR_ENTRYID', 0x0FFF0102);
defined('MAPI_DEFERRED_ERRORS') || define('MAPI_DEFERRED_ERRORS', 0x8);
defined('CONVENIENT_DEPTH') || define('CONVENIENT_DEPTH', 0x1);
defined('SENSITIVITY_PRIVATE') || define('SENSITIVITY_PRIVATE', 2);
defined('ZARAFA_STORE_DELEGATE_GUID') || define('ZARAFA_STORE_DELEGATE_GUID', 'delegate-provider');

if (!class_exists('GrommunioException')) {
	class GrommunioException extends Exception {}
}
if (!class_exists('SQLite3')) {
	class SQLite3 {}
}

if (!function_exists('mapi_msgstore_openentry')) {
	class MAPIException extends Exception {
		public function setHandled() {}
	}

	function mapi_msgstore_openentry($store, $entryid = null) {
		if (in_array($entryid, $GLOBALS['unreadable'], true)) {
			throw new MAPIException('not found');
		}

		return 'folder:' . $entryid;
	}

	function mapi_msgstore_getreceivefolder($store) {
		return 'folder:inbox';
	}

	function mapi_getprops($object, $properties = null) {
		return [PR_ENTRYID => substr((string) $object, 7)];
	}

	function mapi_folder_gethierarchytable($folder, $flags = 0) {
		return substr((string) $folder, 7);
	}

	function mapi_table_queryallrows($table, $properties = []) {
		return array_map(fn ($child) => [PR_ENTRYID => $child], $GLOBALS['children'][$table] ?? []);
	}
}

require_once dirname(__DIR__) . '/includes/modules/class.module.php';
require_once dirname(__DIR__) . '/includes/modules/class.listmodule.php';
require_once dirname(__DIR__) . '/includes/modules/class.advancedsearchlistmodule.php';

$GLOBALS['operations'] = new class {
	public $searched = [];

	public function getTable($store, $entryid, $properties, $sort, $start, $limit, $restriction) {
		$this->searched[] = $entryid;

		return ['item' => [['entryid' => $entryid, 'props' => []]]];
	}
};
$GLOBALS['entryid'] = new class {
	public function createMsgStoreEntryIdObj($entryid) {
		return [];
	}
};
$GLOBALS['PluginManager'] = new class {
	public function triggerHook($name, $data) {}
};
$GLOBALS['bus'] = new class {
	public function addData($data) {}
};

$GLOBALS['children'] = ['inbox' => ['inbox/a', 'inbox/b'], 'subtree' => ['inbox', 'sent']];

function searchedFolders($entryid, $subfolders) {
	$GLOBALS['operations']->searched = [];
	$module = (new ReflectionClass('AdvancedSearchListModule'))->newInstanceWithoutConstructor();
	$module->properties = [];
	$module->sort = [];
	$module->start = 0;
	$module->responseData = [];
	$module->messageList('store', $entryid, ['store_entryid' => '00', 'subfolders' => $subfolders], 'search');

	return $GLOBALS['operations']->searched;
}

function assertSearched($expected, $actual, $message) {
	if ($expected !== $actual) {
		throw new RuntimeException($message . ': ' . json_encode($actual));
	}
}

$GLOBALS['unreadable'] = [];
assertSearched(['inbox'], searchedFolders('inbox', false), 'A search without subfolders left its folder');
assertSearched(['inbox', 'inbox/a', 'inbox/b'], searchedFolders('inbox', true), 'A search with subfolders skipped its folder');

$GLOBALS['unreadable'] = ['subtree'];
assertSearched(['inbox', 'inbox/a', 'inbox/b'], searchedFolders('subtree', true), 'An unreadable folder did not fall back to the inbox');

echo "Advanced search subfolder checks passed\n";
