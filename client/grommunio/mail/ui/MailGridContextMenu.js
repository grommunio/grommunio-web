/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.mail.ui');

/**
 * @class Grommunio.mail.ui.MailGridContextMenu
 * @extends Grommunio.core.ui.menu.ConditionalMenu
 * @xtype grommunio.mailgridcontextmenu
 *
 * Extend {@link Grommunio.core.ui.menu.ConditionalMenu ConditionalMenu} to add the
 * {@link Grommunio.core.ui.menu.ConditionalItems ConditionalItems} for the
 * MailContext.
 */
Grommunio.mail.ui.MailGridContextMenu = Ext.extend(Grommunio.core.ui.menu.ConditionalMenu, {
	// Insertion points for this class
	/**
	 * @insert context.mail.contextmenu.actions
	 * Insertion point for adding actions menu items into the context menu
	 * @param {Grommunio.mail.ui.MailGridContextMenu} contextmenu This contextmenu
	 */
	/**
	 * @insert context.mail.contextmenu.options
	 * Insertion point for adding options menu items into the context menu
	 * @param {Grommunio.mail.ui.MailGridContextMenu} contextmenu This contextmenu
	 */

	/**
	 * @cfg {Grommunio.mail.MailContext} context The context to which this panel belongs
	 */
	context: undefined,

	/**
	 * The {@link Grommunio.mail.MailContextModel} which is obtained from the {@link #context}.
	 * @property
	 * @type Grommunio.mail.MailContextModel
	 */
	model: undefined,

	/**
	 * @cfg {Grommunio.core.data.IPMRecord[]} The records on which this context menu acts
	 */
	records: undefined,

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};

		if ( !Ext.isDefined(config.model) ){
			if ( Ext.isDefined(config.context) ) {
				config.model = config.context.getModel();
			} else {
				config.model = container.getContextByName('mail').getModel();
			}
		}

		Ext.applyIf(config, {
			items: [
				this.createContextOperationItems(),
				{ xtype: 'menuseparator' },
				this.createContextCategorizedItems(config),
				{ xtype: 'menuseparator' },
				this.createContextCopyMoveItems(),
				{ xtype: 'menuseparator' },
				this.createContextActionItems(config),
				{ xtype: 'menuseparator' },
				this.createContextOptionItems(config.records)
			]
		});

		Grommunio.mail.ui.MailGridContextMenu.superclass.constructor.call(this, config);

		this.mon(this.model.getStore(),'load',this.onLoad,this);
	},

	/**
	 * Create the Operation context menu items
	 * @return {Grommunio.core.ui.menu.ConditionalItem[]} The list of Operation context menu items
	 * @private
	 */
	createContextOperationItems: function()
	{
		return[{
			text: _('Open'),
			iconCls: 'icon_open',
			singleSelectOnly: true,
			handler: this.onContextItemOpen,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Reply'),
			iconCls: 'icon_reply',
			beforeShow: this.onMenuItemBeforeShow,
			singleSelectOnly: true,
			responseMode: Grommunio.mail.data.ActionTypes.REPLY,
			handler: this.onContextItemResponse,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Reply All'),
			iconCls: 'icon_reply_all',
			singleSelectOnly: true,
			beforeShow: this.onMenuItemBeforeShow,
			responseMode: Grommunio.mail.data.ActionTypes.REPLYALL,
			handler: this.onContextItemResponse,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Forward'),
			iconCls: 'icon_forward',
			singleSelectOnly: true,
			beforeShow: this.onMenuItemBeforeShow,
			responseMode: Grommunio.mail.data.ActionTypes.FORWARD,
			handler: this.onContextItemResponse,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Reply with Meeting'),
			iconCls: 'icon_new_meeting_request',
			beforeShow: this.onReplyWithMeetingBeforeShow,
			handler: this.onContextItemReplyWithMeeting,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Delete'),
			iconCls: 'icon_delete',
			handler: this.onContextItemDelete,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Mark Read'),
			name: 'mark_read',
			iconCls: 'icon_mail icon_mail_read',
			beforeShow: this.onReadFlagItemBeforeShow,
			handler: this.onReadFlagItemClicked,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Mark Unread'),
			name: 'mark_unread',
			iconCls: 'icon_mail icon_mail_unread',
			beforeShow: this.onReadFlagItemBeforeShow,
			handler: this.onReadFlagItemClicked,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Edit as New'),
			iconCls: 'icon_edit_as_new_mail',
			singleSelectOnly: true,
			beforeShow: this.onMenuItemBeforeShow,
			responseMode: Grommunio.mail.data.ActionTypes.EDIT_AS_NEW,
			handler: this.onContextItemResponse,
			scope: this
		}];
	},

	/**
	 * Create the Categorized context menu items
	 * @param {Grommunio.core.data.IPMRecord[]} records The records on which this context menu acts.
	 * @return {Grommunio.core.ui.menu.ConditionalItem[]} The list of Categorized context menu items
	 * @private
	 */
	createContextCategorizedItems: function(config)
	{
		return[{
			xtype: 'grommunio.conditionalitem',
			text: _('Categories'),
			cls: 'k-unclickable',
			iconCls: 'icon_categories',
			hideOnClick: false,
			menu: {
				xtype: 'grommunio.categoriescontextmenu',
				records: config.records
			}
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Follow up'),
			cls: 'k-unclickable',
			iconCls: 'icon_flag_red',
			hideOnClick: false,
			menu: {
				xtype: 'grommunio.flagsmenu',
				records: config.records,
				shadowEdit: config.shadowEdit
			},
			scope: this
		}];
	},

	/**
	 * Create the Copy Move context menu items
	 * @return {Grommunio.core.ui.menu.ConditionalItem[]} The list of Copy Move context menu items
	 * @private
	 */
	createContextCopyMoveItems: function()
	{
		return[{
			xtype: 'grommunio.conditionalitem',
			text: _('Copy/Move'),
			iconCls: 'icon_copy',
			hideOnDisabled: false,
			handler: this.onCopyMove,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Move to Folder'),
			cls: 'k-unclickable',
			iconCls: 'icon_folder_note',
			hideOnClick: false,
			beforeShow: this.onQuickMoveBeforeShow,
			menu: {
				items: []
			},
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Move to Junk Folder'),
			cls: 'k-unclickable',
			iconCls: 'icon_folder_default_junk',
			hideOnClick: false,
			beforeShow: this.onMoveToJunkBeforeShow,
			menu: {
				xtype: 'grommunio.conditionalmenu',
				items: [{
					xtype: 'grommunio.conditionalitem',
					text: _('Move to Junk Folder'),
					iconCls: 'icon_folder_default_junk',
					handler: this.onContextItemJunk,
					scope: this
				},{
					xtype: 'grommunio.conditionalitem',
					text: _('Move to Junk Folder and add the Email to blacklist'),
					iconCls: 'icon_folder_default_junk',
					singleSelectOnly: true,
					hideOnDisabled: false,
					beforeShow: this.onJunkBlacklistBeforeShow,
					blacklistDomain: false,
					handler: this.onContextItemJunkAndBlacklist,
					scope: this
				},{
					xtype: 'grommunio.conditionalitem',
					text: _('Move to Junk Folder and add the domain to blacklist'),
					iconCls: 'icon_folder_default_junk',
					singleSelectOnly: true,
					hideOnDisabled: false,
					beforeShow: this.onJunkBlacklistBeforeShow,
					blacklistDomain: true,
					handler: this.onContextItemJunkAndBlacklist,
					scope: this
				}]
			},
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Not Junk Email'),
			iconCls: 'icon_folder_default_inbox',
			beforeShow: this.onNotJunkBeforeShow,
			handler: this.onContextItemNotJunk,
			scope: this
		}];
	},

	/**
	 * Create the Action context menu items
	 * @param {Object} config The configuration object which used to create action context menu item.
	 * @return {Grommunio.core.ui.menu.ConditionalItem[]} The list of Action context menu items
	 * @private
	 */
	createContextActionItems: function(config)
	{
		return [{
			xtype: 'grommunio.conditionalitem',
			text: _('Send to…'),
			iconCls: 'icon_embed_attachment',
			singleSelectOnly: true,
			beforeShow: this.onMenuItemBeforeShow,
			responseMode: Grommunio.mail.data.ActionTypes.FORWARD_ATTACH,
			handler: this.onContextItemResponse,
			scope: this
		}, {
			xtype: 'grommunio.conditionalitem',
			text: _('Export as'),
			cls: 'k-unclickable',
			iconCls: 'icon_export',
			hideOnClick: false,
			menu: {
				xtype: 'grommunio.exportascontextmenu',
				records: config.records,
				model: config.model
			}
		},
			container.populateInsertionPoint('context.mail.contextmenu.actions', this)
		];
	},

	/**
	 * Create the Option context menu items
	 * @param {Grommunio.core.data.IPMRecord[]} records The records on which this context menu acts.
	 * @return {Grommunio.core.ui.menu.ConditionalItem[]} The list of Option context menu items
	 * @private
	 */
	createContextOptionItems: function(records)
	{
		return[{
			xtype: 'grommunio.conditionalitem',
			text: _('Rules'),
			singleSelectOnly: true,
			cls: 'k-unclickable',
			iconCls: 'grommunio-settings-category-rules',
			hideOnClick: false,
			menu: {
				xtype: 'grommunio.rulescontextmenu',
				records: records
			}
		},
		container.populateInsertionPoint('context.mail.contextmenu.topoptions', this),
		// Not through the insertion point above: items there appear in plugin
		// load order, which would put "Create note" ahead of "Create task".
		Grommunio.note.Actions.createLinkedNoteContextItem(), {
			xtype: 'grommunio.conditionalitem',
			text: _('Print'),
			iconCls: 'icon_print',
			singleSelectOnly: true,
			handler: this.onContextItemPrint,
			scope: this
		},{
			xtype: 'grommunio.conditionalitem',
			text: _('Options'),
			iconCls: 'icon_cogwheel',
			beforeShow: this.onMenuItemBeforeShow,
			singleSelectOnly: true,
			handler: this.onContextItemOptions,
			scope: this
		},
			container.populateInsertionPoint('context.mail.contextmenu.options', this)];
	},

	/**
	 * Returns the records a single-message action (open, reply, forward, ...)
	 * of this menu should act on. When the menu was opened for a conversation
	 * header, such actions act on the newest message of the conversation
	 * instead of on every message of it.
	 *
	 * @return {Grommunio.core.data.IPMRecord[]} The records to act on.
	 * @private
	 */
	getResponseRecords: function()
	{
		if (this.conversationHeader === true && !Ext.isEmpty(this.records)) {
			// The conversation items are ordered newest first.
			return [ this.records[0] ];
		}

		return this.records;
	},

	/**
	 * Event handler which is called when the user selects the 'Open in window'
	 * item in the context menu. This will open the item in a new browser window.
	 * @private
	 */
	onContextItemOpen: function()
	{
		Grommunio.common.Actions.openMessageContent(this.getResponseRecords());
	},

	/**
	 * Event handler which is called when the user selects the 'Print'
	 * item in the context menu. This will open the print dialog for this record.
	 * @private
	 */
	onContextItemPrint: function()
	{
		Grommunio.common.Actions.openPrintDialog(this.records);
	},

	/**
	 * Called when one of the "Reply"/"Reply All"/"Forward"/"Edit as New" menuitems are clicked.
	 * @param {Ext.Button} button The button which was clicked
	 * @private
	 */
	onContextItemResponse: function(button)
	{
		var records = this.getResponseRecords();

		// For meeting request messages, the Forward action should do a
		// proper meeting forward (address book selection) rather than
		// a plain email forward.
		if (button.responseMode === Grommunio.mail.data.ActionTypes.FORWARD &&
			records.length === 1) {
			var messageClass = records[0].get('message_class') || '';
			if (messageClass.indexOf('IPM.Schedule.Meeting') === 0 &&
				messageClass.indexOf('IPM.Schedule.Meeting.Notification') !== 0) {
				Grommunio.calendar.Actions.openForwardMeetingRequestContent(records[0]);
				return;
			}
		}
		Grommunio.mail.Actions.openCreateMailResponseContent(records, this.model, button.responseMode);
	},

	/**
	 * Shows the 'Reply with Meeting' item when the menu acts on a single mail.
	 * @param {Grommunio.core.ui.menu.ConditionalItem} item The item to show or hide
	 * @private
	 */
	onReplyWithMeetingBeforeShow: function(item)
	{
		var records = this.getResponseRecords();
		item.setVisible(Array.isArray(records) && records.length === 1 && Grommunio.calendar.Actions.canReplyWithMeeting(records[0]));
	},

	/**
	 * Called when the 'Reply with Meeting' menuitem is clicked.
	 * @private
	 */
	onContextItemReplyWithMeeting: function()
	{
		Grommunio.calendar.Actions.replyWithMeeting(this.getResponseRecords()[0]);
	},

	/**
	 * Event handler which determines if menu items should be visible or not.
	 * It will check if record is faulty then hide menu items which are not supported.
	 *
	 * @param {Grommunio.core.ui.menu.ConditionalItem} item The item to enable/disable
	 * @param {Grommunio.core.data.IPMRecord[]} records The records which must be checked
	 * to see if the item must be enabled or disabled.
	 * @private
	 */
	onMenuItemBeforeShow: function(item, records)
	{
		Ext.each(records, function(record) {
			if(record.isFaultyMessage()) {
				// hide menu item and break the loop
				item.setVisible(false);

				return false;
			}
		}, this);
	},

	/**
	 * Event handler which determines if the 'Move to Junk Folder' menu item should be visible or not.
	 * If context menu is opened in the "Junk Items" folder, it will not show the menu item.
	 *
	 * @param {Grommunio.core.ui.menu.ConditionalItem} item The item to enable/disable
	 * @param {Grommunio.core.data.IPMRecord[]} records The records which must be checked
	 * to see if the item must be enabled or disabled.
	 * @private
	 */
	onMoveToJunkBeforeShow: function(item, records)
	{
		if ( this.model ){
			var defaultFolder = this.model.getDefaultFolder();
			item.setVisible(!defaultFolder.isSpecialFolder('junk'));
		}
	},

	/**
	 * Enable the blacklist actions only for one message with a valid sender address.
	 * @param {Grommunio.core.ui.menu.ConditionalItem} item The item to enable/disable
	 * @private
	 */
	onJunkBlacklistBeforeShow: function(item)
	{
		item.applySelectionFilter();
		if (item.disabled) {
			return;
		}

		var records = item.getRecords();
		var address = records && records.length === 1 ? this.getJunkBlacklistSender(records[0]) : '';
		item.setDisabled(!Grommunio.core.Util.validateEmailAddress(address));
	},

	/**
	 * Event handler which determines if the 'Not Junk Email' menu item should be visible or not.
	 * If context menu is opened in the "Junk Items" folder, it will show the menu item.
	 *
	 * @param {Grommunio.core.ui.menu.ConditionalItem} item The item to enable/disable
	 * @param {Grommunio.core.data.IPMRecord[]} records The records which must be checked
	 * to see if the item must be enabled or disabled.
	 * @private
	 */
	onNotJunkBeforeShow: function(item, records)
	{
		if ( this.model ){
			var defaultFolder = this.model.getDefaultFolder();
			item.setVisible(defaultFolder.isSpecialFolder('junk'));
		}
	},

	/**
	 * Fill the 'Move to Folder' submenu with the folders chosen for quick moves,
	 * leaving out the folder the messages are in.
	 * @param {Grommunio.core.ui.menu.ConditionalItem} item The item which is about to be shown
	 * @param {Grommunio.core.data.IPMRecord[]} records The records of this menu
	 * @private
	 */
	onQuickMoveBeforeShow: function(item, records)
	{
		var menu = item.menu;
		var record = Array.isArray(records) ? records[0] : records;
		var parentEntryId = record ? record.get('parent_entryid') : undefined;

		menu.removeAll();
		Ext.each(Grommunio.mail.Actions.getQuickMoveFolders(), function(folder) {
			if (parentEntryId && Grommunio.core.EntryId.compareEntryIds(folder.get('entryid'), parentEntryId)) {
				return;
			}

			menu.add({
				text: Ext.util.Format.htmlEncode(folder.getFullyQualifiedDisplayName()),
				iconCls: Grommunio.common.ui.IconClass.getIconClass(folder),
				folder: folder,
				handler: this.onQuickMove,
				scope: this
			});
		}, this);

		if (menu.items.getCount() > 0) {
			menu.add('-');
		}
		menu.add({
			text: _('Select Folder') + '...',
			iconCls: 'icon_folder_create',
			handler: this.onQuickMoveChooseFolder,
			scope: this
		});
	},

	/**
	 * Move the records of this menu into the folder of the clicked item.
	 * @param {Ext.menu.Item} item The item which was clicked
	 * @private
	 */
	onQuickMove: function(item)
	{
		Grommunio.mail.Actions.moveRecords(this.records, item.folder);
	},

	/**
	 * Let the user pick a folder and move the records of this menu into it.
	 * @private
	 */
	onQuickMoveChooseFolder: function()
	{
		var records = this.records;

		Grommunio.hierarchy.Actions.openFolderSelectionContent({
			IPMFilter: 'IPF.Note',
			hideTodoList: true,
			callback: function(folder) {
				if (folder) {
					Grommunio.mail.Actions.moveRecords(records, folder);
				}
			},
			scope: this
		});
	},

	/**
	 * Open the {@link Grommunio.common.dialogs.CopyMoveContentPanel CopyMoveContentPanel} for copying
	 * or moving the records this menu was opened for.
	 * @private
	 */
	onCopyMove: function()
	{
		Grommunio.common.Actions.openCopyMoveContent(this.records);
	},

	/**
	 * Event handler which determines if the Read Flag button must be shown.
	 * There are two kind of read flag buttons which can both make use of this
	 * function (Mark as Read and Mark as Unread buttons).
	 *
	 * This function will loop through all given {@link Grommunio.core.data.IPMRecord records}
	 * and will determine if this button can be applied to any of the records.
	 * For example, if 10 records are selected and one or more are marked as read,
	 * the Mark as Unread button will be enabled. If no records are marked as read,
	 * the button will not be enabled.
	 *
	 * @param {Grommunio.core.ui.menu.ConditionalItem} item The item to enable/disable
	 * @param {Grommunio.core.data.IPMRecord[]} records The records which must be checked
	 * to see if the item must be enabled or disabled.
	 * this item is enabled.
	 * @private
	 */
	onReadFlagItemBeforeShow: function(item, records)
	{
		var count = 0;
		var read = item.name !== 'mark_read';
		Ext.each(records, function(record) {
			if (record.isRead() === read) {
				count++;
			}
		}, this);

		item.setDisabled(count === 0);
	},

	/**
	 * Event handler which is called when the item has been clicked.
	 * This will mark all selected records as read or unread.
	 *
	 * @private
	 */
	onReadFlagItemClicked: function(btn)
	{
		Grommunio.common.Actions.markAsRead(this.records, btn.name === 'mark_read');
	},

	/**
	 * Event handler which is called when the user selects the "Move to Junk"
	 * item in the context menu. This will move all selected items to the junk folder.
	 * @private
	 */
	onContextItemJunk: function()
	{
		var junkfolder = container.getHierarchyStore().getDefaultFolder('junk');
		var store;

		Ext.each(this.records, function(record) {
			store = record.store;
			record.moveTo(junkfolder);
		}, this);

		store.save(this.records);
	},

	/**
	 * Return the visible sender's normalized SMTP address.
	 * @param {Grommunio.core.data.IPMRecord} record The selected message
	 * @return {String} The sender address, or an empty string
	 * @private
	 */
	getJunkBlacklistSender: function(record)
	{
		if (!record) {
			return '';
		}

		return Ext.value(record.get('sent_representing_smtp_address') ||
			record.get('sent_representing_email_address') ||
			record.get('sender_email_address'), '').trim().toLowerCase();
	},

	/**
	 * Move the selected message to Junk Mail and create a sender or domain rule.
	 * @param {Ext.menu.Item} button The selected blacklist action
	 * @private
	 */
	onContextItemJunkAndBlacklist: function(button)
	{
		var address = this.getJunkBlacklistSender(this.records[0]);
		var domain = address.substring(address.lastIndexOf('@') + 1);

		// Moving the message is independent from creating the rule and must always happen.
		this.onContextItemJunk();

		if (!Grommunio.core.Util.validateEmailAddress(address) || Ext.isEmpty(domain)) {
			container.getNotifier().notify('error.rules', _('Error'), _('Unable to create a blacklist rule for this sender.'));
			return;
		}

		if (button.blacklistDomain) {
			this.createJunkBlacklistRule('@' + domain, this.getJunkBlacklistRuleName(domain));
		} else {
			this.createJunkBlacklistRule(address, this.getJunkBlacklistRuleName(address));
		}
	},

	/**
	 * Build the requested rule name from an email address or domain.
	 * @param {String} value Sender email address or domain
	 * @return {String} An alphanumeric/underscore rule name
	 * @private
	 */
	getJunkBlacklistRuleName: function(value)
	{
		var suffix = '_tojunk';
		return value.replace(/[^a-z0-9]/gi, '_').substring(0, 33) + suffix;
	},

	/**
	 * Create a rule which moves matching senders to Junk Mail, unless there is one.
	 * Rules are saved through RulesStore so the request contains the complete
	 * existing rule set.
	 * @param {String} senderWord Sender email address or @domain match
	 * @param {String} ruleName Name for the new rule
	 * @private
	 */
	createJunkBlacklistRule: function(senderWord, ruleName)
	{
		var hierarchyStore = container.getHierarchyStore();
		var junkFolder = hierarchyStore.getDefaultFolder('junk');
		var storeEntryId = hierarchyStore.getDefaultStore().get('store_entryid');
		var wordStore = new Ext.data.Store({ fields: [ 'words' ] });
		wordStore.add(new Ext.data.Record({ words: senderWord.toUpperCase() }));

		var conditionFactory = container.getRulesFactoryByType(Grommunio.common.data.RulesFactoryType.CONDITION);
		var actionFactory = container.getRulesFactoryByType(Grommunio.common.data.RulesFactoryType.ACTION);
		var conditionDefinition = conditionFactory.getConditionById(Grommunio.common.rules.data.ConditionFlags.SENDER_WORDS);
		var actionDefinition = actionFactory.getActionById(Grommunio.common.rules.data.ActionFlags.MOVE);
		var ruleRecord = Grommunio.core.data.RecordFactory.createRecordObjectByCustomType(
			Grommunio.core.data.RecordCustomObjectType.GROMMUNIO_RULE
		);

		ruleRecord.set('rule_name', ruleName);
		ruleRecord.set('rule_condition', conditionDefinition({ store: wordStore }));
		ruleRecord.set('rule_actions', [actionDefinition({ folder: junkFolder })]);

		var onError = function() {
			container.getNotifier().notify('error.rules', _('Error'), _('Unable to create the blacklist rule.'));
		};
		var rulesStore = new Grommunio.common.rules.data.RulesStore({
			storeEntryId: storeEntryId,
			autoLoad: false
		});
		rulesStore.load({
			callback: function(records, options, success) {
				if (success === false) {
					onError();
					return;
				}

				var existing = this.reduceJunkBlacklistRules(rulesStore, junkFolder)[senderWord.toUpperCase()];
				var enabled = Grommunio.core.mapi.RuleStates.ST_ENABLED;
				var blacklisted = existing && (existing.get('rule_state') & enabled) !== 0;
				if (!existing) {
					rulesStore.add(ruleRecord);
				} else if (!blacklisted) {
					existing.set('rule_state', existing.get('rule_state') | enabled);
				}
				if (blacklisted && Ext.isEmpty(rulesStore.removed)) {
					return;
				}

				if (!blacklisted) {
					rulesStore.on('save', function() {
						container.getNotifier().notify('info.saved', _('Saved'), _('Blacklist rule created successfully'));
					}, this, { single: true });
				}
				rulesStore.on('exception', onError, this, { single: true });

				var batch = rulesStore.save();
				if (Ext.isEmpty(batch) || batch === -1) {
					onError();
				}
			},
			scope: this
		});
	},

	/**
	 * Remove the surplus copies of generated blacklist rules from a rules store.
	 * @param {Grommunio.common.rules.data.RulesStore} rulesStore The loaded rules
	 * @param {Grommunio.hierarchy.data.MAPIFolderRecord} junkFolder The Junk Mail folder
	 * @return {Object} The remaining blacklist rules by their upper case sender word
	 * @private
	 */
	reduceJunkBlacklistRules: function(rulesStore, junkFolder)
	{
		var enabled = Grommunio.core.mapi.RuleStates.ST_ENABLED;
		var rules = {};

		Ext.each(rulesStore.getRange(), function(rule) {
			var word = this.getJunkBlacklistWord(rule, junkFolder);
			if (!word) {
				return;
			}

			var first = rules[word];
			if (!first) {
				rules[word] = rule;
			} else if (/_tojunk$/.test(rule.get('rule_name'))) {
				if ((rule.get('rule_state') & enabled) !== 0 && (first.get('rule_state') & enabled) === 0) {
					first.set('rule_state', first.get('rule_state') | enabled);
				}
				rulesStore.remove(rule);
			}
		}, this);

		return rules;
	},

	/**
	 * Return the sender word of a rule which does nothing but move the messages
	 * of one sender or domain to Junk Mail.
	 * @param {Grommunio.common.rules.data.RulesRecord} rule The rule to check
	 * @param {Grommunio.hierarchy.data.MAPIFolderRecord} junkFolder The Junk Mail folder
	 * @return {String} The upper case sender word, or an empty string
	 * @private
	 */
	getJunkBlacklistWord: function(rule, junkFolder)
	{
		var restrictions = Grommunio.core.mapi.Restrictions;
		var condition = rule.get('rule_condition');
		var actions = rule.get('rule_actions');

		if ((rule.get('rule_state') & ~Grommunio.core.mapi.RuleStates.ST_ENABLED) !== 0 ||
			!Ext.isArray(condition) || condition[0] !== restrictions.RES_CONTENT ||
			condition[1][restrictions.ULPROPTAG] !== 'PR_SENDER_SEARCH_KEY' ||
			!Ext.isArray(actions) || actions.length !== 1 ||
			actions[0].action !== Grommunio.core.mapi.RuleActions.OP_MOVE ||
			!Grommunio.core.EntryId.compareEntryIds(actions[0].folderentryid, junkFolder.get('entryid'))) {
			return '';
		}

		var value = condition[1][restrictions.VALUE];
		return Grommunio.core.Util.hexToString(value[Object.keys(value)[0]]).toUpperCase();
	},

	/**
	 * Event handler which is called when the user selects the "Not Junk Email"
	 * item in the context menu. This will strip common spam subject prefixes
	 * and move all selected items from the junk folder to the inbox.
	 * @private
	 */
	onContextItemNotJunk: function()
	{
		var inboxFolder = container.getHierarchyStore().getDefaultFolder('inbox');
		var store;

		Ext.each(this.records, function(record) {
			store = record.store;

			// Strip common spam subject prefixes
			var subject = record.get('subject');
			if (subject) {
				var cleanSubject = subject.replace(/^(\s*(\*{1,3}\s*SPAM\s*\*{1,3}|\[SPAM\])\s*)+/i, '');
				if (cleanSubject !== subject) {
					record.set('subject', cleanSubject);
				}
			}

			record.moveTo(inboxFolder);
		}, this);

		store.save(this.records);
		container.selectFolder(inboxFolder);
	},

	/**
	 * Event handler which is called when the user selects the 'Delete'
	 * item in the context menu. This will delete all selected records.
	 * @private
	 */
	onContextItemDelete: function()
	{
		Grommunio.common.Actions.deleteRecords(this.records);
	},

	/**
	 * Event handler which is called when the user selects the 'Mail Options'
	 * item in the context menu. This will open the MailOptions panel.
	 * @private
	 */
	onContextItemOptions: function()
	{
		Grommunio.mail.Actions.openMailOptionsContent(this.records, {
			autoSave: true
		});
	}
});

Ext.reg('grommunio.mailgridcontextmenu', Grommunio.mail.ui.MailGridContextMenu);
