<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Broken-down representation of an XPG locale identifier
 * (language[_territory][.codeset][@modifier]), after gromox lib/string.cpp.
 */
class XpgLocale {
	public string $language = "";
	public string $territory = "";
	public string $codeset = "";
	public string $modifier = "";

	public function __construct(string $locale) {
		$pos = strpos($locale, '@');
		if ($pos !== false) {
			$this->modifier = substr($locale, $pos + 1);
			$locale = substr($locale, 0, $pos);
		}
		$pos = strpos($locale, '.');
		if ($pos !== false) {
			$this->codeset = substr($locale, $pos + 1);
			$locale = substr($locale, 0, $pos);
		}
		$pos = strpos($locale, '_');
		if ($pos !== false) {
			$this->territory = substr($locale, $pos + 1);
			$locale = substr($locale, 0, $pos);
		}
		$this->language = $locale;
	}

	public function __toString(): string {
		return $this->toString('_');
	}

	/**
	 * @param string $tsep separator between language and territory
	 */
	public function toString($tsep): string {
		$o = $this->language;
		if ($o === '') {
			return $o;
		}
		if ($this->territory !== '') {
			$o .= $tsep . $this->territory;
		}
		if ($this->codeset !== '') {
			$o .= '.' . $this->codeset;
		}
		if ($this->modifier !== '') {
			$o .= '@' . $this->modifier;
		}

		return $o;
	}
}

/**
 * Language handling class.
 */
class Language {
	private $languages = ["en_US" => "English"];
	private $lang;
	private $loaded = false;
	private $translations;

	/**
	 * Default constructor.
	 *
	 * By default, the Language class only knows about en_GB (English). If you want more languages, you
	 * must call loadLanguages().
	 */
	public function __construct() {}

	/**
	 * Loads languages from disk.
	 *
	 * loadLanguages() reads the languages from disk by reading LANGUAGE_DIR and opening all directories
	 * in that directory. Each directory must contain a 'language.txt' file containing:
	 *
	 * <language display name>
	 * <win32 language name>
	 *
	 * For example:
	 * <code>
	 * Nederlands
	 * nld_NLD
	 * </code>
	 *
	 * Also, the directory names must be XPG locale identifiers without a
	 * codeset that are available to the server's locale system, for example nl_NL.
	 */
	public function loadLanguages() {
		if ($this->loaded) {
			return;
		}

		// Older configurations still list the languages with a codeset
		$languages = [];
		foreach (explode(";", ENABLED_LANGUAGES) as $language) {
			$language = new XpgLocale($language);
			$language->codeset = "";
			$languages[] = (string) $language;
		}
		$dh = opendir(LANGUAGE_DIR);
		while (($entry = readdir($dh)) !== false) {
			if (in_array($entry, $languages)) {
				if (is_dir(LANGUAGE_DIR . $entry . "/LC_MESSAGES") && is_file(LANGUAGE_DIR . $entry . "/language.txt")) {
					$fh = fopen(LANGUAGE_DIR . $entry . "/language.txt", "r");
					$lang_title = fgets($fh);
					fclose($fh);
					$lang_title = trim($lang_title);
					// Names in other scripts get the English name next to them, so
					// the entry stays readable without a font for that script
					if (class_exists('Locale') && !preg_match('/\p{Latin}/u', $lang_title)) {
						$english = Locale::getDisplayLanguage($entry, 'en');
						if (!empty($english) && $english !== $entry) {
							$lang_title .= " ({$english})";
						}
					}
					$this->languages[$entry] = "{$entry}: " . $lang_title;
				}
			}
		}
		asort($this->languages, SORT_LOCALE_STRING);
		$this->loaded = true;
	}

