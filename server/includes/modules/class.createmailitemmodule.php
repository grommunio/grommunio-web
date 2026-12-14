<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

require_once __DIR__ . '/../hexutil.php';

/**
 * Create Mail ItemModule
 * Module which opens, creates, saves and deletes an item. It
 * extends the Module class.
 */
class CreateMailItemModule extends ItemModule {
	/**
	 * Constructor.
	 *
	 * @param int   $id   unique id
	 * @param array $data list of all actions
	 */
	public function __construct($id, $data) {
		parent::__construct($id, $data);

		$this->properties = $GLOBALS['properties']->getMailProperties();
		$useHtmlPreview = $GLOBALS['settings']->get('grommunio/v1/contexts/mail/use_html_email_preview', USE_HTML_EMAIL_PREVIEW);
		$this->plaintext = !$useHtmlPreview;
	}

	/**
	 * Function which saves and/or sends an item.
	 *
	 * @param false|resource $store         MAPI message store, or false when unavailable
	 * @param false|string   $parententryid parent entry ID of the message
	 * @param false|string   $entryid       entry ID of the message
	 * @param array          $action        the action data, sent by the client
	 */
	#[Override]
	public function save($store, $parententryid, $entryid, $action, $actionType = 'save') {
		$messageProps = [];

		$store = $this->resolveStore($store);
		if ($store === false) {
			return;
		}

		$parententryid = $this->resolveParentEntryId($store, $parententryid, $action);

		$attachments = !empty($action['attachments']) ? $action['attachments'] : [];
		$recipients = !empty($action['recipients']) ? $action['recipients'] : [];

		$result = $this->applyMessageFlags($store, $entryid, $action, $messageProps);
		$send = $this->shouldSendMessage($action);
		$saveChanges = $this->shouldPersistMessage($send, $action, $attachments, $recipients);

		if ($saveChanges) {
			if ($send) {
				$this->restoreSendAsPropsFromDraft($store, $entryid, $action);
			}

			$copyContext = $this->createCopyContext($store, $action, $send);
			$store = $copyContext['store'];
			$copyFromMessage = $copyContext['copyFromMessage'];
			$copyAttachments = $copyContext['copyAttachments'];
			$copyInlineAttachmentsOnly = $copyContext['copyInlineAttachmentsOnly'];
			$this->threadingSource = $copyContext['threadingSource'];

			if ($send) {
				$sendOutcome = $this->handleSend($store, $entryid, $parententryid, $action, $recipients, $messageProps, $copyFromMessage, $copyAttachments, $copyInlineAttachmentsOnly);
				if ($sendOutcome['aborted']) {
					return;
				}
				$result = $sendOutcome['result'];
			}
			else {
				$draftOutcome = $this->handleDraftSave($store, $entryid, $parententryid, $action, $messageProps, $copyFromMessage, $copyAttachments, $copyInlineAttachmentsOnly);
				if ($draftOutcome['aborted']) {
					return;
				}
				$result = $draftOutcome['result'];
			}
		}

		if ($result === false && isset($action['message_action']['soft_delete'])) {
			$result = true;
		}

		if ($result && !$send && isset($messageProps[PR_PARENT_ENTRYID])) {
			$GLOBALS['bus']->notify(bin2hex($messageProps[PR_PARENT_ENTRYID]), TABLE_SAVE, $messageProps);
		}

		if ($send) {
			$this->addActionData('update', ['item' => Conversion::mapMAPI2XML($this->properties, $messageProps)]);
		}

		$this->sendFeedback($result ? true : false, [], true);
	}

	/**
	 * Resolve the message store that should be used for the save operation.
	 *
	 * @param false|resource $store MAPI message store, or false when unavailable
	 *
	 * @return false|resource resolved MAPI message store, or false when unavailable
	 */
	private function resolveStore($store) {
		if ($store !== false) {
			return $store;
		}

		return $GLOBALS['mapisession']->getDefaultMessageStore();
	}

