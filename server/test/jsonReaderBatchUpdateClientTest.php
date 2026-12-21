<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Every record of a batch is answered on its own, and each answer updates its own record.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Batch update client checks skipped without node\n";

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
		var Ext = {
			namespace: function(ns) { var o = window; ns.split('.').forEach(function(p) { o = o[p] = o[p] || {}; }); },
			extend: function(base, proto) { var c = proto.constructor; c.prototype = Object.assign(Object.create(base.prototype), proto); return c; },
			apply: Object.assign,
			isDefined: function(v) { return typeof v !== 'undefined'; },
			isString: function(v) { return typeof v === 'string'; },
			isObject: function(v) { return !!v && typeof v === 'object' && !Array.isArray(v); },
			each: function(list, fn, scope) { for (var i = 0; i < list.length; i++) { if (fn.call(scope, list[i], i, list) === false) { return i; } } },
			iterate: function(o, fn, scope) { Object.keys(o).forEach(function(key) { fn.call(scope, key, o[key], o); }); },
			data: { JsonReader: function() {} }
		};
		Ext.data.JsonReader.prototype.isData = function(data) { return Ext.isObject(data) && Object.keys(data).length > 0; };
		var Grommunio = { core: { EntryId: { compareEntryIds: function(a, b) { return typeof a === 'string' && a === b; } } } };
	`, ctx);
	vm.runInContext(fs.readFileSync(client + '/core/data/JsonReader.js', 'utf8'), ctx, {filename: 'core/data/JsonReader.js'});

	const reader = Object.create(vm.runInContext('Grommunio.core.data.JsonReader', ctx).prototype);
	reader.meta = {idProperty: 'entryid'};
	const record = (entryid, subject) => ({
		data: {entryid: entryid, subject: subject},
		commits: 0,
		get: function(name) { return this.data[name]; },
		supportsSubStore: () => false,
		commit: function() { this.commits++; }
	});
	const state = (list) => list.map((r) => [r.data.entryid, r.data.subject, r.commits].join('/'));

	// the answers arrive one by one, in any order
	let batch = [record('AA', 'a'), record('BB', 'b'), record('CC', 'c')];
	reader.update(batch, [{entryid: 'BB', props: {subject: 'b2'}}]);
	assert.deepEqual(state(batch), ['AA/a/0', 'BB/b2/1', 'CC/c/0']);
	reader.update(batch, [{entryid: 'AA', props: {subject: 'a2'}}]);
	reader.update(batch, [{entryid: 'CC', props: {subject: 'c2'}}]);
	assert.deepEqual(state(batch), ['AA/a2/1', 'BB/b2/1', 'CC/c2/1']);

	// an answer without an item commits the batch
	batch = [record('AA', 'a'), record('BB', 'b')];
	reader.update(batch, []);
	assert.deepEqual(state(batch), ['AA/a/1', 'BB/b/1']);
	reader.update(batch, [{entryid: 'ZZ', props: {subject: 'z'}}]);
	assert.deepEqual(state(batch), ['AA/a/2', 'BB/b/2']);

	// one answer for the whole batch is applied in order
	batch = [record('AA', 'a'), record('BB', 'b')];
	reader.update(batch, [{entryid: 'AA', props: {subject: 'a2'}}, {entryid: 'BB', props: {subject: 'b2'}}]);
	assert.deepEqual(state(batch), ['AA/a2/1', 'BB/b2/1']);

	// a single record takes its answer as before
	batch = [record('AA', 'a')];
	reader.update(batch, [{entryid: 'AA', props: {subject: 'a2'}}]);
	reader.update(batch[0], {entryid: 'AA', props: {subject: 'a3'}});
	assert.deepEqual(state(batch), ['AA/a3/2']);
	console.log('OK');
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $rc);
if ($rc !== 0) {
	fwrite(STDERR, implode("\n", $out) . "\n");

	exit(1);
}

echo "Batch update client checks passed\n";
