/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * #dependsFile client/grommunio/core/KeyMapMgr.js
 */
Ext.namespace('Grommunio.mail');

/**
 * @class Grommunio.mail.KeyMapping
 * @extends Object
 *
 * The map of keys used in the Mail Context.
 * @singleton
 */
Grommunio.mail.KeyMapping = Ext.extend(Object, {
	/**
	 * @constructor
	 */
	constructor: function()
	{
		var newMailKeys = [{
			key: Ext.EventObject.X,
			ctrl: true,
			alt: true,
			shift: false,
			stopEvent: true,
			handler: this.onNewMail,
			scope: this,
			settingsCfg: {
				description: _('New mail'),
				category: _('Creating an item')
			}
		}];

		var itemActionKeys = [{
			key: Ext.EventObject.R,
			ctrl: true,
			alt: false,
			shift: false,
			// Overwrites the browser behavior to reload the browser
			stopEvent: true,
			handler: this.onReplyMail,
			scope: this,
			settingsCfg: {
				description: _('Reply'),
				category: _('Mail')
			}
		},{
			key: Ext.EventObject.R,
			ctrl: true,
			alt: true,
			shift: false,
			// Overwrites the browser behavior to reload the browser
			stopEvent: true,
			handler: this.onReplyAllMail,
			scope: this,
			settingsCfg: {
				description: _('Reply all'),
				category: _('Mail')
			}
		},{
			key: Ext.EventObject.F,
			ctrl: true,
			alt: false,
			shift: false,
			stopEvent: true,
			handler: this.onForwardMail,
			scope: this,
			settingsCfg: {
				description: _('Forward'),
				category: _('Mail')
			}
		},{
			key: Ext.EventObject.E,
			ctrl: true,
			alt: false,
			shift: false,
			stopEvent: true,
			handler: this.onEditAsNewMail,
			scope: this,
			settingsCfg: {
				description: _('Edit as New'),
				category: _('Mail')
			}
		}];

		var mailGridKeys = [{
			key: Ext.EventObject.U,
			ctrl: true,
			alt: true,
			shift: false,
			stopEvent: true,
			handler: this.onReadUnreadToggle,
			scope: this,
			settingsCfg: {
				description: _('Toggle read/unread'),
				category: _('Mail')
			}
		},{
			key: Ext.EventObject.G,
			ctrl: true,
			alt: true,
			shift: false,
			stopEvent: true,
			handler: this.onFlagToggle,
			scope: this,
			settingsCfg: {
				description: _('Toggle red/complete flag'),
				category: _('Mail')
			}
		}];

		var contextMenuKeys = [{
			key: Ext.EventObject.CONTEXT_MENU,
			ctrl: false,
			alt: false,
			shift: false,
			stopEvent: true,
			handler: this.onContextMenuKey,
			scope: this,
			basic: true
		}];

		Grommunio.core.KeyMapMgr.register('global', newMailKeys);

		// These keys might need to be in mail-global handler
		Grommunio.core.KeyMapMgr.register('grid.mapimessage.mail', mailGridKeys);
		Grommunio.core.KeyMapMgr.register('grid.mapimessage.mail', contextMenuKeys);
		Grommunio.core.KeyMapMgr.register('grid.mapimessage.search', mailGridKeys);

		// Reply/Reply All/Forward/Edit as New Key handlers
		Grommunio.core.KeyMapMgr.register('grid.mapimessage.mail', itemActionKeys);
		Grommunio.core.KeyMapMgr.register('previewpanel.mail', itemActionKeys);

		// Ctrl+F forwards a mail, on any other search result it still leads to the search box.
		var searchItemActionKeys = itemActionKeys.map(function(binding) {
			return binding.handler !== this.onForwardMail ? binding : Ext.apply({}, {
				stopEvent: false,
				handler: this.onForwardSearchResult
			}, binding);
		}, this);
		Grommunio.core.KeyMapMgr.register('grid.mapimessage.search', searchItemActionKeys);
		Grommunio.core.KeyMapMgr.register('previewpanel.searchresult', searchItemActionKeys);
		Grommunio.core.KeyMapMgr.register('contentpanel.record.message.showmail', itemActionKeys);
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap} when the user wants to
	 * create a new item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onNewMail: function(key, event, component)
	{
		Grommunio.mail.Actions.openCreateMailContent(container.getContextByName('mail').getModel());
	},

	onContextMenuKey: function(keyCode, key, component)
	{
		var records = component.getSelectionModel().getSelections();
		Grommunio.core.data.UIFactory.openDefaultContextMenu(records, {
			position: component.getEl().getXY(),
			context: this.context,
			actsOnTodoListFolder: component.model.getDefaultFolder().isTodoListFolder()
		});
	},

	/**
	 * Helper function to get selected record from component.
	 * @param {Ext.Component} component The component on which key event is fired.
	 * @return {Ext.data.Record} The record which is selected int the view.
	 * @private
	 */
	getSelectedRecord: function (component)
	{
		var record = false;

		if(Ext.isDefined(component.record)) {
			record = component.record;
		} else if(Ext.isFunction(component.getSelectionModel)) {
			record = component.getSelectionModel().getSelected();
		}

		// Search results hold items of every kind, only a mail can be responded to.
		if(record && this.getModel(component) instanceof Grommunio.advancesearch.AdvanceSearchContextModel && !this.isMailRecord(record)) {
			return false;
		}

		return record;
	},

	/**
	 * @param {Ext.data.Record} record The record to check.
	 * @return {Boolean} True when the record is a mail.
	 * @private
	 */
	isMailRecord: function (record)
	{
		return record.isMessageClass(['IPM.Note', 'IPM.Schedule.Meeting', 'REPORT.IPM', 'REPORT.IPM.Note'], true);
	},

	/**
	 * Helper function to get model of component.
	 * @param {Ext.Component} component The component on which key event is fired.
	 * @return {Grommunio.core.ContextModel} The model of component..
	 * @private
	 */
	getModel: function (component)
	{
		if(Ext.isFunction(component.getContextModel)) {
			return component.getContextModel();
		} else if(Ext.isDefined(component.model)) {
			return component.model;
		}

		return false;
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap} when the user wants to
	 * reply to an item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onReplyMail: function(key, event, component)
	{
		var record = this.getSelectedRecord(component);
		var model = this.getModel(component);
		if(record){
			Grommunio.mail.Actions.openCreateMailResponseContent(record, model, Grommunio.mail.data.ActionTypes.REPLY);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap} when the user wants to
	 * reply to all recipients of an item
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onReplyAllMail: function(key, event, component)
	{
		var record = this.getSelectedRecord(component);
		var model = this.getModel(component);
		if(record){
			Grommunio.mail.Actions.openCreateMailResponseContent(record, model, Grommunio.mail.data.ActionTypes.REPLYALL);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap} when the user wants to
	 * forward an item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onForwardMail: function(key, event, component)
	{
		var record = this.getSelectedRecord(component);
		var model = this.getModel(component);
		if(record){
			Grommunio.mail.Actions.openCreateMailResponseContent(record, model, Grommunio.mail.data.ActionTypes.FORWARD);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap} when the user wants to
	 * forward a search result. The key is taken only when the result is a mail.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onForwardSearchResult: function(key, event, component)
	{
		if(this.getSelectedRecord(component)) {
			event.stopEvent();
			this.onForwardMail(key, event, component);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap} when the user wants to
	 * edit a sent item as a new item.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onEditAsNewMail: function(key, event, component)
	{
		var record = this.getSelectedRecord(component);
		var model = this.getModel(component);
		if(record){
			Grommunio.mail.Actions.openCreateMailResponseContent(record, model, Grommunio.mail.data.ActionTypes.EDIT_AS_NEW);
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap} when the user wants to
	 * mark an item as unread/read.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onReadUnreadToggle: function(key, event, component)
	{
		var records = component.model.getSelectedRecords() || [];
		if(component.model instanceof Grommunio.advancesearch.AdvanceSearchContextModel) {
			records = records.filter(this.isMailRecord, this);
		}
		if(!Ext.isEmpty(records)) {
			if (records[0].isRead()){
				Grommunio.common.Actions.markAsRead(records, false);
			} else {
				Grommunio.common.Actions.markAsRead(records, true);
			}
		}
	},

	/**
	 * Event handler for the keydown event of the {@link Grommunio.core.KeyMap KeyMap} when the user wants to
	 * flag an item as complete.
	 * @param {Number} key Key code
	 * @param {Ext.EventObject} event The event
	 * @param {Ext.Component} component The component on which key event is fired.
	 */
	onFlagToggle: function(key, event, component)
	{
		var records = component.model.getSelectedRecords();
		if(!Ext.isEmpty(records)) {
			var currentFlagStatus;
			var changed = [];
			// Event is fired on grid for selected records so assuming that all records
			// are from same store, as they are in same grid.
			var store = records[0].getStore();

			for(var i = 0, len = records.length; i < len; i++){
				var record = records[i];

				// If a record isn't an email, ignore setting the flag
				if(record.isFaultyMessage() || !this.isMailRecord(record)) {
					// can not set flag for faulty record
					continue;
				}

				if (!Ext.isDefined(currentFlagStatus)) {
					currentFlagStatus = record.get('flag_status');
				}

				if (currentFlagStatus == Grommunio.core.mapi.FlagStatus.cleared) {
					record.set('flag_status', Grommunio.core.mapi.FlagStatus.flagged);
					record.set('flag_icon', Grommunio.core.mapi.FlagIcon.red);
				} else if (currentFlagStatus == Grommunio.core.mapi.FlagStatus.completed) {
					record.set('flag_status', Grommunio.core.mapi.FlagStatus.flagged);
					record.set('flag_icon', Grommunio.core.mapi.FlagIcon.red);
				} else {
					record.set('flag_status', Grommunio.core.mapi.FlagStatus.completed);
					record.set('flag_icon', Grommunio.core.mapi.FlagIcon.clear);
				}
				changed.push(record);
			}

			// The store may hold other unsaved records of the selection, save the flagged ones only.
			if(store && changed.length > 0) {
				store.save(changed);
			}
		}
	}

});

Grommunio.mail.KeyMapping = new Grommunio.mail.KeyMapping();
