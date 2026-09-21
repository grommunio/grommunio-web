<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

require_once UMAPI_PATH . '/mapi.util.php';
require_once UMAPI_PATH . '/class.keycloak.php';
require_once BASE_PATH . 'server/includes/core/class.webappkeycloak.php';

require_once BASE_PATH . 'server/includes/core/class.encryptionstore.php';
require_once BASE_PATH . 'server/includes/core/class.webappsession.php';
require_once BASE_PATH . 'server/includes/core/class.mapisession.php';
require_once BASE_PATH . 'server/includes/core/class.browserfingerprint.php';

/*
* Class that handles authentication.
*
* @singleton
*/
class WebAppAuthentication {
	/**
	 * @var null|self A reference to the only instance of this class
	 */
	private static $_instance;

	/**
	 * @var bool|false True if the user is authenticated, false otherwise
	 */
	private static $_authenticated = false;

	/**
	 * @var null|WebAppSession A reference to the php session object
	 */
	private static ?WebAppSession $_phpSession = null;

	/**
	 * @var null|MAPISession A reference to the MAPISession object
	 */
	private static ?MAPISession $_mapiSession = null;

	/**
	 * @var int code that reflects the latest error
	 */
	private static $_errorCode = NOERROR;

	/**
	 * @var bool true if MAPI session saving support exists
	 */
	private static $_sessionSaveSupport = false;

	/**
	 * Seconds after the last renewal when the Keycloak access token is renewed.
	 */
	private const KEYCLOAK_RENEW_AFTER = 280;

	/**
	 * Session key holding the start time of a running token renewal, and the
	 * seconds during which such a claim keeps other requests from renewing.
	 * A claim left by a request that died meanwhile expires after that time.
	 */
	private const KEYCLOAK_RENEWAL_CLAIM = '_keycloak_renewal';
	private const KEYCLOAK_RENEWAL_CLAIM_TTL = 30;

	/**
	 * Microseconds between two looks at the session while a request waits for
	 * the renewal another request is running (only when its own access token
	 * has already expired).
	 */
	private const KEYCLOAK_RENEWAL_POLL = 200000;

	/**
	 * Initialize and return the PHP and MAPI session helpers.
	 *
	 * @return array{0: WebAppSession, 1: MAPISession}
	 */
	private static function initializeSessions(): array {
		$phpSession = WebAppAuthentication::$_phpSession;
		if ($phpSession === null) {
			$phpSession = WebAppSession::getInstance();
			WebAppAuthentication::$_phpSession = $phpSession;
		}

		$mapiSession = WebAppAuthentication::$_mapiSession;
		if ($mapiSession === null) {
			$mapiSession = new MAPISession();
			WebAppAuthentication::$_mapiSession = $mapiSession;
		}

		return [$phpSession, $mapiSession];
	}

	/**
	 * Returns the only instance of the WebAppAuthentication class.
	 * If it does not exist yet, it will create an instance, and
	 * also an MAPISession object, and it will start a php session
	 * by instantiating a WebAppSession.
	 *
	 * @return self
	 */
	public static function getInstance() {
		if (is_null(WebAppAuthentication::$_instance)) {
			WebAppAuthentication::initializeSessions();

			// Instantiate this class
			WebAppAuthentication::$_instance = new WebAppAuthentication();

			// Check if MAPI Saving session support exists
			WebAppAuthentication::$_sessionSaveSupport = function_exists('kc_session_save') && function_exists('kc_session_restore');
		}

		return WebAppAuthentication::$_instance;
	}

	/**
	 * Returns the error code of the last logon attempt.
	 *
	 * @return int
	 */
	public static function getErrorCode() {
		return WebAppAuthentication::$_errorCode;
	}

	/**
	 * Returns an error message that corresponds to the error code of
	 * the last logon attempt.
	 *
	 * @return string
	 */
	public static function getErrorMessage() {
		return match (WebAppAuthentication::getErrorCode()) {
			NOERROR => '',
			ecUnknownUser, MAPI_E_LOGON_FAILED, MAPI_E_UNCONFIGURED => _('Logon failed. Please verify your credentials and try again.'),
			MAPI_E_NETWORK_ERROR => _('Cannot connect to Gromox.'),
			MAPI_E_INVALID_WORKSTATION_ACCOUNT => _('Login did not work due to a duplicate session. The issue was automatically resolved, please log in again.'),
			MAPI_E_END_OF_SESSION => '',
			default => _('Unknown MAPI Error') . ': ' . get_mapi_error_name(WebAppAuthentication::getErrorCode()),
		};
	}

