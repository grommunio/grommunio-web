<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

header("Content-Type: text/javascript; charset=utf-8");
define("EXPIRES_TIME_LO", "300");
define("EXPIRES_TIME_HI", "31536000");

// Pragma: cache doesn't really exist. But since session_start() automatically
// outputs a Pragma: no-cache, the only way to override that is to output something else
// in that header. So that's what we do here. It might as well have read 'Pragma: foo'.
header('Pragma: cache');

$translations = $Language->getTranslations();
if ($translations && array_key_exists("_etag", $translations)) {
	$etag = $translations["_etag"];
	header("Etag: {$etag}");
	if (isset($_GET['v']) && $_GET['v'] === $etag) {
		// The page puts this fingerprint in the URL, so the URL changes with the content
		header('Expires: ' . gmdate('D, d M Y H:i:s', time() + EXPIRES_TIME_HI) . ' GMT');
		header('Cache-Control: private, max-age=' . EXPIRES_TIME_HI . ', immutable');
	}
	else {
		header('Expires: ' . gmdate('D, d M Y H:i:s', time() + EXPIRES_TIME_LO) . ' GMT');
		header('Cache-Control: max-age=' . EXPIRES_TIME_LO . ',must-revalidate');
	}
	if (isset($_SERVER["HTTP_IF_NONE_MATCH"])) {
		$client_etags = array_map("trim", explode(",", $_SERVER["HTTP_IF_NONE_MATCH"]));
		if (in_array($etag, $client_etags, true) || in_array("*", $client_etags, true)) {
			http_response_code(304);

			exit;
		}
	}
}
else {
	/*
	 * No strings to hand out. Do not let this answer be stored: a client that keeps
	 * it shows an untranslated interface until it revalidates, even though the
	 * server may have recovered right after.
	 */
	header("Etag: 0");
	header('Cache-Control: no-store');
	header('Expires: 0');
}

// compress output
ob_start("ob_gzhandler");

?>
/**
 * Translations class
 * @constructor
 */
Translations = function(){
	this.translations = new Object();
	this.pluralFormFunc = new Object();

	this.setTranslations();
}

/**
 * Function which sets the translations from gettext in the this.translations.
 */
Translations.prototype.setTranslations = function()
{
	// BEGIN TRANSLATIONS
<?php
// One JSON object literal per domain: properly escaped and fast to parse.
$jsonFlags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE;
foreach ($translations as $domain => $messages) {
	if (str_starts_with($domain, '_')) {
		continue;
	}
	$catalog = Language::clientCatalog($messages);
	$jsonDomain = json_encode($domain, $jsonFlags);
	if ($catalog['pluralForms'] !== false) {
		?>
	this.setPluralFormFunc(<?php echo $jsonDomain; ?>, <?php echo json_encode($catalog['pluralForms'], $jsonFlags); ?>);
<?php
	}
	else {
		?>
	this.setPluralFormFunc(<?php echo $jsonDomain; ?>);
<?php
	} ?>
	this.translations[<?php echo $jsonDomain; ?>] = <?php echo json_encode((object) $catalog['messages'], $jsonFlags); ?>;
<?php
}
?>
}

/**
 * Function which sets the plural forms function in this.pluralFormFunc. This
 * function is used to get the correct translations from the available plural
 * forms by supplying the count. Each translations file (read: domain) can have
 * it's own plural function.
 * @param domain {string} The Domain the plural forms string belongs to
 * @param pluralForm {string} Optional The plural forms string from the translations file.
 */
Translations.prototype.setPluralFormFunc = function(domain, pluralForm)
{
	if(typeof(pluralForm) != 'undefined' && typeof(this.pluralFormFunc[domain]) == 'undefined') {
		// untaint data
		var plural_forms = pluralForm;
		var pf_re = new RegExp('^(\\s*nplurals\\s*=\\s*[0-9]+\\s*;\\s*plural\\s*=\\s*(?:\\s|[-\\?\\|&=!<>+*/%:;a-zA-Z0-9_\(\)])+)', 'm');
		if (pf_re.test(plural_forms)) {
			//ex english: "Plural-Forms: nplurals=2; plural=(n != 1);\n"
			//pf = "nplurals=2; plural=(n != 1);";
			//ex russian: nplurals=3; plural=(n%10==1 && n%100!=11 ? 0 : n%10>=2 && n%10< =4 && (n%100<10 or n%100>=20) ? 1 : 2)
			//pf = "nplurals=3; plural=(n%10==1 && n%100!=11 ? 0 : n%10>=2 && n%10<=4 && (n%100<10 || n%100>=20) ? 1 : 2)";

			var pf = pluralForm;
			if (! /;\s*$/.test(pf)) pf = pf.concat(';');
			/* We used to use eval, but it seems IE has issues with it.
			 * We now use "new Function", though it carries a slightly
			 * bigger performance hit.
			var code = 'function (n) { var plural; var nplurals; '+pf+' return { "nplural" : nplurals, "plural" : (plural === true ? 1 : plural ? plural : 0) }; };';
			pluralFormFunc = eval("("+code+")");
			*/
			var code = 'var plural; var nplurals; '+pf+' return { "nplural" : nplurals, "plural" : (plural === true ? 1 : plural ? plural : 0) };';
			this.pluralFormFunc[domain] = new Function("n", code);
		}
	}

	// default to english plural form
	if (typeof(this.pluralFormFunc[domain]) == 'undefined') {
		this.pluralFormFunc[domain] = function (n) {
			var p = (n != 1) ? 1 : 0;
			return { 'nplural' : 2, 'plural' : p };
			};
	} // else, plural_func already created
}