	/**
	 * Attempt to set language.
	 *
	 * Binds gettext for the server's own strings. No catalog is read: the client
	 * gets its strings from translations.js.
	 *
	 * @param string $lang XPG locale identifier (eg nl_NL)
	 */
	public function setLanguage($lang) {
		$lang = (empty($lang) || str_starts_with($lang, '.') || $lang == "C") ? LANG : $lang; // default language fix

		$selected = $this->findLanguage($lang);
		if ($selected === false) {
			error_log(sprintf("setLanguage: no translations present for \"%s\"", $lang));
			$this->resetLocale();

			return;
		}
		$this->lang = $selected;
		$this->translations = null;
		$this->bindTextDomain($selected);
	}

	/**
	 * Match a locale identifier request to a directory in LANGUAGE_DIR.
	 *
	 * @param string $lang XPG locale identifier
	 *
	 * @return bool|XpgLocale the locale naming the directory, or false if none matches
	 */
	private function findLanguage($lang) {
		$p = new XpgLocale($lang);

		// Directory names never contain a codeset
		$p->codeset = "";
		if (is_dir(LANGUAGE_DIR . "/{$p}")) {
			return $p;
		}

		// Try from most specific to least specific
		$p->modifier = "";
		if (is_dir(LANGUAGE_DIR . "/{$p}")) {
			return $p;
		}
		$p->territory = "";
		if (is_dir(LANGUAGE_DIR . "/{$p}")) {
			return $p;
		}

		// PR_EC_USER_LANGUAGE may be a bare language code, which has no directory of
		// its own; prefer the administrator's territory of it, then the usual one.
		$base = strtolower($p->language);
		$aliases = ['no' => 'nb', 'in' => 'id', 'iw' => 'he', 'tl' => 'fil'];
		$base = $aliases[$base] ?? $base;
		$admin = new XpgLocale(LANG);
		$admin->codeset = "";
		$adminInstalled = is_dir(LANGUAGE_DIR . "/{$admin}");
		if (!preg_match('/^[a-z]{2,3}$/', $base)) {
			return $adminInstalled ? $admin : false;
		}
		if (strtolower($admin->language) === $base && $adminInstalled) {
			return $admin;
		}
		$candidates = glob(LANGUAGE_DIR . '/' . $base . '_' . strtoupper($base)) ?: glob(LANGUAGE_DIR . '/' . $base . '_*') ?: [];
		sort($candidates);
		if (!empty($candidates)) {
			return new XpgLocale(basename($candidates[0]));
		}

		// An unknown language falls back to the administrator's, as before.
		return $adminInstalled ? $admin : false;
	}

	/**
	 * @param string $lang XPG locale identifier
	 *
	 * @return bool true if translations for the language are installed
	 */
	public function isLanguage($lang) {
		return $this->findLanguage($lang) !== false;
	}

	/**
	 * Bind the gettext text domain for the given language.
	 *
	 * The JavaScript client receives its translation table from
	 * getTranslations(). Templates, modules and plugins output strings
	 * through gettext directly, which needs the text domain bound.
	 *
	 * @param XpgLocale $lang
	 */
	private function bindTextDomain($lang) {
		if (!function_exists('bindtextdomain') || !defined('LC_MESSAGES')) {
			return;
		}
		// No failure below may leave another request's language active in this worker.
		$this->resetLocale();

		// bindtextdomain() resolves a relative path against the working directory at
		// lookup time, which is not ours to rely on, so hand it an absolute one.
		$dir = realpath(LANGUAGE_DIR);
		if ($dir === false) {
			return;
		}

		// LC_CTYPE is set elsewhere!

		$lang = clone $lang;
		$lang->codeset = "UTF-8";
		if (setlocale(LC_MESSAGES, $lang) === false) {
			return;
		}

		bindtextdomain('grommunio_web', $dir);
		bind_textdomain_codeset('grommunio_web', 'UTF-8');
		textdomain('grommunio_web');
	}

