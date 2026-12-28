<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

$root = getenv('RECURRENCE_END_TEST_SOURCE') ?: dirname(__DIR__, 2);

$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Recurrence end date client checks skipped without node\n";
}
else {
	$script = <<<'JS'
		const assert = require('node:assert/strict');
		const vm = require('node:vm');
		const fs = require('node:fs');
		const root = process.argv[1] + '/client/grommunio/';
		const End = { NEVER: 0x23, N_OCCURRENCES: 0x22, ON_DATE: 0x21 };
		let methods, shown, saved;
		const Ext = {
			namespace() {}, reg() {}, apply: Object.assign, Panel: {},
			extend: (base, overrides) => { methods = overrides; const c = function() {}; c.superclass = { onOk() { saved++; } }; return c; },
			MessageBox: { show(config) { shown = config.msg; } },
		};
		const Grommunio = {
			common: { recurrence: { dialogs: {}, data: { RecurrenceEnd: End } } },
			core: { ui: { RecordContentPanel: {} } }, calendar: { ui: {} },
		};
		function load(file) {
			vm.runInNewContext(fs.readFileSync(root + file, 'utf8'), { Ext, Grommunio, _: text => text, Date: DateStub });
			return methods;
		}
		class DateStub extends Date {
			add(unit, days) { return new DateStub(this.getTime() + days * 864e5); }
		}
		Object.assign(DateStub, { DAY: 'd', dayInMillis: 864e5 });

		const panel = load('common/recurrence/dialogs/RecurrencePanel.js');
		const content = load('common/recurrence/dialogs/RecurrenceContentPanel.js');
		function ok(term, start, end, recurring = true) {
			shown = ''; saved = 0;
			const values = { recurring, recurrence_term: term };
			const rec = { phantom: true, get: name => values[name], isException: () => false };
			const recurrencePanel = Object.assign(Object.create(panel), {
				record: rec,
				startDateField: { getValue: () => new Date(start) },
				endOnDateField: {
					setMinValue(min) { this.min = min; },
					validate() { return new Date(end) >= this.min; },
					getActiveError: () => 'too early',
				},
			});
			content.onOk.call(Object.assign(Object.create(content), { record: rec, recurrencePanel, editRecurrence: true }));
			return shown || (saved ? 'saved' : 'nothing');
		}
		assert.equal(ok(End.ON_DATE, '2027-01-18', '2027-01-11'), 'too early', 'end before the start');
		assert.equal(ok(End.ON_DATE, '2027-01-18', '2027-01-18'), 'saved', 'end on the start');
		assert.equal(ok(End.N_OCCURRENCES, '2027-01-18', '2027-01-11'), 'saved', 'end after a number of occurrences');
		assert.equal(ok(End.NEVER, '2027-01-18', '2027-01-11'), 'saved', 'no end');

		const calendar = load('calendar/ui/CalendarPanel.js');
		function paste(term) {
			const data = { startdate: new DateStub('2027-03-02T10:00:00Z'), duration: 60 };
			const copy = { recurrence_term: term, recurrence_start: new Date('2027-01-18'), recurrence_end: new Date('2027-02-08') };
			calendar.copyRecurringProps({ data, get: name => data[name], set() {}, generateRecurringPattern() {}, updateTimezoneInformation() {} }, { get: name => copy[name] });
			return data.recurrence_end.toISOString().slice(0, 10);
		}
		DateStub.prototype.format = () => '02';
		assert.equal(paste(End.ON_DATE), '2027-03-23', 'pasted series keeps its length');
		assert.equal(paste(End.NEVER), '2027-03-02', 'pasted series without end');
		JS;

	$out = [];
	exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($root) . ' 2>&1', $out, $rc);
	if ($rc !== 0) {
		throw new RuntimeException("Recurrence end date:\n" . implode("\n", $out));
	}
}

if (extension_loaded('mapi')) {
	echo "Recurrence end date server checks skipped with php-mapi loaded\n";

	return;
}

define('PR_MESSAGE_CLASS', 1);
define('MAPI_E_INVALID_PARAMETER', 2);
if (!function_exists('_')) {
	function _($text) {
		return $text;
	}
}
if (!function_exists('mapi_setprops')) {
	function mapi_msgstore_getreceivefolder($store) {
		return 'folder';
	}
	function mapi_folder_createmessage($folder) {
		return new stdClass();
	}
	function mapi_setprops($message, $props) {}
}

class MAPIException extends Exception {
	public function __construct($message, $code, $previous, public $displayMessage) {
		parent::__construct($message, $code, $previous);
	}
}

/** A daily series, whose first occurrence is $offset days after its start. */
class Recurrence {
	public static int $offset = 0;
	public $recur;

	public function __construct($store, private $message) {
		$this->recur = $message->recur ?? null;
	}

	public function setRecurrence($tz, $props) {
		$this->message->recur = $props;
	}

	public function getItems($start, $end, $limit) {
		$first = $this->recur['start'] + self::$offset * 86400;

		return $first <= $this->recur['end'] ? [['basedate' => $first]] : [];
	}
}

require_once $root . '/server/includes/core/class.operations.php';

$GLOBALS['mapisession'] = new class {
	public function getDefaultMessageStore() {
		return 'store';
	}
};
$operations = (new ReflectionClass(Operations::class))->newInstanceWithoutConstructor();
$check = new ReflectionMethod(Operations::class, 'checkRecurrenceEnd');
$start = gmmktime(0, 0, 0, 1, 18, 2027);

// days from start to end, days from start to first occurrence, term, recurring, date in the error
$cases = [
	'end before the start' => [-7, 0, 0x21, true, '18/01/2027'],
	'end before the first occurrence' => [3, 6, 0x21, true, '24/01/2027'],
	'end on the start' => [0, 0, 0x21, true, null],
	'end after a number of occurrences' => [-7, 0, 0x22, true, null],
	'no end' => [-7, 0, 0x23, true, null],
	'single appointment' => [-7, 0, 0x21, false, null],
];
foreach ($cases as $name => [$days, Recurrence::$offset, $term, $recurring, $expected]) {
	$error = '';

	try {
		$check->invoke($operations, ['recurring' => $recurring, 'type' => 0x200A, 'term' => $term, 'start' => $start, 'end' => $start + $days * 86400], false);
	}
	catch (MAPIException $e) {
		$error = $e->displayMessage;
	}
	if ($expected === null ? $error !== '' : !str_contains($error, $expected)) {
		throw new RuntimeException("{$name}: unexpected result '{$error}'");
	}
}

echo "Recurrence end date checks passed\n";
