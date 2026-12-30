<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

if (function_exists('mapi_msgstore_openentry')) {
	echo "Protected-submit checks skipped with php-mapi loaded\n";

	return;
}

foreach ([
	'PR_IPM_OUTBOX_ENTRYID', 'PR_IPM_SENTMAIL_ENTRYID', 'PR_ENTRYID', 'PR_SENTMAIL_ENTRYID',
	'PR_SENT_REPRESENTING_SMTP_ADDRESS', 'PR_SENT_REPRESENTING_EMAIL_ADDRESS',
	'PR_SENT_REPRESENTING_ENTRYID', 'PR_SENT_REPRESENTING_ADDRTYPE', 'PR_SENT_REPRESENTING_SEARCH_KEY',
	'PR_SENT_REPRESENTING_NAME', 'PR_SENDER_EMAIL_ADDRESS', 'PR_SENDER_SMTP_ADDRESS', 'PR_SENDER_ENTRYID',
	'PR_SENDER_NAME', 'PR_SENDER_ADDRTYPE', 'PR_SENDER_SEARCH_KEY', 'PR_CONVERSATION_INDEX',
	'PR_CONVERSATION_TOPIC', 'PR_NORMALIZED_SUBJECT', 'PR_INTERNET_MESSAGE_ID', 'PR_INTERNET_REFERENCES',
	'PR_MESSAGE_FLAGS', 'PR_PARENT_ENTRYID', 'PR_MESSAGE_CLASS', 'PR_MESSAGE_DELIVERY_TIME',
	'PR_CLIENT_SUBMIT_TIME', 'PR_SEARCH_KEY', 'PR_STORE_ENTRYID', 'PR_HTML', 'PR_BODY',
	'PR_SUBJECT_PREFIX', 'PR_DISPLAY_NAME', 'PR_EMAIL_ADDRESS', 'PR_SMTP_ADDRESS',
	'PR_MDB_PROVIDER', 'PR_MAILBOX_OWNER_ENTRYID', 'PR_EMS_AB_PROXY_ADDRESSES',
	'PR_NATIVE_BODY_INFO', 'PR_RTF_COMPRESSED', 'PR_IN_REPLY_TO_ID', 'PR_REPLY_RECIPIENT_ENTRIES',
	'PR_READ_RECEIPT_REQUESTED',
] as $index => $constant) {
	define($constant, $index + 100);
}
define('DELETE_HARD_DELETE', 16);
define('EMS_AB_ADDRESS_LOOKUP', 1);
define('MSGFLAG_READ', 1);
define('MSGFLAG_UNSENT', 8);
define('ZARAFA_STORE_PUBLIC_GUID', 'public');
define('MAPI_E_NO_SUPPORT', 0x80040102);
define('MAPI_E_NOT_FOUND', 0x8004010f);
define('MAPI_E_UNKNOWN_ENTRYID', 0x80040201);
define('MAPI_E_INVALID_PARAMETER', 0x80070057);
define('MAPI_E_AMBIGUOUS_RECIP', 0x80040700);
define('MAPI_E_NETWORK_ERROR', 0x80040115);

class MAPIException extends Exception {
	public function setHandled() {}
	public function setTitle($title) {}
	public function setDisplayMessage($message) {}
}

