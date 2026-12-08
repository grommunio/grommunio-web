<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Lowering a member's Read option takes the read right away and leaves "Folder visible" to its checkbox.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Folder permission client checks skipped without node\n";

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
			isDefined: function(v) { return typeof v !== 'undefined'; },
			Panel: function() {},
			form: { CheckboxGroup: function() {}, RadioGroup: function() {} }
		};
		Ext.form.RadioGroup.prototype = Object.create(Ext.form.CheckboxGroup.prototype);
		var Grommunio = { core: { Enum: { create: function(o) { return o; } } } };
	`, ctx);
	for (const file of ['core/mapi/Rights.js', 'hierarchy/data/PermissionProfiles.js', 'hierarchy/dialogs/FolderPropertiesPermissionTab.js']) {
		vm.runInContext(fs.readFileSync(client + '/' + file, 'utf8'), ctx, {filename: file});
	}
	const Ext = vm.runInContext('Ext', ctx);
	const G = vm.runInContext('Grommunio', ctx);
	const R = G.core.mapi.Rights;

	// Like the real ones, a radio group reports a change later and a checkbox group at once.
	let pending = [];
	const flush = () => { const jobs = pending; pending = []; jobs.forEach((job) => job()); };
	const makeGroup = (config, tab) => {
		const radio = config.xtype === 'radiogroup';
		const group = Object.create((radio ? Ext.form.RadioGroup : Ext.form.CheckboxGroup).prototype);
		const fire = () => { if (!group.suspended) { tab.onPermissionChecked(group); } };
		const list = config.items.map((item) => ({
			rightsValue: item.rightsValue, boxLabel: item.boxLabel, checked: false,
			setValue(value) {
				const changed = this.checked !== value;
				this.checked = value;
				if (changed && radio) { group.checkTask.delay(); } else if (changed) { fire(); }
				if (radio && value) { list.forEach((other) => other !== this && other.setValue(false)); }
			}
		}));
		if (radio) {
			group.checkTask = {
				delay() { this.cancel(); pending.push(fire); },
				cancel() { pending = pending.filter((job) => job !== fire); }
			};
		}
		return Object.assign(group, {
			list, items: { get: (i) => list[i], getCount: () => list.length, each: (fn) => list.forEach(fn) },
			suspendEvents() { this.suspended = true; }, resumeEvents() { this.suspended = false; }
		});
	};
	const open = (calendar, primary) => {
		const tab = Object.create(G.hierarchy.dialogs.FolderPropertiesPermissionTab.prototype);
		const groups = [];
		(function walk(o) {
			if (Array.isArray(o)) { o.forEach(walk); } else if (o && o.listeners) { groups.push(makeGroup(o, tab)); } else if (o) { walk(o.items); }
		})(tab.createPermissionPanel(calendar && primary));
		const profiles = G.hierarchy.data[calendar && primary ? 'PermissionProfilesCalendar' : 'PermissionProfiles'];
		return Object.assign(tab, {
			groups,
			permissionsForm: { cascade(fn, scope) { groups.forEach((group) => fn.call(scope, group)); }, getForm: () => ({ items: { each() {} } }) },
			profileCombo: { store: { findExact: (field, v) => profiles.findIndex((p) => p.value === v) }, setValue(v) { this.profile = profiles.find((p) => p.value === v).name; } },
			removeUserBtn: { enable() {} },
			record: { isCalendarFolder: () => calendar, isSpecialFolder: () => primary }
		});
	};
	const load = (tab, rights) => { const user = { get() { return this.rights; }, set(key, v) { this.rights = v; }, rights }; tab.loadPermissionsForm(user); flush(); return user; };
	const click = (tab, group, label, on = true) => { tab.groups[group].list.find((item) => item.boxLabel === label).setValue(on); flush(); };
	const shown = (tab, group) => tab.groups[group].list.filter((item) => item.checked).map((item) => item.boxLabel).join();
	const READ = 0, OTHER = 3;
	const hex = (v) => '0x' + v.toString(16);
	// What the member record holds is what a save of the selected member writes and what the form shows again.
	const check = (tab, user, rights, profile, read) => {
		assert.equal(hex(user.rights), hex(rights));
		assert.equal(tab.profileCombo.profile, profile);
		assert.equal(hex(tab.updatePermissionValue()), hex(rights));
		load(tab, R.RIGHTS_NONE);
		tab.updateRecord();
		tab.loadPermissionsForm(user);
		flush();
		assert.equal(hex(user.rights), hex(rights));
		assert.equal(shown(tab, READ), read);
	};

	let tab = open(true, true);
	let user = load(tab, R.RIGHTS_CAL_REVIEWER);
	click(tab, READ, 'None');
	check(tab, user, R.RIGHTS_FOLDER_VISIBLE, 'Custom', 'None');

	user = load(tab, R.RIGHTS_CAL_REVIEWER);
	click(tab, READ, 'Free/Busy time');
	check(tab, user, R.RIGHTS_FBSIMPLE | R.RIGHTS_FOLDER_VISIBLE, 'Custom', 'Free/Busy time');

	user = load(tab, R.RIGHTS_CAL_EDITOR);
	click(tab, READ, 'None');
	check(tab, user, R.RIGHTS_EDITOR & ~R.RIGHTS_READ_ANY, 'Custom', 'None');

	user = load(tab, R.RIGHTS_NONE);
	click(tab, READ, 'Full Details');
	check(tab, user, R.RIGHTS_CAL_REVIEWER, 'Reviewer', 'Full Details');

	// Selecting a member changes nothing, here one with the read right but no free/busy bits.
	user = load(tab, R.RIGHTS_SECRETARY);
	assert.equal(hex(user.rights), hex(R.RIGHTS_SECRETARY));
	tab.updateRecord();
	assert.equal(hex(user.rights), hex(R.RIGHTS_SECRETARY));

	tab = open(false, false);
	user = load(tab, R.RIGHTS_REVIEWER);
	click(tab, READ, 'None');
	assert.equal(shown(tab, OTHER), 'Folder visible');
	check(tab, user, R.RIGHTS_FOLDER_VISIBLE, 'Custom', 'None');

	user = load(tab, R.RIGHTS_NONE);
	click(tab, READ, 'Full Details');
	assert.equal(shown(tab, OTHER), 'Folder visible');
	check(tab, user, R.RIGHTS_REVIEWER, 'Reviewer', 'Full Details');

	click(tab, OTHER, 'Folder visible', false);
	check(tab, user, R.RIGHTS_READ_ANY, 'Custom', 'Full Details');

	user = load(tab, R.RIGHTS_OWNER);
	click(tab, OTHER, 'Folder visible', false);
	check(tab, user, R.RIGHTS_OWNER, 'Owner', 'Full Details');

	// A secondary calendar has no free/busy options, the bits are dropped.
	tab = open(true, false);
	user = load(tab, R.RIGHTS_CAL_REVIEWER);
	click(tab, READ, 'None');
	check(tab, user, R.RIGHTS_FOLDER_VISIBLE, 'Custom', 'None');
	console.log('ok');
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $status);
if ($status !== 0 || end($out) !== 'ok') {
	throw new RuntimeException("Folder permission client checks failed:\n" . implode("\n", $out));
}
echo "Folder permission client checks passed\n";
