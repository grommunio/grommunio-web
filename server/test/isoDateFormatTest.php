<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "ISO date format checks skipped without node\n";

	return;
}

$script = <<<'JS'
	const assert = require('node:assert/strict');
	const vm = require('node:vm');
	const fs = require('node:fs');
	const path = require('node:path');
	const root = process.argv[1];

	const template = fs.readFileSync(root + '/server/includes/translations.js.php', 'utf8');
	const Ext = { isDefined: value => value !== undefined, util: { Format: { htmlEncode: text => text } } };
	const context = vm.createContext({ Ext });
	vm.runInContext('function Translations() {}\n' + template.slice(template.indexOf('Translations.prototype.setPluralFormFunc'), template.indexOf('// Instantiate')) +
		'\nTranslations = new Translations();\n' + template.slice(template.indexOf('function _(')), context);
	const { Translations, _ } = context;
	Translations.translations = { grommunio_web: { 'd/m/Y': 'd.m.Y', 'Yes': 'Ja' } };

	assert.equal(_('d/m/Y'), 'd.m.Y', 'the format of the language');
	Translations.isoDates = true;
	assert.equal(_('d/m/Y'), 'Y-m-d', 'the ISO format');
	assert.equal(_('d F Y', 'plugin_mdm'), 'Y-m-d', 'the ISO format in a plugin');
	assert.equal(_('Yes'), 'Ja', 'other texts');

	// No translated format with a day and a month may be missing. Labels of days in the month view are not dates.
	const labels = ['F j'];
	const files = ['client/grommunio', 'client/extjs-mod', 'plugins'].flatMap(dir => fs.readdirSync(path.join(root, dir), { recursive: true })
		.filter(file => file.endsWith('.js') && !/external|vendor|node_modules/.test(file)).map(file => path.join(root, dir, file)));
	const missing = new Set();
	for (const file of files) {
		for (const [, , text] of fs.readFileSync(file, 'utf8').matchAll(/\b_\((["'])(.*?)\1/g)) {
			const format = text.replace('{0}', '').trim();
			if (/^([lDdjmnMFYyGHi]|S)(S?[ ,./:-]+([lDdjmnMFYyGHi]S?)+)*[ ,]*$/.test(format) && /[dj]/.test(format) && /[mnMF]/.test(format) &&
				!(text in Translations.isoFormats) && !labels.includes(text)) {
				missing.add(text);
			}
		}
	}
	assert.deepEqual([...missing], [], 'formats without an ISO counterpart');

	const util = fs.readFileSync(root + '/client/grommunio/core/Util.js', 'utf8');
	const start = util.indexOf('getDateByLanguageFormat: function');
	vm.runInContext('Util = {' + util.slice(start, util.indexOf('return dateArray;', start)) + 'return dateArray; } };', context);
	const year = String(new Date().getFullYear());
	const typed = {
		'2026-11-07': '07.11.2026', '20261107': '07.11.2026', '26-11-7': '7.11.2026', '2026/11/07': '07.11.2026',
		'11-07': '07.11.' + year, '7.11.2026': '7.11.2026',
	};
	for (const [text, expected] of Object.entries(typed)) {
		assert.equal(context.Util.getDateByLanguageFormat(text, 'de_DE', 'Y-m-d').join('.'), expected, 'typed ' + text);
	}
	assert.equal(context.Util.getDateByLanguageFormat('07.11.2026', 'de_DE', 'd.m.Y').join('.'), '07.11.2026', 'typed in the format of the language');
	JS;

exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg(dirname(__DIR__, 2)) . ' 2>&1', $out, $rc);
if ($rc !== 0) {
	throw new RuntimeException("ISO date format:\n" . implode("\n", $out));
}

echo "ISO date format checks passed\n";
