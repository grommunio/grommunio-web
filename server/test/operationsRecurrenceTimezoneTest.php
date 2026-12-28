<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

if (extension_loaded('mapi')) {
	echo "Recurrence timezone checks skipped with php-mapi loaded\n";

	return;
}

function parseTimezoneDefinition(?string $tzdef): array {
	return json_decode($tzdef, true);
}

class TimezoneUtil {
	public static function GetTzFromTimezoneDef($tzdef) {
		return $tzdef;
	}

	public static function GetBiasAtUtc($utctime, $tz) {
		return $tz['timezone'];
	}
}

require_once dirname(__DIR__) . '/includes/core/class.operations.php';

$operations = (new ReflectionClass(Operations::class))->newInstanceWithoutConstructor();
$method = new ReflectionMethod(Operations::class, 'getRecurrenceTimezone');
$client = array_fill_keys(['timezonedst', 'dststartmonth', 'dststartweek', 'dststartday', 'dststarthour', 'dstendmonth', 'dstendweek', 'dstendday', 'dstendhour'], 0) + ['timezone' => 1];

// name of the timezone, bias of its definition, expected bias
$cases = [
	'current definition' => ['Asia/Tokyo', -540, -540],
	'outdated definition' => ['Asia/Tokyo', -480, 1],
	'no definition' => ['Asia/Tokyo', null, 1],
	'name unknown to PHP' => ['Bogus/Zone', -540, 1],
];
foreach ($cases as $name => [$iana, $bias, $expected]) {
	$tzdef = $bias === null ? false : json_encode(['timezone' => $bias]);
	$tz = $method->invoke($operations, $client + ['timezone_iana' => $iana], $tzdef);
	if ($tz['timezone'] !== $expected) {
		throw new RuntimeException(sprintf('%s: expected bias %d, got %d', $name, $expected, $tz['timezone']));
	}
}

echo "Recurrence timezone checks passed\n";