	/**
	 * Return the process to the untranslated state. The locale is process-wide and a
	 * PHP-FPM worker outlives the request, so one request's language would otherwise
	 * still be active in the next one, served to a different user. LANGUAGE is
	 * cleared because glibc consults it before LC_MESSAGES. It must never be set per
	 * user, as glibc does not notice a changed LANGUAGE within the same process.
	 */
	private function resetLocale() {
		if (!function_exists('bindtextdomain') || !defined('LC_MESSAGES')) {
			return;
		}
		setlocale(LC_MESSAGES, 'C');
		putenv('LANGUAGE=');
	}

	/**
	 * @deprecated use _()
	 *
	 * @param string $string
	 *
	 * @return string
	 */
	public static function getstring($string) {
		return function_exists('_') ? _($string) : $string;
	}

	/**
	 * Return a list of supported languages.
	 *
	 * Returns an associative array in the format langid -> langname, for example "nl_NL.utf8" -> "Nederlands"
	 *
	 * @return array List of supported languages
	 */
	public function getLanguages() {
		$this->loadLanguages();

		return $this->languages;
	}

	/**
	 * Returns the $getLanguages and formats in JSON so it can be parsed
	 * by the javascript.
	 *
	 * @return string The javascript string
	 */
	public function getJSON() {
		$json = [];
		$languages = $this->getLanguages();
		foreach ($languages as $key => $lang) {
			$json[] = [
				"lang" => $key,
				"name" => $lang,
			];
		}

		return json_encode($json);
	}

	/**
	 * @return null|XpgLocale the selected language, null if none is set
	 */
	public function getSelected() {
		return $this->lang;
	}

	/**
	 * @return string the selected language in RFC 5646 notation
	 */
	public function getSelectedIetf() {
		if (!is_object($this->lang)) {
			return 'en';
		}
		$l = clone $this->lang;
		$l->codeset = $l->modifier = "";

		return $l->toString('-');
	}

	/**
	 * The selected language's catalogs for translations.js, read from disk.
	 *
	 * @return array the translations per domain, and their fingerprint under '_etag'
	 */
	public function getTranslations() {
		if ($this->translations === null) {
			$this->translations = $this->selectedTranslations($this->parseLanguage((string) $this->getSelected()));
		}

		return $this->translations;
	}

	/**
	 * Fingerprint of the selected language's catalogs, from stat() alone. It
	 * versions the URL of translations.js.
	 *
	 * @return string empty when there are no translations
	 */
	public function getTranslationsEtag() {
		if ($this->translations !== null) {
			return $this->translations['_etag'] ?? '';
		}
		$entry = (string) $this->getSelected();
		$files = $this->catalogFiles($entry);

		return $files === [] ? '' : $this->catalogEtag($entry, $files);
	}

	/**
	 * @param string $entry name of the directory in LANGUAGE_DIR
	 *
	 * @return array<string, string> catalog file per domain, empty without
	 *                               grommunio_web's
	 */
	private function catalogFiles($entry) {
		if ($entry === '') {
			return [];
		}
		$file = LANGUAGE_DIR . $entry . '/LC_MESSAGES/grommunio_web.mo';
		if (!is_file($file)) {
			return [];
		}
		$files = ['grommunio_web' => $file];
		if (isset($GLOBALS['PluginManager'])) {
			foreach ($GLOBALS['PluginManager']->getTranslationFilePaths() as $pluginname => $path) {
				$pluginFile = $path . '/' . $entry . '/LC_MESSAGES/plugin_' . $pluginname . '.mo';
				if (is_file($pluginFile)) {
					$files['plugin_' . $pluginname] = $pluginFile;
				}
			}
		}

		return $files;
	}

	/**
	 * Derived from the files rather than the clock, so it changes only with them.
	 *
	 * @param string                $entry name of the directory in LANGUAGE_DIR
	 * @param array<string, string> $files the language's catalogFiles()
	 *
	 * @return string
	 */
	private function catalogEtag($entry, $files) {
		$etag = [$entry, @filemtime($files['grommunio_web']), @filesize($files['grommunio_web'])];
		foreach ($files as $domain => $file) {
			if ($domain !== 'grommunio_web') {
				$mtime = @filemtime($file);
				$etag[] = substr($domain, strlen('plugin_')) . '@' . ($mtime === false ? 0 : $mtime);
			}
		}

		return 'M' . md5(implode('|', $etag));
	}

