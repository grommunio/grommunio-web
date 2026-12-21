<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Searches run with any characters, and the query parser keeps them in the terms.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Search special character checks skipped without node\n";

	return;
}

$client = dirname(__DIR__, 2) . '/client';
$script = <<<'JS'
	const fs = require('node:fs');
	const vm = require('node:vm');
	const assert = require('node:assert/strict');
	const client = process.argv[1];
	const load = (setup, files) => {
		const ctx = {console};
		ctx.window = ctx;
		vm.createContext(ctx);
		vm.runInContext(setup, ctx);
		for (const file of files) {
			vm.runInContext(fs.readFileSync(client + '/' + file, 'utf8'), ctx, {filename: file});
		}
		return ctx;
	};

	const field = load(`
		var _ = function(s) { return s; };
		var Grommunio = {};
		var Ext = {
			ns: function(ns) { var o = window; ns.split('.').forEach(function(p) { o = o[p] = o[p] || {}; }); },
			extend: function(base, proto) { var c = function() {}; c.prototype = Object.assign(Object.create(base.prototype), proto); return c; },
			isEmpty: function(v) { return v == null || v === ''; },
			reg: function() {},
			form: { TextField: function() {} }
		};
		window.Grommunio = Grommunio;
	`, ['grommunio/common/searchfield/ui/SearchTextField.js']);
	const proto = vm.runInContext('Grommunio', field).common.searchfield.ui.SearchTextField.prototype;
	const submit = (tail) => {
		let ran = null;
		const f = Object.assign(Object.create(proto), {
			tokens: [], tailInputEl: {dom: {value: tail}}, virtualFilterKeys: [], booleanFilterKeys: [],
			commitTailInput() { this.tokens.push({type: 'text', value: this.tailInputEl.dom.value.trim()}); this.tailInputEl.dom.value = ''; },
			hideDropdown() {}, syncHiddenInput() {}, fireEvent() {}, getFilterChips() {}, getScopeQuery: () => null,
			hasVirtualTokens: () => false,
			stopSearch() { ran = false; }, onTriggerClick() { ran = true; },
		});
		f.submitSearch();
		return ran;
	};
	for (const q of ['#1234', '$100', '50%', 'x^2', 'A&B', 'foo*', '(a OR b)']) {
		assert.equal(submit(q), true, q + ' is searched');
	}
	assert.equal(submit('  '), false, 'nothing to search for stops the search');

	const parser = load(`
		var _ = function(s) { return s; };
		var call = function(name) { return function() { return [name].concat([].slice.call(arguments)); }; };
		var Grommunio = { advancesearch: {}, core: {
			data: { RestrictionFactory: { createResAnd: call('AND'), createResOr: call('OR'), createResNot: call('NOT'), dataResContent: call('CONTENT') } },
			mapi: { RecipientType: {}, Restrictions: {} }
		} };
		var Ext = {
			namespace: function() {},
			extend: function(base, proto) { var c = function() {}; c.prototype = Object.assign(Object.create(base.prototype), proto); return c; },
			isArray: Array.isArray,
			isObject: function(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); },
			isDefined: function(v) { return v !== undefined; },
			isEmpty: function(v) { return v == null || v === '' || (Array.isArray(v) && !v.length); },
			each: function(a, fn, scope) { (a || []).forEach(fn.bind(scope)); }
		};
		var container = { getServerConfig: function() { return { getSearchKeywords: function() { return {}; } }; } };
		window.Grommunio = Grommunio; window.Ext = Ext; window.container = container;
	`, ['third-party/tokenizr/tokenizr.js', 'grommunio/advancesearch/KQLParser.js']);
	const kql = vm.runInContext('Grommunio.advancesearch.KQLParser', parser);
	const res = (q) => JSON.stringify(kql.createTokenRestriction(kql.tokenize(q), ['body']));
	const word = (w) => '["CONTENT","body",0,' + JSON.stringify(w) + ']';
	assert.equal(res('100€ OR a[1]'), '["OR",[' + word('100€') + ',' + word('a[1]') + ']]');
	assert.equal(res('x OR 😀'), '["OR",[' + word('x') + ',' + word('😀') + ']]', 'an emoji keeps its OR');
	assert.equal(res('§5 OR «a» OR a\\b OR a>b OR 50%'), '["OR",[' + ['§5', '«a»', 'a\\b', 'a>b', '50%'].map(word).join(',') + ']]');
	assert.equal(res('subject:a[1]'), '["AND",[["CONTENT","subject",0,"a[1]"]]]');
	assert.equal(res('(a OR b) -c'), '["AND",[["OR",[' + word('a') + ',' + word('b') + ']],["NOT",' + word('c') + ']]]', 'grouping and negation stay');
	console.log('ok');
JS;

$out = [];
exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($client) . ' 2>&1', $out, $status);
if ($status !== 0 || end($out) !== 'ok') {
	throw new RuntimeException("Search special character checks failed:\n" . implode("\n", $out));
}
echo "Search special character checks passed\n";