	/**
	 * Resolve parent entry id based on provided data or defaults.
	 *
	 * @param resource     $store         MAPI message store
	 * @param false|string $parententryid parent entry ID, or false when unspecified
	 *
	 * @return false|string resolved parent entry ID, or false when unavailable
	 */
	private function resolveParentEntryId($store, $parententryid, array $action) {
		if ($parententryid) {
			return $parententryid;
		}

		$messageClass = $action['props']['message_class'] ?? '';

		return $this->getDefaultFolderEntryID($store, $messageClass);
	}

	/**
	 * Apply message flag updates if requested by the client.
	 *
	 * @param mixed $store
	 * @param mixed $entryid
	 *
	 * @return bool
	 */
	private function applyMessageFlags($store, $entryid, array &$action, array &$messageProps) {
		if (!isset($action['props']['message_flags']) || !$entryid) {
			return false;
		}

		$msgAction = $action['message_action'] ?? false;
		$result = $GLOBALS['operations']->setMessageFlag($store, $entryid, $action['props']['message_flags'], $msgAction, $messageProps);

		unset($action['props']['message_flags']);

		return (bool) $result;
	}

	/**
	 * Determine whether the current action requests sending the message.
	 *
	 * @return bool
	 */
	private function shouldSendMessage(array $action) {
		return isset($action['message_action']['send']) ? (bool) $action['message_action']['send'] : false;
	}

	/**
	 * Decide if the message requires saving based on provided data.
	 *
	 * @param bool $send
	 *
	 * @return bool
	 */
	private function shouldPersistMessage($send, array $action, array $attachments, array $recipients) {
		return $send || !empty($action['props']) || $this->hasAttachmentChanges($attachments) || !empty($recipients);
	}

	/**
	 * Check if attachment updates are pending in the attachment state.
	 *
	 * @return bool
	 */
	private function hasAttachmentChanges(array $attachments) {
		if (!isset($attachments['dialog_attachments'])) {
			return false;
		}

		$attachmentState = new AttachmentState();
		$attachmentState->open();
		$hasChanges = $attachmentState->isChangesPending($attachments['dialog_attachments']);
		$attachmentState->close();

		return $hasChanges;
	}

