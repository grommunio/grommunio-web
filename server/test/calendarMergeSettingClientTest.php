<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

$node = trim((string) shell_exec('command -v node 2>/dev/null'));
if ($node === '') {
	echo "Calendar merge setting client checks skipped without node\n";

	return;
}

$file = dirname(__DIR__, 2) . '/client/grommunio/calendar/CalendarContextModel.js';
$script = <<<'JS'
	const assert = require('node:assert/strict');
	const vm = require('node:vm');
	let id = 0;
	let methods;
	const Ext = {
		namespace() {},
		extend: (base, overrides) => { methods = overrides; return function() {}; },
		isDefined: value => value !== undefined,
		id: () => 'new-' + ++id,
		unique: list => [...new Set(list)],
		each: (list, fn, scope) => list.forEach(item => fn.call(scope, item)),
		iterate: (map, fn, scope) => Object.keys(map).forEach(key => fn.call(scope, key, map[key])),
	};
	vm.runInNewContext(require('node:fs').readFileSync(process.argv[1], 'utf8'), {
		Ext,
		Grommunio: { calendar: {}, core: { MultiFolderContextModel: {} } },
	});

	// groups as strings, the active calendar in upper case and the active group marked
	function run(groups, merge, applied) {
		const model = { default_merge_state: merge, merge_applied: applied, groupings: {}, saved: 0, saveState() { this.saved++; } };
		groups.forEach((group, i) => {
			const active = group.replace('*', '').split('').find(c => c !== c.toLowerCase());
			model.groupings['g' + i] = { folders: group.replace('*', '').toLowerCase().split(''), active: active.toLowerCase() };
			if (group.endsWith('*')) {
				model.active_group = 'g' + i;
			}
		});
		methods.applyMergeSetting.call(model);
		const result = Object.keys(model.groupings).map(key => {
			const { folders, active } = model.groupings[key];
			return folders.map(f => f === active ? f.toUpperCase() : f).join('') + (key === model.active_group ? '*' : '');
		});
		assert.equal(model.merge_applied, merge);
		return result.join(' ') + ' saved=' + model.saved;
	}

	assert.equal(run(['A', 'B*', 'C'], true, false), 'aBc* saved=1', 'switched to overlay');
	assert.equal(run(['aBc*'], false, true), 'A B* C saved=1', 'switched to side-by-side');
	assert.equal(run(['A', 'B*'], true, undefined), 'aB* saved=1', 'overlay with an older state');
	assert.equal(run(['aB', 'C*'], false, undefined), 'aB C* saved=1', 'side-by-side with an older state');
	assert.equal(run(['aB', 'C*'], true, true), 'aB C* saved=0', 'split by hand');
	assert.equal(run(['A*'], true, false), 'A* saved=1', 'one calendar');
	JS;

exec(escapeshellarg($node) . ' -e ' . escapeshellarg($script) . ' ' . escapeshellarg($file) . ' 2>&1', $out, $rc);
if ($rc !== 0) {
	throw new RuntimeException("Calendar merge setting:\n" . implode("\n", $out));
}

echo "Calendar merge setting client checks passed\n";
