<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Reply with Meeting invites the sender and To as required, Cc as optional attendees, each once and never the user.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Reply with Meeting client checks skipped without node\n";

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
			apply: Object.assign,
			isDate: function(v) { return Object.prototype.toString.call(v) === '[object Date]'; }
		};
		var record = function(data) { return { data: data, get: function(k) { return this.data[k]; }, set: function(k, v) { this.data[k] = v; } }; };
		var Grommunio = { core: {
			ContextModel: function() {},
			EntryId: { compareABEntryIds: function(a, b) { return typeof a === 'string' && typeof b === 'string' && a.toUpperCase() === b.toUpperCase(); } },
			mapi: { RecipientType: { MAPI_TO: 1, MAPI_CC: 2, MAPI_BCC: 3 } },
			data: { RecordCustomObjectType: {}, RecordFactory: { createRecordObjectByCustomType: function(type, data) { return record(data); } },
				MessageRecordPhantomHandler: function() {}, UIFactory: { openCreateRecord: function() {} } }
		} };
		var container = {
			getUser: function() { return { getEntryId: function() { return 'AB01'; }, getSMTPAddress: function() { return 'Me@example.com'; } }; },
			getContextByName: function() { return { getModel: function() { return new Grommunio.mail.MailContextModel(); } }; }
		};
	`, ctx);
	for (const file of ['mail/MailContextModel.js', 'calendar/Actions.js']) {
		vm.runInContext(fs.readFileSync(client + '/' + file, 'utf8'), ctx, {filename: file});
	}
	const actions = vm.runInContext('Grommunio.calendar.Actions', ctx);
	const makeRecord = vm.runInContext('record', ctx);
	const makeStore = (rows) => ({ rows: rows.map(makeRecord), each(fn) { this.rows.forEach(fn); }, add(r) { this.rows.push(r); } });

	const attendees = makeStore([]);
	const mail = {
		replyTo: makeStore([{entryid: 'ONE1', smtp_address: 'sender@example.com', rowid: 0}]),
		recipients: makeStore([
			{entryid: 'ab01', smtp_address: 'me@example.com', recipient_type: 1, rowid: 0},
			{entryid: 'ONE2', smtp_address: 'alias@example.com', recipient_type: 1, rowid: 1},
			{entryid: 'ONE3', smtp_address: 'Sender@Example.com', recipient_type: 1, rowid: 2},
			{entryid: 'AB01', smtp_address: 'me-alias@example.com', recipient_type: 2, rowid: 3},
			{entryid: 'ONE4', smtp_address: 'cc@example.com', recipient_type: 2, rowid: 4},
			{entryid: 'one4', smtp_address: '', recipient_type: 2, rowid: 5},
			{entryid: '', smtp_address: '', recipient_type: 2, rowid: 6},
			{entryid: '', smtp_address: '', recipient_type: 2, rowid: 7},
			{entryid: 'ONE5', smtp_address: 'bcc@example.com', recipient_type: 3, rowid: 8}
		]),
		getSubStore() { return this.replyTo; },
		getRecipientStore() { return this.recipients; }
	};
	actions.addAttendeesFromMail({ getRecipientStore: () => attendees }, mail);

	assert.deepEqual(attendees.rows.map((r) => [r.get('smtp_address'), r.get('recipient_type')]), [
		['sender@example.com', 1], ['alias@example.com', 1], ['cc@example.com', 2], ['', 2], ['', 2]
	]);
	assert.ok(attendees.rows.every((r) => r.get('rowid') === undefined), 'attendees are new rows');
	assert.equal(mail.recipients.rows[1].get('rowid'), 1, 'the mail keeps its own rows');

	const item = (cls, flags, attach) => ({
		isMessageClass: (c) => c === cls, isUnsent: () => (flags & 8) > 0, isSubMessage: () => attach !== undefined
	});
	assert.equal(actions.canReplyWithMeeting(item('IPM.Note', 1)), true);
	assert.equal(actions.canReplyWithMeeting(item('IPM.Note', 9)), false, 'not for a draft');
	assert.equal(actions.canReplyWithMeeting(item('IPM.Note', 1, [0])), false, 'not for an embedded message');
	assert.equal(actions.canReplyWithMeeting(item('IPM.Schedule.Meeting.Request', 1)), false, 'not for a meeting request');

	// The store's open event passes the opened record where the meeting flag goes.
	const appointment = { afterOpen() {}, get: () => new Date(), convertToMeeting() { this.meeting = true; } };
	const source = { convertToAppointment: (folder) => Object.assign(appointment, { folder }) };
	actions.openHandler({}, source, { getDefaultFolder: () => 'calendar' }, source);
	assert.deepEqual([appointment.folder, appointment.meeting], ['calendar', undefined], 'Create Appointment stays an appointment');

	// An unopened mail is opened first; a failed open stops the waiting.
	const waiting = () => {
		const store = {
			listeners: [],
			on(name, fn, scope) { this.listeners.push([name, fn, scope]); },
			un(name, fn) { this.listeners = this.listeners.filter((l) => l[0] !== name || l[1] !== fn); },
			fire(name, ...args) { this.listeners.filter((l) => l[0] === name).forEach((l) => l[1].apply(l[2], args)); }
		};
		const unopened = { opens: 0, getStore: () => store, isOpened: () => false, open(options) { this.opens++; this.options = options; } };
		const calls = [];
		const scope = Object.assign(Object.create(actions), { openHandler: (...args) => calls.push(args) });
		scope.replyWithMeeting(unopened);
		assert.equal(unopened.opens, 1);
		return { store, unopened, calls };
	};
	let wait = waiting();
	wait.store.fire('open', wait.store, {});
	assert.equal(wait.calls.length, 0, 'another mail of the store is not answered');
	wait.store.fire('open', wait.store, wait.unopened);
	assert.deepEqual(wait.calls, [[wait.store, wait.unopened, undefined, true]]);
	assert.equal(wait.store.listeners.length, 0);

	wait = waiting();
	wait.store.fire('exception', {}, 'remote', 'open', {}, {}, { sendRecords: [wait.unopened] });
	assert.equal(wait.store.listeners.length, 3, 'the failure of another request is not taken');
	wait.store.fire('exception', {}, 'remote', 'open', wait.unopened.options, {}, { sendRecords: [wait.unopened] });
	assert.equal(wait.store.listeners.length, 0);
	wait.store.fire('open', wait.store, wait.unopened);
	assert.equal(wait.calls.length, 0, 'a later open of the mail opens no meeting');

	wait = waiting();
	wait.store.fire('beforeload', wait.store, {});
	assert.equal(wait.store.listeners.length, 0, 'a load of the store ends the waiting');
	wait.store.fire('open', wait.store, wait.unopened);
	assert.equal(wait.calls.length, 0);
	console.log('ok');
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $status);
if ($status !== 0 || end($out) !== 'ok') {
	throw new RuntimeException("Reply with Meeting client checks failed:\n" . implode("\n", $out));
}
echo "Reply with Meeting client checks passed\n";
