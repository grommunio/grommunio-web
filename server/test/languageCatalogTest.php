<?php

/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Catalogs are read only for translations.js, never to select a language. The
 * parser refuses broken files, and translations.js carries every string intact.
 */

$base = sys_get_temp_dir() . '/languagecatalog-' . bin2hex(random_bytes(8));
define('LANGUAGE_DIR', $base . '/language/');
define('LANG', 'en_US');

require_once dirname(__DIR__) . '/includes/core/class.language.php';

/**
 * Counts the catalog files it reads.
 */
class CountingLanguage extends Language {
	public static array $read = [];

	public function getTranslationsFromFile($filename) {
		self::$read[] = basename(dirname($filename, 2)) . '/' . basename($filename);

		return parent::getTranslationsFromFile($filename);
	}
}

/**
 * Plugin manager stub.
 */
class CatalogPluginManager {
	public function __construct(private array $paths) {}

	public function getTranslationFilePaths() {
		return $this->paths;
	}
}

function checkCatalog(bool $condition, string $message): void {
	if (!$condition) {
		throw new RuntimeException($message);
	}
}

/**
 * Write a gettext .mo file without a hash table.
 *
 * @param array<string, string> $messages msgid => msgstr
 * @param string                $order    V for little-endian, N for big-endian
 */
function writeMo(string $path, array $messages, string $order = 'V'): void {
	$count = count($messages);
	$originals = $translations = '';
	$originalTable = $translationTable = [];
	$stringsAt = 28 + 16 * $count;
	foreach (array_keys($messages) as $msgid) {
		$originalTable[] = [strlen((string) $msgid), $stringsAt + strlen($originals)];
		$originals .= $msgid . "\0";
	}
	$stringsAt += strlen($originals);
	foreach ($messages as $msgstr) {
		$translationTable[] = [strlen($msgstr), $stringsAt + strlen($translations)];
		$translations .= $msgstr . "\0";
	}
	$data = pack($order . '7', 0x950412DE, 0, $count, 28, 28 + 8 * $count, 0, 28 + 16 * $count);
	foreach (array_merge($originalTable, $translationTable) as [$length, $offset]) {
		$data .= pack($order . '2', $length, $offset);
	}
	$dir = dirname($path);
	checkCatalog(is_dir($dir) || mkdir($dir, 0700, true), "Unable to create {$dir}.");
	checkCatalog(file_put_contents($path, $data . $originals . $translations) !== false, "Unable to write {$path}.");
}

function catalog(string $lang): array {
	return ['' => "Content-Type: text/plain; charset=UTF-8\n", 'Hello' => "Hello {$lang}"];
}

function selectLanguage(string $lang): CountingLanguage {
	$language = new CountingLanguage();
	$language->setLanguage($lang);

	return $language;
}

/**
 * @return string the translations.js the template produces for the language
 */
function renderTranslationsJs(Language $Language): string {
	$level = ob_get_level();
	ob_start();
	include dirname(__DIR__) . '/includes/translations.js.php';
	$parts = [];
	while (ob_get_level() > $level) {
		array_unshift($parts, ob_get_clean());
	}

	return implode('', $parts);
}

function takeLog(string $file): string {
	$log = (string) @file_get_contents($file);
	file_put_contents($file, '');

	return $log;
}

// Only what @ does not silence counts.
$warnings = [];
set_error_handler(function ($errno, $errstr, $errfile, $errline) use (&$warnings) {
	if (error_reporting() & $errno) {
		$warnings[] = "{$errstr} ({$errfile}:{$errline})";
	}

	return true;
});

checkCatalog(mkdir($base, 0700), 'Unable to create the test directory.');
$log = $base . '/error.log';
ini_set('error_log', $log);
ini_set('log_errors', '1');

