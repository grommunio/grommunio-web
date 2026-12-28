<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * The progress and outcome of one streamed AI request, kept on the server so
 * that the assistant window still gets the answer when its connection broke:
 * a tablet put the browser to sleep, the network dropped, a proxy timed out.
 * stream.php goes on when the browser goes away and records the request here,
 * under an id the browser chose for it; the window asks for it afterwards.
 *
 * One small JSON file per request, in a folder per user (a hash of the user
 * name) below TMP_PATH, readable by the web server's PHP only, kept KEEP
 * seconds after its last change and swept whenever a request starts. A cancel
 * (the window was closed, or asked again) is a marker file next to it, so that
 * the request and the cancel never write the same file.
 */
final class AIJob {
	public const KEEP = 7200;

	/** Seconds a request may stay "running" past its time limit before it counts as dead. */
	private const GRACE = 60;

	private int $checked = 0;
	private bool $cancel = false;

	private function __construct(private string $file, private array $data) {}

	/** Ids are chosen by the browser: 32 hex digits. */
	public static function valid(string $id): bool {
		return (bool) preg_match('/^[0-9a-f]{32}$/', $id);
	}

	private static function dir(): string {
		return TMP_PATH . '/ai-jobs';
	}

	private static function path(string $user, string $id): string {
		return self::dir() . '/' . hash('sha256', mb_strtolower($user)) . '/' . $id . '.json';
	}

	/**
	 * Record a new request; null when there is no valid id or nowhere to write.
	 *
	 * @param int $seconds the time limit of one call to the model; a request
	 *                     that continues a cut-off answer makes several
	 */
	public static function start(string $user, string $id, string $feature, int $seconds): ?self {
		if ($user === '' || !self::valid($id)) {
			return null;
		}
		self::sweep();
		$file = self::path($user, $id);
		$dir = dirname($file);
		if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
			return null;
		}
		$job = new self($file, ['state' => 'running', 'status' => '', 'feature' => $feature,
			'deadline' => time() + 4 * $seconds + self::GRACE]);
		$job->write();

		return $job;
	}

	/**
	 * Keep what stream.php sends: status, done, error. The pieces of a streamed
	 * answer are not kept, 'done' carries all of it.
	 */
	public function record(string $event, array $data): void {
		if ($this->data['state'] !== 'running') {
			return;
		}
		switch ($event) {
			case 'status':
				$this->data['status'] = (string) ($data['text'] ?? '');
				break;

			case 'done':
				$this->data = ['state' => 'done', 'text' => (string) ($data['text'] ?? ''), 'truncated' => !empty($data['truncated']),
					'model' => (string) ($data['model'] ?? '')] + $this->data;
				break;

			case 'error':
				$this->data = ['state' => 'error', 'message' => (string) ($data['message'] ?? '')] + $this->data;
				break;

			default:
				return;
		}
		$this->write();
	}

	/** At the end of stream.php: a request that ended without its outcome says so, nothing is kept of a cancelled one. */
	public function close(): void {
		$this->checked = 0;
		if ($this->cancelled()) {
			@unlink($this->file);
			@unlink(substr($this->file, 0, -5) . '.cancel');

			return;
		}
		if ($this->data['state'] === 'running') {
			$this->record('error', ['message' => _('The AI request stopped on the server without an answer. Please try again.')]);
		}
	}

	/**
	 * The window was closed or asked again: the request stops at its next look
	 * (a connection that broke is no cancel, that request goes on).
	 */
	public static function cancel(string $user, string $id): bool {
		if ($user === '' || !self::valid($id)) {
			return false;
		}
		$file = self::path($user, $id);

		return is_file($file) && @touch(substr($file, 0, -5) . '.cancel');
	}

	/** Whether the window cancelled this request (looked at no more than once a second). */
	public function cancelled(): bool {
		if (!$this->cancel && time() !== $this->checked) {
			$this->checked = time();
			$marker = substr($this->file, 0, -5) . '.cancel';
			clearstatcache(true, $marker);
			$this->cancel = is_file($marker);
		}

		return $this->cancel;
	}

	/**
	 * @return null|array state (running, done, error), status, text, truncated,
	 *                    model, message; null when the user has no such request
	 */
	public static function read(string $user, string $id): ?array {
		if ($user === '' || !self::valid($id)) {
			return null;
		}
		$raw = @file_get_contents(self::path($user, $id));
		$data = $raw === false ? null : json_decode($raw, true);
		if (!is_array($data)) {
			return null;
		}
		// still "running" past its time limit: php-fpm ended it without a word
		if (($data['state'] ?? '') === 'running' && time() > (int) ($data['deadline'] ?? 0)) {
			$data = ['state' => 'error', 'message' => _('The AI request stopped on the server without an answer. Please try again.')] + $data;
		}
		unset($data['feature'], $data['deadline']);

		return $data;
	}

	private function write(): void {
		$tmp = $this->file . '.' . bin2hex(random_bytes(4)) . '.tmp';
		if (@file_put_contents($tmp, json_encode($this->data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE)) !== false) {
			@chmod($tmp, 0600);
			@rename($tmp, $this->file);
		}
		else {
			@unlink($tmp);
		}
	}

	private static function sweep(): void {
		$old = time() - self::KEEP;
		foreach (glob(self::dir() . '/*/*') ?: [] as $file) {
			if ((int) @filemtime($file) < $old) {
				@unlink($file);
			}
		}
		foreach (glob(self::dir() . '/*', GLOB_ONLYDIR) ?: [] as $dir) {
			@rmdir($dir); // only an empty folder goes
		}
	}
}