	/**
	 * Restore the SendAs / on-behalf identity from a previously saved draft.
	 *
	 * The client only transmits properties which changed since the last save,
	 * so a send request following an intermediate (auto)save may no longer
	 * carry the sent_representing_* properties even though the draft was
	 * composed under another identity. Without them both the store selection
	 * in createCopyContext() and the representing-sender handling in
	 * submitMessage() would silently fall back to the logged-in user's own
	 * address. Read the identity back from the stored draft and treat it as
	 * if the client had supplied it.
	 *
	 * @param resource     $store   store containing the draft
	 * @param false|string $entryid entryid of the draft, false for an unsaved message
	 */
	private function restoreSendAsPropsFromDraft($store, $entryid, array &$action) {
		if (!$entryid) {
			return;
		}

		// The presence of any sent_representing_* key expresses client intent,
		// even with an empty value: the client transmits empty strings when the
		// user explicitly removes the From identity, and restoring the draft's
		// identity in that case would send under the address the user just
		// removed. Only a request which does not mention the identity at all
		// (unchanged since the last save) may fall back to the stored draft.
		foreach (['sent_representing_name', 'sent_representing_email_address',
			'sent_representing_address_type', 'sent_representing_entryid',
			'sent_representing_search_key', 'sent_representing_smtp_address'] as $propName) {
			if (array_key_exists($propName, $action['props'] ?? [])) {
				return;
			}
		}

		try {
			$draft = mapi_msgstore_openentry($store, $entryid);
			$draftProps = mapi_getprops($draft, [
				PR_SENT_REPRESENTING_NAME,
				PR_SENT_REPRESENTING_EMAIL_ADDRESS,
				PR_SENT_REPRESENTING_ADDRTYPE,
				PR_SENT_REPRESENTING_ENTRYID,
				PR_SENT_REPRESENTING_SEARCH_KEY,
				PR_SENT_REPRESENTING_SMTP_ADDRESS,
			]);
		}
		catch (MAPIException $e) {
			$e->setHandled();

			return;
		}

		$smtpAddress = (string) ($draftProps[PR_SENT_REPRESENTING_SMTP_ADDRESS] ?? '');
		$emailAddress = (string) ($draftProps[PR_SENT_REPRESENTING_EMAIL_ADDRESS] ?? '');
		$addrType = (string) ($draftProps[PR_SENT_REPRESENTING_ADDRTYPE] ?? '');
		if (!$GLOBALS['operations']->isEmailAddressLike($smtpAddress)) {
			$smtpAddress = '';
		}
		if ($smtpAddress === '' && strcasecmp($addrType, 'SMTP') === 0 &&
			$GLOBALS['operations']->isEmailAddressLike($emailAddress)) {
			$smtpAddress = $emailAddress;
		}
		// An EX identity carries an X500 DN - and a draft written by an older
		// client may even carry a plain display name - in
		// PR_SENT_REPRESENTING_EMAIL_ADDRESS. Resolve the SMTP form through
		// the address book, like getMessageProps() does for the client.
		if ($smtpAddress === '' && !empty($draftProps[PR_SENT_REPRESENTING_ENTRYID])) {
			$smtpAddress = (string) $GLOBALS['operations']->getEmailAddress(
				$draftProps[PR_SENT_REPRESENTING_ENTRYID],
				$draftProps[PR_SENT_REPRESENTING_SEARCH_KEY] ?? false
			);
		}
		// The resolver may hand back an X500 DN when the address book entry
		// carries no SMTP address; injecting that as a claimed-SMTP identity
		// would arm the identity guard with a value that self-matches on the
		// assembled message. Rather inject nothing at all.
		if (!$GLOBALS['operations']->isEmailAddressLike($smtpAddress)) {
			return;
		}

		$action['props']['sent_representing_name'] = (string) ($draftProps[PR_SENT_REPRESENTING_NAME] ?? '') !== '' ?
			$draftProps[PR_SENT_REPRESENTING_NAME] : $smtpAddress;
		$action['props']['sent_representing_email_address'] = $smtpAddress;
		$action['props']['sent_representing_address_type'] = 'SMTP';
		$action['props']['sent_representing_smtp_address'] = $smtpAddress;
		if (!empty($draftProps[PR_SENT_REPRESENTING_ENTRYID])) {
			$action['props']['sent_representing_entryid'] = bin2hex((string) $draftProps[PR_SENT_REPRESENTING_ENTRYID]);
		}
		if (!empty($draftProps[PR_SENT_REPRESENTING_SEARCH_KEY])) {
			$action['props']['sent_representing_search_key'] = bin2hex((string) $draftProps[PR_SENT_REPRESENTING_SEARCH_KEY]);
		}
	}

	/**
	 * Prepare context data when the new message should copy content from another message.
	 *
	 * @param mixed $store
	 * @param bool  $send
	 *
	 * @return array
	 */
	/** Source message whose threading headers the response inherits, or false. */
	private $threadingSource = false;

	/** The threading source was found through source_message_info and is the original of a reply (not a forward). */
	private $threadingSourceIsReply = false;

