/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Focused regression coverage for SettingsModel.set() with an object as value.
 *
 * Run with: node --test client/test/settingsModelSetTest.js
 */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const STATE = 'grommunio/v1/state/models/appointment';

// The client gets this from ExtJS
Object.defineProperty(Array.prototype, 'clone', {value() {
	return this.slice();
}});

function clone(value) {
	return JSON.parse(JSON.stringify(value));
}

function createModel(state) {
	let prototype;
	const isObject = (value) => Object.prototype.toString.call(value) === '[object Object]';
	const context = vm.createContext({
		console,
		Ext: {
			namespace() {},
			isObject,
			isDate(value) {
				return Object.prototype.toString.call(value) === '[object Date]';
			},
			isString(value) {
				return typeof value === 'string';
			},
			isDefined(value) {
				return value !== undefined;
			},
			isEmpty(value) {
				return value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
			},
			pluck(list, key) {
				return list.map((item) => item[key]);
			},
			extend(superclass, overrides) {
				prototype = overrides;
				return function() {};
			},
			util: {},
		},
		Grommunio: {
			settings: {},
			core: {
				Util: {
					applyRecursive(target, source) {
						return Object.assign(target, clone(source));
					},
					uniqueArray(list, key) {
						const seen = new Set();
						return list.filter((item) => {
							const id = key ? item[key] : item;
							return !seen.has(id) && seen.add(id);
						});
					},
				},
			},
		},
	});
	const file = path.join(__dirname, '..', 'grommunio', 'settings', 'SettingsModel.js');
	vm.runInContext(fs.readFileSync(file, 'utf8'), context, {filename: 'SettingsModel.js'});

	return Object.assign(Object.create(prototype), {
		settings: {grommunio: {v1: {state: {models: {appointment: clone(state)}}}}},
		modified: [],
		deleted: [],
		restored: [],
		editing: false,
		afterEdit() {},
	});
}

// What save() sends
function pending(model) {
	return {
		set: Object.fromEntries(model.modified.filter((setting) => setting.value !== undefined)
			.map((setting) => [setting.path.slice(STATE.length + 1), clone(setting.value)])),
		deleted: Array.from(model.deleted, (key) => key.slice(STATE.length + 1)),
	};
}

const state = {
	current_data_mode: 3,
	last_used_folders: {store: ['a', 'b']},
	colorMap: {a: 'blue', b: 'green'},
};

test('only the settings which differ are sent', () => {
	const model = createModel(state);
	const value = {...clone(state), last_used_folders: {store: ['a', 'b', 'c']}, colorMap: {a: 'blue', b: 'pink', c: 'mint'}};
	model.set(STATE, clone(value));

	assert.deepEqual(pending(model), {
		set: {'last_used_folders/store': ['a', 'b', 'c'], 'colorMap/b': 'pink', 'colorMap/c': 'mint'},
		deleted: [],
	});
	assert.deepEqual(clone(model.settings.grommunio.v1.state.models.appointment), value);
});

test('settings which are gone are deleted, the others are left alone', () => {
	const model = createModel(state);
	const value = {current_data_mode: 3, colorMap: {a: 'blue'}};
	model.set(STATE, clone(value));

	assert.deepEqual(pending(model), {
		set: {},
		deleted: ['last_used_folders/store', 'last_used_folders', 'colorMap/b'],
	});
	assert.deepEqual(clone(model.settings.grommunio.v1.state.models.appointment), value);
});

test('a change which waits to be saved stays pending', () => {
	const model = createModel(state);
	model.set(STATE, {...clone(state), colorMap: {a: 'blue', b: 'pink'}});
	model.set(STATE, {...clone(state), current_data_mode: 1, colorMap: {a: 'blue', b: 'pink'}});

	assert.deepEqual(pending(model), {set: {'colorMap/b': 'pink', current_data_mode: 1}, deleted: []});
});

test('a single setting is sent as before', () => {
	const model = createModel(state);
	model.set(STATE + '/colorMap/a', 'red');
	model.set(STATE + '/colorMap/b', 'green');

	assert.deepEqual(pending(model), {set: {'colorMap/a': 'red'}, deleted: []});
});
