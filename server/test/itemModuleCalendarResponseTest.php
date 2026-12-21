<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// An opened meeting request carries the response its calendar item holds.
// Runs in a child PHP without extensions so the mapi functions can be stubbed.
$child = <<<'PHP'
	define('PR_STORE_ENTRYID', 1);
	define('PR_PARENT_ENTRYID', 2);
	define('PR_ENTRYID', 3);
	define('UPDATECOUNTER', 10);
	define('GOID', 11);
	define('RECURRING', 12);
	define('RESPONSESTATUS', 13);
	define('REPLYTIME', 14);
	define('REPLYNAME', 15);
	define('COUNTERPROPOSAL', 16);
	define('olResponseNone', 0);
	define('olResponseTentative', 2);
	define('olResponseAccepted', 3);
	define('olResponseNotResponded', 5);

	class GrommunioException extends Exception {}

	class MAPIException extends Exception {}

	function mapi_getprops($object, $props = null) {
		return array_intersect_key($GLOBALS['objects'][$object], array_flip($props));
	}

	class Meetingrequest {
		public $message = 'request';
		public $proptags = [
			'updatecounter' => UPDATECOUNTER,
			'goid' => GOID,
			'recurring' => RECURRING,
			'responsestatus' => RESPONSESTATUS,
			'replytime' => REPLYTIME,
			'apptreplyname' => REPLYNAME,
			'counter_proposal' => COUNTERPROPOSAL,
		];

		public function __construct(private $basedate = false, private $exception = false, private $item = 'item') {}

		public function getCorrespondentCalendarItem() {
			return $this->item;
		}

		public function getBasedateFromGlobalID($goid) {
			return $this->basedate;
		}

		public function getExceptionItem($item, $basedate) {
			return $this->exception;
		}

		public function isMeetingRequestResponse() {
			return false;
		}
	}

	require $argv[1] . '/includes/modules/class.module.php';
	require $argv[1] . '/includes/modules/class.itemmodule.php';

	class Harness extends ItemModule {
		public function __construct() {}
	}

	function response($item, $req, $exception = []) {
		$GLOBALS['objects'] = [
			'request' => [GOID => 'goid'],
			'item' => [PR_STORE_ENTRYID => 's', PR_PARENT_ENTRYID => 'p', PR_ENTRYID => 'e'] + $item,
			'exception' => $exception,
		];
		$props = (new Harness())->getCalendarItemProps($req);

		return [$props['appointment_responsestatus'], $props['appointment_reply_time'], $props['appointment_reply_name'], $props['appointment_counter_proposal']];
	}

	function check($got, $expected, $what) {
		if ($got !== $expected) {
			echo $what . ': ' . json_encode($got) . "\n";

			exit(1);
		}
	}

	$accepted = [RESPONSESTATUS => olResponseAccepted, REPLYTIME => 1700000000, REPLYNAME => 'Anna'];
	$tentative = [RESPONSESTATUS => olResponseTentative, REPLYTIME => 1700003600];

	check(response($accepted, new Meetingrequest()), [olResponseAccepted, 1700000000, 'Anna', false], 'accepted meeting');
	check(response([RESPONSESTATUS => olResponseNotResponded], new Meetingrequest()), [olResponseNotResponded, null, '', false], 'unanswered meeting');
	check(response([], new Meetingrequest()), [olResponseNone, null, '', false], 'meeting without a response status');
	check(response($tentative + [COUNTERPROPOSAL => true], new Meetingrequest()), [olResponseTentative, 1700003600, '', true], 'proposed time');
	check(response($accepted + [RECURRING => true], new Meetingrequest()), [olResponseAccepted, 1700000000, 'Anna', false], 'accepted series');
	check(response($accepted + [RECURRING => true], new Meetingrequest(1700006400, 'exception'), $tentative + [COUNTERPROPOSAL => true]), [olResponseTentative, 1700003600, '', true], 'occurrence with an exception');
	check(response($accepted + [RECURRING => true, COUNTERPROPOSAL => true], new Meetingrequest(1700006400)), [olResponseNone, null, '', false], 'occurrence without an exception');
	check(response($accepted + [RECURRING => false], new Meetingrequest(1700006400)), [olResponseAccepted, 1700000000, 'Anna', false], 'occurrence kept as a single appointment');
	check((new Harness())->getCalendarItemProps(new Meetingrequest(false, false, false)), false, 'missing calendar item');
	echo "ok\n";
PHP;

$file = tempnam(sys_get_temp_dir(), 'imcr');
file_put_contents($file, "<?php\n" . $child);
$out = [];
exec(escapeshellarg(PHP_BINARY) . ' -n ' . escapeshellarg($file) . ' ' . escapeshellarg(dirname(__DIR__)) . ' 2>&1', $out, $status);
unlink($file);
if ($status !== 0 || $out !== ['ok']) {
	throw new RuntimeException("Calendar response checks failed:\n" . implode("\n", $out));
}
echo "Calendar response checks passed\n";
