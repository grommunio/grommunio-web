<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Refreshing the hierarchy applies only what changed and never closes the own store.
$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Hierarchy refresh client checks skipped without node\n";

	return;
}

$file = getenv('HIERARCHY_REFRESH_TEST_SOURCE') ?: dirname(__DIR__, 2) . '/client/grommunio/hierarchy/data/HierarchyStore.js';
$script = <<<'JS'
	const fs = require('node:fs');
	const vm = require('node:vm');
	const assert = require('node:assert/strict');
	const isEmpty = v => v === undefined || v === null || v.length === 0;
	const ctx = {_: s => s, Ext: {
		namespace() {}, reg() {}, isEmpty, destroy() {},
		extend: (b, o) => { const c = function() {}; c.prototype = o; return c; },
		each: (a, f, s) => { a.every((v, i) => f.call(s, v, i) !== false); }
	}, Grommunio: {hierarchy: {data: {}}, core: {data: {
		IPFStore: {}, Notifications: {objectCreated: 'created', objectDeleted: 'deleted'}
	}, Actions: {list: 'list'}, Util: {bin2hex: s => s}}}};
	vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), ctx, {filename: process.argv[1]});

	let log;
	const folder = (id, data) => {
		data = Object.assign({entryid: id, parent_entryid: 'root', display_name: id, content_unread: 0, is_unavailable: false}, data);
		return {data, get: k => data[k], set(k, v) { data[k] = v; }, copy: () => folder(id, data), phantom: data.phantom, dirty: data.dirty,
			isSharedFolder: () => data.shared === true, isIPMSubTree: () => id === 'root',
			setEventPropagation() {}, beginEdit() {}, endEdit() {}, commit() { log.push('changed ' + id); }};
	};
	const substore = list => ({
		getById: id => list.find(f => f.get('entryid') === id),
		each(f, s) { list.every(r => f.call(s, r) !== false); },
		onNotify(action, records, data) { (records || data).forEach(r => log.push(action + ' ' + r.get('entryid'))); }
	});
	const store = folders => {
		const folderStore = substore(folders);
		const types = folders.filter(f => f.isSharedFolder()).map(f => 'shared_folder_' + f.get('entryid'));
		return {get: k => k === 'user_name' ? 'user' : k.startsWith('shared_') ? (types.includes(k) ? 'x' : undefined) : 'store', createSubStores() {},
			isDefaultStore: () => false, isSharedStore: () => shared, getSubStore: n => n === 'folders' ? folderStore : undefined};
	};
	let shared = false;
	ctx.container = {getSettingsModel: () => ({settings: {}, removeSettingsObject() {}, applySettingsObject(path) { log.push('setting ' + path.split('/').pop()); }})};
	const refresh = (before, after, success, sync = true) => {
		log = [];
		const mapiStore = before && store(before);
		const hierarchy = Object.create(ctx.Grommunio.hierarchy.data.HierarchyStore.prototype);
		Object.assign(hierarchy, {
			getById: () => mapiStore, getRange: () => mapiStore ? [mapiStore] : [], idComparison: (a, b) => a === b, removed: {remove() {}},
			remove(s, favorites) { assert.equal(favorites, false); log.push('closed'); }, loadRecords: () => log.push('opened')
		});
		hierarchy.onRefreshResponse({records: after ? [store(after)] : []}, success, sync);
		assert.ok(!hierarchy.refreshing);
		return log.join();
	};
	const root = folder('root');

	assert.equal(refresh([root, folder('a')], [root, folder('a')], true), '', 'no change, no event');
	assert.equal(refresh([root, folder('a'), folder('b')], [root, folder('a', {parent_entryid: 'c'}), folder('c')], true),
		'created c,changed a,deleted b', 'a folder is moved after its new parent was added and before the old one goes');
	const unread = folder('a');
	assert.equal(refresh([root, unread], [root, folder('a', {content_unread: 3})], true), 'changed a');
	assert.equal(unread.get('content_unread'), 3);
	assert.equal(refresh([root, folder('new', {phantom: true}), folder('a', {dirty: true, display_name: 'x'})], [root, folder('a')], true), '',
		'unsaved work is kept');
	assert.equal(refresh([root, folder('a')], [root], false), '', 'a failed request changes nothing');
	assert.equal(refresh([root, folder('a')], [], true), '', 'an unreadable store stays open');
	assert.equal(refresh([root, folder('a')], [folder('root', {is_unavailable: true})], true), '');
	assert.equal(refresh([root], undefined, true), '', 'the own store is never closed');

	shared = true;
	const inbox = folder('inbox', {shared: true});
	assert.equal(refresh([root, inbox], undefined, true), 'closed', 'closed elsewhere');
	assert.equal(refresh(undefined, [root, inbox], true), 'setting inbox,opened', 'opened elsewhere');
	assert.equal(refresh([root, inbox], [root, inbox, folder('task', {shared: true})], true), 'closed,setting inbox,setting task,opened');
	assert.equal(refresh([root, inbox], [root, folder('inbox', {shared: true, is_unavailable: true})], true), 'closed,setting inbox,opened', 'access revoked');
	assert.equal(refresh([root, inbox], [root, inbox], true), '');
	assert.equal(refresh([root, inbox], undefined, true, false), '', 'a store just opened here stays open');
	assert.equal(refresh(undefined, [root, inbox], true, false), '', 'a store just closed here stays closed');
JS;

exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($file) . ' 2>&1', $output, $status);
if ($status !== 0) {
	throw new RuntimeException("Hierarchy refresh client checks failed:\n" . implode("\n", $output));
}

echo "Hierarchy refresh client checks passed\n";
