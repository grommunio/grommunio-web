<?php

/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

class Pluginparentnotification extends Plugin {
	public function init() {
		$this->registerHook('server.core.settings.init.before');
	}

	public function execute($eventID, &$data) {
		if ($eventID !== 'server.core.settings.init.before') {
			return;
		}

		$data['settingsObj']->addSysAdminDefaults([
			'grommunio' => [
				'v1' => [
					'plugins' => [
						'parentnotification' => [
							'enable' => PLUGIN_PARENTNOTIFICATION_USER_DEFAULT_ENABLE,
							'path' => PLUGIN_PARENTNOTIFICATION_PATH,
							'categories' => PLUGIN_PARENTNOTIFICATION_CATEGORIES,
						],
					],
				],
			],
		]);
	}
}
