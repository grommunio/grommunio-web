<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Created by PhpStorm.
 * User: zdev
 * Date: 10.01.15
 * Time: 11:54.
 */

namespace Files\Core\Util;

class StringUtil {
	/**
	 * check if a string starts with a specific char.
	 *
	 * @static
	 *
	 * @param string $haystack
	 * @param string $needle
	 *
	 * @return bool true if $needle is found in $haystack
	 */
	public static function startsWith($haystack, $needle) {
		return !strncmp($haystack, $needle, strlen($needle));
	}

	/**
	 * check if a string ends with a specific char.
	 *
	 * @static
	 *
	 * @param string $haystack
	 * @param string $needle
	 *
	 * @return bool true if $haystack ends with $needle
	 */
	public static function endsWith($haystack, $needle) {
		$length = strlen($needle);
		if ($length == 0) {
			return true;
		}

		return substr($haystack, -$length) === $needle;
	}
}