if (!function_exists('mapi_msgstore_openentry')) {
function getPropIdsFromStrings($store, $names) {
	return ['pgp_sign' => 10001, 'pgp_encrypt' => 10002];
}

function mapi_prop_id($tag) { return ($tag >> 16) & 0xffff; }
function mapi_prop_type($tag) { return $tag & 0xffff; }
function mapi_prop_tag($type, $id) { return ($id << 16) | $type; }
function mapi_getnamesfromids($store, $tags) {
	$GLOBALS['submitEvents'][] = 'names-from-' . $store;
	if ($store !== 'delegate-store') {
		return [];
	}
	// php-mapi keys the result with signed 32-bit integers ("%i") and reports
	// PT_UNICODE requests as PT_STRING8, as observed on gromox 3.10.
	$signed = static fn ($tag) => unpack('l', pack('L', $tag))[1];
	$names = [];
	foreach ([0x8123000b => 'sign', 0x8124000b => 'encrypt', 0x8125001f => 'note'] as $tag => $name) {
		if (in_array($tag, $tags, true)) {
			$names[$signed(($tag & 0xffff) === 0x001f ? ($tag & 0xffff0000) | 0x001e : $tag)] = ['guid' => 'G', 'name' => $name];
		}
	}
	return $names;
}
function mapi_getidsfromnames($store, $names, $guids) {
	$ids = ['sign' => 0x83210000, 'encrypt' => 0x83220000, 'note' => 0x83230000];
	return $store === 'store' ? array_map(static fn ($name) => $ids[$name], $names) : [];
}

// util.php's version returns a boolean, unlike gromox's C++ helper.
function class_match_prefix($h, $n) {
	$z = strlen($n);
	return strncasecmp((string) $h, $n, $z) === 0 && (strlen((string) $h) === $z || $h[$z] === '.');
}

function get_mapi_error_name($code) {
	return 'TEST_ERROR_' . $code;
}

function mapi_last_hresult() {
	return 42;
}

function mapi_getprops($object, $properties = null) {
	if (is_object($object)) {
		return $object->props;
	}
	if ($object === 'store' || $object === 'delegate-store') {
		return [PR_ENTRYID => $object, PR_IPM_OUTBOX_ENTRYID => 'outbox-id',
			PR_IPM_SENTMAIL_ENTRYID => $object === 'store' ? 'sent-id' : 'repr-sent-id',
			PR_MDB_PROVIDER => 'private'];
	}

	return [];
}

function mapi_msgstore_openentry($store, $entryid) {
	// zcore refuses to open an own-store draft through another user's store.
	if (!empty($GLOBALS['ownDraft']) && $store === 'delegate-store' && $entryid === 'draft-id') {
		throw new MAPIException('Not found', 0x8004010f);
	}
	return $GLOBALS['submitMessages'][$entryid] ?? $entryid;
}

function mapi_folder_createmessage($folder) {
	$id = $folder === 'repr-sent-id' ? 'repr-id' : 'outgoing-id';
	$message = (object) ['props' => [PR_ENTRYID => $id, PR_PARENT_ENTRYID => $folder, PR_MESSAGE_FLAGS => MSGFLAG_UNSENT], 'saved' => false];
	$GLOBALS['submitMessages'][$id] = $message;

	return $message;
}

function mapi_copyto($source, $exclude, $properties, $destination, $flags = 0) {
	if ($destination->props[PR_ENTRYID] === 'repr-id' && $GLOBALS['submitMode'] === 'repr-copy-false') {
		return false;
	}
	$destination->props += $source->props;
	if ($destination->props[PR_ENTRYID] === 'repr-id') {
		$GLOBALS['submitEvents'][] = 'copy-representee';
		if ($GLOBALS['submitMode'] !== 'smime' && ($source->props[PR_BODY] ?? '') !== 'encrypted MIME') {
			throw new RuntimeException('The representee copy received plaintext before the protection hook.');
		}
	}
}

function mapi_message_getrecipienttable($message) {
	return 'recipients';
}

function mapi_table_getrowcount($table) {
	return 1;
}

function mapi_savechanges($message) {
	if ($message->props[PR_ENTRYID] === 'repr-id' && $GLOBALS['submitMode'] === 'repr-save-false') {
		return false;
	}
	$message->saved = true;
	if ($message->props[PR_ENTRYID] === 'repr-id') {
		$GLOBALS['submitEvents'][] = 'save-representee';
	}
}

function mapi_setprops($message, $props) {
	if ($message->props[PR_ENTRYID] === 'repr-id' && $GLOBALS['submitMode'] === 'repr-props-false') {
		return false;
	}
	$message->props = $props + $message->props;
}

function mapi_folder_deletemessages($folder, $ids, $flags = 0) {
	$GLOBALS['submitEvents'][] = in_array('draft-id', $ids, true) ? 'delete-draft' : 'delete-' . $ids[0];
	if ($GLOBALS['submitMode'] === 'cleanup-error') {
		throw new MAPIException('Cleanup failed', 43);
	}
	foreach ($ids as $id) {
		unset($GLOBALS['submitMessages'][$id]);
	}

	return true;
}

function mapi_message_submitmessage($message) {
	$GLOBALS['submitEvents'][] = 'submit';
	if ($GLOBALS['submitMode'] === 'submit-error') {
		throw new MAPIException('Submit failed', 42);
	}
	if ($GLOBALS['submitMode'] === 'submit-warn') {
		// Handed to SMTP, then a warning (ecWarnWithErrors): the unsent flag is gone.
		$message->props[PR_MESSAGE_FLAGS] = 0;
		throw new MAPIException('Submit warned', 42);
	}
	if ($GLOBALS['submitMode'] === 'submit-false') {
		return false;
	}
	$message->props[PR_PARENT_ENTRYID] = 'sent-id';

	return true;
}

function mapi_ab_openentry($ab, $entryid) {
	if ($entryid === 'stale-id') {
		throw new MAPIException('Not found', MAPI_E_NOT_FOUND);
	}
	if ($entryid === 'unreachable-id') {
		throw new MAPIException('Network error', MAPI_E_NETWORK_ERROR);
	}
	// gromox lists the primary address first among the proxies
	$props = [PR_DISPLAY_NAME => 'Test identity', PR_EMAIL_ADDRESS => 'alice@example.test', PR_SEARCH_KEY => $entryid];
	if ($entryid === 'alice-id') {
		$props[PR_SMTP_ADDRESS] = 'alice@example.test';
		$props[PR_EMS_AB_PROXY_ADDRESSES] = ['SMTP:alice@example.test', 'SMTP:Sales@example.test'];
	}
	elseif ($entryid === 'bob-id') {
		$props[PR_EMAIL_ADDRESS] = $props[PR_SMTP_ADDRESS] = 'bob@example.test';
		$props[PR_EMS_AB_PROXY_ADDRESSES] = ['SMTP:bob@example.test', 'SMTP:bob-info@example.test'];
	}
	elseif ($entryid === 'list-id') {
		$props[PR_EMAIL_ADDRESS] = 'list@example.test';
		$props[PR_EMS_AB_PROXY_ADDRESSES] = ['SMTP:list@example.test'];
	}

	return (object) ['props' => $props];
}

function mapi_ab_resolvename($ab, $names, $flags) {
	foreach (['alice-id', 'bob-id'] as $id) {
		$props = mapi_ab_openentry($ab, $id)->props;
		// without the flag, gromox finds any part of an address
		$proxies = strtolower(implode(' ', $props[PR_EMS_AB_PROXY_ADDRESSES]) . ' ');
		$needle = strtolower($names[0][PR_DISPLAY_NAME]);
		if (str_contains($proxies, $flags === EMS_AB_ADDRESS_LOOKUP ? "smtp:{$needle} " : $needle)) {
			return [[PR_ENTRYID => $id] + $props];
		}
	}
	throw new MAPIException('Not found', MAPI_E_NOT_FOUND);
}

function mapi_deleteprops($message, $tags) {
	$message->props = array_diff_key($message->props, array_flip($tags));
}

function parse_smime($store, $message) {}
}

