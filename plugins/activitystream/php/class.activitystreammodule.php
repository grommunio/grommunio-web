<?php

/*
 * SPDX-FileCopyrightText: Copyright 2026 WISE Group
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Activity Stream: one server rule in the Inbox moves bulk and mailing-list
 * mail to a folder of its own. Actions:
 *   status - state of the rule, its criteria and exceptions
 *   save   - create, change or remove the rule; other rules stay untouched
 *   runnow - apply the rule to mail already in the Inbox
 *            (move=false only counts, move=true moves in batches)
 * The rule is an ordinary RuleOrganizer rule, listed under Settings → Rules.
 */
class ActivityStreamModule extends Module {
	private const WORDS_BULK = ['List-Unsubscribe', 'Precedence: bulk'];
	private const WORDS_LIST = ['List-Id', 'Precedence: list'];

	private const ST_ENABLED = 0x0001;
	private const ST_EXIT_LEVEL = 0x0010;
	private const OP_MOVE = 1;

	private const PROPID_HEADERS = 0x007D;
	private const PROPID_TO_ME = 0x0057;
	private const PROPID_CC_ME = 0x0058;
	private const PROPID_SENDER_EMAIL = 0x0C1F;	// exceptions written by this module
	private const PROPID_SENDER_SEARCH_KEY = 0x0C1D;	// "sender address contains" of the rules dialog
	private const PROPID_FROM_EMAIL = 0x0065;

	private const EXCEPT_MAX = 100;
	private const PROPID_RECIPIENTS = 0x0E12;
	private const PROPID_SMTP = 0x39FE;
	private const PROPID_EMAIL = 0x3003;
	private const ALIAS_MAX = 50;

	/** @var null|string[] aliases of the account without the primary address */
	private $aliases = null;
	/** @var bool the rule was rewritten for new aliases in this request */
	private $refreshed = false;

	private const RUN_BATCH = 200;
	private const RUN_SECONDS = 20;	// per request; the client repeats it while mail is left

	public function execute() {
		foreach ($this->data as $actionType => $actionData) {
			try {
				switch ($actionType) {
					case 'status':
						$this->addActionData('status', $this->status());
						$GLOBALS['bus']->addData($this->getResponseData());
						break;

					case 'save':
						$this->save(is_array($actionData) ? $actionData : []);
						break;

					case 'runnow':
						$this->runNow(is_array($actionData) ? $actionData : []);
						break;

					default:
						$this->handleUnknownActionType($actionType);
				}
			}
			catch (MAPIException $e) {
				$this->sendFeedback(false, $this->errorDetailsFromException($e));
			}
		}
	}

	/* ---------------------------------------------------------------- status */

	private function status() {
		$store = $this->getStore();
		$inbox = mapi_msgstore_getreceivefolder($store);
		$ours = $this->ourRules($this->readRules($inbox));

		$st = [
			'exists' => false,
			'enabled' => false,
			'custom' => false,
			'bulk' => true,
			'list' => true,
			'notme' => false,
			'except' => [],
			'rule_name' => '',
			'folder' => '',
		];

		$folder = $this->findFolder($store);
		if ($folder !== null) {
			$st['folder'] = (string) $folder[PR_DISPLAY_NAME];
		}

		if (empty($ours)) {
			return $st;
		}

		$rule = $ours[0];
		$st['exists'] = true;
		$st['rule_name'] = (string) $rule[PR_RULE_NAME];
		$st['enabled'] = ((int) ($rule[PR_RULE_STATE] ?? 0) & self::ST_ENABLED) !== 0;

		$flags = $this->classify($rule[PR_RULE_CONDITION] ?? null);
		$move = $this->singleMove($rule[PR_RULE_ACTIONS] ?? null);
		if ($flags === null || $move === null || count($ours) > 1) {
			$st['custom'] = true;
		}
		else {
			// gromox marks "to me" only for the primary address; the rule carries the
			// aliases as well, so it is rewritten when the account's aliases changed
			if ($flags['notme'] && $st['enabled'] && !$this->refreshed &&
			    !self::sameList($flags['notme_aliases'], $this->myAliases())) {
				$this->refreshed = true;
				try {
					if ($this->writeRule(true, $flags, $flags['except']) === null) {
						return $this->status();
					}
				}
				catch (MAPIException $e) {
					$e->setHandled();
				}
			}
			unset($flags['notme_aliases'], $flags['words']);
			$st = array_merge($st, $flags);
		}

		if ($move !== null) {
			try {
				$target = mapi_msgstore_openentry($store, $move['folderentryid']);
				$props = mapi_getprops($target, [PR_DISPLAY_NAME]);
				if (isset($props[PR_DISPLAY_NAME])) {
					$st['folder'] = (string) $props[PR_DISPLAY_NAME];
				}
			}
			catch (MAPIException $e) {
				$e->setHandled();
			}
		}

		return $st;
	}

