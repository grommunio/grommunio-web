<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

if (extension_loaded('mapi')) {
	echo "Request removal option checks skipped with php-mapi loaded\n";

	return;
}

// Settings pulls in the exception chain, which bottoms out in BaseException.
if (!class_exists('BaseException')) {
	class BaseException extends Exception {}
}
if (!class_exists('GrommunioException')) {
	class GrommunioException extends BaseException {}
}

class MAPIException extends Exception {
	public function setHandled() {}
}

class FreeBusy {
	public const DELEGATE_PROPERTIES = 1;
	public const FREEBUSYDATA_IPM_SUBTREE = 3;
}

foreach (['PR_FREEBUSY_ENTRYIDS', 'PR_MESSAGE_CLASS', 'PR_ENTRYID', 'PR_SUBJECT', 'PR_SCHDINFO_BOSS_WANTS_COPY',
	'PR_SCHDINFO_BOSS_WANTS_INFO', 'PR_SCHDINFO_DELEGATE_ENTRYIDS', 'PR_SCHDINFO_DELEGATE_NAMES',
	'PR_DELEGATE_FLAGS', 'PR_EC_WEBACCESS_SETTINGS_JSON', 'PR_EC_USER_LANGUAGE',
	'PR_EC_WEBAPP_PERSISTENT_SETTINGS_JSON', 'RES_CONTENT', 'FUZZYLEVEL', 'ULPROPTAG', 'VALUE'] as $index => $constant) {
	defined($constant) || define($constant, 5000 + $index);
}
defined('FL_PREFIX') || define('FL_PREFIX', 2);
defined('FL_IGNORECASE') || define('FL_IGNORECASE', 0x10000);
defined('ENABLE_WELCOME_SCREEN') || define('ENABLE_WELCOME_SCREEN', false);
const OPTION_TAG = 9000;
const OPTION_PATH = 'grommunio/v1/contexts/calendar/remove_meetingrequest_on_calendar_response';
const MESSAGE_CLASS = 'IPM.Microsoft.ScheduleData.FreeBusy';

/**
 * A mailbox reduced to what the option touches: the root folder and the inbox
 * with their PR_FREEBUSY_ENTRYIDS, the Freebusy Data folder and the settings
 * blob of the store. Objects are addressed by their name, which doubles as
 * the entryid.
 */
class Mailbox {
	public static $objects;
	public static $blob;
	public static $writes;
	public static $failing;

	public static function reset($localFreebusy = false) {
		self::$objects = [
			'root' => ['props' => [PR_FREEBUSY_ENTRYIDS => ['', '', '', 'freebusy']]],
			'inbox' => ['props' => [PR_FREEBUSY_ENTRYIDS => ['', '', '', 'freebusy']]],
			'freebusy' => ['props' => []],
		];
		self::$blob = null;
		self::$writes = 0;
		self::$failing = false;
		if ($localFreebusy) {
			self::$objects['outlook'] = ['parent' => 'freebusy', 'props' => [PR_MESSAGE_CLASS => MESSAGE_CLASS, PR_ENTRYID => 'outlook']];
			self::$objects['root']['props'][PR_FREEBUSY_ENTRYIDS][1] = 'outlook';
			self::$objects['inbox']['props'][PR_FREEBUSY_ENTRYIDS][1] = 'outlook';
		}
	}

	public static function localFreebusy() {
		return array_keys(array_filter(self::$objects, static fn ($object) => ($object['props'][PR_MESSAGE_CLASS] ?? '') === MESSAGE_CLASS));
	}

	public static function option($name) {
		return self::$objects[$name]['props'][OPTION_TAG] ?? null;
	}

	public static function blobValue($path = OPTION_PATH) {
		$value = json_decode((string) self::$blob, true)['settings'] ?? null;
		foreach (explode('/', $path) as $key) {
			$value = $value[$key] ?? null;
		}

		return $value;
	}
}

