<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// The search results carry the mail shortcuts once, and they respond to mails only.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Search item key client checks skipped without node\n";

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
		var keyCodes = 0;
		Function.prototype.createDelegate = function(scope) { return this.bind(scope); };
		var Ext = {
			namespace: function(ns) { var o = window; ns.split('.').forEach(function(p) { o = o[p] = o[p] || {}; }); },
			extend: function(base, proto) { var c = proto.constructor; c.prototype = Object.assign(Object.create(base.prototype), proto); return c; },
			isDefined: function(v) { return typeof v !== 'undefined'; },
			isFunction: function(v) { return typeof v === 'function'; },
			isString: function(v) { return typeof v === 'string'; },
			isEmpty: function(v) { return v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length); },
			applyIf: function(o, c) { for (var p in c) { if (o[p] === undefined) { o[p] = c[p]; } } return o; },
			apply: function(o, c, defaults) { return Object.assign(o, defaults, c); },
			emptyFn: function() {},
			util: { MixedCollection: function() {} },
			EventObject: new Proxy({}, { get: function(codes, name) { return codes[name] || (codes[name] = ++keyCodes); } })
		};
		var Grommunio = {
			advancesearch: { AdvanceSearchContextModel: function() {} },
			core: { mapi: { FlagStatus: { cleared: 0, completed: 1, flagged: 2 }, FlagIcon: { clear: 0, red: 6 } } },
			mail: { data: { ActionTypes: { REPLY: 'reply', REPLYALL: 'reply_all', FORWARD: 'forward', EDIT_AS_NEW: 'edit_as_new' } }, Actions: {} }
		};
	`, ctx);
	for (const file of ['core/KeyMapMgr.js', 'common/KeyMapping.js', 'mail/KeyMapping.js']) {
		vm.runInContext(fs.readFileSync(client + '/' + file, 'utf8'), ctx, {filename: file});
	}
	const G = vm.runInContext('Grommunio', ctx);
	const E = vm.runInContext('Ext.EventObject', ctx);
	const combo = (b) => [[].concat(b.key).join(','), !!b.ctrl, !!b.alt, !!b.shift].join('/');
	const responses = [[E.R, true, false], [E.R, true, true], [E.F, true, false], [E.E, true, false]].map((c) => c.join('/') + '/false');
	const toggles = [[E.U, true, true], [E.G, true, true]].map((c) => c.join('/') + '/false');

	for (const [mapId, keys] of [['grid.mapimessage.search', responses.concat(toggles)], ['previewpanel.searchresult', responses]]) {
		const bindings = Array.from(G.core.KeyMapMgr.getKeyBindings(mapId));
		const combos = bindings.map(combo);
		assert.equal(new Set(combos).size, combos.length, mapId);
		for (const key of keys) {
			assert.equal(combos.includes(key), true, mapId + ' ' + key);
			assert.equal(bindings[combos.indexOf(key)].basic, undefined);
		}
		assert.equal(combos.includes(E.CONTEXT_MENU + '/false/false/false'), false);
	}
	assert.equal(Array.from(G.core.KeyMapMgr.getKeyBindings('grid.mapimessage.mail'), combo).includes(E.CONTEXT_MENU + '/false/false/false'), true);

	const opened = [];
	G.mail.Actions.openCreateMailResponseContent = (record, model, type) => opened.push(record.cls + ' ' + type);
	const record = (cls) => ({
		cls,
		isMessageClass: (classes) => classes.some((name) => cls.toUpperCase().startsWith(name.toUpperCase()))
	});
	const search = new G.advancesearch.AdvanceSearchContextModel();
	const grid = (rec, model) => ({ model, getSelectionModel: () => ({ getSelected: () => rec }) });
	const keys = G.mail.KeyMapping;

	for (const cls of ['IPM.Appointment', 'IPM.Contact', 'IPM.DistList', 'IPM.Task', 'IPM.StickyNote']) {
		for (const handler of ['onReplyMail', 'onReplyAllMail', 'onForwardMail', 'onEditAsNewMail']) {
			keys[handler](0, {}, grid(record(cls), search));
			keys[handler](0, {}, { model: search, record: record(cls) });
		}
	}
	keys.onReplyMail(0, {}, grid(undefined, search));
	keys.onReplyMail(0, {}, { model: search, record: null });
	assert.deepEqual(opened, []);

	keys.onReplyMail(0, {}, grid(record('IPM.Note'), search));
	keys.onReplyAllMail(0, {}, grid(record('IPM.Note.SMIME.MultipartSigned'), search));
	keys.onForwardMail(0, {}, { model: search, record: record('IPM.Schedule.Meeting.Request') });
	keys.onEditAsNewMail(0, {}, { model: search, record: record('REPORT.IPM.Note.NDR') });
	keys.onReplyMail(0, {}, grid(record('IPM.Appointment'), {}));
	assert.deepEqual(opened, [
		'IPM.Note reply', 'IPM.Note.SMIME.MultipartSigned reply_all', 'IPM.Schedule.Meeting.Request forward',
		'REPORT.IPM.Note.NDR edit_as_new', 'IPM.Appointment reply'
	]);

	const flagged = [];
	const item = (cls, status) => Object.assign(record(cls), {
		isFaultyMessage: () => false,
		get: () => status,
		set: (name, value) => name === 'flag_status' && flagged.push(cls + ' ' + value),
		getStore: () => ({ save() {} })
	});
	keys.onFlagToggle(0, {}, { model: { getSelectedRecords: () => [item('IPM.Contact'), item('IPM.Note', 0), item('IPM.Note', 2)] } });
	assert.deepEqual(flagged, ['IPM.Note 2', 'IPM.Note 2']);

	// Ctrl+F is taken from a search result only when it forwards a mail.
	for (const mapId of ['grid.mapimessage.search', 'previewpanel.searchresult']) {
		const forward = Array.from(G.core.KeyMapMgr.getKeyBindings(mapId)).find((b) => combo(b) === responses[2]);
		assert.equal(forward.stopEvent, false, mapId);
		let stopped = 0;
		const event = { stopEvent: () => stopped++ };
		opened.length = 0;
		forward.handler.call(forward.scope, 0, event, grid(record('IPM.Contact'), search));
		forward.handler.call(forward.scope, 0, event, grid(undefined, search));
		assert.deepEqual([stopped, opened], [0, []], mapId);
		forward.handler.call(forward.scope, 0, event, grid(record('IPM.Note'), search));
		assert.deepEqual([stopped, opened], [1, ['IPM.Note forward']], mapId);
	}
	const mailForward = Array.from(G.core.KeyMapMgr.getKeyBindings('grid.mapimessage.mail')).find((b) => combo(b) === responses[2]);
	assert.equal(mailForward.stopEvent, true);

	// Read/unread acts on the mails of a search selection, and on none without a selection.
	const marked = [];
	G.common.Actions = { markAsRead: (records, read) => marked.push(records.map((r) => r.cls).join() + ' ' + read) };
	const readItem = (cls, read) => Object.assign(record(cls), { isRead: () => read });
	const selection = (records) => Object.assign(new G.advancesearch.AdvanceSearchContextModel(), { getSelectedRecords: () => records });
	keys.onReadUnreadToggle(0, {}, { model: selection(undefined) });
	keys.onReadUnreadToggle(0, {}, { model: selection([readItem('IPM.Contact', true)]) });
	assert.deepEqual(marked, []);
	keys.onReadUnreadToggle(0, {}, { model: selection([readItem('IPM.Contact', false), readItem('IPM.Note', true), readItem('IPM.Note', false)]) });
	assert.deepEqual(marked, ['IPM.Note,IPM.Note false']);
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $rc);
if ($rc !== 0) {
	fwrite(STDERR, implode("\n", $out) . "\n");

	exit(1);
}

echo "Search item key client checks passed\n";