	/* ------------------------------------------------------------------ save */

	private function save(array $data) {
		$enabled = !empty($data['enabled']);
		$flags = [
			'bulk' => !empty($data['bulk']),
			'list' => !empty($data['list']),
			'notme' => !empty($data['notme']),
		];

		if ($enabled && !in_array(true, $flags, true)) {
			$this->fail('need_one');

			return;
		}

		$bad = null;
		$except = self::parseExceptions($data['except'] ?? [], $bad);
		if ($bad !== null) {
			$this->fail('bad_except', $bad);

			return;
		}

		if ($this->writeRule($enabled, $flags, $except) !== null) {
			$this->fail('custom');

			return;
		}

		$this->addActionData('status', $this->status());
		$GLOBALS['bus']->addData($this->getResponseData());
	}

	/**
	 * Replace our rule in place; turned off, it stays disabled with its criteria.
	 * Returns null, or 'custom' when the rule was edited by hand and is left alone.
	 */
	private function writeRule($enabled, array $flags, array $except) {
		$store = $this->getStore();
		$inbox = mapi_msgstore_getreceivefolder($store);
		$lock = $this->lock();

		try {
			$ours = $this->ourRules($this->readRules($inbox));

			// A rule edited by hand (own conditions, exceptions or actions) is left alone.
			if (count($ours) > 1 || (count($ours) === 1 &&
			    ($this->classify($ours[0][PR_RULE_CONDITION] ?? null) === null ||
			     $this->singleMove($ours[0][PR_RULE_ACTIONS] ?? null) === null))) {
				return 'custom';
			}

			$rows = [];
			foreach ($ours as $row) {
				$rows[] = ['rowflags' => ROW_REMOVE, 'properties' => $row];
			}

			if ($enabled || (!empty($ours) && in_array(true, $flags, true))) {
				$actions = null;
				if (!empty($ours)) {
					$name = (string) $ours[0][PR_RULE_NAME];
					// keep the folder the rule moves to, unless that folder is gone
					$move = $this->singleMove($ours[0][PR_RULE_ACTIONS]);
					if (!$enabled || $this->folderExists($store, $move['folderentryid'])) {
						$actions = $ours[0][PR_RULE_ACTIONS];
					}
				}
				else {
					$name = _('Activity Stream');
				}
				if ($actions === null) {
					$target = $this->ensureFolder($store, _('Activity Stream'));
					$actions = [[
						'action' => self::OP_MOVE,
						'flags' => 0,
						'flavor' => 0,
						'storeentryid' => $target[PR_STORE_ENTRYID],
						'folderentryid' => $target[PR_ENTRYID],
					]];
				}

				$rule = [
					PR_RULE_ID => 0,
					PR_RULE_NAME => $name,
					PR_RULE_PROVIDER => 'RuleOrganizer',
					PR_RULE_STATE => ($enabled ? self::ST_ENABLED : 0) | self::ST_EXIT_LEVEL,
					PR_RULE_LEVEL => 0,
					PR_RULE_CONDITION => $this->buildCondition($flags, $except),
					PR_RULE_ACTIONS => $actions,
				];
				$rule[PR_RULE_PROVIDER_DATA] = pack('VVa*', 1, 0, Conversion::UnixTimeToCOleDateTime(time()));
				// keep the position of a replaced rule; a new rule goes to the end
				if (!empty($ours) && isset($ours[0][PR_RULE_SEQUENCE])) {
					$rule[PR_RULE_SEQUENCE] = (int) $ours[0][PR_RULE_SEQUENCE];
				}
				$rows[] = ['rowflags' => ROW_ADD, 'properties' => $rule];
			}

			if (!empty($rows)) {
				mapi_folder_modifyrules($inbox, $rows);
				$this->deleteOLClientRules($inbox);
			}
		}
		finally {
			$lock->close();
		}

		return null;
	}