$GLOBALS['settings'] = new class {
	public function get($key) {
		return str_starts_with($GLOBALS['submitMode'], 'repr-') ? 'representee' : 'both';
	}
};
$GLOBALS['mapisession'] = new class {
	public function getDefaultMessageStore() { return 'store'; }
	public function getUserName() { return 'alice'; }
	public function getUserEntryID() { return 'alice-id'; }
	public function getAddressbook() { return 'address-book'; }
	public function getSMTPAddress() { return 'alice@example.test'; }
	public function getEmailAddress() { return 'alice@example.test'; }
	public function getStoreEntryIdOfUser($user) { return 'delegate-store'; }
	public function openMessageStore($entryid) { return $entryid; }
};
$GLOBALS['entryid'] = new class {
	public function compareEntryIds($first, $second) {
		return $first === $second;
	}
};
$GLOBALS['properties'] = new class {
	public function getStore() { return $GLOBALS['propertiesStore']; }
};
$GLOBALS['PluginManager'] = new class {
	public function triggerHook($name, $data) {
		$GLOBALS['submitEvents'][] = 'protect';
		if ($GLOBALS['submitMode'] === 'unhandled-pgp') {
			return;
		}
		if ($GLOBALS['submitMode'] === 'plugin-error') {
			throw new RuntimeException('Signing key locked');
		}
		$data['message']->props[PR_BODY] = 'encrypted MIME';
		$data['message']->props[PR_MESSAGE_CLASS] = $GLOBALS['submitMode'] === 'smime' ? 'IPM.Note.SMIME' : 'IPM.Note.GpgOL.MultipartEncrypted';
	}
};