try {
	foreach (['de_DE', 'fr_FR', 'nl_NL'] as $lang) {
		writeMo(LANGUAGE_DIR . "{$lang}/LC_MESSAGES/grommunio_web.mo", catalog($lang));
	}
	checkCatalog(mkdir(LANGUAGE_DIR . 'gd_GB/LC_MESSAGES', 0700, true), 'Unable to create a language without a catalog.');

	// Selecting a language and naming its version read no catalog.
	$language = selectLanguage('de_DE');
	$mo = LANGUAGE_DIR . 'de_DE/LC_MESSAGES/grommunio_web.mo';
	$etag = $language->getTranslationsEtag();
	checkCatalog(CountingLanguage::$read === [], 'A catalog was read to select a language: ' . implode(', ', CountingLanguage::$read));
	// Same formula as before, so cached copies stay valid.
	checkCatalog($etag === 'M' . md5(implode('|', ['de_DE', filemtime($mo), filesize($mo)])), 'The fingerprint changed its formula.');

	// translations.js reads the selected language, once, and no other.
	$catalogs = $language->getTranslations();
	$language->getTranslations();
	checkCatalog(CountingLanguage::$read === ['de_DE/grommunio_web.mo'], 'Not only the selected catalog was read, once: ' . implode(', ', CountingLanguage::$read));
	checkCatalog(($catalogs['_etag'] ?? null) === $etag, 'translations.js and the page disagree on the fingerprint.');
	checkCatalog(array_column($catalogs['grommunio_web'], 'msgstr', 'msgid')['Hello'] === 'Hello de_DE', 'The selected catalog was not read.');
	checkCatalog($language->getTranslationsEtag() === $etag, 'The fingerprint changed once the catalog was read.');

	// A new catalog gets a new fingerprint.
	writeMo($mo, catalog('de_DE') + ['Bye' => 'Tschüss']);
	checkCatalog(touch($mo, time() + 60), 'Unable to date the catalog.');
	clearstatcache();
	checkCatalog(selectLanguage('de_DE')->getTranslationsEtag() !== $etag, 'A changed catalog kept its fingerprint.');

	// Plugins' catalogs count towards both, under their own domain.
	$GLOBALS['PluginManager'] = new CatalogPluginManager(['files' => $base . '/files', 'smime' => $base . '/smime']);
	writeMo($base . '/files/fr_FR/LC_MESSAGES/plugin_files.mo', catalog('fr_FR files'));
	CountingLanguage::$read = [];
	$language = selectLanguage('fr_FR');
	$etag = $language->getTranslationsEtag();
	$frMo = LANGUAGE_DIR . 'fr_FR/LC_MESSAGES/grommunio_web.mo';
	$pluginMo = $base . '/files/fr_FR/LC_MESSAGES/plugin_files.mo';
	checkCatalog($etag === 'M' . md5(implode('|', ['fr_FR', filemtime($frMo), filesize($frMo), 'files@' . filemtime($pluginMo)])), 'A plugin catalog is not in the fingerprint.');
	$catalogs = $language->getTranslations();
	checkCatalog(array_keys($catalogs) === ['grommunio_web', 'plugin_files', '_etag'], 'The plugin catalog is not a domain of its own.');
	checkCatalog($catalogs['_etag'] === $etag, 'translations.js and the page disagree on the fingerprint with a plugin.');
	checkCatalog(CountingLanguage::$read === ['fr_FR/grommunio_web.mo', 'fr_FR/plugin_files.mo'], 'Not only the selected catalogs were read.');
	unset($GLOBALS['PluginManager']);

	// A language without a catalog has no fingerprint, and translations.js says why.
	$language = selectLanguage('gd_GB');
	checkCatalog($language->getTranslationsEtag() === '', 'A language without a catalog has a fingerprint.');
	checkCatalog(takeLog($log) === '', 'Naming the version of a missing catalog logged.');
	checkCatalog($language->getTranslations() === ['grommunio_web' => []], 'A language without a catalog did not get the empty fallback.');
	checkCatalog(str_contains(takeLog($log), "No translations available for language 'gd_GB'"), 'The missing catalog was not logged.');

	// Nothing is held globally, so a second selection takes effect.
	$language = selectLanguage('de_DE');
	$language->setLanguage('nl_NL');
	checkCatalog((string) $language->getSelected() === 'nl_NL', 'A second selection was ignored.');
	checkCatalog(!isset($GLOBALS['translations']), 'A translation table was left in the globals.');
	checkCatalog(Language::getstring('Hello') === (function_exists('_') ? _('Hello') : 'Hello'), 'getstring() does not forward to gettext.');

	// Context, plural forms and both byte orders.
	$messages = [
		'' => "Content-Type: text/plain; charset=UTF-8\n",
		"menu\004Open" => 'Öffnen',
		"One file\0%d files" => "Eine Datei\0%d Dateien",
		"mail\004One mail\0%d mails" => "Eine Mail\0%d Mails",
		"One day\0%d days" => '一日',
		"One week\0%d weeks" => '',
	];
	$expected = [
		['msgctxt' => false, 'msgid_plural' => false, 'msgid' => '', 'msgstr' => "Content-Type: text/plain; charset=UTF-8\n"],
		['msgctxt' => 'menu', 'msgid_plural' => false, 'msgid' => 'Open', 'msgstr' => 'Öffnen'],
		['msgctxt' => false, 'msgid_plural' => '%d files', 'msgid' => 'One file', 'msgstr' => ['Eine Datei', '%d Dateien']],
		['msgctxt' => 'mail', 'msgid_plural' => '%d mails', 'msgid' => 'One mail', 'msgstr' => ['Eine Mail', '%d Mails']],
		['msgctxt' => false, 'msgid_plural' => '%d days', 'msgid' => 'One day', 'msgstr' => ['一日']],
		['msgctxt' => false, 'msgid_plural' => '%d weeks', 'msgid' => 'One week', 'msgstr' => ''],
	];
	$parser = new Language();
	foreach (['V' => 'little', 'N' => 'big'] as $order => $name) {
		writeMo("{$base}/{$name}.mo", $messages, $order);
		checkCatalog($parser->getTranslationsFromFile("{$base}/{$name}.mo") === $expected, "A {$name}-endian catalog was misread.");
	}
	writeMo("{$base}/empty.mo", []);
	checkCatalog($parser->getTranslationsFromFile("{$base}/empty.mo") === [], 'An empty catalog was not read as empty.');

	// Anything else is refused as a whole, without a warning.
	$good = file_get_contents("{$base}/little.mo");
	$broken = [
		'missing' => null,
		'short' => substr($good, 0, 20),
		'not a catalog' => str_repeat('x', 200),
		'cut off' => substr($good, 0, -10),
		'table outside' => substr_replace($good, pack('V', strlen($good)), 12, 4),
		'count too high' => substr_replace($good, pack('V', 1 << 28), 8, 4),
		'string outside' => substr_replace($good, pack('V', strlen($good) + 1), 28 + 4, 4),
		'unknown revision' => substr_replace($good, pack('V', 2 << 16), 4, 4),
	];
	foreach ($broken as $name => $contents) {
		$file = "{$base}/broken.mo";
		@unlink($file);
		if ($contents !== null) {
			file_put_contents($file, $contents);
		}
		checkCatalog($parser->getTranslationsFromFile($file) === false, "A catalog that is {$name} was not refused.");
	}

	// Context in the key, plurals as lists, untranslated messages left out.
	checkCatalog(Language::clientCatalog($expected) === [
		'pluralForms' => false,
		'messages' => [
			"menu\004Open" => 'Öffnen',
			'One file' => ['Eine Datei', '%d Dateien'],
			"mail\004One mail" => ['Eine Mail', '%d Mails'],
			'One day' => ['一日'],
		],
	], 'The client table is wrong.');
	$latin1 = [
		['msgctxt' => false, 'msgid_plural' => false, 'msgid' => '', 'msgstr' => "Content-Type: text/plain; charset=ISO-8859-1\nPlural-Forms: nplurals=2; plural=(n > 1);\n"],
		['msgctxt' => false, 'msgid_plural' => false, 'msgid' => 'Summer', 'msgstr' => "\xE9t\xE9"],
		['msgctxt' => false, 'msgid_plural' => '%d', 'msgid' => 'One', 'msgstr' => ['', '']],
	];
	checkCatalog(Language::clientCatalog($latin1) === ['pluralForms' => 'nplurals=2; plural=(n > 1);', 'messages' => ['Summer' => 'été']], 'A Latin-1 catalog was not converted.');

	// translations.js carries every string intact.
	$awkward = [
		'' => "Content-Type: text/plain; charset=UTF-8\nPlural-Forms: nplurals=2; plural=(n != 1);\n",
		'Quotes' => 'He said "hi", \ and \'bye\'',
		'Lines' => "one\r\ntwo\u{2028}three\u{2029}four",
		'Tag' => '</script><b>&amp;',
		"ctx\004Open" => 'Öffnen',
		"One item\0%d items" => "Ein Element\0%d Elemente",
		'0' => 'Null',
	];
	writeMo(LANGUAGE_DIR . 'nl_NL/LC_MESSAGES/grommunio_web.mo', $awkward);
	clearstatcache();
	$js = renderTranslationsJs(selectLanguage('nl_NL'));
	checkCatalog(str_contains($js, 'this.setPluralFormFunc("grommunio_web", "nplurals=2; plural=(n != 1);");'), 'translations.js lost the plural forms.');
	checkCatalog(preg_match('/^\tthis\.translations\["grommunio_web"\] = (\{.*\});$/m', $js, $match) === 1, 'translations.js has no table for the domain.');
	checkCatalog(json_decode($match[1], true) === [
		'Quotes' => 'He said "hi", \ and \'bye\'',
		'Lines' => "one\r\ntwo\u{2028}three\u{2029}four",
		'Tag' => '</script><b>&amp;',
		"ctx\004Open" => 'Öffnen',
		'One item' => ['Ein Element', '%d Elemente'],
		'0' => 'Null',
	], 'translations.js does not carry the strings intact: ' . $match[1]);
	// Raw U+2028/U+2029 end a string literal in older JavaScript.
	checkCatalog(!str_contains($js, "\u{2028}") && !str_contains($js, "\u{2029}"), 'translations.js has raw line separators.');

	checkCatalog($warnings === [], implode("\n", $warnings));
	echo "languageCatalogTest: ok\n";
}
catch (Throwable $e) {
	// error_log() goes to the test directory.
	fwrite(STDERR, "languageCatalogTest: {$e}\n");
	$failed = true;
}
finally {
	exec('rm -rf ' . escapeshellarg($base));
}

exit(empty($failed) ? 0 : 1);
