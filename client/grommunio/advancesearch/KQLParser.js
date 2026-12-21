/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.advancesearch');

/**
 * @class Grommunio.advancesearch.KQLParser
 * @singleton
 * @extends Object
 */
Grommunio.advancesearch.KQLParser = Ext.extend(Object, {
	lexer: null,

	/**
	 * The canonical KQL field names, in collision-priority order: when two
	 * fields would end up with the same localized alias, the one listed first
	 * keeps it.
	 * @property
	 * @type Array
	 */
	kqlKeys: ['subject', 'from', 'to', 'cc', 'bcc', 'body', 'sender', 'attachment', 'category', 'unread', 'type', 'date'],

	/**
	 * The subset of {@link #kqlKeys} that this parser turns into a restriction.
	 * 'unread', 'type' and 'date' are handled by the search tool box instead, so
	 * they must stay out of the lexer or {@link #isKqlQuery} would start
	 * reporting explicit syntax for queries that never used it.
	 * Kept in {@link #kqlKeys} order: several languages label 'from' and
	 * 'sender' identically, and the shared alias must resolve to the same field
	 * here as in the search field.
	 * @property
	 * @type Array
	 */
	restrictionKeys: ['subject', 'from', 'to', 'cc', 'bcc', 'body', 'sender', 'attachment', 'category'],

	/**
	 * The fields that take the words Outlook accepts for a keyword, by the name
	 * of the keyword in search_keywords.txt of gromox.
	 * @property
	 * @type Object
	 */
	searchKeywordFields: {
		'subject': 'subject',
		'from': 'from',
		'to': 'to',
		'cc': 'cc',
		'bcc': 'bcc',
		'body': 'body',
		'attachment': 'attachment',
		'attachmentnames': 'attachment',
		'category': 'category'
	},

	/**
	 * Characters that stop a translated label from being usable as a prefix:
	 * whitespace and the KQL operators would break the token, and the rest are
	 * regular expression metacharacters we would rather not see in an alias.
	 * @property
	 * @type RegExp
	 */
	unusableAliasRe: /[\s:=<>()[\]{}"'`|&!^$*?+\\/,;~%#@]/,

	/**
	 * Minimum length of a localized alias. Catalan, Spanish and Italian all
	 * translate "To" to a single letter, which is far too small a token to
	 * claim the prefix namespace with.
	 * @property
	 * @type Number
	 */
	minAliasLength: 2,

	keywordLabels: null,
	keywordAliasCache: null,
	keywordPatternCache: null,

	/**
	 * The user-visible label for every canonical field name. Also the source of
	 * the localized prefixes - see {@link #getKeywordAliasMap}.
	 * @return {Object} Map of canonical key to translated label
	 */
	getKeywordLabels: function() {
		if ( !this.keywordLabels ) {
			this.keywordLabels = {
				'subject': _('Subject'),
				'from': _('From'),
				'to': _('To'),
				'cc': _('Cc'),
				'bcc': _('Bcc'),
				'body': _('Body'),
				'sender': _('Sender'),
				'attachment': _('Attachment'),
				'category': _('Category'),
				'unread': _('Unread'),
				'type': _('Type'),
				'date': _('Date')
			};
		}

		return this.keywordLabels;
	},

	/**
	 * The words of search keywords that Outlook accepts in the language of the
	 * user, each mapping to the name of its keyword.
	 * @return {Object} Map of lower-cased word to keyword name
	 */
	getSearchKeywords: function() {
		if ( typeof container === 'undefined' ) {
			return {};
		}

		return container.getServerConfig().getSearchKeywords();
	},

	/**
	 * Whether a translated label can serve as a search prefix.
	 * @param {String} label The translated label
	 * @return {Boolean} True if it can be typed as "<label>:value"
	 */
	isUsableAlias: function(label) {
		if ( !label ) {
			return false;
		}

		var alias = String(label);
		if ( alias.length < this.minAliasLength || alias.length > 24 ) {
			return false;
		}
		// '-' is a boolean operator in its own right.
		if ( alias.charAt(0) === '-' ) {
			return false;
		}
		if ( this.unusableAliasRe.test(alias) ) {
			return false;
		}
		var upper = alias.toUpperCase();
		if ( upper === 'AND' || upper === 'OR' || upper === 'NOT' ) {
			return false;
		}

		return true;
	},

	/**
	 * Escapes a string for literal use inside a regular expression.
	 * @param {String} str The string to escape
	 * @return {String} The escaped string
	 */
	regExpEscape: function(str) {
		return String(str).replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
	},

	/**
	 * Every accepted spelling of a search prefix, mapped to its canonical field
	 * name, so that a German user can type "von:" and a French one "objet:"
	 * instead of the English "from:" and "subject:".
	 *
	 * The aliases are derived from the labels the UI already shows for each
	 * field, so no separate list has to be kept in step with the translations.
	 *
	 * Two rules keep this predictable:
	 *
	 * - The canonical English names are claimed first and are never
	 *   overwritten. Should some language translate one field's label to
	 *   another field's English name, the English meaning wins - queries are
	 *   stored and shared in canonical form, and silently repointing a prefix
	 *   at a different property would change what those stored queries mean.
	 * - Where two fields share a label, the one listed first in the given key
	 *   order keeps it, rather than whichever happened to be iterated last.
	 *
	 * @param {Array} keys (optional) The canonical keys to include
	 * @return {Object} Map of lower-cased alias to canonical key
	 */
	getKeywordAliasMap: function(keys) {
		keys = keys || this.kqlKeys;
		var cacheKey = keys.join('|');
		this.keywordAliasCache = this.keywordAliasCache || {};
		if ( this.keywordAliasCache[cacheKey] ) {
			return this.keywordAliasCache[cacheKey];
		}

		var labels = this.getKeywordLabels();
		var map = {};
		var i;

		for ( i = 0; i < keys.length; i++ ) {
			map[keys[i]] = keys[i];
		}

		for ( i = 0; i < keys.length; i++ ) {
			this.addAlias(map, labels[keys[i]], keys[i]);
		}

		// The words Outlook knows come after the labels of grommunio Web.
		var words = this.getSearchKeywords();
		for ( var word in words ) {
			if ( !Object.prototype.hasOwnProperty.call(words, word) ) {
				continue;
			}
			var key = this.searchKeywordFields[words[word]];
			if ( key && keys.indexOf(key) >= 0 ) {
				this.addAlias(map, word, key);
			}
		}

		this.keywordAliasCache[cacheKey] = map;
		return map;
	},

	/**
	 * Adds a spelling of a prefix to an alias map, unless the map has it
	 * already.
	 * @param {Object} map Map of lower-cased alias to canonical key
	 * @param {String} label The spelling
	 * @param {String} key The canonical key it stands for
	 * @private
	 */
	addAlias: function(map, label, key) {
		if ( !this.isUsableAlias(label) ) {
			return;
		}
		var hasOwn = Object.prototype.hasOwnProperty;
		var alias = String(label).toLowerCase();
		if ( !hasOwn.call(map, alias) ) {
			map[alias] = key;
		}
		// Spellings that are equally valid input but neither toLowerCase nor
		// the case-insensitive pattern arrives at by itself: the Turkish
		// dotted/dotless i pairs never fold to the ASCII i (the combining dot
		// is what a capital İ leaves behind in toLowerCase), and a Greek
		// final sigma is typed as a plain one as often as not.
		var variants = [
			alias.replace(/i̇/g, 'i').replace(/ı/g, 'i'),
			alias.replace(/i/g, 'İ'),
			alias.replace(/i/g, 'i̇'),
			alias.replace(/ς/g, 'σ')
		];
		for ( var v = 0; v < variants.length; v++ ) {
			if ( variants[v] !== alias && !hasOwn.call(map, variants[v]) ) {
				map[variants[v]] = key;
			}
		}
	},

	/**
	 * A regular expression alternation matching any accepted prefix spelling.
	 * Longest first, so the pattern stays correct even where one alias is a
	 * prefix of another - German "an" and "anhang", for instance.
	 * @param {Array} keys (optional) The canonical keys to include
	 * @return {String} The alternation, without the surrounding group
	 */
	getKeywordPattern: function(keys) {
		keys = keys || this.kqlKeys;
		var cacheKey = keys.join('|');
		this.keywordPatternCache = this.keywordPatternCache || {};
		if ( this.keywordPatternCache[cacheKey] ) {
			return this.keywordPatternCache[cacheKey];
		}

		var aliases = [];
		var map = this.getKeywordAliasMap(keys);
		for ( var alias in map ) {
			if ( Object.prototype.hasOwnProperty.call(map, alias) ) {
				aliases.push(alias);
			}
		}
		aliases.sort(function(a, b) {
			if ( a.length !== b.length ) {
				return b.length - a.length;
			}

			return a < b ? -1 : Number(a > b);
		});

		var escaped = [];
		for ( var i = 0; i < aliases.length; i++ ) {
			escaped.push(this.regExpEscape(aliases[i]));
		}

		this.keywordPatternCache[cacheKey] = escaped.join('|');
		return this.keywordPatternCache[cacheKey];
	},

	/**
	 * Resolves a typed prefix to its canonical field name.
	 * @param {String} word The prefix as typed, in any accepted spelling
	 * @param {Array} keys (optional) The canonical keys to consider
	 * @return {String/Boolean} The canonical key, or false if unrecognised
	 */
	resolveKeyword: function(word, keys) {
		if ( !word ) {
			return false;
		}

		var map = this.getKeywordAliasMap(keys);
		var raw = String(word);
		var hasOwn = Object.prototype.hasOwnProperty;
		// Own properties only, or 'toString:x' would resolve to a builtin.
		if ( hasOwn.call(map, raw) ) {
			return map[raw];
		}
		var lower = raw.toLowerCase();
		if ( hasOwn.call(map, lower) ) {
			return map[lower];
		}

		return false;
	},

	/**
	 * Removes "<prefix>:" from a query, whichever spelling was used. Intended
	 * for building a human-readable title out of a search string.
	 * @param {String} text The query
	 * @param {Array} keys (optional) The canonical keys to consider
	 * @return {String} The query without its prefixes
	 */
	stripKeywords: function(text, keys) {
		var pattern = this.getKeywordPattern(keys);
		// Not \b: it is defined over ASCII word characters and never fires in
		// front of, say, a Cyrillic alias. '+' and '-' are boolean operators.
		return String(text).replace(new RegExp('(^|[\\s(+-])(?:' + pattern + '):["\']?', 'gi'), '$1');
	},

	/**
	 * Creates a tokenizer with rules to split strings into KQL tokens.
	 * The tokenizer is an instance of Tokenizr.
	 * See {@link https://github.com/rse/tokenizr}
	 * @return {Tokenizr} The tokenizer
	 */
	getLexer: function() {
		if ( this.lexer ) {
			return this.lexer;
		}

		// eslint-disable-next-line no-undef
		this.lexer = new Tokenizr.Tokenizr();

		var self = this;
		var ops = [':', '=', '<>'];
		var boolOps = ['AND', 'OR', 'NOT', '+', '-'];

		var keyword = false;
		var keywordText = false;
		var operator = false;
		this.lexer.before(function(ctx, match, rule) {
			switch (rule.name) {
				case 'phrase':
				case 'word':
					if ( keyword === false ) {
						var op = match[1].toUpperCase();
					if ( boolOps.indexOf(op) > -1 ) {
						ctx.accept('operator', {op: op});
					} else if ( rule.name === 'word' && /^-[^-]/.test(match[1]) ) {
						// -foo excludes foo
						ctx.accept('operator', {op: '-'});
						ctx.accept(rule.name, match[1].substring(1));
					} else {
						ctx.accept(rule.name, match[1]);
					}
					} else {
						// We found an expression
						ctx.accept('expression', {key: keyword, op: operator, val: match[1]});
						keyword = false;
						keywordText = false;
						operator = false;
					}
					break;
			default:
				if ( keyword ) {
					// No value followed: degrade to the spelling the user
					// typed, not the canonical name they may never have seen.
					ctx.accept('word', keywordText);
					keyword = false;
					keywordText = false;
					operator = false;
				}
			}
		});

		this.lexer.rule(/\(/, function(ctx, match) {
			ctx.accept('parenthesis', 'open');
			ctx.push('parens');
		}, 'parens');
		this.lexer.rule('parens', /\)/, function(ctx, match) {
			ctx.accept('parenthesis', 'close');
			ctx.pop();
		}, 'parensclose');
		this.lexer.rule(new RegExp('(' + this.getKeywordPattern(this.restrictionKeys) + ')(' + ops.join('|') + ')', 'i'), function(ctx, match) {
			// Accept the localized spelling but hand the canonical name on, so
			// everything downstream - propMap included - is unaffected. A spelling
			// the case-insensitive pattern equates but the alias map does not know
			// is left to the word rule, as any other plain text.
			var resolved = self.resolveKeyword(match[1], self.restrictionKeys);
			if ( resolved === false ) {
				ctx.reject();
				return;
			}
			ctx.ignore();
			keyword = resolved;
			keywordText = match[1];
			operator = match[2];
		}, 'keyword');
		this.lexer.rule(/"(.*?)"/, function(ctx, match) {
			ctx.ignore();
		}, 'phrase');
		this.lexer.rule(this.getWordRuleRegExp(), function(ctx, match) {
			ctx.ignore();
		}, 'word');
		this.lexer.rule(/[ \t\r\n]+/, function(ctx, match) {
			ctx.ignore();
		}, 'whitespace');
		// Ignore anything else
		this.lexer.rule(/./, function(ctx, match) {
			ctx.ignore();
		});

		return this.lexer;
	},

	/**
	 * Builds the Regular Expression that will be used by the lexer to find 'words':
	 * anything up to white space or the KQL syntax characters ( ) and ".
	 *
	 * @return {RegExp} A regular expression object
	 */
	getWordRuleRegExp: function() {
		return /([^\s()"]+)/u;
	},

	/**
	 * Helper function to tokenize a string without explicitly
	 * creating a {@link getLexer lexer}
	 * @param {String} query
	 * @return {Array|Boolean} An array of token objects or false when no KQL tokens were found
	 */
	tokenize: function(query) {
		var lexer = this.getLexer();

		lexer.input(query);

		// Turn off debugging of the tokenizr library
		// Turn it on when needed during development
		lexer.debug(false);

		var tokens = lexer.tokens();

		if ( !this.isKqlQuery(tokens) ) {
			return false;
		}

		return tokens;
	},

	/**
	 * Scans the tokens to see if the tokenized query can be considered a KQL query.
	 * It is regarded as one when an expression or operator is found.
	 *
	 * @param {String|Array} tokens The search query, either tokenized or just a plain string
	 * @return {Boolean} True if the query is a KQL query, false otherwise
	 */
	isKqlQuery: function(tokens) {
		if ( typeof tokens === 'string' ) {
			return Boolean(this.tokenize(tokens));
		}

		if ( !Array.isArray(tokens) ) {
			return false;
		}


		tokens = this.normalize(tokens);

		var expressionOrOperatorFound = tokens.some(function(t) {
			return typeof t === 'object' && (t.type === 'expression' || t.type === 'subquery' || t.type === 'operator');
		});

		return expressionOrOperatorFound;
	},

	usesExplicitSyntax: function(tokens) {
		if ( typeof tokens === 'string' ) {
			tokens = this.tokenize(tokens);
		}

		if ( !Array.isArray(tokens) ) {
			return false;
		}

		return tokens.some(function(token) {
			if (!token || typeof token !== 'object') {
				return false;
			}

			if (token.type === 'operator') {
				var op = token.value && token.value.op;
				return op === 'AND' || op === 'OR' || op === 'NOT' || op === '+' || op === '-';
			}

			if (token.type === 'expression') {
				return true;
			}

			if (token.type === 'word' && typeof token.value === 'string') {
				return /^[+-]/.test(token.value);
			}

			return false;
		});
	},

	/**
	 * Normalize the tokens if necessary
	 * We want something like <expression> <operator> <expression> <operator> etc
	 * but users are allowed to omit the AND between expressions and NOT is a special
	 * operator that needs to be preceded by another operator.
	 * Query parts within parenthesis will be moved into a so-called 'subquery' token
	 *
	 * @param {Object[]} Array of token objects
	 */
	normalize: function(tokens) {
		// make sure we don't change the original tokens
		tokens = JSON.parse(JSON.stringify(tokens));

		// Convert plain words or quoted phrases into expressions that
		// search across all indexed fields. This allows queries like
		// "foo AND bar" without specifying a field name.
		tokens = tokens.map(function(token) {
			if ( token.type === 'word' || token.type === 'phrase' ) {
				return {
					type: 'expression',
					value: {key: 'any', op: ':', val: token.value}
				};
			}
			return token;
		});

		var t = [];
		var lastToken = null;
		while (tokens.length) {
			var token = tokens.shift();

			// First rewrite + to AND and - to NOT
			if ( token.type === 'operator') {
				if ( token.value.op === '+' ) {
					token.value.op = 'AND';
				} else if ( token.value.op === '-' ) {
					token.value.op = 'NOT';
				}
			}

			if ( token.type === 'operator' && token.value.op !== 'NOT' ) {
				if ( lastToken && (lastToken.type === 'expression' || lastToken.type === 'subquery') ) {
					// This is fine, add the token
					t.push(token);
				} else {
					// This is wrong. We'll should probably generate an error
					// Another option is to just drop this token. Let's do this
					// for now.
				}
			} else if ( token.type === 'operator' ) { // This is a NOT
				if ( lastToken && (lastToken.type === 'expression' || lastToken.type === 'subquery' || lastToken.type === 'parenthesis') ) {
					// An expression followed by a negated expression is regarded as joined
					// by an 'AND', so first push that
					t.push({type:'operator', value: {op: 'AND'}});
				}
				// We have a NOT, so we need an expression next and no NOT before this.
				if ( tokens.length && (tokens[0].type === 'operator' && tokens[0].value.op === 'NOT' ) ) {
					// Drop this NOT and the next one
					t.pop();
					tokens.shift();
				} else if ( tokens.length && (tokens[0].type === 'expression' || tokens[0].type === 'subquery' || (tokens[0].type === 'parenthesis' && tokens[0].value === 'open')) ) {
					tokens[0].negate = true;
				}
			} else if ( (token.type === 'expression' || token.type === 'subquery') ) {
				if ( lastToken && (lastToken.type === 'expression' || lastToken.type === 'subquery') ) {
					// An expression or subquery followed by an expression or subquery is
					// regarded as joined by an 'AND', so first push that
					t.push({type:'operator', value: {op: 'AND'}});
				}
				t.push(token);
			} else if ( token.type ==='parenthesis' && token.value === 'open' ) {
				// Find all tokens up till the closing parenthesis
				var subqueryTokens = [];
				var parensOpenCount = 1;
				while ( tokens.length && !(tokens[0].type === 'parenthesis' && tokens[0].value === 'close' && parensOpenCount === 1) ) {
					var tmpToken = tokens.shift();
					if ( tmpToken.type === 'parenthesis' && tmpToken.value === 'open' ) {
						parensOpenCount++;
					}
					if ( tmpToken.type === 'parenthesis' && tmpToken.value === 'close' ) {
						parensOpenCount--;
					}
					subqueryTokens.push(tmpToken);
				}
				if ( subqueryTokens.length === 0 || subqueryTokens[subqueryTokens.length -1].type === 'EOF') {
					// Something is wrong with the query! There is nothing in the parentheses or
					// we couldn't find the closing parenthesis. Let's just drop the subquery for now.
					// TODO: Show a message

				} else {
					// Create a subquery, but only if our subquery tokens contain more than one token.
					// Otherwise we can just drop the parenthesis
					subqueryTokens = this.normalize(subqueryTokens);
					if ( subqueryTokens.length > 1 ) {
						t.push({
							type: 'subquery',
							value: subqueryTokens,
							negate: token.negate
						});
					} else if (subqueryTokens.length === 1 ) {
						if ( token.negate ) {
							subqueryTokens[0].negate = !subqueryTokens[0].negate;
						}
						t.push(subqueryTokens[0]);
					}
				}
			}

			lastToken = t.length ? t[t.length - 1] : null;
		}

		// We can't end with an operator
		while ( t.length && t[t.length-1].type === 'operator' ) {
			t.pop();
		}

		return t;
	},

	/**
	 * Will process the tokens and move AND parts into subqueries.
	 * We now have tokens like <expression> OR <subquery> AND <expression>
	 * Since the AND takes presendence over OR we will move the AND with
	 * its expressions into a subquery so we will only have something like
	 * <expression> OR <subquery> OR <subquery>
	 * 					or
	 * <expression> AND <subquery> AND <subquery>
	 * (so only with the same operator)
	 * @param {Object[]} tokens Array of token objects
	 * @return {Object[]} Array of token objects
	 */
	flatten: function(tokens) {
		// Recursively flatten any existing subqueries first
		tokens.forEach(function(token) {
			if ( token.type === 'subquery' ) {
				token.value = this.flatten(token.value);
			}
		}, this);

		// Only need to flatten when both AND and OR are present
		var hasAnd = false;
		var hasOr = false;
		tokens.forEach(function(token) {
			if ( token.type === 'operator' ) {
				if ( token.value.op === 'AND' ) { hasAnd = true; }
				if ( token.value.op === 'OR' ) { hasOr = true; }
			}
		});
		if ( !hasAnd || !hasOr ) {
			return tokens;
		}

		// AND has higher precedence than OR, so split at OR boundaries
		// and wrap AND groups as subqueries
		var result = [];
		var currentGroup = [];

		tokens.forEach(function(token) {
			if ( token.type === 'operator' && token.value.op === 'OR' ) {
				if ( currentGroup.length > 1 ) {
					result.push({type: 'subquery', value: currentGroup});
				} else if ( currentGroup.length === 1 ) {
					result.push(currentGroup[0]);
				}
				result.push(token);
				currentGroup = [];
			} else {
				currentGroup.push(token);
			}
		});

		// Don't forget the last group
		if ( currentGroup.length > 1 ) {
			result.push({type: 'subquery', value: currentGroup});
		} else if ( currentGroup.length === 1 ) {
			result.push(currentGroup[0]);
		}

		return result;
	},

	/**
	 * Creates a restriction from a set of tokens
	 *
	 * @param {Array} tokens An array of token objects
	 * @return {Array} A Restriction array
	 */
	createTokenRestriction: function(tokens, anyFieldPreference) {
		tokens = this.flatten(this.normalize(tokens));

		var propMap = {
			subject: ['subject'],
			body: ['body'],
			sender: ['sender_name', 'sender_email_address', 'sent_representing_name', 'sent_representing_email_address'],
			from: ['sender_name', 'sender_email_address', 'sent_representing_name', 'sent_representing_email_address'],
			to: [{type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_TO}],
			cc: [{type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_CC}],
			bcc: [{type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_BCC}],
			category: ['categories'],
			attachment: [{type: 'attachment'}],
			// default search across multiple fields
			any: [
				'subject',
				'body',
				'sender_name',
				'sender_email_address',
				'sent_representing_name',
				'sent_representing_email_address',
				{type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_TO},
			{type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_CC},
			{type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_BCC}
			]
		};
		if (Ext.isArray(anyFieldPreference) && anyFieldPreference.length) {
			var anyFields = [];
			var seen = {};
			Ext.each(anyFieldPreference, function(field) {
				if (Ext.isEmpty(field)) {
					return;
				}
				var entry;
				switch (field) {
					case 'display_to':
						entry = {type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_TO};
						break;
					case 'display_cc':
						entry = {type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_CC};
						break;
					case 'display_bcc':
						entry = {type:'recipient', recipientType: Grommunio.core.mapi.RecipientType.MAPI_BCC};
						break;
					default:
						entry = field;
				}
				var key = Ext.isObject(entry) ? entry.type + ':' + entry.recipientType : entry;
				if (!seen[key]) {
					anyFields.push(entry);
					seen[key] = true;
				}
			});
			if (anyFields.length) {
				propMap.any = anyFields;
			}
		}
		var restrictions = [];

		// find the operator used in the restriction
		var op = tokens.filter(function(t) {
			return t.type === 'operator';
		});
		if ( op.length ) {
			op = op[0].value.op;
		} else {
			op = false;
		}

		tokens.forEach(function(token) {
			var curRes = [];
			if ( token.type === 'expression' ) {
				if ( !propMap[token.value.key] ) {
					return;
				}
				propMap[token.value.key].forEach(function(prop) {
					var r;
					if ( typeof prop === 'string' ) {
						r = this.createStringRestriction(prop, token.value.val);
					} else if ( typeof prop === 'object' && prop.type === 'recipient' ) {
						r = this.createRecipientRestriction(prop.recipientType, token.value.val);
					} else if ( typeof prop === 'object' && prop.type === 'attachment' ) {
						r = this.createAttachmentRestriction(token.value.val);
					}

					curRes.push(r);
				}, this);
			} else if ( token.type === 'subquery' ) {
				curRes.push(this.createTokenRestriction(token.value, anyFieldPreference));
			}

			if ( curRes.length === 0 ) {
				return;
			}

			if ( curRes.length > 1 ) {
				curRes = Grommunio.core.data.RestrictionFactory.createResOr(curRes);
			} else {
				curRes = curRes[0];
			}

			if ( token.negate ) {
				curRes = Grommunio.core.data.RestrictionFactory.createResNot(curRes);
			}

			restrictions.push(curRes);
		}, this);

		if ( restrictions.length === 0 ) {
			return false;
		}

		if ( op === 'OR' ) {
			restrictions = Grommunio.core.data.RestrictionFactory.createResOr(restrictions);
		} else {
			restrictions = Grommunio.core.data.RestrictionFactory.createResAnd(restrictions);
		}

		return restrictions;
	},

	/**
	 * Creates a text restriction on the given property
	 *
	 * @param {String} prop The property to set the restriction on
	 * @param {String} value The value the restriction will search for
	 * @return {Array} A Restriction array
	 */
	createStringRestriction: function(prop, value) {
		return Grommunio.core.data.RestrictionFactory.dataResContent(
			prop,
			Grommunio.core.mapi.Restrictions.FL_SUBSTRING | Grommunio.core.mapi.Restrictions.FL_IGNORECASE |
			Grommunio.core.mapi.Restrictions.FL_IGNORENONSPACE,
			value
		);
	},

	/**
	 * Creates a restriction on a recipient type
	 *
	 * @param {Number} recipientType The {@link Grommunio.core.mapi.RecipientType RecipientType}
	 * to put the restriction on
	 * @param {String} value The value the restriction will search for
	 * @return {Array} A Restriction array
	 */
	createRecipientRestriction: function(recipientType, value) {
		return Grommunio.core.data.RestrictionFactory.createResSubRestriction('PR_MESSAGE_RECIPIENTS',
			Grommunio.core.data.RestrictionFactory.createResAnd([
				Grommunio.core.data.RestrictionFactory.dataResProperty('PR_RECIPIENT_TYPE',
					Grommunio.core.mapi.Restrictions.RELOP_EQ,
					recipientType
				),
				Grommunio.core.data.RestrictionFactory.createResOr([
					this.createStringRestriction('PR_DISPLAY_NAME', value),
					this.createStringRestriction('PR_EMAIL_ADDRESS', value),
					this.createStringRestriction('PR_SMTP_ADDRESS', value)
				])
			])
		);
	},

	/**
	 * Creates a restriction on a attachment name
	 *
	 * @param {String} value The value the restriction will search for
	 * @return {Array} A Restriction array
	 */
	createAttachmentRestriction: function(value) {
		return Grommunio.core.data.RestrictionFactory.createResSubRestriction('PR_MESSAGE_ATTACHMENTS',
			this.createStringRestriction('PR_ATTACH_LONG_FILENAME', value)
		);
	}

});

Grommunio.advancesearch.KQLParser = new Grommunio.advancesearch.KQLParser();