require_once dirname(__DIR__) . '/includes/core/class.operations.php';

class ProtectedSubmitOperations extends Operations {
	public function saveMessage($store, $entryid, $parententryid, $props, &$messageProps, $recipients = [], $attachments = [], $propertiesToDelete = [], $copyFromMessage = false, $copyAttachments = false, $copyRecipients = false, $copyInlineAttachmentsOnly = false, $saveChanges = true, $send = false, $isPlainText = false) {
		$message = $entryid ? $GLOBALS['submitMessages'][$entryid] : mapi_folder_createmessage($parententryid);
		$message->props = $props + $message->props;
		$message->props[PR_BODY] = 'original plaintext';
		$messageProps = $message->props;

		return $message;
	}

	public function getRecipientsInfo($message, $excludeDeleted = true) { return []; }
	public function addRecipientsToRecipientHistory($recipients) {}
}

foreach (['store', 'delegate-store', 'own-store-delegate', 'own-keyed-delegate'] as $store) {
	foreach (['plugin-error', 'unhandled-pgp', 'submit-error', 'submit-false', 'submit-warn', 'success', 'cleanup-error', 'smime', 'repr-copy-false', 'repr-props-false', 'repr-save-false'] as $mode) {
		$GLOBALS['submitMode'] = $mode;
		$GLOBALS['submitEvents'] = [];
		// own-keyed-delegate: compose in the own mailbox on behalf of the delegator, so the
		// draft and the client properties are keyed by the own store although $origStore differs.
		$GLOBALS['ownDraft'] = $store === 'own-keyed-delegate';
		$GLOBALS['propertiesStore'] = $store === 'delegate-store' ? 'delegate-store' : 'store';
		$GLOBALS['submitMessages'] = ['draft-id' => (object) ['props' => [
			PR_ENTRYID => 'draft-id', PR_PARENT_ENTRYID => 'drafts-id', PR_MESSAGE_CLASS => $mode === 'smime' ? 'IPM.Note.deferSMIME' : 'IPM.Note',
			PR_BODY => 'original plaintext', PR_HTML => '<p>original html</p>', PR_NATIVE_BODY_INFO => $mode === 'cleanup-error' ? 1 : 3,
			PR_MESSAGE_FLAGS => MSGFLAG_UNSENT,
			10002 => $mode === 'unhandled-pgp',
			0x8123000b => true,
		]]];
		$messageProps = [];
		$props = $store === 'own-store-delegate' ? [
			PR_SENT_REPRESENTING_SMTP_ADDRESS => 'bob@example.test', PR_SENT_REPRESENTING_EMAIL_ADDRESS => 'bob@example.test',
			PR_SENT_REPRESENTING_ENTRYID => 'bob-id', PR_SENT_REPRESENTING_ADDRTYPE => 'SMTP', PR_SENDER_EMAIL_ADDRESS => 'alice@example.test',
		] : [0x8124000b => 'client', 0x8125001f => 'unicode'];
		try {
			$result = (new ProtectedSubmitOperations())->submitMessage(in_array($store, ['own-store-delegate'], true) ? 'store' : ($store === 'own-keyed-delegate' ? 'delegate-store' : $store), 'draft-id', $props, $messageProps);
			if ($mode === 'plugin-error' || $mode === 'unhandled-pgp') {
				throw new RuntimeException('The protection-hook exception was swallowed.');
			}
		}
		catch (MAPIException $exception) {
			if ($mode !== 'unhandled-pgp' || $exception->getCode() !== MAPI_E_NO_SUPPORT) {
				throw $exception;
			}
		}
		catch (RuntimeException $exception) {
			if ($mode !== 'plugin-error' || $exception->getMessage() !== 'Signing key locked') {
				throw $exception;
			}
		}
		$failed = in_array($mode, ['plugin-error', 'unhandled-pgp', 'submit-error', 'submit-false', 'submit-warn'], true);
		if ($failed) {
			if (!isset($GLOBALS['submitMessages']['draft-id']) || in_array('delete-draft', $GLOBALS['submitEvents'], true)) {
				throw new RuntimeException("{$store}/{$mode}: original draft was removed after a failed send.");
			}
			if ($mode === 'submit-warn' ? !isset($GLOBALS['submitMessages']['outgoing-id']) : (isset($GLOBALS['submitMessages']['outgoing-id']) || isset($GLOBALS['submitMessages']['repr-id']))) {
				throw new RuntimeException("{$store}/{$mode}: outbox cleanup after a failed send is wrong (delivered mail must stay, undelivered copies must go).");
			}
			if (isset($GLOBALS['submitMessages']['repr-id']) && $GLOBALS['submitMessages']['repr-id']->saved) {
				throw new RuntimeException('An unsent message was saved into representee Sent Items.');
			}
			if ($mode === 'unhandled-pgp' && in_array('submit', $GLOBALS['submitEvents'], true)) {
				throw new RuntimeException('A saved draft with unapplied OpenPGP intent reached submission.');
			}
			if (!in_array($mode, ['plugin-error', 'unhandled-pgp'], true) && $result !== 'TEST_ERROR_42') {
				throw new RuntimeException('The submit failure was not reported.');
			}
		}
		else {
			if ($result !== false || array_search('delete-draft', $GLOBALS['submitEvents'], true) < array_search('submit', $GLOBALS['submitEvents'], true)) {
				throw new RuntimeException('Draft cleanup preceded submission or changed successful-send status.');
			}
			if (str_starts_with($mode, 'repr-')) {
				if (!isset($GLOBALS['submitMessages']['outgoing-id']) || !empty($GLOBALS['submitMessages']['repr-id']->saved)) {
					throw new RuntimeException('A failed representee copy removed the sender copy or saved an incomplete copy.');
				}
			}
			elseif ($mode === 'smime') {
				$events = $GLOBALS['submitEvents'];
				if ($store !== 'store' && !(array_search('copy-representee', $events, true) < array_search('protect', $events, true) &&
					$GLOBALS['submitMessages']['repr-id']->props[PR_BODY] === 'original plaintext')) {
					throw new RuntimeException('The S/MIME representee copy is no longer the readable pre-hook copy.');
				}
			}
			elseif ($store !== 'store') {
				$events = $GLOBALS['submitEvents'];
				if ($store === 'delegate-store' && isset($GLOBALS['submitMessages']['outgoing-id']->props[PR_HTML]) !== ($mode === 'success')) {
					throw new RuntimeException("{$mode}: delegate outbox copy did not keep HTML exactly for a native HTML draft.");
				}
				$outgoing = $GLOBALS['submitMessages']['outgoing-id']->props;
				if ($store === 'delegate-store' && (($outgoing[0x8321000b] ?? null) !== true || isset($outgoing[0x8123000b]) || ($outgoing[0x8322000b] ?? null) !== 'client' || isset($outgoing[0x8124000b]) || ($outgoing[0x8323001f] ?? null) !== 'unicode' || isset($outgoing[0x8125001f]))) {
					throw new RuntimeException("{$mode}: named properties of the delegator's draft and request were not translated to the sender's store.");
				}
				if ($store === 'own-keyed-delegate' && (($outgoing[0x8123000b] ?? null) !== true || isset($outgoing[0x8321000b]) || ($outgoing[0x8124000b] ?? null) !== 'client')) {
					throw new RuntimeException("{$mode}: own-store keyed properties were translated although they already address the sender's store.");
				}
				if (!(array_search('protect', $events, true) < array_search('copy-representee', $events, true) &&
					array_search('copy-representee', $events, true) < array_search('submit', $events, true) &&
					array_search('submit', $events, true) < array_search('save-representee', $events, true))) {
					throw new RuntimeException('Representee-copy protection/submission ordering is incorrect.');
				}
			}
		}
	}
}

