/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../js/ParentNotification.js'), 'utf8');
function setup(opts = {}) {
	const sent = [], local = [];
	const origin = 'https://some.example';
	const parent = {
		location: { origin: opts.origin || origin, pathname: opts.path || 'parent.html' },
		postMessage(data, target) {
			if (opts.throwSend) throw Error('send failed');
			sent.push({ data, target });
		}
	};
	const win = { location: { origin }, parent };
	if (opts.standalone) win.parent = win;
	if (opts.opaque) Object.defineProperty(parent, 'location', { get() { throw Error('denied'); } });
	const notifier = { notify(...args) { assert.equal(this, notifier); local.push(args); return 'reference'; } };
	const base = 'grommunio/v1/plugins/parentnotification';
	const values = { path: 'parent.html', categories: 'info.newmail,info.reminder'};
	const Grommunio = { plugins: { parentnotification: {} }, core: {}, onReady: fn => fn() };
	Grommunio.core.Plugin = function() {};
	Grommunio.core.Plugin.prototype.initPlugin = function() {};
	Grommunio.core.PluginMetaData = function(config) { Object.assign(this, config); };
	const ctx = { Grommunio, window: win, console: { warn() {} }, _: x => x,
		Ext: { namespace() {}, extend(Super, methods) {
			function Child() {} Child.prototype = Object.create(Super.prototype);
			Object.assign(Child.prototype, methods); Child.superclass = Super.prototype; return Child;
		} },
		container: { getSettingsModel: () => ({ get: key => values[key.slice(base.length + 1)] }), getNotifier: () => notifier,
			registerPlugin(info) { const plugin = new info.pluginConstructor(); plugin.getSettingsBase = () => base; plugin.initPlugin(); if (opts.twice) plugin.initPlugin(); } }
	};
	vm.runInNewContext(source, ctx);
	return { notifier, sent, local, parent };
}
{
	const { notifier, sent, local } = setup({ twice: true });
	const config = { container: {}, listeners: { click() {} } };
	assert.equal(notifier.notify('INFO.NEWMAIL', 'Mail', 'Sender &amp; subject', config), 'reference');
	assert.equal(sent.length, 1); assert.equal(local.length, 1);
	assert.equal(local[0][3], config);
	assert.equal(sent[0].target, 'https://some.example');
	assert.equal(sent[0].data.source, 'grommunio-web'); assert.equal(sent[0].data.type, 'notification');
	assert.equal(sent[0].data.version, 1); assert.equal(sent[0].data.category, 'info.newmail');
	assert.equal(sent[0].data.message, 'Sender &amp; subject'); assert.equal(typeof sent[0].data.timestamp, 'number');
	assert.equal('config' in sent[0].data, false);
	notifier.notify('info.reminder', null, undefined); assert.equal(sent[1].data.title, '');
	notifier.notify('error', 'Error', 'error'); notifier.notify('info.newmail', '', '', { update: true });
	notifier.notify('info.reminder', '', '', { destroy: true }); assert.equal(sent.length, 2);
	assert.equal(local.length, 5);
}
for (const opts of [{ standalone: true }, { origin: 'https://other.example' }, { path: '/other' }, { opaque: true }, { throwSend: true }]) {
	const { notifier, sent, local } = setup(opts);
	assert.equal(notifier.notify('info.newmail', 'A', 'B'), 'reference'); assert.equal(sent.length, 0); assert.equal(local.length, 1);
}
{
	const { notifier, sent, local, parent } = setup({ preserve: false });
	assert.equal(notifier.notify('info.newmail', 'A', 'B'), undefined);
	assert.equal(sent.length, 1); assert.equal(local.length, 0);
	assert.equal(notifier.notify('info.reminder', 'A', 'B', { persistent: true }), 'reference');
	parent.location.pathname = '/other';
	assert.equal(notifier.notify('info.newmail', 'A', 'B'), 'reference');
	assert.equal(sent.length, 2); assert.equal(local.length, 2);
}
console.log('All parent notification tests passed.');