/**
 * The formats which replace the translated ones when the user wants ISO 8601
 * dates. Every translated format with a day and a month belongs here.
 */
Translations.prototype.isoFormats = {
	'D d-m': 'D Y-m-d',
	'D d-m G:i': 'D Y-m-d H:i',
	'D d-m-Y': 'D Y-m-d',
	'D, d-m-Y, {0}': 'D Y-m-d {0}',
	'F Y': 'Y-m',
	'M j': 'm-d',
	'd F Y': 'Y-m-d',
	'd F Y, H:i': 'Y-m-d H:i',
	'd-m-Y': 'Y-m-d',
	'd.m.Y G:i': 'Y-m-d H:i',
	'd-m-Y G:i': 'Y-m-d H:i',
	'd-m-Y {0}': 'Y-m-d {0}',
	'd/m/Y': 'Y-m-d',
	'd/m/y': 'Y-m-d',
	'd/m/y {0}': 'Y-m-d {0}',
	'j M {0}': 'Y-m-d {0}',
	'jS F': 'Y-m-d',
	'jS F Y': 'Y-m-d',
	'jS F Y {0}': 'Y-m-d {0}',
	'l d/m/Y': 'Y-m-d',
	'l d/m/Y G:i': 'Y-m-d H:i',
	'l d/m/Y {0}': 'Y-m-d {0}',
	'l jS F': 'l Y-m-d',
	'l jS F Y': 'l Y-m-d',
	'l jS F Y {0}': 'l Y-m-d {0}',
	'l jS M Y {0}': 'l Y-m-d {0}'
};

/**
 * True to use {@link #isoFormats}, set by the page before the client loads.
 */
Translations.prototype.isoDates = false;

/**
 * Get the translation.
 * @param domain {string} The Domain
 * @param msgctxt {string} The Context
 * @param msgid {string} The message
 * @param msgid_plural {string} The plural text
 * @param count {Number} The count
 * @return {string} The translation
 */
Translations.prototype.getTranslation = function(domain, msgctxt, msgid, msgid_plural, n)
{
		var translation, msgidcontext;
		if(typeof msgid == "undefined") return '';
		if(typeof domain != "string") domain = "grommunio_web";
		if(this.isoDates && typeof msgctxt != "string" && Object.prototype.hasOwnProperty.call(this.isoFormats, msgid)) {
			return this.isoFormats[msgid];
		}

		var plural = (typeof msgid_plural == "string");

		// Glue context to msgid
		if(typeof msgctxt == "string"){
			msgidcontext = msgctxt + "\004" + msgid;
		} else {
			msgidcontext = msgid;
		}

		// Make the translation fallback on the input string (English)
		var trans = [msgid, msgid_plural];

		// Find the translation
		if(typeof this.translations[domain] == "object"){
			if(typeof this.translations[domain][msgidcontext] != "undefined"){
				trans = this.translations[domain][msgidcontext];
			}
		}

		// Check if it is a string or an array first
		translation = (typeof trans == "string") ? trans : trans[0];
		if(plural && typeof this.pluralFormFunc[domain] == "function"){
			var index;
			// Get the plural index based on the Plural-Forms function.
			var obj = this.pluralFormFunc[domain](n);
			if(!obj.plural) obj.plural = 0;
			if(!obj.nplural) obj.nplural = 0;
			if(obj.nplural <= obj.plural) obj.plural = 0;
			index = obj.plural;

			if(trans[index])
				translation = trans[index];
		}

		// Encode the text to avoid xss attacks.
		return Ext.util.Format.htmlEncode(translation);
}
// Instantiate the Translations, effectively making it a singleton
var Translations = new Translations();

/**
 * Function which returns a translation from gettext.
 * @param string key english text
 * @param string domain optional gettext domain
 * @return string translated text
 */
function _(key, domain)
{
	return Translations.getTranslation(domain, undefined, key);
}

// ngettext, plural
/**
 * Gettext function.
 * @param msgid {string} The message
 * @param msgid_plural {string} The plural text
 * @param count {Number} The count
 * @return {string} The translation
 */
function ngettext(msgid, msgid_plural, count)
{
	var domain, msgctxt;
	return Translations.getTranslation(domain, msgctxt, msgid, msgid_plural, count);
}
// pgettext, context
/**
 * Gettext function.
 * @param msgctxt {string} The Context
 * @param msgid {string} The message
 * @return {string} The translation
 */
function pgettext(msgctxt, msgid)
{
	var domain, msgid_plural, count;
	return Translations.getTranslation(domain, msgctxt, msgid, msgid_plural, count);
}
// npgettext, plural and context
/**
 * Gettext function.
 * @param msgctxt {string} The Context
 * @param msgid {string} The message
 * @param msgid_plural {string} The plural text
 * @param count {Number} The count
 * @return {string} The translation
 */
function npgettext(msgctxt, msgid, msgid_plural, count)
{
	var domain;
	return Translations.getTranslation(domain, msgctxt, msgid, msgid_plural, count);
}
