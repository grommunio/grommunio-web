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
	private const TIMESTAMP_FORMAT = 'Y-m-d\TH:i:s\Z';
	private static string $buffer = '';
	private static bool $flushScheduled = false;

	/**
	 * Appends a timestamped entry with text and numbers as given, and arrays as JSON.
	 * Includes any desired separators between parts.
	 */
	public static function collect(mixed ...$parts): void {
		if ($parts === [] || !isset($GLOBALS['settings']) || $GLOBALS['settings']->get(self::SETTING, false) !== true) {
			return;
		}

		$jsonFlags = JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR | JSON_UNESCAPED_UNICODE;
		self::$buffer .= gmdate(self::TIMESTAMP_FORMAT) . ' ';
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
					$data .= gmdate(self::TIMESTAMP_FORMAT) . ' -------- End' . PHP_EOL;
					MapiDebugWriter::write($store, MapiDebugWriter::WEB_DEBUG, $data);
				}
			});
		}
		catch (Throwable $e) {
			error_log('Cannot save the user debug log: ' . $e->getMessage());
		}
	}

	/**
	 * Starts logging and records when the preference was enabled.
	 */
	public static function enable(): void {
		try {
			self::withStoreLock(static function ($store) {
				$settings = $GLOBALS['settings'];
				$settings->refreshSettings();
				$previous = $settings->get(self::SETTING);
				if ($previous === true) {
					return;
				}

				$settings->set(self::SETTING, true);

				try {
					if (!$settings->saveSettings()) {
						throw new RuntimeException('Cannot save the debugging preference.');
					}
					MapiDebugWriter::setEnableTime($store, MapiDebugWriter::WEB_DEBUG_ENABLE_TIME, time());
				}
				catch (MAPIException|RuntimeException|SettingsException $e) {
					if ($previous === null) {
						$settings->delete(self::SETTING);
					}
					else {
						$settings->set(self::SETTING, $previous);
					}
					if (!$settings->saveSettings()) {
						throw new RuntimeException('Cannot restore the debugging preference after failing to enable it.', 0, $e);
					}

					throw $e;
				}
			});
		}
		catch (MAPIException|RuntimeException $e) {
			error_log('Cannot start the user debug log: ' . $e->getMessage());

			throw new SettingsException(_('Could not enable grommunio-web debugging.'));
		}
	}

	/**
	 * Stops logging and clears the enable time. Dispose of the log when requested.
	 */
	public static function disable(mixed $action = null): void {
		if ($action !== null && $action !== 'email' && $action !== 'drop') {
			throw new SettingsException(_('Invalid action for grommunio-web debug data.'));
		}

		try {
			self::withStoreLock(static function ($store) use ($action) {
				$property = $action === null ? null : MapiDebugWriter::WEB_DEBUG;
				MapiDebugWriter::consume($store, $property, static function (?string $data, mixed $source) use ($store) {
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
				}, readData: $action === 'email', enableTimeProperty: MapiDebugWriter::WEB_DEBUG_ENABLE_TIME);
			});
		}
		catch (MAPIException|RuntimeException $e) {
			error_log('Cannot finish the user debug log: ' . $e->getMessage());

			throw new SettingsException(_('Could not finish processing the grommunio-web debug data.'));
		}
	}

	/**
	 * Returns the enable time when web debugging has been on for more than 24 hours.
	 */
	public static function getOverdueEnableTime(): ?int {
		if ($GLOBALS['settings']->get(self::SETTING, false) !== true) {
			return null;
		}

		try {
			$store = self::getStore();
			$enabledAt = MapiDebugWriter::getEnableTime($store, MapiDebugWriter::WEB_DEBUG_ENABLE_TIME);

			return $enabledAt !== null && time() - $enabledAt > SECONDS_PER_DAY ? $enabledAt : null;
		}
		catch (Throwable $e) {
			error_log('Cannot check the user debug log age: ' . $e->getMessage());

			return null;
		}
	}

	private static function getStore(): mixed {
		$writer = UMAPI_PATH . '/class.mapidebugwriter.php';
		if (!is_file($writer)) {
			throw new RuntimeException('The shared MAPI debug writer is unavailable.');
		}
		require_once $writer;

		$store = $GLOBALS['mapisession']->getDefaultMessageStore();
		if ($store === false) {
			throw new RuntimeException('The default mailbox store is unavailable.');
		}

		return $store;
	}

	private static function withStoreLock(callable $callback): void {
		$store = self::getStore();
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