	/**
	 * Returns the original of a reply or forward from its source_message_info, for requests without
	 * message_action: the client sends message_action with the first write of a response only, so a response
	 * whose first write went another way would otherwise be sent without In-Reply-To, References and the
	 * conversation index (while setReplyForwardInfo() still marks the original as replied to, from the same
	 * source_message_info). A saved draft that already has these headers keeps them.
	 *
	 * @param array $action the action data, sent by the client
	 *
	 * @return array|null [original message, whether it is a reply] or null
	 */
	private function threadingSourceFromSourceInfo(array $action) {
		$info = $this->getSourceMsgInfo($action);
		if (!is_array($info) || empty($info['source_message_info']) || empty($info['storeEntryid'])) {
			return null;
		}
		$hex = (string) $info['source_message_info'];
		// see setReplyForwardInfo(): action type at offset 24, original entry id from offset 48
		$type = substr($hex, 24, 2);
		if (!in_array($type, ['66', '67', '68'], true) || strlen($hex) <= 48 || !ctype_xdigit(substr($hex, 48))) {
			return null;
		}
		$reply = $type !== '68';
		if (!empty($action['entryid']) && !empty($action['store_entryid']) && ctype_xdigit((string) $action['entryid'])) {
			try {
				$draftStore = $GLOBALS['mapisession']->openMessageStore(hex2bin((string) $action['store_entryid']));
				$draft = $GLOBALS['operations']->openMessage($draftStore, hex2bin((string) $action['entryid']));
				$have = mapi_getprops($draft, [PR_IN_REPLY_TO_ID, PR_CONVERSATION_INDEX]);
				if ($reply ? isset($have[PR_IN_REPLY_TO_ID]) : isset($have[PR_CONVERSATION_INDEX])) {
					return null;
				}
			}
			catch (MAPIException $e) {
				$e->setHandled();
			}
		}

		try {
			$store = $GLOBALS['mapisession']->openMessageStore($info['storeEntryid']);
			$original = $GLOBALS['operations']->openMessage($store, hex2bin(substr($hex, 48)));
		}
		catch (MAPIException $e) {
			$e->setHandled();

			return null;
		}

		return $original ? [$original, $reply] : null;
	}

	/** Persist threading headers with the first save so later sends keep them. */
	private function withThreadingProperties(array $props, $reply): array {
		if ($this->threadingSource === false) {
			return $props;
		}

		return $GLOBALS['operations']->threadingProperties($this->threadingSource, (bool) $reply || $this->threadingSourceIsReply, $props);
	}

	private function createCopyContext($store, array $action, $send) {
		$context = [
			'store' => $store,
			'copyAttachments' => false,
			'copyFromMessage' => false,
			'copyInlineAttachmentsOnly' => false,
			'threadingSource' => false,
		];

		if (isset($action['message_action']['action_type'])) {
			$actionType = $action['message_action']['action_type'];
			$requiresCopy = in_array($actionType, ['reply', 'replyall', 'forward', 'edit_as_new'], true);

			if ($requiresCopy) {
				$copyFromMessageId = (string) ($action['message_action']['source_entryid'] ?? '');
				$copyFromStoreId = (string) ($action['message_action']['source_store_entryid'] ?? '');
				$copyFromAttachNum = !empty($action['message_action']['source_attach_num']) ? $action['message_action']['source_attach_num'] : false;

				$copyStoreBinary = $copyFromStoreId !== '' ? $this->hexToBinOrFalse($copyFromStoreId) : false;
				$copyMessageBinary = $copyFromMessageId !== '' ? $this->hexToBinOrFalse($copyFromMessageId) : false;
				$copyFromStore = $copyStoreBinary !== false ? $GLOBALS['mapisession']->openMessageStore($copyStoreBinary) : false;
				$copyFromMessage = false;

				if ($copyFromStore && $copyMessageBinary !== false) {
					try {
						$copyFromMessage = $GLOBALS['operations']->openMessage($copyFromStore, $copyMessageBinary, $copyFromAttachNum);
					}
					catch (MAPIException $e) {
						$copyFromMessage = false;
					}
				}

				if ($copyFromStore && $send) {
					$context['store'] = $copyFromStore;
				}

				if ($copyFromStore && $copyFromMessage) {
					parse_smime($copyFromStore, $copyFromMessage);
				}
				// Threading headers are inherited even when nothing is copied.
				$context['threadingSource'] = $copyFromMessage;
				if (($action['message_action']['browser_decrypted'] ?? false) === true) {
					// The browser has uploaded the selected decrypted attachments
					// through the normal attachment pipeline. Copying the source
					// here would duplicate its opaque encrypted MIME envelope.
					$copyFromMessage = false;
				}

				$context['copyAttachments'] = true;
				$context['copyFromMessage'] = $copyFromMessage;
				$context['copyInlineAttachmentsOnly'] = in_array($actionType, ['reply', 'replyall'], true);
			}
		}
		elseif (isset($action['props']['sent_representing_email_address'], $action['props']['sent_representing_address_type']) &&
			strlen(trim($action['props']['sent_representing_email_address'])) !== 0) {
			$addrType = $action['props']['sent_representing_address_type'];
			if (strcasecmp($addrType, 'EX') === 0 || strcasecmp($addrType, 'SMTP') === 0) {
				try {
					$otherStore = $GLOBALS['mapisession']->addUserStore($action['props']['sent_representing_email_address']);
				}
				catch (MAPIException $e) {
					$e->setTitle(_('Unknown error'));
					$e->setDisplayMessage(sprintf(_("Unable to add store: '%s'. Please check if you have the necessary permissions."),
						$action['props']['sent_representing_email_address']));

					throw $e;
				}
				if ($otherStore && $send) {
					$context['store'] = $otherStore;
				}
			}
		}

		// No message_action in this request, but a reply or forward: take its original from source_message_info.
		if ($context['threadingSource'] === false) {
			$fallback = $this->threadingSourceFromSourceInfo($action);
			if ($fallback !== null) {
				[$context['threadingSource'], $this->threadingSourceIsReply] = $fallback;
			}
		}

		return $context;
	}

