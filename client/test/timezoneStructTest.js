/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Focused regression coverage for Date.getTimezoneStruct().
 *
 * Run with: node --test client/test/timezoneStructTest.js
 *
 * The host timezone is not consulted. Each case installs an offset function.
 * Years are the current calendar year, because the original scan always walks
 * that year. This does not execute the PHP/MAPI recurrence serializer.
 */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const FIELDS = [
	'timezone', 'timezonedst',
	'dststartday', 'dststartweek', 'dststartmonth', 'dststarthour',
	'dstendday', 'dstendweek', 'dstendmonth', 'dstendhour',
];

function loadDate() {
	const context = vm.createContext({
		console,
		Ext: {
			apply: Object.assign,
			isDefined(value) {
				return value !== undefined;
			},
		},
	});
	context.global = context;
	context.Date = Date;
	Date.prototype.clone = function() {
		return new Date(this.getTime());
	};
	// Ext's ISO week, copied so getWeekOfMonth matches the client.
	Date.prototype.getWeekOfYear = function() {
		const ms1d = 864e5;
		const ms7d = 7 * ms1d;
		const dayNumber = Date.UTC(this.getFullYear(), this.getMonth(), this.getDate() + 3) / ms1d;
		const weekNumber = Math.floor(dayNumber / 7);
		const weekYear = new Date(weekNumber * ms7d).getUTCFullYear();

		return weekNumber - Math.floor(Date.UTC(weekYear, 0, 7) / ms7d) + 1;
	};
	Date.DAY = 'd';

	const source = fs.readFileSync(path.join(__dirname, '..', 'grommunio', 'Date.js'), 'utf8');
	vm.runInContext(source, context, {filename: 'Date.js'});

	return context.Date;
}

const DateApi = loadDate();
const nativeOffset = Date.prototype.getTimezoneOffset;
let offsetOf = function() {
	return nativeOffset.call(this);
};

Date.prototype.getTimezoneOffset = function() {
	return offsetOf(this);
};

function useZone(fn) {
	offsetOf = fn;
}

function nthSunday(year, month, n) {
	const first = new Date(year, month, 1, 5, 0, 0, 0);
	const lead = first.getDay() === 0 ? 0 : 7 - first.getDay();

	return new Date(year, month, 1 + lead + ((n - 1) * 7), 5, 0, 0, 0);
}

function structWeek(date) {
	const week = date.getWeekOfMonth();

	return week === 4 ? 5 : week;
}

function assertComplete(struct) {
	assert.notDeepEqual(struct, {});
	FIELDS.forEach(function(field) {
		assert.equal(typeof struct[field], 'number', field);
		assert.equal(Number.isNaN(struct[field]), false, field);
	});
}

function assertFixed(struct, offset) {
	assertComplete(struct);
	assert.equal(struct.timezone, offset);
	assert.equal(struct.timezonedst, 0);
	assert.equal(struct.dststartday, 0);
	assert.equal(struct.dststartweek, 0);
	assert.equal(struct.dststartmonth, 0);
	assert.equal(struct.dststarthour, 0);
	assert.equal(struct.dstendday, 0);
	assert.equal(struct.dstendweek, 0);
	assert.equal(struct.dstendmonth, 0);
	assert.equal(struct.dstendhour, 0);
}

function assertDaylight(struct, expected) {
	assertComplete(struct);
	assert.equal(struct.timezone, expected.timezone);
	assert.equal(struct.timezonedst, expected.timezonedst);
	assert.equal(struct.dststartday, 0);
	assert.equal(struct.dstendday, 0);
	assert.equal(struct.dststarthour, 2);
	assert.equal(struct.dstendhour, 3);
	assert.equal(struct.dststartmonth, expected.dststartmonth);
	assert.equal(struct.dstendmonth, expected.dstendmonth);
	assert.equal(struct.dststartweek, expected.dststartweek);
	assert.equal(struct.dstendweek, expected.dstendweek);
}

function northern(standard, daylight) {
	return function(date) {
		const year = date.getFullYear();
		const start = nthSunday(year, 2, 2);
		const end = nthSunday(year, 10, 1);

		return date >= start && date < end ? daylight : standard;
	};
}

function southern(standard, daylight) {
	return function(date) {
		const year = date.getFullYear();
		const end = nthSunday(year, 3, 1);
		const start = nthSunday(year, 9, 1);

		return date >= start || date < end ? daylight : standard;
	};
}

function oneTransition(before, after) {
	const change = nthSunday(new Date().getFullYear(), 5, 2);

	return function(date) {
		return date < change ? before : after;
	};
}

test('fixed whole-hour offset has no daylight fields', function() {
	useZone(function() {
		return 360;
	});
	assertFixed(DateApi.getTimezoneStruct(), 360);
});

test('fixed fractional-hour offset is kept in minutes', function() {
	useZone(function() {
		return -345;
	});
	assertFixed(DateApi.getTimezoneStruct(), -345);
});

test('ordinary northern daylight time keeps the standard bias and the negative daylight delta', function() {
	const year = new Date().getFullYear();
	const standard = 300;
	const daylight = 240;

	useZone(northern(standard, daylight));
	assertDaylight(DateApi.getTimezoneStruct(), {
		timezone: standard,
		timezonedst: daylight - standard,
		dststartmonth: 3,
		dstendmonth: 11,
		dststartweek: structWeek(nthSunday(year, 2, 2)),
		dstendweek: structWeek(nthSunday(year, 10, 1)),
	});
});

test('ordinary southern daylight time starts after the later transition', function() {
	const year = new Date().getFullYear();
	const standard = -600;
	const daylight = -660;

	useZone(southern(standard, daylight));
	assertDaylight(DateApi.getTimezoneStruct(), {
		timezone: standard,
		timezonedst: daylight - standard,
		dststartmonth: 10,
		dstendmonth: 4,
		dststartweek: structWeek(nthSunday(year, 9, 1)),
		dstendweek: structWeek(nthSunday(year, 3, 1)),
	});
});

test('a year with one offset increase returns the current offset and no daylight period', function() {
	useZone(oneTransition(300, 360));
	assertFixed(DateApi.getTimezoneStruct(), (new Date()).getTimezoneOffset());
});

test('a year with one offset decrease returns the current offset and no daylight period', function() {
	useZone(oneTransition(360, 300));
	assertFixed(DateApi.getTimezoneStruct(), (new Date()).getTimezoneOffset());
});

test('a single fractional-hour transition is kept in minutes', function() {
	useZone(oneTransition(-345, -285));
	assertFixed(DateApi.getTimezoneStruct(), (new Date()).getTimezoneOffset());
});