	/* ---------------------------------------------------------------- runnow */

	/**
	 * Apply the saved rule to mail already in the Inbox: same condition, same
	 * target folder. Moves in batches until RUN_SECONDS is used up and reports
	 * what is left, so the client calls again for a large Inbox.
	 */
	private function runNow(array $data) {
		$store = $this->getStore();
		$inbox = mapi_msgstore_getreceivefolder($store);
		$ours = $this->ourRules($this->readRules($inbox));
		if (count($ours) !== 1 || ((int) ($ours[0][PR_RULE_STATE] ?? 0) & self::ST_ENABLED) === 0) {
			$this->fail('no_rule');

			return;
		}
		$rule = $ours[0];
		$action = $this->singleMove($rule[PR_RULE_ACTIONS] ?? null);
		if ($action === null || empty($rule[PR_RULE_CONDITION]) || !$this->folderExists($store, $action['folderentryid'])) {
			$this->fail('custom');

			return;
		}
		$target = mapi_msgstore_openentry($store, $action['folderentryid']);
		$condition = $rule[PR_RULE_CONDITION];

		$left = $this->countMatching($inbox, $condition);
		$moved = 0;
		$stuck = false;
		$start = time();
		if (!empty($data['move'])) {
			while ($left > 0 && time() - $start < self::RUN_SECONDS) {
				$table = mapi_folder_getcontentstable($inbox);
				mapi_table_restrict($table, $condition, TBL_BATCH);
				$rows = mapi_table_queryrows($table, [PR_ENTRYID], 0, self::RUN_BATCH);
				if (empty($rows)) {
					break;
				}
				$ids = [];
				foreach ($rows as $row) {
					$ids[] = $row[PR_ENTRYID];
				}
				mapi_folder_copymessages($inbox, $ids, $target, MESSAGE_MOVE);

				$after = $this->countMatching($inbox, $condition);
				if ($after >= $left) {
					$stuck = true;	// nothing left the Inbox, do not loop
					break;
				}
				$moved += $left - $after;
				$left = $after;
			}
		}

		$props = mapi_getprops($target, [PR_DISPLAY_NAME]);
		$this->addActionData('runnow', [
			'moved' => $moved,
			'remaining' => $left,
			'stuck' => $stuck,
			'folder' => (string) ($props[PR_DISPLAY_NAME] ?? ''),
		]);
		$GLOBALS['bus']->addData($this->getResponseData());
	}

	private function countMatching($folder, $condition) {
		$table = mapi_folder_getcontentstable($folder);
		mapi_table_restrict($table, $condition, TBL_BATCH);

		return (int) mapi_table_getrowcount($table);
	}

	/* ------------------------------------------------------------- condition */

	private function buildCondition(array $flags, array $except = []) {
		$words = [];
		if ($flags['bulk']) {
			$words = array_merge($words, self::WORDS_BULK);
		}
		if ($flags['list']) {
			$words = array_merge($words, self::WORDS_LIST);
		}

		$headers = PR_TRANSPORT_MESSAGE_HEADERS;
		$or = [];
		foreach ($words as $word) {
			$or[] = [RES_CONTENT, [
				FUZZYLEVEL => FL_SUBSTRING | FL_IGNORECASE,
				ULPROPTAG => $headers,
				VALUE => [$headers => $word],
			]];
		}

		if ($flags['notme']) {
			$toMe = PR_MESSAGE_TO_ME;
			$ccMe = PR_MESSAGE_CC_ME;
			// NOT (to me) AND NOT (cc me); delivery stores these flags only when true
			$notme = [
				[RES_NOT, [[RES_PROPERTY, [RELOP => RELOP_EQ, ULPROPTAG => $toMe, VALUE => [$toMe => true]]]]],
				[RES_NOT, [[RES_PROPERTY, [RELOP => RELOP_EQ, ULPROPTAG => $ccMe, VALUE => [$ccMe => true]]]]],
			];
			// ... AND NOT (an alias of the account is among the To/Cc recipients):
			// gromox sets the flags above only for the primary address
			$aliases = $this->myAliases();
			if (!empty($aliases)) {
				$recips = PR_MESSAGE_RECIPIENTS;
				$any = [];
				foreach ($aliases as $alias) {
					foreach ([PR_SMTP_ADDRESS, PR_EMAIL_ADDRESS] as $tag) {
						$any[] = [RES_CONTENT, [
							FUZZYLEVEL => FL_FULLSTRING | FL_IGNORECASE,
							ULPROPTAG => $tag,
							VALUE => [$tag => $alias],
						]];
					}
				}
				$notme[] = [RES_NOT, [[RES_SUBRESTRICTION, [ULPROPTAG => $recips, RESTRICTION => [RES_OR, $any]]]]];
			}
			$or[] = [RES_AND, $notme];
		}

		$criteria = count($or) === 1 ? $or[0] : [RES_OR, $or];
		if (empty($except)) {
			return $criteria;
		}

		// AND [ criteria, NOT (From or Sender address contains any of the exceptions) ], the shape
		// of a rule with an exception in the rules dialog (exceptions are RES_NOT parts of the AND).
		// Both addresses: newsletters sent through a mailing service often have Sender = the service.
		$tags = [
			PR_SENT_REPRESENTING_EMAIL_ADDRESS,
			PR_SENDER_EMAIL_ADDRESS,
		];
		$ex = [];
		foreach ($except as $word) {
			foreach ($tags as $tag) {
				$ex[] = [RES_CONTENT, [
					FUZZYLEVEL => FL_SUBSTRING | FL_IGNORECASE,
					ULPROPTAG => $tag,
					VALUE => [$tag => $word],
				]];
			}
		}

		return [RES_AND, [$criteria, [RES_NOT, [count($ex) === 1 ? $ex[0] : [RES_OR, $ex]]]]];
	}

