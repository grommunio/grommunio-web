/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.calendar');

/**
 * @class Grommunio.calendar.Actions
 * Common actions which can be used within {@link Ext.Button buttons}
 * or other {@link Ext.Component components} with action handlers.
 * @singleton
 */
Grommunio.calendar.Actions = {
	/**
	 * Opens a {@link Grommunio.calendar.dialogs.AppointmentContentPanel AppointmentContentPanel} for
	 * viewing an appointment.
	 *
	 * @param {Grommunio.core.data.IPMRecord} records The record, or records to which will be responded.
	 * @param {Object} config (optional) configuration object used to create the ContentPanel
	 */
	openAppointmentContent: function(records, config)
	{
		Ext.each(records, function(record) {
			// If the appointment is a series, then we need to ask the user
			// if he wants to open the occurrence or the series.
			if (Ext.isDefined(record.isRecurringOccurrence) && record.isRecurringOccurrence()) {
				Grommunio.common.Actions.openRecurringSelectionContent(record, function(button, radio) {
					// Action cancelled.
					if (button != 'ok') {
						return;
					}
					if (Ext.isEmpty(record.getStore())) {
						// getById resolves by the bare series entryid and would pick an
						// arbitrary occurrence; look the exact one up by its keyed id.
						record = this.data.key(this.getRecordKey(record)) || record;
					}
					// Convert the record to the requested type
					if (radio.id !== 'recurrence_series') {
						record = record.convertToOccurrenceRecord();
					} else {
						record = record.convertToSeriesRecord();
					}

					Grommunio.core.data.UIFactory.openViewRecord(record, config);
				}, record.getStore());
			} else {
				Grommunio.core.data.UIFactory.openViewRecord(record, config);
			}
		}, this);
	},

	/**
	 * Opens a {@link Grommunio.calendar.dialogs.AppointmentContentPanel AppointmentContentPanel} for creating a new appointment
	 *
	 * @param {Grommunio.calendar.CalendarContextModel} model The context model, which is used to create a new record. The record is blank but contains default values, etc.
	 * @param {Object} config (optional) Configuration object used to create the ContentPanel
	 */
	openCreateAppointmentContent: function(model, config)
	{
		model.createRecord(function(record){
			Grommunio.core.data.UIFactory.openCreateRecord(record, config);
		}.createDelegate(this, [config], true));
	},

	/**
	 * Open a Panel in which the {@link Grommunio.core.data.IPMRecord meeting request}
	 * can be viewed, or further edited.
	 *
	 * @param {Grommunio.core.data.IPMRecord} records The records to open
	 * @param {Object} config (optional) Configuration object used to create
	 * the Content Panel.
	 */
	openMeetingRequestContent: function(records, config)
	{
		// Simple wrapper around openAppointmentContent
		Grommunio.calendar.Actions.openAppointmentContent(records, config);
	},

	/**
	 * Open a Panel in which a new {@link Grommunio.core.data.IPMRecord meeting request} can be
	 * further edited.
	 *
	 * @param {Grommunio.calendar.CalendarContextModel} model Context Model object that will be used
	 * to {@link Grommunio.calendar.CalendarContextModel#createRecord create} the Task.
	 * @param {Object} config (optional) Configuration object used to create
	 * the Content Panel.
	 */
	openCreateMeetingRequestContent: function(model, config)
	{
		model.createRecord(function(record){
			record.convertToMeeting();
			Grommunio.core.data.UIFactory.openCreateRecord(record, config);
		}.createDelegate(this, [config], true));
	},

	/**
	 * Opens an address-book selection dialog so the user can choose
	 * recipients to forward the meeting request to. On confirmation the
	 * meeting request is forwarded and the organizer is notified.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record The appointment/meeting record to forward
	 * @param {Object} config (optional) Configuration object
	 */
	openForwardMeetingRequestContent: function(record, config)
	{
		var store = new Grommunio.core.data.IPMRecipientStore();

		Grommunio.common.Actions.openABUserMultiSelectionContent({
			title: _('Forward Meeting Request'),
			callback: function() {
				var recipients = [];
				store.each(function(r) {
					recipients.push({
						display_name: r.get('display_name') || '',
						email_address: r.get('email_address') || '',
						smtp_address: r.get('smtp_address') || r.get('email_address') || '',
						address_type: r.get('address_type') || 'SMTP',
						entryid: r.get('entryid') || '',
						search_key: r.get('search_key') || '',
						object_type: r.get('object_type')
					});
				});
				if (recipients.length === 0) {
					return;
				}

				var isOrganizer = record.isMeetingOrganized && record.isMeetingOrganized();

				// Delegates with Send As act on behalf of the store owner,
				// so they do not need the organizer notification hint.
				var isDelegate = false;
				var storeEntryId = record.get('store_entryid');
				if (storeEntryId) {
					var defaultStore = container.getHierarchyStore().getDefaultStore();
					if (defaultStore) {
						var defaultEntryId = defaultStore.get('store_entryid');
						isDelegate = defaultEntryId &&
							!Grommunio.core.EntryId.compareStoreEntryIds(storeEntryId, defaultEntryId);
					}
				}

				var doForward = function() {
					record.forwardMeetingRequest(recipients);
					container.getNotifier().notify('info.meeting',
						pgettext('calendar.actions', 'Meeting request forwarded'));
				};

				if (!isOrganizer && !isDelegate) {
					Ext.MessageBox.show({
						title: _('Forward Meeting Request'),
						msg: _('The meeting organizer will be notified that you forwarded this meeting request.'),
						cls: Ext.MessageBox.INFO_CLS,
						buttons: Ext.MessageBox.OKCANCEL,
						fn: function(btn) {
							if (btn === 'ok') {
								doForward();
							}
						}
					});
				} else {
					doForward();
				}
			},
			convert: function(user, field) {
				return user.convertToRecipient(Grommunio.core.mapi.RecipientType.MAPI_TO);
			},
			store: store,
			selectionCfg: [{
				xtype: 'grommunio.recipientfield',
				fieldLabel: Grommunio.util.Translations.Label(_('To')),
				height: 50,
				boxStore: store,
				filterRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO,
				defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO,
				flex: 1
			}]
		});
	},

	/**
	 * Opens a {@link Grommunio.calendar.dialogs.AppointmentContentPanel AppointmentContentPanel} that will
	 * have start and end date changed to proposedd times so an update can be sent to all attendees.
	 *
	 * @param {Grommunio.core.data.IPMRecord} records The record, or records to which will be responded.
	 * @param {Object} config (optional) Configuration object used to create the ContentPanel
	 */
	openAppointmentContentToAcceptProposal: function(records, config)
	{
		if (Array.isArray(records)) {
			records = records[0];
		}

		var appointmentRecord = records.convertToAppointmentRecord(false);

		if(!Ext.isDefined(appointmentRecord)) {
			container.getNotifier().notify('error.proposal', _('Error'), _('Could not accept proposal as this meeting is not available in calendar; It may have been moved or deleted.'));
			return;
		}

		config = Ext.applyIf(config || {}, {
			useShadowStore: true,
			activeTab: 0,

			/*
			 * when we are actually accepting a proposal then we need to pass the proposed time data
			 * to appointment dialog so it can set that data after record is opened and all the data is loaded
			 * in the record
			 */
			newAppointmentProps: {
				// Apply the new time and duration
				'startdate': records.get('proposed_start_date'),
				'duedate': records.get('proposed_end_date'),
				'commonstart': records.get('proposed_start_date'),
				'commonend': records.get('proposed_end_date'),
				'duration': records.get('proposed_duration'),
				// Reset the counter_proposal property to prevent
				// the "Proposal grid" from appearing inside the dialog.
				'counter_proposal': false
			}
		});

		Grommunio.core.data.UIFactory.openCreateRecord(appointmentRecord, config);
	},

	/**
	 * Opens a {@link Grommunio.calendar.dialogs.AppointmentContentPanel AppointmentContentPanel} which
	 * will be opened in scheduling tab and will show all all proposed time in proposed time grid.
	 *
	 * @param {Grommunio.core.data.IPMRecord} records The record, or records to which will be responded.
	 * @param {Object} config (optional) Configuration object used to create the ContentPanels
	 */
	openAppointmentContentToViewAllProposals: function(records, config)
	{
		if (Array.isArray(records)) {
			records = records[0];
		}

		var appointmentRecord = records.convertToAppointmentRecord();

		if(!Ext.isDefined(appointmentRecord)) {
			// @FIXME what if delegate doesn't have shared store open then we should give him a different message
			container.getNotifier().notify('error.proposal', _('Error'), _('Could not view proposal as this meeting is not available in calendar; It may have been moved or deleted.'));
			return;
		}

		config = Ext.applyIf(config || {}, {
			useShadowStore: true,
			activeTab: 1
		});
		Grommunio.core.data.UIFactory.openCreateRecord(appointmentRecord, config);
	},

	/**
	 * Opens a {@link Grommunio.calendar.dialogs.ProposeNewTimeContentPanel ProposeNewTimeContentPanel} for
	 * proposing new time for Meeting Request.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record The record, for which propose new time content panel
	 * is going to open.
	 * @param {Object} config (optional) Configuration object used to create the ContentPanel
	 */
	openProposeNewTimeContent: function(record, config)
	{

		config = Ext.applyIf(config || {}, {
			autoSave: false,
			modal: true
		});
		var componentType = Grommunio.core.data.SharedComponentType['calendar.dialogs.proposenewtimecontentpanel'];
		Grommunio.core.data.UIFactory.openLayerComponent(componentType, record, config);
	},

	/**
	 * Opens a {@link Grommunio.addressbook.dialogs.ABMultiUserSelectionContentPanel ABMultiUserSelectionContentPanel}
	 * for configuring the categories of the given {@link Grommunio.core.data.IPMRecord records}.
	 *
	 * @param {Grommunio.core.data.IPMRecord} records The record, or records for which the categories
	 * must be configured
	 * @param {Object} config (optional) Configuration object used to create the ContentPanel
	 */
	openRecipientSelectionContent: function(records, config)
	{
		if (Array.isArray(records) && !Ext.isEmpty(records)) {
			records = records[0];
		}

		// Create a copy of the record, we don't want the changes
		// to be activated until the user presses the Ok button.
		var copy = records.copy();
		var store = copy.getSubStore('recipients');

		Grommunio.common.Actions.openABUserMultiSelectionContent({
			callback: function() {
				records.applyData(copy);
			},
			convert: function(user, field) {
				// Rooms/equipment must always be treated as resources (MAPI_BCC),
				// regardless of which field (Required/Optional/Resource) they were
				// added through, so that server-side auto-accept works correctly.
				// display_type_ex can carry additional flag bits (e.g.
				// DTE_FLAG_ACL_CAPABLE) alongside the base type, so the flags must
				// be stripped via DTE_LOCAL() before comparing against DT_ROOM/DT_EQUIPMENT.
				var localDisplayTypeEx = Grommunio.core.mapi.DisplayTypeEx.DTE_LOCAL(user.get('display_type_ex'));
				var isResource = localDisplayTypeEx === Grommunio.core.mapi.DisplayTypeEx.DT_ROOM ||
				                  localDisplayTypeEx === Grommunio.core.mapi.DisplayTypeEx.DT_EQUIPMENT;
				var recipientType = isResource
					? Grommunio.core.mapi.RecipientType.MAPI_BCC
					: (field ? field.defaultRecipientType : config.defaultRecipientType);
				return user.convertToRecipient(recipientType);
			},
			store: store,
			selectionCfg: [{
				xtype: 'grommunio.recipientfield',
				fieldLabel: Grommunio.util.Translations.Label(_('Required')),
				height: 50,
				boxStore: store,
				filterRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO,
				defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO,
				flex: 1
			},{
				xtype: 'grommunio.recipientfield',
				fieldLabel: Grommunio.util.Translations.Label(_('Optional')),
				height: 50,
				boxStore: store,
				filterRecipientType: Grommunio.core.mapi.RecipientType.MAPI_CC,
				defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_CC,
				flex: 1
			},{
				xtype: 'grommunio.recipientfield',
				fieldLabel: Grommunio.util.Translations.Label(_('Resource')),
				height: 50,
				boxStore: store,
				filterRecipientType: Grommunio.core.mapi.RecipientType.MAPI_BCC,
				defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_BCC,
				flex: 1
			}]
		});
	},

	/**
	 * Opens the calendar options dialog for the given record.
	 *
	 * @param {Grommunio.core.data.IPMRecord|Grommunio.core.data.IPMRecord[]} records
	 * The record(s) for which the options are requested.
	 * @param {Object} config (optional) Configuration object used to create the Content Panel.
	 */
	openOptionsContent: function(records, config)
	{
		if (Array.isArray(records)) {
			records = records[0];
		}

		if (!records) {
			return;
		}

		config = Ext.applyIf(config || {}, {
			modal: true
		});

		var componentType = Grommunio.core.data.SharedComponentType['calendar.dialog.options'];
		Grommunio.core.data.UIFactory.openLayerComponent(componentType, records, config);
	},

	/**
	 * Opens a {@link Grommunio.calendar.dialogs.SendMeetingRequestConfirmationContentPanel}
	 * @param {Ext.data.Record} record The record, or records, for which the categories must be configured
	 * @param {Object} config (optional) Configuration object used to create the ContentPanel
	 */
	openSendConfirmationContent: function(record, config)
	{
		config = Ext.applyIf(config || {}, {
			record: record,
			modal: true
		});
		var componentType = Grommunio.core.data.SharedComponentType['calendar.dialogs.sendmeetingrequestconfirmation'];
		Grommunio.core.data.UIFactory.openLayerComponent(componentType, record, config);
	},

	/**
	 * Opens a {@link Grommunio.calendar.dialogs.SendMeetingRequestCancellationContentPanel}
	 * @param {Ext.data.Record} record
	 * @param {Object} config (optional) Configuration object used to create the ContentPanel
	 */
	openSendCancellationContent: function(record, config)
	{
		config = Ext.applyIf(config || {}, {
			record: record,
			modal: true
		});
		var componentType = Grommunio.core.data.SharedComponentType['calendar.dialogs.sendmeetingrequestcancellation'];
		Grommunio.core.data.UIFactory.openLayerComponent(componentType, record, config);
	},

	/**
	 * Function opens default calendar folder in the {@link Grommunio.calendar.CalendarContext CalendarContext}.
	 * it will also load day view containing the {@link Grommunio.core.data.IPMRecord IPMRecord}.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record A Meeting Request record
	 * which should be shown in calendar in day view.
	 * @param {Object} config (optional) Configuration object used to create the ContentPanel
	 */
	showMeetingInCalendar: function(record, config)
	{
		var mapiStoreRecord, mapiFolderRecord;

		// Get correspondent appointment's store from the record.
		var mapiStoreId = record.get('appointment_store_entryid');
		if(mapiStoreId) {
			mapiStoreRecord = container.getHierarchyStore().getById(mapiStoreId);
		}

		if(!mapiStoreRecord) {
			/*
			 * If we don't have correspondent appointment's store then get user id from one of this
			 * 1) received_representing_entryid, meeting request receiver's id for delegate
			 * 2) received_by_entryid, meeting request receiver's id
			 * 3) sent_representing_entryid, if it is in sent items, then delegator's id,
			 *    where delegator is organizer
			 * 4) sender_entryid, if it is in sent items, then organizer's id
			 * and then open correspondent user's store.
			 */
			var ownerEntryId = record.get('received_representing_entryid') || record.get('received_by_entryid') || record.get('sent_representing_entryid') || record.get('sender_entryid');
			mapiStoreRecord = container.getHierarchyStore().getStoreByOwnerEntryId(ownerEntryId);
			if(!Ext.isDefined(mapiStoreRecord)) {
				container.getNotifier().notify('error', _('Error'), _('Could not open store.'));
				return;
			}
		}

		// Get correspondent appointment's calendar folder from the record.
		var mapiFolderId = record.get('appointment_parent_entryid');
		if(mapiFolderId) {
			mapiFolderRecord = mapiStoreRecord.getFolder(mapiFolderId);
		}

		// If we can't find appointment's calendar folder then
		// get the default calendar folder of the store.
		if(!mapiFolderRecord) {
			mapiFolderRecord = mapiStoreRecord.getDefaultFolder('calendar');
			if(!Ext.isDefined(mapiFolderRecord)) {
				container.getNotifier().notify('error', _('Error'), _('Could not open default calendar folder.'));
				return;
			}
		}

		// Obtain the context & contextModel
		var context = container.getContextByFolder(mapiFolderRecord);
		var model = context.getModel();

		// Load the folder if it is not
		var foldersToLoad = model.getFolders();
		var folderEntryid = mapiFolderRecord.get('entryid');
		var folderIndex = foldersToLoad.indexOf(mapiFolderRecord);
		if (folderIndex === -1) {
			foldersToLoad.push(mapiFolderRecord);
		}

		if (model.default_merge_state && folderIndex !== -1) {
			// Check if folder is already there in one of the groups, find it.
			for (var key in model.groupings) {
				var groupFolders = model.groupings[key].folders;
				if(groupFolders.indexOf(folderEntryid) > -1) {
					// Respective group found, Make it active
					model.active_group = key;
					model.groupings[key].active = folderEntryid;
				}
			}
		} else {
			// Create a new group, add it to groupings as an active one
			model.active_group = Ext.id(null, 'group-');
			model.groupings[model.active_group] = { folders: [ folderEntryid ], active: folderEntryid };
		}

		// Enable the context, but keep it suspended to prevent loading data
		container.switchContext(context, foldersToLoad, true);

		// If the view or viewmode is list, change it to blocks and day
		if (context.getCurrentView() == Grommunio.calendar.data.Views.LIST || context.getCurrentViewMode() == Grommunio.calendar.data.ViewModes.LIST) {
			context.switchView(Grommunio.calendar.data.Views.BLOCKS, Grommunio.calendar.data.ViewModes.DAYS);
		}

		// Define which date range to load
		var appointmentDate = record.get('appointment_startdate') || record.get('appointment_basedate');

		// If the current data mode is all (list) change to day so the appointment will be visible
		if (model.getCurrentDataMode() == Grommunio.calendar.data.DataModes.ALL) {
			model.setDataMode(Grommunio.calendar.data.DataModes.DAY);
		}
		model.setDate(appointmentDate);

		// Select the appointment
		model.setSelectedRecords([record.convertToAppointmentRecord()]);

		// We are done initializing the context & model.
		// Time to start loading
		model.resumeLoading();
	},

	/**
	 * Function which show the {@link Grommunio.common.dialogs.MessageBox.select selectMessageBox} dialog
	 * if selected record is recurring items and based on selected option record is converted to either
	 * {@link Grommunio.calendar.AppointmentRecord.convertToSeriesRecord seriesRecord} or
	 * {@link Grommunio.calendar.AppointmentRecord.convertToOccurrenceRecord OccurrenceRecord}. Also it will open
	 * the record if it is not.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record A selected calendar item in calendar view.
	 * @param {Object} config Configuration object which contains {@link Ext.Component component}
	 * on which key event is fired and scope of the {@link Grommunio.calendar.KeyMapping KeyMapping} object.
	 */
	copyRecurringItemContent: function(record, config)
	{
		Grommunio.common.Actions.copyRecurringSelectionContent(record, function (button, radio) {
			// Action cancelled.
			if (button === 'cancel') {
				return;
			}

			var clipBoardRecord = '';
			var forceOpen = false;
			// Convert the record to the requested type
			if (radio.id === 'recurrence_series') {
				clipBoardRecord = record.convertToSeriesRecord();
				// If clipboard record is occurrence then it doesn't have recurrence props.
				// So need to open it first.
				forceOpen = !record.get("recurring");
			} else {
				clipBoardRecord = record.convertToOccurrenceRecord();
			}

			// Open record if record is not opened. we need to open record
			// because we requires "body", "recurrence_*" property information to
			// create proper normal/recurring record with proper recurring pattern .
			if (!record.isOpened() || forceOpen) {
				this.openRecord(config.component, clipBoardRecord);
			} else {
				config.component.doPaste(clipBoardRecord);
			}

		}, config.scope);
	},

	/**
	 * Converts record to an appointment and calls {@link Grommunio.core.data.UIFactory.openCreateRecord}
	 * to open the newly created appointment as editable record. The original record isn't removed.
	 *
	 * @param {Grommunio.core.data.IPMRecord} records The record which will be converted to an appointment
	 * @param {Grommunio.calendar.CalendarContextModel} model Used to create a new appointment record
	 */
	createAppointmentFromMail: function(records, model)
	{
		var record;

		if (Array.isArray(records) && !Ext.isEmpty(records)) {
			record = records[0];
		} else {
			return;
		}

		if (record.isOpened()) {
			this.openHandler(record.getStore(), record, model);
		} else {
			// If record is not opened, then we need to reopen it to get the body. (For example when the selected records store reloads)
			record.getStore().on('open', this.openHandler.createDelegate(this, [model], 2), this, {single: true});
			record.open();
		}
	},

	/**
	 * @param {Grommunio.core.data.IPMRecord} record The record to check
	 * @return {Boolean} True if the record is a mail which can be answered with a meeting request.
	 */
	canReplyWithMeeting: function(record)
	{
		return record.isMessageClass('IPM.Note') && !record.isUnsent() && !record.isSubMessage();
	},

	/**
	 * Opens a new meeting request in the default calendar which invites the sender and
	 * the recipients of a mail.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record The mail to answer
	 */
	replyWithMeeting: function(record)
	{
		var store = record.getStore();
		var openOptions = {forceLoad: true};
		var onOpen, onFail;
		var stopWaiting = function() {
			store.un('open', onOpen, this);
			store.un('exception', onFail, this);
			store.un('beforeload', stopWaiting, this);
		};
		onOpen = function(store, opened) {
			if (opened === record) {
				stopWaiting.call(this);
				this.openHandler(store, record, undefined, true);
			}
		};
		// the store reports every failed request, only the open sent here ends the waiting
		onFail = function(proxy, type, action, options) {
			if (options === openOptions) {
				stopWaiting.call(this);
			}
		};

		if (record.isOpened() && !record.isBodyMissing()) {
			this.openHandler(store, record, undefined, true);
		} else {
			store.on('open', onOpen, this);
			store.on('exception', onFail, this);
			// a load of the store cancels the open
			store.on('beforeload', stopWaiting, this);
			record.open(openOptions);
		}
	},

	/**
	 * Adds the sender and the To recipients of a mail as required attendees and its Cc
	 * recipients as optional attendees of a meeting.
	 *
	 * @param {Grommunio.calendar.AppointmentRecord} meeting The meeting to add the attendees to
	 * @param {Grommunio.core.data.IPMRecord} mail The mail to take the attendees from
	 * @private
	 */
	addAttendeesFromMail: function(meeting, mail)
	{
		var mailModel = container.getContextByName('mail').getModel();
		var store = meeting.getRecipientStore();
		var user = container.getUser();
		var entryids = [ user.getEntryId() ];
		var addresses = [ (user.getSMTPAddress() || '').toLowerCase() ];

		var add = function(recipient, required) {
			var entryid = recipient.get('entryid');
			var address = (recipient.get('smtp_address') || '').toLowerCase();
			var known = (address && addresses.indexOf(address) >= 0) || (entryid && entryids.some(function(id) {
				return Grommunio.core.EntryId.compareABEntryIds(id, entryid);
			}));

			if (!known) {
				entryids.push(entryid);
				addresses.push(address);
				mailModel.addRecipientToStore(store, recipient, required);
			}
		};

		mail.getSubStore('reply-to').each(function(recipient) {
			add(recipient, true);
		});
		mail.getRecipientStore().each(function(recipient) {
			if (recipient.get('recipient_type') !== Grommunio.core.mapi.RecipientType.MAPI_BCC) {
				add(recipient, false);
			}
		});
	},

	/**
	 * Handler for {@link Grommunio.core.data.IPMStore store} open event. Converts the opened record
	 * to an appointment and opens it as editable record.
	 *
	 * @param {Grommunio.core.data.IPMStore} store The store of the record.
	 * @param {Grommunio.core.data.IPMRecord} record The record which will be converted to an appointment
	 * @param {Grommunio.calendar.CalendarContextModel} model Used to create a new appointment record
	 * @param {Boolean} meeting (optional) True to create a meeting request, see {@link #replyWithMeeting}
	 */
	openHandler: function(store, record, model, meeting)
	{
		var folder = meeting === true ? container.getHierarchyStore().getDefaultFolder('calendar') : model.getDefaultFolder();
		var newAppointmentRecord = record.convertToAppointment(folder);
		// Ensure organizer/sender fields are initialized for the new appointment.
		Grommunio.core.data.MessageRecordPhantomHandler(newAppointmentRecord);
		// Treat the new record as opened so substores exist for scheduling/recipients.
		newAppointmentRecord.afterOpen();
		// Ensure we have a valid start/due date; if not, round up to the next slot.
		if (!Ext.isDate(newAppointmentRecord.get('startdate')) || !Ext.isDate(newAppointmentRecord.get('duedate'))) {
			var settingsModel = container.getSettingsModel();
			var zoomLevel = settingsModel.get('grommunio/v1/contexts/calendar/default_zoom_level');
			var defaultPeriod = settingsModel.get('grommunio/v1/contexts/calendar/default_appointment_period');

			var startDate = new Date().ceil(Date.MINUTE, zoomLevel);
			var dueDate = startDate.add(Date.MINUTE, defaultPeriod);

			newAppointmentRecord.beginEdit();
			newAppointmentRecord.set('startdate', startDate, true);
			newAppointmentRecord.set('duedate', dueDate, true);
			newAppointmentRecord.set('commonstart', startDate);
			newAppointmentRecord.set('commonend', dueDate);
			newAppointmentRecord.set('duration', defaultPeriod);
			newAppointmentRecord.set('alldayevent', false);
			newAppointmentRecord.endEdit();
		}
		if (meeting === true) {
			newAppointmentRecord.convertToMeeting();
			this.addAttendeesFromMail(newAppointmentRecord, record);
		}
		Grommunio.core.data.UIFactory.openCreateRecord(newAppointmentRecord);
	},

	/**
	 * Opens a calendar file attached to a message as a new appointment, filled
	 * in from the file. The server reads the file, nothing is saved until the
	 * user saves the dialog.
	 *
	 * @param {Grommunio.core.data.IPMAttachmentRecord} attachment the .ics attachment
	 */
	openICSAttachment: function(attachment)
	{
		var source = attachment.convertToIPMRecord('IPM.Appointment');
		if (!source) {
			return;
		}

		var shadowStore = container.getShadowStore();
		var done = function() {
			shadowStore.un('open', onOpen, this);
			shadowStore.un('exception', onException, this);
			shadowStore.remove(shadowStore.getById(source.id) || source, true);
		};
		var onOpen = function(store, record) {
			if (record.id === source.id) {
				done.call(this);
				Grommunio.core.data.UIFactory.openCreateRecord(this.createAppointmentFromICS(record));
			}
		};
		// The store reports the failure itself.
		var onException = function(proxy, type, action, options, response, args) {
			var records = [].concat(args && args.sendRecords);
			if (records.some(function(r) { return r && r.id === source.id; })) {
				done.call(this);
			}
		};

		shadowStore.on('open', onOpen, this);
		shadowStore.on('exception', onException, this);
		shadowStore.add(source);
		source.open();
	},

	/**
	 * Copies an appointment read from a calendar file into a new appointment
	 * in the default calendar.
	 *
	 * @param {Grommunio.calendar.AppointmentRecord} source the opened file
	 * @return {Grommunio.calendar.AppointmentRecord} the new appointment
	 * @private
	 */
	createAppointmentFromICS: function(source)
	{
		var folder = container.getHierarchyStore().getDefaultFolder('calendar');
		var data = Ext.apply({}, source.data);
		Ext.each(['entryid', 'attach_num', 'parent_entryid', 'store_entryid', 'hasattach'], function(key) {
			delete data[key];
		});
		data.parent_entryid = folder.get('entryid');
		data.store_entryid = folder.get('store_entryid');
		data.html_body = source.getBody(true);
		data.isHTML = true;

		var record = Grommunio.core.data.RecordFactory.createRecordObjectByMessageClass('IPM.Appointment', data);
		if (record.isMeetingReceived()) {
			// A new record takes the user as sender; an invitation keeps its own.
			record.beginEdit();
			Ext.iterate(data, function(key, value) {
				if (key.indexOf('sender_') === 0) {
					record.set(key, value);
				}
			});
			record.endEdit();
			// Someone else's invitation is filed from the file itself on the server.
			record.addMessageAction('source_ics', {
				store_entryid: source.get('store_entryid'),
				entryid: source.get('entryid'),
				attach_num: source.get('attach_num')
			});
		}
		if (record.get('recurring') && Ext.isEmpty(record.get('recurring_pattern'))) {
			record.set('recurring_pattern', record.generateRecurringPattern());
		}
		if (!record.isMeeting() || record.isMeetingOrganized()) {
			// The file's own events become the user's appointments.
			Grommunio.core.data.MessageRecordPhantomHandler(record);
		}
		record.afterOpen();

		var recipients = record.getRecipientStore();
		source.getRecipientStore().each(function(recipient) {
			var copy = recipient.copy(Ext.id());
			copy.phantom = true;
			recipients.add(copy);
		});

		return record;
	}
};
