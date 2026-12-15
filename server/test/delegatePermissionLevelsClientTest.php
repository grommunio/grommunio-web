<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// The delegate dialog offers the Outlook levels and names an ACL entry like the folder permission dialog does.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Delegate permission level client checks skipped without node\n";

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
			each: function(items, fn) { items.forEach(fn); },
			util: { Format: { htmlDecode: function(s) { return s; } } },
			form: { FormPanel: function() {} },
			Panel: function() {}
		};
		var Grommunio = { core: { Enum: { create: function(o) { return o; } } } };
	`, ctx);
	for (const file of ['core/mapi/Rights.js', 'hierarchy/data/PermissionProfiles.js', 'common/delegates/data/DelegatePermissionProfiles.js', 'common/delegates/dialogs/DelegatePermissionPanel.js', 'common/delegates/ui/DelegatesPanel.js']) {
		vm.runInContext(fs.readFileSync(client + '/' + file, 'utf8'), ctx, {filename: file});
	}
	const G = vm.runInContext('Grommunio', ctx);
	const R = G.core.mapi.Rights;
	const levels = G.common.delegates.data.DelegatePermissionProfiles;
	const fb = R.RIGHTS_FBSIMPLE | R.RIGHTS_FBDETAILED;

	assert.equal(levels.map((l) => l.name).join(), 'Editor,Author,Reviewer,None');
	assert.equal(levels.map((l) => l.value).join(), [0x47B, 0x41B, 0x401, 0].join());

	const makePanel = (data) => {
		const panel = Object.create(G.common.delegates.dialogs.DelegatePermissionPanel.prototype);
		panel.record = {
			get: (k) => data[k], set: (k, v) => { data[k] = v; },
			beginEdit() {}, endEdit() {}, isModifiedSinceLastUpdate: () => true
		};
		panel.delegateMeetingRuleCheck = { setDisabled(v) { this.disabled = v; } };
		return panel;
	};
	const makeCombo = (folderType) => {
		const rows = levels.map((l) => ({data: {name: l.name, value: l.value}}));
		const store = {
			rows,
			recordType: function(data) { this.data = data; },
			findExact: (prop, value) => rows.findIndex((r) => r.data[prop] === value),
			insert: (index, row) => { rows.splice(index, 0, row); }
		};
		return { folderType, valueField: 'value', getStore: () => store, setValue(v) { this.value = v; } };
	};
	const shown = (folderType, rights) => {
		const combo = makeCombo(folderType);
		const panel = makePanel({['rights_' + folderType]: rights});
		panel.loadProfile(combo);
		panel.loadProfile(combo);
		const row = combo.getStore().rows.find((r) => r.data.value === combo.value);
		return [row ? row.data.name : 'Other', combo.getStore().rows.length];
	};

	assert.deepEqual(shown('calendar', R.RIGHTS_CAL_EDITOR), ['Editor', 4]);
	assert.deepEqual(shown('calendar', R.RIGHTS_EDITOR), ['Editor', 4]);
	assert.deepEqual(shown('calendar', R.RIGHTS_CAL_AUTHOR), ['Author', 4]);
	assert.deepEqual(shown('calendar', R.RIGHTS_CAL_REVIEWER), ['Reviewer', 4]);
	assert.deepEqual(shown('calendar', R.RIGHTS_FBSIMPLE), ['None', 4]);
	assert.deepEqual(shown('calendar', R.RIGHTS_CAL_PUBLISHINGEDITOR), ['Other', 4]);
	assert.deepEqual(shown('inbox', R.RIGHTS_AUTHOR), ['Author', 4]);
	assert.deepEqual(shown('inbox', ''), ['None', 4]);
	assert.deepEqual(shown('inbox', R.RIGHTS_OWNER), ['Owner', 5], 'an owner stays an owner and is listed once');
	assert.deepEqual(shown('calendar', R.RIGHTS_CAL_OWNER), ['Owner', 5]);

	const named = (profiles, rights) => (profiles.find((p) => p.value === rights) || {}).name;
	for (const folderType of ['calendar', 'tasks']) {
		const profiles = folderType === 'calendar' ? G.hierarchy.data.PermissionProfilesCalendar : G.hierarchy.data.PermissionProfiles;
		for (const level of levels.concat({name: 'Owner', value: R.RIGHTS_OWNER})) {
			const data = {['rights_' + folderType]: R.RIGHTS_CONTRIBUTOR, has_meeting_rule: true};
			const panel = makePanel(data);
			panel.onProfileSelect(makeCombo(folderType), {get: () => level.value});
			const rights = data['rights_' + folderType];
			assert.equal(named(profiles, rights), level.name, 'the folder permission dialog names the saved rights alike');
			assert.equal(rights & ~fb, level.value);
			assert.equal(shown(folderType, rights)[0], level.name);
			if (folderType === 'calendar') {
				assert.equal(data.has_meeting_rule, level.value === R.RIGHTS_EDITOR || level.value === R.RIGHTS_OWNER, 'only an editor keeps the meeting rule');
			} else {
				assert.equal(data.has_meeting_rule, true);
			}
		}
	}

	const ruleDisabled = (rights, inRule) => {
		const panel = makePanel({rights_calendar: rights, has_meeting_rule: inRule});
		panel.updateUI(panel.record, true);
		return panel.delegateMeetingRuleCheck.disabled;
	};
	assert.equal(ruleDisabled(R.RIGHTS_CAL_EDITOR, false), false);
	assert.equal(ruleDisabled(R.RIGHTS_OWNER, false), false);
	assert.equal(ruleDisabled(R.RIGHTS_CAL_AUTHOR, false), true);
	assert.equal(ruleDisabled(R.RIGHTS_CAL_REVIEWER, false), true);
	assert.equal(ruleDisabled(R.RIGHTS_FBSIMPLE, false), true);
	assert.equal(ruleDisabled('', false), true);
	assert.equal(ruleDisabled(R.RIGHTS_CAL_REVIEWER, true), false, 'a delegate in the rule can leave it');

	// Saved delegates make the folder properties fetch the permissions again.
	const folders = { calendar: { opened: true }, inbox: { opened: true } };
	ctx.container = { getHierarchyStore: () => ({ getDefaultFolder: (key) => folders[key] }) };
	const delegates = Object.create(G.common.delegates.ui.DelegatesPanel.prototype);
	let saved;
	delegates.store = { on: (name, fn, scope) => { saved = name === 'save' && fn.bind(scope); }, save: () => {} };
	delegates.saveChanges();
	assert.deepEqual([folders.calendar.opened, folders.inbox.opened], [true, true]);
	saved();
	assert.deepEqual([folders.calendar.opened, folders.inbox.opened], [false, false]);
	console.log('ok');
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $status);
if ($status !== 0 || end($out) !== 'ok') {
	throw new RuntimeException("Delegate permission level client checks failed:\n" . implode("\n", $out));
}
echo "Delegate permission level client checks passed\n";