	/**
	 * Criteria and exceptions of a condition built by this module (or the same shape
	 * built in the rules dialog), or null when it has parts this widget does not manage.
	 */
	private function classify($res) {
		$flags = ['bulk' => false, 'list' => false, 'notme' => false, 'except' => [], 'notme_aliases' => [], 'words' => []];

		if (is_array($res) && ($res[0] ?? null) === RES_AND) {
			$kids = self::children($res[1] ?? null);
			if (!$this->isNotMe($kids)) {
				$rest = [];
				foreach ($kids as $kid) {
					$words = $this->senderException($kid);
					if ($words === null) {
						$rest[] = $kid;
					}
					else {
						$flags['except'] = array_merge($flags['except'], $words);
					}
				}
				if (!empty($flags['except'])) {
					if (count($rest) !== 1) {
						return null;
					}
					$flags['except'] = array_values(array_unique($flags['except']));
					$res = $rest[0];
				}
			}
		}

		return $this->walk($res, $flags) ? $flags : null;
	}

	/**
	 * Words of an exception "sender address contains …": RES_NOT over one RES_CONTENT
	 * or an OR of them on the sender address (this module) or the sender search key
	 * (rules dialog). Null for anything else.
	 */
	private function senderException($res) {
		if (!is_array($res) || ($res[0] ?? null) !== RES_NOT) {
			return null;
		}
		$inner = self::children($res[1] ?? null);
		if (count($inner) !== 1 || !is_array($inner[0])) {
			return null;
		}
		$list = ($inner[0][0] ?? null) === RES_OR ? self::children($inner[0][1] ?? null) : [$inner[0]];
		$words = [];
		foreach ($list as $c) {
			if (!is_array($c) || ($c[0] ?? null) !== RES_CONTENT || !is_array($c[1] ?? null) || !is_array($c[1][VALUE] ?? null)) {
				return null;
			}
			$id = self::propId($c[1][ULPROPTAG] ?? 0);
			if (!in_array($id, [self::PROPID_SENDER_EMAIL, self::PROPID_SENDER_SEARCH_KEY, self::PROPID_FROM_EMAIL], true)) {
				return null;
			}
			$word = self::lc(trim((string) reset($c[1][VALUE])));
			if ($word === '') {
				return null;
			}
			$words[] = $word;
		}

		return empty($words) ? null : array_values(array_unique($words));
	}

	/**
	 * Exception list from the client (text with one entry per line, or a list):
	 * e-mail addresses, domains or parts of them, lower case, without duplicates.
	 * $bad gets the first entry that is not a plausible address part.
	 */
	private static function parseExceptions($value, &$bad) {
		$bad = null;
		$parts = is_array($value) ? $value : preg_split('/[\s,;]+/u', (string) $value);
		$out = [];
		foreach ($parts as $part) {
			$word = self::lc(trim((string) $part, " \t\r\n<>\"'"));
			if ($word === '') {
				continue;
			}
			if (strlen($word) > 254 || !preg_match('/^[\p{L}\p{N}.!#$%&*+\/=?^_`{|}~@-]+$/u', $word)) {
				$bad = $word;

				return [];
			}
			$out[$word] = true;
		}
		if (count($out) > self::EXCEPT_MAX) {
			$bad = 'max ' . self::EXCEPT_MAX;

			return [];
		}

		return array_keys($out);
	}

