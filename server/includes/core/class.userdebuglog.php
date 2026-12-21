<?php

/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Buffers user-enabled debugging output for the current request.
 */
class UserDebugLog {
	public const SETTING = 'grommunio/v1/main/troubleshooting/debugging_gweb';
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
			self::withStoreLock(static function ($store) use ($data) {
				// A concurrent request may have turned logging off since collection started.
				$GLOBALS['settings']->refreshSettings();
				if ($GLOBALS['settings']->get(self::SETTING, false) === true) {
					MapiDebugWriter::write($store, MapiDebugWriter::WEB_DEBUG, $data);
				}
			});
		}
		catch (Throwable $e) {
			error_log('Cannot save the user debug log: ' . $e->getMessage());
		}
	}

	/** Stop logging and dispose of this user's mailbox debug data. */
	public static function disable(mixed $action): void {
		if ($action !== 'email' && $action !== 'drop') {
			throw new SettingsException(_('Invalid action for grommunio-web debug data.'));
		}

		try {
			self::withStoreLock(static function ($store) use ($action) {
				MapiDebugWriter::consume($store, MapiDebugWriter::WEB_DEBUG, static function (?string $data, mixed $source) use ($store) {
					if ($data !== null && $data !== '') {
						$session = $GLOBALS['mapisession'];
						MapiDebugWriter::deliverToInbox(
							$store,
							$source,
							$data,
							component: 'grommunio-web',
							subject: _('grommunio-web debug log'),
							body: _('The collected debug data is attached.'),
							owner: [
								PR_ENTRYID => $session->getUserEntryID(),
								PR_DISPLAY_NAME => $session->getFullName(),
								PR_EMAIL_ADDRESS => $session->getEmailAddress(),
								PR_SMTP_ADDRESS => $session->getSMTPAddress(),
							]
						);
					}
					$GLOBALS['settings']->set(self::SETTING, false);
					if (!$GLOBALS['settings']->saveSettings()) {
						throw new RuntimeException('Cannot save the debugging preference.');
					}
				}, readData: $action === 'email');
			});
		}
		catch (MAPIException|RuntimeException $e) {
			error_log('Cannot finish the user debug log: ' . $e->getMessage());

			throw new SettingsException(_('Could not finish processing the grommunio-web debug data.'));
		}
	}

	private static function withStoreLock(callable $callback): void {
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
			$callback($store);
		}
		finally {
			$lock->close();
		}
	}
}
