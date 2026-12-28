<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Keycloak calls must not hold the PHP session lock: every other request of
 * the browser waits for that lock in session_start(). Real PHP file-session
 * locks and worker processes; Keycloak is a stub whose HTTP calls sleep or
 * fail on demand. KEYCLOAK_LOCK_TEST_SOURCE may name another version of
 * class.webappauthentication.php (the lock tests then show what changed).
 */
const LOCK_WAIT_LIMIT = 0.6;
const KEYCLOAK_DELAY = 2;

ini_set('session.use_cookies', '0');
ini_set('session.use_only_cookies', '0');
ini_set('session.cache_limiter', '');
ini_set('session.save_handler', 'files');

define('BASE_PATH', dirname(__DIR__, 2) . '/');
define('NOERROR', 0);
define('MAPI_E_LOGON_FAILED', 0x80040111);
define('MAPI_E_UNCONFIGURED', 0x8004011C);
define('MAPI_E_NETWORK_ERROR', 0x80040115);
define('MAPI_E_END_OF_SESSION', 0x80040200);
define('MAPI_E_INVALID_WORKSTATION_ACCOUNT', 0x80040116);
define('ecUnknownUser', 0x000003EB);
define('DEFAULT_SERVER', 'default:');
define('DISABLE_FINGERPRINT_CHECK', false);

function useSecureCookies() {
	return false;
}

function appendDefaultDomain($user) {
	return $user;
}

function removeHTTPControlCharacters($value) {
	return $value;
}

function get_mapi_error_name($code) {
	return (string) $code;
}

/** Keycloak stub: the HTTP calls are logged and sleep or fail as $GLOBALS['kc'] says. */
class KeyCloak {
	public $access_token;
	public $redirect_url = 'https://webmail.example/web';
	protected $last_refresh_time;

	public function __construct() {
		$this->access_token = new TestToken('token-1');
	}

	public function get_last_refresh_time(): ?int {
		return $this->last_refresh_time;
	}

	public function set_last_refresh_time(int $time): void {
		$this->last_refresh_time = $time;
	}

	public function refresh_grant_req(): bool {
		return $this->http('refresh', $GLOBALS['kc']['refresh'] ?? true, 'token-2');
	}

	public function validate_grant(): bool {
		return $this->http('validate', $GLOBALS['kc']['validate'] ?? true, null);
	}

	public function client_credential_grant_req(string $code): bool {
		return $this->http('code', true, 'token-login');
	}

	public function is_expired(): bool {
		return !$this->access_token || $this->access_token->is_expired();
	}

	public function login_url($redirectUrl): string {
		// Like WebAppKeyCloak::login_url(): the OAuth state lives in the session.
		$_SESSION['_keycloak_oauth_states']['new'] = session_status() === PHP_SESSION_ACTIVE;

		return 'https://keycloak.example/auth';
	}

	public function consumeState($state) {
		$states = $_SESSION['_keycloak_oauth_states'] ?? [];
		$valid = is_string($state) && isset($states[$state]);
		unset($states[$state]);
		$_SESSION['_keycloak_oauth_states'] = $states;

		return $valid;
	}

	private function http(string $what, bool $result, ?string $token): bool {
		file_put_contents($GLOBALS['kc']['log'], $what . ' ' . (session_status() === PHP_SESSION_ACTIVE ? 'locked' : 'free') . "\n", FILE_APPEND | LOCK_EX);
		sleep($GLOBALS['kc']['delay'] ?? 0);
		if (!empty($GLOBALS['kc']['throw'])) {
			throw new RuntimeException('Keycloak stub failure');
		}
		if (!empty($GLOBALS['kc']['break'])) {
			// the session cannot be opened again after this call
			session_save_path('/nonexistent/grommunio-keycloak-lock-test');
		}
		if ($result && $token !== null) {
			$this->access_token = new TestToken($token);
		}

		return $result;
	}
}

class WebAppKeyCloak extends KeyCloak {
	public static function getInstance() {
		return new self();
	}
}

class TestToken {
	public function __construct(private string $payload, private bool $expired = false) {}

	public function is_expired(): bool {
		return $this->expired;
	}

	public function get_payload() {
		return $this->payload;
	}

	public function get_claims($claim) {
		return 'user@example.com';
	}
}