	/**
	 * Read one language's translations, including those of the plugins.
	 *
	 * @param string $entry name of the directory in LANGUAGE_DIR
	 *
	 * @return array|bool the translations per domain, or false if there are none
	 */
	private function parseLanguage($entry) {
		$files = $this->catalogFiles($entry);
		$translations = [];
		foreach ($files as $domain => $file) {
			$parsed = $this->getTranslationsFromFile($file);
			if ($parsed) {
				$translations[$domain] = $parsed;
			}
		}
		if (empty($translations['grommunio_web'])) {
			return false;
		}
		$translations['_etag'] = $this->catalogEtag($entry, $files);

		return $translations;
	}

	/**
	 * Hand back the translations that were found, and say so when there are none.
	 *
	 * An empty set means the entire interface falls back to its English msgids, which
	 * is worth a line in the log: it is otherwise indistinguishable from a user who
	 * selected English, and the .mo files themselves are usually fine.
	 *
	 * @param array|bool $translations the translations found for the selected language
	 *
	 * @return array translations, or the empty fallback domain
	 */
	private function selectedTranslations($translations) {
		if (is_array($translations) && !empty($translations)) {
			return $translations;
		}
		error_log(sprintf("No translations available for language '%s'", (string) $this->getSelected()));

		return ['grommunio_web' => []];
	}

	/**
	 * One domain's messages as the client's lookup table, in UTF-8, keyed by
	 * msgid with any context and \004 in front. Untranslated messages are left
	 * out, so the client shows the English text.
	 *
	 * @param array $messages one domain's messages, see getTranslationsFromFile()
	 *
	 * @return array 'pluralForms' (string or false) and 'messages'
	 */
	public static function clientCatalog($messages) {
		$charset = 'UTF-8';
		$pluralForms = false;
		foreach ($messages as $message) {
			if ($message['msgid'] === '') {
				if (preg_match('/charset=([a-zA-Z0-9_-]+)/', (string) $message['msgstr'], $matches)) {
					$charset = strtoupper($matches[1]);
				}
				if (preg_match('/Plural-Forms: ([^\n]+)/', (string) $message['msgstr'], $matches)) {
					$pluralForms = $matches[1];
				}

				break;
			}
		}
		$toUtf8 = function ($text) use ($charset) {
			if ($charset === 'UTF-8') {
				return (string) $text;
			}
			$converted = @iconv($charset, 'UTF-8//TRANSLIT', (string) $text);

			return $converted === false ? (string) $text : $converted;
		};

		$table = [];
		foreach ($messages as $message) {
			$forms = (array) $message['msgstr'];
			if ($message['msgid'] === '' || implode('', $forms) === '') {
				continue;
			}
			$key = $message['msgctxt'] === false ? $message['msgid'] : $message['msgctxt'] . "\004" . $message['msgid'];
			$table[$toUtf8($key)] = $message['msgid_plural'] === false ? $toUtf8($message['msgstr']) : array_map($toUtf8, array_values($forms));
		}

		return ['pluralForms' => $pluralForms, 'messages' => $table];
	}

