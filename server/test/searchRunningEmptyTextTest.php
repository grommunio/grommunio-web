<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// An empty grid tells a running search from a search that found nothing.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Search running empty text checks skipped without node\n";

	return;
}

$client = dirname(__DIR__, 2) . '/client/grommunio';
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
			emptyFn: function() {},
			reg: function() {},
			grid: {}
		};
		Ext.grid.GroupingView = function(config) { Ext.apply(this, config); };
		Ext.grid.GroupingView.prototype = {
			constructor: Ext.grid.GroupingView,
			addEvents: function() {},
			initData: function(store) { this.ds = store; },
			applyEmptyText: function() {
				if (!this.hasRows()) { this.mainBody.update('<div class="x-grid-empty">' + this.emptyText + '</div>'); }
			}
		};
		var Grommunio = { core: { Actions: { list: 'list', search: 'search', updatesearch: 'updatesearch' }, data: {} } };
		Grommunio.core.data.IPMStore = function() {};
		window.Grommunio = Grommunio;
	`, ctx);
	for (const file of ['core/data/ListModuleStore.js', 'common/ui/grid/GridView.js']) {
		vm.runInContext(fs.readFileSync(client + '/' + file, 'utf8'), ctx, {filename: file});
	}
	const G = vm.runInContext('Grommunio', ctx);

	const executing = new Set();
	const listeners = {};
	const store = Object.assign(Object.create(G.core.data.ListModuleStore.prototype), {
		searchResultsPartial: false,
		isExecuting: (action) => executing.has(action),
		on: (name, fn, scope) => { listeners[name] = fn.bind(scope); },
		un: (name) => { delete listeners[name]; },
	});
	const view = new G.common.ui.grid.GridView({});
	let shown = null;
	Object.assign(view, {
		grid: {store},
		mainBody: {update: (html) => { shown = html; }},
		hasRows: () => false,
	});
	view.initData(store);
	const text = () => { shown = null; view.applyEmptyText(); return shown; };
	const searching = '<div class="x-grid-empty"><div class="emptytext">Searching…</div></div>';
	const empty = '<div class="x-grid-empty"><div class="emptytext">There are no items to show in this list</div></div>';

	executing.add('search');
	assert.equal(text(), searching, 'the first search request shows the search running');
	executing.delete('search');
	store.searchResultsPartial = true;
	assert.equal(text(), searching, 'a running search without results yet shows the search running');
	executing.add('updatesearch');
	assert.equal(text(), searching, 'polling a running search shows the search running');
	executing.delete('updatesearch');
	store.searchResultsPartial = false;
	assert.equal(text(), empty, 'a finished search without results shows the empty list');
	executing.add('list');
	assert.equal(text(), null, 'reloading the results leaves the text alone');
	executing.delete('list');

	store.searchResultsPartial = true;
	text();
	store.searchResultsPartial = false;
	shown = null;
	listeners.stopsearch(store, {});
	assert.equal(shown, empty, 'stopping a search replaces the running text');

	view.hasRows = () => true;
	store.searchResultsPartial = true;
	assert.equal(text(), null, 'results found so far are kept');

	view.hasRows = () => false;
	view.grid.store = {isExecuting: () => false};
	assert.equal(text(), empty, 'a store without searches shows the empty list');
	console.log('ok');
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $status);
if ($status !== 0 || end($out) !== 'ok') {
	throw new RuntimeException("Search running empty text checks failed:\n" . implode("\n", $out));
}
echo "Search running empty text checks passed\n";
