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
	 * getTranslationsFromFile.
	 *
	 * This file reads the translations from the binary .mo file and returns
	 * them in an array containing the original and the translation variant.
	 * The .mo file format is described on the following URL.
	 * http://www.gnu.org/software/gettext/manual/gettext.html#MO-Files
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
	 * @param $filename string Name of the .mo file.
	 *
	 * @return array|bool false when file is missing otherwise array with
	 *                    translations
	 */
	public function getTranslationsFromFile($filename) {
		if (!is_file($filename)) {
			return false;
		}

		$fp = fopen($filename, 'r');
		if (!$fp) {
			return false;
		}

		// Get number of strings in .mo file
		fseek($fp, 8, SEEK_SET);
		$num_of_str = unpack('Lnum', fread($fp, 4));
		$num_of_str = $num_of_str['num'];

		// Get offset to table with original strings
		fseek($fp, 12, SEEK_SET);
		$offset_orig_tbl = unpack('Loffset', fread($fp, 4));
		$offset_orig_tbl = $offset_orig_tbl['offset'];

		// Get offset to table with translation strings
		fseek($fp, 16, SEEK_SET);
		$offset_transl_tbl = unpack('Loffset', fread($fp, 4));
		$offset_transl_tbl = $offset_transl_tbl['offset'];

		// The following arrays will contain the length and offset of the strings
		$data_orig_strs = [];
		$data_transl_strs = [];

		/*
		 * Get the length and offset to the original strings by using the table
		 * with original strings
		 */
		// Set pointer to start of orig string table
		fseek($fp, $offset_orig_tbl, SEEK_SET);
		for ($i = 0; $i < $num_of_str; ++$i) {
			// Length 4 bytes followed by offset 4 bytes
			$length = unpack('Llen', fread($fp, 4));
			$offset = unpack('Loffset', fread($fp, 4));
			$data_orig_strs[$i] = ['length' => $length['len'], 'offset' => $offset['offset']];
		}

		/*
		 * Get the length and offset to the translation strings by using the table
		 * with translation strings
		 */
		// Set pointer to start of translations string table
		fseek($fp, $offset_transl_tbl, SEEK_SET);
		for ($i = 0; $i < $num_of_str; ++$i) {
			// Length 4 bytes followed by offset 4 bytes
			$length = unpack('Llen', fread($fp, 4));
			$offset = unpack('Loffset', fread($fp, 4));
			$data_transl_strs[$i] = ['length' => $length['len'], 'offset' => $offset['offset']];
		}

		// This array will contain the actual original and translation strings
		$translation_data = [];

		// Get the original strings using the length and offset
		for ($i = 0, $len = count($data_orig_strs); $i < $len; ++$i) {
			$translation_data[$i] = [];

			// Set pointer to the offset of the string
			fseek($fp, $data_orig_strs[$i]['offset'], SEEK_SET);

			// Set default values for context and plural forms
			$translation_data[$i]['msgctxt'] = false;
			$translation_data[$i]['msgid_plural'] = false;

			if ($data_orig_strs[$i]['length'] > 0) {	// fread does not accept length=0
				$length = $data_orig_strs[$i]['length'];
				$orig_str = unpack('a' . $length . 'str', fread($fp, $length));
				$translation_data[$i]['msgid'] = $orig_str['str'];	// unpack converts to array :S

				// Find context in the original string
				if (str_contains((string) $translation_data[$i]['msgid'], "\004")) {
					$contextSplit = explode("\004", (string) $translation_data[$i]['msgid']);
					$translation_data[$i]['msgctxt'] = $contextSplit[0];
					$translation_data[$i]['msgid'] = $contextSplit[1];
				}
				// Find plural forms in the original string
				if (str_contains((string) $translation_data[$i]['msgid'], "\0")) {
					$original = explode("\0", (string) $translation_data[$i]['msgid']);
					$translation_data[$i]['msgid'] = $original[0];
					$translation_data[$i]['msgid_plural'] = $original[1];
				}
			}
			else {
				$translation_data[$i]['msgid'] = '';
			}
		}

		// Get the translation strings using the length and offset
		for ($i = 0, $len = count($data_transl_strs); $i < $len; ++$i) {
			// Set pointer to the offset of the string
			fseek($fp, $data_transl_strs[$i]['offset'], SEEK_SET);
			if ($data_transl_strs[$i]['length'] > 0) {	// fread does not accept length=0
				$length = $data_transl_strs[$i]['length'];
				$trans_str = unpack('a' . $length . 'str', fread($fp, $length));
				$translation_data[$i]['msgstr'] = $trans_str['str'];	// unpack converts to array :S

				// If there are plural forms in the source string,
				// then the translated string must contain plural
				// forms as well.  We cannot depend on a \0 being
				// present at all times, because languages that
				// have only one plural form won't have this
				// (e.g. Japanese)
				if ($translation_data[$i]['msgid_plural'] !== false) {
					$translation_data[$i]['msgstr'] = explode("\0", (string) $translation_data[$i]['msgstr']);
				}
			}
			else {
				$translation_data[$i]['msgstr'] = '';
			}
		}

		return $translation_data;
	}
}
