<?php

/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/** 
 * Buffers user-enabled debugging output for the current request.
 */
class UserDebugLog {
	private const SETTING = 'grommunio/v1/main/troubleshooting/debugging_gweb';
	private static string $buffer = '';
	private static bool $flushScheduled = false;

	/**
	 * Append text and numbers as given, and arrays as JSON. Include any desired separators.
	*/
	public static function collect(mixed ...$parts): void {
		if ($parts === [] || !isset($GLOBALS['settings']) || $GLOBALS['settings']->get(self::SETTING, false) !== true) {
			return;
		}

		$jsonFlags = JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR | JSON_UNESCAPED_UNICODE;
		foreach ($parts as $part) {
			self::$buffer .= is_array($part) ?
				json_encode($part, $jsonFlags) :
				str_replace("\0", '\0', (string) $part);
		}
		self::$buffer .= PHP_EOL;

		if (!self::$flushScheduled && self::$buffer !== '') {
			register_shutdown_function(self::flush(...));
			self::$flushScheduled = true;
		}
	}

	private static function flush(): void {
		$data = self::$buffer;
		self::$buffer = '';

		try {
			$writer = UMAPI_PATH . '/class.mapidebugwriter.php';
			if (!is_file($writer)) {
				throw new RuntimeException('The shared MAPI debug writer is unavailable.');
			}
			require_once $writer;

			$store = $GLOBALS['mapisession']->getDefaultMessageStore();
			if ($store === false) {
				throw new RuntimeException('The default mailbox store is unavailable.');
			}

			$lock = State::forStore('user-debug-log');
			if (!$lock->open()) {
				throw new RuntimeException('Cannot lock the mailbox debug log.');
			}

			try {
				MapiDebugWriter::write($store, MapiDebugWriter::WEB_DEBUG, $data);
			}
			finally {
				$lock->close();
			}
		}
		catch (Throwable $e) {
			error_log('Cannot save the user debug log: ' . $e->getMessage());
		}
	}
}
