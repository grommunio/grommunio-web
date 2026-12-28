/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('mailing address follows the dropdowns and can be cleared', () => {
	const dialogs = {};
	let group = 0;
	vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../grommunio/contact/dialogs/ContactGeneralTab.js'), 'utf8'), {
		Grommunio: { contact: { dialogs } },
		Ext: {
			namespace() {}, form: {}, extend: (base, methods) => methods, reg() {},
			id: () => ++group, isEmpty: value => !value
		},
		_: text => text
	});
	const tab = dialogs.ContactGeneralTab;
	const data = { mailing_address: 1, home_address: 'Home', business_address: 'Office', other_address: 'Other' };
	tab.record = { get: key => data[key], set: (key, value) => { data[key] = value; } };
	const rows = Array.from(tab.createAddressFieldset({ labelWidth: 150 }).items);
	assert.equal(rows.length, 2);
	tab.addressFieldset = { items: { each: (fn, scope) => rows.forEach(fn, scope) } };
	const controls = rows.map(row => {
		const [column, area] = row.items;
		const [button, box] = column.items;
		assert.equal(button.xtype, 'splitbutton');
		assert.equal(box.boxLabel, 'This is the mailing address');
		assert.equal(area.height, 100);
		row.findByType = type => [{ splitbutton: button, checkbox: box, textarea: area, textfield: area }[type]];
		button.setText = text => { button.text = text; };
		area.getName = () => area.name;
		area.el = { dom: {} };
		area.setValue = value => { area.value = value; };
		box.findParentByType = button.menu.findParentByType = () => row;
		box.suspendEvents = () => { box.suspended = true; };
		box.resumeEvents = () => { box.suspended = false; };
		box.setValue = value => {
			box.checked = value;
			if (!box.suspended) {
				box.listeners.check.call(tab, box, value);
			}
		};
		for (const item of button.menu.items) {
			item.initialConfig = { text: item.text };
			item.setChecked = () => button.menu.items.forEach(entry => { entry.checked = entry === item; });
		}
		const select = name => {
			const item = button.menu.items.find(entry => entry.name === name);
			item.setChecked(true);
			button.menu.listeners.click.call(tab, button.menu, item);
		};
		return { box, button, area, select };
	});
	const [first, second] = controls;
	const checked = () => controls.filter(row => row.box.checked).map(row => row.area.name);
	tab.updateMailingAddress();
	assert.deepEqual(checked(), ['home_address']);
	first.box.setValue(true);
	assert.equal(data.mailing_address, 2);
	assert.deepEqual(checked(), ['business_address']);
	first.select('other_address');
	assert.deepEqual(checked(), []);
	assert.equal(data.mailing_address, 2);
	assert.equal(first.area.value, 'Other');
	first.box.setValue(true);
	assert.equal(data.mailing_address, 3);
	second.select('other_address');
	assert.equal(first.area.name, 'home_address');
	assert.equal(first.button.text, 'Home');
	assert.equal(second.box.checked, true);
	assert.deepEqual(checked(), ['other_address']);
	second.box.setValue(false);
	assert.equal(data.mailing_address, 0);
	assert.deepEqual(checked(), []);
	first.box.setValue(true);
	assert.equal(data.mailing_address, 1);
});
