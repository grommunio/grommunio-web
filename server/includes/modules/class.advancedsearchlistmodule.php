<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

class AdvancedSearchListModule extends ListModule {
	/**
	 * Constructor.
	 *
	 * @param int   $id   unique id
	 * @param array $data list of all actions
	 */
	public function __construct($id, $data) {
		parent::__construct($id, $data);
		// TODO: create a new method in Properties class that will return only the properties we
		// need for search list (and perhaps for preview???)
		$this->properties = $GLOBALS["properties"]->getMailListProperties();
		$this->properties = array_merge($this->properties, $GLOBALS["properties"]->getAppointmentListProperties());
		$this->properties = array_merge($this->properties, $GLOBALS["properties"]->getContactListProperties());
		$this->properties = array_merge($this->properties, $GLOBALS["properties"]->getStickyNoteListProperties());
		$this->properties = array_merge($this->properties, $GLOBALS["properties"]->getTaskListProperties());
		// Note: no html_body here. Table rows are truncated by the server
		// (gromox caps table cells), and a truncated html_body from the row
		// would survive the open merge and poison the preview pane whenever
		// the opened item returns no html_body (e.g. plaintext mails).
		$this->properties = array_merge($this->properties, [
			'body' => PR_BODY,
			'startdate' => "PT_SYSTIME:PSETID_Appointment:" . PidLidAppointmentStartWhole,
			'duedate' => "PT_SYSTIME:PSETID_Appointment:" . PidLidAppointmentEndWhole,
			'creation_time' => PR_CREATION_TIME,
			"task_duedate" => "PT_SYSTIME:PSETID_Task:" . PidLidTaskDueDate,
		]);
		$this->properties = getPropIdsFromStrings($GLOBALS["mapisession"]->getDefaultMessageStore(), $this->properties);
		$this->sort = [
			PR_MESSAGE_DELIVERY_TIME => TABLE_SORT_DESCEND,
		];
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
							$this->search($store, $entryid, $action, $actionType);
							break;

						case "updatesearch":
							$this->updatesearch($store, $entryid, $action);
							break;

						case "stopsearch":
							$this->stopSearch($store, $entryid, $action);
							break;

						case "delete_searchfolder":
							$this->deleteSearchFolder($store, $entryid, $action);
							break;
					}
				}
				catch (MAPIException|SearchException $e) {
					if ($actionType === 'search' || $actionType === 'updatesearch') {
						$this->sendSearchFailure($e, $action, $actionType);
					}
					elseif ($actionType === 'stopsearch') {
						$e->setHandled();
						$this->sendFeedback(true);
					}
					else {
						$this->processException($e, $actionType);
					}
				}
			}
		}
	}

	/**
	 * Ends a failed search on the client with a message in the result list.
	 *
	 * @param MAPIException|SearchException $e          the error
	 * @param array                         $action     the action data, sent by the client
	 * @param string                        $actionType "search" or "updatesearch"
	 */
	private function sendSearchFailure($e, $action, $actionType) {
		error_log(sprintf("Search failed (%s): %s (0x%08X) at %s:%d", $actionType, $e->getMessage(), $e->getCode(), $e->getFile(), $e->getLine()));
		$e->setHandled();

		$data = [
			'item' => [],
			'search_meta' => [
				'search_store_entryid' => $action['store_entryid'] ?? null,
				'searchstate' => 0,
				'results' => 0,
				'error' => $e instanceof SearchException ? $e->getDisplayMessage() : _("The search failed, no items could be found."),
			],
		];
		if ($actionType === 'updatesearch') {
			$data['search_meta']['searchfolder_entryid'] = $action['search_folder_entryid'] ?? null;
		}
		else {
			$data['page'] = ['start' => 0, 'rowcount' => 0, 'totalrowcount' => 0];
		}

		$this->addActionData($actionType, $data);
		$GLOBALS["bus"]->addData($this->getResponseData());
	}

	/**
	 * Function which retrieves a list of messages in a folder.
	 *
	 * @param false|resource $store      MAPI message store, or false when unavailable
	 * @param false|string   $entryid    entryid of the folder, or false when unavailable
	 * @param array          $action     the action data, sent by the client
	 * @param string         $actionType the action type, sent by the client
	 */
	#[Override]
	public function messageList($store, $entryid, $action, $actionType) {
		$this->searchFolderList = false; // Set to indicate this is not the search result, but a normal folder content
		$data = [];

		if ($store !== false && $entryid !== false) {
			// Restriction
			$this->parseRestriction($action);

			// Sort
			$this->parseSortOrder($action, null, true);

			$limit = $action['restriction']['limit'] ?? 1000;

			$isSearchFolder = isset($action['search_folder_entryid']);
			$entryid = $isSearchFolder ? hex2bin((string) $action['search_folder_entryid']) : $entryid;

			if ($actionType == 'search') {
				$rows = [[PR_ENTRYID => $entryid]];
				if (isset($action['subfolders']) && $action['subfolders']) {
					$inboxEntryId = null;

					try {
						$folder = mapi_msgstore_openentry($store, $entryid);
					}
					catch (Exception) {
						// Probably trying to open a store without having appropriate permissions.
						// Try to open the inbox instead.
						$folder = mapi_msgstore_getreceivefolder($store);
						$props = mapi_getprops($folder, [PR_ENTRYID]);
						$inboxEntryId = $props[PR_ENTRYID];
					}
					if (!is_null($folder)) {
						$flags = MAPI_DEFERRED_ERRORS;
						$eidObj = $GLOBALS["entryid"]->createMsgStoreEntryIdObj(hex2bin((string) $action['store_entryid']));
						if (isset($eidObj['MailboxDN'])) {
							$sharedUserSetting = $GLOBALS["settings"]->get(
								"grommunio/v1/contexts/hierarchy/shared_stores/" . bin2hex(strtolower((string) $eidObj['MailboxDN']))
							);
							if (isset($sharedUserSetting['all']) ||
							   (isset($sharedUserSetting['inbox']['show_subfolders']) && $sharedUserSetting['inbox']['show_subfolders'])) {
								$flags |= CONVENIENT_DEPTH;
							}
						}
						$htable = mapi_folder_gethierarchytable($folder, $flags);
						// the hierarchy table lists the subfolders only
						$rows = [[PR_ENTRYID => $inboxEntryId ?? $entryid], ...mapi_table_queryallrows($htable, [PR_ENTRYID])];
					}
				}
				$data['item'] = [];
				foreach ($rows as $row) {
					$items = $GLOBALS["operations"]->getTable($store, $row[PR_ENTRYID], $this->properties, $this->sort, $this->start, $limit, $this->restriction);
					$data['item'] = array_merge($data['item'], $items['item']);
					if (count($data['item']) >= $limit) {
						break;
					}
				}
				$data['page'] = [];
				$data['page']['start'] = 0;
				$data['page']['rowcount'] = 0;
				$data['page']['totalrowcount'] = count($data['item']);
				$data['search_meta'] = [];
				$data['search_meta']['searchfolder_entryid'] = null;
				$data['search_meta']['search_store_entryid'] = $action['store_entryid'];
				$data['search_meta']['searchstate'] = null;
				$data['search_meta']['results'] = count($data['item']);
				$data['folder'] = [];
				$data['folder']['content_count'] = count($data['item']);
				$data['folder']['content_unread'] = 0;
			}
			else {
				// Get the table and merge the arrays
				$data = $GLOBALS["operations"]->getTable($store, $entryid, $this->properties, $this->sort, $this->start, $limit, $this->restriction);
			}

			// If the request come from search folder then no need to send folder information
			if (!$isSearchFolder && !isset($data['folder'])) {
				// Open the folder.
				$folder = mapi_msgstore_openentry($store, $entryid);
				$data["folder"] = [];

				// Obtain some statistics from the folder contents
				$contentcount = mapi_getprops($folder, [PR_CONTENT_COUNT, PR_CONTENT_UNREAD]);
				if (isset($contentcount[PR_CONTENT_COUNT])) {
					$data["folder"]["content_count"] = $contentcount[PR_CONTENT_COUNT];
				}

				if (isset($contentcount[PR_CONTENT_UNREAD])) {
					$data["folder"]["content_unread"] = $contentcount[PR_CONTENT_UNREAD];
				}
			}

			$data = $this->filterPrivateItems($data);

			// Allowing to hook in just before the data sent away to be sent to the client
			$GLOBALS['PluginManager']->triggerHook('server.module.listmodule.list.after', [
				'moduleObject' => &$this,
				'store' => $store,
				'entryid' => $entryid,
				'action' => $action,
				'data' => &$data,
			]);

			// unset will remove the value but will not regenerate array keys, so we need to
			// do it here
			$data["item"] = array_values($data["item"]);
			$this->addActionData($actionType, $data);
			$GLOBALS["bus"]->addData($this->getResponseData());
		}
	}

	/**
	 *	Function will set search restrictions on search folder and start search process
	 *	and it will also parse visible columns and sorting data when sending results to client.
	 *
	 * @param resource     $store      MAPI message store
	 * @param false|string $entryid    entryid of the folder scope, or false when absent
	 * @param array        $action     the action data, sent by the client
	 * @param string       $actionType the action type, sent by the client
	 */
	#[Override]
	public function search($store, $entryid, $action, $actionType) {
		if (!($action["use_searchfolder"] ?? false)) {
			// store doesn't support search folders, restrict the folder contents instead
			parent::messageList($store, $entryid, $action, "list");

			return;
		}
		if (!is_string($entryid) || $entryid === '') {
			$this->sendFeedback(false);

			return;
		}
		$store_props = mapi_getprops($store, [PR_MDB_PROVIDER]);
		if ($store_props[PR_MDB_PROVIDER] == ZARAFA_STORE_PUBLIC_GUID) {
			// public stores cannot host a search folder
			$this->messageList($store, $entryid, $action, "search");

			return;
		}
		$todoListEntryId = TodoList::getEntryId();
		if ($todoListEntryId !== false && $GLOBALS['entryid']->compareEntryIds(bin2hex($entryid), bin2hex($todoListEntryId))) {
			parent::messageList($store, $entryid, $action, "search");

			return;
		}
		if ($store_props[PR_MDB_PROVIDER] == ZARAFA_STORE_DELEGATE_GUID) {
			// without permission to create a search folder, restrict the folder contents
			$open = isset($action['search_folder_entryid']) && empty($action['forceCreateSearchFolder']);
			if ($open) {
				$this->sessionData['searchFolderEntryId'] = $action['search_folder_entryid'];
			}
			if ($this->createSearchFolder($store, $open) === false) {
				$this->messageList($store, $entryid, $action, "search");

				return true;
			}
			$action['search_folder_entryid'] = $this->sessionData['searchFolderEntryId'];
			unset($action['forceCreateSearchFolder']);
		}

		return parent::search($store, $entryid, $action, $actionType);
	}
}