	/**
	 * Handle the send flow including plugin hooks and recipient processing.
	 *
	 * @param mixed $store
	 * @param mixed $entryid
	 * @param mixed $parententryid
	 * @param mixed $copyFromMessage
	 * @param bool  $copyAttachments
	 * @param bool  $copyInlineAttachmentsOnly
	 *
	 * @return array
	 */
	private function handleSend($store, $entryid, $parententryid, array &$action, array $recipients, array &$messageProps, $copyFromMessage, $copyAttachments, $copyInlineAttachmentsOnly) {
		// Before any work is done, so a replayed request costs nothing.
		Operations::assertSubmitRateLimit();

		// Keep this check in core: disabled/removed plugins cannot register hooks
		// or property mappings, but a previously opened compose tab retains intent.
		if (!empty($action['props']['pgp_sign']) || !empty($action['props']['pgp_encrypt'])) {
			Operations::assertOpenPgpAvailable($action['props']);
		}
		$success = true;
		$GLOBALS['PluginManager']->triggerHook('server.module.createmailitemmodule.beforesend', [
			'moduleObject' => $this,
			'store' => $store,
			'entryid' => $entryid,
			'action' => $action,
			'success' => &$success,
			'properties' => $this->properties,
			'messageProps' => $messageProps,
			'parententryid' => $parententryid,
		]);

		if (!$success) {
			return ['result' => false, 'aborted' => true];
		}

		if (!isset($action['message_action']['action_type']) || $action['message_action']['action_type'] !== 'edit_as_new') {
			$this->setReplyForwardInfo($action);
		}

		$savedUnsavedRecipients = [];
		if ($entryid) {
			// $store may already have been switched to the delegator's store
			// while the draft lives in the user's own store.
			try {
				$message = $GLOBALS['operations']->openMessage($store, $entryid);
			}
			catch (MAPIException $e) {
				$e->setHandled();

				try {
					$defaultStore = $GLOBALS['mapisession']->getDefaultMessageStore();
					if ($defaultStore === false) {
						$message = false;
					}
					else {
						$message = $GLOBALS['operations']->openMessage($defaultStore, $entryid);
					}
				}
				catch (MAPIException $e) {
					$e->setHandled();
					$message = false;
				}
			}
			if ($message) {
				$savedRecipients = $GLOBALS['operations']->getRecipientsInfo($message);
				foreach ($savedRecipients as $recipient) {
					$savedUnsavedRecipients['saved'][] = $recipient['props'];
				}
			}
		}

		if (!empty($recipients['add'])) {
			foreach ($recipients['add'] as $recipient) {
				$savedUnsavedRecipients['unsaved'][] = $recipient;
			}
		}

		$remove = !empty($recipients['remove']) ? $recipients['remove'] : [];
		$members = $GLOBALS['operations']->convertLocalDistlistMembersToRecipients($savedUnsavedRecipients, $remove);
		$action['recipients'] = $action['recipients'] ?? [];
		$action['recipients']['add'] = $members['add'];
		$action['recipients']['remove'] = !empty($remove) ? array_merge($action['recipients']['remove'] ?? [], $members['remove']) : $members['remove'];

		$error = $GLOBALS['operations']->submitMessage(
			$store,
			$entryid,
			$this->withThreadingProperties(Conversion::mapXML2MAPI($this->properties, $action['props']), $copyInlineAttachmentsOnly),
			$messageProps,
			$action['recipients'] ?? [],
			$action['attachments'] ?? [],
			$copyFromMessage,
			$copyAttachments,
			false,
			$copyInlineAttachmentsOnly,
			isset($action['props']['isHTML']) ? !$action['props']['isHTML'] : false
		);

		if (!$error) {
			$GLOBALS['operations']->parseDistListAndAddToRecipientHistory($savedUnsavedRecipients, $remove);
			if ($entryid) {
				$props = [];
				$props[PR_ENTRYID] = $entryid;
				$props[PR_PARENT_ENTRYID] = $parententryid;
				$storeProps = mapi_getprops($store, [PR_ENTRYID]);
				$props[PR_STORE_ENTRYID] = $storeProps[PR_ENTRYID];
				$GLOBALS['bus']->addData($this->getResponseData());
				$GLOBALS['bus']->notify(bin2hex($parententryid), TABLE_DELETE, $props);
			}
			$this->sendFeedback(true, [], false);

			return ['result' => true, 'aborted' => false];
		}

		$data = [];
		$data['type'] = 1;
		$data['info'] = [];

		if ($error === 'MAPI_E_NO_ACCESS') {
			$data['info']['title'] = _('Insufficient permissions');
			$data['info']['display_message'] = _("You don't have the permission to complete this action");
		}
		elseif ($error === 'ecQuotaExceeded') {
			$data['info']['title'] = _('Quota error');
			$data['info']['display_message'] = _('Send quota limit reached');
		}
		elseif ($error === 'SENDAS_IDENTITY_MISMATCH') {
			$data['info']['title'] = _('Sender address could not be applied');
			$data['info']['display_message'] = _('The message was not sent because the selected sender address could not be applied. Please try again.');
		}
		else {
			$data['info']['title'] = _('Operation failed');
			$data['info']['display_message'] = sprintf(_('Email sending failed (%s). Check the log files for more information.'), $error);
		}
		$this->addActionData('error', $data);

		return ['result' => false, 'aborted' => false];
	}

