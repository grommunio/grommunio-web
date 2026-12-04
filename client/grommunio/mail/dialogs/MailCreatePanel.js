/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.mail.dialogs');

/**
 * @class Grommunio.mail.dialogs.MailCreatePanel
 * @extends Ext.form.FormPanel
 * @xtype grommunio.mailcreatepanel
 *
 * Panel that is used to compose a mail messages.
 */
Grommunio.mail.dialogs.MailCreatePanel = Ext.extend(Ext.form.FormPanel, {
	/**
	 * @cfg {Boolean} useHtml True to enable the HTML editor in this panel.
	 */
	useHtml: false,

	/**
	 * @constructor
	 * @param {Object} config configuration object.
	 */
	constructor: function(config)
	{
		config = config || {};

		config.plugins = Ext.value(config.plugins, []);
		config.plugins.push('grommunio.recordcomponentupdaterplugin');

		config = Ext.applyIf(config, {
			xtype: 'grommunio.mailcreatepanel',
			layout: {
				type: 'vbox',
				align: 'stretch'
			},
			border: false,
			cls: 'grommunio-mailcreatepanel',
			bodyStyle: 'background-color: inherit;',
			defaults: {
				border: false
			},
			items: [
				this.initMessageFormPanel(config)
			]
		});

		Grommunio.mail.dialogs.MailCreatePanel.superclass.constructor.call(this, config);
	},

	/**
	 * Called automatically when the {@link Grommunio.mail.dialogs.MailCreateContentPanel content panel}
	 * is being rendered. This will add a listener to the {@link Grommunio.mail.dialogs.MailCreateContentPanel#bcctoggle} button.
	 * @private
	 */
	onRender: function()
	{
		Grommunio.mail.dialogs.MailCreatePanel.superclass.onRender.apply(this, arguments);

		if (this.dialog) {
			this.mon(this.dialog, 'bcctoggle', this.onDialogBccToggle, this);
			this.mon(this.dialog, 'fromtoggle', this.onDialogFromToggle, this);
		}
	},

	/**
	 * Returns items for the splitbutton
	 * @private
	 */
	initSendAsList: function()
	{
		var recipients = container.getSettingsModel().get('grommunio/v1/contexts/mail/sendas', true);
		var items = [];

		if(Ext.isEmpty(recipients)) {
			return;
		}

		Ext.each(recipients, function(recipient) {
			var record = Grommunio.core.data.RecordFactory.createRecordObjectByCustomType(Grommunio.core.data.RecordCustomObjectType.GROMMUNIO_RECIPIENT, recipient);

			var item = {
				text: record.formatRecipient(true),
				handler: this.onSelectSendAsRecipient,
				scope: this,
				record: record
			};

			items.push(item);
		}, this);

		return items;
	},

	/**
	 * Creates the form panel
	 * @private
	 */
	initMessageFormPanel: function(config)
	{
		var sendAsMenu = this.initSendAsList();
		var hasEmptySendAsList = Ext.isEmpty(sendAsMenu);

		return [{
			xtype: 'container',
			cls: 'grommunio-mailcreatepanel-extrainfo',
			ref: 'extraInfoPanel',
			autoHeight: true,
			hidden: true
		},{
			xtype: 'grommunio.compositefield',
			hideLabel: true,
			ref: 'fromField',
			cls: hasEmptySendAsList ? 'grommunio-mailcreatepanel-field-from-large' : 'grommunio-mailcreatepanel-field-from',
			anchor: '100%',
			autoHeight: true,
			items: [{
				xtype: hasEmptySendAsList ? 'button' : 'splitbutton',
				autoHeight: true,
				text: Grommunio.util.Translations.Label(_('From')),
				handler: this.onSelectUser,
				menu: hasEmptySendAsList ? false : new Ext.menu.Menu({
					showSeparator: false,
					items: sendAsMenu
				}),
				scope: this
			},{
				xtype: 'grommunio.addressbookboxfield',
				fieldLabel: _('From'),
				enableKeyEvents: true,
				ref: '../fromRecipientField',
				boxType: 'grommunio.recipientbox',
				boxStore: new Grommunio.core.data.IPMRecipientStore({
					listeners: {
						// When recipient is added/removed/resolved in from field's
						// store set sent_representing_* properties on record.
						'add': this.onFromRecipientChanged,
						'resolved': this.onFromRecipientChanged,
						'remove': this.onFromRecipientChanged,
						scope: this
					}}),
				flex: 1,
				boxLimit: 1
			}]
		},{
			xtype: 'grommunio.resizablecompositefield',
			hideLabel: true,
			cls: 'grommunio-mailcreatepanel-field-to',
			anchor: '100%',
			autoHeight: false,
			items: [{
				xtype: 'button',
				text: _('To'),
				autoHeight: true,
				handler: function() {
					Grommunio.mail.Actions.openRecipientSelectionContent(this.record, {
						defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO
					});
				},
				scope: this
			},{
				xtype: 'grommunio.recipientfield',
				ref: '../toRecipientField',
				fieldLabel: _('To'),
				enableKeyEvents: true,
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				flex: 1,
				filterRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO,
				defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO
			}]
		},
		{
			xtype: 'grommunio.resizablecompositefield',
			hideLabel: true,
			cls: 'grommunio-mailcreatepanel-field-cc',
			anchor: '100%',
			autoHeight: false,
			items: [{
				xtype: 'button',
				autoHeight: true,
				text: _('Cc'),
				handler: function() {
					Grommunio.mail.Actions.openRecipientSelectionContent(this.record, {
						defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_CC
					});
				},
				scope: this
			},{
				xtype: 'grommunio.recipientfield',
				fieldLabel: _('Cc'),
				enableKeyEvents: true,
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				flex: 1,
				filterRecipientType: Grommunio.core.mapi.RecipientType.MAPI_CC,
				defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_CC
			}]
		},
		{
			xtype: 'grommunio.resizablecompositefield',
			ref: 'bccField',
			hideLabel: true,
			cls: 'grommunio-mailcreatepanel-field-bcc',
			anchor: '100%',
			autoHeight: false,
			items: [{
				xtype: 'button',
				autoHeight: true,
				text: _('Bcc'),
				handler: function() {
					Grommunio.mail.Actions.openRecipientSelectionContent(this.record, {
						defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_BCC
					});
				},
				scope: this
			},{
				xtype: 'grommunio.recipientfield',
				fieldLabel: _('Bcc'),
				enableKeyEvents: true,
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				flex: 1,
				filterRecipientType: Grommunio.core.mapi.RecipientType.MAPI_BCC,
				defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_BCC
			}]
		},
		{
			xtype: 'textfield',
			cls: 'grommunio-mailcreatepanel-field-subject',
			name: 'subject',
			fieldLabel: _('Subject'),
			enableKeyEvents: true,
			value: undefined,
			height: 36,
			emptyText: Grommunio.util.Translations.Label(_('Subject')),
			listeners: {
				change: this.onChange,
				scope: this
			}
		},{
			xtype: 'grommunio.resizablecompositefield',
			hideLabel: true,
			cls: 'grommunio-mailcreatepanel-field-attachments',
			anchor: '100%',
			autoHeight: true,
			items: [{
				xtype: 'grommunio.attachmentbutton',
				autoHeight: true,
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				text: _('Attachments')
			},{
				xtype: 'grommunio.attachmentfield',
				enableKeyEvents: true,
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				flex: 1,
				tabIndex: -1,
				hideLabel: true,
				value: undefined
			}]
		},{
			xtype: 'grommunio.editorfield',
			cls: 'grommunio-mailcreatepanel-field-editor',
			enableKeyEvents: true,
			ref: 'editorField',
			hideLabel: true,
			useHtml:config.useHtml,
			flex: 1,
			listeners: {
				change: this.onBodyChange,
				afterrender: this.onSignatureEditorRender,
				initialized: this.onEditorInitialized,
				valuecorrection: this.onBodyValueCorrection,
				scope: this
			}
		}];
	},

	/**
	 * Updates the panel by loading data from the record into the header template, and
	 * loading the body html into the embedded iframe.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record The record update the panel with.
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 */
	update: function(record, contentReset)
	{
		this.record = record;
		this.getForm().loadRecord(record);
		if(contentReset) {
			this.editorField.setHtmlEditor(this.useHtml, false);
			this.editorField.bindRecord(record);

			var body = '';
			if (this.useHtml) {
				// Prefer explicit html_body for compose to avoid timing races on isOpened/isHTML.
				body = record.get('html_body');
				if (!Ext.isEmpty(body) && Ext.isFunction(record.inlineImgOutlookToGrommunio)) {
					body = record.inlineImgOutlookToGrommunio(body);
				} else if (Ext.isEmpty(body) && Ext.isFunction(record.getBody)) {
					body = record.getBody(true);
				}
				if (Ext.isEmpty(body)) {
					body = Grommunio.core.HTMLParser.convertPlainToHTML(record.get('body') || '');
				}
				if (!Ext.isEmpty(body) && container.getServerConfig().getDOMPurifyEnabled()) {
					body = DOMPurify.sanitize(body);
				}
			} else if (Ext.isFunction(record.getBody)) {
				body = record.getBody(false);
			} else {
				body = record.get('body');
			}

			var applyBody = function() {
				var editorCurrentValue = this.editorField.getValue();
				if (!Ext.isEmpty(body) || Ext.isEmpty(editorCurrentValue)) {
					this.editorField.setValue(body || '');
					if (record.composeHtmlReply && this.editorField.isHtmlEditor()) {
						var component = this.editorField.getEditor();
						// Capture only after TinyMCE has parsed and normalized the initial body.
						component.withEd(function() {
							if (this.record === record && this.editorField.isHtmlEditor()) {
								this.initHtmlReplySignature(component.getEditor());
							}
						}.bind(this));
					}
				}
			};

			applyBody.call(this);

			// Re-apply once after editor initialization to avoid timing races where
			// TinyMCE init/default-formatting wins over the first setValue().
			this.editorField.on('initialized', function() {
				applyBody.call(this);
			}, this, { single: true });
		}

		if (contentReset) {
			record.setDefaultFromRecipeint();
			record.setDefaultCcRecipients();
		}

		this.updateExtraInfoPanel();
	},

	/**
	 * Function will update the {@link #extraInfoPanel} with extra information that should be shown
	 * @private
	 */
	updateExtraInfoPanel: function()
	{
		// clear the previous contents
		var el = this.extraInfoPanel.getEl();
		if(Ext.isDefined(el.dom)) {
			el.dom.innerHTML = '';
		}

		var infoMessage = this.getExtraInfoMessage();

		if (infoMessage) {
			el.createChild({tag: 'div', html: infoMessage});
		}

		this.extraInfoPanel.setVisible(infoMessage !== false);
		this.doLayout();
	},

	/**
	 * Helper function to prepare extra-info-message based on configured flag properties.
	 *
	 * @param {String|Boolean} Message to show, false otherwise.
	 */
	getExtraInfoMessage: function()
	{
		var flagStatus = this.record.get('flag_status');
		if (flagStatus !== Grommunio.core.mapi.FlagStatus.flagged) {
			return false;
		}

		var configuredFlag = Grommunio.common.flags.Util.getConfiguredFlag(this.record);
		if (configuredFlag === 'no_date' || Ext.isEmpty(configuredFlag)) {
			return _("This message will be flagged for follow up when it is sent.");
		}

		// # TRANSLATORS: {0} is the follow-up period, e.g. 'today' or 'next week'
		return String.format(_("This message will be flagged for follow up {0} when it is sent."), configuredFlag);
	},

	/**
	 * Event handler for the {@link Grommunio.common.ui.HtmlEditor#valuecorrection valuecorrection}
	 * event handler which is fired when the Browser has changed the HTML data after it has been set
	 * into the {@link Grommunio.common.ui.HtmlEditor}. This will apply the corrected value
	 * directly back into the {@link #record} to ensure we don't consider this as a change (as technically
	 * the data is still the same, but the browser formatted/validated it).
	 * @param {Grommunio.common.ui.HtmlEditor} field The field which fired the event
	 * @param {String} value The corrected value
	 * @param {String} oldValue the original value which was applied.
	 * @private
	 */
	onBodyValueCorrection: function(field, value, oldValue)
	{
		var record = this.record;

		if (this.editorField.isHtmlEditor()) {
			record.data.html_body = record.inlineImgGrommunioToOutlook(value);
		} else {
			record.data.body = value;
		}

		// Go for valuecorrection after record gets opened
		this.record.store.on('open', this.onRecordOpen, this);
	},

	/**
	 * Event Handler for {@link Grommunio.core.data.IPMStore store} open event. Handling a
	 * special situation where two open requests made to server while double clicking
	 * the mail from grid, first for tab panel, second for preview panel.
	 * The html_body property of record, which belongs to tab panel, gets updated while
	 * handling the response of second open request discarding the tinyMCE incurred changes,
	 * left us with the situation where UI and underlying record differs.
	 * To resolve this, we need to go for valuecorrection once the record gets opened successfully.
	 *
	 * @param {Grommunio.core.data.IPMStore} store The store of the record.
	 * @param {Grommunio.core.data.IPMRecord} record The record which will be converted to a task
	 */
	onRecordOpen: function(store, record)
	{
		if (this.editorField) {
			var fieldValue = this.editorField.getValue();
			var recordBody = false;

			if (Ext.isFunction(record.getBody)) {
				recordBody = record.getBody(this.editorField.isHtmlEditor());
			}

			// Go further only if editor value differs with html_body of record
			if ( fieldValue !== recordBody ) {
				this.onBodyValueCorrection(this.editorField, fieldValue);
			}
		}
	},

	/**
	 * Update the given {@link Grommunio.core.data.IPMRecord record} with
	 * the values from this {@link Ext.Panel panel}.
	 * @param {Grommunio.core.data.IPMRecord} record The record to update
	 */
	updateRecord: function(record)
	{
		record.beginEdit();
		this.getForm().updateRecord(record);

		// A keyboard save may duplicate subject here because the subject field only
		// fires its change event when it loses focus (before onChange has a chance
		// to keep normalized_subject in sync).
		if (record.isModified('subject')) {
			record.set('normalized_subject', record.get('subject'));
		}

		record.setBody(this.editorField.getValue(), this.editorField.isHtmlEditor());

		record.endEdit();
	},

	/**
	 * @param {Object} field The field updated field
	 * @param {Object} value The value of the field updated
	 * @private
	 */
	onChange: function(field, value)
	{
		var record = this.record;
		var fieldname = field.name;
		if(fieldname === 'subject') {
			record.set('normalized_subject', value);
			record.set(fieldname, value);
		}
	},

	/**
	 * Event handler which is triggered when one of the Input fields
	 * has been changed by the user. It will validate the new value,
	 * and if correct, will apply it to the {@link Grommunio.core.data.IPMRecord record}.
	 * @param {Ext.form.Field} field The {@link Ext.form.Field field} which was changed.
	 * @param {Mixed} newValue The new value
	 * @param {Mixed} oldValue The old value
	 * @private
	 */
	onBodyChange: function(field, newValue, oldValue)
	{
		var record = this.record;

		if (!this.editorField.isHtmlEditor()) {
			this.updatePlainTextSignaturePosition(this.editorField.getValue());
		}

		record.beginEdit();

		record.setBody(this.editorField.getValue(), this.editorField.isHtmlEditor());

		record.endEdit();
	},

	/**
	 * Event handler which is triggered when {@link Grommunio.common.ui.HtmlEditor editor}
	 * is created inside the editor field.
	 * @param {Grommunio.common.ui.HtmlEditor} htmlEditor The editor which is initialized.
	 * @param {tinymce.Editor} tinymceEditor The tinymce editor instance
	 * @private
	 */
	onEditorInitialized: function(htmlEditor, tinymceEditor)
	{
		/*
		 * Fixed issue with FF that when we change focus in FF using tab key it sets focus
		 * on iframe's 'document' element rather then 'body' element, so register keymap
		 * event on iframe's 'document'.
		 * Another issue is that Ext.Element.get will return null for document element of iframes
		 * because actually it isn't Ext.Element, So we need to create a dummy element explicitly
		 * using editor's(iframe's) document element.
		 */
		var element = new Ext.Element(tinymceEditor.getDoc());

		// Here we are passing dialog as a component and editor's document as element, so
		// that when key events are fired on the element it will pass dialog component
		// as an argument in callback function.
		Grommunio.core.KeyMapMgr.activate(this.dialog, 'global', element);
		Grommunio.core.KeyMapMgr.activate(this.dialog, 'contentpanel.record.message', element);
	},

	/**
	 * Event handler that is fired when the BCC field visibility must be changed.
	 * This will update UI of the {@link Grommunio.mail.dialogs.MailCreateContentPanel}
	 * @param {Grommunio.core.ui.ContentPanel} contentpanel
	 * @param {Boolean} enabled true if the BCC field should be shown
	 * @private
	 */
	onDialogBccToggle: function(contentpanel, enabled)
	{
		this.bccField.setVisible(enabled);
		this.doLayout();
	},

	/**
	 * Event handler that is fired when the BCC field visibility must be changed.
	 * This will update UI of the {@link Grommunio.mail.dialogs.MailCreateContentPanel}
	 * @param {Grommunio.core.ui.ContentPanel} contentpanel
	 * @param {Boolean} enabled true if the BCC field should be shown
	 * @private
	 */
	onDialogFromToggle: function(contentpanel, enabled)
	{
		this.fromField.setVisible(enabled);
		this.doLayout();
	},

	/**
	 * Compare serialized editor content, excluding TinyMCE's transient DOM state.
	 * @private
	 */
	htmlSignatureFingerprint: function(editor, node)
	{
		return editor.serializer.serialize(node.cloneNode(true), { getInner: false });
	},

	/**
	 * Recognize empty editor paragraphs and formatting-only whitespace.
	 * Do not treat images, tables, links or other non-text content as blank.
	 * @private
	 */
	isHtmlSignatureBlank: function(node)
	{
		if (!node) {
			return false;
		}
		if (node.nodeType === 3) {
			return !node.nodeValue.trim();
		}
		return node.nodeType === 1 && node.tagName === 'P' &&
			!node.textContent.trim() && !node.id &&
			Array.from(node.querySelectorAll('*')).every(function(child) {
				return child.tagName === 'BR' || child.tagName === 'SPAN';
			});
	},

	/**
	 * Remember the initial normalized quote and the compose-owned signature.
	 * State lives on the panel, not in the message or its serialized HTML.
	 * @private
	 */
	initHtmlReplySignature: function(editor)
	{
		if (!editor || !editor.getBody() || !this.record || !this.record.composeHtmlReply ||
			(this.htmlReplySignatureState && this.htmlReplySignatureState.record === this.record)) {
			return;
		}
		var body = editor.getBody();
		var quote = body.lastChild;
		while (this.isHtmlSignatureBlank(quote)) {
			quote = quote.previousSibling;
		}
		// The reply/forward template generates a final top-level blockquote.
		if (!quote || quote.nodeType !== 1 || quote.tagName !== 'BLOCKQUOTE') {
			return;
		}
		var signature = Array.from(body.children).find(function(node) {
			return node.classList.contains('signatureContainer');
		}) || null;
		var state = {
			record: this.record,
			quote: this.htmlSignatureFingerprint(editor, quote),
			signature: signature,
			knownSignatures: new Set(),
			quotedSignatures: new Set(),
			spacers: []
		};
		if (signature) {
			state.knownSignatures.add(this.htmlSignatureFingerprint(editor, signature));
		}
		Array.from(quote.querySelectorAll('.signatureContainer')).forEach(function(node) {
			state.quotedSignatures.add(this.htmlSignatureFingerprint(editor, node));
		}, this);
		this.htmlReplySignatureState = state;
	},

	/**
	 * Replace and reposition an HTML reply/forward signature. An unchanged quote
	 * must still be the final substantive block after removing the old signature.
	 * Otherwise append at the end of the editor, outside any blockquote.
	 * @private
	 */
	setHtmlReplySignature: function(editor, signatureData, model)
	{
		var body = editor.getBody();
		var state = this.htmlReplySignatureState;
		if (!state || state.record !== this.record) {
			// No trustworthy baseline (e.g. format conversion). Do not guess which
			// existing block is the original message or delete an unknown signature.
			state = { record: this.record, quote: null, signature: null,
				knownSignatures: new Set(), quotedSignatures: new Set(), spacers: [] };
			this.htmlReplySignatureState = state;
		}
		var signature = state.signature;
		var isComposeSignature = function(node) {
			return node && body.contains(node) && node.classList.contains('signatureContainer') &&
				!node.closest('blockquote') && !node.parentElement.closest('.signatureContainer');
		};
		if (!isComposeSignature(signature)) {
			// Undo/redo can recreate DOM nodes. Only recover a uniquely identifiable
			// signature that was previously inserted by this compose panel.
			var intactQuote = state.quote !== null && Array.from(body.children).some(function(node) {
				return node.tagName === 'BLOCKQUOTE' && this.htmlSignatureFingerprint(editor, node) === state.quote;
			}, this);
			var matches = Array.from(body.querySelectorAll('.signatureContainer')).filter(function(node) {
				if (!isComposeSignature(node)) {
					return false;
				}
				var fingerprint = this.htmlSignatureFingerprint(editor, node);
				return state.knownSignatures.has(fingerprint) &&
					(intactQuote || !state.quotedSignatures.has(fingerprint));
			}, this);
			signature = matches.length === 1 ? matches[0] : null;
		}

		// Use the same signature wrapper and DOM API as the existing HTML path.
		var wrapper = editor.getDoc().createElement('div');
		var signatureHtml = model.wrapSignature(signatureData);
		if (container.getServerConfig().getDOMPurifyEnabled()) {
			signatureHtml = DOMPurify.sanitize(signatureHtml);
		}
		editor.dom.setHTML(wrapper, signatureHtml);
		var replacement = wrapper.querySelector('.signatureContainer');
		var spacer = wrapper.querySelector('p');
		if (!replacement || !spacer) {
			return;
		}
		var field = this.editorField;
		var previousValue = field.getValue();
		var panel = this;
		editor.undoManager.transact(function() {
			if (signature) {
				state.knownSignatures.add(panel.htmlSignatureFingerprint(editor, signature));
				signature.remove();
			}
			// Remove only empty separators that we previously inserted ourselves.
			state.spacers.forEach(function(node) {
				if (node.parentNode === body && panel.isHtmlSignatureBlank(node)) {
					node.remove();
				}
			});
			state.spacers = [];

			var last = body.lastChild;
			while (panel.isHtmlSignatureBlank(last)) {
				last = last.previousSibling;
			}
			var anchor = last && last.nodeType === 1 && last.tagName === 'BLOCKQUOTE' &&
				state.quote !== null && panel.htmlSignatureFingerprint(editor, last) === state.quote ? last : null;

			// Reuse one existing blank paragraph immediately before the insertion
			// point; discard only additional blank paragraphs at that boundary.
			var previous = anchor ? anchor.previousSibling : body.lastChild;
			var blank = null;
			while (panel.isHtmlSignatureBlank(previous)) {
				var earlier = previous.previousSibling;
				if (previous.nodeType === 1 && !blank) {
					blank = previous;
				} else {
					previous.remove();
				}
				previous = earlier;
			}
			if (!blank) {
				blank = spacer.cloneNode(true);
				body.insertBefore(blank, anchor);
				state.spacers.push(blank);
			}
			body.insertBefore(replacement, anchor);
			if (anchor) {
				var after = spacer.cloneNode(true);
				body.insertBefore(after, anchor);
				state.spacers.push(after);
			}
			state.signature = replacement;
			state.knownSignatures.add(panel.htmlSignatureFingerprint(editor, replacement));
			editor.selection.select(replacement);
			editor.selection.collapse(false);
		});
		editor.nodeChanged();
		field.currentSignatureHtml = editor.dom.getOuterHTML(replacement);
		this.onBodyChange(field, field.getValue(), previousValue);
	},

	/**
	 * @param {Number} signatureId, The signatureId which is used to get correct signature.
	 * which is going to be added in editor.
	 */
	setSignatureInEditor: function(signatureId)
	{
		var model = this.dialog.getContextModel();
		var useHtmlEditor = this.editorField.isHtmlEditor();
		var signatureData = model.getSignatureData(useHtmlEditor, signatureId, false);

		if (Ext.isEmpty(signatureData)) {
			return;
		}

		if (!useHtmlEditor) {
			this.setPlainTextSignature(signatureData);
			return;
		}

		if (useHtmlEditor) {
			var editorComponent = this.editorField.getEditor();
			if (editorComponent && Ext.isFunction(editorComponent.getEditor)) {
				var tinyMceEditor = editorComponent.getEditor();
				if (tinyMceEditor && tinyMceEditor.dom) {
					if (this.record.composeHtmlReply) {
						this.setHtmlReplySignature(tinyMceEditor, signatureData, model);
						return;
					}
					var bodyElement = tinyMceEditor.getBody();
					var existingSignature = null;

					Ext.each(tinyMceEditor.dom.select('.signatureContainer') || [], function(node) {
						// Ignore signatures belonging to quoted messages.
						if (bodyElement.contains(node) &&
						    !node.closest('blockquote') &&
						    !node.parentElement.closest('.signatureContainer') ) {
							existingSignature = node;
							return false;
						}
					});

					if (existingSignature) {
						// Replace the content of the existing signature container instead of appending a new one.
						tinyMceEditor.undoManager.transact(function() {
							tinyMceEditor.dom.setHTML(existingSignature, signatureData);
							tinyMceEditor.selection.select(existingSignature);
							tinyMceEditor.selection.collapse(false);
						});
						tinyMceEditor.nodeChanged();
						this.editorField.currentSignatureHtml = tinyMceEditor.dom.getOuterHTML(existingSignature);

						return;
					}
				}
			}

			signatureData = model.wrapSignature(signatureData);
			this.editorField.currentSignatureHtml = signatureData;
		}

		this.editorField.insertAtCursor(signatureData);
	},

	/**
	 * Track individual textarea edits, including paste and deletion.
	 * @param {Grommunio.common.ui.EditorField} field The compose editor
	 * @private
	 */
	onSignatureEditorRender: function(field)
	{
		var plainEditor = field.items.itemAt(1);
		var attach = function() {
			this.mon(plainEditor.getEl(), 'input', function() {
				if (this.record && !field.isHtmlEditor()) {
					this.updatePlainTextSignaturePosition(plainEditor.getValue());
				}
			}, this);
		};
		if (plainEditor.rendered) {
			attach.call(this);
		} else {
			this.mon(plainEditor, 'afterrender', attach, this, { single: true });
		}
	},

	/**
	 * Relocate the tracked signature after edits outside it. Never search quoted
	 * text or replace an unrelated occurrence of the same words.
	 * @param {String} body Current plain-text body
	 * @return {Object|null} The tracked signature, if still identifiable
	 * @private
	 */
	updatePlainTextSignaturePosition: function(body)
	{
		var signature = this.record.composePlainTextSignature;
		if (!signature) {
			return null;
		}

		body = (body || '').replace(/\r\n?/g, '\n');
		var previous = signature.body;
		var start = signature.start;
		var end = start + signature.text.length;
		if (body === previous) {
			return signature;
		}

		// Find the unchanged prefix and suffix of the previous body. A signature
		// wholly inside either region can be relocated without replacing other text.
		var prefix = 0;
		var limit = Math.min(previous.length, body.length);
		while (prefix < limit && previous.charAt(prefix) === body.charAt(prefix)) {
			prefix++;
		}
		var suffix = 0;
		while (suffix < limit && previous.charAt(previous.length - suffix - 1) === body.charAt(body.length - suffix - 1)) {
			suffix++;
		}

		var inPrefix = end <= prefix;
		var inSuffix = start >= previous.length - suffix;
		var shiftedStart = start + body.length - previous.length;
		if (inPrefix && inSuffix && start !== shiftedStart) {
			// An identical occurrence makes the edit ambiguous. Do not guess.
			signature = null;
		} else if (inPrefix || inSuffix) {
			start = inPrefix ? start : shiftedStart;
			// Retain ownership of the separator only while it is still adjacent.
			var separator = signature.separator || '';
			if (start < separator.length || body.slice(start - separator.length, start) !== separator) {
				separator = '';
			}
			signature = { body: body, start: start, text: signature.text, separator: separator };
		} else {
			// The signature was edited or removed. Preserve the user's text.
			signature = null;
		}

		this.record.composePlainTextSignature = signature;
		return signature;
	},

	/**
	 * Replace the tracked signature or insert a new one with a blank line before it.
	 * Replies and forwards put it before an unchanged quote, or at the end if
	 * the original message has been edited.
	 * @param {String} text The selected signature without separating newlines
	 * @private
	 */
	setPlainTextSignature: function(text)
	{
		var field = this.editorField;
		var editor = field.getEditor();
		var textarea = editor.getEl().dom;
		var body = textarea.value;
		text = text.replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '');
		if (!text) {
			return;
		}

		var signature = this.updatePlainTextSignaturePosition(body);
		var start = signature ? signature.start : textarea.selectionStart;
		var end = signature ? start + signature.text.length : start;
		var quote = this.record.composePlainTextQuote;
		var before;
		var after;

		if (typeof quote === 'string') {
			// Remove only the tracked signature and its own separator. Never
			// remove matching text from the original message or the user's reply.
			var separator = signature && signature.separator || '';
			var removeStart = start;
			if (signature && start >= separator.length &&
				body.slice(start - separator.length, start) === separator) {
				removeStart -= separator.length;
			}
			var withoutSignature = signature ? body.slice(0, removeStart) + body.slice(end) : body;

			if (quote && withoutSignature.endsWith(quote)) {
				// The complete original message is unchanged. Insert after all
				// the user's text, not at the current caret or old signature.
				before = withoutSignature.slice(0, withoutSignature.length - quote.length);
				after = '\n\n' + quote;
			} else {
				// The quote has changed or is no longer an intact suffix.
				before = withoutSignature;
				after = '';
			}
		} else {
			before = body.slice(0, start);
			after = body.slice(end);
			// Inserting at a caret must not discard a selection or join the
			// signature directly to existing text following the caret.
			if (!signature && after && after.charAt(0) !== '\n') {
				after = '\n\n' + after;
			}
		}

		// Two newline characters give exactly one empty line before the
		// signature, regardless of how many blank lines already exist.
		before = before.replace(/(?:\n[ \t]*)+$/, '');
		var spacing = '\n\n';
		start = before.length + spacing.length;
		var value = before + spacing + text + after;

		field.setValue(value);
		this.record.composePlainTextSignature = {
			body: textarea.value,
			start: start,
			text: text,
			separator: spacing
		};
		editor.focus();
		textarea.setSelectionRange(start + text.length, start + text.length);
		// Programmatic textarea updates must also update the compose record.
		this.onBodyChange(field, field.getValue(), body);
	},

	/**
	 * Fill the From field with the selected sender or the implicit own address.
	 * @param {Grommunio.core.data.IPMRecipientRecord|Boolean} recipient The selected sender, or false if none.
	 * @param {Boolean} fillOwnAddress Whether to display the logged-in user's address as a fallback.
	 * @return {Boolean} Whether the field was filled.
	 */
	setInitialFromRecipient: function(recipient, fillOwnAddress)
	{
		var store = this.fromRecipientField.getBoxStore();
		if (!recipient && fillOwnAddress) {
			var user = container.getUser();
			var address = user.getSMTPAddress() || user.getUserName();
			if (address) {
				recipient = Grommunio.core.data.RecordFactory.createRecordObjectByCustomType(Grommunio.core.data.RecordCustomObjectType.GROMMUNIO_RECIPIENT, {
					display_name: address,
					email_address: address,
					smtp_address: address,
					address_type: 'SMTP',
					entryid: user.getEntryId(),
					search_key: user.getSearchKey()
				});
				this.implicitFromRecipient = recipient;
			}
		}

		if (recipient) {
			store.removeAll();
			store.add(recipient);
		} else if (this.implicitFromRecipient && store.getAt(0) === this.implicitFromRecipient) {
			store.remove(this.implicitFromRecipient);
		}

		return !!recipient;
	},

	/**
	 * Function will be called when user/recipients is added/removed or resolved
	 * which is added in from field.
	 * Function will set sent_representing_* properties to send mails on behalf.
	 * @private
	 */
	onFromRecipientChanged: function(store, changedRecipient)
	{
		var recipientRecord = store.getAt(0);
		this.getTopToolbar().showFrom.setDisabled(!!recipientRecord);

		// The implicit address is already used by the server for ordinary mail.
		// Displaying or removing it should not change the message's Send As identity.
		if (this.implicitFromRecipient && (recipientRecord === this.implicitFromRecipient ||
			(!recipientRecord && changedRecipient === this.implicitFromRecipient))) {
			return;
		}

		var record = this.record;
		record.beginEdit();

		if(recipientRecord) {
			record.set('sent_representing_name', recipientRecord.get('display_name'));
			record.set('sent_representing_email_address', recipientRecord.get('email_address'));
			record.set('sent_representing_address_type', recipientRecord.get('address_type'));
			record.set('sent_representing_entryid', recipientRecord.get('entryid'));
			record.set('sent_representing_search_key', recipientRecord.get('search_key'));
			var smtpAddress = recipientRecord.get('smtp_address');
			if (Grommunio.core.Util.validateEmailAddress(smtpAddress)) {
				record.set('sent_representing_smtp_address', smtpAddress);
			}
		} else {
			record.set('sent_representing_name', '');
			record.set('sent_representing_email_address', '');
			record.set('sent_representing_address_type', '');
			record.set('sent_representing_entryid', '');
			record.set('sent_representing_search_key', '');
			// Also clear the SMTP address, otherwise the removed identity
			// survives on the saved message.
			record.set('sent_representing_smtp_address', '');
		}

		record.endEdit();
	},

	/**
	 * Event handler which is fired when the user presses the 'Name' button.
	 * This will open the Address Book User Selection Dialog to select a user.
	 * @private
	 */
	onSelectUser: function()
	{
		Grommunio.common.Actions.openABUserSelectionContent({
			callback: this.abCallBack,
			scope: this,
			hideContactsFolders: true,
			listRestriction: {
				hide_users: ['system', 'everyone'],
				hide_companies: true
			}
		});
	},

	/**
	 * Event handler which is fired when the user selects a send as recipient for from field.
	 *
	 * @private
	 */
	onSelectSendAsRecipient: function(item)
	{
		if(!item.record) {
			// can't do anything here
			return;
		}

		var store = this.fromRecipientField.getBoxStore();

		// We need to maintain that in from field there should be only one user,
		// So remove earlier added user.
		store.removeAll();
		store.add(item.record);
	},

	/**
	 * Callback function for {@link Grommunio.addressbook.dialogs.ABUserSelectionContent AddressBook}
	 * @param {Ext.data.Record} record user selected from AddressBook
	 * @private
	 */
	abCallBack: function(record)
	{
		var store = this.fromRecipientField.getBoxStore();

		// We need to maintain that in from field there should be only one user,
		// So remove earlier added user.
		store.removeAll();
		store.add(record.convertToRecipient());
	}
});

Ext.reg('grommunio.mailcreatepanel', Grommunio.mail.dialogs.MailCreatePanel);