	/**
	 * Returns the MAPISession instance.
	 */
	public static function getMAPISession(): MAPISession {
		[, $mapiSession] = WebAppAuthentication::initializeSessions();

		return $mapiSession;
	}

	/**
	 * Set the underlying MAPI session handle.
	 *
	 * @param false|resource $session the MAPI session resource to set, or false to clear it
	 */
	public static function setMAPISession($session) {
		WebAppAuthentication::getMAPISession()->setSession($session);
	}

	/**
	 * Tries to authenticate the user. First it will check if the
	 * user is using the login-form. And finally if not of above
	 * methods apply, it will try to find credentials in the
	 * php session.
	 */
	public static function authenticate() {
		if (!WebAppAuthentication::regenerate_access_token()) {
			return;
		}
		if (isset($_GET['code']) && (!defined('DISABLE_KEYCLOAK') || !DISABLE_KEYCLOAK)) {
			WebAppAuthentication::authenticateWithAccessToken($_GET['code'], $_GET['state'] ?? null);
		}
		elseif (WebAppAuthentication::isUsingLoginForm()) {
			WebAppAuthentication::authenticateWithPostedCredentials();
		}
		// At last check if we have credentials in the session
		// and if found, try to login with those
		else {
			WebAppAuthentication::_authenticateWithSession();
		}
	}

	/**
	 * Checks if keycloak features are enabled and regenerates
	 * the access token before expiration.
	 *
	 * The renewal talks to Keycloak (refresh, else token introspection). The
	 * PHP session lock is held only to claim the renewal and to store its
	 * result, never during those HTTP calls: every other request of this
	 * browser waits for that lock in session_start(), and service requests,
	 * index.php and plugin endpoints run with the session open, so a slow or
	 * unreachable Keycloak would otherwise stall all of them. While one
	 * request renews, the others go on with the current token as long as it
	 * is still valid (the renewal starts 280 s after the last one); most
	 * requests only restore their saved MAPI session and do not use it. Once
	 * the token has expired (e.g. a device that slept for some minutes wakes
	 * up and sends several requests at once), they wait for the running
	 * renewal instead: a sign-in to gromox with the expired token would fail
	 * and end the session. A new token is stored unless somebody else renewed
	 * meanwhile; a failure signs out only while the claim is still the current
	 * one. The session is left open or closed as the caller had it.
	 *
	 * @return bool false when the request must stop and reauthenticate
	 */
	public static function regenerate_access_token() {
		if (!WebAppAuthentication::isKeycloakRenewalDue($_SESSION['_keycloak_auth'] ?? null)) {
			return true;
		}

		// Read the stored session again under its lock: another request may
		// have renewed the token, or be renewing it right now.
		$wasActive = session_status() === PHP_SESSION_ACTIVE;
		if (!$wasActive && !session_start()) {
			error_log('Keycloak token renewal skipped: the PHP session cannot be opened');

			return true;
		}
		while (true) {
			$_keycloak_auth = $_SESSION['_keycloak_auth'] ?? null;
			$claim = $_SESSION[self::KEYCLOAK_RENEWAL_CLAIM] ?? null;
			$claimed = is_array($claim) && time() - (int) ($claim['time'] ?? 0) < self::KEYCLOAK_RENEWAL_CLAIM_TTL;
			if (!WebAppAuthentication::isKeycloakRenewalDue($_keycloak_auth) ||
				($claimed && !$_keycloak_auth->is_expired())) {
				if (!$wasActive) {
					session_write_close();
				}

				return true;
			}
			if (!$claimed) {
				break;
			}
			// Another request is renewing and this one's token has expired:
			// wait for that renewal (its claim ends with it, or expires).
			session_write_close();
			usleep(self::KEYCLOAK_RENEWAL_POLL);
			if (!session_start()) {
				error_log('Keycloak token renewal not awaited: the PHP session cannot be opened again');

				return true;
			}
		}
		$claimId = bin2hex(random_bytes(16));
		$renewedBefore = $_keycloak_auth->get_last_refresh_time();
		$_SESSION[self::KEYCLOAK_RENEWAL_CLAIM] = ['id' => $claimId, 'time' => time()];
		session_write_close();

		$renewed = false;
		$finished = false;

		try {
			$renewed = $_keycloak_auth->refresh_grant_req() || $_keycloak_auth->validate_grant();
			$finished = true;
		}
		finally {
			$reopened = session_start();
			$claim = $reopened ? ($_SESSION[self::KEYCLOAK_RENEWAL_CLAIM] ?? null) : null;
			$ownClaim = is_array($claim) && ($claim['id'] ?? null) === $claimId;
			if ($ownClaim) {
				unset($_SESSION[self::KEYCLOAK_RENEWAL_CLAIM]);
			}
			if ($reopened && !$finished && !$wasActive) {
				session_write_close();
			}
		}
		if (!$reopened) {
			error_log('Keycloak token renewal not stored: the PHP session cannot be opened again');

			return true;
		}
		$stored = $_SESSION['_keycloak_auth'] ?? null;
		if (!$stored instanceof KeyCloak || $stored->get_last_refresh_time() !== $renewedBefore || (!$renewed && !$ownClaim)) {
			// Signed out or renewed by another request meanwhile, or this one
			// failed after another request took over: keep what is stored.
			if (!$wasActive) {
				session_write_close();
			}

			return true;
		}
		if (!$renewed) {
			$keycloak = $_keycloak_auth instanceof WebAppKeyCloak
				? $_keycloak_auth
				: WebAppKeyCloak::getInstance();
			if ($keycloak !== null) {
				header('Location:' . $keycloak->login_url($keycloak->redirect_url));
			}

			// Do not let a later authentication path reuse either the invalid
			// Keycloak object or its encrypted access-token credentials. Keep
			// the newly generated OAuth state in this same session.
			unset($_SESSION['_keycloak_auth']);
			$_SESSION[EncryptionStore::_SESSION_KEY] = [];
			if (!$wasActive) {
				session_write_close();
			}
			WebAppAuthentication::$_errorCode = MAPI_E_END_OF_SESSION;

			return false;
		}
		$token = $_keycloak_auth->access_token->get_payload();
		$user = $_keycloak_auth->access_token->get_claims('email');
		WebAppAuthentication::_storeCredentialsInSession($user, $token);
		$_keycloak_auth->set_last_refresh_time(time());
		$_SESSION['_keycloak_auth'] = $_keycloak_auth;
		if (!$wasActive) {
			session_write_close();
		}

		return true;
	}