	/**
	 * Handle the draft save flow including attachment and plugin updates.
	 *
	 * @param mixed $store
	 * @param mixed $entryid
	 * @param mixed $parententryid
	 * @param mixed $copyFromMessage
	 * @param bool  $copyAttachments
	 * @param bool  $copyInlineAttachmentsOnly
	 *
	 * @return array
	 */
	private function handleDraftSave($store, $entryid, $parententryid, array $action, array &$messageProps, $copyFromMessage, $copyAttachments, $copyInlineAttachmentsOnly) {
		$propertiesToDelete = [];
		$mapiProps = $this->withThreadingProperties(Conversion::mapXML2MAPI($this->properties, $action['props']), $copyInlineAttachmentsOnly);
		if (isset($action['props']['sent_representing_entryid']) && empty($action['props']['sent_representing_entryid'])) {
			$propertiesToDelete[] = PR_SENT_REPRESENTING_ENTRYID;
			$propertiesToDelete[] = PR_SENT_REPRESENTING_SEARCH_KEY;
			// Also drop a previously stored SMTP address, otherwise it would
			// survive the removal of the From identity on the draft and could
			// be picked up again as the sending identity.
			$propertiesToDelete[] = PR_SENT_REPRESENTING_SMTP_ADDRESS;
		}

		$result = $GLOBALS['operations']->saveMessage(
			$store,
			$entryid,
			$parententryid,
			$mapiProps,
			$messageProps,
			$action['recipients'] ?? [],
			$action['attachments'] ?? [],
			$propertiesToDelete,
			$copyFromMessage,
			$copyAttachments,
			false,
			$copyInlineAttachmentsOnly
		);

		if (!$result) {
			return ['result' => false, 'aborted' => false];
		}

		$props = mapi_getprops($result, [PR_ENTRYID]);
		$savedMsg = $GLOBALS['operations']->openMessage($store, $props[PR_ENTRYID]);
		$attachNum = !empty($action['attach_num']) ? $action['attach_num'] : false;
		$data = [];

		if ($attachNum) {
			$message = $GLOBALS['operations']->openMessage($store, $props[PR_ENTRYID], $attachNum);
			if (empty($message)) {
				return ['result' => false, 'aborted' => true];
			}
			$data['item'] = $GLOBALS['operations']->getEmbeddedMessageProps($store, $message, $this->properties, $savedMsg, $attachNum);
		}
		else {
			$data = $GLOBALS['operations']->getMessageProps($store, $savedMsg, $this->properties, $this->plaintext, true);
		}

		unset($data['props']['body'], $data['props']['html_body'], $data['props']['isHTML']);

		$GLOBALS['PluginManager']->triggerHook('server.module.createmailitemmodule.aftersave', [
			'data' => &$data,
			'entryid' => $props[PR_ENTRYID],
			'action' => $action,
			'properties' => $this->properties,
			'messageProps' => $messageProps,
			'parententryid' => $parententryid,
		]);

		$this->addActionData('update', ['item' => $data]);

		return ['result' => $result, 'aborted' => false];
	}

