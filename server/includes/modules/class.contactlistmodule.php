<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Contact Module.
 */
class ContactListModule extends ListModule {
	/**
	 * Constructor.
	 *
	 * @param int   $id   unique id
	 * @param array $data list of all actions
	 */
	public function __construct($id, $data) {
		parent::__construct($id, $data);

		$this->properties = $GLOBALS["properties"]->getContactListProperties();

		$this->start = 0;
	}

	/**
	 * Adds the attachment number of the contact photo to the contacts that have one,
	 * when the business cards ask for it: it costs opening each of those contacts.
	 *
	 * @param mixed $store  MAPI message store of the listed folder
	 * @param array $data   the list data with its items
	 * @param array $action the action data sent by the client
	 *
	 * @return array the list data
	 */
	#[Override]
	protected function addListItemData($store, $data, $action = []) {
		if (empty($action['contact_photos']) || empty($data['item']) || !is_array($data['item'])) {
			return $data;
		}
		foreach ($data['item'] as &$item) {
			if (empty($item['props']['has_picture']) || empty($item['entryid'])) {
				continue;
			}
			try {
				// The table lives only as long as its message, so keep that referenced.
				$message = mapi_msgstore_openentry($store, hex2bin((string) $item['entryid']));
				$table = mapi_message_getattachmenttable($message);
				foreach (mapi_table_queryallrows($table, [PR_ATTACH_NUM, PR_ATTACHMENT_CONTACTPHOTO]) as $row) {
					if (!empty($row[PR_ATTACHMENT_CONTACTPHOTO])) {
						$item['props']['contact_photo_attach_num'] = $row[PR_ATTACH_NUM];
						break;
					}
				}
			}
			catch (MAPIException $e) {
				$e->setHandled();
			}
		}
		unset($item);

		return $data;
	}

	/**
	 * Creates the notifiers for this module,
	 * and register them to the Bus.
	 */
	public function createNotifiers() {
		$entryid = $this->getEntryID();
		$GLOBALS["bus"]->registerNotifier('contactlistnotifier', $entryid);
	}

	/**
	 * Executes all the actions in the $data variable.
	 */
	#[Override]
	public function execute() {
		foreach ($this->data as $actionType => $action) {
			if (isset($actionType)) {
				try {
					$store = $this->getActionStore($action);
					$entryid = $this->getActionSingleEntryID($action);
					if ($store === false || is_array($store)) {
						$this->sendFeedback(false);

						continue;
					}

					switch ($actionType) {
						case "list":
						case "updatelist":
							$this->getDelegateFolderInfo($store);
							$this->messageList($store, $entryid, $action, $actionType);
							break;

						case "search":
							// @FIXME add handling for private items
							$this->search($store, $entryid, $action, $actionType);
							break;

						case "updatesearch":
							$this->updatesearch($store, $entryid, $action);
							break;

						case "stopsearch":
							$this->stopSearch($store, $entryid, $action);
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
}
