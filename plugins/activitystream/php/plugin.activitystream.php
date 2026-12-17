<?php

/*
 * SPDX-FileCopyrightText: Copyright 2026 WISE Group
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Activity Stream; ActivityStreamModule does the work.
 */
class Pluginactivitystream extends Plugin {
	public function init() {
		$this->registerHook('server.core.settings.init.before');
	}

	/**
	 * @param string $eventID the id of the triggered hook
	 * @param mixed  $data    object(s) related to the hook
	 */
	public function execute($eventID, &$data) {
		if ($eventID === 'server.core.settings.init.before') {
			$data['settingsObj']->addSysAdminDefaults([
				'grommunio' => [
					'v1' => [
						'plugins' => [
							'activitystream' => [
								'enable' => PLUGIN_ACTIVITYSTREAM_USER_DEFAULT_ENABLE,
							],
						],
					],
				],
			]);
		}
	}
}