	/**
	 * Convert a hexadecimal string to binary data, returning false when invalid.
	 *
	 * @param string $value
	 *
	 * @return false|string
	 */
	private function hexToBinOrFalse($value) {
		if ($value === '') {
			return '';
		}

		if (!is_hex_entryid($value)) {
			return false;
		}

		return hex2bin($value);
	}

	/**
	 * Function which is used to get the source message information, which contains the information of
	 * reply/forward and entry id of original mail, where we have to set the reply/forward arrow when
	 * draft(saved mail) is send.
	 *
	 * @param array $action the action data, sent by the client
	 *
	 * @return array|bool false when entryid and source message entryid is missing otherwise array with
	 *                    source store entryid and source message entryid if message has
	 */
	public function getSourceMsgInfo($action) {
		$metaData = [];
		if (isset($action["props"]["source_message_info"]) && !empty($action["props"]["source_message_info"])) {
			if (isset($action["props"]['sent_representing_entryid']) && !empty($action["props"]['sent_representing_entryid'])) {
				$storeEntryid = hex2bin((string) $action['message_action']['source_store_entryid']);
			}
			else {
				$storeEntryid = hex2bin((string) $action['store_entryid']);
			}
			$metaData['source_message_info'] = $action["props"]["source_message_info"];
			$metaData['storeEntryid'] = $storeEntryid;

			return $metaData;
		}
		if (isset($action["entryid"]) && !empty($action["entryid"])) {
			$storeEntryid = hex2bin((string) $action['store_entryid']);
			$store = $GLOBALS['mapisession']->openMessageStore($storeEntryid);

			$entryid = hex2bin((string) $action['entryid']);

			try {
				$message = $GLOBALS['operations']->openMessage($store, $entryid);
			}
			catch (MAPIException $e) {
				$e->setHandled();

				return false;
			}

			$messageProps = mapi_getprops($message);

			$props = Conversion::mapMAPI2XML($this->properties, $messageProps);

			$sourceMsgInfo = !empty($props['props']['source_message_info']) ? $props['props']['source_message_info'] : false;
			if ($sourceMsgInfo === false) {
				return false;
			}

			if (isset($props["props"]['sent_representing_entryid']) && !empty($props["props"]['sent_representing_entryid'])) {
				$storeEntryid = $this->getSourceStoreEntryId($props);
			}

			$metaData['source_message_info'] = $sourceMsgInfo;
			$metaData['storeEntryid'] = $storeEntryid;

			return $metaData;
		}

		return false;
	}