	/**
	 * Returns true if $keycloakAuth is a Keycloak login whose access token is
	 * due for renewal.
	 *
	 * @param mixed $keycloakAuth the stored Keycloak login, if any
	 *
	 * @return bool
	 */
	private static function isKeycloakRenewalDue($keycloakAuth) {
		return $keycloakAuth instanceof KeyCloak &&
			time() - (int) $keycloakAuth->get_last_refresh_time() > self::KEYCLOAK_RENEW_AFTER;
	}

	/**
	 * Runs $call, which talks to Keycloak and returns true on success,
	 * without holding the PHP session lock. Other requests of this browser
	 * wait for that lock in session_start() and must not wait for Keycloak
	 * too. An open session is closed before and opened again after the call;
	 * $_SESSION then carries what other requests stored meanwhile.
	 *
	 * @param callable $call the Keycloak request(s)
	 *
	 * @return bool false if $call failed, or if the session could not be
	 *              opened again (nothing could be stored then)
	 */
	private static function withoutSessionLock(callable $call) {
		if (session_status() !== PHP_SESSION_ACTIVE) {
			return (bool) $call();
		}
		session_write_close();
		$reopened = false;

		try {
			$result = (bool) $call();
		}
		finally {
			$reopened = session_start();
		}
		if (!$reopened) {
			error_log('Keycloak sign-in not completed: the PHP session cannot be opened again');

			return false;
		}

		return $result;
	}

	/**
	 * Returns true if a user is authenticated, or false otherwise.
	 *
	 * @return bool
	 */
	public static function isAuthenticated() {
		return WebAppAuthentication::$_authenticated;
	}

