<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// An attachment flagged attRenderedInBody is hidden from the attachment list only
// when the HTML body shows it; gromox flags inline images the body never uses too.
if (extension_loaded('mapi')) {
	echo "Embedded attachment checks skipped with php-mapi loaded\n";

	return;
}

foreach (['PR_HASATTACH', 'PR_ATTACH_NUM', 'PR_ATTACH_SIZE', 'PR_ATTACH_LONG_FILENAME',
	'PR_ATTACH_FILENAME', 'PR_ATTACHMENT_HIDDEN', 'PR_DISPLAY_NAME', 'PR_ATTACH_METHOD',
	'PR_ATTACH_CONTENT_ID', 'PR_ATTACH_MIME_TAG', 'PR_ATTACHMENT_CONTACTPHOTO', 'PR_RECORD_KEY',
	'PR_EC_WA_ATTACHMENT_ID', 'PR_OBJECT_TYPE', 'PR_ATTACH_EXTENSION', 'PR_ATTACH_FLAGS', 'PR_HTML',
	'ATTACH_BY_VALUE', 'ATTACH_EMBEDDED_MSG'] as $value => $name) {
	defined($name) || define($name, $value + 1);
}
defined('attRenderedInBody') || define('attRenderedInBody', 4);

if (!class_exists('MAPIException')) {
	class MAPIException extends Exception {}
}

require_once dirname(__DIR__) . '/includes/core/class.operations.php';

$GLOBALS['rows'] = [];
$GLOBALS['body'] = '';
$GLOBALS['bodyReads'] = 0;

if (!function_exists('mapi_getprops')) {
	function mapi_getprops($object, $properties = null) {
		return [PR_HASATTACH => true];
	}

	function mapi_message_getattachmenttable($message) {
		return 'attachment-table';
	}

	function mapi_table_queryallrows($table, $properties = null, $restriction = null) {
		return $GLOBALS['rows'];
	}

	function readMapiPropStream($object, $proptag) {
		++$GLOBALS['bodyReads'];
		if ($GLOBALS['body'] === null) {
			throw new MAPIException('MAPI_E_NOT_FOUND');
		}

		return $GLOBALS['body'];
	}
}

function image($num, $cid, array $extra = []) {
	return $extra + [
		PR_OBJECT_TYPE => 7,
		PR_ATTACH_NUM => $num,
		PR_ATTACH_METHOD => ATTACH_BY_VALUE,
		PR_ATTACH_SIZE => 128,
		PR_EC_WA_ATTACHMENT_ID => "id{$num}",
		PR_ATTACH_LONG_FILENAME => "image{$num}.png",
		PR_ATTACH_FLAGS => attRenderedInBody,
		PR_ATTACH_CONTENT_ID => $cid,
	];
}

function hiddenFlags(Operations $operations, $body, array $rows) {
	$GLOBALS['body'] = $body;
	$GLOBALS['rows'] = $rows;
	$GLOBALS['bodyReads'] = 0;

	return array_map(fn ($info) => $info['props']['hidden'], $operations->getAttachmentsInfo('message'));
}

function expect($name, $actual, $expected) {
	if ($actual !== $expected) {
		throw new RuntimeException($name . ': expected ' . json_encode($expected) . ', got ' . json_encode($actual));
	}
}

$operations = new Operations();

// the reported case: Apple Mail sends a photo with a content id the HTML never uses
expect('Unreferenced inline image', hiddenFlags($operations, '<p>Hallo, anbei das Foto.</p>',
	[image(0, 'A1B2C3D4-0001@apple.example')]), [false]);

// the body shows it, also when gromox built the reference from text, image, text parts
expect('Referenced inline image', hiddenFlags($operations, '<div><img src="cid:A1B2C3D4-0002@apple.example"></div>',
	[image(0, 'A1B2C3D4-0002@apple.example')]), [true]);

// only a whole reference counts, not the content id somewhere in the markup
expect('Content id as a class name', hiddenFlags($operations, '<div class="banner"><img src="cid:logo"></div>',
	[image(0, 'logo'), image(1, 'banner')]), [true, false]);
expect('Content id as a prefix', hiddenFlags($operations, '<img src="cid:10">', [image(0, '1')]), [false]);

// the client renders src= references only, so other references leave the attachment in the list
expect('Reference other than src', hiddenFlags($operations, '<td background="cid:bg@x"></td><a href="cid:doc@x">doc</a>',
	[image(0, 'bg@x'), image(1, 'doc@x')]), [false, false]);

// references are percent-encoded or differ in case, and the quotes are optional
expect('Encoded, case-folded and unquoted references', hiddenFlags($operations,
	'<img src="cid:photo%40example.org"><IMG SRC=\'CID:Logo@Example.org\'><img src=cid:plain@x>',
	[image(0, 'photo@example.org'), image(1, 'logo@example.org'), image(2, 'plain@x')]), [true, true, true]);

// the hidden property still wins, and the flag needs a content id
expect('Hidden property', hiddenFlags($operations, '', [image(0, 'x@y', [PR_ATTACHMENT_HIDDEN => true]),
	image(1, '', []), image(2, 'z@y', [PR_ATTACH_FLAGS => 0])]), [true, false, false]);
expect('Body reads for hidden and unflagged attachments', $GLOBALS['bodyReads'], 0);

// an unreadable body shows every attachment
expect('Unreadable body', hiddenFlags($operations, null, [image(0, 'x@y')]), [false]);

// the body is read once per message, whatever the number of images
hiddenFlags($operations, '<img src="cid:a@x">', [image(0, 'a@x'), image(1, 'b@x'), image(2, 'c@x')]);
expect('Body reads for three images', $GLOBALS['bodyReads'], 1);

// any reference counts when asked for, e.g. when forwarding
$GLOBALS['body'] = '<td background="cid:BG@x"></td><img src="cid:img@x">';
expect('Rendered references', array_keys($operations->getBodyContentIds('message')), ['img@x']);
expect('All references', array_keys($operations->getBodyContentIds('message', false)), ['bg@x', 'img@x']);

echo "Embedded attachment checks passed\n";
