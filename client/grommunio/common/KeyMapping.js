/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * #dependsFile client/grommunio/core/KeyMapMgr.js
 */
Ext.namespace('Grommunio.common');

/**
 * @class Grommunio.common.KeyMapping
 * @extends Object
 *
 * The map of keys used for global functionalities.
 * @singleton
 */
Grommunio.common.KeyMapping = Ext.extend(Object, {

	/**
	 * @constructor
	 */
	constructor: function()
	{
		var numberKeys = [
			// number keys from main keyboard
			Ext.EventObject.ZERO, Ext.EventObject.ONE, Ext.EventObject.TWO,
			Ext.EventObject.THREE, Ext.EventObject.FOUR, Ext.EventObject.FIVE,
			Ext.EventObject.SIX, Ext.EventObject.SEVEN, Ext.EventObject.EIGHT,
			Ext.EventObject.NINE,
			// number keys from numpad
			Ext.EventObject.NUM_ZERO, Ext.EventObject.NUM_ONE, Ext.EventObject.NUM_TWO,
			Ext.EventObject.NUM_THREE, Ext.EventObject.NUM_FOUR, Ext.EventObject.NUM_FIVE,
			Ext.EventObject.NUM_SIX, Ext.EventObject.NUM_SEVEN, Ext.EventObject.NUM_EIGHT,
			Ext.EventObject.NUM_NINE
		];

		var mainTabBar = [{
			key: numberKeys,
			ctrl: true,
			alt: false,
			shift: false,
			// Overwrites the browser behavior to switch between tabs
			stopEvent: true,
			handler: this.onSwitchContexts,
			scope: this,
			settingsCfg: {
				description: _('Switch between different contexts e.g. inbox, calendar, etc.'),
				category: _('Basic navigation')
			}
		}];

		var mainToolbarKeys = [{
			key: numberKeys,
			ctrl: true,
			alt: true,
			shift: false,
			stopEvent: true,
			handler: this.onSwitchViews,
			scope: this,
			settingsCfg: {
				description: _('Switch between different views'),
				category: _('Basic navigation')
			}
		},{
			key: Ext.EventObject.N,
			ctrl: true,
			alt: true,
			shift: false,
			stopEvent: true,
			handler: this.onNewItem,
			scope: this,
			settingsCfg: {
				description: _('New item'),
				category: _('Creating an item')
			}
		},{
			key: Ext.EventObject.F5,
			ctrl: false,
			alt: false,
			shift: false,
			stopEvent: true,
			handler: this.onRefresh,
			scope: this,
			settingsCfg: {
				description: _('Refresh'),
				category: _('All views')
			},
			basic: true
		}];

		var contentPanelActionsKeys = [{
			key: Ext.EventObject.W,
			ctrl: true,
			alt: true,
			shift: false,
			stopEvent: true,
			handler: this.onCloseCurrentMainContentTab,
			scope: this,
			settingsCfg: {
				description: _('Close tab'),
				category: _('Basic navigation')
			}
		}];

		var defaultPrintMessageKey = [{
			key: Ext.EventObject.P,
			ctrl: true,
			alt: false,
			shift: false,
			// Overwrites the browser behavior of opening print dialog
			stopEvent: true,
			handler: this.onPrintItem,
			scope: this,
			settingsCfg: {
				description: _('Print item'),
				category: _('Items')
			},
			basic: true
		}];

		var defaultRecordActionsKeys = [{
			key: Ext.EventObject.S,
			ctrl: true,
			alt: false,
			shift: false,
			// Overwrites the browser behavior of opening save dialog
			stopEvent: true,
			handler: this.onSaveTabItem,
			scope: this,
			settingsCfg: {
				description: _('Save an item e.g. mail, contact, etc.'),
				category: _('Items')
			},
			basic: true
		}];

		var defaultMessageActionsKeys = [{
			key: Ext.EventObject.ENTER,
			ctrl: true,
			alt: false,
			shift: false,
			stopEvent: true,
			handler: this.onSendTabItem,
			scope: this,
			settingsCfg: {
				description: _('Send an item e.g. mail, meeting request, etc.'),
				category: _('Items')
			},
			basic: true
		}];

		var selectionKey = [{
			key: Ext.EventObject.A,
			ctrl: true,
			alt: false,
			shift: false,
			// Overwrites the browser behavior to select everything
			stopEvent: true,
			// enable this key combination globally because we will be having a different
			// key binding to disable ctrl + a in global scope
			enableGlobally: true,
			handler: this.onSelectAll,
			scope: this,
			settingsCfg: {
				description: _('Select all items'),
				category: _('All views')
			},
			basic: true
		},{
			key: Ext.EventObject.HOME,
			ctrl: false,
			alt: false,
			shift: true,
			handler: this.onSelectUpDown,
			scope: this,
			settingsCfg: {
				description: _('Extend the selection to the first item in the list'),
				category: _('All views')
			}
		},{
			key: Ext.EventObject.END,
			ctrl: false,
			alt: false,
			shift: true,
			handler: this.onSelectUpDown,
			scope: this,
			settingsCfg: {
				description: _('Extend the selection to the last item in the list'),
				category: _('All views')
			}
		}];

		var mapiMessageKeys = [{
			key: Ext.EventObject.ENTER,
			ctrl: false,
			alt: false,
			shift: false,
			stopEvent: true,
			enableGlobally: true,
			handler: this.onOpenItem,
			scope: this,
			settingsCfg: {
				description: _('Open selected item'),
				category: _('All views')
			},
			basic: true
		},{
			key: Ext.EventObject.G,
			ctrl: true,
			alt: false,
			shift: false,
			stopEvent: true,
			handler: this.onCategorize,
			scope: this,
			settingsCfg: {
				description: _('Open dialog to categorize selected item'),
				category: _('All views')
			}
		},{
			key: Ext.EventObject.P,
			ctrl: true,
			alt: true,
			shift: false,
			// Overwrites the browser behavior of opening print dialog
			stopEvent: true,
			handler: this.onPrintList,
			scope: this,
			settingsCfg: {
				description: _('Print list'),
				category: _('All views')
			}
		},{
			key: Ext.EventObject.P,
			ctrl: true,
			alt: false,
			shift: false,
			// Overwrites the browser behavior of opening print dialog
			stopEvent: true,
			handler: this.onPrintListItem,
			scope: this,
			settingsCfg: {
				description: _('Print selected item'),
				category: _('All views')
			},
			basic: true
		},{
			key: Ext.EventObject.M,
			ctrl: true,
			alt: false,
			shift: false,
			stopEvent: true,
			handler: this.onMoveItem,
			scope: this,
			settingsCfg: {
				description: _('Open copy/move dialog'),
				category: _('All views')
			}
		},{
			key: Ext.EventObject.DELETE,
			ctrl: false,
			alt: false,
			shift: false,
			stopEvent: true,
			enableGlobally: true,
			handler: this.onDeleteItem,
			scope: this,
			settingsCfg: {
				description: _('Delete selected item'),
				category: _('All views')
			},
			basic: true
		},{
			key: Ext.EventObject.DELETE,
			ctrl: false,
			alt: false,
			shift: true,
			stopEvent: true,
			enableGlobally: true,
			handler: this.onSoftDeleteItem,
			scope: this,
			settingsCfg: {
				description: _('Delete selected item without moving it to the Deleted Items folder. The deleted item can still be restored.'),
				category: _('All views')
			},
			basic: true
		}];

		var reminderKeys = [{
			key: Ext.EventObject.ENTER,
			ctrl: false,
			alt: false,
			shift: false,
			stopEvent: true,
			enableGlobally: true,
			handler: this.onOpenReminder,
			scope: this
			// not specifying settingsCfg as we already have an entry of opening item in all views
		}];

		// Hide the undo/redo shortcuts from the shortcut listing in the
		// settings while the opt-in undo/redo feature is disabled. Evaluated
		// when the listing is built: at registration time (script parse) the
		// settings are not available yet.
		var undoRedoHidden = function() {
			return !this.isUndoRedoEnabled();
		}.createDelegate(this);

		var undoRedoKeys = [{
			key: Ext.EventObject.Z,
			ctrl: true,
			alt: false,
			shift: false,
			// Don't stop the event: inside text inputs and the HTML editor
			// Ctrl+Z must keep triggering the native text undo. The handler
			// checks the event target itself.
			stopEvent: false,
			handler: this.onUndo,
			scope: this,
			settingsCfg: {
				description: _('Undo the last action'),
				category: _('All views'),
				hidden: undoRedoHidden
			},
			basic: true
		},{
			key: Ext.EventObject.Y,
			ctrl: true,
			alt: false,
			shift: false,
			stopEvent: false,
			handler: this.onRedo,
			scope: this,
			settingsCfg: {
				description: _('Redo the last undone action'),
				category: _('All views'),
				hidden: undoRedoHidden
			},
			basic: true
		},{
			key: Ext.EventObject.Z,
			ctrl: true,
			alt: false,
			shift: true,
			stopEvent: false,
			handler: this.onRedo,
			scope: this
			// not specifying settingsCfg as Ctrl+Y is already listed for redo
		}];

		var searchKeys = [{
			key: Ext.EventObject.F,
			ctrl: true,
			alt: false,
			shift: false,
			// The handler decides: it takes the event for the search box, and
			// leaves it to the browser once the box already has the cursor.
			stopEvent: false,
			handler: this.onSearch,
			scope: this,
			settingsCfg: {
				description: _('Jump to the search box, press again for the browser search'),
				category: _('Basic navigation')
			},
			basic: true
		}];

		var paletteKeys = [{
			key: Ext.EventObject.K,
			ctrl: true,
			alt: false,
			shift: false,
			stopEvent: true,
			handler: this.onCommandPalette,
			scope: this,
			settingsCfg: {
				description: _('Open the command palette'),
				category: _('Basic navigation')
			},
			basic: true
		}];

		Grommunio.core.KeyMapMgr.register('global', mainTabBar);
		Grommunio.core.KeyMapMgr.register('global', mainToolbarKeys);
		Grommunio.core.KeyMapMgr.register('global', paletteKeys);
		Grommunio.core.KeyMapMgr.register('global', searchKeys);
		Grommunio.core.KeyMapMgr.register('global', undoRedoKeys);

		Grommunio.core.KeyMapMgr.register('grid', selectionKey);
		Grommunio.core.KeyMapMgr.register('view.mapimessage', selectionKey);

		Grommunio.core.KeyMapMgr.register('grid.mapimessage', mapiMessageKeys);
		Grommunio.core.KeyMapMgr.register('view.mapimessage', mapiMessageKeys);
		Grommunio.core.KeyMapMgr.register('grid.reminder', reminderKeys);

		Grommunio.core.KeyMapMgr.register('contentpanel', contentPanelActionsKeys);
		Grommunio.core.KeyMapMgr.register('contentpanel.record', defaultPrintMessageKey);
		Grommunio.core.KeyMapMgr.register('contentpanel.record', defaultRecordActionsKeys);
		Grommunio.core.KeyMapMgr.register('contentpanel.record.message', defaultMessageActionsKeys);

		Grommunio.core.KeyMapMgr.register('previewpanel.mail', defaultPrintMessageKey);
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to create a new item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onNewItem: function(key, event, component)
	{
		var newButton = container.getMainPanel().mainToolbar.newButton;
		newButton.handler.call(newButton.scope);
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to refresh the view.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onRefresh: function(key, event, component)
	{
		var refreshButton = container.getMainPanel().mainToolbar.refreshButton;

		if(!refreshButton.isVisible()) {
			// don't call handler if button is hidden
			return;
		}

		refreshButton.handler.call(refreshButton.scope);
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to undo the last action. The event is ignored when
	 * the undo/redo feature is not enabled (it is opt-in, see
	 * {@link Grommunio.core.data.UndoManager#enabled}) and when it originates
	 * from a text input, so the native text undo keeps working.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onUndo: function(key, event, component)
	{
		if (!this.isUndoRedoEnabled() || this.isTextEditingTarget(event)) {
			return;
		}
		event.stopEvent();
		container.getUndoManager().undo();
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to redo the last undone action. The event is ignored
	 * when the undo/redo feature is not enabled and when it originates from a
	 * text input.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onRedo: function(key, event, component)
	{
		if (!this.isUndoRedoEnabled() || this.isTextEditingTarget(event)) {
			return;
		}
		event.stopEvent();
		container.getUndoManager().redo();
	},

	/**
	 * Check whether the opt-in undo/redo feature has been enabled by the user.
	 * The shortcuts are registered unconditionally (registration happens before
	 * the settings are available), so the handlers check the setting instead.
	 * @return {Boolean} True when the undo/redo feature is enabled
	 * @private
	 */
	isUndoRedoEnabled: function()
	{
		return container.getSettingsModel().get('grommunio/v1/main/undo_redo/enable') === true;
	},

	/**
	 * Check whether a key event originates from an element in which the user
	 * is editing text (input, textarea or contenteditable element). Undo/redo
	 * shortcuts must not be intercepted there.
	 * @param {Ext.EventObject} event The event to check
	 * @return {Boolean} True when the event targets a text editing element
	 * @private
	 */
	isTextEditingTarget: function(event)
	{
		var target = event.getTarget();
		if (!target) {
			return false;
		}
		var nodeName = target.nodeName ? target.nodeName.toLowerCase() : '';
		return nodeName === 'input' || nodeName === 'textarea' || target.isContentEditable === true;
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to switch between {@link Grommunio.core.Context Contexts}.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onSwitchContexts: function(key, event, component)
	{
		var itemNumber = parseInt(event.getKeyCharCode(), 10);
		var mainTabBar = container.getMainPanel().mainTabBar;
		var item, items = mainTabBar.find('type', 'button');
		item = items[itemNumber];

		if(item && item.handler && item.handler !== mainTabBar.onLogoutButton){
			item.handler.call(item.scope || item);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to switch between the available views.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onSwitchViews: function(key, event, component)
	{
		// Get key number which was pressed, we need to decrease it by one
		// as in views array we have first view saved at '0' index.
		var itemNumber = parseInt(event.getKeyCharCode(), 10) - 1;
		var activeContext = container.getCurrentContext();

		// Get the view buttons directly from the Context
		var item, items = activeContext.getMainToolbarViewButtons();
		item = items[itemNumber];

		if(item && item.handler){
			item.handler.call(item.scope || item, item);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to close the current tab he has open in the
	 * {@link Grommunio.core.ui.MainContentTabPanel MainContentTabPanel}.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onCloseCurrentMainContentTab: function(key, event, component)
	{
		if(component.closable) {
			component[component.closeAction]();
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to send the item that is open in the
	 * {@link Grommunio.core.ui.MessageContentPanel MessageContentPanel}.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onSendTabItem: function(key, event, component)
	{
		if (!Ext.isFunction(component.sendRecord) || component.shortcutSendPending) {
			return;
		}

		var settingsModel = container.getSettingsModel();
		if (!settingsModel.get('grommunio/v1/main/confirm_shortcut_send')) {
			component.sendRecord();
			return;
		}

		// a slip of the keyboard should not send a half-written item
		component.shortcutSendPending = true;
		Grommunio.common.dialogs.MessageBox.show({
			title: _('Send'),
			msg: _('Ctrl+Enter sends this item now. Do you want to send it?'),
			buttons: Ext.MessageBox.YESNO,
			checkbox: true,
			fn: function(buttonClicked, text, checked) {
				component.shortcutSendPending = false;
				if (buttonClicked !== 'yes') {
					return;
				}
				if (checked) {
					settingsModel.set('grommunio/v1/main/confirm_shortcut_send', false);
				}
				component.sendRecord();
			}
		});
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to save the item that is open in the
	 * {@link Grommunio.core.ui.RecordContentPanel RecordContentPanel}.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onSaveTabItem: function(key, event, component)
	{
		if(Ext.isFunction(component.saveRecord) && component.dialog.autoSave) {
			component.saveRecord();
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to print an item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {String} context The name of the context the key is pressed in
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onPrintItem: function(key, event, component)
	{
		if(component.record){
			Grommunio.common.Actions.openPrintDialog(component.record);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Ext.KeyMap KeyMap}
	 * when the user wants to print a list of items.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {String} context The name of the context the key is pressed in
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onPrintList: function(key, event, component)
	{
		// Currently Print List functionality is only available with task,
		// In future, Print List will be implemented for all the Contexts.
		if (component.context) {
			Grommunio.common.Actions.openPrintDialog(component.context);
		}
	},

	/**
	 * Helper function to get selected records from component.
	 * @param {Ext.Component} component The component on which key event is fired.
	 * @return {Ext.data.Record[]} The records which are selected int the view.
	 * @private
	 */
	getSelectedRecords: function (component)
	{
		if(Ext.isFunction(component.getSelectedRecords)) {
			return component.getSelectedRecords();
		} else if(Ext.isFunction(component.getSelectionModel)) {
			return component.getSelectionModel().getSelections();
		}

		return [];
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to print selected item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onPrintListItem: function(key, event, component)
	{
		var records = this.getSelectedRecords(component);

		if(!Ext.isEmpty(records)) {
			Grommunio.common.Actions.openPrintDialog(records);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to move an item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onMoveItem: function(key, event, component)
	{
		var records = this.getSelectedRecords(component);

		if(!Ext.isEmpty(records)) {
			Grommunio.common.Actions.openCopyMoveContent(records);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to delete an item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onDeleteItem: function(key, event, component)
	{
		var records = this.getSelectedRecords(component);

		if(!Ext.isEmpty(records)) {
			Grommunio.common.Actions.deleteRecords(records);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap}
	 * when the user wants to soft delete an item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onSoftDeleteItem: function(key, event, component)
	{
		var records = this.getSelectedRecords(component);

		if(!Ext.isEmpty(records)) {
			Grommunio.common.Actions.deleteRecords(records, false, true);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Ext.KeyMap KeyMap}
	 * when the user wants to categorize an item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onCategorize: function(key, event, component)
	{
		var records = this.getSelectedRecords(component);

		if(!Ext.isEmpty(records)) {
			Grommunio.common.Actions.openCategoriesContent(records);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Ext.KeyMap KeyMap}
	 * when the user wants to open an item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onOpenItem: function(key, event, component)
	{
		var records = this.getSelectedRecords(component);

		if(!Ext.isEmpty(records)) {
			for(var i = 0, len = records.length; i < len; i++){
				if(records[i].isUnsent() && !records[i].isFaultyMessage()) {
					Grommunio.core.data.UIFactory.openCreateRecord(records[i]);
				} else {
					Grommunio.core.data.UIFactory.openViewRecord(records[i]);
				}
			}
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Ext.KeyMap KeyMap}
	 * when the user wants to open an item from reminder dialog.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onOpenReminder: function(key, event, component)
	{
		var records = this.getSelectedRecords(component);
		if(!Ext.isEmpty(records)) {
			for(var i = 0, len = records.length; i < len; i++){
				Grommunio.common.Actions.openReminderRecord(records[i]);
			}
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Ext.KeyMap KeyMap}
	 * when the user wants to select all items below or above the current selected item {@link Grommunio.common.ui.grid.GridPanel}.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onSelectUpDown: function(key, event, component)
	{
		var store = component.getStore();
		var selectionRange = null;

		if(key === Ext.EventObject.HOME) {
			selectionRange = 0;
		} else if (key === Ext.EventObject.END) {
			selectionRange = store.getCount();
		}

		if(Ext.isFunction(component.selectRange)) {
			var selected = component.getSelectedRecords();
			if(!Ext.isEmpty(selected)) {
				component.selectRange(store.indexOf(selected[0]), selectionRange);
			}
		} else if(Ext.isFunction(component.getSelectionModel)) {
			var selectionModel = component.getSelectionModel();
			var selected = selectionModel.getSelected();
			if(selected) {
				if(!selectionModel.singleSelect) {
					// retrieve selected index
					var index = store.indexOf(selected);
					// select range from current item till last range
					selectionModel.selectRange(index,selectionRange);
				}
			}
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Ext.KeyMap KeyMap}
	 * when the user wants to select all items in the {@link Grommunio.common.ui.grid.GridPanel}.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onSelectAll: function(key, event, component)
	{
		if(Ext.isFunction(component.selectRange)) {
			// Select all elements for data-views.
			component.selectRange();
		} else if(Ext.isFunction(component.getSelectionModel)) {
			// Select all elements for components with selection model, e.g. grids.
			var selectionModel = component.getSelectionModel();
			if(!selectionModel.singleSelect) {
				selectionModel.selectAll();
			}
		}
	},

	/**
	 * Puts the cursor in the search box of the current view, which opens its
	 * dropdown as a click would.
	 *
	 * The event is only taken when there is somewhere to go. For example,
	 * when the cursor is already in the box, or in a view that has no
	 * search box at all, it is left to the browser, so a second press
	 * opens the browser's own find. The same goes for a dialog window,
	 * such as the "Options" or "Properties of …" window.
	 * @private
	 */
	onSearch: function(key, event)
	{
		// The editable body has a find of its own, and the cursor is in text.
		var target = event ? event.getTarget() : null;
		if (target && target.isContentEditable === true) {
			return;
		}

		if (this.isInDialog(target)) {
			return;
		}

		var field = this.getVisibleSearchField();
		if (!field || this.hasSearchFocus(field)) {
			return;
		}

		if (event) {
			event.stopEvent();
		}
		field.focus();
	},

	/**
	 * Returns whether the user is working in a dialog window rather than
	 * in the main view.
	 *
	 * @param {HTMLElement} target the element the key event comes from
	 * @return {Boolean}
	 * @private
	 */
	isInDialog: function(target)
	{
		if (Ext.getBody().hasClass('x-body-masked')) {
			return true;
		}

		return !!target && !!Ext.fly(target).findParent('.x-window', document.body);
	},

	/**
	 * The search box of the view the user is looking at, or false when that view
	 * has none. Only one context is visible at a time, so at most one of the
	 * rendered search boxes is.
	 *
	 * @return {Grommunio.common.searchfield.ui.SearchTextField|Boolean} the field
	 * @private
	 */
	getVisibleSearchField: function()
	{
		var field = false;

		Ext.ComponentMgr.all.each(function(component) {
			if (field || !component.isXType || !component.isXType('grommunio.searchtextfield')) {
				return;
			}
			// The token container is what the user sees; the component's own
			// element is the hidden input behind it.
			var wrap = component.tokenWrapEl;
			if (component.rendered && wrap && wrap.isVisible(true)) {
				field = component;
			}
		});

		return field;
	},

	/**
	 * Whether the cursor is already inside the given search box, which is also
	 * true while a search token is being edited.
	 *
	 * @param {Grommunio.common.searchfield.ui.SearchTextField} field the search box
	 * @return {Boolean}
	 * @private
	 */
	hasSearchFocus: function(field)
	{
		var wrap = field.tokenWrapEl;

		return !!wrap && !!document.activeElement && wrap.dom.contains(document.activeElement);
	},

	/**
	 * Opens or closes the {@link Grommunio.core.ui.CommandPalette command palette}.
	 * @private
	 */
	onCommandPalette: function(key, event)
	{
		// TinyMCE binds Ctrl+K to "Insert link" in the editable body.
		var target = event ? event.getTarget() : null;
		if (target && target.isContentEditable === true) {
			return;
		}
		Grommunio.core.ui.CommandPalette.toggle();
	}
});

Grommunio.common.KeyMapping = new Grommunio.common.KeyMapping();
