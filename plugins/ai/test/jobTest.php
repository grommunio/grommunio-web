<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

if (!function_exists('_')) {
	function _(string $s): string {
		return $s;
	}
}
define('TMP_PATH', sys_get_temp_dir() . '/ai-job-test-' . bin2hex(random_bytes(4)));
require_once dirname(__DIR__) . '/php/lib/class.aijob.php';

function check(bool $ok, string $what): void {
	if (!$ok) {
		throw new RuntimeException("AI jobs: {$what}");
	}
}

$id = str_repeat('0a', 16);
$file = TMP_PATH . '/ai-jobs/' . hash('sha256', 'user@example.com') . "/{$id}.json";

try {
	check(AIJob::start('user@example.com', '../../etc/passwd', 'ask', 10) === null, 'malformed id accepted');
	check(AIJob::start('', $id, 'ask', 10) === null, 'request without a user accepted');

	$job = AIJob::start('User@example.com', $id, 'ask', 10);
	check(AIJob::read('user@example.com', $id)['state'] === 'running', 'new request is not running');
	check((fileperms($file) & 0777) === 0600, 'file is readable by others');
	check(AIJob::read('other@example.com', $id) === null, 'request of another user is readable');
	check(!AIJob::cancel('other@example.com', $id), 'request of another user can be cancelled');

	$job->record('done', ['text' => 'answer']);
	$job->record('error', ['message' => 'late']);
	$job->close();
	$outcome = AIJob::read('user@example.com', $id);
	check($outcome['state'] === 'done' && $outcome['text'] === 'answer', 'answer was not kept');

	$job = AIJob::start('user@example.com', $id, 'ask', 10);
	$job->close();
	check(AIJob::read('user@example.com', $id)['state'] === 'error', 'request without an outcome did not fail');

	AIJob::start('user@example.com', $id, 'ask', -100);
	check(AIJob::read('user@example.com', $id)['state'] === 'error', 'request past its deadline did not fail');

	$job = AIJob::start('user@example.com', $id, 'ask', 10);
	check(!$job->cancelled(), 'new request is cancelled');
	check(AIJob::cancel('user@example.com', $id), 'request cannot be cancelled');
	$job->record('done', ['text' => 'partial']);
	$job->close();
	check(AIJob::read('user@example.com', $id) === null, 'cancelled request was kept');

	AIJob::start('user@example.com', $id, 'ask', 10);
	touch($file, time() - AIJob::KEEP - 1);
	AIJob::start('user@example.com', str_repeat('0b', 16), 'ask', 10);
	check(AIJob::read('user@example.com', $id) === null, 'expired request was kept');
}
finally {
	foreach (glob(TMP_PATH . '/ai-jobs/*/*') as $f) {
		unlink($f);
	}
	array_map('rmdir', glob(TMP_PATH . '/ai-jobs/*'));
	@rmdir(TMP_PATH . '/ai-jobs');
	@rmdir(TMP_PATH);
}

echo "AI job checks passed\n";
