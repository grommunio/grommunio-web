/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * #dependsFile client/grommunio/core/mapi/RecipientType.js
 */
Ext.namespace('Grommunio.common.recipientfield.ui');

/**
 * @class Grommunio.common.recipientfield.ui.RecipientField
 * @extends Grommunio.common.ui.BoxField
 * @xtype grommunio.recipientfield
 *
 * Extension to the default {@link Grommunio.common.ui.BoxField} which
 * handles recipients as for rendering. It uses a
 * {@link Grommunio.core.data.IPMRecipientStore IPMRecipientStore} for storing
 * and resolving {@link Grommunio.core.data.IPMRecipientsRecord Recipients}.
 *
 * If the {@link Grommunio.core.plugins.RecordComponentUpdaterPlugin} is installed
 * in the {@link #plugins} array of this component, this component will automatically
 * load the {@link Grommunio.core.data.IPMRecipientStore RecipientStore} into the component.
 * Otherwise the user of this component needs to call {@link #setRecipientStore}.
 */
Grommunio.common.recipientfield.ui.RecipientField = Ext.extend(Grommunio.common.ui.BoxField, {
	/**
	 * @cfg {Grommunio.core.mapi.RecipientType} defaultRecipientType The default recipient type value which should be used for the field
	 * defaultRecipientType takes the value of filterRecipientType properties if its defined.
	 */
	defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO,

	/**
	 * @cfg {Grommunio.core.mapi.RecipientType} filterRecipientType The recipient type value which is used for this Input field
	 * This field also helps us to make a decision on which recipients should visible into the field and if set to undefined
	 * it will allow to display multiple recipient types into that field.
	 */
	filterRecipientType: undefined,

	/**
	 * @cfg {String} delimiterCharacters The characters which is used to split input up into multiple
	 * recipients. This allows the user to type in multiple recipients before they are converted into
	 * boxes.
	 */
	delimiterCharacters: [';',','],

	/**
	 * @cfg {Boolean} enableDrag true to enable just drag
	 */
	enableDrag: true,

	/**
	 * @cfg {Boolean} enableDrop true to enable just drop
	 */
	enableDrop: true,

	/**
	 * @cfg {Boolean} enableDragDrop true to enable drag and drop
	 */
	enableDragDrop: true,

	/**
	 * The dragZone used by this field if drag is enabled (see {@link #enableDrag})
	 * @property
	 * @type Grommunio.common.recipientfield.ui.RecipientDragZone
	 */
	dragZone: undefined,

	/**
	 * The dropZone used by this tree if drop is enabled (see {@link #enableDrop})
	 * @property
	 * @type Grommunio.common.recipientfield.ui.RecipientDropZone
	 */
	dropZone: undefined,

	/**
	 * @cfg {Number} The length of time in milliseconds to delay between
	 * the start of typing and sending the query to filter the dropdown
	 * list
	 */
	queryDelay: 250,

	/**
	 * @constructor
	 * @param config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};

		if (!Ext.isDefined(config.store)) {
			config.store = new Grommunio.common.recipientfield.data.SuggestionListStore();
		}

		Ext.applyIf(config, {
			boxType: 'grommunio.recipientbox',
			itemSelector: 'div.x-grommunio-boxfield-suggestion-item',
			extraItemSelector: 'a.x-grommunio-boxfield-suggestion-cross',
			border: false,
			minChars: 1,
			listEmptyText: _('No suggestions available'),
			boxMinHeight: 24,
			boxMaxHeight: 66,
			height: 24,
			tpl: new Ext.XTemplate(
				'<tpl for=".">',
					'<div class="x-grommunio-boxfield-suggestion-item x-combo-list-item">',
						'<tpl if="values.source !== \'directory\'">',
							'<a class="x-grommunio-boxfield-suggestion-cross" ext:qtip="'+ _('Delete recipient from suggestion list') +'" ext:qwidth="100%"></a>',
						'</tpl>',
						'<tpl if="values.source === \'directory\'">',
							'<span class="k-suggestion-directory icon_contact" ext:qtip="'+ _('From the address book or contacts') +'"></span>',
						'</tpl>',
						'{values.display_name:htmlEncode} &lt;',
							'<tpl if="!Ext.isEmpty(values.smtp_address)">{values.smtp_address:htmlEncode}</tpl>',
							'<tpl if="Ext.isEmpty(values.smtp_address)">{values.email_address:htmlEncode}</tpl>',
						'&gt;',
					'</div>',
				'</tpl>'
			)
		});

		Grommunio.common.recipientfield.ui.RecipientField.superclass.constructor.call(this, config);

		this.on('boxdblclick', this.onBoxDblClick, this);
		this.on('boxcontextmenu', this.onBoxContextMenu, this);

		// For some reason Ext explicitly sets the width if the size of a boxComponent is set before it is rendered
		// This means it will never be resized again when the parents components size changes
		// So we make sure it will be undefined again and then it is resized as we want it to.
		// (it took me weeks to figure this out, so be careful when you change this!!!)
		this.on('afterrender', function(){
			if ( this.width ){
				this.width = undefined;
			}
		});
	},

	/**
	 * Called to handle the input when the user presses the handleInputKey or another trigger makes
	 * this component need to handle the input. Has to be overwritten to implement the desired
	 * behavior and the creation of the correct type of record.
	 *
	 * It will split up the input string if it has multiple email addresses or valid delimiters.
	 * It will split following types of multiple email addresses string
	 *   1. Email addresses with valid delimiters , and ; and spaces
	 *   2. Email addresses with user name where email address is enclosed in < >
	 *   3. User name with delimiters , and ;
	 * @param {String} value The value from the input field
	 */
	handleInput: function(value)
	{
		// FIXME: Disallow typing in HTML formatting...

		// fetch the email addresses from string.
		var emailAddresses = value.match(Grommunio.reMultipleEmailAddresses);
		var splitAddresses = [];

		// If string doesn't have email address and
		// it has only user name with delimiter then split the string with that delimiter
		if (Ext.isEmpty(emailAddresses)) {
			splitAddresses = value.split(new RegExp(this.delimiterCharacters.join('|'), 'g'));

			if(Ext.isEmpty(splitAddresses)) {
				splitAddresses.push(value);
			}
		} else {
			splitAddresses = emailAddresses;
		}

		// Normalize the values before removing blanks and duplicates. In
		// particular, never turn whitespace committed with Tab into a recipient.
		splitAddresses = splitAddresses.map(function (emailAddress) {
			return emailAddress.trim();
		}).filter(function (emailAddress, index, self) {
			return emailAddress !== '' && index === self.indexOf(emailAddress);
		});

		var newRecords = splitAddresses.map(function (emailAddress) {
			return this.boxStore.parseRecipient(emailAddress, this.defaultRecipientType);
		}, this).filter(function (record) {
			return record !== null;
		});

		if (newRecords.length > 0) {
			this.boxStore.add(newRecords);
		}
	},

	/**
	 * Allow Tab to leave the field when its input contains only whitespace.
	 *
	 * @param {Number} key The key which was pressed
	 * @param {Ext.EventObject} e The event object which fired the event
	 * @private
	 */
	onInputKeyTab: function(key, e)
	{
		if (String(this.getValue() || '').trim() === '') {
			this.el.dom.value = '';
			this.sizeInputfield();
			this.triggerBlur();
			return;
		}

		Grommunio.common.recipientfield.ui.RecipientField.superclass.onInputKeyTab.apply(this, arguments);
	},

	/**
	 * Called to handle a selection from the dropdown list. This function needs to
	 * convert the selected record into a record for the {@link #boxStore}.
	 * @param {Ext.data.Record} record The record which was selected from {@link #store}
	 * @protected
	 */
	handleSelection: function(record)
	{
		var recipient = record.convertToRecipient(this.defaultRecipientType);
		this.boxStore.add(recipient);
	},

	/**
	 * Set the store on this field. See {@link #setBoxStore}.
	 * @param {Grommunio.core.data.IPMRecipientStore} store The store to set on this field
	 */
	setRecipientStore: function(store)
	{
		return this.setBoxStore.apply(this, arguments);
	},

	/**
	 * Get the store attached to this field. See {@link #getBoxStore}.
	 * @return {Grommunio.core.data.IPMRecipientStore} store
	 */
	getRecipientStore: function()
	{
		return this.getBoxStore();
	},

	/**
	 * Update the components with the given record.
	 *
	 * @param {Grommunio.core.data.MAPIRecord} record The record to update in this component
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 */
	update: function(record, contentReset)
	{
		if (record && record instanceof Grommunio.core.data.MAPIRecord) {
			// In case the recordcomponentupdaterplugin is installed
			// we have a special action to update the component.
			if (contentReset && record.isOpened()) {
				this.setRecipientStore(record.getRecipientStore());
			}
		} else {
			// The recordcomponentupdaterplugin is not installed and the
			// caller really wants to perform the update() function. Probably
			// a bad move, but lets not disappoint the caller.
			Grommunio.common.recipientfield.ui.RecipientField.superclass.update.apply(this, arguments);
		}
	},

	/**
	 * Overwrites the function to set a box to add the resolved and beforeresolve event handlers to
	 * the store.
	 * @param {Ext.data.Store} boxStore The store that will be applied to this field.
	 * @param {Boolean} initial True if this function is called from the constructor.
	 */
	setBoxStore: function(boxStore, initial)
	{
		if (this.boxStore === boxStore && initial !== true) {
			return;
		}

		if (this.boxStore) {
			this.mun(this.boxStore, 'resolved', this.onBoxStoreResolved, this);
			this.mun(this.boxStore, 'beforeresolve', this.onBoxStoreBeforeResolve, this);
		}

		Grommunio.common.recipientfield.ui.RecipientField.superclass.setBoxStore.apply(this, arguments);

		if (this.boxStore) {
			this.mon(this.boxStore, 'resolved', this.onBoxStoreResolved, this);
			this.mon(this.boxStore, 'beforeresolve', this.onBoxStoreBeforeResolve, this);
		}
	},

	/**
	 * Event handler for when the server returns a resolve response. It is also fired when the request for
	 * resolving was not successful. If the latter is the case the success parameter is set to false.
	 * @param {Grommunio.core.data.IPMRecipientStore} store The store which fired the event
	 * @param {Grommunio.core.data.IPMRecipientRecord[]} records The records that were sent in the resolve request.
	 */
	onBoxStoreResolved: function(store, records)
	{
		records = this.filterRecords(this.getBoxStore(), records);

		for (var i = 0; i < records.length; i++) {
			var recipient = records[i];
			var recipientBox = this.getBoxForRecord(recipient);
			if (recipientBox) {
				recipientBox.update(recipient);
				this.hideSuggestionList();
			}
		}
	},

	/**
	 * Event handler for when a resolve request is made to the server. This can be used to mark the
	 * records that are concerned as pending.
	 * @param {Grommunio.core.data.IPMRecipientStore} store The store which fired the event
	 * @param {Grommunio.core.data.IPMRecipientRecord[]} records The records that are pending resolving
	 */
	onBoxStoreBeforeResolve: function(store, records)
	{
		records = this.filterRecords(this.getBoxStore(), records);

		for (var i = 0; i < records.length; i++) {
			var recipient = records[i];
			var recipientBox = this.getBoxForRecord(recipient);
			if (recipientBox) {
				recipientBox.update(recipient);
			}
		}
	},

	/**
	 * Called by {@link #filterRecords} to check if the given record
	 * must be visible in the field or not. For the recipientfield, we check
	 * the {@link filterRecipientType} property and prevent that the
	 * {@link Grommunio.core.data.IPMRecipientRecord#isMeetingOrganizer meeting organizer}
	 * are visible in the box.
	 * @param {Ext.data.Record} record The record to filter
	 * @return {Boolean} True if the record should be visible, false otherwise
	 * @protected
	 */
	filterRecord: function(record)
	{
		return !record.isMeetingOrganizer() &&
				(!Ext.isDefined(this.filterRecipientType) ||
				 record.get('recipient_type') === this.filterRecipientType);
	},

	/**
	 * Event handler when a Box has been double-clicked.
	 * @param {Grommunio.common.recipientfield.ui.RecipientField} field This field to which the box belongs
	 * @param {Grommunio.common.recipientfield.ui.RecipientBox} box The box for which was double-clicked
	 * @param {Grommunio.core.data.IPMRecipientRecord} record The record which is attached to the box
	 * @private
	 */
	onBoxDblClick: function(field, box, record)
	{
		if (record.isResolved()) {
			// Resolved recipients cannot be edited, so we open the "View" dialog for it.
			Grommunio.common.Actions.openViewRecipientContent(record, {
				modal: true
			});
		} else {
			// Unresolved recipients can be edited, so we open the "Create" dialog for it.
			Grommunio.core.data.UIFactory.openCreateRecord(record, {
				modal: true
			});
		}
	},

	/**
	 * Event handler when the contextmenu is requested for a Box.
	 * @param {Grommunio.common.recipientfield.ui.RecipientField} field This field to which the box belongs
	 * @param {Grommunio.common.recipientfield.ui.RecipientBox} box The box for which the contextmenu is requested
	 * @param {Grommunio.core.data.IPMRecipientRecord} record The record which is attached to the box
	 * @private
	 */
	onBoxContextMenu: function(field, box, record)
	{
		Grommunio.core.data.UIFactory.openDefaultContextMenu(record, {
			position: box.getEl().getXY(),
			editable: box.editable
		});
	},

	/**
	 * Function called during the {@link #render rendering} of this component.
	 * Override initializes drag and drop zones
	 * @param {Ext.Container} ct The container in which the component is being rendered.
	 * @param {NUmber} position The position within the container where the component will be rendered.
	 * @override
	 * @private
	 */
	initEvents: function()
	{
		Grommunio.common.recipientfield.ui.RecipientField.superclass.initEvents.apply(this, arguments);

		// no dropdown when no suggestion source is left
		this.on('beforequery', function(queryEvent) {
			if (Ext.isFunction(this.store.canSuggest) && !this.store.canSuggest(queryEvent.query)) {
				return false;
			}
		}, this);

		if ((this.enableDrag || this.enableDragDrop) && !this.dragZone) {
			this.dragZone = new Grommunio.common.ui.BoxFieldDragZone(this.container, {
				ddGroup: 'dd.mapiitem',
				field: this
			});
		}

		if ((this.enableDrop || this.enableDragDrop) && !this.dropZone) {
			this.dropZone = new Grommunio.common.recipientfield.ui.RecipientDropZone(this.container, {
				ddGroup: 'dd.mapiitem',
				field: this
			});
		}
	}
});

Ext.reg('grommunio.recipientfield', Grommunio.common.recipientfield.ui.RecipientField);
