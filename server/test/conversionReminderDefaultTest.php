<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

foreach ([
	'PT_LONG' => 0x0003, 'PT_BINARY' => 0x0102, 'PT_MV_STRING8' => 0x101E, 'PT_MV_BINARY' => 0x1102,
	'PT_SRESTRICTION' => 0x00FD, 'PT_ACTIONS' => 0x00FE, 'MVI_FLAG' => 0x3000,
	'PR_ENTRYID' => 0x0FFF0102, 'PR_PARENT_ENTRYID' => 0x0E090102, 'PR_STORE_ENTRYID' => 0x0FFB0102,
	'PR_RULE_ID' => 0x66740014, 'PR_HTML' => 0x10130102,
] as $name => $value) {
	if (!defined($name)) {
		define($name, $value);
	}
}

if (!function_exists('mapi_prop_type')) {
	function mapi_prop_type($proptag) {
		return $proptag & 0xFFFF;
	}
}

require_once __DIR__ . '/../includes/core/class.conversion.php';

$default = 0x5AE980E1;
$mapping = ['reminder_minutes' => 0x80010003, 'busystatus' => 0x80020003];
$convert = static function ($minutes) use ($mapping, $default) {
	$row = [0x80010003 => $minutes, 0x80020003 => $default];

	return Conversion::mapMAPI2XML($mapping, $row)['props'];
};
$allDayMapping = $mapping + ['alldayevent' => 0x8003000B];
$convertAllDay = static function ($allDay) use ($allDayMapping, $default) {
	$row = [0x80010003 => $default, 0x80020003 => 0, 0x8003000B => $allDay];

	return Conversion::mapMAPI2XML($allDayMapping, $row)['props']['reminder_minutes'];
};

unset($GLOBALS['settings']);
if ($convert($default) !== ['reminder_minutes' => 15, 'busystatus' => $default]) {
	throw new RuntimeException('The default reminder was not resolved to 15 minutes');
}
if ($convert(30)['reminder_minutes'] !== 30 || $convert(0)['reminder_minutes'] !== 0) {
	throw new RuntimeException('A reminder of its own was not kept');
}
if ($convertAllDay(true) !== 1080 || $convertAllDay(false) !== 15) {
	throw new RuntimeException('The default reminder of an all-day item was not resolved to 18 hours');
}

$GLOBALS['settings'] = new class {
	public function get($path, $default = null) {
		return [
			'grommunio/v1/contexts/calendar/default_reminder_time' => 30,
			'grommunio/v1/contexts/calendar/default_allday_reminder_time' => 720,
		][$path] ?? $default;
	}
};
if ($convert($default)['reminder_minutes'] !== 30 || Conversion::reminderMinutes($default) !== 30) {
	throw new RuntimeException('The default reminder of the user was not used');
}
if ($convertAllDay(true) !== 720 || Conversion::reminderMinutes($default, true) !== 720) {
	throw new RuntimeException('The all-day default reminder of the user was not used');
}
if (Conversion::reminderMinutes(0) !== 0 || Conversion::reminderMinutes(1080) !== 1080) {
	throw new RuntimeException('A reminder of its own was not kept');
}

$now = time();
$moves = [
	// signal, start, fit, expected
	'delivered, reminder still ahead' => [$now + 7200, $now + 7200, $now + 6300, true],
	'far off signal time, reminder still ahead' => [$now + 86400 * 400000, $now + 7200, $now + 6300, true],
	'delivered, inside the reminder window' => [$now + 600, $now + 600, $now - 300, true],
	'snoozed after the start' => [$now + 300, $now - 3600, $now - 4500, false],
	'far off signal time, start passed' => [$now + 86400 * 400000, $now - 3600, $now - 4500, false],
	'already earlier' => [$now + 3600, $now + 7200, $now + 6300, false],
	'no start' => [$now + 3600, 0, -900, false],
];
foreach ($moves as $case => [$signal, $start, $fit, $expected]) {
	if (Conversion::reminderSignalMoves($signal, $start, $fit) !== $expected) {
		throw new RuntimeException('Wrong signal time decision: ' . $case);
	}
}

echo "Conversion reminder default checks passed\n";