if (!function_exists('mapi_getprops')) {
	function mapi_msgstore_openentry($store, $entryid = null) {
		// An empty entryid opens the root folder, which is what makes the lookup worth a test.
		if ($entryid === null || $entryid === '') {
			return 'root';
		}
		if (!isset(Mailbox::$objects[$entryid])) {
			throw new MAPIException('not found');
		}

		return $entryid;
	}

	function mapi_msgstore_getreceivefolder($store) {
		return 'inbox';
	}

	function mapi_getprops($object, $tags = []) {
		if ($object === 'store') {
			return [];
		}

		return array_intersect_key(Mailbox::$objects[$object]['props'], array_flip($tags));
	}

	function mapi_setprops($object, $props) {
		if (Mailbox::$failing && $object !== 'store') {
			throw new MAPIException('no access');
		}
		if ($object !== 'store') {
			Mailbox::$objects[$object]['props'] = $props + Mailbox::$objects[$object]['props'];
			++Mailbox::$writes;
		}
	}

	function mapi_deleteprops($object, $tags) {
		Mailbox::$objects[$object]['props'] = array_diff_key(Mailbox::$objects[$object]['props'], array_flip($tags));
		++Mailbox::$writes;
	}

	function mapi_savechanges($object) {}

	function mapi_folder_getcontentstable($folder) {
		return $folder;
	}

	function mapi_table_queryallrows($folder, $columns, $restriction) {
		$rows = [];
		foreach (Mailbox::$objects as $name => $object) {
			if (($object['parent'] ?? '') === $folder && stripos($object['props'][PR_MESSAGE_CLASS] ?? '', (string) $restriction[1][VALUE][PR_MESSAGE_CLASS]) === 0) {
				$rows[] = [PR_ENTRYID => $name];
			}
		}

		return $rows;
	}

	function mapi_folder_createmessage($folder) {
		if (Mailbox::$failing) {
			throw new MAPIException('no access');
		}
		$name = 'created' . count(Mailbox::$objects);
		Mailbox::$objects[$name] = ['parent' => $folder, 'props' => [PR_ENTRYID => $name]];

		return $name;
	}
}

function getPropIdsFromStrings($store, $mapping) {
	return array_map(static fn ($property) => OPTION_TAG, $mapping);
}

function readMapiProp($store, $tag, $props) {
	return $tag === PR_EC_WEBACCESS_SETTINGS_JSON ? Mailbox::$blob : null;
}

function writeMapiPropStream($store, $tag, $value) {
	if ($tag === PR_EC_WEBACCESS_SETTINGS_JSON) {
		Mailbox::$blob = $value;
	}
}

function json_decode_data($data, $assoc) {
	return json_decode($data, $assoc);
}

if (!function_exists('_')) {
	function _($text) {
		return $text;
	}
}

class State {
	public static function forStore($name) {
		return new self();
	}

	public function open() {
		return true;
	}

	public function close() {}
}

$GLOBALS['PluginManager'] = new class {
	public function triggerHook($hook, $data = []) {}
};
$GLOBALS['mapisession'] = new class {
	public function getDefaultMessageStore() {
		return 'store';
	}
};

require_once dirname(__DIR__) . '/includes/core/class.settings.php';

/**
 * A request: settings as they load from the mailbox.
 *
 * @param array $defaults settings defined by the system administrator
 */
function request(array $defaults = []): Settings {
	$settings = new Settings();
	$settings->addSysAdminDefaults($defaults);
	$settings->Init();

	return $settings;
}

function blob(array $settings): string {
	return json_encode(['settings' => ['grommunio' => ['v1' => $settings]]]);
}

function check($condition, $message) {
	if (!$condition) {
		throw new RuntimeException($message . ' Mailbox: ' . json_encode(Mailbox::$objects) . ' Blob: ' . Mailbox::$blob);
	}
}

// A mailbox which never used the option is only read.
Mailbox::reset();
Mailbox::$blob = blob(['main' => ['language' => 'de_DE']]);
$settings = request();
check($settings->get(OPTION_PATH, 'default') === 'default', 'An option which was never set has a value.');
check(Mailbox::localFreebusy() === [] && Mailbox::$writes === 0, 'Reading the option changed the mailbox.');

// Switching it off there changes nothing either, off is what it is.
$settings->set(OPTION_PATH, false);
$settings->saveSettings();
check(Mailbox::localFreebusy() === [], 'A LocalFreebusy message was created to store the default.');
check(Mailbox::blobValue() === null, 'The option was written to the settings blob.');

