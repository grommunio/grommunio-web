<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// The meeting invitation condition is written as Outlook writes it and read back in its variants.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Rules meeting condition client checks skipped without node\n";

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
			extend: function(base, proto) { var c = function() {}; c.prototype = Object.assign(Object.create(base.prototype), proto); return c; },
			reg: function() {},
			isEmpty: function(v) { return v === null || typeof v === 'undefined' || v === ''; },
			isObject: function(v) { return Object.prototype.toString.call(v) === '[object Object]'; },
			Container: function() {}
		};
		Array.prototype.clone = function() { return this.slice(); };
		var Grommunio = { core: { Enum: { create: function(o) { return o; } } } };
	`, ctx);
	for (const file of ['core/mapi/Restrictions.js', 'core/data/RestrictionFactory.js', 'common/rules/data/ConditionFlags.js',
		'common/rules/data/RulesData.js', 'common/rules/dialogs/BaseContainer.js']) {
		vm.runInContext(fs.readFileSync(client + '/' + file, 'utf8'), ctx, {filename: file});
	}
	const G = vm.runInContext('Grommunio', ctx);
	const flags = G.common.rules.data.ConditionFlags;
	const base = Object.create(G.common.rules.dialogs.BaseContainer.prototype);
	const flagOf = (condition) => base.getConditionFlagFromCondition(condition);

	const request = 'IPM.Schedule.Meeting.Request';
	const canceled = 'IPM.Schedule.Meeting.Canceled';
	const content = (value, fuzzy = 0x10002, tag = 'PR_MESSAGE_CLASS') => [3, {2: fuzzy, 6: tag, 0: {[tag]: value}}];
	const property = (value, relop = 4) => [4, {1: relop, 6: 'PR_MESSAGE_CLASS', 0: {PR_MESSAGE_CLASS: value}}];

	const built = G.common.rules.data.RulesData.getConditionRestriction()[flags.MEETING_REQUEST]();
	assert.equal(JSON.stringify(built), JSON.stringify([1, [content(request), content(canceled)]]));
	assert.equal(flagOf(built), flags.MEETING_REQUEST);
	// as it comes back from the server, below the RES_NOT of an exception
	assert.equal(flagOf(JSON.parse(JSON.stringify([2, built]))[1]), flags.MEETING_REQUEST);

	for (const condition of [
		[1, [content(canceled), content(request)]],
		[1, [content(request.toUpperCase(), 0), content(canceled.toLowerCase(), 1)]],
		[1, [property(request), property(canceled)]],
		[1, [property(canceled), content(request)]]
	]) {
		assert.equal(flagOf(condition), flags.MEETING_REQUEST);
	}

	for (const condition of [
		content(request),
		[1, [content(request)]],
		[1, [content(canceled + ',' + request)]],
		[1, [content(request), content(request)]],
		[1, [content(request), content(canceled), content(request)]],
		[1, [content(request), content(canceled), content('IPM.Schedule.Meeting.Resp.Pos')]],
		[1, [content(request), content('IPM.Schedule.Meeting.Resp')]],
		[1, [content(request + '.Custom'), content(canceled)]],
		[1, [property(request, 5), property(canceled, 5)]],
		[1, [content(request, 0x10002, 'PR_ORIG_MESSAGE_CLASS'), content(canceled, 0x10002, 'PR_ORIG_MESSAGE_CLASS')]],
		[1, [content(request), [8, {6: 'PR_MESSAGE_CLASS'}]]],
		[1, [content(request), [3, {2: 0x10002, 6: 'PR_MESSAGE_CLASS'}]]],
		[1, [content(request), content('word', 0x10001, 'PR_SUBJECT')]]
	]) {
		assert.equal(flagOf(condition), flags.UNKNOWN);
	}

	assert.equal(flagOf([1, [content('a', 0x10001, 'PR_SUBJECT'), content('b', 0x10001, 'PR_SUBJECT')]]), flags.SUBJECT_WORDS);
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $rc);
if ($rc !== 0) {
	fwrite(STDERR, implode("\n", $out) . "\n");

	exit(1);
}

echo "Rules meeting condition client checks passed\n";
