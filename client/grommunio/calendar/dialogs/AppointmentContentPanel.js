/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.calendar.dialogs');

/**
 * @class Grommunio.calendar.dialogs.AppointmentContentPanel
 * @extends Grommunio.core.ui.MessageContentPanel
 * @xtype grommunio.appointmentcontentpanel
 */
Grommunio.calendar.dialogs.AppointmentContentPanel = Ext.extend(Grommunio.core.ui.MessageContentPanel, {
	/**
	 * @cfg {Object} newAppointmentProps The object containing all properties which must be applied
	 * to the {@link #record} when it has been opened. These properties will be applied during {@link #update}.
	 */
	newAppointmentProps: undefined,

	/**
	 * @cfg {Number} activeTab number, the tab which should be active in {Grommunio.calendar.dialogs.AppointmentPanel tabs}
	 * 0 opens Appointment tab{@link Grommunio.calendar.dialogs.AppointmentTab}, this is defaultValue, we also want this tab when we accept any proposed time from attendee,
	 * 1 opens Freebusy tab{@link Grommunio.calendar.dialogs.FreebusyTab}; we want this tab opened when viewing all proposed times from attendees
	 * 2 opens Tracking tab{@link Grommunio.calendar.dialogs.TrackingTab}
	 */
	activeTab: undefined,

	/**
	 * True if record properties were changed. This is updated in {@link #onUpdateRecord},
	 * and used in {@link #validateBusyRecipients} to determine if a message should be send
	 * to all attendees or not.
	 * @property
	 * @type Boolean
	 * @private
	 */
	isPropertyChanged: false,

	/**
	 * True if record attendees were changed. This is updated in {@link #onUpdateRecord},
	 * and used in {@link #validateBusyRecipients} to determine if a message should be send
	 * to all attendees or not.
	 * @property
	 * @type Boolean
	 * @private
	 */
	isRecipientChanged: false,

	/**
	 * Recipient added from the location for the current send attempt.
	 * @property {Grommunio.core.data.IPMRecipientRecord}
	 */
	locationResourceRecipient: undefined,

	/**
	 * @constructor
	 * @param config Configuration structure
	 */
	constructor: function(config)
	{
		// Add in some standard configuration data.
		config = config || {};

		if (Ext.isDefined(config.activeTab)) {
			this.activeTab = config.activeTab;
		}

		Ext.applyIf(config, {
			// Override from Ext.Component
			xtype: 'grommunio.appointmentcontentpanel',
			// Override from Ext.Component
			layout: 'fit',
			cls: 'k-apptcreatepanel',
			// the single date and options rows need more than the 800px default
			width: 900,
			recordComponentPluginConfig: Ext.applyIf(config.recordComponentPluginConfig || {}, {
				allowWrite: true
			}),
			// Override from Grommunio.core.ui.RecordContentPanel
			title: _('Appointment'),
			confirmClose: true,
			items: [{
				xtype: 'grommunio.appointmentpanel',
				activeTab: this.activeTab,
				tbar: {
					xtype: 'grommunio.appointmenttoolbar'
				}
			}]
		});

		// Call parent constructor
		Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.constructor.call(this, config);
	},

	/**
	 * Create and initialize the {@link #sendValidationQueue}. This will add various
	 * validation steps which must be executed to determine if the message can be send.
	 * @protected
	 */
	createSendValidationQueue: function()
	{
		Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.createSendValidationQueue.apply(this, arguments);

		// Wait for manually entered recipients to resolve before checking for duplicates.
		this.sendValidationQueue.add(this.validateLocationResource, this);

		// Add a validation step when a meeting will be send,
		// it should check if only recipients were changed or not.
		// And ask if the user wants to send an update to all recipients.
		this.sendValidationQueue.add(this.validateSendUpdateToRecipients, this);

		// Add a validation step when a meeting will be send,
		// it should check if one of the recipients is busy
		this.sendValidationQueue.add(this.validateBusyRecipients, this);
	},

	/**
	 * Defer the empty-recipient check if the location might supply a resource.
	 * @param {Function} callback The callback to continue the validation queue
	 * @protected
	 */
	validateEmptyRecipients: function(callback)
	{
		if (this.getLocationToResolve().trim() !== '') {
			callback(true);
		} else {
			Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.validateEmptyRecipients.call(this, callback);
		}
	},

	/**
	 * Read the current text even when the location field still has focus.
	 * @return {String} The location to look up, or an empty string
	 * @private
	 */
	getLocationToResolve: function()
	{
		if (!this.record.isMeetingOrganized() ||
			container.getSettingsModel().get('grommunio/v1/contexts/mail/resolve_location_as_resource') !== true) {
			return '';
		}

		var appointmentTab = this.findByType('grommunio.appointmenttab')[0];
		var locationField = appointmentTab && appointmentTab.locationField;
		var location = locationField && locationField.rendered ? locationField.getValue() : this.record.get('location');
		return Ext.value(location, '');
	},

	/**
	 * Try to add a resource from the location and check for at least one recipient.
	 * @param {Function} callback The callback to continue the validation queue
	 * @private
	 */
	validateLocationResource: function(callback)
	{
		var superclass = Grommunio.calendar.dialogs.AppointmentContentPanel.superclass;
		var location = this.getLocationToResolve();
		var query = location.trim();
		if (query === '') {
			superclass.validateEmptyRecipients.call(this, callback);
			return;
		}

		var record = this.record;
		record.set('location', location);
		var recipientStore = record.getRecipientStore();
		var proxy = new Grommunio.core.data.IPMRecipientResolveProxy();
		var action = Grommunio.core.Actions['checknames'];
		var parameters = {
			resolverequests: [{
				id: 'location',
				display_name: query,
				address_type: '',
				smtp_address: query,
				email_address: query
			}],
			exclude_local_contacts: true,
			exclude_gab_groups: true
		};
		var completed = false;
		var onResult = function(results, options, success) {
			if (completed || this.isDestroyed) {
				return;
			}
			completed = true;
			if (this.record !== record || this.getLocationToResolve() !== location) {
				callback(false);
				return;
			}

			if (success && results && results.length) {
				this.addLocationResource(recipientStore, query, results[0].result.records);
			}
			superclass.validateEmptyRecipients.call(this, callback);
		};
		proxy.on('exception', function() {
			onResult.call(this);
		}, this, { single: true });
		proxy.request(action, undefined, parameters, recipientStore.resolveReader, onResult, this, { actionType: action, listRequest: true, params: parameters });
	},

	/**
	 * Add a unique room or equipment match to the meeting's recipients.
	 * @param {Grommunio.core.data.IPMRecipientStore} store The meeting recipient store
	 * @param {String} location The location that was looked up
	 * @param {Grommunio.core.data.IPMRecipientResolveRecord[]} results The address book matches
	 * @private
	 */
	addLocationResource: function(store, location, results)
	{
		var displayTypes = Grommunio.core.mapi.DisplayTypeEx;
		var query = location.toLowerCase();
		var resources = results.filter(function(result) {
			var type = displayTypes.DTE_LOCAL(result.get('display_type_ex'));
			return !!result.get('entryid') && (type === displayTypes.DT_ROOM || type === displayTypes.DT_EQUIPMENT);
		});
		var matches = resources.filter(function(result) {
			return ['display_name', 'user_name', 'smtp_address', 'email_address'].some(function(field) {
				return Ext.value(result.get(field), '').trim().toLowerCase() === query;
			});
		});
		if (matches.length === 0) {
			matches = resources.filter(function(result) {
				return ['smtp_address', 'email_address'].some(function(field) {
					var address = Ext.value(result.get(field), '').trim().toLowerCase();
					var parts = address.split('@');
					return parts.length === 2 && parts[0] === query && parts[1] !== '';
				});
			});
		}
		if (matches.length !== 1) {
			return;
		}

		var recipient = Grommunio.core.data.RecordFactory.createRecordObjectByCustomType(store.customObjectType, {
			recipient_type: Grommunio.core.mapi.RecipientType.MAPI_BCC
		});
		recipient.applyResolveRecord(matches[0], true);
		if (store.findExact('entryid', recipient.get('entryid')) === -1 && !store.isRecipientExists(recipient)) {
			this.locationResourceRecipient = recipient;
			store.add(recipient);
		}
	},

	/**
	 * Discard the resource added for an unsuccessful send attempt.
	 * @private
	 */
	removeLocationResource: function()
	{
		var recipient = this.locationResourceRecipient;
		if (recipient && recipient.store) {
			var store = recipient.store;
			this.record.deleteMessageAction('send');
			this.record.deleteMessageAction('send_update');
			store.remove(recipient);
			if (store.getModifiedRecords().length === 0 && store.getRemovedRecords().length === 0) {
				this.isRecipientChanged = false;
			}
		}
		delete this.locationResourceRecipient;
	},

	/** @override */
	onCompleteValidateSendRecord: function(success)
	{
		Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.onCompleteValidateSendRecord.apply(this, arguments);
		if (!success || !this.isSending) {
			this.removeLocationResource();
		}
	},

	/** @override */
	onExceptionRecord: function(type, action)
	{
		if (action !== 'open') {
			this.removeLocationResource();
		}
		Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.onExceptionRecord.apply(this, arguments);
	},

	/**
	 * Update the components with the given record.
	 *
	 * @param {Grommunio.core.data.MAPIRecord} record The record to update in this component
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 */
	update: function(record, contentReset)
	{
		this.updateTitleFromRecord(record, contentReset);
		if(contentReset){
			this.updateIconFromRecord(record);
		}

		if (record.isOpened()) {
			if (contentReset || record.isModifiedSinceLastUpdate('meeting')) {
				record.updateMeetingRecipients();

				switch (record.get('meeting')) {
					case Grommunio.core.mapi.MeetingStatus.MEETING:
						if(!Ext.isDefined(this.initialConfig.closeOnSave)) {
							this.closeOnSave = false;
						}
						if(!Ext.isDefined(this.initialConfig.closeOnSend)) {
							this.closeOnSend = true;
						}
						break;
					case Grommunio.core.mapi.MeetingStatus.MEETING_RECEIVED:
						if(!Ext.isDefined(this.initialConfig.closeOnSave)) {
							this.closeOnSave = true;
						}
						if(!Ext.isDefined(this.initialConfig.closeOnSend)) {
							this.closeOnSend = true;
						}
						break;
					case Grommunio.core.mapi.MeetingStatus.NONMEETING:
					/* falls through */
					default:
						if(!Ext.isDefined(this.initialConfig.closeOnSave)) {
							this.closeOnSave = true;
						}
						if(!Ext.isDefined(this.initialConfig.closeOnSend)) {
							this.closeOnSend = false;
						}
						break;
				}
			}

			// we need to set these properties only when record is opened
			// so server response will not overwrite these properties
			if (this.newAppointmentProps) {
				record.beginEdit();

				Ext.iterate(this.newAppointmentProps, record.set, record);

				// After applying these properties should be deleted
				// to prevent them from being reapplied.
				delete this.newAppointmentProps;

				record.endEdit();
			}

			var recipientStore = record.getSubStore('recipients');
			if (recipientStore && record.isMeetingOrganized()) {
				this.mon(recipientStore, 'resolved', this.setRecipientTypeOnResolve, this);
			}
		}
	},

	/**
	 * Update this panel's icon class from the record that it contains
	 * First obtains the icon class from a mapping, then calls {@link #setIcon}
	 *
	 * @param {Grommunio.core.data.MAPIRecord} record The record bound to this component
	 * @private
	 */
	updateIconFromRecord: function(record)
	{
		//TODO: create a new icon mapping for tabs
		var iconCls = Grommunio.common.ui.IconClass.getIconClass(record);
		this.setIcon(iconCls);
	},

	/**
	 * When record has been updated, title also has to be - for instance if we have the subject
	 * in the title and the subject changes
	 * Calls {@link #setTitle} this.setTitle in order to update
	 * @param {Grommunio.core.data.MAPIRecord} record The record that has been updated
	 */
	updateTitleFromRecord: function(record)
	{
		var subject = record.get('subject');
		if(!Ext.isEmpty(subject)){
			this.setTitle(subject);
		} else {
			if(record.get('meeting') == Grommunio.core.mapi.MeetingStatus.NONMEETING){
				this.setTitle(this.initialConfig.title);
			} else {
				this.setTitle(_('Meeting'));
			}
		}
	},

	/**
	 * Function is used to automatically set recipient_type property value to
	 * {@link Grommunio.core.mapi.RecipientType#MAPI_BCC} to mark it as a resource if it is a room or equipment.
	 * This can be checked by using display_type and display_type_ex properties. This function is called when
	 * {@link Grommunio.core.data.IPMRecipientStore IPMRecipientStore} fires 'resolved' event.
	 * @param {Grommunio.core.data.IPMRecipientStore} store store which fired the 'resolved' event.
	 * @param {Grommunio.core.data.IPMRecipientRecord[]} records records which are in the response of resolve request.
	 */
	setRecipientTypeOnResolve: function(store, records)
	{
		for(var index = 0; index < records.length; index++) {
			var record = records[index];
			var displayTypeEx = Grommunio.core.mapi.DisplayTypeEx.DTE_LOCAL(record.get('display_type_ex'));

			/**
			 * user type --> PR_DISPLAY_TYPE_EX value
			 * active user --> DT_MAILUSER | DTE_FLAG_ACL_CAPABLE
			 * non-active user --> DT_MAILUSER
			 * room --> DT_ROOM
			 * equipment --> DT_EQUIPMENT
			 * contact --> DT_REMOTE_MAILUSER
			 */
			switch (displayTypeEx) {
				case Grommunio.core.mapi.DisplayTypeEx.DT_EQUIPMENT:
				case Grommunio.core.mapi.DisplayTypeEx.DT_ROOM:
					record.set('recipient_type', Grommunio.core.mapi.RecipientType.MAPI_BCC);
					break;
			}
		}
	},

	/**
	 * Fired when the {@link #updaterecord} event has been fired. If {@link #showSavingMask} is enabled,
	 * this will display the {@link #savingText} to indicate the saving is in progress.
	 *
	 * @param {Grommunio.core.ui.RecordContentPanel} contentpanel The record which fired the event
	 * @param {String} action write Action that occurred. Can be one of
	 * {@link Ext.data.Record.EDIT EDIT}, {@link Ext.data.Record.REJECT REJECT} or
	 * {@link Ext.data.Record.COMMIT COMMIT}
	 * @param {Grommunio.core.data.IPMRecord} record The record which was updated
	 * @private
	 * @overridden
	 */
	onUpdateRecord: function(contentpanel, action, record)
	{
		if (action === Ext.data.Record.COMMIT) {
			// If the record is a meeting request that has been sent successfully and contains resources
			// then we have to notify the user of the successfulness of the action.
			if(record.isMeetingOrganized() && this.isSending === true) {
				delete this.locationResourceRecipient;
				if(record.getRecipientStore().findExact('recipient_type', Grommunio.core.mapi.RecipientType.MAPI_BCC) !== -1){
					// If the server lets the client now the appointment has been booked (resources) then notify the user.
					if(record.getActionResponse('resources_booked')){
						container.getNotifier().notify('info.meeting', pgettext('calendar.dialog', 'Resources have been planned'));
					}
				}
			}

			// Reset the trackers for record modifications
			this.isPropertyChanged = false;
			this.isRecipientChanged = false;
		} else {
			// Determine which changes were made to the record,
			// we need this for validateSendUpdateToRecipients() which
			// needs to differentiate between changes made to only recipients
			// or properties.
			if (record.updateModifications && Object.keys(record.updateModifications).length > 0) {
				this.isPropertyChanged = true;
			}
			if (record.updateSubStoreModifications) {
				if (record.updateSubStoreModifications.recipients) {
					// If recipients object is present, recipients have changed.
					this.isRecipientChanged = true;
				} else if(record.updateSubStoreModifications.attachments) {
					// if attachment object is present, attachment have changed.
					this.isPropertyChanged = true;
				}

				// Recipient and another substore might have changed...
				if (Object.keys(record.updateSubStoreModifications).length > 1) {
					this.isPropertyChanged = true;
				}
			}
		}


		Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.onUpdateRecord.apply(this, arguments);
	},

	/**
	 * Save all changes made to the {@link #record} to the server.
	 * @param {Boolean} storeSave (optional) False to only update the record,
	 * but not save the changes to the store.
	 * @return {Boolean} false if the record could not be saved
	 * @protected
	 */
	saveRecord: function(storeSave)
	{
		// Safety net: a read-only item must never reach the server (it would be
		// rejected with "Insufficient Privileges"). The editing controls are
		// already disabled, so this only triggers via a keyboard shortcut.
		if (this.record && this.record.isReadOnlyRecord()) {
			container.getNotifier().notify('error', _('Insufficient privileges'), _('You do not have permission to modify this item.'));

			return false;
		}

		// Before saving a meeting request, check if the attendees were already
		// invited. If they are, then we _must_ send a meeting update to those
		// attendees. If the organizer doesn't want that, we will not save
		// anything. Inform the user about this!
		//
		// TODO:also need to add check for any modification/changes in record data,
		// so that send is only done when there is any change in the data by the organizer
		var record = this.record;

		if (record.isMeetingSent() && !record.isAppointmentInPast() && record.getMessageAction('send') !== true) {

			 if (!this.isOnlyOrganizerPropertiesChanged(record)) {

				// Determine if organizer related properties were only changed
				// then no need to send message to all attendees
				Ext.MessageBox.show({
					title: _('Send update'),
					msg: _('Do you want to send an update to all recipients?'),
					cls: Ext.MessageBox.WARNING_CLS,
					fn: this.sendMeetingUpdate,
					scope: this,
					buttons: Ext.MessageBox.YESNO
				});
				// The user is confronted with a messagebox, lets not yet
				// save the appointment be wait for his answer.
				return;
			} else if(this.isRecipientChanged){
				// Inform the user about the update must be send to only the added and removed attendees or to everybody.
				// so,that send is only done when there is any change in attendees only.

				this.sendRecord();
				return;
			}
		}

		return Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.saveRecord.apply(this, arguments);
	},

	/**
	 * Save all changes made to the {@link #record} and send
	 * the message to the specified recipients.
	 */
	sendRecord: function()
	{
		if (this.record && this.record.isReadOnlyRecord()) {
			container.getNotifier().notify('error', _('Insufficient privileges'), _('You do not have permission to modify this item.'));

			return false;
		}

		if(!this.record.isMeeting()) {
			// can not send a non meeting record
			return;
		}

		return Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.sendRecord.apply(this, arguments);
	},

	/**
	 * Delete the {@link #record}, unless the user lacks delete rights on it.
	 * A safety net for the toolbar and keyboard delete actions so that a
	 * read-only item cannot trigger a server-side "Insufficient Privileges"
	 * error. New (phantom) records can always be discarded.
	 * @overridden
	 */
	deleteRecord: function()
	{
		if (this.record && !this.record.phantom && !this.record.hasDeleteAccess()) {
			container.getNotifier().notify('error', _('Insufficient privileges'), _('You do not have permission to delete this item.'));

			return;
		}

		return Grommunio.calendar.dialogs.AppointmentContentPanel.superclass.deleteRecord.apply(this, arguments);
	},

	/**
	 * Callback function from {@link Ext.MessageBox#show} which checks if the
	 * organizer wants to send an update to the attendees regarding the changes in meeting item
	 * If yes then send update to the attendees regarding the changes and
	 * If No then save changes without sending update to attendees.
	 * @param {String} button button text which was pressed.
	 * @private
	 */
	sendMeetingUpdate: function(button)
	{
		if (button == 'yes') {
			// The user wants to send the record
			this.sendRecord();
		}
	},

	/**
	 * Validation function for the {@link #sendValidationQueue} to check if the Meeting
	 * can be send to the attendees.
	 *
	 * This checks if the meeting has been sent to the attendees before, and will ask the user
	 * if the update must be send to only the added and removed attendees or to everybody.
	 *
	 * @param {Function} callback The callback to call to continue in the queue
	 * @private
	 */
	validateSendUpdateToRecipients: function(callback)
	{
		if (this.record.get('request_sent') && !this.isPropertyChanged && this.isRecipientChanged) {
			Grommunio.common.dialogs.MessageBox.select(
				_('Send update to attendees'),
				_('You have made changes to the list of attendees. What would you like to do?'),
				function(button, radio) {
					if (button === 'ok') {
						if (radio.id == 'sendModified') {
							this.record.addMessageAction('send_update', 'modified');
						} else {
							this.record.addMessageAction('send_update', 'all');
						}
						callback(true);
					} else {
						callback(false);
					}
				}, this,
				[{
					boxLabel: _('Send updates to only added or deleted attendees.'),
					id: 'sendModified',
					name: 'select',
					checked: true
				},{
					boxLabel: _('Send updates to all attendees.'),
					id: 'sendAll',
					name: 'select'
				}]
			);
		} else {
			callback(true);
		}
	},

	/**
	 * Validation function for the {@link #sendValidationQueue} to check if the Meeting
	 * can be send to the attendees.
	 *
	 * This validates if all attendees which were added into the FreebusyPanel
	 * are all available during the given start and duedate.
	 *
	 * @param {Function} callback The callback to call to continue in the queue
	 * @private
	 */
	validateBusyRecipients: function(callback)
	{
		var freebusyPanel = this.findByType('grommunio.freebusypanel')[0];
		var record = this.record;
		var busy = false;

		if (freebusyPanel) {
			busy = freebusyPanel.getModel().checkAttendeesBusyStatus(record.get('startdate'), record.get('duedate'), record.get('request_sent'));
		}

		if (busy) {
			Ext.MessageBox.show({
				title: _('Busy attendees'),
				msg: _('One or more attendees are busy. Are you sure to invite?'),
				buttons: Ext.MessageBox.YESNO,
				fn: function (buttonClicked) {
					// If the user pressed "yes" we can continue with the validation
					// If not, sending will be stopped.
					callback(buttonClicked == 'yes');
				},
				scope: this
			});
		} else {
			// The freebusy panel couldn't be found,
			// lets not make this block sending the meeting request.
			callback(true);
		}
	},

	/**
	 * Function which is use to determine that only organizer related properties of record were changed.
	 * Some set of properties like label,body,categories,etc.
	 * if those properties were only changed then no need to send message to all attendees
	 *
	 * @param {Grommunio.core.data.IPMRecord} record The record which was updated
	 * @returns {boolean} true if only organizer related properties changed, false otherwise
     */
	isOnlyOrganizerPropertiesChanged: function (record)
	{
		var isOrganizerPropertiesChanged = true;
		var organizerProperties = ['body' ,'html_body' , 'categories' , 'label' , 'busystatus', 'private', 'reminder', 'isHTML', 'sensitivity','importance','hasattach','attach_num','flagdueby','reminder_minutes'];
		Ext.iterate(record.modified, function (property) {
			if (organizerProperties.indexOf(property) < 0 && record.data[property] != record.modified[property]) {
				isOrganizerPropertiesChanged = false;
				return false;
			}
		});
		if(isOrganizerPropertiesChanged){
			// we need this for validateSendUpdateToRecipients() which
			// needs to differentiate between changes made to only organizer related properties

			this.isPropertyChanged = false;
		}
		return isOrganizerPropertiesChanged;
	}
});

Ext.reg('grommunio.appointmentcontentpanel', Grommunio.calendar.dialogs.AppointmentContentPanel);