	private function walk($res, array &$flags) {
		if (!is_array($res) || !isset($res[0]) || !is_int($res[0])) {
			return false;
		}
		$body = $res[1] ?? null;

		switch ($res[0]) {
			case RES_OR:
				$kids = self::children($body);
				if (empty($kids)) {
					return false;
				}
				foreach ($kids as $kid) {
					if (!$this->walk($kid, $flags)) {
						return false;
					}
				}

				return true;

			case RES_AND:
				$kids = self::children($body);
				$aliases = $this->notMeAliases($kids);
				if ($aliases !== null) {
					$flags['notme'] = true;
					$flags['notme_aliases'] = $aliases;

					return true;
				}

				return count($kids) === 1 && $this->walk($kids[0], $flags);

			case RES_CONTENT:
				if (!is_array($body) || self::propId($body[ULPROPTAG] ?? 0) !== self::PROPID_HEADERS ||
				    !is_array($body[VALUE] ?? null)) {
					return false;
				}
				$word = self::lc(reset($body[VALUE]));
				$flags['words'][] = $word;
				if (in_array($word, array_map([self::class, 'lc'], self::WORDS_BULK), true)) {
					$flags['bulk'] = true;

					return true;
				}
				if (in_array($word, array_map([self::class, 'lc'], self::WORDS_LIST), true)) {
					$flags['list'] = true;

					return true;
				}

				return false;
		}

		return false;
	}

	private function isNotMe(array $kids) {
		return $this->notMeAliases($kids) !== null;
	}

	/**
	 * Parts of AND for "not to me": NOT to-me, NOT cc-me and optionally NOT (an alias
	 * among the recipients). Returns the aliases in the rule (maybe none), or null.
	 */
	private function notMeAliases(array $kids) {
		if (count($kids) !== 2 && count($kids) !== 3) {
			return null;
		}
		$ids = [];
		$aliases = [];
		foreach ($kids as $kid) {
			if (!is_array($kid) || ($kid[0] ?? null) !== RES_NOT) {
				return null;
			}
			$inner = self::children($kid[1] ?? null);
			if (count($inner) !== 1 || !is_array($inner[0])) {
				return null;
			}
			if (($inner[0][0] ?? null) === RES_PROPERTY) {
				$ids[] = self::propId($inner[0][1][ULPROPTAG] ?? 0);
				continue;
			}
			$found = $this->recipientAliases($inner[0]);
			if ($found === null || !empty($aliases)) {
				return null;
			}
			$aliases = $found;
		}
		sort($ids);
		if ($ids !== [self::PROPID_TO_ME, self::PROPID_CC_ME]) {
			return null;
		}

		return $aliases;
	}

	/** Addresses of RES_SUBRESTRICTION(recipients, OR of address equals …), or null. */
	private function recipientAliases($res) {
		if (($res[0] ?? null) !== RES_SUBRESTRICTION || !is_array($res[1] ?? null) ||
		    self::propId($res[1][ULPROPTAG] ?? 0) !== self::PROPID_RECIPIENTS) {
			return null;
		}
		$sub = $res[1][RESTRICTION] ?? null;
		$list = is_array($sub) && ($sub[0] ?? null) === RES_OR ? self::children($sub[1] ?? null) : [$sub];
		$out = [];
		foreach ($list as $c) {
			if (!is_array($c) || ($c[0] ?? null) !== RES_CONTENT || !is_array($c[1] ?? null) || !is_array($c[1][VALUE] ?? null) ||
			    !in_array(self::propId($c[1][ULPROPTAG] ?? 0), [self::PROPID_SMTP, self::PROPID_EMAIL], true)) {
				return null;
			}
			$out[self::lc(trim((string) reset($c[1][VALUE])))] = true;
		}
		unset($out['']);

		return empty($out) ? null : array_keys($out);
	}

