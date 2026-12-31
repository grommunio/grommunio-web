/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Focused regression coverage for MultiFolderContextModel.getColorScheme().
 *
 * Run with: node --test client/test/calendarColorSchemeTest.js
 */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const SCHEMES = ['pink', 'yellow', 'green', 'blue'].map((name) => ({name}));

function createModel(colorMap) {
	let prototype;
	const context = vm.createContext({
		console,
		Ext: {
			namespace() {},
			isDefined(value) {
				return value !== undefined;
			},
			isEmpty(value) {
				return value === undefined || value === null || value === '';
			},
			extend(superclass, overrides) {
				prototype = overrides;
				return function() {};
			},
		},
		Grommunio: {
			core: {
				ColorSchemes: {
					getColorScheme(name) {
						return SCHEMES.find((scheme) => scheme.name === name);
					},
				},
			},
		},
	});
	const file = path.join(__dirname, '..', 'grommunio', 'core', 'MultiFolderContextModel.js');
	vm.runInContext(fs.readFileSync(file, 'utf8'), context, {filename: 'MultiFolderContextModel.js'});

	const events = [];
	return Object.assign(Object.create(prototype), {
		colorMap,
		colorScheme: SCHEMES,
		events,
		fireEvent(name) {
			events.push(name);
		},
	});
}

test('a folder without a color gets one, which is stored', () => {
	const model = createModel({});
	const scheme = model.getColorScheme('00aa');

	assert.ok(SCHEMES.includes(scheme));
	assert.deepEqual(model.colorMap, {'00aa': scheme.name});
	assert.deepEqual(model.events, ['colormapchanged']);
	assert.equal(model.getColorScheme('00aa'), scheme);
	assert.equal(model.events.length, 1);
});

test('a chosen color is kept, also for the favorites node', () => {
	const model = createModel({'00aa': 'blue'});

	assert.equal(model.getColorScheme('00aa').name, 'blue');
	assert.equal(model.getColorScheme('favorites-00aa').name, 'blue');
	assert.deepEqual(model.events, []);
});

test('an empty entryid gets a color which is not stored', () => {
	const model = createModel({'00aa': 'blue'});

	assert.ok(SCHEMES.includes(model.getColorScheme('')));
	assert.ok(SCHEMES.includes(model.getColorScheme('favorites-')));
	assert.deepEqual(model.colorMap, {'00aa': 'blue'});
	assert.deepEqual(model.events, []);
});
