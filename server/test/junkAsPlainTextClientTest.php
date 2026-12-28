<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// HTML messages in the Junk Email folder are shown as text until the user asks for the original.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Junk as plain text client checks skipped without node\n";

	return;
}

$file = getenv('JUNK_TEXT_TEST_SOURCE') ?: dirname(__DIR__, 2) . '/client/grommunio/core/data/MessageRecord.js';
$script = <<<'JS'
	const fs = require('node:fs');
	const vm = require('node:vm');
	const assert = require('node:assert/strict');
	let enabled = true;
	const folder = (key, parent) => ({isSpecialFolder: k => k === key, getParentFolder: () => parent});
	const root = folder('root');
	const junk = folder('junk', root);
	const folders = {inbox: folder('inbox', root), junk, sub: folder('', junk)};
	const ctx = {
		Ext: {
			namespace() {}, isEmpty: v => v === undefined || v === null || v.length === 0,
			extend: (b, o) => { const c = function() {}; c.prototype = o; return c; }, data: {Record: {EDIT: 'edit'}}
		},
		container: {
			getSettingsModel: () => ({get: () => enabled}),
			getHierarchyStore: () => ({getFolder: id => folders[id]})
		},
		Grommunio: {core: {
			data: {IPMRecord: {}, RecordFactory: new Proxy({}, {get: () => () => {}})},
			HTMLParser: {convertHTMLToPlain: html => 'converted ' + html},
			mapi: {ObjectType: {}}
		}}
	};
	vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), ctx, {filename: process.argv[1]});
	const record = (id, parent, data) => {
		const r = Object.create(ctx.Grommunio.core.data.MessageRecord.prototype);
		data = Object.assign({entryid: id, parent_entryid: parent, isHTML: true, html_body: '<b>x</b>', body: 'x'}, data);
		return Object.assign(r, {get: k => data[k], isUnsent: () => data.unsent === true});
	};

	assert.equal(record('1', 'inbox').isShownAsText(), false);
	assert.equal(record('1', 'junk').isShownAsText(), true);
	assert.equal(record('1', 'sub').isShownAsText(), true, 'folders below Junk Email too');
	assert.equal(record('1', 'junk', {isHTML: false}).isShownAsText(), true, 'isHTML can lag behind the body');
	assert.equal(record('1', 'junk', {isHTML: false, html_body: ''}).isShownAsText(), false, 'nothing to hide in a text message');
	assert.equal(record('1', 'junk', {unsent: true}).isShownAsText(), false);
	assert.equal(record('1', undefined).isShownAsText(), false);

	const wrap = text => '<html><head><meta name="Generator" content="gromox-texttohtml">\r\n</head>\r\n<body>\r\n<pre>' + text + '</pre>\r\n</body>\r\n</html>';
	assert.equal(record('1', 'junk', {html_body: wrap('just &lt;text')}).isShownAsText(), false, 'plain text wrapped by gromox');
	assert.equal(record('1', 'junk', {html_body: wrap('<img src=x>')}).isShownAsText(), true, 'the wrapper alone is no way out');

	enabled = false;
	assert.equal(record('1', 'junk').isShownAsText(), false, 'can be turned off');
	enabled = true;

	const clicked = record('1', 'junk');
	let updates = 0;
	clicked.store = {fireEvent: e => { updates += e === 'update' ? 1 : 0; }};
	clicked.showInOriginalFormat();
	assert.equal(updates, 1, 'the views are told to render again');
	assert.equal(clicked.isShownAsText(), false);
	assert.equal(record('1', 'junk').isShownAsText(), false, 'also for another record of the same message');
	assert.equal(record('2', 'junk').isShownAsText(), true, 'but not for other messages');

	assert.equal(record('1', 'junk').getTextBody(), 'x');
	assert.equal(record('1', 'junk', {body: ' \n'}).getTextBody(), 'converted <b>x</b>');
JS;

exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($file) . ' 2>&1', $output, $status);
if ($status !== 0) {
	throw new RuntimeException("Junk as plain text client checks failed:\n" . implode("\n", $output));
}

echo "Junk as plain text client checks passed\n";