	/**
	 * Function is used to get the shared or delegate store entryid where
	 * source message was stored, so the reply/forward arrow can be set when
	 * the draft (saved mail) is sent.
	 *
	 * @param array $props the $props data, which get from saved mail
	 *
	 * @return string source store entryid
	 */
	public function getSourceStoreEntryId($props) {
		$sentRepresentingEntryid = $props['props']['sent_representing_entryid'];
		$user = mapi_ab_openentry($GLOBALS['mapisession']->getAddressbook(), hex2bin((string) $sentRepresentingEntryid));
		$userProps = mapi_getprops($user, [PR_EMAIL_ADDRESS]);

		return $GLOBALS['mapisession']->getStoreEntryIdOfUser(strtolower((string) $userProps[PR_EMAIL_ADDRESS]));
	}

	/**
	 * Function is used to set the reply/forward arrow on original mail.
	 *
	 * @param array $action the action data, sent by the client
	 */
	public function setReplyForwardInfo($action) {
		$sourceMsgInfo = $this->getSourceMsgInfo($action);
		if (isset($sourceMsgInfo['source_message_info']) && $sourceMsgInfo['source_message_info']) {
			/**
			 * $sourceMsgInfo['source_message_info'] contains a hexadecimal record. The action type occupies
			 * two hexadecimal characters starting at offset 24 (byte 12), and the original message entry ID
			 * begins at offset 48, after the 24-byte metadata prefix.
			 *
			 * Example: 01000E000C00000005010000660000000200000030000000 + record entry ID
			 * Here, 66 represents REPLY; similarly, 67 and 68 represent REPLY ALL and FORWARD, respectively.
			 */
			$mailActionType = substr((string) $sourceMsgInfo['source_message_info'], 24, 2);
			// Get the entry ID of the original message.
			$originalEntryid = substr((string) $sourceMsgInfo['source_message_info'], 48);
			$entryid = hex2bin($originalEntryid);

			$store = $GLOBALS['mapisession']->openMessageStore($sourceMsgInfo['storeEntryid']);

			try {
				// if original mail of reply/forward mail is deleted from inbox then,
				// it will throw an exception so to handle it we need to write this block in try catch.
				$message = $GLOBALS['operations']->openMessage($store, $entryid);
			}
			catch (MAPIException $e) {
				$e->setHandled();

				return;
			}

			if ($message) {
				$messageProps = mapi_getprops($message);
				$props = Conversion::mapMAPI2XML($this->properties, $messageProps);

				switch ($mailActionType) {
					case '66': // Reply
					case '67': // Reply All
						$props['icon_index'] = 261;
						break;

					case '68':// Forward
						$props['icon_index'] = 262;
						break;
				}
				$props['last_verb_executed'] = hexdec($mailActionType);
				$props['last_verb_execution_time'] = time();
				$mapiProps = Conversion::mapXML2MAPI($this->properties, $props);
				$messageActionProps = [];
				$messageActionResult = $GLOBALS['operations']->saveMessage($store, $mapiProps[PR_ENTRYID], $mapiProps[PR_PARENT_ENTRYID], $mapiProps, $messageActionProps);
				if ($messageActionResult) {
					if (isset($messageActionProps[PR_PARENT_ENTRYID])) {
						$GLOBALS['bus']->notify(bin2hex($messageActionProps[PR_PARENT_ENTRYID]), TABLE_SAVE, $messageActionProps);
					}
				}
			}
		}
	}
}
