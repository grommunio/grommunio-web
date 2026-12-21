/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.calendar.dialogs');

/**
 * @class Grommunio.calendar.dialogs.AppointmentTab
 * @extends Ext.form.FormPanel
 * @xtype grommunio.appointmenttab
 *
 * Main tab in the {@link Grommunio.calendar.dialogs.AppointmentPanel}
 * that is used to create Appointments and Meeting Requests.
 */
Grommunio.calendar.dialogs.AppointmentTab = Ext.extend(Ext.form.FormPanel, {
	/**
	 * @cfg {String} trackingInfoString string which must be displayed in the dialog
	 * if any attendee has responded to the meeting request in {@link Grommunio.core.data.IPMRecord record}
	 */
	trackingInfoString: pgettext('calendar.dialog', '{0} attendees accepted, {1} tentatively accepted, {2} declined.'),

	/**
	 * @cfg {String} proposedTimeInfoString string which must be displayed in the dialog
	 * if there is any counter proposal for change in meeting time set in {@link Grommunio.core.data.IPMRecord record}
	 */
	proposedTimeInfoString: pgettext('calendar.dialog', '{0} attendees proposed a new time for this meeting. Click the Scheduling tab for details.'),

	/**
	 * @cfg {String} proposeNewTimeInfoString string which must be displayed in the dialog
	 * if there is any counter proposal for change in meeting time set in {@link Grommunio.core.data.IPMRecord record}
	 */
	proposeNewTimeInfoString: pgettext('calendar.dialog', 'You proposed a new time for this meeting on {0}'),

	/**
	 * @cfg {String} proposeNewTimeDelegateInfoString string which must be displayed in the dialog
	 * if there is any counter proposal for change in meeting time set in {@link Grommunio.core.data.IPMRecord record}
	 * and meeting is proposed by delegate
	 */
	proposeNewTimeDelegateInfoString: pgettext('calendar.dialog', '{0} proposed a new time for this meeting on {1}'),

	/**
	 * @cfg {String} acceptedInfoString string which must be displayed in the dialog
	 * if meeting accepted time set in {@link Grommunio.core.data.IPMRecord record}
	 */
	acceptedInfoString: pgettext('calendar.dialog', 'Accepted on {0}'),

	/**
	 * @cfg {String} acceptedDelegateInfoString string which must be displayed in the dialog
	 * if meeting accepted time set in {@link Grommunio.core.data.IPMRecord record}
	 * and meeting is accepted by delegate
	 */
	acceptedDelegateInfoString: pgettext('calendar.dialog', 'Accepted by {0} on {1}'),

	/**
	 * @cfg {String} tentativeInfoString string which must be displayed in the dialog
	 * if meeting tentatively accepted time set in {@link Grommunio.core.data.IPMRecord record}
	 */
	tentativeInfoString: pgettext('calendar.dialog', 'Tentatively Accepted on {0}'),

	/**
	 * @cfg {String} tentativeDelegateInfoString string which must be displayed in the dialog
	 * if meeting tentatively accepted time set in {@link Grommunio.core.data.IPMRecord record}
	 * and meeting is accepted by delegate
	 */
	tentativeDelegateInfoString: pgettext('calendar.dialog', 'Tentatively Accepted by {0} on {1}'),

	/**
	 * @cfg {String} elapsedTimeInfoString string which must be displayed in the dialog
	 * if meeting time set in {@link Grommunio.core.data.IPMRecord record} is already elapsed.
	 */
	elapsedTimeInfoString: pgettext('calendar.dialog', 'This appointment occurs in the past.'),

	/**
	 * @cfg {String} responseRequiredString string which must be displayed in the dialog
	 * if meeting accepted time set in {@link Grommunio.core.data.IPMRecord record} is empty.
	 * which means that, meeting request is not responded yet
	 */
	responseRequiredString: pgettext('calendar.dialog', 'Please respond.'),

	/**
	 * @cfg {String} noResponseReceivedString string which must be displayed in the dialog
	 * if no recipient has responded to meeting request
	 */
	noResponseReceivedString: pgettext('calendar.dialog', 'No responses have been received for this meeting.'),

	/**
	 * @cfg {String} meetingCanceledString string which must be displayed in the dialog
	 * if meeting has been canceled.
	 */
	meetingCanceledString: pgettext('calendar.dialog', 'Meeting has been canceled.'),

	/**
	 * @cfg {String} meetingUnsentString string which must be displayed in the dialog
	 * if meeting has not yet been sent.
	 */
	meetingUnsentString: pgettext('calendar.dialog', 'Invitations have not been sent for this meeting.'),

	/**
	 * @cfg {String} meetingOverwrittenString string which must be displayed in the dialog
	 * to inform the user his changes will be overwritten when the meeting organizer updates
	 * the meeting.
	 */
	meetingOverwrittenString: pgettext('calendar.dialog', 'Please note that any changes you make will be overwritten when this meeting request is updated by the organizer'),

	/**
	 * Property which is set to true when user changes location manually, If user has
	 * changed/set location manually. {@link updateLocation} function will use this
	 * property to check whether has changed location or not, if this property is false
	 * then it will change location generated using recipients without any confirmation.
	 * @property
	 * @type Boolean
	 * @private
	 */
	hasUserSetLocation: false,

	/**
	 * True when the user has expanded the {@link #extraInfoPanel} to show all
	 * notices. When multiple notices are present only the first one is shown
	 * (collapsed) by default to keep the form header compact.
	 * @property
	 * @type Boolean
	 * @private
	 */
	extraInfoExpanded: false,

	/**
	 * @cfg {Number} minBodyHeight The minimum height in pixels of the body
	 * editor panel. When the dialog gets smaller than the form needs, the
	 * editor stops shrinking at this height and the tab body becomes
	 * scrollable instead.
	 */
	minBodyHeight: 180,

	/**
	 * @constructor
	 * @param {Object} config
	 */
	constructor: function(config)
	{
		config = config || {};

		config.plugins = Ext.value(config.plugins, []);
		config.plugins.push('grommunio.recordcomponentupdaterplugin');

		Ext.applyIf(config, {
			xtype: 'grommunio.appointmenttab',
			cls: 'k-appointmentcreatetab',
			layout: {
				type: 'vbox',
				align: 'stretch'
			},
			border: false,
			labelPad: 0,
			items: [
				this.createExtraInfoPanel(),
				this.createMeetingOrganizerPanel(),
				this.createRecipientPanel(),
				this.createSubjectPanel(),
				this.createLocationPanel(),
				this.createDateTimePanel(),
				this.createAttachmentsPanel(),
				this.createBodyPanel()
			]
		});

		Grommunio.calendar.dialogs.AppointmentTab.superclass.constructor.call(this, config);
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the information about response from attendees
	 * and some extra information regarding meeting item.
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createExtraInfoPanel: function()
	{
		return {
			xtype: 'container',
			cls: 'grommunio-calendar-appointment-extrainfo',
			ref: 'extraInfoPanel',
			autoHeight: true,
			hidden: true
		};
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the information about meeting organizer
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createMeetingOrganizerPanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-organizer-panel',
			ref: 'meetingOrganizerPanel',
			layout: 'form',
			labelWidth: 125,
			labelAlign: 'left',
			autoHeight: true,
			border: false,
			items: [{
				xtype: 'displayfield',
				ref: '../meetingOrganizerField',
				fieldLabel: _('Organizer'),
				htmlEncode: true
			}],
			hidden: true
		};
	},

	/**
	 * Create the {@link Grommunio.common.ui.RecipientField RecipientField}
	 * where the recipients for the Meeting requests can be selected
	 * @return {Object} Configuration object for the panel containing the composite field
	 * @private
	 */
	createRecipientPanel: function()
	{
		return {
			xtype: 'grommunio.resizablecompositefield',
			cls: 'k-field-to',
			ref: 'recipientPanel',
			anchor: '99%',
			autoHeight: false,
			items: [{
				xtype: 'button',
				ref: '../toButton',
				autoHeight: true,
				text: Grommunio.util.Translations.Label(_('To')),
				handler: this.showRecipientContent,
				scope: this
			},{
				xtype: 'grommunio.recipientfield',
				ref: '../recipientField',
				fieldLabel: _('To'),
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				flex: 1
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the form element
	 * to set the subject
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createSubjectPanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-subject-panel',
			layout: 'form',
			labelWidth: 125,
			labelAlign: 'left',
			autoHeight: true,
			border: false,
			items: [{
				xtype: 'textfield',
				name: 'subject',
				fieldLabel: _('Subject'),
				anchor: '99%',
				listeners: {
					change: this.onFieldChange,
					scope: this
				}
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the form element
	 * to set the location. Next to the field an anchor is shown which opens
	 * the URL when the location contains one.
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createLocationPanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-location-panel',
			layout: 'form',
			labelWidth: 125,
			labelAlign: 'left',
			autoHeight: true,
			border: false,
			items: [{
				xtype: 'grommunio.compositefield',
				fieldLabel: _('Location'),
				anchor: '99%',
				autoHeight: true,
				items: [{
					xtype: 'textfield',
					name: 'location',
					ref: '../../locationField',
					flex: 1,
					enableKeyEvents: true,
					listeners: {
						change: this.onLocationFieldChange,
						keypress: this.onLocationKeyPress,
						keyup: this.updateLocationOpenLink,
						scope: this
					}
				},{
					// A real anchor (not a button) so browser-native link
					// behavior works, and it stays usable when the field
					// itself is disabled for read-only records.
					xtype: 'box',
					ref: '../../locationOpenLink',
					autoEl: {
						tag: 'a',
						target: '_blank',
						rel: 'noopener noreferrer',
						cls: 'k-location-open'
					},
					width: 24,
					height: 24,
					hidden: true
				}]
			}]
		};
	},

	/**
	 * Event handler which is fired when the location field has been changed.
	 * Updates the {@link Grommunio.core.data.IPMRecord record} like
	 * {@link #onFieldChange} and refreshes the open-URL anchor.
	 * @param {Ext.form.Field} field The field which has changed
	 * @param {Mixed} newValue The new value for the field
	 * @param {Mixed} oldValue The original value for the field
	 * @private
	 */
	onLocationFieldChange: function(field, newValue, oldValue)
	{
		this.onFieldChange(field, newValue, oldValue);
		this.updateLocationOpenLink();
	},

	/**
	 * Show the {@link #locationOpenLink} anchor pointing at the first
	 * http(s) URL in the location field, or hide it when there is none.
	 * @private
	 */
	updateLocationOpenLink: function()
	{
		var link = this.locationOpenLink;
		if (!link || !link.rendered || !this.locationField) {
			return;
		}

		var match = /(https?:\/\/[^\s"'<>]+)/i.exec(this.locationField.getValue() || '');
		var url = match ? match[1].replace(/[.,;:)\]]+$/, '') : null;

		if (url) {
			// The tooltip shows the target, so no translated label is needed.
			link.el.set({ href: url, title: url, 'aria-label': url });
		}

		if (link.isVisible() !== !!url) {
			link.setVisible(!!url);
			link.ownerCt.doLayout();
		}
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the following elements
	 * in a table layout: the date panel, recurrence panel, and the options
	 * panel with busy status, reminder and target calendar.
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createDateTimePanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-datetime-panel',
			border: false,
			autoHeight: true,
			items: [
				this.createDatePanel(),
				this.createRecurrencePanel(),
				this.createOptionsPanel()
			]
		};
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the busy status, reminder
	 * and target calendar ("Create in") selections on a single row to keep
	 * the form header compact. The table layout lets the labels size to their
	 * translated text.
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createOptionsPanel: function()
	{
		var busyStore = {
			xtype: 'jsonstore',
			fields: ['name', 'value'],
			data: Grommunio.calendar.data.BusyStatus
		};

		var reminderStore = {
			xtype: 'jsonstore',
			fields: ['name', 'value'],
			data: Grommunio.calendar.data.ReminderPeriods
		};

		var busyComboId = Ext.id();
		var reminderCheckId = Ext.id();

		return {
			xtype: 'panel',
			cls: 'k-appointment-options-panel',
			layout: {
				type: 'table',
				columns: 6
			},
			autoHeight: true,
			border: false,
			items: [{
				xtype: 'label',
				text: Grommunio.util.Translations.Label(_('Show as')),
				forId: busyComboId,
				cls: 'k-options-label k-options-label-first'
			},{
				xtype: 'combo',
				id: busyComboId,
				ref: '../../comboBusyStatus',
				name: 'busystatus',
				width: 130,
				store: busyStore,
				mode: 'local',
				triggerAction: 'all',
				displayField: 'name',
				valueField: 'value',
				lazyInit: false,
				forceSelection: true,
				editable: false,
				listeners: {
					select: this.onFieldSelect,
					scope: this
				}
			},{
				xtype: 'label',
				text: Grommunio.util.Translations.Label(_('Reminder')),
				forId: reminderCheckId,
				cls: 'k-options-label k-options-label-gap'
			},{
				xtype: 'checkbox',
				id: reminderCheckId,
				name: 'reminder',
				handler: this.onToggleReminder,
				scope: this
			},{
				xtype: 'combo',
				ref: '../../comboReminder',
				name: 'reminder_minutes',
				width: 140,
				store: reminderStore,
				mode: 'local',
				triggerAction: 'all',
				displayField: 'name',
				valueField: 'value',
				lazyInit: false,
				forceSelection: true,
				editable: false,
				listeners: {
					select: this.onFieldSelect,
					afterrender: function(combo) {
						combo.el.set({ 'aria-label': _('Reminder') });
					},
					scope: this
				}
			},
				this.createinPanel()
			]
		};
	},

	/**
	 * Paints the calendar colour of the selected folder into the "Create in"
	 * combo, which has no icon of its own when collapsed.
	 * @param {String} colour The calendar colour
	 * @private
	 */
	setCreateInIcon : function(colour)
	{
		this.comboCreateIn.el.setStyle('background-image',
			'url(\'' + Grommunio.calendar.ui.IconCache.getCalendarSvgIcon(colour) + '\')');
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the form element
	 * to set the calendar in which the appointment or meeting-request will be
	 * created. It is placed as the last cell of the
	 * {@link #createOptionsPanel options panel}.
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createinPanel: function()
	{
		//config options necessary to create store which feeds the data to create-in-combo.
		const createInStore = {
			xtype: 'jsonstore',
			fields: ['entryid', 'store_entryid', 'displayString', 'iconColor', 'sortOrder'],
			data: this.getSortedCreateInData(),
			sortInfo: {
				field: 'sortOrder',
				direction: 'ASC' // or 'DESC' (case sensitive for local sorting)
			}
		};

		const tplString = '<tpl for=".">' +
			'<div class="x-combo-list-item">' +
				'{[Grommunio.calendar.ui.IconCache.getCalendarSvgStructure(values.iconColor)]}' +
				'{displayString}' +
			'</div>' +
		'</tpl>';

		const createInComboId = Ext.id();

		return {
			xtype: 'panel',
			ref: '../../createInPanel',
			layout: {
				type: 'table',
				columns: 2
			},
			autoHeight: true,
			border: false,
			items: [{
				xtype: 'label',
				text: Grommunio.util.Translations.Label(_('Create in')),
				forId: createInComboId,
				cls: 'k-options-label k-options-label-gap'
			},{
				xtype: 'combo',
				id: createInComboId,
				tpl: tplString,
				ref: '../../../comboCreateIn',
				store: createInStore,
				cls: 'k-createin-combo',
				listClass: 'k-createin-combo-list-svg',
				width: 240,
				minListWidth: 300,
				mode: 'local',
				triggerAction: 'all',
				displayField: 'displayString',
				valueField: 'entryid',
				lazyInit: false,
				forceSelection: true,
				editable: false,
				listeners: {
					select: this.onCreateInSelect,
					beforeexpand: this.onCreateInBeforeExpand,
					collapse: this.setCursorPosition,
					expand: this.setCursorPosition,
					scope: this
				}
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} containing the
	 * {@link Grommunio.common.ui.DateTimePeriodField DateTimePeriodField}.
	 * @return {Object} Configuration object for the panel with time selection fields
	 * @private
	 */
	createDatePanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-date-panel',
			layout: {
				type: 'table',
				columns: 2
			},
			ref: '../datePanel',
			autoHeight: true,
			autoWidth: true,
			border: false,
			items: [{
				xtype: 'grommunio.datetimeperiodfield',
				ref: '../../datetimePeriod',
				defaultValue: this.generateDefaultDate(),
				defaultPeriod: container.getSettingsModel().get('grommunio/v1/contexts/calendar/default_appointment_period'),
				defaultPeriodType: Date.MINUTE,
				timeIncrement: container.getSettingsModel().get('grommunio/v1/contexts/calendar/default_zoom_level'),
				width: 660,
				allowEqualValue: true,
				layout: 'hbox',
				listeners: {
					change: this.onDateRangeFieldChange,
					scope: this
				},
				startFieldConfig: {
					fieldLabel: _('Time'),
					labelWidth: 125,
					cls: 'from-field',
					// The label sits in the shared first column, so this half
					// needs the extra width to keep both date fields equal.
					flex: 0.55,
					timeFieldConfig: {
						width: 95
					}
				},
				endFieldConfig: {
					fieldLabel: _('until'),
					labelWidth: 60,
					cls: 'to-field',
					flex: 0.45,
					timeFieldConfig: {
						width: 95
					}
				}
			},{
				xtype: 'panel',
				border: false,
				items: [{
					xtype: 'checkbox',
					name: 'alldayevent',
					boxLabel: _('All Day Event'),
					handler: this.onToggleAllDay,
					scope: this
				}]
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} containing the form fields
	 * for displaying the recurrence information.
	 * @return {Object} Configuration object for the panel with recurrence fields
	 * @private
	 */
	createRecurrencePanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-recurrence-panel',
			ref: '../recurrencePanel',
			layout: 'form',
			labelWidth: 125,
			autoHeight: true,
			border: false,
			items: [{
				xtype: 'displayfield',
				ref: '../../recurrencePatternField',
				fieldLabel: _('Recurrence'),
				htmlEncode: true
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} which contains all attachment selection fields
	 * @return {Object} configuration object for the panel containing the attachment fields
	 * @private
	 */
	createAttachmentsPanel: function()
	{
		return {
			xtype: 'grommunio.resizablecompositefield',
			hideLabel: true,
			anchor: '99%',
			cls: 'k-field-attachments',
			autoHeight: true,
			items: [{
				// FIXME: Remove after WA-4880 is implemented
				xtype: 'button',
				ref: '../occurrenceAttachmentsButton',
				text: Grommunio.util.Translations.Label(_('Attachments')),
				width: 100,
				handler: function() {
					Ext.MessageBox.show({
						title: _('Warning'),
						msg: _('Attachments cannot be modified for a single occurrence'),
						buttons: Ext.Msg.OK,
						cls: Ext.MessageBox.WARNING_CLS
					});
				}
			},{
				xtype: 'grommunio.attachmentbutton',
				ref: '../normalAttachmentsButton', // FIXME: Remove after WA-4880 is implemented
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				text: Grommunio.util.Translations.Label(_('Attachments')),
				autoHeight: true,
				width: 100
			},{
				xtype: 'spacer',
				width: 5
			},{
				xtype: 'grommunio.attachmentfield',
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				ref: '../attachField',
				flex: 1,
				hideLabel: true
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} containing the
	 * {@link Grommunio.common.ui.htmleditor.HtmlEditor HtmlEditor} form field.
	 * @return {Object} Configuration object containing the HtmlEditor
	 * @private
	 */
	createBodyPanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-body-panel',
			layout: 'fit',
			border: false,
			flex: 1,
			// The vbox layout stops shrinking this panel at minHeight; the
			// surplus overflows the tab body which then becomes scrollable.
			minHeight: this.minBodyHeight,
			autoHeight: false,
			items: [{
				xtype: 'grommunio.editorfield',
				ref: '../editorField',
				hideLabel: true,
				flex: 1,
				useHtml: true,
				readonly: false,
				openTextLinks: true,
				listeners: {
					// Use the afterrender event to place the placeholder attribute
					afterrender: function(){
						this.editorField.getEditor().getEl().set({
							placeholder: _('Type your message here…')
						});
					},
					change: this.onBodyChange,
					scope: this
				}
			}]
		};
	},

	/**
	 * Generate the defaultValue start and end date for an appointment
	 * according to defaultPeriod and default Appointment timeslot.
	 * @return {Grommunio.core.DateRange} object which contains {@link Grommunio.core.DateRange DateRange} of an appointment.
	 */
	generateDefaultDate: function()
	{
		var settingsModel = container.getSettingsModel();
		var zoomLevel = settingsModel.get('grommunio/v1/contexts/calendar/default_zoom_level');
		var defaultPeriod = settingsModel.get('grommunio/v1/contexts/calendar/default_appointment_period');

		// The default should be the next (rounded up) default Appointment time slot.
		// e.g. When creating a new appointment on 11:55, with a defaultPeriod of 30 minutes,
		// will create an appointment starting on 12:00.
		var start = new Date().ceil(Date.MINUTE, zoomLevel);

		// The default should be the default appointment time after the start date.
		var end = start.add(Date.MINUTE, defaultPeriod);

		return new Grommunio.core.DateRange({ startDate: start, dueDate: end });
	},

	/**
	 * Event is fired when keypress event is fired on location field, ie. user changes location manually
	 * @param {HtmlElement} element The target of the event
	 * @param {Ext.EventObject} event The Ext.EventObject encapsulating the DOM event
	 */
	onLocationKeyPress: function(element, event)
	{
		this.hasUserSetLocation = true;
	},

	/**
	 * Enable/disable/hide/unhide all {@link Ext.Component Components} within the {@link Ext.Panel Panel}
	 * using the given {@link Grommunio.core.data.IPMRecord IPMRecord}.
	 * @param {Grommunio.core.data.IPMRecord} record The record to update the panel with
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 * @private
	 */
	updateUI: function(record, contentReset)
	{
		var layout = false;

		var settingsModel = container.getSettingsModel();

		if (contentReset === true || record.isModifiedSinceLastUpdate('meeting')) {
			switch (record.get('meeting')) {
				case Grommunio.core.mapi.MeetingStatus.NONMEETING:
				/* falls through */
				default:
					this.dialog.closeOnSave = true;
					this.dialog.closeOnSend = false;
					this.recipientPanel.setVisible(false);
					break;
				case Grommunio.core.mapi.MeetingStatus.MEETING:
					this.dialog.closeOnSave = false;
					this.dialog.closeOnSend = true;
					this.recipientPanel.setVisible(true);
					break;
				case Grommunio.core.mapi.MeetingStatus.MEETING_RECEIVED:
				case Grommunio.core.mapi.MeetingStatus.MEETING_CANCELED:
				case Grommunio.core.mapi.MeetingStatus.MEETING_RECEIVED_AND_CANCELED:
					// here we ensure that response status, is neither none nor organizer
					if(record.get('responsestatus') != Grommunio.core.mapi.ResponseStatus.RESPONSE_NONE || record.get('responsestatus') != Grommunio.core.mapi.ResponseStatus.RESPONSE_ORGANIZED) {
						this.meetingOrganizerPanel.setVisible(true);
						this.recipientPanel.setVisible(false);
					}
					break;
			}

			layout = true;
		}

		if (contentReset === true || record.isModifiedSinceLastUpdate('alldayevent')) {
			if (record.get('alldayevent')) {
				this.datetimePeriod.setEnabledTimeSelection(false);
				// For allday events, we only allow selections of entire days
				this.datetimePeriod.defaultPeriod = 1;
				this.datetimePeriod.defaultPeriodType = Date.DAY;
			} else {
				this.datetimePeriod.setEnabledTimeSelection(true);
				// For normal events, we have to configure the normal period options again
				this.datetimePeriod.defaultPeriod = settingsModel.get('grommunio/v1/contexts/calendar/default_appointment_period');
				this.datetimePeriod.defaultPeriodType = Date.MINUTE;
			}
		}

		if (contentReset === true || record.isModifiedSinceLastUpdate('reminder')) {
			if (record.get('reminder')) {
				this.comboReminder.enable();
			} else {
				this.comboReminder.disable();
			}
		}

		if (contentReset === true || record.isModifiedSinceLastUpdate('recurring')) {
			if (record.get('recurring') && Ext.isEmpty(record.get('basedate'))) {
				this.datePanel.setVisible(false);
				this.recurrencePanel.setVisible(true);
			} else {
				this.datePanel.setVisible(true);
				this.recurrencePanel.setVisible(false);
				this.recurrencePatternField.setValue('');
			}

			layout = true;
		}

		// FIXME: Remove after WA-4880 is implemented
		if (contentReset === true) {
			if (record.isRecurringOccurrence()) {
				this.occurrenceAttachmentsButton.setVisible(true);
				this.normalAttachmentsButton.setVisible(false);

				this.attachField.setEditable(false);
			} else {
				this.occurrenceAttachmentsButton.setVisible(false);
				this.normalAttachmentsButton.setVisible(true);

				this.attachField.setEditable(true);
			}

			layout = true;
		}

		if (contentReset === true || record.isModifiedSinceLastUpdate('reminder')) {
			if (record.get('alldayevent')) {
				this.comboReminder.setValue(settingsModel.get('grommunio/v1/contexts/calendar/default_allday_reminder_time'));
				this.comboBusyStatus.setValue(settingsModel.get('grommunio/v1/contexts/calendar/default_allday_busy_status'));
			} else {
				this.comboReminder.setValue(settingsModel.get('grommunio/v1/contexts/calendar/default_reminder_time'));
				this.comboBusyStatus.setValue(Grommunio.core.mapi.BusyStatus.BUSY);
			}
		}

		if (layout) {
			this.doLayout();
		}
	},

	/**
	 * Update the {@link Ext.Panel Panel} with the given {@link Grommunio.core.data.IPMRecord IPMRecord}
	 * @param {Grommunio.core.data.IPMRecord} record The record to update the panel with
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 */
	update: function(record, contentReset)
	{

		this.record = record;
		var meetingStatus = record.get('meeting');
		var isOrganizer = record.get('responsestatus') === Grommunio.core.mapi.ResponseStatus.RESPONSE_ORGANIZED;
		var isAttendee = Ext.isDefined(meetingStatus) && meetingStatus !== Grommunio.core.mapi.MeetingStatus.NONMEETING && !isOrganizer;

		this.editorField.setAllowEdit(!isAttendee);
		this.editorField.setReadOnly(isAttendee);

		this.updateUI(record, contentReset);
		this.getForm().loadRecord(record);
		this.updateLocationOpenLink();

		// Freeze the whole form for read-only items. This runs after updateUI()
		// and loadRecord() (which re-enable fields for editable records) so it
		// only ever tightens the UI, and before the sub-message early-return
		// below so embedded appointments are frozen too.
		this.applyReadOnlyState(record);

		var startDate = record.get('startdate');
		var startDateUpdate = false;
		if (Ext.isDate(startDate)) {
			startDate = startDate.clone();
			startDateUpdate = contentReset || record.isModifiedSinceLastUpdate('startdate');
		}
		var dueDate = record.get('duedate');
		var dueDateUpdate = false;
		if (Ext.isDate(dueDate)) {
			dueDate = dueDate.clone();
			dueDateUpdate = contentReset || record.isModifiedSinceLastUpdate('duedate');
		}

		// For all day events we store the due date as 00:00 on the day after
		// it ends. For the UI, this means we have to subtract 1 day to get
		// the date on which the appointment actually ends for the user.
		if (record.get('alldayevent')) {
			startDate.clearTime();

			// Set time to 12:00 when using Date.add(Date.DAY)
			// to prevent problems with DST switches at 00:00
			// (like in Brasil).
			dueDate.setHours(12);
			dueDate = dueDate.add(Date.DAY, -1).clearTime();
		}

		if (startDateUpdate || dueDateUpdate) {
			this.datetimePeriod.getValue().set(startDate, dueDate);
		}

		if (contentReset && record.isOpened()) {
			this.editorField.setValue(record.getBody(this.editorField.isHtmlEditor()));
		}

		// A new appointment is never "content reset", so it needs the folder
		// taken from the record just the same.
		if (contentReset || record.phantom) {
			if (record.isSubMessage()) {
				this.createInPanel.setVisible(false);
				return;
			}
			var folderToSelect = record.get('parent_entryid');
			var folder = container.getHierarchyStore().getFolder(folderToSelect);
			var hasCreateRight = !!folder && folder.hasCreateRights();

			// Only worth offering with more than one calendar to choose from.
			// isVisible() still answers false while the dialog lays itself out,
			// so the panel's own state decides, not the query.
			var showCreateIn = this.comboCreateIn.getStore().getCount() > 1 && hasCreateRight;

			this.createInPanel.setVisible(showCreateIn);
			if (showCreateIn) {
				this.comboCreateIn.setValue(folderToSelect);
				this.setCreateInIcon(this.getFolderColor(folderToSelect));
			}
		}

		this.updateExtraInfoPanel();

		if (contentReset === true || record.isModifiedSinceLastUpdate('recurring_pattern')) {
			this.recurrencePatternField.setValue(record.get('recurring_pattern'));
		}

		/*
		 * When any property with reminder is changed then we need
		 * to update reminder_time and flagdueby as well, When
		 * 1) flagdueby is changed
		 * 2) reminder minutes is changed
		 * 3) startdate and reminder time not same
		 */
		if (record.get('reminder') === true) {
			if(!record.get('flagdueby') ||  record.isModifiedSinceLastUpdate('reminder_minutes') || record.get('reminder_time') !== record.get('startdate')) {
				var reminderDate;

				if (record.isRecurring() || record.isRecurringOccurrence()) {
					reminderDate = record.get('startdate_recurring');
				}

				if (!reminderDate) {
					reminderDate = record.get('startdate');
				}

				if (Ext.isDate(reminderDate)) {
					record.set('reminder_time', reminderDate.clone());
					record.set('flagdueby', reminderDate.add(Date.MINUTE, -record.get('reminder_minutes')));
				}
			}
		}

		if(record.isSubStoreModifiedSincelastUpdate('recipients')) {
			var recipients = record.updateSubStoreModifications.recipients;

			// Check if changes (Added/Removed/Updated) are room resource
			if(recipients && recipients.changes) {
				var changedRecipients = recipients.changes;
				var isResouceChanged = false;

				for(var i = 0; i < changedRecipients.length; i++) {
					// The resource looked up from the location must not rewrite that location.
					if (changedRecipients[i] === this.dialog.locationResourceRecipient) {
						continue;
					}
					// display_type_ex can carry additional flag bits (e.g.
					// DTE_FLAG_ACL_CAPABLE) alongside the base type, so the flags
					// must be stripped via DTE_LOCAL() before comparing against DT_ROOM.
					if(Grommunio.core.mapi.DisplayTypeEx.DTE_LOCAL(changedRecipients[i].get('display_type_ex')) === Grommunio.core.mapi.DisplayTypeEx.DT_ROOM) {
						isResouceChanged = true;
						break;
					}
				}

				if(isResouceChanged) {
					this.updateLocation();
				}
			}
		}
	},

	/**
	 * Make all editable controls in this tab non-editable when the given record
	 * is read-only (see {@link Grommunio.core.data.MAPIRecord#isReadOnlyRecord}).
	 * This is applied on top of the normal {@link #update} logic, so it only
	 * ever tightens the UI and never re-enables a control. It is a no-op for
	 * records the user is allowed to modify.
	 * @param {Grommunio.core.data.IPMRecord} record The record to check
	 * @private
	 */
	applyReadOnlyState: function(record)
	{
		// Only decide once the record is opened: a not-yet-opened record may
		// still carry the default (read) access instead of its authoritative
		// PR_ACCESS, which would otherwise wrongly freeze dialogs whose record
		// is built client-side (e.g. accepting a proposed meeting time).
		if (!record.isOpened() || !record.isReadOnlyRecord()) {
			return;
		}

		var form = this.getForm();
		Ext.each(['subject', 'location', 'alldayevent', 'reminder'], function(name) {
			var field = form.findField(name);
			if (field) {
				field.setDisabled(true);
			}
		});

		this.datetimePeriod.disable();
		this.comboReminder.setDisabled(true);
		this.comboBusyStatus.setDisabled(true);
		this.comboCreateIn.setDisabled(true);

		if (this.recipientField) {
			this.recipientField.setDisabled(true);
		}
		if (this.toButton) {
			this.toButton.setDisabled(true);
		}

		this.normalAttachmentsButton.setDisabled(true);
		this.attachField.setEditable(false);

		// Keep the body visible (so it can be read/copied) but non-editable.
		// setAllowEdit(false) also removes the double-click-to-edit escape hatch.
		this.editorField.setAllowEdit(false);
		this.editorField.setReadOnly(true);
	},

	/**
	 * Function updates the location in the {@link Grommunio.core.data.IPMRecord record}
	 * It uses {@link Grommunio.core.mapi.DisplayTypeEx.DT_ROOM room} resources to
	 * generate location from the recipient table.
	 *
	 * @private
	 */
	updateLocation: function()
	{
		var locations = [];
		var recipientStore = this.record.getSubStore('recipients');

		// Create location suggestion string using room resources of the recipient store
		recipientStore.each(function(recipient) {
			// display_type_ex can carry additional flag bits (e.g. DTE_FLAG_ACL_CAPABLE)
			// alongside the base type, so the flags must be stripped via DTE_LOCAL()
			// before comparing against DT_ROOM.
			if (Grommunio.core.mapi.DisplayTypeEx.DTE_LOCAL(recipient.get('display_type_ex')) === Grommunio.core.mapi.DisplayTypeEx.DT_ROOM){
				var name = recipient.get('display_name');

				if (!Ext.isEmpty(name)) {
					locations.push(name);
				}
			}
		});

		var locationSuggestion = locations.join('; ');
		var meetingLocation = this.record.get('location');

		// If suggested location and current location is same then no need to set/suggest.
		if(meetingLocation == locationSuggestion) {
			return;
		}

		if(this.hasUserSetLocation === false || Ext.isEmpty(meetingLocation) || meetingLocation.toUpperCase() == locationSuggestion.toUpperCase()) {
			// If user haven't changed location by himself or record's location is empty or
			// it is already suggested location in different case(upper/lower) then set it.
			this.doSetLocation(locationSuggestion);
		} else {
			//If suggested location seems different then ask user whether want to use suggested location or not.
			Ext.MessageBox.show({
				title: _('Update location'),
				msg: String.format(_('Do you want to update the location "{0}" with the new location "{1}"?'), Ext.util.Format.htmlEncode(meetingLocation), Ext.util.Format.htmlEncode(locationSuggestion)),
				buttons: Ext.Msg.YESNO,
				fn: this.setLocation,
				locationSuggestion: locationSuggestion,
				scope: this
			});
		}
	},

	/**
	 * Function sets location that is suggested to the user if user confirms.
	 *
	 * @param {String} buttonId The ID of the button pressed, here 'yes' or 'no'
	 * @param {String} text String Value of the input field if either prompt
	 * @param {Object} opt The config object passed to the messagebox.
	 *
	 * @private
	 */
	setLocation: function(button, text, opt)
	{
		if(button == "yes") {
			this.doSetLocation(opt.locationSuggestion);
		}
	},

	/**
	 * Function sets location which is given as suggestion is passed to the function.
	 * Function also clears {@link hasUserSetLocation} flag as we have overwritten
	 * user changed location with our generated location string so from next time this
	 * should not be considered as user change
	 * @param {String} locationString String value of the location.
	 *
	 * @private
	 */
	doSetLocation: function(locationString)
	{
		this.record.set('location', locationString);

		// We have automatically changed location, so this flag needs to be cleared.
		this.hasUserSetLocation = false;
	},

	/**
	 * Update the {@link Grommunio.core.data.IPMRecord IPMRecord} with the data from the {@link Ext.Panel Panel}.
	 * @param {Grommunio.core.data.IPMRecord} record The record which has to be updated
	 */
	updateRecord: function(record)
	{
		record.beginEdit();
		this.getForm().updateRecord(record);
		this.updateStartDueDate(record, this.datetimePeriod.getValue());

		/*
		 * When any property with reminder is changed then we need
		 * to update reminder_time and flagdueby as well, When
		 * 1) flagdueby is changed
		 * 2) reminder minutes is changed
		 * 3) startdate is changed
		 */
		if (record.get('reminder') === true) {
			if(!record.get('flagdueby') || record.isModifiedSinceLastUpdate('reminder_minutes') || record.isModifiedSinceLastUpdate('startdate')) {
				var reminderDate;

				if (record.isRecurring() || record.isRecurringOccurrence()) {
					reminderDate = record.get('startdate_recurring');
				}

				if (!reminderDate) {
					reminderDate = record.get('startdate');
				}

				if (Ext.isDate(reminderDate)) {
					record.set('reminder_time', reminderDate.clone());
					record.set('flagdueby', reminderDate.add(Date.MINUTE, -record.get('reminder_minutes')));
				}
			}
		}

		// Remove auxiliary_flags if unset copy meeting is going to send.
		if (record.hasMessageAction('send') && record.isCopied()) {
			record.set('auxiliary_flags', 0);
		}

		this.onBodyChange(this.editorField.getEditor(), this.editorField.getValue());

		record.endEdit();
	},

	/**
	 * Event handler which is fired when a field has been changed.
	 * This will update the corresponding field inside the {@link Grommunio.core.data.IPMRecord record}.
	 * @param {Ext.form.Field} field The field which has changed
	 * @param {Mixed} newValue The new value for the field
	 * @param {Mixed} oldValue The original value for the field
	 * @private
	 */
	onFieldChange: function(field, newValue, oldValue)
	{
		this.record.set(field.getName(), newValue);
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
		var isHtmlEditor = field.isXType && field.isXType('grommunio.htmleditor');

		record.beginEdit();
		record.setBody(newValue, isHtmlEditor);
		record.endEdit();
	},

	/**
	 * Event handler which is fired when a combobox selection has changed.
	 * This will update the corresponding field inside the {@link Grommunio.core.data.IPMRecord record}
	 * @param {Ext.form.ComboBox} combo The combobox which was selected
	 * @param {Ext.data.Record} record The selected record
	 * @param {Number} index The index of the selected record
	 * @private
	 */
	onFieldSelect: function(combo, record, index)
	{
		this.record.set(combo.getName(), record.get(combo.valueField));
	},

	/**
	 * Event handler which is fired when a combobox selection has changed.
	 * This will update the corresponding field inside the {@link Grommunio.core.data.IPMRecord record}
	 * @param {Ext.form.ComboBox} combo The combobox which was selected
	 * @param {Ext.data.Record} record The selected calendar-folder record
	 * @param {Number} index The index of the selected record
	 * @private
	 */
	onCreateInSelect: function(combo, record, index)
	{
		if (this.record.phantom) {
			this.record.beginEdit();
			this.record.set('parent_entryid', record.get('entryid'));
			this.record.set('store_entryid', record.get('store_entryid'));
			this.record.endEdit();
			// an invitation keeps the organizer it came with
			if (!this.record.isMeetingReceived()) {
				this.resetOrganizer();
			}
		} else {
			this.record.moveTo(record);
		}

		this.setCreateInIcon(record.get('iconColor'));
	},

	/**
	 * Event handler which is fired when combobox-list expanded or collapsed.
	 * This will put cursor at the beginning of combobox content to avoid
	 * text overlapping calendar-icon.
	 * @param {Ext.form.ComboBox} combo The combobox which was selected
	 * @private
	 */
	setCursorPosition: function(combo)
	{
		combo.el.dom.setSelectionRange(0, 0);
	},

	/**
	 * Helper function to change the organizer in case if the calendar gets changed
	 * from own to shared or vice versa.
	 */
	resetOrganizer: function()
	{
		Grommunio.core.data.MessageRecordPhantomHandler(this.record);

		if(this.record.userIsStoreOwner()) {
			// While folder gets changed from shared to own then there might be some
			// delegate properties available, unset such unnecessary properties.
			this.record.beginEdit();
			this.record.set('sent_representing_name', "");
			this.record.set('sent_representing_email_address', "");
			this.record.set('sent_representing_address_type', "");
			this.record.set('sent_representing_entryid', "");
			this.record.endEdit();
		}

		// Update the recipient-sub-store to change organizer based on new properties
		this.record.updateMeetingRecipients();
	},

	/**
	 * Helper function to obtain color for given folder entryid.
	 * @param {String} entryid Entry id of a folder
	 * @return {String} The color as defined in {@link Grommunio.calendar.ui.ColorSchemes color-scheme}
	 * for given folder
	 */
	getFolderColor: function(entryid)
	{
		var calendarContext = container.getContextByName('calendar');
		var scheme = calendarContext.getModel().getColorScheme(entryid);

		return scheme.base;
	},

	/**
	 * Helper function to return array containing options necessary to create
	 * store which feeds the data to create-in-combo along with entryid of respective
	 * calendar folder.
	 * This would also provide an extra field value on which store must be sorted.
	 * The sorting order will be as under:
	 * 		1) activePersonalCalendars
	 * 		2) activeSharedCalendars
	 * 		3) activePublicCalendars
	 * 		4) inactivePersonalCalendars
	 * 		5) inactiveSharedCalendars
	 * 		6) inactivePublicCalendars
	 * @return {Object} Config set which has all calendar folders.
	 */
	getSortedCreateInData: function()
	{
		var calendarFolders = container.getHierarchyStore().getByContainerClass('IPF.Appointment');
		var context = container.getContextByName('calendar');
		var groupings = context.getModel().getGroupings();
		var createInData = [];

		calendarFolders.forEach(function(dataItem) {
			if (!(dataItem.get('rights') & Grommunio.core.mapi.Rights.RIGHTS_CREATE)) {
				return;
			}

			// Workaround for KC-1270, backend should not return
			// folders with inaccessible parent folder.
			if (!dataItem.getParentFolder()) {
				return;
			}

			var displayString = dataItem.get('display_name');
			var mapiStore = dataItem.getParentFolder().getMAPIStore();

			if (mapiStore.isSharedStore()) {
				displayString += ' - ' + mapiStore.get('mailbox_owner_name');
			}

			var isActiveFolder = this.isActiveFolder(groupings, dataItem);
			var comboRecord = {
				'entryid': dataItem.get('entryid'),
				'store_entryid': dataItem.get('store_entryid'),
				'displayString': displayString,
				'iconColor': this.getFolderColor(dataItem.get('entryid'))
			};

			if (dataItem.getMAPIStore().isPublicStore()) {
				comboRecord['sortOrder'] = isActiveFolder ? '3' : '6';
			} else if (mapiStore.isSharedStore()) {
				comboRecord['sortOrder'] = isActiveFolder ? '2' : '5';
			} else {
				comboRecord['sortOrder'] = isActiveFolder ? '1' : '4';
			}

			createInData.push(comboRecord);
		}, this);

		return createInData;
	},

	/**
	 * Helps to find if the given calendar folder is active/checked or not.
	 * @param {Object} groupings Current state of {@link Grommunio.core.MultiFolderContextModel#groupings}.
	 * @param {Grommunio.core.data.IPFRecord} dataItem Calendar folder to check.
	 * @return {Boolean} true if folder is active, false otherwise.
	 * @private
	 */
	isActiveFolder: function(groupings, dataItem)
	{
		var isActive = false;
		for( var key in groupings ) {
			if (dataItem.get('entryid') === groupings[key].active) {
				isActive = true;
			}
		}

		return isActive;
	},

	/**
	 * Event handler which is fired before a combobox-list gets expanded.
	 * This will update combobox-store according to the current calendar folders available.
	 * @param {Ext.form.ComboBox} combo The combobox which was selected
	 * @private
	 */
	onCreateInBeforeExpand: function(combo)
	{
		const createInStore = combo.store;
		const readerData = createInStore.reader.readRecords(this.getSortedCreateInData());
		createInStore.removeAll();
		createInStore.add(readerData.records);
		createInStore.applySort();
		combo.view.bindStore(createInStore);

		// Add tool-tip
		this.addToolTip(combo);
	},

	/**
	 * Helper function which add tool-tip only if text-overflowed.
	 * @param {Ext.form.ComboBox} combo The combobox which was selected
	 * @private
	 */
	addToolTip: function(combo){
		var children = combo.innerList.dom.children;
		for (var i = 0; i < children.length; i++) {
			// check if text gets overflowed or not
			if (children[i].offsetWidth < children[i].scrollWidth) {
				children[i].setAttribute('ext:qtip', children[i].textContent);
			}
		}
	},

	/**
	 * Event handler which is fired when the {@link Grommunio.common.ui.DateRangeField} has been changed.
	 * This will update the start and due date inside the {@link #record} accordingly.
	 * @param {Ext.form.Field} field The field which has changed
	 * @param {Mixed} newValue The new value for the field
	 * @param {Mixed} oldValue The original value for the field
	 * @private
	 */
	onDateRangeFieldChange: function(field, newRange, oldRange)
	{
		this.updateStartDueDate(this.record, newRange);
	},

	/**
	 * Update the 'startdate' and 'duedate' in the given record from
	 * the given daterange. When the appointment is an allday event, then
	 * the times are always set to midnight. However when selecting
	 * the duedate the user selects on which day the appointment
	 * ends, so in reality the appointment ends on 00:00 hours on
	 * the following day.
	 * @param {Grommunio.core.data.MAPIRecord} record the Record to update
	 * @param {Grommunio.core.DateRange} daterange the Daterange to apply
	 * @private
	 */
	updateStartDueDate: function(record, daterange)
	{
		var startDate = daterange.getStartDate().clone();
		var dueDate = daterange.getDueDate().clone();

		if (record.get('alldayevent') === true) {
			startDate = startDate.clearTime();
			// Set time to 12:00 when using Date.add(Date.DAY)
			// to prevent problems with DST switches at 00:00
			// (like in Brasil).
			dueDate.setHours(12);
			dueDate = dueDate.add(Date.DAY, 1).clearTime();
		}

		record.beginEdit();
		record.set('startdate', startDate);
		record.set('duedate', dueDate);
		record.set('commonstart', startDate);
		record.set('commonend', dueDate);
		record.set('duration', (dueDate - startDate) / (60 * 1000));
		record.endEdit();
	},

	/**
	 * A function called when the checked value changes for the
	 * reminder checkbox.
	 * @param {Ext.form.Checkbox} checkbox The Checkbox being toggled.
	 * @param {Boolean} checked The new checked state of the checkbox.
	 * @private
	 */
	onToggleReminder: function(checkbox, checked)
	{
		this.record.set('reminder', checked);
	},

	/**
	 * A function called when the checked value changes for the
	 * all day event checkbox.
	 * @param {Ext.form.Checkbox} checkbox The Checkbox being toggled.
	 * @param {Boolean} checked The new checked state of the checkbox.
	 * @private
	 */
	onToggleAllDay: function(checkbox, checked)
	{
		if (this.record.get('alldayevent') !== checked) {
			this.record.beginEdit();
			this.record.set('alldayevent', checked);
			var settingsModel = container.getSettingsModel();
			if (checked) {
				this.updateStartDueDate(this.record, this.datetimePeriod.getValue());

				this.record.set('reminder_minutes', settingsModel.get('grommunio/v1/contexts/calendar/default_allday_reminder_time'));
				this.record.set('busystatus', settingsModel.get('grommunio/v1/contexts/calendar/default_allday_busy_status'));
			} else {
				var zoomLevel = settingsModel.get('grommunio/v1/contexts/calendar/default_zoom_level');
				var defaultPeriod = settingsModel.get('grommunio/v1/contexts/calendar/default_appointment_period');

				var startDate = new Date();
				if(this.record.get('startdate')) {
					// use existing date if it is set
					startDate = this.record.get('startdate').clearTime(true);
				}

				startDate = startDate.ceil(Date.MINUTE, zoomLevel);
				var dueDate = startDate.add(Date.MINUTE, defaultPeriod);

				this.record.set('reminder_minutes', settingsModel.get('grommunio/v1/contexts/calendar/default_reminder_time'));
				this.record.set('busystatus', Grommunio.core.mapi.BusyStatus.BUSY);
				this.record.set('startdate', startDate);
				this.record.set('duedate', dueDate);
				this.record.set('commonstart', startDate);
				this.record.set('commonend', dueDate);
				this.record.set('duration', (dueDate - startDate) / (60 * 1000));
			}
			this.record.endEdit();
		}
	},

	/**
	 * Function will open AddressBook dialog to add attendees
	 * @private
	 */
	showRecipientContent: function()
	{
		Grommunio.calendar.Actions.openRecipientSelectionContent(this.record, { defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO });
	},

	/**
	 * Function will update the {@link #extraInfoPanel} with extra information that should be shown
	 * for the meeting item. The notices are collected in order of importance; when there is more
	 * than one, only the first is shown and the rest can be expanded with a toggle.
	 * @private
	 */
	updateExtraInfoPanel: function()
	{
		var el = this.extraInfoPanel.getEl();
		var notices = [];

		// Collect the most relevant notice first: in the collapsed state only
		// the first line is visible.
		// An unsaved received meeting is an invitation opened from a calendar file.
		if(this.record.isMeeting() && (!this.record.phantom || this.record.isMeetingReceived())) {
			if (this.record.isMeetingOrganized()) {
				// set information for organizer
				if (!this.record.isMeetingSent()) {
					this.setMeetingUnsentInfo(notices);
				} else {
					this.setMeetingResponseInfo(notices);
				}
			} else {
				var responseStatus = this.record.get('responsestatus');

				if (this.record.isMeetingCanceled()) {
					// set information for canceled meeting in attendee's calendar
					this.setMeetingCanceledInfo(notices);
				} else if (this.record.isMeetingResponseRequired() && !this.record.phantom) {
					// set information for attendees
					this.setReplyTimeInfo(responseStatus, notices);
				}

				if(responseStatus !== Grommunio.core.mapi.ResponseStatus.RESPONSE_NONE) {
					this.setOrganizerInfo();
					this.setMeetingOverwrittenInfo(notices);
				}
			}
		}

		if(this.record.isRecurringOccurrence()){
			this.setRecurrencePatternInfo(notices);
		}

		this.setOldAppointmentInfo(notices);

		var collapsed = !this.extraInfoExpanded && notices.length > 1;

		// Rebuild the DOM only when the content actually changed: record
		// updates (e.g. a field blur) call this function too, and replacing
		// the toggle mid-click would swallow the click.
		var signature = collapsed + '|' + notices.join('|');
		if (signature === this.extraInfoSignature) {
			return;
		}
		this.extraInfoSignature = signature;

		// clear the previous contents
		if(Ext.isDefined(el.dom)) {
			el.dom.innerHTML = '';
		}

		el[collapsed ? 'addClass' : 'removeClass']('k-extrainfo-collapsed');

		Ext.each(notices, function(notice) {
			el.createChild({tag: 'div', html: notice});
		});

		if (notices.length > 1) {
			// _() and ngettext() already return HTML-encoded strings
			var toggleText;
			if (collapsed) {
				var more = notices.length - 1;
				toggleText = String.format(ngettext('{0} more notice', '{0} more notices', more), more) +
					' <span aria-hidden="true">▾</span>';
			} else {
				toggleText = _('Show less') + ' <span aria-hidden="true">▴</span>';
			}

			el.createChild({
				tag: 'a',
				href: '#',
				cls: 'k-extrainfo-toggle',
				role: 'button',
				'aria-expanded': collapsed ? 'false' : 'true',
				html: toggleText
			});

			if (!this.extraInfoToggleInitialized) {
				this.mon(el, 'click', this.onExtraInfoToggle, this, { delegate: '.k-extrainfo-toggle' });
				this.extraInfoToggleInitialized = true;
			}
		}

		this.extraInfoPanel.setVisible(notices.length > 0);
		this.doLayout();
	},

	/**
	 * Event handler for the expand/collapse toggle of the {@link #extraInfoPanel}.
	 * @param {Ext.EventObject} event The click event
	 * @private
	 */
	onExtraInfoToggle: function(event)
	{
		event.preventDefault();
		this.extraInfoExpanded = !this.extraInfoExpanded;
		this.updateExtraInfoPanel();
	},

	/**
	 * Function will display message regarding response's from attendee(s) in the dialog
	 * thus will update the status of attendee(s) to meeting organizer
	 * @param {Array} notices The list of notices to add to
	 * @private
	 */
	setMeetingResponseInfo: function(notices)
	{
		// check for meeting items which are not sent yet
		if(!this.record.isMeetingSent()) {
			return;
		}

		var accepted = 0, tentative = 0, declined = 0, numProposingAttendees = 0;
		var recipientStore = this.record.getRecipientStore();

		recipientStore.each(
			function (recipient) {
				switch(recipient.get('recipient_trackstatus'))
				{
					case Grommunio.core.mapi.RecipientTrackStatus.RECIPIENT_TRACKSTATUS_TENTATIVE: // tentative
						tentative++;
						break;
					case Grommunio.core.mapi.RecipientTrackStatus.RECIPIENT_TRACKSTATUS_ACCEPTED: //accepted
						accepted++;
						break;
					case Grommunio.core.mapi.RecipientTrackStatus.RECIPIENT_TRACKSTATUS_DECLINED: //decline
						declined++;
						break;
				}

				if(recipient.get('proposednewtime')) {
					numProposingAttendees++;
				}
			}, this);

		if(accepted !== 0 || tentative !== 0 || declined !== 0) {
			// set response string
			notices.push(String.format(this.trackingInfoString, accepted, tentative, declined));

			if(this.record.get('counter_proposal') && numProposingAttendees !== 0) {
				notices.push(String.format(this.proposedTimeInfoString, numProposingAttendees));
			}
		} else {
			// set no response string
			notices.push(this.noResponseReceivedString);
		}
	},

	/**
	 * Function will display message regarding request accepted time for an attendee
	 * @param {Grommunio.core.mapi.ResponseStatus} responseStatus for the meeting
	 * @param {Array} notices The list of notices to add to
	 * @private
	 */
	setReplyTimeInfo: function(responseStatus, notices)
	{
		var responseString = '';
		var replyTime = this.record.get('reply_time');
		var replyName = Ext.util.Format.htmlEncode(this.record.get('reply_name'));
		var dueDate = this.record.get('duedate');

		if(responseStatus !== Grommunio.core.mapi.ResponseStatus.RESPONSE_NOT_RESPONDED) {
			// # TRANSLATORS: See http://docs.sencha.com/extjs/3.4.0/#!/api/Date for the meaning of these formatting instructions
			replyTime = Ext.isDate(replyTime) ? replyTime.formatDefaultTime(_('jS F Y {0}')) : _('None');

			if(this.record.get('counter_proposal')) {
				if(!Ext.isEmpty(replyName)) {
					responseString = String.format(this.proposeNewTimeDelegateInfoString, replyName, replyTime);
				} else {
					responseString = String.format(this.proposeNewTimeInfoString, replyTime);
				}
			} else {
				switch(responseStatus) {
					case Grommunio.core.mapi.ResponseStatus.RESPONSE_ACCEPTED:
						if(!Ext.isEmpty(replyName)) {
							responseString = String.format(this.acceptedDelegateInfoString, replyName, replyTime);
						} else {
							responseString = String.format(this.acceptedInfoString, replyTime);
						}
						break;
					case Grommunio.core.mapi.ResponseStatus.RESPONSE_TENTATIVE:
						if(!Ext.isEmpty(replyName)) {
							responseString = String.format(this.tentativeDelegateInfoString, replyName, replyTime);
						} else {
							responseString = String.format(this.tentativeInfoString, replyTime);
						}
						break;
				}
			}
		} else {
			if(Ext.isDate(dueDate) && dueDate.getTime() >= (new Date().getTime())) {
				// Meeting is in future, but not replied yet
				responseString = this.responseRequiredString;
			}
		}

		if(!Ext.isEmpty(responseString)) {
			notices.push(responseString);
		}
	},

	/**
	 * Function will set information string to show that appointment occurs in past.
	 * @param {Array} notices The list of notices to add to
	 * @private
	 */
	setOldAppointmentInfo: function(notices)
	{
		if(this.record.isAppointmentInPast()) {
			notices.push(this.elapsedTimeInfoString);
		}
	},

	/**
	 * Function will add information regarding organizer of the meeting.
	 * @private
	 */
	setOrganizerInfo: function()
	{
		this.meetingOrganizerField.setValue(this.record.getSenderString());
	},

	/**
	 * Function will set information string to show that meeting is canceled in the attendee's calendar.
	 * @param {Array} notices The list of notices to add to
	 * @private
	 */
	setMeetingCanceledInfo: function(notices)
	{
		notices.push(this.meetingCanceledString);
	},

	/**
	 * Function will set information string to show that meeting invites have not yet been sent.
	 * @param {Array} notices The list of notices to add to
	 * @private
	 */
	setMeetingUnsentInfo: function(notices)
	{
		notices.push(this.meetingUnsentString);
	},

	/**
	 * Function will set the information string to show that changes made by attendee will
	 * be overwritten when the meeting request is updated by the organizer.
	 * @param {Array} notices The list of notices to add to
	 * @private
	 */
	setMeetingOverwrittenInfo: function(notices)
	{
		notices.push(this.meetingOverwrittenString);
	},

	/**
	 * Function will set information string to show the recurring pattern the occurrence is part of.
	 * @param {Array} notices The list of notices to add to
	 * @private
	 */
	setRecurrencePatternInfo: function(notices)
	{
		notices.push(Ext.util.Format.htmlEncode(this.record.get('recurring_pattern')));
	}
});

Ext.reg('grommunio.appointmenttab', Grommunio.calendar.dialogs.AppointmentTab);