// A forward out of the delegator's mailbox must not inherit the source's own properties.
$GLOBALS['submitMode'] = 'success';
$GLOBALS['submitEvents'] = [];
$GLOBALS['ownDraft'] = false;
$GLOBALS['propertiesStore'] = 'delegate-store';
$GLOBALS['submitMessages'] = [];
$source = (object) ['props' => [
	PR_ENTRYID => 'source-id', PR_PARENT_ENTRYID => 'inbox-id', PR_MESSAGE_CLASS => 'IPM.Note',
	PR_REPLY_RECIPIENT_ENTRIES => 'external-reply-to', PR_READ_RECEIPT_REQUESTED => true,
]];
$messageProps = [];
(new ProtectedSubmitOperations())->submitMessage('delegate-store', false, [PR_MESSAGE_CLASS => 'IPM.Note'], $messageProps, [], [], $source, true);
$outgoing = $GLOBALS['submitMessages']['outgoing-id']->props;
if (isset($outgoing[PR_REPLY_RECIPIENT_ENTRIES]) || isset($outgoing[PR_READ_RECEIPT_REQUESTED])) {
	throw new RuntimeException('A forward from a delegator mailbox inherited the source message properties.');
}

// An alias of an address book entry goes out as that SMTP identity, whether it
// belongs to the sender or to another mailbox; a primary address is still
// represented by the EX entry, and an entry without an SMTP address never is an alias.
foreach ([
	['sales@example.test', 'alice-id', 'SMTP', 'sales@example.test'],
	['bob@example.test', 'bob-id', 'EX', 'bob@example.test'],
	['bob-info@example.test', 'bob-id', 'SMTP', 'bob-info@example.test'],
	['list@example.test', 'list-id', 'EX', 'list@example.test'],
] as [$address, $abEntryId, $addrtype, $email]) {
	$GLOBALS['submitEvents'] = [];
	$GLOBALS['propertiesStore'] = 'store';
	$GLOBALS['submitMessages'] = ['draft-id' => (object) ['props' => [
		PR_ENTRYID => 'draft-id', PR_PARENT_ENTRYID => 'drafts-id', PR_MESSAGE_CLASS => 'IPM.Note',
		PR_BODY => 'original plaintext', PR_NATIVE_BODY_INFO => 3, PR_MESSAGE_FLAGS => MSGFLAG_UNSENT,
	]]];
	$messageProps = [];
	(new ProtectedSubmitOperations())->submitMessage('store', 'draft-id', [
		PR_SENT_REPRESENTING_NAME => 'Test identity', PR_SENT_REPRESENTING_EMAIL_ADDRESS => $address,
		PR_SENT_REPRESENTING_SMTP_ADDRESS => $address, PR_SENT_REPRESENTING_ADDRTYPE => 'SMTP',
		PR_SENT_REPRESENTING_ENTRYID => $abEntryId, PR_SENDER_EMAIL_ADDRESS => 'alice@example.test',
	], $messageProps);
	$outgoing = $GLOBALS['submitMessages']['outgoing-id']->props;
	if (($outgoing[PR_SENT_REPRESENTING_ADDRTYPE] ?? '') !== $addrtype || ($outgoing[PR_SENT_REPRESENTING_EMAIL_ADDRESS] ?? '') !== $email ||
		($outgoing[PR_SENT_REPRESENTING_SMTP_ADDRESS] ?? '') !== $address) {
		throw new RuntimeException("{$address}: sent as {$outgoing[PR_SENT_REPRESENTING_ADDRTYPE]} {$outgoing[PR_SENT_REPRESENTING_EMAIL_ADDRESS]}.");
	}
}

