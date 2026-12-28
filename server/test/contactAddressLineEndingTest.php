<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

abstract class ItemModule {
	public $properties = [];

	public function open($store, $entryid, $action) {}

	public function save($store, $parententryid, $entryid, $action, $actionType = 'save') {}

	public function delete($store, $parententryid, $entryid, $action) {}
}

class Conversion {
	public static function mapXML2MAPI($properties, $props) {
		return $props;
	}
}

require_once dirname(__DIR__) . '/includes/modules/class.contactitemmodule.php';

$module = (new ReflectionClass(ContactItemModule::class))->newInstanceWithoutConstructor();
foreach ([1, 2, 3] as $index) {
	foreach (['address_type', 'original_display_name', 'email_address', 'original_entryid'] as $suffix) {
		$module->properties['fax_' . $index . '_' . $suffix] = $suffix;
	}
}

$deleted = [];
$props = (new ReflectionMethod(ContactItemModule::class, 'prepareContactProps'))->invokeArgs($module, [
	'store',
	['props' => [
		'business_address' => "Street 1\n12345 City",
		'home_address' => "Road 2\r\n54321 Town\nCountry",
		'other_address' => 'Single line',
	]],
	false,
	&$deleted,
]);

$expected = [
	'business_address' => "Street 1\r\n12345 City",
	'home_address' => "Road 2\r\n54321 Town\r\nCountry",
	'other_address' => 'Single line',
];
foreach ($expected as $key => $value) {
	if ($props[$key] !== $value) {
		throw new RuntimeException(sprintf('Unexpected %s line endings: %s', $key, json_encode($props[$key])));
	}
}

echo "Contact address line ending checks passed\n";

$fields = ['postal_address', 'street', 'city', 'state', 'postal_code', 'post_office_box', 'country', 'country_code'];
$addresses = [1 => 'home_address', 2 => 'business_address', 3 => 'other_address'];
$stored = ['mailing_address' => 1];
foreach ($addresses as $id => $address) {
	foreach ($fields as $field) {
		$name = $field === 'postal_address' ? $address : $address . '_' . $field;
		$stored[$name] = $address . '-' . $field;
	}
}
foreach (array_merge($fields, array_keys($stored)) as $name) {
	$module->properties[$name] = $name;
}

$GLOBALS['operations'] = new class($stored) {
	public function __construct(private array $stored) {}

	public function openMessage($store, $entryid) {
		return $this->stored;
	}

	public function getProps($message, $tags) {
		return ['props' => array_intersect_key($message, $tags)];
	}
};

$prepare = static function ($changes, $entryid = 'existing') use ($module) {
	$deleted = [];
	$props = (new ReflectionMethod(ContactItemModule::class, 'prepareContactProps'))->invokeArgs($module, [
		'store', ['props' => $changes], false, &$deleted, $entryid,
	]);

	return [$props, $deleted];
};

foreach ($addresses as $id => $address) {
	[$props] = $prepare(['mailing_address' => $id]);
	foreach ($fields as $field) {
		if ($props[$field] !== $address . '-' . $field) {
			throw new RuntimeException("Incorrect {$field} for {$address}");
		}
	}
}

[$props, $deleted] = $prepare(['mailing_address' => 3, 'other_address_country_code' => '', 'other_address_post_office_box' => '']);
if ($props['city'] !== 'other_address-city' || array_diff(['country_code', 'post_office_box'], $deleted)) {
	throw new RuntimeException('Switching addresses retained stale mailing properties');
}

[$props, $deleted] = $prepare(['home_address' => "Street\nTown", 'home_address_city' => 'Town', 'home_address_state' => '']);
if ($props['postal_address'] !== "Street\r\nTown" || $props['city'] !== 'Town' || $props['street'] !== 'home_address-street' || !in_array('state', $deleted, true)) {
	throw new RuntimeException('Partial update lost or retained an incorrect mailing field');
}

[$props, $deleted] = $prepare(['other_address_city' => 'Elsewhere']);
if (array_intersect($fields, array_keys($props)) || array_intersect($fields, $deleted)) {
	throw new RuntimeException('An unselected address changed the mailing address');
}

[$props, $deleted] = $prepare(['mailing_address' => 2, 'business_address' => "Office\nCity"], false);
if ($props['postal_address'] !== "Office\r\nCity" || array_diff(array_slice($fields, 1), $deleted)) {
	throw new RuntimeException('Incorrect mailing address for a new contact');
}

[$props, $deleted] = $prepare(['mailing_address' => 0]);
if (array_diff($fields, $deleted)) {
	throw new RuntimeException('Clearing the selection left stale mailing properties');
}

echo "Contact mailing address checks passed\n";