	/**
	 * SMTP aliases of the logged-in account (address book proxy addresses without
	 * the primary address), lower case. Empty when the address book does not say.
	 */
	private function myAliases() {
		if ($this->aliases !== null) {
			return $this->aliases;
		}
		$this->aliases = [];
		try {
			$ab = $GLOBALS['mapisession']->getAddressbook();
			$user = mapi_ab_openentry($ab, $GLOBALS['mapisession']->getUserEntryID());
			$smtp = PR_SMTP_ADDRESS;
			$proxy = PR_EMS_AB_PROXY_ADDRESSES;
			$props = mapi_getprops($user, [$smtp, $proxy]);
			$primary = self::lc(trim((string) ($props[$smtp] ?? '')));
			$out = [];
			foreach ((array) ($props[$proxy] ?? []) as $entry) {
				if (strncasecmp((string) $entry, 'smtp:', 5) !== 0) {
					continue;
				}
				$addr = self::lc(trim(substr((string) $entry, 5)));
				if ($addr !== '' && $addr !== $primary) {
					$out[$addr] = true;
				}
			}
			$this->aliases = array_slice(array_keys($out), 0, self::ALIAS_MAX);
		}
		catch (MAPIException $e) {
			$e->setHandled();
		}
		catch (Throwable $e) {
			error_log('activitystream: aliases: ' . $e->getMessage());
		}

		return $this->aliases;
	}

	private static function sameList(array $a, array $b) {
		$a = array_values(array_unique($a));
		$b = array_values(array_unique($b));
		sort($a);
		sort($b);

		return $a === $b;
	}

	/** Body of RES_AND/RES_OR/RES_NOT as a list of restrictions. */
	private static function children($body) {
		if (!is_array($body) || empty($body)) {
			return [];
		}
		if (isset($body[0]) && is_int($body[0])) {
			return [$body];	// a single restriction instead of a list
		}

		return array_values($body);
	}

	/** The OP_MOVE action when it is the only action of the rule, else null. */
	private function singleMove($actions) {
		if (!is_array($actions) || count($actions) !== 1) {
			return null;
		}
		$action = reset($actions);
		if (!is_array($action) || (int) ($action['action'] ?? -1) !== self::OP_MOVE || empty($action['folderentryid'])) {
			return null;
		}

		return $action;
	}

	/* ----------------------------------------------------------------- rules */

	private function readRules($inbox) {
		$table = mapi_folder_getrulestable($inbox);
		mapi_table_restrict($table, [RES_CONTENT, [
			FUZZYLEVEL => FL_PREFIX | FL_IGNORECASE,
			ULPROPTAG => PR_RULE_PROVIDER,
			VALUE => [PR_RULE_PROVIDER => 'RuleOrganizer'],
		]], TBL_BATCH);
		mapi_table_sort($table, [PR_RULE_SEQUENCE => TABLE_SORT_ASCEND], TBL_BATCH);

		return mapi_table_queryallrows($table, array_values($GLOBALS['properties']->getRulesProperties()));
	}

	private function ourRules(array $rows) {
		$names = self::names();
		$ours = [];
		foreach ($rows as $row) {
			if (isset($row[PR_RULE_NAME]) && in_array(self::lc($row[PR_RULE_NAME]), $names, true) ||
			    $this->isOurRule($row)) {
				$ours[] = $row;
			}
		}

		return $ours;
	}

	/** A rule as this module writes it, named in another language. */
	private function isOurRule(array $row) {
		$flags = $this->classify($row[PR_RULE_CONDITION] ?? null);
		if ($flags === null || $this->singleMove($row[PR_RULE_ACTIONS] ?? null) === null) {
			return false;
		}
		$words = array_merge($flags['bulk'] ? self::WORDS_BULK : [], $flags['list'] ? self::WORDS_LIST : []);

		return self::sameList(array_map([self::class, 'lc'], $words), $flags['words']);
	}

	/**
	 * Same as RulesModule::deleteOLClientRules: Outlook keeps a copy of the rules
	 * (IPM.RuleOrganizer) and asks which set to keep when the server rules change.
	 */
	private function deleteOLClientRules($inbox) {
		$table = mapi_folder_getcontentstable($inbox, MAPI_ASSOCIATED);
		mapi_table_restrict($table, [RES_CONTENT, [
			FUZZYLEVEL => FL_FULLSTRING | FL_IGNORECASE,
			ULPROPTAG => PR_MESSAGE_CLASS,
			VALUE => [PR_MESSAGE_CLASS => 'IPM.RuleOrganizer'],
		]]);
		$rows = mapi_table_queryallrows($table, [PR_ENTRYID]);
		$ids = [];
		foreach ($rows as $row) {
			$ids[] = $row[PR_ENTRYID];
		}
		if (!empty($ids)) {
			mapi_folder_deletemessages($inbox, $ids);
		}
	}

