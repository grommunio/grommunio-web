<?php

/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// A failed search ends on the client and says so in the result list.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Search failure checks skipped without node\n";

	return;
}

$root = dirname(__DIR__, 2);
$module = file_get_contents($root . '/server/includes/modules/class.advancedsearchlistmodule.php');
if (!preg_match('/compareEntryIds\(.*\$todoListEntryId.*\{\s+parent::messageList\(\$store, \$entryid, \$action, "search"\);/', $module)) {
	throw new RuntimeException('A search in the To-do list is not answered as a search');
}
foreach (['catch (MAPIException|SearchException $e)', '$this->sendSearchFailure($e, $action, $actionType);'] as $needle) {
	if (!str_contains($module, $needle)) {
		throw new RuntimeException("The search module does not report failures: {$needle}");
	}
}

$script = <<<'JS'
	const fs = require('node:fs');
	const vm = require('node:vm');
	const assert = require('node:assert/strict');
	const client = process.argv[1];
	const ctx = {console};
	ctx.window = ctx;
	vm.createContext(ctx);
	vm.runInContext(`
		var _ = function(s) { return s; };
		var Ext = {
			namespace: function(ns) { var o = window; ns.split('.').forEach(function(p) { o = o[p] = o[p] || {}; }); },
			extend: function(base, proto) {
				var c = proto.hasOwnProperty('constructor') ? proto.constructor : function() { return base.apply(this, arguments); };
				c.prototype = Object.assign(Object.create(base.prototype), proto);
				c.superclass = base.prototype;
				return c;
			},
			apply: function(o, c) { return Object.assign(o, c); },
			applyIf: function(o, c) { for (var k in c) { if (o[k] === undefined) { o[k] = c[k]; } } return o; },
			isFunction: function(v) { return typeof v === 'function'; },
			isDefined: function(v) { return v !== undefined; },
			isEmpty: function(v) { return v === undefined || v === null || v === ''; },
			util: { Format: { htmlEncode: function(v) { return v.replace(/&/g, '&amp;').replace(/</g, '&lt;'); } } },
			emptyFn: function() {},
			reg: function() {},
			grid: {}
		};
		Ext.grid.GroupingView = function(config) { Ext.apply(this, config); };
		Ext.grid.GroupingView.prototype = {
			constructor: Ext.grid.GroupingView,
			addEvents: function() {},
			applyEmptyText: function() { this.mainBody.update(this.emptyText); }
		};
		var Grommunio = { core: {
			Actions: { list: 'list', search: 'search', updatesearch: 'updatesearch' },
			data: {},
			mapi: { Search: { TWIR_TOTALLY: 0x1000000, isSearchRunning: function(s) { return (s & 1) === 1; } } }
		} };
		Grommunio.core.data.IPMStore = function() {};
		Grommunio.core.data.IPMStore.prototype.loadRecords = function() {};
		var container = { getSettingsModel: function() { return { get: function() { return 50; } }; } };
		window.Grommunio = Grommunio;
	`, ctx);
	for (const file of ['core/data/ListModuleStore.js', 'common/ui/grid/GridView.js']) {
		vm.runInContext(fs.readFileSync(client + '/' + file, 'utf8'), ctx, {filename: file});
	}
	const G = vm.runInContext('Grommunio', ctx);

	let events = [];
	const store = Object.assign(Object.create(G.core.data.ListModuleStore.prototype), {
		searchResultsPartial: true,
		isExecuting: () => false,
		getCount: () => 0,
		fireEvent: (name) => { events.push(name); },
		setSearchEntryId: (id) => { store.searchFolderEntryId = id; },
		setSearchStoreEntryId: () => {},
	});
	const view = new G.common.ui.grid.GridView({});
	let shown = null;
	Object.assign(view, {grid: {store}, mainBody: {update: (html) => { shown = html; }}, hasRows: () => false});

	store.loadRecords({}, {add: true}, true, {search_meta: {searchstate: 0, results: 0, error: 'a <b> failed'}});
	assert.deepEqual(events, ['beforeupdatesearch', 'datachanged'], 'the search ends and an empty grid is refreshed');
	assert.equal(store.isSearchRunning(), false, 'a failed search does not run on');
	assert.equal(store.searchFolderEntryId, undefined, 'a failed search has no search folder');
	view.applyEmptyText();
	assert.equal(shown, '<div class="x-grid-empty"><div class="emptytext">a &lt;b> failed</div></div>', 'the message is shown encoded');

	shown = null;
	view.hasRows = () => true;
	view.applyEmptyText();
	assert.equal(shown, null, 'results found before the failure are kept');

	view.hasRows = () => false;
	store.loadRecords({}, {}, true, {search_meta: {searchstate: 0, results: 0}});
	view.applyEmptyText();
	assert.equal(shown, view.emptyText, 'the next search without results shows the empty list again');
	console.log('ok');
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($root . '/client/grommunio') . ' 2>&1', $out, $status);
if ($status !== 0 || end($out) !== 'ok') {
	throw new RuntimeException("Search failure checks failed:\n" . implode("\n", $out));
}
echo "Search failure checks passed\n";
