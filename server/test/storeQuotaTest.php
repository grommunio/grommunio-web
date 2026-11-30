<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/* Operations::getStoreQuota() maps the gromox quota properties to the client quota fields. */
defined('PR_QUOTA_WARNING_THRESHOLD') || define('PR_QUOTA_WARNING_THRESHOLD', 0x67210003);
defined('PR_PROHIBIT_SEND_QUOTA') || define('PR_PROHIBIT_SEND_QUOTA', 0x666E0003);
defined('PR_PROHIBIT_RECEIVE_QUOTA') || define('PR_PROHIBIT_RECEIVE_QUOTA', 0x666A0003);
defined('PR_STORAGE_QUOTA_LIMIT') || define('PR_STORAGE_QUOTA_LIMIT', 0x3FF50003);
defined('PR_MESSAGE_SIZE_EXTENDED') || define('PR_MESSAGE_SIZE_EXTENDED', 0x0E080014);

require_once dirname(__DIR__) . '/includes/core/class.operations.php';

$cases = [
	'none' => [[], [0, 0, 0]],
	'send and receive' => [[PR_PROHIBIT_SEND_QUOTA => 900, PR_PROHIBIT_RECEIVE_QUOTA => 1000], [0, 900, 1000]],
	'storage only' => [[PR_STORAGE_QUOTA_LIMIT => 1000], [0, 0, 1000]],
	'storage below receive' => [[PR_PROHIBIT_SEND_QUOTA => 1500, PR_PROHIBIT_RECEIVE_QUOTA => 2000, PR_STORAGE_QUOTA_LIMIT => 500], [0, 1500, 500]],
	'receive below storage' => [[PR_PROHIBIT_SEND_QUOTA => 900, PR_PROHIBIT_RECEIVE_QUOTA => 1000, PR_STORAGE_QUOTA_LIMIT => 1100], [0, 900, 1000]],
];
foreach ($cases as $label => [$props, $expected]) {
	$quota = Operations::getStoreQuota($props + [PR_MESSAGE_SIZE_EXTENDED => 2048]);
	$actual = [$quota['quota_warning'], $quota['quota_soft'], $quota['quota_hard']];
	if ($actual !== $expected || $quota['store_size'] != 2) {
		throw new RuntimeException("Store quota ({$label}): " . json_encode($quota));
	}
}

echo "Store quota checks passed\n";