// Switching it on creates the LocalFreebusy message and names it for the other clients.
$settings = request();
$settings->set(OPTION_PATH, true);
$settings->saveSettings();
[$created] = Mailbox::localFreebusy() + [null];
check($created !== null && Mailbox::$objects[$created]['parent'] === 'freebusy', 'No LocalFreebusy message in the Freebusy Data folder.');
check(Mailbox::$objects[$created]['props'][PR_SUBJECT] === 'LocalFreebusy', 'The created message is not named LocalFreebusy.');
check(Mailbox::option($created) === true, 'The option is not on the LocalFreebusy message.');
foreach (['root', 'inbox'] as $folder) {
	check(Mailbox::$objects[$folder]['props'][PR_FREEBUSY_ENTRYIDS] === ['', $created, '', 'freebusy'], "PR_FREEBUSY_ENTRYIDS of the {$folder} does not name the message.");
}
check(Mailbox::blobValue() === null, 'The option was written to the settings blob.');
check(Mailbox::blobValue('grommunio/v1/contexts') === null, 'Taking the option out of the blob left empty arrays behind.');
check(Mailbox::blobValue('grommunio/v1/main/language') === 'de_DE', 'Another setting was lost.');
check($settings->get(OPTION_PATH) === true, 'The option is gone from the settings after saving.');

// The next request reads it from there, and so does the client.
$settings = request();
check($settings->get(OPTION_PATH) === true, 'The option was not read from the LocalFreebusy message.');
check(json_decode($settings->getJSON(), true)['grommunio']['v1']['contexts']['calendar']['remove_meetingrequest_on_calendar_response'] === true, 'The client does not get the option.');

// Off is kept as a value once something is stored, and no second message appears.
$settings->set(OPTION_PATH, false);
$settings->saveSettings();
check(Mailbox::option($created) === false && Mailbox::localFreebusy() === [$created], 'Switching the option off did not reach the LocalFreebusy message.');
check(request()->get(OPTION_PATH) === false, 'The option does not read as off.');

// Resetting the setting removes the property and leaves the message alone.
$settings = request();
$settings->delete(OPTION_PATH);
$settings->saveSettings();
check(Mailbox::option($created) === null && Mailbox::localFreebusy() === [$created], 'Resetting the option did not remove it from the LocalFreebusy message.');
check(request()->get(OPTION_PATH, 'default') === 'default', 'A removed option still has a value.');

// A value from before the option moved is carried over by the first request, the other calendar settings stay.
Mailbox::reset(true);
Mailbox::$blob = blob(['contexts' => ['calendar' => ['remove_meetingrequest_on_calendar_response' => true, 'default_zoom_level' => 30]]]);
$settings = request();
check($settings->get(OPTION_PATH) === true, 'The value of the blob is not in effect.');
check(Mailbox::option('outlook') === true, 'The value of the blob was not carried over.');
check(Mailbox::blobValue() === null, 'The value stayed in the blob.');
check(Mailbox::blobValue('grommunio/v1/contexts/calendar/default_zoom_level') === 30, 'Another calendar setting was lost.');
check(Mailbox::localFreebusy() === ['outlook'], 'A second LocalFreebusy message was created.');
$blob = Mailbox::$blob;
$writes = Mailbox::$writes;
request();
check(Mailbox::$blob === $blob && Mailbox::$writes === $writes, 'The value was carried over a second time.');

// Under the root the settings had before the rename as well.
Mailbox::reset(true);
Mailbox::$blob = json_encode(['settings' => ['zarafa' => ['v1' => ['contexts' => ['calendar' => ['remove_meetingrequest_on_calendar_response' => true]]]]]]);
request();
check(Mailbox::option('outlook') === true && Mailbox::blobValue() === null, 'A value under the legacy root was not carried over.');

// An old "off" only leaves the blob.
Mailbox::reset(true);
Mailbox::$blob = blob(['main' => ['language' => 'de_DE'], 'contexts' => ['calendar' => ['remove_meetingrequest_on_calendar_response' => false]]]);
request();
check(Mailbox::option('outlook') === null && Mailbox::blobValue() === null && Mailbox::$writes === 0, 'An old "off" was not simply dropped.');