	/**
	 * Second-factor gate.
	 *
	 * A password/MAPI login makes isAuthenticated() true, but that is only the
	 * first factor. When a second factor (currently the passkey plugin) applies,
	 * the mailbox must stay inaccessible until the factor is satisfied. This is a
	 * SEPARATE flag layered on top of authentication, not a mutation of
	 * isAuthenticated(): the pages that run the second-factor ceremony themselves
	 * need a live, authenticated MAPI session.
	 *
	 * Core stays plugin-agnostic. It only reads/writes two EncryptionStore flags
	 * (encrypted, bound to the session, same store as the MAPI credentials):
	 *   - 'secondFactorRequired'  : set by the plugin when the factor applies to
	 *                               this user/session.
	 *   - 'passkeySecondFactorOK' : set here once the factor has been satisfied.
	 * It never includes plugin code, so a disabled/absent plugin simply never
	 * sets the requirement and the gate is a no-op.
	 */

	/**
	 * Returns true if the second factor has been satisfied for this session.
	 *
	 * @return bool
	 */
	public static function secondFactorSatisfied() {
		return EncryptionStore::getInstance()->get('passkeySecondFactorOK') === '1';
	}

	/**
	 * Marks the second factor as satisfied (or not) for this session.
	 *
	 * @param bool $satisfied
	 */
	public static function setSecondFactorSatisfied($satisfied) {
		EncryptionStore::getInstance()->add('passkeySecondFactorOK', $satisfied ? '1' : '0');
	}

	/**
	 * Returns true when the user is authenticated, a second factor is required
	 * for this session, and it has not yet been satisfied.
	 *
	 * @return bool
	 */
	public static function secondFactorPending() {
		if (!WebAppAuthentication::isAuthenticated()) {
			return false;
		}
		if (EncryptionStore::getInstance()->get('secondFactorRequired') !== '1') {
			return false;
		}

		return !WebAppAuthentication::secondFactorSatisfied();
	}

	/**
	 * Requests that must be allowed to run while the second factor is pending,
	 * so the user can always complete the factor or escape (log out / keep the
	 * session alive). The ceremony pages (plugins/passkey/php/login.php and
	 * logon.php) are hit directly and never routed through the gated dispatchers,
	 * so they need no entry here. Only the shared service/ping endpoints do.
	 *
	 * Passkey MODULE actions (activate/register/delete/list) are deliberately NOT
	 * exempt: they flow through grommunio.php and must stay blocked while pending.
	 *
	 * @return bool
	 */
	public static function isSecondFactorExemptRequest() {
		if (isset($_GET['ping'])) {
			return true;
		}
		if (isset($_GET['service'])) {
			return in_array($_GET['service'], ['authenticate', 'token', 'logout', 'fingerprint', 'authenticated'], true);
		}

		return false;
	}

	/**
	 * Central enforcement of the second factor. Called by every authenticated
	 * entry point (grommunio.php, load.php) so a half-authenticated session
	 * cannot reach mailbox data. No-op when nothing is pending or when the
	 * request is on the exempt allowlist.
	 *
	 * @param string $mode 'json' for API/dispatcher traffic (emit 401 + exit),
	 *                      'html' for the HTML shell (redirect + exit)
	 */
	public static function enforceSecondFactor($mode = 'json') {
		if (!WebAppAuthentication::secondFactorPending()) {
			return;
		}
		if (WebAppAuthentication::isSecondFactorExemptRequest()) {
			return;
		}

		if ($mode === 'html') {
			header('Location: index.php', true, 303);
			exit;
		}

		// JSON / dispatcher traffic: refuse with an unambiguous marker the
		// client can key on, without leaking any mailbox data.
		header('HTTP/1.1 401 Unauthorized');
		header('X-grommunio-SecondFactor: required');
		header('Content-Type: application/json; charset=utf-8');
		echo json_encode(['success' => false, 'error' => 'SECOND_FACTOR_REQUIRED']);
		exit;
	}

