<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// The body of a time proposal is HTML: the comment is encoded, translated text is not encoded twice.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Propose new time body checks skipped without node\n";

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
		var encode = function(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
		var _ = function(s) { return encode(s === 'New Meeting Time Proposed' ? 'Time & date' : s); };
		var noop = function() {};
		var Ext = {
			namespace: function(ns) { var o = window; ns.split('.').forEach(function(p) { o = o[p] = o[p] || {}; }); },
			extend: function(base, proto) { var c = function() {}; c.prototype = Object.assign(Object.create(base.prototype), proto); return c; },
			util: { Format: { htmlEncode: encode } }
		};
		var Grommunio = { core: {
			mapi: new Proxy({}, { get: function() { return {}; } }),
			data: { MessageRecord: noop, RecordFactory: { addFieldToMessageClass: noop, addListenerToMessageClass: noop, setBaseClassToMessageClass: noop } }
		} };
		Date.prototype.formatDefaultTime = function() { return 'D' + this.getTime(); };
	`, ctx);
	vm.runInContext(fs.readFileSync(client + '/calendar/AppointmentRecord.js', 'utf8'), ctx, {filename: 'calendar/AppointmentRecord.js'});
	const propose = vm.runInContext('(function(comment) { return new Grommunio.calendar.AppointmentRecord().generateProposeNewTimeBody(comment, new Date(1), new Date(2)); })', ctx);
	const proposal = '-----------<br>Time &amp; date:<br>D1 - D2<br>';

	assert.equal(propose('a <b>b</b> & c\nd'), 'a &lt;b&gt;b&lt;/b&gt; &amp; c<br>d<br><br><br>' + proposal);
	assert.equal(propose(''), proposal);
	assert.equal(propose('  \n '), proposal);
	assert.equal(propose('\u200B \n'), proposal);
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $rc);
if ($rc !== 0) {
	fwrite(STDERR, implode("\n", $out) . "\n");

	exit(1);
}

echo "Propose new time body client checks passed\n";