	/**
	 * Read the messages of a compiled gettext catalog, in either byte order. A
	 * catalog with tables or strings outside the file is refused as a whole.
	 * Format: https://www.gnu.org/software/gettext/manual/gettext.html#MO-Files.
	 *
	 *          byte
	 *               +------------------------------------------+
	 *            0  | magic number = 0x950412de                |
	 *               |                                          |
	 *            4  | file format revision = 0                 |
	 *               |                                          |
	 *            8  | number of strings                        |  == N
	 *               |                                          |
	 *           12  | offset of table with original strings    |  == O
	 *               |                                          |
	 *           16  | offset of table with translation strings |  == T
	 *               |                                          |
	 *           20  | size of hashing table                    |  == S
	 *               |                                          |
	 *           24  | offset of hashing table                  |  == H
	 *               |                                          |
	 *               .                                          .
	 *               .    (possibly more entries later)         .
	 *               .                                          .
	 *               |                                          |
	 *            O  | length & offset 0th string  ----------------.
	 *        O + 8  | length & offset 1st string  ------------------.
	 *                ...                                    ...   | |
	 *  O + ((N-1)*8)| length & offset (N-1)th string           |  | |
	 *               |                                          |  | |
	 *            T  | length & offset 0th translation  ---------------.
	 *        T + 8  | length & offset 1st translation  -----------------.
	 *                ...                                    ...   | | | |
	 *  T + ((N-1)*8)| length & offset (N-1)th translation      |  | | | |
	 *               |                                          |  | | | |
	 *            H  | start hash table                         |  | | | |
	 *                ...                                    ...   | | | |
	 *    H + S * 4  | end hash table                           |  | | | |
	 *               |                                          |  | | | |
	 *               | NUL terminated 0th string  <----------------' | | |
	 *               |                                          |    | | |
	 *               | NUL terminated 1st string  <------------------' | |
	 *               |                                          |      | |
	 *                ...                                    ...       | |
	 *               |                                          |      | |
	 *               | NUL terminated 0th translation  <---------------' |
	 *               |                                          |        |
	 *               | NUL terminated 1st translation  <-----------------'
	 *               |                                          |
	 *                ...                                    ...
	 *               |                                          |
	 *               +------------------------------------------+
	 *
	 * @param string $filename path of the .mo file
	 *
	 * @return array|bool the messages (msgctxt, msgid_plural, msgid, msgstr), or
	 *                    false when the file is missing or no catalog
	 */
	public function getTranslationsFromFile($filename) {
		if (!is_file($filename)) {
			return false;
		}
		$data = @file_get_contents($filename);
		if ($data === false || strlen($data) < 28) {
			return false;
		}
		$order = match (unpack('V', $data)[1]) {
			0x950412DE => 'V',
			0xDE120495 => 'N',
			default => null,
		};
		if ($order === null) {
			return false;
		}
		$header = unpack("{$order}revision/{$order}count/{$order}originals/{$order}translations", $data, 4);
		// Major revision 1 only adds system-dependent strings, which are skipped.
		if (($header['revision'] >> 16) > 1) {
			return false;
		}
		$count = $header['count'];
		if ($count === 0) {
			return [];
		}
		$size = strlen($data);
		if ($size < $header['originals'] + 8 * $count || $size < $header['translations'] + 8 * $count) {
			return false;
		}
		// Length and offset of each string, keyed from 1
		$originals = unpack($order . (2 * $count), $data, $header['originals']);
		$translations = unpack($order . (2 * $count), $data, $header['translations']);

		$messages = [];
		for ($i = 1; $i < 2 * $count; $i += 2) {
			if ($size < $originals[$i] + $originals[$i + 1] || $size < $translations[$i] + $translations[$i + 1]) {
				return false;
			}
			$message = [
				'msgctxt' => false,
				'msgid_plural' => false,
				'msgid' => substr($data, $originals[$i + 1], $originals[$i]),
			];
			if (str_contains($message['msgid'], "\004")) {
				[$message['msgctxt'], $message['msgid']] = explode("\004", $message['msgid'], 2);
			}
			if (str_contains($message['msgid'], "\0")) {
				[$message['msgid'], $message['msgid_plural']] = explode("\0", $message['msgid'], 2);
			}
			$msgstr = substr($data, $translations[$i + 1], $translations[$i]);
			// Plural forms are NUL-separated; a single form is still a list.
			$message['msgstr'] = $message['msgid_plural'] !== false && $msgstr !== '' ? explode("\0", $msgstr) : $msgstr;
			$messages[] = $message;
		}

		return $messages;
	}
}