	/**
	 * Tries to logon to Gromox with the given username and password/token. Returns
	 * the error code that was given back.
	 *
	 * @param string $username The username
	 * @param string $pass     The password/token
	 *
	 * @return int
	 */
	public static function login($username, $pass) {
		// Release the PHP session file lock before any blocking MAPI
		// calls so concurrent requests from the same session are not
		// serialized behind this one.  EncryptionStore re-opens the
		// session briefly when it needs to read or write credentials.
		if (session_status() === PHP_SESSION_ACTIVE) {
			session_write_close();
		}
		$mapiSession = WebAppAuthentication::getMAPISession();

		if (!WebAppAuthentication::_restoreMAPISession()) {
			// TODO: move logon from MAPISession to here

			WebAppAuthentication::$_errorCode = isset($_SESSION['_keycloak_auth']) ?
				$mapiSession->logon_token($username, $pass) :
				$mapiSession->logon($username, $pass, DEFAULT_SERVER);

			// Include external login plugins to be loaded
			if (file_exists(BASE_PATH . 'extlogin.php')) {
				include BASE_PATH . 'extlogin.php';
			}
			if (WebAppAuthentication::$_errorCode === NOERROR) {
				WebAppAuthentication::$_authenticated = true;
				WebAppAuthentication::_storeMAPISession($mapiSession->getSession());
				$tmp = explode('@', $username);
				if (count($tmp) == 2) {
					setcookie('domainname', $tmp[1], ['expires' => time() + 31536000, 'path' => '/', 'domain' => '', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
				}
				$wa_title = (string) $mapiSession->getFullName();
				$companyname = (string) $mapiSession->getCompanyName();
				if ($companyname !== '') {
					$wa_title .= " ({$companyname})";
				}
				if ($wa_title !== '') {
					setcookie('webapp_title', $wa_title, ['expires' => time() + 31536000, 'path' => '/', 'domain' => '', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
				}
			}
			elseif (WebAppAuthentication::$_errorCode == MAPI_E_LOGON_FAILED || WebAppAuthentication::$_errorCode == MAPI_E_UNCONFIGURED) {
				error_log('grommunio Web user: ' . $username . ': authentication failure at MAPI');
			}
		}

		return WebAppAuthentication::$_errorCode;
	}

	/**
	 * Store a serialized MAPI Session, which can be used by _restoreMAPISession to re-create
	 * a MAPISession, which saves a login call.
	 *
	 * @param resource $session the MAPI session handle to serialize and save
	 */
	private static function _storeMAPISession($session) {
		if (!WebAppAuthentication::$_sessionSaveSupport) {
			return;
		}

		$encryptionStore = EncryptionStore::getInstance();
		$data = '';
		if (kc_session_save($session, $data) === NOERROR) {
			$encryptionStore->add('savedsession', bin2hex((string) $data));
		}
	}

	/**
	 * Restore a MAPISession from the serialized with kc_session_restore.
	 *
	 * @return bool true if session has been restored successfully
	 */
	private static function _restoreMAPISession() {
		$encryptionStore = EncryptionStore::getInstance();

		if (!WebAppAuthentication::$_sessionSaveSupport || $encryptionStore->get('savedsession') === null) {
			return false;
		}

		if (kc_session_restore(hex2bin((string) $encryptionStore->get('savedsession')), $session) === NOERROR) {
			WebAppAuthentication::$_errorCode = NOERROR;
			WebAppAuthentication::$_authenticated = true;
			WebAppAuthentication::setMAPISession($session);

			return true;
		}

		return false;
	}

	/**
	 * Stores the given username and password in the session using the encryptionstore.
	 *
	 * @param string The username
	 * @param string The password
	 * @param mixed $username
	 * @param mixed $password
	 */
	private static function _storeCredentialsInSession($username, $password) {
		$encryptionStore = EncryptionStore::getInstance();
		$encryptionStore->add('username', $username);
		$encryptionStore->add('password', $password);
	}

	/**
	 * Checks if Keycloak is configured for this server. Keycloak is
	 * configured when the Keycloak configuration file is on the server,
	 * also if PHP cannot read or parse it.
	 *
	 * @return bool
	 */
	public static function isKeycloakConfigured() {
		if (defined('DISABLE_KEYCLOAK') && DISABLE_KEYCLOAK) {
			return false;
		}
		$configPath = defined('GROMOX_CONFIG_PATH') ? GROMOX_CONFIG_PATH : '/etc/gromox/';

		return file_exists($configPath . 'keycloak.json');
	}

	/**
	 * Checks if a user tries to log in by submitting the login form.
	 *
	 * @return bool
	 */
	public static function isUsingLoginForm() {
		// Login form is only found on index.php
		// If we don't check it, then posting to grommunio.php would
		// also make authenticating possible.
		if (basename((string) $_SERVER['SCRIPT_NAME']) !== 'index.php') {
			return false;
		}

		return isset($_POST) && isset($_POST['username'], $_POST['password']);
	}

	/**
	 * Tries to authenticate the user with credentials that were posted.
	 * Returns the error code from the logon attempt.
	 *
	 * @return int
	 */
	public static function authenticateWithPostedCredentials() {
		// When Keycloak is configured, Keycloak does the login (and the
		// second factor). Do not accept a password that a client sends
		// directly to index.php or to the authenticate service.
		if (WebAppAuthentication::isKeycloakConfigured()) {
			error_log('Posted credentials refused: Keycloak is configured');
			WebAppAuthentication::$_errorCode = MAPI_E_LOGON_FAILED;

			return WebAppAuthentication::getErrorCode();
		}
		$email = appendDefaultDomain($_POST['username']);
		if (empty($email) || empty($_POST['password'])) {
			WebAppAuthentication::$_errorCode = MAPI_E_LOGON_FAILED;

			return WebAppAuthentication::getErrorCode();
		}
		// Check if a session is already running and if the credentials match
		$encryptionStore = EncryptionStore::getInstance();
		$username = $encryptionStore->get('username');
		$password = $encryptionStore->get('password');

		if (!is_null($username) && !is_null($password)) {
			if ($username != $email || $password != $_POST['password']) {
				WebAppAuthentication::$_errorCode = MAPI_E_INVALID_WORKSTATION_ACCOUNT;
				[$phpSession] = WebAppAuthentication::initializeSessions();
				$phpSession->destroy();

				return WebAppAuthentication::getErrorCode();
			}
		}
		else {
			// If no session is currently running, then store a fingerprint of the requester
			// in the session.
			$_SESSION['fingerprint'] = BrowserFingerprint::getFingerprint();
		}

		// Give the session a new id
		session_regenerate_id();

		WebAppAuthentication::login($email, $_POST['password']);

		// Store the credentials in the session if logging in was successful
		if (WebAppAuthentication::$_errorCode === NOERROR) {
			WebAppAuthentication::_storeCredentialsInSession($email, $_POST['password']);

			return WebAppAuthentication::getErrorCode();
		}

		return WebAppAuthentication::getErrorCode();
	}

	/**
	 * Login with Oauth2.0 keycloak access token.
	 * User selects login with keycloak, then gets redirected to keycloak server.
	 * If login is successful, the user is redirected with code grant back to gromox server.
	 * gromox requests access token with the received grant.
	 * keycloak server verifies grant, and sends access token.
	 * access token is used to authenticate user.
	 *
	 * @param mixed $code  authorization code
	 * @param mixed $state OAuth state returned by Keycloak
	 */
	public static function authenticateWithAccessToken($code, $state = null) {
		$keycloak = WebAppKeyCloak::getInstance();
		if (!is_null($keycloak)) {
			// With the session open (index.php), the state is consumed under the
			// session lock, so a replayed callback fails; the code exchange then
			// runs without the lock.
			if (is_string($code) && $keycloak->consumeState($state) &&
				WebAppAuthentication::withoutSessionLock(static fn () => $keycloak->client_credential_grant_req($code) && $keycloak->validate_grant())) {
				$keycloak->set_last_refresh_time(time());
				$_SESSION['_keycloak_auth'] = $keycloak;

				if (isset($_SESSION['_keycloak_auth'])) {
					$email = appendDefaultDomain($_SESSION['_keycloak_auth']->access_token->get_claims('email'));
					$token = $_SESSION['_keycloak_auth']->access_token->get_payload();

					// Check if a session is already running and if the credentials match
					$encryptionStore = EncryptionStore::getInstance();
					$username = $encryptionStore->get('username');
					$password = $encryptionStore->get('password');

					if (!is_null($username) && !is_null($password)) {
						if ($username != $email || $password != $token) {
							WebAppAuthentication::$_errorCode = MAPI_E_INVALID_WORKSTATION_ACCOUNT;
							[$phpSession] = WebAppAuthentication::initializeSessions();
							$phpSession->destroy();

							return WebAppAuthentication::getErrorCode();
						}
					}
					else {
						// If no session is currently running, then store a fingerprint of the requester
						// in the session.
						$_SESSION['fingerprint'] = BrowserFingerprint::getFingerprint();
					}
					// Give the session a new id
					session_regenerate_id();

					WebAppAuthentication::login($email, $token);
					// Store the credentials in the session if logging in was successful
					if (WebAppAuthentication::$_errorCode === NOERROR) {
						WebAppAuthentication::_storeCredentialsInSession($email, $token);

						return WebAppAuthentication::getErrorCode();
					}
				}
			}
			header('Location:' . $keycloak->login_url($keycloak->redirect_url));
		}

		return WebAppAuthentication::getErrorCode();
	}

	/**
	 * Logs the user in with a given username and token in $_POST and logs
	 * in with the special flag for token authentication enabled. If $new
	 * is true it's assumed that a session does not exists and there will
	 * be a new one generated and fingerprint stored in session which is
	 * later compared after logon. After successful logon the session is stored.
	 *
	 * @param bool $new true if user has no session yet
	 *
	 * @return int|void
	 */
	public static function authenticateWithToken($new = true) {
		if (empty($_POST['token'])) {
			WebAppAuthentication::$_errorCode = MAPI_E_LOGON_FAILED;

			return WebAppAuthentication::getErrorCode();
		}

		if ($new) {
			// If no session is currently running, then store a fingerprint of the requester
			// in the session.
			$_SESSION['fingerprint'] = BrowserFingerprint::getFingerprint();

			// Give the session a new id
			session_regenerate_id();
		}

		// Release the session lock before the blocking MAPI logon.
		if (session_status() === PHP_SESSION_ACTIVE) {
			session_write_close();
		}

		$mapiSession = WebAppAuthentication::getMAPISession();
		WebAppAuthentication::$_errorCode = $mapiSession->logon(
			$_POST['username'],
			$_POST['token'],
			DEFAULT_SERVER,
			null,
			null,
			0
		);

		// Store the credentials in the session if logging in was successful
		if (WebAppAuthentication::$_errorCode === NOERROR) {
			WebAppAuthentication::_storeCredentialsInSession($_POST['username'], $_POST['token']);
			WebAppAuthentication::_storeMAPISession($mapiSession->getSession());
		}

		return WebAppAuthentication::getErrorCode();
	}

	/**
	 * Tries to authenticate the user with credentials from the session. When credentials
	 * are found in the session it will return the error code from the logon attempt with
	 * those credentials, otherwise it will return void.
	 *
	 * Before trying to logon, it will compare the requesters fingerprint with the
	 * fingerprint stored in the session. If they are not the same, the session will be
	 * destroyed and the script will be killed.
	 *
	 * @return int|void
	 */
	private static function _authenticateWithSession() {
		[$phpSession] = WebAppAuthentication::initializeSessions();

		// Check if the session hasn't timed out
		if ($phpSession->hasTimedOut()) {
			// Using a MAPI error code here, while it is not really a MAPI session timeout
			// However to the user this should make no difference, so the MAPI error will do.
			WebAppAuthentication::$_errorCode = MAPI_E_END_OF_SESSION;

			return WebAppAuthentication::getErrorCode();
		}

		// Now check if we stored credentials in the session (in the encryption store)
		$encryptionStore = EncryptionStore::getInstance();
		$username = $encryptionStore->get('username');
		$password = $encryptionStore->get('password');
		if (is_null($username) || is_null($password)) {
			return;
		}

		// Check if the browser fingerprint is the same as that of the browser that was
		// used to login in the first place.
		if (!DISABLE_FINGERPRINT_CHECK && $_SESSION['fingerprint'] !== BrowserFingerprint::getFingerprint()) {
			// Another browser presents this session cookie; end the session the way a
			// timeout does, every entry point answers that with its login or 401 path
			$phpSession->destroy();
			WebAppAuthentication::$_errorCode = MAPI_E_END_OF_SESSION;

			return WebAppAuthentication::getErrorCode();
		}

		// The helper strips every character that could inject another header.
		/** @scrutinizer ignore-call */
		header('X-grommunio-Authuser:' . removeHTTPControlCharacters($username));

		return WebAppAuthentication::login($username, $password);
	}

	/**
	 * Returns the username that is stored in the session.
	 *
	 * @return string
	 */
	public static function getUserName() {
		$encryptionStore = EncryptionStore::getInstance();

		return $encryptionStore->get('username');
	}
}

// Instantiate the class
WebAppAuthentication::getInstance();