	/** The lock RulesModule takes, so a save there and here never interleave. */
	private function lock() {
		$id = strtolower((string) $GLOBALS['mapisession']->getDefaultMessageStoreEntryId());
		$lock = new State('rules-write', 'store_' . hash('sha256', $id));
		if (!$lock->open()) {
			throw new MAPIException('Unable to lock the mail filters', MAPI_E_BUSY);
		}

		return $lock;
	}

	/* --------------------------------------------------------------- folders */

	private function getStore() {
		return $GLOBALS['mapisession']->getDefaultMessageStore();
	}

	/** Top-level folder with one of the known names, or null. */
	private function findFolder($store) {
		$props = mapi_getprops($store, [PR_IPM_SUBTREE_ENTRYID]);
		$root = mapi_msgstore_openentry($store, $props[PR_IPM_SUBTREE_ENTRYID]);
		$rows = mapi_table_queryallrows(mapi_folder_gethierarchytable($root), [PR_ENTRYID, PR_STORE_ENTRYID, PR_DISPLAY_NAME]);
		$names = self::names();
		foreach ($rows as $row) {
			if (isset($row[PR_DISPLAY_NAME]) && in_array(self::lc($row[PR_DISPLAY_NAME]), $names, true)) {
				return $row;
			}
		}

		return null;
	}

	private function folderExists($store, $entryid) {
		try {
			$folder = mapi_msgstore_openentry($store, $entryid);
			$props = mapi_getprops($folder, [PR_PARENT_ENTRYID]);

			return isset($props[PR_PARENT_ENTRYID]);
		}
		catch (MAPIException $e) {
			$e->setHandled();

			return false;
		}
	}

	/**
	 * PR_ENTRYID and PR_STORE_ENTRYID (as a rule created in the rules dialog uses them)
	 * of the activity stream folder, created at the top level when missing.
	 */
	private function ensureFolder($store, $name) {
		$found = $this->findFolder($store);
		if ($found !== null) {
			if (empty($found[PR_STORE_ENTRYID])) {
				$found += mapi_getprops(mapi_msgstore_openentry($store, $found[PR_ENTRYID]), [PR_STORE_ENTRYID]);
			}

			return $found;
		}

		$storeProps = mapi_getprops($store, [PR_IPM_SUBTREE_ENTRYID]);
		$root = mapi_msgstore_openentry($store, $storeProps[PR_IPM_SUBTREE_ENTRYID]);
		$folder = mapi_folder_createfolder($root, $name, '', OPEN_IF_EXISTS, FOLDER_GENERIC);
		mapi_setprops($folder, [PR_CONTAINER_CLASS => 'IPF.Note']);
		$props = mapi_getprops($folder, [PR_ENTRYID, PR_STORE_ENTRYID]);

		// tell the folder tree, as HierarchyModule::addFolder does
		$notify = $props;
		$notify[PR_ENTRYID] = $storeProps[PR_IPM_SUBTREE_ENTRYID];
		$GLOBALS['bus']->notify(bin2hex((string) $storeProps[PR_IPM_SUBTREE_ENTRYID]), OBJECT_SAVE, $notify);

		return $props;
	}

	/* --------------------------------------------------------------- helpers */

	/**
	 * @param string $code   need_one, bad_except, custom or no_rule; the client has the texts
	 * @param string $detail the refused exception for bad_except
	 */
	private function fail($code, $detail = '') {
		$this->sendFeedback(false, [
			'type' => ERROR_GROMMUNIO,
			'info' => ['code' => $code, 'display_message' => $detail],
		]);
	}

	/**
	 * Names of the rule and the folder: the translated one, which a new rule
	 * and folder get, and the English one, lower case.
	 */
	private static function names() {
		return array_values(array_unique([self::lc(_('Activity Stream')), 'activity stream']));
	}

	private static function propId($tag) {
		return ((int) $tag >> 16) & 0xFFFF;
	}

	private static function lc($s) {
		return mb_strtolower((string) $s, 'UTF-8');
	}
}