class WebAppSession {
	public static function getInstance() {
		return new self();
	}

	public function hasTimedOut() {
		return false;
	}

	public function destroy() {}
}

class MAPISession {
	public function logon_token($email, $token) {
		file_put_contents($GLOBALS['kc']['log'] . '.logon', "logon\n", FILE_APPEND | LOCK_EX);

		return NOERROR;
	}

	public function getSession() {
		return false;
	}

	public function setSession($session) {}

	public function getFullName() {
		return 'User';
	}

	public function getCompanyName() {
		return '';
	}
}

class BrowserFingerprint {
	public static function getFingerprint() {
		return 'fingerprint';
	}
}

foreach (['class.encryptionstore.php', getenv('KEYCLOAK_LOCK_TEST_SOURCE') ?: 'class.webappauthentication.php'] as $file) {
	$path = str_contains($file, '/') ? $file : dirname(__DIR__) . '/includes/core/' . $file;
	$source = preg_replace('/^require_once .*;$/m', '', file_get_contents($path));
	$source = preg_replace('/^WebAppAuthentication::getInstance\(\);$/m', '', $source);
	eval('?>' . $source);
}

$authReflection = new ReflectionClass(WebAppAuthentication::class);
$storeReflection = new ReflectionClass(EncryptionStore::class);
foreach (['_initializionVector' => str_repeat('i', 16), '_encryptionKey' => str_repeat('k', 16)] as $field => $value) {
	$storeReflection->getProperty($field)->setValue(null, $value);
}

/*
 * Worker: run one authentication step in the session and report.
 * argv: --worker <dir> <session id> <step> <open|closed> <kc json>.
 */
if (($argv[1] ?? '') === '--worker') {
	[, , $directory, $id, $step, $mode, $kc] = $argv;
	$GLOBALS['kc'] = json_decode($kc, true, 512, JSON_THROW_ON_ERROR);
	ini_set('display_errors', '0');
	ini_set('log_errors', '0');
	// error_log() messages of the code under test
	ini_set('error_log', $directory . '/worker-errors.log');
	if (!empty($GLOBALS['kc']['strict'])) {
		ini_set('session.use_strict_mode', '1');
	}
	session_save_path($directory);
	session_id($id);
	session_start();
	if ($mode === 'closed') {
		// grommunio.php: WebAppSession closes the session before authenticating
		session_write_close();
	}
	$start = microtime(true);
	$exception = null;

	try {
		if ($step === 'renew') {
			$result = WebAppAuthentication::regenerate_access_token();
		}
		else {
			$result = WebAppAuthentication::authenticateWithAccessToken('code', $step);
		}
	}
	catch (RuntimeException $e) {
		$result = null;
		$exception = $e->getMessage();
	}
	echo json_encode([
		'result' => $result,
		'exception' => $exception,
		'authenticated' => WebAppAuthentication::isAuthenticated(),
		'active' => session_status() === PHP_SESSION_ACTIVE,
		'seconds' => microtime(true) - $start,
		'error' => WebAppAuthentication::getErrorCode(),
		'id' => session_id(),
		// the token this request goes on with
		'token' => ($_SESSION['_keycloak_auth'] ?? null)?->access_token?->get_payload(),
	], JSON_THROW_ON_ERROR);
	if (session_status() === PHP_SESSION_ACTIVE) {
		session_write_close();
	}

	exit;
}

$directory = sys_get_temp_dir() . '/grommunio-keycloak-lock-' . bin2hex(random_bytes(8));
if (!mkdir($directory, 0700)) {
	throw new RuntimeException('Cannot create the isolated session directory.');
}
session_save_path($directory);
$log = $directory . '/keycloak.log';
$checks = 0;

function lockCheck(bool $condition, string $message): void {
	if (!$condition) {
		throw new RuntimeException($message);
	}
	++$GLOBALS['checks'];
}

