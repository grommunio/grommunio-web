<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

use PHPUnit\Framework\TestCase;

if (class_exists(TestCase::class)) {
	class_alias(TestCase::class, '\PHPUnit_Framework_TestCase');
}

if (!defined('OPENSSL_CONF_PATH')) {
	define('OPENSSL_CONF_PATH', '/etc/ssl/openssl.cnf');
}

abstract class SMIMETest extends PHPUnit_Framework_TestCase {}
