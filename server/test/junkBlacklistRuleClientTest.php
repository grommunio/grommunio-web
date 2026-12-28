<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Blacklisting a sender twice keeps one rule, and surplus copies are removed.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Junk blacklist rule client checks skipped without node\n";

	return;
}

$file = getenv('JUNK_BLACKLIST_TEST_SOURCE') ?: dirname(__DIR__, 2) . '/client/grommunio/mail/ui/MailGridContextMenu.js';
$script = <<<'JS'
	const fs = require('node:fs');
	const vm = require('node:vm');
	const assert = require('node:assert/strict');
	const hex = s => Buffer.from(s.toUpperCase()).toString('hex');
	const content = w => [3, {0: {PR_SENDER_SEARCH_KEY: hex(w)}, 2: 1, 6: 'PR_SENDER_SEARCH_KEY'}];
	const rule = (name, word, over) => {
		const data = Object.assign({rule_name: name, rule_state: 1, rule_condition: content(word), rule_actions: [{action: 1, folderentryid: 'junk'}]}, over);
		return {data, get: k => data[k], set(k, v) { data[k] = v; this.dirty = true; }};
	};
	let rules, saves, messages;
	const ctx = {_: s => s, Ext: {
		namespace() {}, reg() {}, isArray: Array.isArray, isEmpty: v => v === undefined || v === null || v.length === 0,
		extend: (b, o) => { const c = function() {}; c.prototype = o; return c; },
		each: (a, f, s) => { a.every((v, i) => f.call(s, v, i) !== false); },
		data: {Store: function() { this.add = r => { this.word = r.words; }; }, Record: function(d) { Object.assign(this, d); }}
	}};
	const folder = {get: () => 'junk'};
	ctx.container = {
		getNotifier: () => ({notify: (type, title, text) => messages.push(text)}),
		getHierarchyStore: () => ({getDefaultFolder: () => folder, getDefaultStore: () => ({get: () => 'store'})}),
		getRulesFactoryByType: type => type === 'c' ?
			{getConditionById: () => o => content(o.store.word)} :
			{getActionById: () => () => ({action: 1, folderentryid: 'junk'})}
	};
	const RulesStore = function() {
		this.removed = [];
		this.on = (e, f, s) => { if (e === 'save') this.saved = () => f.call(s); };
		this.load = o => o.callback.call(o.scope, rules, o, true);
		this.getRange = () => rules.slice();
		this.add = r => { rules.push(r); };
		this.remove = r => { rules.splice(rules.indexOf(r), 1); this.removed.push(r); };
		this.save = () => { saves++; if (this.saved) this.saved(); return 1; };
	};
	ctx.Grommunio = {mail: {ui: {}}, core: {
		ui: {menu: {}}, EntryId: {compareEntryIds: (a, b) => a === b},
		Util: {hexToString: h => Buffer.from(h, 'hex').toString().toLowerCase()},
		data: {RecordCustomObjectType: {}, RecordFactory: {createRecordObjectByCustomType: () => rule('', '')}},
		mapi: {RuleStates: {ST_ENABLED: 1}, RuleActions: {OP_MOVE: 1}, Restrictions: {RES_OR: 1, RES_CONTENT: 3, ULPROPTAG: 6, VALUE: 0}}
	}, common: {data: {RulesFactoryType: {CONDITION: 'c', ACTION: 'a'}}, rules: {data: {RulesStore, ConditionFlags: {}, ActionFlags: {}}}}};
	vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), ctx, {filename: process.argv[1]});
	const menu = ctx.Grommunio.mail.ui.MailGridContextMenu.prototype;
	const blacklist = (existing, word) => {
		rules = existing; saves = 0; messages = [];
		menu.createJunkBlacklistRule.call(menu, word, 'new_tojunk');
		return rules.map(r => r.get('rule_name')).join();
	};

	assert.equal(blacklist([], 'a@x.test'), 'new_tojunk');
	assert.equal(saves + messages.length, 2);
	assert.equal(blacklist([rule('a_tojunk', 'A@x.test')], 'a@x.test'), 'a_tojunk', 'the same sender gets no second rule');
	assert.equal(saves + messages.length, 0, 'nothing to save');
	assert.equal(blacklist([rule('a_tojunk', '@x.test')], 'a@x.test'), 'a_tojunk,new_tojunk', 'a domain rule is another rule');

	const others = [
		rule('two', '', {rule_condition: [1, [content('a@x.test'), content('b@x.test')]]}),
		rule('stop_tojunk', 'a@x.test', {rule_state: 17}),
		rule('folder_tojunk', 'a@x.test', {rule_actions: [{action: 1, folderentryid: 'other'}]}),
		rule('subject_tojunk', '', {rule_condition: [3, {0: {PR_SUBJECT: 'x'}, 6: 'PR_SUBJECT'}]})
	];
	assert.equal(blacklist(others.slice(), 'a@x.test'), 'two,stop_tojunk,folder_tojunk,subject_tojunk,new_tojunk', 'other rules stay');

	const copies = [rule('a_tojunk', 'a@x.test'), rule('a_tojunk', 'a@x.test'), rule('b_tojunk', 'b@x.test'), rule('mine', 'a@x.test'), rule('b_tojunk', 'b@x.test')];
	assert.equal(blacklist(copies, 'a@x.test'), 'a_tojunk,b_tojunk,mine', 'surplus generated copies go');
	assert.equal(saves, 1);

	const disabled = rule('a_tojunk', 'a@x.test', {rule_state: 0});
	assert.equal(blacklist([disabled], 'a@x.test'), 'a_tojunk');
	assert.equal(disabled.get('rule_state'), 1, 'a disabled rule is enabled again');
	assert.equal(saves + messages.length, 2);
	console.log('OK');
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($file) . ' 2>&1', $out, $rc);
echo implode("\n", $out) . "\n";
exit($rc === 0 ? 0 : 1);