// A representing entry that no longer exists must not fail the send.
$draftFrom = [
	PR_SENT_REPRESENTING_NAME => 'Former me', PR_SENT_REPRESENTING_EMAIL_ADDRESS => '/o=old/cn=alice',
	PR_SENT_REPRESENTING_ADDRTYPE => 'EX', PR_SENT_REPRESENTING_ENTRYID => 'stale-id', PR_SENDER_EMAIL_ADDRESS => 'alice@example.test',
];
$staleFrom = fn ($address) => [
	PR_SENT_REPRESENTING_NAME => 'Test identity', PR_SENT_REPRESENTING_EMAIL_ADDRESS => $address, PR_SENT_REPRESENTING_SMTP_ADDRESS => $address,
	PR_SENT_REPRESENTING_ADDRTYPE => 'SMTP', PR_SENT_REPRESENTING_ENTRYID => 'stale-id', PR_SENDER_EMAIL_ADDRESS => 'alice@example.test',
];
foreach ([
	'own alias' => [[], $staleFrom('sales@example.test'), 'SMTP', 'sales@example.test'],
	'address of another mailbox' => [[], $staleFrom('bob@example.test'), 'EX', 'bob@example.test'],
	'unknown address' => [[], $staleFrom('nobody@example.test'), 'SMTP', 'nobody@example.test'],
	'part of the address of another mailbox' => [[], $staleFrom('ob@example.test'), 'SMTP', 'ob@example.test'],
	'part of the address of another mailbox in the draft' => [[PR_SENT_REPRESENTING_EMAIL_ADDRESS => 'bob'] + $draftFrom, [], null, null],
	'unknown entry in the draft' => [$draftFrom, [], null, null],
	'unknown entry in a draft without a sender' => [array_diff_key($draftFrom, [PR_SENDER_EMAIL_ADDRESS => 1]), [], null, null],
	'unknown entry named by the client' => [[], $draftFrom, 'EX', '/o=old/cn=alice'],
	'unknown entry with an SMTP address in the draft' => [$draftFrom + [PR_SENT_REPRESENTING_SMTP_ADDRESS => 'alice@example.test'], [], 'EX', '/o=old/cn=alice'],
] as $case => [$draft, $request, $addrtype, $email]) {
	$GLOBALS['submitEvents'] = [];
	$GLOBALS['submitMessages'] = ['draft-id' => (object) ['props' => $draft + [
		PR_ENTRYID => 'draft-id', PR_PARENT_ENTRYID => 'drafts-id', PR_MESSAGE_CLASS => 'IPM.Note',
		PR_BODY => 'original plaintext', PR_NATIVE_BODY_INFO => 3, PR_MESSAGE_FLAGS => MSGFLAG_UNSENT,
	]]];
	$messageProps = [];
	$result = (new ProtectedSubmitOperations())->submitMessage('store', 'draft-id', $request, $messageProps);
	$outgoing = $GLOBALS['submitMessages']['outgoing-id']->props;
	if ($result !== false || !in_array('submit', $GLOBALS['submitEvents'], true) ||
		($outgoing[PR_SENT_REPRESENTING_ADDRTYPE] ?? null) !== $addrtype || ($outgoing[PR_SENT_REPRESENTING_EMAIL_ADDRESS] ?? null) !== $email ||
		isset($outgoing[PR_SENT_REPRESENTING_ENTRYID]) !== ($email !== null)) {
		throw new RuntimeException("{$case}: result " . var_export($result, true) . ', sent as ' . ($outgoing[PR_SENT_REPRESENTING_EMAIL_ADDRESS] ?? 'the user') . '.');
	}
}

// An address book that cannot be read says nothing about the identity.
$GLOBALS['submitMessages'] = ['draft-id' => (object) ['props' => [PR_SENT_REPRESENTING_ENTRYID => 'unreachable-id'] + $draftFrom + [
	PR_ENTRYID => 'draft-id', PR_PARENT_ENTRYID => 'drafts-id', PR_MESSAGE_CLASS => 'IPM.Note',
]]];
$GLOBALS['submitEvents'] = [];

try {
	(new ProtectedSubmitOperations())->submitMessage('store', 'draft-id', [], $messageProps);

	throw new RuntimeException('A draft was sent although its identity could not be looked up.');
}
catch (MAPIException $e) {
	if ($e->getCode() !== MAPI_E_NETWORK_ERROR || in_array('submit', $GLOBALS['submitEvents'], true)) {
		throw $e;
	}
}

echo "Protected submit preserves drafts and copies only final encrypted content\n";
