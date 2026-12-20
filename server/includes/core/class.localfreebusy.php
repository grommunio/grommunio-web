<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Options of the mailbox which are kept on its LocalFreebusy message.
 *
 * That message holds the delegates of the mailbox and what Outlook stores
 * about meeting handling. An option goes there rather than into the settings
 * of grommunio Web when other parts of the stack follow it as well.
 */
class LocalFreebusy {
	/**
	 * Remove the request mail from the inbox as well when a meeting is
	 * answered from the calendar. grommunio Sync follows the same property
	 * for an answer given on a device.
	 */
	public const REMOVE_REQUEST = 'PT_BOOLEAN:PSETID_GROMOX:delete_meeting_request_on_respond';

	private const MESSAGE_CLASS = 'IPM.Microsoft.ScheduleData.FreeBusy';

	/**
	 * Reads an option.
	 *
	 * @param resource $store  the default store of the user
	 * @param string   $option one of the property definitions of this class
	 *
	 * @return null|bool the stored value, null when the mailbox has none
	 */
	public static function get($store, $option) {
		try {
			$message = self::open($store, false);
			if ($message === false) {
				return null;
			}
			$tag = getPropIdsFromStrings($store, ['option' => $option])['option'];
			$value = mapi_getprops($message, [$tag])[$tag] ?? null;

			return is_bool($value) ? $value : null;
		}
		catch (MAPIException $e) {
			$e->setHandled();

			return null;
		}
	}

	/**
	 * Stores an option.
	 *
	 * @param resource  $store  the default store of the user
	 * @param string    $option one of the property definitions of this class
	 * @param null|bool $value  null removes the option from the mailbox
	 *
	 * @return bool false when the option could not be stored
	 */
	public static function set($store, $option, $value) {
		try {
			// There is nothing to remove from a mailbox without the message.
			$message = self::open($store, $value !== null);
			if ($message === false) {
				return $value === null;
			}
			$tag = getPropIdsFromStrings($store, ['option' => $option])['option'];
			if ($value === null) {
				mapi_deleteprops($message, [$tag]);
			}
			else {
				mapi_setprops($message, [$tag => (bool) $value]);
			}
			mapi_savechanges($message);

			return true;
		}
		catch (MAPIException $e) {
			$e->setHandled();

			return false;
		}
	}

	/**
	 * Opens the LocalFreebusy message of a mailbox.
	 *
	 * Outlook creates the message when it first has something to keep there,
	 * so a mailbox which was only used with grommunio Web or a device has
	 * none. PR_FREEBUSY_ENTRYIDS names no message then, and opening that
	 * empty entryid would return the root folder.
	 *
	 * @param resource $store
	 * @param bool     $create create the message when the mailbox has none
	 *
	 * @return false|resource
	 */
	private static function open($store, $create) {
		$root = mapi_msgstore_openentry($store);
		$entryids = mapi_getprops($root, [PR_FREEBUSY_ENTRYIDS])[PR_FREEBUSY_ENTRYIDS] ?? [];

		if (!empty($entryids[FreeBusy::DELEGATE_PROPERTIES])) {
			try {
				$message = mapi_msgstore_openentry($store, $entryids[FreeBusy::DELEGATE_PROPERTIES]);
				if (self::isLocalFreebusy($message)) {
					return $message;
				}
			}
			catch (MAPIException $e) {
				// The message was deleted or moved, look for it below.
				$e->setHandled();
			}
		}
		elseif (!$create) {
			return false;
		}
		if (empty($entryids[FreeBusy::FREEBUSYDATA_IPM_SUBTREE])) {
			return false;
		}

		$folder = mapi_msgstore_openentry($store, $entryids[FreeBusy::FREEBUSYDATA_IPM_SUBTREE]);
		$rows = mapi_table_queryallrows(mapi_folder_getcontentstable($folder), [PR_ENTRYID], [
			RES_CONTENT,
			[
				FUZZYLEVEL => FL_PREFIX | FL_IGNORECASE,
				ULPROPTAG => PR_MESSAGE_CLASS,
				VALUE => [PR_MESSAGE_CLASS => self::MESSAGE_CLASS],
			],
		]);
		if (!empty($rows)) {
			$message = mapi_msgstore_openentry($store, $rows[0][PR_ENTRYID]);
		}
		elseif (!$create) {
			return false;
		}
		else {
			// A mailbox without delegates, in which the owner gets the meeting requests.
			$message = mapi_folder_createmessage($folder);
			mapi_setprops($message, [
				PR_MESSAGE_CLASS => self::MESSAGE_CLASS,
				PR_SUBJECT => 'LocalFreebusy',
				PR_SCHDINFO_BOSS_WANTS_COPY => true,
				PR_SCHDINFO_BOSS_WANTS_INFO => false,
			]);
			mapi_savechanges($message);
		}

		if (empty($entryids[FreeBusy::DELEGATE_PROPERTIES])) {
			self::adoptDelegates($root, $message);
		}

		// Clients find the message through this property of the root folder and
		// of the inbox [MS-OXODLGT 3.1.4.2].
		$entryids = array_replace(['', '', '', ''], $entryids);
		$entryids[FreeBusy::DELEGATE_PROPERTIES] = mapi_getprops($message, [PR_ENTRYID])[PR_ENTRYID];
		foreach ([$root, mapi_msgstore_getreceivefolder($store)] as $toplevel) {
			mapi_setprops($toplevel, [PR_FREEBUSY_ENTRYIDS => $entryids]);
			mapi_savechanges($toplevel);
		}

		return $message;
	}

	/**
	 * Copies the delegates of a mailbox without a LocalFreebusy message to the
	 * message which is about to be named.
	 *
	 * FreeBusy::getLocalFreeBusyMessage() opens the root folder as long as no
	 * message is named, so that is where the delegate settings kept their list,
	 * and they read the message from now on. The root folder keeps its copy:
	 * removing it there would have gromox take the delegates for gone.
	 *
	 * @param resource $root
	 * @param resource $message
	 */
	private static function adoptDelegates($root, $message) {
		$tags = [PR_SCHDINFO_DELEGATE_ENTRYIDS, PR_SCHDINFO_DELEGATE_NAMES, PR_DELEGATE_FLAGS];
		$delegates = array_intersect_key(mapi_getprops($root, $tags), array_flip($tags));
		if (empty($delegates[PR_SCHDINFO_DELEGATE_ENTRYIDS]) ||
			!empty(mapi_getprops($message, [PR_SCHDINFO_DELEGATE_ENTRYIDS])[PR_SCHDINFO_DELEGATE_ENTRYIDS])) {
			return;
		}
		mapi_setprops($message, $delegates);
		mapi_savechanges($message);
	}

	/**
	 * @param resource $object what the entryid of the LocalFreebusy message opened
	 *
	 * @return bool
	 */
	private static function isLocalFreebusy($object) {
		$class = mapi_getprops($object, [PR_MESSAGE_CLASS])[PR_MESSAGE_CLASS] ?? '';

		return stripos((string) $class, self::MESSAGE_CLASS) === 0;
	}
}
