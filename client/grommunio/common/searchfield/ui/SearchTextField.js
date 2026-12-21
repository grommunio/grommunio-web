/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.ns('Grommunio.common.searchfield.ui');

/**
 * @class Grommunio.common.searchfield.ui.SearchTextField
 * @extends Ext.form.TextField
 * @xtype grommunio.searchtextfield
 *
 * Token-based search input. The original {@code <input>} is hidden and replaced
 * by a composite container that renders KQL prefixes as visual chiplets with
 * inline value inputs. A tail input at the end accepts new text and auto-converts
 * KQL patterns (e.g. typing "from:") into chips.
 *
 * The hidden input always holds the full KQL query string so that
 * {@link #getValue} returns what the server expects.
 *
 * #dependsFile client/grommunio/common/searchfield/ui/SearchDropdownPanel.js
 * #dependsFile client/grommunio/advancesearch/KQLParser.js
 */
Grommunio.common.searchfield.ui.SearchTextField = Ext.extend(Ext.form.TextField, {

	/**
	 * @cfg {String} searchIndicatorClass CSS class applied during active search.
	 */
	searchIndicatorClass: 'grommunio-tbar-loading',

	/**
	 * @cfg {Boolean} searchPanelRendered Whether the search content panel is open.
	 */
	searchPanelRendered: false,

	/**
	 * The dropdown panel instance.
	 * @property
	 * @type Grommunio.common.searchfield.ui.SearchDropdownPanel
	 */
	dropdownPanel: null,

	/**
	 * Whether the dropdown is being interacted with (prevents blur-hide).
	 * @property
	 * @type Boolean
	 */
	dropdownInteracting: false,

	/**
	 * Ordered array of token objects.
	 * Each token: { type: 'filter'|'operator'|'text', key: String, value: String }
	 * @property
	 * @type Array
	 */
	tokens: null,

	/**
	 * Index of the token currently being edited inline, or -1 if none.
	 * @property
	 * @type Number
	 */
	editingTokenIndex: -1,

	/**
	 * The visible container that replaces the hidden input.
	 * @property
	 * @type Ext.Element
	 */
	tokenWrapEl: null,

	/**
	 * The input at the end of the token container for new text.
	 * @property
	 * @type Ext.Element
	 */
	tailInputEl: null,

	/**
	 * Display labels for filter keys.
	 * @property
	 * @type Object
	 */
	filterLabels: null,

	/**
	 * Supported KQL field names. Set from
	 * {@link Grommunio.advancesearch.KQLParser#kqlKeys} so the field list and the
	 * prefixes the parser accepts cannot drift apart.
	 * @property
	 * @type Array
	 */
	kqlFields: null,

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		Ext.apply(config, {
			validationEvent: false,
			validateOnBlur: false,
			cls: 'k-search-input',
			ref: 'searchTextField',
			enableKeyEvents: true
		});

		this.tokens = [];
		this.kqlFields = Grommunio.advancesearch.KQLParser.kqlKeys.slice(0);
		this.filterLabels = Grommunio.advancesearch.KQLParser.getKeywordLabels();

		this.addEvents(
			'beforestart',
			'start',
			'beforestop',
			'stop',
			/**
			 * @event chipchange
			 * Fired when filter/operator tokens are added or removed.
			 * @param {Grommunio.common.searchfield.ui.SearchTextField} field
			 * @param {Array} chips Current array of filter chip objects
			 */
			'chipchange'
		);

		Grommunio.common.searchfield.ui.SearchTextField.superclass.constructor.call(this, config);
	},

	/**
	 * @override
	 */
	initComponent: function()
	{
		Grommunio.common.searchfield.ui.SearchTextField.superclass.initComponent.call(this);
		this.on('afterrender', this.onAfterRenderSearch, this);
	},

	/**
	 * After the Ext field renders, hide its native input and build the
	 * composite token input on top of it.
	 * @private
	 */
	onAfterRenderSearch: function()
	{
		// Hide the native input — it becomes the KQL value store
		this.el.setDisplayed(false);

		// Build the visible token container as a sibling inside x-form-field-wrap
		this.tokenWrapEl = Ext.DomHelper.insertAfter(this.el.dom, {
			tag: 'div',
			cls: 'k-search-token-input',
			role: 'search',
			cn: [{
				tag: 'input',
				type: 'text',
				cls: 'k-search-tail-input',
				autocomplete: 'off',
				'aria-label': _('Search')
			},{
				tag: 'span',
				cls: 'k-search-submit-btn',
				title: _('Search'),
				role: 'button',
				'aria-label': _('Search'),
				html: '&#9166;'
			}]
		}, true);

		this.tailInputEl = this.tokenWrapEl.child('.k-search-tail-input');

		// Takes the place of the magnifier while the field has content
		this.clearBtnEl = Ext.DomHelper.insertFirst(this.tokenWrapEl, {
			tag: 'span',
			cls: 'k-search-clear-btn',
			role: 'button',
			tabindex: '0',
			title: _('Clear search'),
			'aria-label': _('Clear search'),
			html: '&times;'
		}, true);
		this.clearBtnEl.on('mousedown', function(e) { e.preventDefault(); });
		this.clearBtnEl.on('click', function(e) {
			e.stopEvent();
			this.clearSearch();
		}, this);
		this.clearBtnEl.on('keydown', function(e) {
			if (e.getKey() === e.ENTER || e.getKey() === e.SPACE) {
				e.stopEvent();
				this.clearSearch();
			}
		}, this);
		this.tailInputEl.set({ placeholder: _('Search\u2026') });

		// Search submit button
		this.submitBtnEl = this.tokenWrapEl.child('.k-search-submit-btn');
		this.submitBtnEl.on('click', function() {
			if (this.tailInputEl.dom.value.trim()) {
				this.commitTailInput();
			}
			this.hideDropdown();
			this.syncHiddenInput();
			this.fireEvent('chipchange', this, this.getFilterChips());
			var textValue = this.buildQuery().trim();
			var specialCharsFilter = /[#$%^&*)(]/g;
			if ((Ext.isEmpty(textValue) && !this.hasVirtualTokens()) || textValue.match(specialCharsFilter)) {
				this.stopSearch();
			} else {
				this.onTriggerClick();
			}
		}, this);
		this.submitBtnEl.on('mousedown', function(e) { e.preventDefault(); }, this);
		this.submitBtnEl.set({ 'tabindex': '0' });
		this.submitBtnEl.on('keydown', function(e) {
			if (e.getKey() === e.ENTER || e.getKey() === e.SPACE) {
				e.preventDefault();
				this.submitBtnEl.fireEvent('click', e);
			}
		}, this);

		// Tail input events
		this.tailInputEl.on('focus', this.onSearchFocus, this);
		this.tailInputEl.on('blur', this.onSearchBlur, this);
		this.tailInputEl.on('keydown', this.onTailKeyDown, this);
		this.tailInputEl.on('input', this.onTailInput, this);

		// Click anywhere on the wrapper → focus tail (unless clicking a chip label, edit input, or submit)
		this.tokenWrapEl.on('click', function(e) {
			var t = Ext.fly(e.getTarget());
			if (!t.hasClass('k-search-chip-remove') &&
				!t.hasClass('k-search-chip-label') &&
				!t.hasClass('k-search-chip-edit') &&
				!t.hasClass('k-search-submit-btn')) {
				this.tailInputEl.focus();
			}
		}, this);

		// Create the dropdown panel
		this.dropdownPanel = new Grommunio.common.searchfield.ui.SearchDropdownPanel({
			searchTextField: this,
			searchFolderCombo: this.searchContainer.searchFolderCombo
		});

		// Prevent blur when interacting with the dropdown.
		// mousedown prevents the default focus-shift; we keep
		// dropdownInteracting true until the click handler has
		// finished and the focus has settled back inside the
		// token wrapper.
		// The panel is already rendered (renderTo: Ext.getBody()),
		// so bind directly on its element.
		this.mon(this.searchContainer.searchFolderCombo, 'scopechange', this.renderTokens, this);

		this.dropdownPanel.el.on('mousedown', function(e) {
			e.preventDefault();
			this.dropdownInteracting = true;
		}, this);
		this.dropdownPanel.el.on('mouseup', function() {
			// Defer reset so that the click handler (which fires
			// after mouseup) can still run with the flag set.
			(function() {
				this.dropdownInteracting = false;
			}).defer(100, this);
		}, this);

		// If the hidden input already has a value (set via setValue before
		// afterrender), parse it into tokens now that the UI is ready.
		var existingValue = this.el.dom.value;
		if (existingValue) {
			this.tokens = this.parseQueryToTokens(existingValue);
			var remaining = this.getPlainTextRemainder(existingValue);
			this.renderTokens();
			if (this.tailInputEl) {
				this.tailInputEl.dom.value = remaining;
			}
			this.fireEvent('chipchange', this, this.getFilterChips());
		}
	},

	// ===================================================================
	// Value management
	// ===================================================================

	/**
	 * @override
	 * Returns the full KQL query from the hidden input.
	 */
	getValue: function()
	{
		return this.el ? this.el.dom.value : '';
	},

	/**
	 * @override
	 */
	getRawValue: function()
	{
		return this.el ? this.el.dom.value : '';
	},

	/**
	 * @override
	 * Parses the given value into tokens and renders them.
	 */
	setValue: function(v)
	{
		if (this.el) {
			this.el.dom.value = v || '';
		}
		if (this.tokenWrapEl) {
			this.tokens = this.parseQueryToTokens(v || '');
			var remaining = this.getPlainTextRemainder(v || '');
			this.renderTokens();
			if (this.tailInputEl) {
				this.tailInputEl.dom.value = remaining;
			}
			this.syncHiddenInput();
			this.fireEvent('chipchange', this, this.getFilterChips());
		}
		return this;
	},

	/**
	 * Returns an array of virtual token objects (type, date, unread)
	 * that aren't part of the KQL string but need to be transported.
	 * @return {Array}
	 */
	getVirtualTokens: function()
	{
		var result = [];
		for (var i = 0; i < this.tokens.length; i++) {
			var t = this.tokens[i];
			if (t.type !== 'filter') {
				continue;
			}
			var isVirtual = this.virtualFilterKeys.indexOf(t.key) !== -1;
			var isBooleanEmpty = this.booleanFilterKeys.indexOf(t.key) !== -1 && !t.value;
			if (isVirtual || isBooleanEmpty) {
				var prev = this.tokens[i - 1];
				result.push({
					type: 'filter',
					key: t.key,
					value: t.value,
					negated: !!prev && prev.type === 'operator' && prev.key === 'NOT'
				});
			}
		}
		return result;
	},

	/**
	 * @return {Boolean} True when the field holds a filter that restricts a search without text
	 */
	hasVirtualTokens: function()
	{
		return this.getVirtualTokens().length > 0;
	},

	/**
	 * Merges virtual tokens into the current token array.
	 * Respects singleton and duplicate rules.
	 * @param {Array} virtualTokens
	 */
	applyVirtualTokens: function(virtualTokens)
	{
		if (!virtualTokens || !virtualTokens.length || !this.tokenWrapEl) {
			return;
		}
		// Batch insert — add tokens directly, then render+sync once
		for (var i = 0; i < virtualTokens.length; i++) {
			var vt = virtualTokens[i];
			var isSingleton = this.singletonFilterKeys.indexOf(vt.key) !== -1;

			// Check for existing token with same key
			var found = false;
			if (isSingleton) {
				for (var s = 0; s < this.tokens.length; s++) {
					if (this.tokens[s].type === 'filter' && this.tokens[s].key === vt.key) {
						this.tokens[s].value = vt.value || '';
						found = true;
						break;
					}
				}
			}

			// Check for duplicate: by key:value for value filters, by key alone for boolean filters
			if (!found) {
				var isBooleanKey = this.booleanFilterKeys.indexOf(vt.key) !== -1 && !vt.value;
				for (var d = 0; d < this.tokens.length; d++) {
					if (this.tokens[d].type === 'filter' && this.tokens[d].key === vt.key) {
						if (isBooleanKey || (vt.value && this.tokens[d].value === vt.value)) {
							found = true;
							break;
						}
					}
				}
			}

			if (!found) {
				var last = this.tokens.length > 0 ? this.tokens[this.tokens.length - 1] : null;
				if (vt.negated) {
					this.tokens.push({ type: 'operator', key: 'NOT' });
				} else if (last && last.type !== 'operator') {
					this.tokens.push({ type: 'operator', key: 'AND' });
				}
				this.tokens.push({ type: 'filter', key: vt.key, value: vt.value || '' });
			}
		}

		this.renderTokens();
		this.syncHiddenInput();
		this.fireEvent('chipchange', this, this.getFilterChips());
	},

	/**
	 * Virtual filter keys that are synced to toolbox panel controls
	 * rather than included in the KQL query string.
	 * @property
	 * @type Array
	 */
	virtualFilterKeys: ['unread', 'type', 'date'],

	/**
	 * Reconstructs the full KQL string from tokens + tail input.
	 * Virtual filter tokens (unread, type, date) are excluded since
	 * they are handled by the toolbox panel controls.
	 * @return {String}
	 */
	/**
	 * Filter keys that should be excluded from the KQL query when
	 * they have no value, because they are handled as boolean
	 * restrictions by the toolbox panel (e.g. "has attachments").
	 * @property
	 * @type Array
	 */
	booleanFilterKeys: ['attachment', 'unread'],

	buildQuery: function()
	{
		// First pass: mark virtual token indices
		var isVirtual = [];
		for (var i = 0; i < this.tokens.length; i++) {
			var t = this.tokens[i];
			var isVirtualKey = this.virtualFilterKeys.indexOf(t.key) !== -1;
			var isBooleanEmpty = t.type === 'filter' &&
				this.booleanFilterKeys.indexOf(t.key) !== -1 && !t.value;
			isVirtual[i] = (t.type === 'filter' && (isVirtualKey || isBooleanEmpty));
		}

		// Also mark operators that only connect virtual tokens
		for (var j = 0; j < this.tokens.length; j++) {
			if (this.tokens[j].type === 'operator') {
				var prevReal = false, nextReal = false;
				for (var p = j - 1; p >= 0; p--) {
					if (this.tokens[p].type !== 'operator') { prevReal = !isVirtual[p]; break; }
				}
				for (var n = j + 1; n < this.tokens.length; n++) {
					if (this.tokens[n].type !== 'operator') { nextReal = !isVirtual[n]; break; }
				}
				// NOT is unary, so a leading NOT still negates the term after it
				if (!nextReal || (!prevReal && this.tokens[j].key !== 'NOT')) {
					isVirtual[j] = true;
				}
			}
		}

		// Second pass: build query from non-virtual tokens
		var parts = [];
		for (var k = 0; k < this.tokens.length; k++) {
			if (isVirtual[k]) {
				continue;
			}
			var tok = this.tokens[k];
			if (tok.type === 'filter') {
				var val = tok.value || '';
				if (val.indexOf(' ') !== -1) {
					val = '"' + val + '"';
				}
				parts.push(tok.key + ':' + val);
			} else if (tok.type === 'operator') {
				parts.push(tok.key);
			} else if (tok.type === 'text') {
				var tv = tok.value;
				if (tv.indexOf(' ') !== -1) {
					tv = '"' + tv + '"';
				}
				parts.push(tv);
			}
		}
		var tail = this.tailInputEl ? this.tailInputEl.dom.value.trim() : '';
		if (tail && this.getScopeQuery(tail) === null) {
			parts.push(tail);
		}
		return parts.join(' ');
	},

	/**
	 * Writes the current query into the hidden input and fires a
	 * synthetic DOM {@code input} event so external listeners
	 * (e.g. SearchToolBoxPanel) are notified.
	 * @private
	 */
	syncHiddenInput: function()
	{
		var query = this.buildQuery();
		this.el.dom.value = query;
		try {
			var evt = document.createEvent('Event');
			evt.initEvent('input', true, true);
			this.el.dom.dispatchEvent(evt);
		} catch (e) {
			// Nothing to do if the browser refuses the synthetic event.
		}
	},

	// ===================================================================
	// Token parsing
	// ===================================================================

	/**
	 * Parses a KQL query string into an ordered array of tokens.
	 * Only field:value pairs and AND/OR operators become tokens;
	 * plain text is left for the tail input.
	 *
	 * @param {String} query
	 * @return {Array}
	 */
	parseQueryToTokens: function(query)
	{
		if (!query) {
			return [];
		}

		var tokens = [];
		var fieldsPattern = Grommunio.advancesearch.KQLParser.getKeywordPattern(this.kqlFields);
		// No \b in front of the field group: it only fires between ASCII word
		// characters, so it would reject every non-Latin alias outright. The
		// trailing \S+ alternative already consumes whole whitespace-delimited
		// runs, so the field alternative is only ever retried at a token start.
		var regex = new RegExp(
			'(' + fieldsPattern + '):("[^"]*"|\'[^\']*\'|\\S*)|\\b(AND|OR|NOT)\\b|("[^"]*"|\'[^\']*\')|\\S+', 'gi'
		);

		var match;
		while ((match = regex.exec(query)) !== null) {
			// A spelling the case-insensitive pattern equates but the alias map
			// does not know stays plain text; a made-up key must never reach the
			// query, the history or the server.
			var key = match[1] ? Grommunio.advancesearch.KQLParser.resolveKeyword(match[1], this.kqlFields) : false;
			if (key) {
				var val = match[2] || '';
				if (val.length >= 2 &&
					((val.charAt(0) === '"' && val.charAt(val.length - 1) === '"') ||
					 (val.charAt(0) === "'" && val.charAt(val.length - 1) === "'"))) {
					val = val.substring(1, val.length - 1);
				}
				tokens.push({ type: 'filter', key: key, value: val });
			} else if (match[3]) {
				tokens.push({ type: 'operator', key: match[3].toUpperCase() });
			} else {
				var text = match[0];
				if (text.length >= 2 &&
					((text.charAt(0) === '"' && text.charAt(text.length - 1) === '"') ||
					 (text.charAt(0) === "'" && text.charAt(text.length - 1) === "'"))) {
					text = text.substring(1, text.length - 1);
				}
				tokens.push({ type: 'text', value: text });
			}
		}

		return tokens;
	},

	/**
	 * Returns remaining plain text not captured as tokens.
	 * With the new chip-based model, all text is captured as tokens.
	 * @param {String} query
	 * @return {String}
	 */
	getPlainTextRemainder: function()
	{
		return '';
	},

	// ===================================================================
	// Token rendering
	// ===================================================================

	/**
	 * Re-renders the entire token container from {@link #tokens}.
	 * Inserts implicit AND chips between adjacent non-operator tokens.
	 * @private
	 */
	renderTokens: function()
	{
		if (!this.tokenWrapEl || !this.tailInputEl) {
			return;
		}

		// Remove everything except the tail input and submit button
		var dom = this.tokenWrapEl.dom;
		var submitDom = this.submitBtnEl ? this.submitBtnEl.dom : null;
		var clearDom = this.clearBtnEl ? this.clearBtnEl.dom : null;
		var children = dom.childNodes;
		var toRemove = [];
		for (var i = 0; i < children.length; i++) {
			if (children[i] !== this.tailInputEl.dom && children[i] !== submitDom && children[i] !== clearDom) {
				toRemove.push(children[i]);
			}
		}
		for (var j = 0; j < toRemove.length; j++) {
			dom.removeChild(toRemove[j]);
		}

		var insertBefore = this.tailInputEl.dom;

		var scopeChip = this.createScopeChipEl();
		if (scopeChip) {
			dom.insertBefore(scopeChip, insertBefore);
		}

		for (var k = 0; k < this.tokens.length; k++) {
			var token = this.tokens[k];

			// Implicit AND between adjacent non-operator tokens
			if (k > 0 && token.type !== 'operator' && this.tokens[k - 1].type !== 'operator') {
				dom.insertBefore(this.createOperatorChipEl('AND', true), insertBefore);
			}

			if (this.editingTokenIndex === k) {
				// Render inline edit input instead of chip
				dom.insertBefore(this.createEditInput(token, k), insertBefore);
			} else if (token.type === 'filter') {
				dom.insertBefore(this.createFilterChipEl(token, k), insertBefore);
			} else if (token.type === 'operator') {
				dom.insertBefore(this.createOperatorChipEl(token.key, false, k), insertBefore);
			} else if (token.type === 'text') {
				dom.insertBefore(this.createTextChipEl(token, k), insertBefore);
			}
		}

		// Placeholder: only show when no tokens exist
		this.tailInputEl.set({
			placeholder: this.tokens.length > 0 || scopeChip ? '' : _('Search\u2026')
		});
		this.updateClearButton();
	},

	/**
	 * Shows the clear button instead of the magnifier while there is
	 * anything to clear.
	 * @private
	 */
	updateClearButton: function()
	{
		if (!this.tokenWrapEl) {
			return;
		}
		var hasContent = this.tokens.length > 0 || !!this.tailInputEl.dom.value.trim() ||
			this.searchContainer.searchFolderCombo.isScopePinned();
		this.tokenWrapEl[hasContent ? 'addClass' : 'removeClass']('k-search-has-content');
	},

	/**
	 * Empties the field and drops a chosen folder, ready for a new search.
	 * A search that is open in its tab stays as it is.
	 */
	clearSearch: function(keepFocus)
	{
		this.tokens = [];
		this.editingTokenIndex = -1;
		this.tailInputEl.dom.value = '';
		var combo = this.searchContainer.searchFolderCombo;
		if (combo.isScopePinned()) {
			combo.resetScope();
		}
		this.searchedValue = undefined;
		this.renderTokens();
		this.syncHiddenInput();
		this.fireEvent('chipchange', this, this.getFilterChips());
		if (!keepFocus) {
			this.tailInputEl.focus();
		}
	},

	/**
	 * @property {String} searchedValue The query of the search last started
	 * from this field, while the field still shows it.
	 */
	searchedValue: undefined,

	/**
	 * Empties the field when a tab without a search comes to the front and the
	 * field still shows the search that runs (or ran) in its own tab. Text
	 * typed but never searched stays.
	 * @param {Ext.TabPanel} tabPanel The content tab panel
	 * @param {Ext.Panel} tab The tab now in front
	 * @private
	 */
	onContentTabChange: function(tabPanel, tab)
	{
		if (!tab || tab.isXType('grommunio.searchcontentpanel') || this.searchedValue === undefined) {
			return;
		}
		if (this.getValue() === this.searchedValue) {
			this.clearSearch(true);
		} else {
			this.searchedValue = undefined;
		}
	},

	/**
	 * Creates the chip that shows a folder picked with "in:", from the
	 * dropdown or with "Other…".
	 * A scope that just follows the selected folder gets no chip.
	 * @return {HTMLElement} The chip, or undefined
	 * @private
	 */
	createScopeChipEl: function()
	{
		var combo = this.searchContainer.searchFolderCombo;
		if (!combo.isScopePinned()) {
			return undefined;
		}
		var folder = container.getHierarchyStore().getFolder(combo.getValue());
		if (!folder) {
			return undefined;
		}
		var name = folder.getDisplayName();
		if (combo.getScopeRecord().get('flag') === Grommunio.advancesearch.data.SearchComboBoxFieldsFlags.ALL_FOLDERS) {
			name = combo.getScopeRecord().get('name');
		}

		var chip = document.createElement('span');
		chip.className = 'k-search-chip k-search-chip-scope';
		chip.title = this.getFolderPath(folder).concat(folder.getDisplayName()).join(' \u203a ');

		var label = document.createElement('span');
		label.className = 'k-search-chip-label';
		label.textContent = this.getScopeLabel() + ': ' + name;
		chip.appendChild(label);

		var remove = document.createElement('span');
		remove.className = 'k-search-chip-remove';
		remove.textContent = '\u00d7';
		chip.appendChild(remove);

		chip.addEventListener('mousedown', function(e) { e.preventDefault(); });
		remove.addEventListener('click', function(e) {
			e.stopPropagation();
			combo.resetScope();
		});

		return chip;
	},

	/**
	 * Creates a chip DOM element for a filter token.
	 * Shows "Label: Value" in a single chip. Clicking the label
	 * enters inline edit mode (unless the filter is virtual/boolean).
	 * @private
	 */
	createFilterChipEl: function(token, index)
	{
		var isVirtual = this.virtualFilterKeys.indexOf(token.key) !== -1;
		var isBooleanEmpty = this.booleanFilterKeys.indexOf(token.key) !== -1 && !token.value;
		var isEditable = !isVirtual && !isBooleanEmpty;

		var chip = document.createElement('span');
		chip.className = 'k-search-chip' +
			((isVirtual || isBooleanEmpty) ? ' k-search-chip-value' : ' k-search-chip-filter');
		chip.setAttribute('data-token-index', index);

		var label = document.createElement('span');
		label.className = 'k-search-chip-label';
		var keyLabel = this.filterLabels[token.key] || token.key;
		if (token.value) {
			var valLabels = this.valueLabels[token.key];
			var valLabel = (valLabels && valLabels[token.value]) || token.value;
			label.textContent = keyLabel + ': ' + valLabel;
		} else {
			label.textContent = keyLabel;
		}
		chip.appendChild(label);

		var remove = document.createElement('span');
		remove.className = 'k-search-chip-remove';
		remove.textContent = '\u00d7';
		chip.appendChild(remove);

		chip.addEventListener('mousedown', function(e) { e.preventDefault(); });

		var self = this;
		remove.addEventListener('click', function(e) {
			e.stopPropagation();
			self.removeTokenAt(index);
		});

		if (isEditable) {
			label.style.cursor = 'text';
			label.addEventListener('click', function() {
				self.startEditToken(index);
			});
		}

		return chip;
	},

	/**
	 * Human-readable labels for virtual filter values.
	 * @property
	 * @type Object
	 */
	valueLabels: {
		'type': {
			'mail': _('Mails'),
			'appointment': _('Appointments'),
			'contact': _('Contacts'),
			'task': _('Tasks'),
			'note': _('Notes')
		},
		'date': {
			'past_week': _('Past week'),
			'past_two_weeks': _('Past 2 weeks'),
			'past_month': _('Past month'),
			'past_six_month': _('Past 6 month'),
			'past_year': _('Past year')
		},
		'unread': {
			'true': _('Yes')
		}
	},

	/**
	 * Creates a chip for a plain text token.
	 * Clicking the label enters inline edit mode.
	 * @param {Object} token
	 * @param {Number} index
	 * @return {HTMLElement}
	 * @private
	 */
	createTextChipEl: function(token, index)
	{
		var chip = document.createElement('span');
		chip.className = 'k-search-chip k-search-chip-text';
		chip.setAttribute('data-token-index', index);

		var label = document.createElement('span');
		label.className = 'k-search-chip-label';
		label.textContent = token.value;
		label.style.cursor = 'text';
		chip.appendChild(label);

		var remove = document.createElement('span');
		remove.className = 'k-search-chip-remove';
		remove.textContent = '\u00d7';
		chip.appendChild(remove);

		chip.addEventListener('mousedown', function(e) { e.preventDefault(); });

		var self = this;
		remove.addEventListener('click', function(e) {
			e.stopPropagation();
			self.removeTokenAt(index);
		});

		label.addEventListener('click', function() {
			self.startEditToken(index);
		});

		return chip;
	},

	/**
	 * Creates a chip DOM element for a boolean operator.
	 * @param {String} operator 'AND' or 'OR'
	 * @param {Boolean} implicit True for auto-inserted AND chips
	 * @private
	 */
	/**
	 * Operator cycle order for click-to-toggle.
	 * @property
	 * @type Array
	 */
	operatorCycle: ['AND', 'OR', 'NOT'],

	createOperatorChipEl: function(operator, implicit, tokenIndex)
	{
		var chip = document.createElement('span');
		chip.className = 'k-search-chip k-search-chip-operator';
		if (implicit) {
			chip.className += ' k-search-chip-implicit';
		}

		var label = document.createElement('span');
		label.className = 'k-search-chip-label';
		label.textContent = operator;
		label.style.cursor = 'pointer';
		label.title = _('Click to cycle: AND \u2192 OR \u2192 NOT');
		chip.appendChild(label);

		var self = this;

		// Click label to cycle operator (works for both implicit and explicit)
		label.addEventListener('click', function(e) {
			e.stopPropagation();
			var cur = label.textContent;
			var idx = self.operatorCycle.indexOf(cur);
			var next = self.operatorCycle[(idx + 1) % self.operatorCycle.length];
			label.textContent = next;

			if (implicit) {
				// Implicit AND → promote to explicit token
				// Find the right token index: count non-operator tokens before this chip
				// Find adjacent tokens and insert operator between them
				// Count visible tokens to find insertion point
				var tokenIdx = 0;
				var insertAt = -1;
				var nodes = chip.parentNode.childNodes;
				for (var n = 0; n < nodes.length; n++) {
					if (nodes[n] === chip) {
						insertAt = tokenIdx;
						break;
					}
					if (nodes[n].classList &&
						(nodes[n].classList.contains('k-search-chip') ||
						 nodes[n].classList.contains('k-search-chip-edit')) &&
						!nodes[n].classList.contains('k-search-chip-implicit')) {
						tokenIdx++;
					}
				}
				if (insertAt >= 0 && insertAt <= self.tokens.length) {
					self.tokens.splice(insertAt, 0, { type: 'operator', key: next });
					self.renderTokens();
					self.syncHiddenInput();
					self.fireEvent('chipchange', self, self.getFilterChips());
				}
			} else if (typeof tokenIndex === 'number') {
				self.tokens[tokenIndex].key = next;
				self.syncHiddenInput();
				self.fireEvent('chipchange', self, self.getFilterChips());
			}
		});

		// Explicit operator chips get a remove button
		if (!implicit && typeof tokenIndex === 'number') {
			var remove = document.createElement('span');
			remove.className = 'k-search-chip-remove';
			remove.textContent = '\u00d7';
			chip.appendChild(remove);

			remove.addEventListener('click', function(e) {
				e.stopPropagation();
				self.removeTokenAt(tokenIndex);
			});
		}

		chip.addEventListener('mousedown', function(e) { e.preventDefault(); });

		return chip;
	},

	/**
	 * Starts inline editing of a chip at the given token index.
	 * @param {Number} index
	 * @private
	 */
	startEditToken: function(index)
	{
		this.editingTokenIndex = index;
		this.renderTokens();
		var editInput = this.tokenWrapEl.dom.querySelector('.k-search-chip-edit');
		if (editInput) {
			editInput.focus();
			editInput.setSelectionRange(editInput.value.length, editInput.value.length);
		}
	},

	/**
	 * Creates an inline edit input that replaces a chip during editing.
	 * @param {Object} token The token being edited
	 * @param {Number} index Token index
	 * @return {HTMLElement}
	 * @private
	 */
	createEditInput: function(token, index)
	{
		var input = document.createElement('input');
		input.type = 'text';
		input.className = 'k-search-chip-edit';

		// Build raw representation for editing
		if (token.type === 'filter') {
			var val = token.value || '';
			if (val.indexOf(' ') !== -1) {
				val = '"' + val + '"';
			}
			input.value = token.key + ':' + val;
		} else if (token.type === 'text') {
			var tv = token.value || '';
			if (tv.indexOf(' ') !== -1) {
				tv = '"' + tv + '"';
			}
			input.value = tv;
		} else if (token.type === 'operator') {
			input.value = token.key;
		}

		input.style.width = Math.max(4, input.value.length + 1) + 'ch';

		var self = this;

		input.addEventListener('input', function() {
			input.style.width = Math.max(4, input.value.length + 1) + 'ch';
			// Auto-commit the moment a quoted phrase is closed.
			if (self.endsByClosingQuote(input.value)) {
				self.commitEdit(index);
				self.tailInputEl.focus();
			}
		});

		input.addEventListener('keydown', function(e) {
			if (e.keyCode === 13) { // Enter — commit and search
				e.preventDefault();
				self.commitEdit(index);
				self.tailInputEl.focus();
				// Trigger search after commit
				self.syncHiddenInput();
				self.fireEvent('chipchange', self, self.getFilterChips());
				self.onTriggerClick();
			} else if (e.keyCode === 9) { // Tab — commit and move to tail
				e.preventDefault();
				self.commitEdit(index);
				self.tailInputEl.focus();
			} else if (e.keyCode === 27) { // Escape — cancel
				e.preventDefault();
				self.cancelEdit();
			} else if (e.keyCode === 32) { // Space — commit if not in quotes
				if (!self.isInsideQuotes(input.value)) {
					e.preventDefault();
					self.commitEdit(index);
					self.tailInputEl.focus();
				}
			}
		});

		input.addEventListener('blur', function() {
			setTimeout(function() {
				if (self.editingTokenIndex === index) {
					self.commitEdit(index);
				}
			}, 100);
		});

		input.addEventListener('focus', function() { self.onSearchFocus(); });

		return input;
	},

	/**
	 * Commits the inline edit — parses the edit input text and updates the token.
	 * @param {Number} index Token index
	 * @private
	 */
	commitEdit: function(index)
	{
		if (this.editingTokenIndex !== index) {
			return;
		}

		var editInput = this.tokenWrapEl.dom.querySelector('.k-search-chip-edit');
		if (!editInput) {
			this.editingTokenIndex = -1;
			this.renderTokens();
			return;
		}

		var text = editInput.value.trim();
		this.editingTokenIndex = -1;

		if (!text) {
			this.removeTokenAt(index);
			return;
		}

		var parsed = this.parseInputText(text);
		this.tokens[index] = parsed;

		this.renderTokens();
		this.syncHiddenInput();
		this.fireEvent('chipchange', this, this.getFilterChips());
	},

	/**
	 * Cancels the inline edit — restores the chip unchanged.
	 * @private
	 */
	cancelEdit: function()
	{
		this.editingTokenIndex = -1;
		this.renderTokens();
		this.tailInputEl.focus();
	},

	/**
	 * Parses a single input text string into a token object.
	 * @param {String} text
	 * @return {Object} token
	 * @private
	 */
	parseInputText: function(text)
	{
		// Strip outer quotes
		var raw = text;
		if (raw.length >= 2 &&
			((raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') ||
			 (raw.charAt(0) === "'" && raw.charAt(raw.length - 1) === "'"))) {
			raw = raw.substring(1, raw.length - 1);
		}

		// Check for operator
		var upper = raw.toUpperCase();
		if (upper === 'AND' || upper === 'OR' || upper === 'NOT') {
			return { type: 'operator', key: upper };
		}

		// Check for field:value. The prefix may be typed in the user's own
		// language; resolving it to the canonical name here is what keeps the
		// query built by buildQuery(), and therefore the search history and
		// everything sent to the server, in canonical English.
		var colonIdx = raw.indexOf(':');
		if (colonIdx > 0) {
			var key = Grommunio.advancesearch.KQLParser.resolveKeyword(raw.substring(0, colonIdx), this.kqlFields);
			if (key) {
				var value = raw.substring(colonIdx + 1);
				if (value.length >= 2 &&
					((value.charAt(0) === '"' && value.charAt(value.length - 1) === '"') ||
					 (value.charAt(0) === "'" && value.charAt(value.length - 1) === "'"))) {
					value = value.substring(1, value.length - 1);
				}
				return { type: 'filter', key: key, value: value };
			}
		}

		// Plain text
		return { type: 'text', value: raw };
	},

	/**
	 * Whether the text ends inside an open quoted phrase. A quote opens a phrase
	 * only at a term boundary (start, or after whitespace or ':'), so an
	 * apostrophe inside a word (o'brien) is not treated as a quote.
	 * @param {String} text
	 * @return {Boolean}
	 * @private
	 */
	isInsideQuotes: function(text)
	{
		var open = null;
		for (var i = 0; i < text.length; i++) {
			var ch = text.charAt(i);
			if (open !== null) {
				if (ch === open) {
					open = null;
				}
			} else if (ch === '"' || ch === "'") {
				var prev = text.charAt(i - 1);
				if (i === 0 || prev === ' ' || prev === '\t' || prev === ':') {
					open = ch;
				}
			}
		}
		return open !== null;
	},

	/**
	 * Whether the last character closed a quoted phrase (inside before it,
	 * balanced after). A trailing apostrophe in a word closes nothing.
	 * @param {String} text
	 * @return {Boolean}
	 * @private
	 */
	endsByClosingQuote: function(text)
	{
		if (!text) {
			return false;
		}
		var last = text.charAt(text.length - 1);
		if (last !== '"' && last !== "'") {
			return false;
		}
		return this.isInsideQuotes(text.substring(0, text.length - 1)) && !this.isInsideQuotes(text);
	},

	/**
	 * Whether the text has a term-separating space, i.e. one outside any quotes.
	 * A space inside quotes (subject:"a b") is part of a single term.
	 * @param {String} text
	 * @return {Boolean}
	 * @private
	 */
	hasUnquotedSpace: function(text)
	{
		var open = null;
		for (var i = 0; i < text.length; i++) {
			var ch = text.charAt(i);
			if (open !== null) {
				if (ch === open) {
					open = null;
				}
			} else if (ch === '"' || ch === "'") {
				var prev = text.charAt(i - 1);
				if (i === 0 || prev === ' ' || prev === '\t' || prev === ':') {
					open = ch;
				}
			} else if (ch === ' ' || ch === '\t') {
				return true;
			}
		}
		return false;
	},

	/**
	 * Commits the current tail input text as one or more tokens.
	 * Called when Space, Tab, or closing quote triggers chip creation.
	 * @private
	 */
	commitTailInput: function()
	{
		var text = this.tailInputEl.dom.value.trim();
		if (!text) {
			return;
		}

		var scopeQuery = this.getScopeQuery(text);
		if (scopeQuery !== null) {
			var folder = this.resolveScopeFolder(scopeQuery);
			if (folder) {
				this.applyScopeFolder(folder);
			}
			return;
		}

		this.tailInputEl.dom.value = '';

		var parsed = this.parseInputText(text);
		this.tokens.push(parsed);

		this.renderTokens();
		this.syncHiddenInput();
		this.fireEvent('chipchange', this, this.getFilterChips());
	},

	// ===================================================================
	// Token manipulation
	// ===================================================================

	/**
	 * Removes the token at the given index, cleans up orphaned operators,
	 * and re-renders.
	 * @param {Number} index
	 * @param {Boolean} silent When true, suppress focus changes (used by panel sync)
	 */
	removeTokenAt: function(index, silent)
	{
		if (index < 0 || index >= this.tokens.length) {
			return;
		}

		// the NOT in front of a term belongs to it and goes with it
		var prev = this.tokens[index - 1];
		if (this.tokens[index].type !== 'operator' && prev && prev.type === 'operator' && prev.key === 'NOT') {
			this.tokens.splice(index - 1, 2);
		} else {
			this.tokens.splice(index, 1);
		}

		// Clean up orphaned operators: leading operators, trailing operators,
		// and consecutive operators (keep the first one).
		this.cleanupOperators();

		this.renderTokens();
		this.syncHiddenInput();
		this.fireEvent('chipchange', this, this.getFilterChips());
		if (!silent) {
			this.focusTailSilent();
		}

		// If everything is empty, stop the active search to clear results
		if (this.tokens.length === 0 && !this.tailInputEl.dom.value.trim()) {
			this.stopSearch();
		}
	},

	/**
	 * Removes orphaned operators from the token array:
	 * - Leading operators (no filter/text before them)
	 * - Trailing operators (no filter/text after them)
	 * - Consecutive operators (keep first, remove rest)
	 * @private
	 */
	cleanupOperators: function()
	{
		var tokens = this.tokens;
		// a NOT in front of a chip or text negates it and is no orphan
		var isNegation = function(i) {
			return tokens[i].key === 'NOT' && i + 1 < tokens.length && tokens[i + 1].type !== 'operator';
		};

		// Remove leading operators
		while (this.tokens.length > 0 && this.tokens[0].type === 'operator' && !isNegation(0)) {
			this.tokens.splice(0, 1);
		}

		// Remove trailing operators
		while (this.tokens.length > 0 && this.tokens[this.tokens.length - 1].type === 'operator') {
			this.tokens.splice(this.tokens.length - 1, 1);
		}

		// Remove consecutive operators (keep first)
		for (var i = this.tokens.length - 1; i > 0; i--) {
			if (this.tokens[i].type === 'operator' && this.tokens[i - 1].type === 'operator') {
				if (!isNegation(i)) {
					this.tokens.splice(i, 1);
				} else if (this.tokens[i - 1].key === 'NOT') {
					this.tokens.splice(i - 1, 1);
				}
			}
		}
	},

	/**
	 * Filter keys where only one instance makes sense.
	 * A new insert replaces the existing one.
	 * @property
	 * @type Array
	 */
	singletonFilterKeys: ['date', 'unread'],

	/**
	 * Adds a new filter chip (called from the dropdown or panel sync).
	 * @param {String} filterKey
	 * @param {String} value Optional preset value for the filter
	 * @param {Boolean} silent When true, suppress focus changes (used by panel sync)
	 */
	insertFilter: function(filterKey, value, silent)
	{
		var isVirtual = this.virtualFilterKeys.indexOf(filterKey) !== -1;
		var isBooleanFilter = this.booleanFilterKeys.indexOf(filterKey) !== -1;

		// Singleton filters: replace existing token with same key
		if (this.singletonFilterKeys.indexOf(filterKey) !== -1) {
			for (var s = this.tokens.length - 1; s >= 0; s--) {
				if (this.tokens[s].type === 'filter' && this.tokens[s].key === filterKey) {
					this.tokens[s].value = value || '';
					this.renderTokens();
					this.syncHiddenInput();
					this.fireEvent('chipchange', this, this.getFilterChips());
					if (!silent) {
						this.focusTailSilent();
					}
					return;
				}
			}
		}

		// Duplicate prevention for value-based filters (e.g. type:mail)
		if (value && isVirtual) {
			for (var d = 0; d < this.tokens.length; d++) {
				if (this.tokens[d].type === 'filter' &&
					this.tokens[d].key === filterKey &&
					this.tokens[d].value === value) {
					return;
				}
			}
		}

		// For regular filters with no value from dropdown: put key: in tail for user to type value
		if (!isVirtual && !isBooleanFilter && !value && !silent) {
			this.tailInputEl.dom.value = filterKey + ':';
			this.tailInputEl.focus();
			var len = this.tailInputEl.dom.value.length;
			this.tailInputEl.dom.setSelectionRange(len, len);
			return;
		}

		// Auto-insert an explicit AND between adjacent non-operator tokens
		var last = this.tokens.length > 0 ? this.tokens[this.tokens.length - 1] : null;
		if (last && last.type !== 'operator') {
			this.tokens.push({ type: 'operator', key: 'AND' });
		}
		this.tokens.push({ type: 'filter', key: filterKey, value: value || '' });
		this.renderTokens();
		this.syncHiddenInput();
		this.fireEvent('chipchange', this, this.getFilterChips());
		if (!silent) {
			this.focusTailSilent();
		}
	},

	/**
	 * Adds a boolean operator chip (called from the dropdown).
	 * @param {String} operator 'AND' or 'OR'
	 */
	insertOperator: function(operator)
	{
		this.tokens.push({ type: 'operator', key: operator });
		this.renderTokens();
		this.syncHiddenInput();
		this.fireEvent('chipchange', this, this.getFilterChips());
		this.tailInputEl.focus();
	},

	/**
	 * Removes the first filter token that matches the given key.
	 * Called externally by SearchToolBoxPanel when a checkbox is unchecked.
	 * @param {String} filterKey
	 */
	removeFilterChip: function(filterKey, silent)
	{
		for (var i = this.tokens.length - 1; i >= 0; i--) {
			if (this.tokens[i].type === 'filter' && this.tokens[i].key === filterKey) {
				this.removeTokenAt(i, silent);
				return;
			}
		}
	},

	/**
	 * Checks if a filter chip is preceded by a NOT operator.
	 * @param {String} filterKey The filter key to check
	 * @return {Boolean} True if the filter is negated
	 */
	isFilterNegated: function(filterKey)
	{
		for (var i = 0; i < this.tokens.length; i++) {
			if (this.tokens[i].type === 'filter' && this.tokens[i].key === filterKey) {
				return (i > 0 &&
					this.tokens[i - 1].type === 'operator' &&
					this.tokens[i - 1].key === 'NOT');
			}
		}
		return false;
	},

	/**
	 * Removes the NOT operator before a filter chip, effectively
	 * un-negating it. The NOT becomes AND or is removed if at the start.
	 * @param {String} filterKey The filter key to un-negate
	 * @param {Boolean} silent When true, suppress focus changes
	 */
	removeFilterNegation: function(filterKey, silent)
	{
		for (var i = 0; i < this.tokens.length; i++) {
			if (this.tokens[i].type === 'filter' && this.tokens[i].key === filterKey) {
				if (i > 0 && this.tokens[i - 1].type === 'operator' &&
					this.tokens[i - 1].key === 'NOT') {
					// Change NOT to AND, or remove if it's the first operator
					if (i > 1) {
						this.tokens[i - 1].key = 'AND';
					} else {
						this.tokens.splice(i - 1, 1);
					}
					this.renderTokens();
					this.syncHiddenInput();
					this.fireEvent('chipchange', this, this.getFilterChips());
				}
				return;
			}
		}
	},

	/**
	 * Starts editing the last editable token.
	 * @private
	 */
	editLastToken: function()
	{
		for (var i = this.tokens.length - 1; i >= 0; i--) {
			var t = this.tokens[i];
			if (t.type === 'text' ||
				(t.type === 'filter' &&
				 this.virtualFilterKeys.indexOf(t.key) === -1 &&
				 !(this.booleanFilterKeys.indexOf(t.key) !== -1 && !t.value))) {
				this.startEditToken(i);
				return;
			}
		}
	},

	/**
	 * Focus the tail input without triggering the dropdown.
	 * Used by programmatic operations (chip sync, token removal).
	 * @private
	 */
	focusTailSilent: function()
	{
		this.suppressDropdown = true;
		this.tailInputEl.focus();
		this.suppressDropdown = false;
	},

	/**
	 * Returns an array of filter chip descriptors for external consumers.
	 * @return {Array} e.g. [{key:'from', label:'From', type:'filter'}, ...]
	 */
	getFilterChips: function()
	{
		var chips = [];
		for (var i = 0; i < this.tokens.length; i++) {
			if (this.tokens[i].type === 'filter') {
				// Check if preceded by a NOT operator
				var negated = (i > 0 &&
					this.tokens[i - 1].type === 'operator' &&
					this.tokens[i - 1].key === 'NOT');
				chips.push({
					key: this.tokens[i].key,
					value: this.tokens[i].value || '',
					label: this.filterLabels[this.tokens[i].key] || this.tokens[i].key,
					type: 'filter',
					negated: negated
				});
			}
		}
		return chips;
	},

	/**
	 * Returns active filter key strings.
	 * @return {Array}
	 */
	getActiveFilterKeys: function()
	{
		var keys = [];
		for (var i = 0; i < this.tokens.length; i++) {
			if (this.tokens[i].type === 'filter') {
				keys.push(this.tokens[i].key);
			}
		}
		return keys;
	},

	// ===================================================================
	// Tail input handling
	// ===================================================================

	/**
	 * Monitors the tail input for KQL patterns and auto-converts them
	 * to chips.
	 * @private
	 */
	onTailInput: function()
	{
		// Reset history highlight when user types
		if (this.dropdownPanel) {
			this.dropdownPanel.resetHistoryHighlight();
		}
		var text = this.tailInputEl.dom.value;
		this.updateClearButton();

		var scopeQuery = this.getScopeQuery(text);
		if (scopeQuery !== null) {
			this.showDropdown();
			this.syncHiddenInput();
			return;
		}
		if (this.dropdownPanel) {
			this.dropdownPanel.hideFolderSuggestions();
		}

		// Auto-convert a paste of several terms. Gated on a term-separating space
		// (outside quotes), and checked before the single-term commit below, so a
		// lone quoted phrase (subject:"a b") is committed there, not split here.
		if (this.hasUnquotedSpace(text) && text.indexOf(':') !== -1 && !this.isInsideQuotes(text)) {
			var parsed = this.parseQueryToTokens(text);
			if (parsed.length > 1) {
				this.tailInputEl.dom.value = '';
				for (var i = 0; i < parsed.length; i++) {
					var pastedScope = parsed[i].type === 'text' ? this.getScopeQuery(parsed[i].value) : null;
					var pastedFolder = pastedScope !== null && this.resolveScopeFolder(pastedScope);
					if (pastedFolder) {
						this.searchContainer.searchFolderCombo.setScopeFolder(pastedFolder);
						continue;
					}
					this.tokens.push(parsed[i]);
				}
				this.cleanupOperators();
				this.renderTokens();
				this.syncHiddenInput();
				this.fireEvent('chipchange', this, this.getFilterChips());
				return;
			}
		}

		// Auto-commit the moment a single quoted term is closed.
		if (this.endsByClosingQuote(text)) {
			this.commitTailInput();
			return;
		}

		// Plain text — just sync the hidden input
		this.syncHiddenInput();
	},

	/**
	 * Handles special keys in the tail input.
	 * @private
	 */
	onTailKeyDown: function(e)
	{
		if (this.getScopeQuery(this.tailInputEl.dom.value) !== null && this.onScopeKeyDown(e)) {
			return;
		}
		if (e.getKey() === Ext.EventObject.ENTER) {
			// A highlighted option wins over running the search
			if (this.dropdownPanel && this.dropdownPanel.isVisible() && this.dropdownPanel.getHighlightedOption()) {
				e.preventDefault();
				this.dropdownPanel.activateHighlightedOption();
				return;
			}
			// Commit any uncommitted tail text first
			if (this.tailInputEl.dom.value.trim()) {
				this.commitTailInput();
			}
			this.hideDropdown();
			this.syncHiddenInput();
			this.fireEvent('chipchange', this, this.getFilterChips());
			var textValue = this.buildQuery().trim();
			var specialCharsFilter = /[#$%^&*)(]/g;
			if ((Ext.isEmpty(textValue) && !this.hasVirtualTokens()) || textValue.match(specialCharsFilter)) {
				this.stopSearch();
			} else {
				this.onTriggerClick();
			}
		} else if (e.getKey() === Ext.EventObject.ESC) {
			this.hideDropdown();
		} else if (e.getKey() === Ext.EventObject.DOWN) {
			if (this.dropdownPanel && this.dropdownPanel.isVisible()) {
				e.preventDefault();
				this.dropdownPanel.moveOptionHighlight(1);
			}
		} else if (e.getKey() === Ext.EventObject.UP) {
			if (this.dropdownPanel && this.dropdownPanel.isVisible()) {
				e.preventDefault();
				this.dropdownPanel.moveOptionHighlight(-1);
			}
		} else if (e.getKey() === Ext.EventObject.TAB) {
			// Tab commits typed text as a chip, otherwise it walks the
			// dropdown options while the dropdown is open
			if (this.tailInputEl.dom.value.trim()) {
				e.preventDefault();
				this.commitTailInput();
			} else if (this.dropdownPanel && this.dropdownPanel.isVisible()) {
				e.preventDefault();
				this.dropdownPanel.moveOptionHighlight(e.shiftKey ? -1 : 1);
			}
		} else if (e.getKey() === 32) { // SPACE
			var tailText = this.tailInputEl.dom.value;
			if (tailText.trim() && !this.isInsideQuotes(tailText)) {
				e.preventDefault();
				this.commitTailInput();
			}
		} else if (e.getKey() === Ext.EventObject.BACKSPACE) {
			if (!this.tailInputEl.dom.value && this.tokens.length > 0) {
				e.preventDefault();
				this.removeTokenAt(this.tokens.length - 1);
			} else if (!this.tailInputEl.dom.value && this.createScopeChipEl()) {
				e.preventDefault();
				this.searchContainer.searchFolderCombo.resetScope();
			}
		} else if (e.getKey() === Ext.EventObject.LEFT) {
			if (this.tailInputEl.dom.selectionStart === 0 && this.tokens.length > 0) {
				e.preventDefault();
				this.editLastToken();
			}
		}
	},

	/**
	 * Keys while an "in:" term is typed. Space and Enter pick the folder when
	 * the term names exactly one, otherwise the space stays part of the name
	 * and Enter takes the highlighted suggestion; the term never reaches the
	 * search itself.
	 * @param {Ext.EventObject} e The key event
	 * @return {Boolean} True when the key was handled
	 * @private
	 */
	onScopeKeyDown: function(e)
	{
		var key = e.getKey();
		var dropdown = this.dropdownPanel;
		if (key === Ext.EventObject.ENTER) {
			e.preventDefault();
			if (dropdown.isVisible() && dropdown.getHighlightedOption()) {
				dropdown.activateHighlightedOption();
			} else {
				this.commitTailInput();
			}
			return true;
		} else if (key === 32) {
			var folder = this.resolveScopeFolder(this.getScopeQuery(this.tailInputEl.dom.value));
			if (folder) {
				e.preventDefault();
				this.applyScopeFolder(folder);
			}
			return true;
		} else if (key === Ext.EventObject.TAB) {
			if (dropdown.isVisible()) {
				e.preventDefault();
				dropdown.moveOptionHighlight(e.shiftKey ? -1 : 1);
			}
			return true;
		}
		return false;
	},

	/**
	 * @return {String} The keyword that scopes a search to a folder, as in
	 * "in:Inbox", in the user's language when the translation can be typed
	 * as a prefix
	 */
	getScopeLabel: function()
	{
		if (!this.scopeLabel) {
			/* # TRANSLATORS: Typed into the search field before a folder name to search only that folder, as in "in:Inbox". One lower-case word without spaces or punctuation; the English "in" keeps working too. */
			var label = pgettext('search keyword', 'in');
			var KQL = Grommunio.advancesearch.KQLParser;
			// A translation that is also a field prefix (from:, to: …) would be ambiguous
			this.scopeLabel = KQL.isUsableAlias(label) && !KQL.resolveKeyword(label) ? label : 'in';
		}
		return this.scopeLabel;
	},

	/**
	 * @param {String} text A search term
	 * @return {String} The folder name after "in:" without quotes, or null
	 * when the term is no scope term
	 * @private
	 */
	getScopeQuery: function(text)
	{
		if (!this.scopeQueryRe) {
			var keywords = ['in'];
			if (this.getScopeLabel().toLowerCase() !== 'in') {
				keywords.push(Grommunio.advancesearch.KQLParser.regExpEscape(this.getScopeLabel()));
			}
			this.scopeQueryRe = new RegExp('^\\s*(?:' + keywords.join('|') + '):(.*)$', 'i');
		}
		var match = this.scopeQueryRe.exec(text || '');
		if (!match) {
			return null;
		}
		return match[1].replace(/^["']/, '').replace(/["']$/, '');
	},

	/**
	 * @param {Grommunio.hierarchy.data.MAPIFolderRecord} folder The folder
	 * @return {String[]} Display names from the mailbox down to the parent
	 * @private
	 */
	getFolderPath: function(folder)
	{
		var path = [];
		var parent = folder.getParentFolder();
		while (parent) {
			path.unshift(parent.getDisplayName());
			parent = parent.getParentFolder();
		}
		return path;
	},

	/**
	 * English names of the default folders, accepted next to the localized
	 * ones so that "in:inbox" works whatever the mailbox language.
	 * @property
	 * @type Object
	 */
	defaultFolderAliases: {
		inbox: 'Inbox',
		drafts: 'Drafts',
		sent: 'Sent Items',
		outbox: 'Outbox',
		wastebasket: 'Deleted Items',
		junk: 'Junk E-mail',
		calendar: 'Calendar',
		contact: 'Contacts',
		task: 'Tasks',
		note: 'Notes',
		journal: 'Journal'
	},

	/**
	 * @param {Grommunio.hierarchy.data.MAPIFolderRecord} folder The folder
	 * @return {String[]} The names the folder can be typed as, lower case
	 * @private
	 */
	getFolderNames: function(folder)
	{
		var names = [folder.getDisplayName().toLowerCase()];
		var alias = this.defaultFolderAliases[folder.getDefaultFolderKey()];
		if (alias && names[0] !== alias.toLowerCase()) {
			names.push(alias.toLowerCase());
		}
		return names;
	},

	/**
	 * Lists the folders a search can be scoped to, best match first. Mailboxes
	 * can be named too, and "Inbox/Projects" narrows by path, which tells
	 * folders of the same name apart.
	 * @param {String} query What follows "in:"
	 * @return {Object[]} Objects with folder, path and the match position
	 * @private
	 */
	getScopeFolders: function(query)
	{
		var q = query.trim().toLowerCase().replace(/\\/g, '/');
		var segments = q.split('/').filter(function(seg) { return seg; });
		var results = [];

		var rankName = function(names, needle) {
			var best = -1;
			names.forEach(function(name) {
				var rank = -1;
				if (name === needle) {
					rank = 0;
				} else if (name.indexOf(needle) === 0) {
					rank = 1;
				} else if (name.indexOf(' ' + needle) !== -1) {
					rank = 2;
				} else if (name.indexOf(needle) !== -1) {
					rank = 3;
				}
				if (rank !== -1 && (best === -1 || rank < best)) {
					best = rank;
				}
			});
			return best;
		};

		container.getHierarchyStore().getSortedFolders(function(folder) {
			return !folder.isSearchFolder() && !folder.isTodoListFolder() &&
				!folder.isFavoritesRootFolder() && !folder.isFavoriteFolder() &&
				!folder.get('is_unavailable');
		}).forEach(function(folder, order) {
			var rank = segments.length ? rankName(this.getFolderNames(folder), segments[segments.length - 1]) : 1;
			// Earlier segments must name ancestors, top down
			var parent = folder.getParentFolder();
			for (var i = segments.length - 2; rank !== -1 && i >= 0; i--) {
				while (parent && rankName(this.getFolderNames(parent), segments[i]) === -1) {
					parent = parent.getParentFolder();
				}
				if (!parent) {
					rank = -1;
				} else {
					parent = parent.getParentFolder();
				}
			}
			if (rank !== -1) {
				results.push({ folder: folder, name: folder.getDisplayName(), path: this.getFolderPath(folder), rank: rank, order: order });
			}
		}, this);

		results.sort(function(a, b) {
			return a.rank - b.rank || a.order - b.order;
		});
		return results;
	},

	/**
	 * @param {String} query What follows "in:"
	 * @return {Grommunio.hierarchy.data.MAPIFolderRecord} The folder the query
	 * names unambiguously, or undefined
	 * @private
	 */
	resolveScopeFolder: function(query)
	{
		if (!query || !query.trim()) {
			return undefined;
		}
		var matches = this.getScopeFolders(query);
		var exact = matches.filter(function(m) { return m.rank === 0; });
		if (exact.length > 1) {
			// "Inbox" means the own one while shared mailboxes are open too
			exact = exact.filter(function(m) { return m.folder.getMAPIStore().isDefaultStore(); });
		}
		if (exact.length === 1) {
			return exact[0].folder;
		}
		return matches.length === 1 ? matches[0].folder : undefined;
	},

	/**
	 * Scopes the search to the folder and drops the typed "in:" term.
	 * @param {Grommunio.hierarchy.data.MAPIFolderRecord} folder The folder
	 */
	applyScopeFolder: function(folder)
	{
		this.tailInputEl.dom.value = '';
		this.dropdownPanel.hideFolderSuggestions();
		this.searchContainer.searchFolderCombo.setScopeFolder(folder);
		this.syncHiddenInput();
		this.dropdownPanel.updateFolders();
		this.focusTailSilent();
	},

	// ===================================================================
	// Focus / blur / dropdown
	// ===================================================================

	/**
	 * @private
	 */
	onSearchFocus: function()
	{
		if (this.tokenWrapEl) {
			this.tokenWrapEl.addClass('k-search-focused');
		}
		if (!this.suppressDropdown) {
			this.showDropdown();
		}
	},

	/**
	 * Hides the dropdown only if focus leaves the entire token container.
	 * @private
	 */
	onSearchBlur: function()
	{
		if (this.dropdownInteracting) {
			return;
		}
		// Defer so we can check if focus moved to another element
		// inside the same token wrapper (value input → tail, etc.)
		(function() {
			var active = document.activeElement;
			if (this.tokenWrapEl && this.tokenWrapEl.dom.contains(active)) {
				return;
			}
			if (this.tokenWrapEl) {
				this.tokenWrapEl.removeClass('k-search-focused');
			}
			this.hideDropdown();
		}).defer(50, this);
	},

	/**
	 * Shows the dropdown aligned below the token container.
	 */
	showDropdown: function()
	{
		if (this.dropdownPanel && this.tokenWrapEl) {
			this.dropdownPanel.showBelow(this.tokenWrapEl);
			var scopeQuery = this.getScopeQuery(this.tailInputEl.dom.value);
			if (scopeQuery !== null) {
				this.dropdownPanel.showFolderSuggestions(scopeQuery, this.getScopeFolders(scopeQuery));
			}
		}
	},

	/**
	 * Hides the search dropdown panel.
	 */
	hideDropdown: function()
	{
		if (this.dropdownInteracting) {
			return;
		}
		if (this.dropdownPanel) {
			this.dropdownPanel.resetHistoryHighlight();
			this.dropdownPanel.hide();
		}
	},

	// ===================================================================
	// Search actions
	// ===================================================================

	/**
	 * Stops the active search.
	 * @protected
	 */
	stopSearch: function()
	{
		if (this.fireEvent('beforestop', this) !== false) {
			this.hideMask();
			this.fireEvent('stop', this);
		}
	},

	/**
	 * Starts a search.
	 * @protected
	 */
	onTriggerClick: function()
	{
		if (this.fireEvent('beforestart', this) !== false) {
			if (Ext.isEmpty(this.getValue()) && !this.hasVirtualTokens()) {
				this.focus();
				return false;
			}
			var searchFolder = this.searchContainer.searchFolderCombo.getValue();

			if (!container.getHierarchyStore().getFolder(searchFolder)) {
				Ext.MessageBox.show({
					title: _('Folder does not exist'),
					msg: _("The folder you are searching through no longer exists. Please select another folder"),
					buttons: Ext.MessageBox.OK
				});
				return false;
			}

			// Save search to history
			if (this.dropdownPanel) {
				this.dropdownPanel.addToHistory(
					this.getValue(),
					this.tokens.slice(0),
					this.getVirtualTokens(),
					this.searchContainer.searchFolderCombo.getPinnedScope()
				);
			}

			// Set before the tab opens, the search panel clears it when it has nothing to search for
			if (this.tokenWrapEl) {
				this.tokenWrapEl.addClass(this.searchIndicatorClass);
			}

			if (!this.searchPanelRendered) {
				var componentType = Grommunio.core.data.SharedComponentType['common.search'];
				Grommunio.core.data.UIFactory.openLayerComponent(componentType, [], {
					'searchText': this.getValue(),
					'virtualTokens': this.getVirtualTokens(),
					'parentSearchField': this,
					'parentSearchFolderCombo': this.searchContainer.searchFolderCombo
				});
			}

			this.searchedValue = this.getValue();
			// Bound this late: the tab panel does not exist yet while the
			// context toolbars render. The search tab's own field keeps its search.
			if (!this.tabChangeBound && !this.findParentByType('grommunio.searchtoolbarpanel')) {
				this.tabChangeBound = true;
				this.mon(container.getTabPanel(), 'tabchange', this.onContentTabChange, this);
			}
			this.fireEvent('start', this);
		}
	},

	/**
	 * Hides the loading indicator.
	 */
	hideMask: function()
	{
		if (this.tokenWrapEl) {
			this.tokenWrapEl.removeClass([this.searchIndicatorClass]);
		}
	},

	// ===================================================================
	// Overrides for layout compatibility
	// ===================================================================

	/**
	 * @override — focus the tail input, not the hidden field.
	 */
	focus: function()
	{
		if (this.tailInputEl) {
			this.tailInputEl.focus();
		}
	},

	/**
	 * @override — propagate width to the visible token container.
	 */
	setWidth: function(w)
	{
		Grommunio.common.searchfield.ui.SearchTextField.superclass.setWidth.call(this, w);
		if (this.tokenWrapEl) {
			this.tokenWrapEl.setWidth(w);
		}
		return this;
	},

	/**
	 * @override
	 */
	onDestroy: function()
	{
		if (this.dropdownPanel) {
			this.dropdownPanel.destroy();
			this.dropdownPanel = null;
		}
		if (this.tokenWrapEl) {
			this.tokenWrapEl.remove();
			this.tokenWrapEl = null;
		}
		Grommunio.common.searchfield.ui.SearchTextField.superclass.onDestroy.call(this);
	}
});

Ext.reg('grommunio.searchtextfield', Grommunio.common.searchfield.ui.SearchTextField);