// When both places have a value, the mailbox has the newer one.
Mailbox::reset(true);
Mailbox::$objects['outlook']['props'][OPTION_TAG] = false;
Mailbox::$blob = blob(['contexts' => ['calendar' => ['remove_meetingrequest_on_calendar_response' => true]]]);
$settings = request();
check($settings->get(OPTION_PATH) === false && Mailbox::option('outlook') === false, 'The blob won over the LocalFreebusy message.');
check(Mailbox::blobValue() === null, 'The stale value stayed in the blob.');

// A message which exists but is not named, or named by an entryid which is gone, is found in its folder.
foreach (['', 'gone'] as $named) {
	Mailbox::reset(true);
	Mailbox::$blob = blob(['main' => ['language' => 'de_DE']]);
	Mailbox::$objects['root']['props'][PR_FREEBUSY_ENTRYIDS][1] = $named;
	Mailbox::$objects['inbox']['props'][PR_FREEBUSY_ENTRYIDS][1] = $named;
	$settings = request();
	$settings->set(OPTION_PATH, true);
	$settings->saveSettings();
	check(Mailbox::localFreebusy() === ['outlook'] && Mailbox::option('outlook') === true, 'The existing LocalFreebusy message was not used.');
	check(Mailbox::$objects['inbox']['props'][PR_FREEBUSY_ENTRYIDS][1] === 'outlook', 'The existing LocalFreebusy message was not named.');
	check(Mailbox::option('root') === null, 'The option was written to the root folder.');
}

// A mailbox the option cannot be stored in keeps it where it was.
Mailbox::reset();
Mailbox::$blob = blob(['contexts' => ['calendar' => ['remove_meetingrequest_on_calendar_response' => true]]]);
Mailbox::$failing = true;
$settings = request();
check($settings->get(OPTION_PATH) === true && Mailbox::blobValue() === true, 'The option was lost when it could not be stored.');

// A default of the system administrator is not stored for every mailbox, a deviation from it is.
$defaults = ['grommunio' => ['v1' => ['contexts' => ['calendar' => ['remove_meetingrequest_on_calendar_response' => true]]]]];
Mailbox::reset(true);
Mailbox::$blob = blob(['main' => ['language' => 'de_DE']]);
$settings = request($defaults);
$settings->set('grommunio/v1/main/language', 'nl_NL');
$settings->saveSettings();
check($settings->get(OPTION_PATH) === true && Mailbox::option('outlook') === null, 'A default of the system administrator was stored in the mailbox.');
$settings->set(OPTION_PATH, false);
$settings->saveSettings();
check(Mailbox::option('outlook') === false && request($defaults)->get(OPTION_PATH) === false, 'A deviation from the default was not stored.');

// Without a message named the empty entryid opens the root folder, so the delegates of such a mailbox are there.
// They come along to the message, or the delegate settings would show none from then on.
$delegates = [PR_SCHDINFO_DELEGATE_ENTRYIDS => ['delegate'], PR_SCHDINFO_DELEGATE_NAMES => ['Delegate'], PR_DELEGATE_FLAGS => [1]];
Mailbox::reset();
Mailbox::$objects['root']['props'] += $delegates;
$settings = request();
$settings->set(OPTION_PATH, true);
$settings->saveSettings();
[$created] = Mailbox::localFreebusy() + [null];
check($created !== null && array_intersect_key(Mailbox::$objects[$created]['props'], $delegates) == $delegates, 'The delegates did not come along to the new LocalFreebusy message.');
check(array_intersect_key(Mailbox::$objects['root']['props'], $delegates) == $delegates, 'The delegates were taken off the root folder.');

// A message which has delegates of its own keeps them.
Mailbox::reset(true);
Mailbox::$objects['root']['props'] += $delegates;
Mailbox::$objects['root']['props'][PR_FREEBUSY_ENTRYIDS][1] = '';
Mailbox::$objects['inbox']['props'][PR_FREEBUSY_ENTRYIDS][1] = '';
Mailbox::$objects['outlook']['props'][PR_SCHDINFO_DELEGATE_ENTRYIDS] = ['other'];
$settings = request();
$settings->set(OPTION_PATH, true);
$settings->saveSettings();
check(Mailbox::$objects['outlook']['props'][PR_SCHDINFO_DELEGATE_ENTRYIDS] === ['other'], 'The delegates of the LocalFreebusy message were replaced.');

echo "Request removal option checks passed\n";
