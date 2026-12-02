<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * FreeBusyModule Module.
 */
class FreeBusyModule extends Module {
	#[Override]
	protected function getExecutionLockName() {
		return null;
	}

	public function __construct($id, $data) {
		parent::__construct($id, $data);
	}

	#[Override]
	public function execute() {
		foreach ($this->data as $actionType => $selUser) {
			if (isset($actionType)) {
				try {
					switch ($actionType) {
						case 'list':
							$this->addUserData($selUser);
							break;

						default:
							$this->handleUnknownActionType($actionType);
					}
				}
				catch (MAPIException $e) {
					$this->processException($e, $actionType);
				}
			}
		}
	}

	/**
	 * This function will get user info from address book and add freebusy data of the user to
	 * response.
	 *
	 * @param array $selUser User that should be resolved
	 */
	public function addUserData($selUser) {
		$data = [
			'users' => [],
		];

		foreach ($selUser['users'] as $fbUser) {
			// Copy the identifier of the user.
			$user = [
				'userid' => $fbUser['userid'],
				'entryid' => $fbUser['entryid'],
			];

			// Obtain the Freebusy data for this user
			$busyArray = $this->getFreeBusyInfo($fbUser['entryid'], $selUser['start'], $selUser['end']);
			$user['items'] = $busyArray;
			$data['users'][] = $user;
		}

		$this->addActionData('list', $data);
		$GLOBALS['bus']->addData($this->getResponseData());
	}

	/**
	 * This function will get freebusy data for user based on the timeframe passed in arguments.
	 *
	 * @param string $entryID Entryid of the user for which we need to get freebusy data
	 * @param int    $start   start offset for freebusy publish range
	 * @param int    $end     end offset for freebusy publish range
	 *
	 * @return array freebusy blocks for passed publish range
	 */
	public function getFreeBusyInfo($entryID, $start, $end) {
		$result = [];

		try {
			$fbdata = mapi_getuserfreebusy($GLOBALS['mapisession']->getSession(), hex2bin($entryID), $start, $end);

			foreach ($fbdata['fbevents'] as $event) {
				$result[] = [
					'start' => $event['start'],
					'end' => $event['end'],
					'status' => $event['busystatus'],
					'subject' => $event['subject'] ?? '',
				];
			}
		}
		catch (Exception $e) {
			error_log(sprintf("getFreeBusyInfo exception: %s (0x%08X)", $e->getMessage(), $e->getCode()));
			// -1 is the client's status for an absent answer. fbNoData cannot
			// say it here, because it shares its value with fbWorkingElsewhere.
			$result[] = [
				'start' => $start,
				'end' => $end,
				'status' => -1,
			];
		}

		return $result;
	}
}