/** A fresh session holding a Keycloak login renewed $age seconds ago (none if null), plus $extra. */
function newSession(?int $age, array $extra = [], bool $expired = false): string {
	$id = 'kc' . bin2hex(random_bytes(12));
	session_id($id);
	session_start();
	$_SESSION = [EncryptionStore::_SESSION_KEY => [], 'encryption-store-iv' => bin2hex(str_repeat('i', 16))] + $extra;
	if ($age !== null) {
		$auth = new WebAppKeyCloak();
		$auth->access_token = new TestToken('token-1', $expired);
		$auth->set_last_refresh_time(time() - $age);
		$_SESSION += ['_keycloak_auth' => $auth, 'fingerprint' => 'fingerprint'];
	}
	session_write_close();
	file_put_contents($GLOBALS['log'], '');
	file_put_contents($GLOBALS['log'] . '.logon', '');

	return $id;
}

function startWorker(string $id, string $step, string $mode, array $kc) {
	$kc['log'] = $GLOBALS['log'];
	$process = proc_open([PHP_BINARY, __FILE__, '--worker', $GLOBALS['directory'], $id, $step, $mode, json_encode($kc)],
		[0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
	if (!is_resource($process)) {
		throw new RuntimeException('Cannot start a worker.');
	}
	fclose($pipes[0]);

	return [$process, $pipes];
}

function finishWorker(array $worker): array {
	[$process, $pipes] = $worker;
	$output = stream_get_contents($pipes[1]);
	$errors = stream_get_contents($pipes[2]);
	proc_close($process);
	if ($errors !== '') {
		throw new RuntimeException('Worker error: ' . $errors);
	}

	return json_decode($output, true, 512, JSON_THROW_ON_ERROR);
}

/** Seconds this process waits in session_start() for $id; the session is read into $_SESSION, $write applied. */
function lockWait(string $id, array $write = []): float {
	session_id($id);
	$start = microtime(true);
	session_start();
	$seconds = microtime(true) - $start;
	$_SESSION = $write + $_SESSION;
	session_write_close();

	return $seconds;
}

function stored(string $id): array {
	session_id($id);
	session_start();
	$data = $_SESSION;
	session_write_close();

	return $data;
}

function keycloakCalls(): array {
	return array_values(array_filter(explode("\n", file_get_contents($GLOBALS['log']))));
}

function logons(): int {
	return count(array_filter(explode("\n", file_get_contents($GLOBALS['log'] . '.logon'))));
}

try {
	// 1, 2: renewal from a request that keeps the session open (service request,
	// index.php) and from one that closed it early (grommunio.php).
	foreach (['open', 'closed'] as $mode) {
		$id = newSession(300);
		$worker = startWorker($id, 'renew', $mode, ['delay' => KEYCLOAK_DELAY]);
		usleep(500000);
		$wait = lockWait($id, ['frontend-fingerprint' => "concurrent-{$mode}"]);
		lockCheck($wait < LOCK_WAIT_LIMIT, "Renewal ({$mode} session) holds the session lock during the Keycloak call: waited " . round($wait, 2) . ' s.');
		lockCheck(isset($_SESSION['_keycloak_renewal']), "A running renewal ({$mode} session) is claimed in the session.");
		$report = finishWorker($worker);
		lockCheck($report['result'] === true && $report['error'] === NOERROR, "Renewal ({$mode} session) succeeds.");
		lockCheck($report['active'] === ($mode === 'open'), "Renewal leaves the {$mode} session as the caller had it.");
		$data = stored($id);
		lockCheck(!isset($data['_keycloak_renewal']), 'The claim is removed after the renewal.');
		lockCheck(($data['frontend-fingerprint'] ?? null) === "concurrent-{$mode}", 'A write by another request during the renewal survives.');
		lockCheck($data['_keycloak_auth']->access_token->get_payload() === 'token-2' && time() - $data['_keycloak_auth']->get_last_refresh_time() < 5, 'The renewed token is stored.');
		lockCheck(isset($data[EncryptionStore::_SESSION_KEY]['password']), 'The renewed credentials are stored.');
		lockCheck(keycloakCalls() === ['refresh free'], 'Exactly one refresh, made without the session lock.');
	}

	// 3: two requests due at the same time renew once.
	$id = newSession(300);
	$workers = [startWorker($id, 'renew', 'closed', ['delay' => 1]), startWorker($id, 'renew', 'closed', ['delay' => 1])];
	$reports = array_map('finishWorker', $workers);
	lockCheck($reports[0]['result'] && $reports[1]['result'], 'Both concurrent requests go on.');
	lockCheck(count(keycloakCalls()) === 1, 'Concurrent requests renew the token once: ' . implode(', ', keycloakCalls()));
	lockCheck(min($reports[0]['seconds'], $reports[1]['seconds']) < LOCK_WAIT_LIMIT, 'The request that does not renew does not wait for Keycloak.');

	// 4: a fresh claim is respected, a stale one (its request died) is not.
	$id = newSession(300, ['_keycloak_renewal' => ['id' => 'other', 'time' => time() - 5]]);
	$report = finishWorker(startWorker($id, 'renew', 'closed', []));
	lockCheck($report['result'] === true && keycloakCalls() === [], 'A fresh claim keeps other requests from renewing.');
	$id = newSession(300, ['_keycloak_renewal' => ['id' => 'other', 'time' => time() - 60]]);
	$report = finishWorker(startWorker($id, 'renew', 'closed', []));
	lockCheck($report['result'] === true && keycloakCalls() === ['refresh free'], 'A stale claim is taken over.');

	// 5: not due, and renewed by another request after this one read its snapshot.
	$id = newSession(10);
	$report = finishWorker(startWorker($id, 'renew', 'closed', []));
	lockCheck($report['result'] === true && $report['active'] === false && keycloakCalls() === [], 'A token that is not due is not renewed.');
	$id = newSession(300);
	$worker = startWorker($id, 'renew', 'closed', ['delay' => 1]);
	finishWorker($worker);
	file_put_contents($log, '');
	session_id($id);
	session_start();
	$snapshot = $_SESSION;
	session_write_close();
	$snapshot['_keycloak_auth']->set_last_refresh_time(time() - 300);
	$_SESSION = $snapshot;
	$GLOBALS['kc'] = ['log' => $log];
	lockCheck(WebAppAuthentication::regenerate_access_token() === true && keycloakCalls() === [], 'A token renewed by another request meanwhile is not renewed again.');
	lockCheck(session_status() === PHP_SESSION_NONE, 'A closed session stays closed.');

	// 6: Keycloak refuses: sign in again, credentials dropped, OAuth state kept.
	$id = newSession(300, [EncryptionStore::_SESSION_KEY => ['password' => ['val' => 'x']]]);
	$report = finishWorker(startWorker($id, 'renew', 'closed', ['refresh' => false, 'validate' => false]));
	lockCheck($report['result'] === false && $report['error'] === MAPI_E_END_OF_SESSION, 'A refused renewal ends the session.');
	$data = stored($id);
	lockCheck(!isset($data['_keycloak_auth']) && $data[EncryptionStore::_SESSION_KEY] === [], 'A refused renewal drops the Keycloak login and the credentials.');
	lockCheck(($data['_keycloak_oauth_states']['new'] ?? null) === true, 'The new OAuth state is stored in the open session.');
	lockCheck(keycloakCalls() === ['refresh free', 'validate free'], 'Refresh and introspection run without the session lock.');

	// 7: signed out while the renewal runs: nothing is written back, also with strict session ids.
	foreach ([false, true] as $strict) {
		$id = newSession(300);
		$worker = startWorker($id, 'renew', 'closed', ['delay' => KEYCLOAK_DELAY, 'strict' => $strict]);
		usleep(500000);
		session_id($id);
		session_start();
		$_SESSION = [];
		session_destroy();
		$report = finishWorker($worker);
		lockCheck($report['result'] === true, 'A renewal whose session was signed out meanwhile ends quietly.');
		lockCheck(!isset(stored($id)['_keycloak_auth']) && !isset(stored($report['id'])['_keycloak_auth']), 'A signed-out session does not get the Keycloak login back.');
	}

	// 10, 11: another request took over a stale claim and renewed: a late success
	// or failure of the first renewal is discarded (no overwrite, no sign-out).
	foreach ([true, false] as $succeeds) {
		$id = newSession(300);
		$worker = startWorker($id, 'renew', 'closed', ['delay' => KEYCLOAK_DELAY, 'refresh' => $succeeds, 'validate' => $succeeds]);
		usleep(500000);
		session_id($id);
		session_start();
		$taker = new WebAppKeyCloak();
		$taker->access_token = new TestToken('token-taker');
		$taker->set_last_refresh_time(time());
		$_SESSION['_keycloak_auth'] = $taker;
		$_SESSION['_keycloak_renewal'] = ['id' => 'taker', 'time' => time()];
		session_write_close();
		$report = finishWorker($worker);
		$data = stored($id);
		lockCheck($report['result'] === true, 'A renewal that lost its claim lets the request go on.');
		lockCheck(($data['_keycloak_auth'] ?? null) instanceof KeyCloak && $data['_keycloak_auth']->access_token->get_payload() === 'token-taker', 'A renewal that lost its claim neither overwrites the newer token nor signs out (' . ($succeeds ? 'success' : 'failure') . ').');
		lockCheck(($data['_keycloak_renewal']['id'] ?? null) === 'taker', 'The other request\'s claim is left alone.');
	}

	// 18: another request took over the claim but has no result yet: a late
	// success is stored, a late failure does not sign out.
	foreach ([true, false] as $succeeds) {
		$id = newSession(300);
		$worker = startWorker($id, 'renew', 'closed', ['delay' => 1, 'refresh' => $succeeds, 'validate' => $succeeds]);
		usleep(500000);
		lockWait($id, ['_keycloak_renewal' => ['id' => 'taker', 'time' => time()]]);
		$report = finishWorker($worker);
		$data = stored($id);
		lockCheck($report['result'] === true && ($data['_keycloak_auth'] ?? null)?->access_token->get_payload() === ($succeeds ? 'token-2' : 'token-1'), 'A late ' . ($succeeds ? 'success is stored' : 'failure keeps the login') . ' while another request renews.');
		lockCheck(($data['_keycloak_renewal']['id'] ?? null) === 'taker', 'The claim of the request that took over stays.');
	}

	// 12: Keycloak throws: claim removed, session as the caller had it, exception passed on.
	foreach (['open', 'closed'] as $mode) {
		$id = newSession(300);
		$report = finishWorker(startWorker($id, 'renew', $mode, ['throw' => true]));
		lockCheck($report['exception'] === 'Keycloak stub failure' && $report['active'] === ($mode === 'open'), "An exception in the renewal reaches the caller with the {$mode} session as it was.");
		$data = stored($id);
		lockCheck(!isset($data['_keycloak_renewal']) && $data['_keycloak_auth']->access_token->get_payload() === 'token-1', 'An exception in the renewal removes the claim and changes nothing else.');
	}

	// 13: the session cannot be opened again after the renewal: the request goes on, nothing is lost but the renewal.
	$id = newSession(300);
	$report = finishWorker(startWorker($id, 'renew', 'open', ['break' => true]));
	lockCheck($report['result'] === true && $report['exception'] === null, 'A renewal that cannot store its result lets the request go on.');
	lockCheck(str_contains((string) @file_get_contents($directory . '/worker-errors.log'), 'Keycloak token renewal not stored'), 'A renewal that cannot store its result is logged.');
	$data = stored($id);
	lockCheck($data['_keycloak_auth']->access_token->get_payload() === 'token-1' && isset($data['_keycloak_renewal']), 'A renewal that cannot store its result leaves the login; its claim expires.');

	// 15: the token has expired (a device woke up and sends several requests at
	// once): a request that finds another one renewing waits for that renewal
	// and goes on with the new token instead of failing to sign in to gromox.
	$id = newSession(600, [], true);
	$renewer = startWorker($id, 'renew', 'closed', ['delay' => 1]);
	usleep(300000);
	$waiter = finishWorker(startWorker($id, 'renew', 'closed', []));
	$report = finishWorker($renewer);
	lockCheck($report['result'] === true && $report['token'] === 'token-2', 'The renewing request stores the new token.');
	lockCheck($waiter['result'] === true && $waiter['token'] === 'token-2', 'A request with an expired token waits for the running renewal and goes on with the new token (got ' . var_export($waiter['token'], true) . ').');
	lockCheck($waiter['seconds'] > 0.4 && $waiter['active'] === false, 'The waiting request waited (' . round($waiter['seconds'], 2) . ' s) and leaves its closed session closed.');
	lockCheck(keycloakCalls() === ['refresh free'], 'Still exactly one refresh: ' . implode(', ', keycloakCalls()));
	// while waiting it does not hold the session lock
	$id = newSession(600, [], true);
	$renewer = startWorker($id, 'renew', 'closed', ['delay' => KEYCLOAK_DELAY]);
	usleep(300000);
	$waiter = startWorker($id, 'renew', 'open', []);
	usleep(600000);
	$wait = lockWait($id);
	lockCheck($wait < LOCK_WAIT_LIMIT, 'A request waiting for a renewal does not hold the session lock: waited ' . round($wait, 2) . ' s.');
	$waiter = finishWorker($waiter);
	finishWorker($renewer);
	lockCheck($waiter['token'] === 'token-2' && $waiter['active'] === true, 'The waiting request (open session) goes on with the new token and an open session.');

	// 16: the renewing request died (its claim stays): the waiting request takes over once the claim expires.
	$id = newSession(600, ['_keycloak_renewal' => ['id' => 'dead', 'time' => time() - 28]], true);
	$report = finishWorker(startWorker($id, 'renew', 'closed', []));
	lockCheck($report['result'] === true && $report['token'] === 'token-2' && keycloakCalls() === ['refresh free'], 'A request waiting on a dead renewal takes over when the claim expires.');
	lockCheck($report['seconds'] > 0.5 && $report['seconds'] < 6, 'It waited until the claim expired (' . round($report['seconds'], 2) . ' s).');

	// 17: the running renewal is refused (session ends): the waiting request stops waiting.
	$id = newSession(600, [], true);
	$renewer = startWorker($id, 'renew', 'closed', ['delay' => 1, 'refresh' => false, 'validate' => false]);
	usleep(300000);
	$waiter = finishWorker(startWorker($id, 'renew', 'closed', []));
	$report = finishWorker($renewer);
	lockCheck($report['result'] === false && $report['error'] === MAPI_E_END_OF_SESSION, 'The refused renewal ends the session.');
	lockCheck($waiter['result'] === true && $waiter['token'] === null && $waiter['seconds'] < 4, 'The waiting request stops waiting when the session ended (it then fails authentication as usual).');
	lockCheck(keycloakCalls() === ['refresh free', 'validate free'], 'Only the refused renewal reached Keycloak.');

	// 8, 9: the code exchange after the Keycloak sign-in, and a callback replayed meanwhile.
	$id = newSession(null, ['_keycloak_oauth_states' => ['state-1' => true]]);
	$worker = startWorker($id, 'state-1', 'open', ['delay' => KEYCLOAK_DELAY]);
	usleep(500000);
	$wait = lockWait($id);
	lockCheck($wait < LOCK_WAIT_LIMIT, 'The code exchange holds the session lock: waited ' . round($wait, 2) . ' s.');
	$replay = finishWorker(startWorker($id, 'state-1', 'open', []));
	lockCheck($replay['authenticated'] === false, 'A callback replayed during the code exchange is refused.');
	$report = finishWorker($worker);
	lockCheck($report['error'] === NOERROR && $report['id'] !== $id, 'The sign-in succeeds and gets a new session id.');
	$data = stored($report['id']);
	lockCheck($data['_keycloak_auth']->access_token->get_payload() === 'token-login' && ($data['fingerprint'] ?? null) === 'fingerprint', 'The new login is stored in the new session.');
	lockCheck(keycloakCalls() === ['code free', 'validate free'], 'Code exchange and introspection run without the session lock; the replayed callback never reached Keycloak.');
	lockCheck(logons() === 1, 'Exactly one sign-in reaches gromox.');
	file_put_contents($log, '');
	$report = finishWorker(startWorker($id, 'state-1', 'open', []));
	lockCheck(keycloakCalls() === [], 'A replayed callback (consumed state) does not reach Keycloak.');

	// 14: the session cannot be opened again after the code exchange: no sign-in.
	$id = newSession(null, ['_keycloak_oauth_states' => ['state-2' => true]]);
	$report = finishWorker(startWorker($id, 'state-2', 'open', ['break' => true]));
	lockCheck($report['authenticated'] === false && logons() === 0, 'Without a session to store it in, the sign-in is not completed.');
}
finally {
	foreach (glob($directory . '/*') ?: [] as $file) {
		unlink($file);
	}
	rmdir($directory);
}

echo "keycloakSessionLockTest: {$checks} checks passed\n";
