/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.common.recurrence.dialogs');

/**
 * @class Grommunio.common.recurrence.dialogs.RecurrenceContentPanel
 * @extends Grommunio.core.ui.RecordContentPanel
 * @xtype grommunio.recurrencecontentpanel
 */
Grommunio.common.recurrence.dialogs.RecurrenceContentPanel = Ext.extend(Grommunio.core.ui.RecordContentPanel, {
	/**
	 * True when an existing recurrence is being edited by this content panel. When this is true,
	 * {@link #onOk} will request a confirmation if the existing exceptions can be deleted.
	 * @property
	 * @type Boolean
	 * @private
	 */
	editRecurrence: false,

	/**
	 * True when recurring item is being created by pasting. When this is true,
	 * {@link #onOk} will request to create new recurring message in calendar.
	 * default is false.
	 * @property
	 * @type Boolean
	 * @private
	 */
	pasteItem: false,

	/**
	 * @constructor
	 * @param config Configuration structure
	 */
	constructor: function(config)
	{
		// Add in some standard configuration data.
		config = config || {};

		config = Ext.applyIf(config, {
			// Override from Ext.Component
			xtype: 'grommunio.recurrencecontentpanel',
			cls: 'k-recurrence-dialog',
			// Override from Ext.Component
			layout: 'fit',
			title: _('Appointment Recurrence'),
			recordComponentPluginConfig: Ext.applyIf(config.recordComponentPluginConfig || {}, {
				allowWrite: true
			}),
			border: false,
			defaults: {
				bodyStyle: 'padding-top: 5px; padding-left: 6px; padding-right: 5px; background-color: inherit;',
				border: false
			},
			autoSave: false,
			width: 720,
			height: 500,
			items: [{
				xtype: 'grommunio.recurrencepanel',
				ref: 'recurrencePanel',
				buttons: [{
					text: config.pasteItem ? _('Create') : _('Ok'),
					handler: this.onOk,
					scope: this,
					ref: '../../okBtn'
				},{
					text: _('Cancel'),
					scope: this,
					handler: this.onCancel
				},{
					text: _('Remove Recurrence'),
					handler: this.onRemoveRecurrence,
					scope: this,
					ref: '../../removeReccurrenceBtn'
				}]
			}]
		});

		// Call parent constructor
		Grommunio.common.recurrence.dialogs.RecurrenceContentPanel.superclass.constructor.call(this, config);

		this.on('beforesetrecord', this.onBeforeSetRecord, this);
		this.on('saverecord', this.onSaveRecord, this);
	},

	/**
	 * When the record is about to be set on the {@link Grommunio.core.ui.RecordContentPanel RecordContentPanel}
	 * we must enable recurrence in the record. By default, opening the RecurrenceContentPanel implies
	 * enabled it.
	 *
	 * @param {Grommunio.core.ui.RecordContentPanel} contentpanel The content panel to which the record was set.
	 * @param {Grommunio.core.data.IPMRecord} record The record which must be used for initialization.
	 * @param {Grommunio.core.data.IPMRecord} oldrecord The oldrecord which was previously set
	 * @private
	 */
	onBeforeSetRecord: function(contentpanel, record, oldrecord)
	{
		if (!record.get('recurring')) {
			var isTask = this.isTaskRecord(record);
			var startDate = record.get('startdate') || (isTask && record.get('duedate')) || new Date();
			var dueDate = record.get('duedate');
			var startOcc;
			var endOcc;

			if (isTask) {
				// Task recurrence is date based and has no occurrence time block.
				startOcc = 0;
				endOcc = 0;
			} else if (!Ext.isDate(dueDate)) {
				if (record.get('alldayevent')) {
					dueDate = startDate.add(Date.DAY, 1);
				} else {
					dueDate = startDate.add(Date.MINUTE, 30);
				}
			}

			// Small workaround for allday appointments, in Brasil the DST occurs at 00:00,
			// which means for allday events, that we might think the appointment should start
			// at 01:00, but that might be because that is the start of the actual day. Hence
			// we need to correct the startOcc here for that.
			if (!isTask && record.get('alldayevent')) {
				var offset = 0;

				startOcc = (startDate.getHours() * 60) + startDate.getMinutes();
				if (startDate.clearTime(true).getTime() === startDate.getTime()) {
					offset = startOcc;
					startOcc = 0;
				}

				endOcc = startOcc + offset + Date.diff(Date.MINUTE, dueDate, startDate);
			} else if (!isTask) {
				startOcc = (startDate.getHours() * 60) + startDate.getMinutes();
				endOcc = startOcc + Date.diff(Date.MINUTE, dueDate, startDate);
			}

			record.beginEdit();
			record.set('recurring', true);
			record.set('recurrence_type', Grommunio.common.recurrence.data.RecurrenceType.WEEKLY);
			record.set('recurrence_subtype', Grommunio.common.recurrence.data.RecurrenceSubtype.WEEKLY.type);
			record.set('recurrence_regen', Grommunio.common.recurrence.data.RecurrenceSubtype.WEEKLY.regen);
			record.set('recurrence_term', Grommunio.common.recurrence.data.RecurrenceEnd.NEVER);
			record.set('recurrence_start', startDate.clearTime(true).fromUTC());
			record.set('recurrence_startocc', startOcc);
			record.set('recurrence_endocc', endOcc);
			record.set('recurrence_everyn', 1);
			record.set('recurrence_weekdays', Math.pow(2, startDate.getDay()));
			record.endEdit();

			// We have applied a new recurrence to the record
			this.editRecurrence = false;
		} else {
			// We are editing an existing recurrence on the record
			this.editRecurrence = true;
		}
	},

	/**
	 * Action handler when the user presses the "Ok" button. Overridden from the superclass,
	 * in order to display a warning message that changing the recurrence will discard all
	 * previously created exceptions.
	 * This will call {@link #saveRecord} with the {@link #autoSave} argument.
	 */
	onOk: function()
	{
		var error = this.record.get('recurring') ? this.recurrencePanel.getEndDateError() : '';
		if (error) {
			Ext.MessageBox.show({
				title: _('Range of recurrence'),
				msg: error,
				cls: Ext.MessageBox.WARNING_CLS,
				buttons: Ext.MessageBox.OK
			});
			return;
		}

		// When this was already an existing recurring series, then we must warn the user that all previously
		// created exceptions will be discarded. When this is a new series, then we can directly start
		// creating the new recurrence.
		if (this.record.phantom !== true && this.editRecurrence === true &&
			Ext.isFunction(this.record.hasRecurringExceptions) && this.record.hasRecurringExceptions()) {
			Ext.MessageBox.show({
				title: _('Reset recurring'),
				msg: _('This will reset every exception. Do you want to continue?'),
				cls: Ext.MessageBox.WARNING_CLS,
				buttons: Ext.MessageBox.YESNO,
				fn: function(button) {
					if (button === 'yes') {
						Grommunio.common.recurrence.dialogs.RecurrenceContentPanel.superclass.onOk.apply(this, arguments);
					}
				},
				scope: this
			});
		} else {
			// If we are adding recurrence for the first time, we have set properties in onBeforeSetRecord(). We must
			// make sure these properties will be put in the modified property of the record or they will not be
			// applied to the original record when applyData is called. (the setRecord method has emptied the modified
			// property)
			if ( !this.editRecurrence ){
				this.record.modified['recurring'] = this.record.data['recurring'];
				this.record.modified['recurrence_type'] = this.record.data['recurrence_type'];
				this.record.modified['recurrence_subtype'] = this.record.data['recurrence_subtype'];
				this.record.modified['recurrence_regen'] = this.record.data['recurrence_regen'];
				this.record.modified['recurrence_term'] = this.record.data['recurrence_term'];
				this.record.modified['recurrence_start'] = this.record.data['recurrence_start'];
				this.record.modified['recurrence_startocc'] = this.record.data['recurrence_startocc'];
				this.record.modified['recurrence_endocc'] = this.record.data['recurrence_endocc'];
				this.record.modified['recurrence_everyn'] = this.record.data['recurrence_everyn'];
				this.record.modified['recurrence_weekdays'] = this.record.data['recurrence_weekdays'];

				// remove basedate from idProperties and update the
				// opened and openedSeries
				this.record.removeIdProp('basedate');
				this.modalRecord.removeIdProp('basedate');
				this.modalRecord.opened = !this.record.isRecurring();
				this.modalRecord.openedSeries = !this.modalRecord.opened;
			}

			if(this.pasteItem) {
				this.store.add(this.modalRecord);
			}

			Grommunio.common.recurrence.dialogs.RecurrenceContentPanel.superclass.onOk.apply(this, arguments);
		}
	},

	/**
	 * When the record is about to be saved on the {@link Grommunio.core.ui.RecordContentPanel RecordContentPanel}
	 * we must update the recurrence description, based on all the properties which have been filled in
	 * from the {@link Grommunio.common.recurrence.dialogs.RecurrencePanel RecurrencePanel}.
	 * @param {Grommunio.core.ui.RecordContentPanel} contentpanel The contentpanel which invoked the event
	 * @param {Grommunio.core.data.IPMRecord} record The record which is being saved.
	 * @private
	 */
	onSaveRecord: function(contentpanel, record)
	{
		// Do not set recurring_reset to true while pasting recurring meeting/appointment
		// because we are creating recurring item and not resetting recurring item.
		if(!this.pasteItem) {
			// Recurrence has been changed, inform the server
			// to reset the recurrence.
			record.set('recurring_reset', true);
		}

		// Set a due date to the current day to the recurring tasks in case the due
		// date wasn't set before creating a recurrence.
		if (this.isTaskRecord(record) && !this.editRecurrence && record.get('recurring') &&
			!Ext.isDate(record.get('duedate'))) {
			var taskDueDate = new Date().clearTime(true);
			var taskDueDateProperty = taskDueDate.fromUTC();

			record.beginEdit();
			record.set('duedate', taskDueDateProperty);
			record.set('commonend', taskDueDate);
			record.endEdit();

			if (this.modalRecord && !Ext.isDate(this.modalRecord.get('duedate'))) {
				this.modalRecord.beginEdit();
				this.modalRecord.set('duedate', taskDueDateProperty.clone());
				this.modalRecord.set('commonend', taskDueDate.clone());
				this.modalRecord.endEdit();
			}
		}

		// This is not a recurring message, clear the recurring pattern
		if (!record.get('recurring')) {
			record.set('recurring_pattern', '');
			return;
		}

		// Appointments carry timezone and human-readable pattern properties. Task
		// recurrence is date based and is stored solely in PidLidTaskRecurrence.
		if (Ext.isFunction(record.updateTimezoneInformation)) {
			record.updateTimezoneInformation();
		}
		if (Ext.isFunction(record.generateRecurringPattern)) {
			record.set('recurring_pattern', record.generateRecurringPattern());
		}
	},

	/**
	 * Update the {@link Ext.Panel Panel} with the given {@link Grommunio.core.data.IPMRecord IPMRecord}
	 * @param {Grommunio.core.data.IPMRecord} record The record to update the panel with
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 */
	update: function(record, contentReset)
	{
		this.updateTitleFromRecord(record);

		// disable ok and remove recurrence buttons for sub messages
		var disabled = false;
		if(record && record.isSubMessage()) {
			disabled = true;
		}

		if(this.pasteItem) {
			this.removeReccurrenceBtn.setVisible(false);
		} else {
			this.removeReccurrenceBtn.setDisabled(disabled);
		}
		this.okBtn.setDisabled(disabled);
	},

	/**
	 * When record has been updated, title also has to be - for instance if we have the subject
	 * in the title and the subject changes
	 * Calls {@link #setTitle} this.setTitle in order to update
	 * @param {Grommunio.core.data.MAPIRecord} record The record that has been updated
	 */
	updateTitleFromRecord: function(record)
	{
		if (!Ext.isDefined(record)) {
			this.setTitle(this.initialConfig.title);
		} else if (this.isTaskRecord(record)) {
			this.setTitle(_('Task Recurrence'));
		} else {
			this.setTitle(_('Appointment Recurrence'));
		}
	},

	/**
	 * Override the onSetRecord function from {@link Grommunio.core.ui.RecordContentPanel RecordContentPanel}
	 * to set the title to the correct value depending on the Message Class.
	 * @param {Grommunio.core.ui.RecordContentPanel} contentpanel The content panel to which the record was set.
	 * @param {Grommunio.core.data.IPMRecord} record The record which must be used for initialization.
	 * @param {Grommunio.core.data.IPMRecord} oldrecord The oldrecord which was previously set
	 * @override
	 * @private
	 */
	onSetRecord: function(contentpanel, record, oldrecord)
	{
		Grommunio.common.recurrence.dialogs.RecurrenceContentPanel.superclass.onSetRecord.call(this, contentpanel, record, oldrecord);
		this.updateTitleFromRecord(record);
	},

	/**
	 * Whether the record is a task or one of the task request message classes.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record record to inspect
	 * @return {Boolean} true for task records
	 * @private
	 */
	isTaskRecord: function(record)
	{
		return record && record.isMessageClass('IPM.Task', true);
	},

	/**
	 * Event handler which is fired when the user pressed the "Remove Recurrence" button.
	 * This will delete any recurring information and closes the window.
	 * @private
	 */
	onRemoveRecurrence: function()
	{
		this.record.beginEdit();
		this.record.set('recurring', false);
		this.record.set('recurring_pattern', '');
		this.record.set('recurring_reset', true);
		this.record.set('recurrence_type', Grommunio.common.recurrence.data.RecurrenceType.NONE);
		this.record.endEdit();

		if (Ext.isDefined(this.modalRecord)) {
			this.modalRecord.applyData(this.record);
		}

		if (this.autoSave !== false) {
			var record = this.modalRecord || this.record;
			this.displayInfoMask();
			this.isSaving = true;
			record.save();
		} else {
			this.close();
		}
	}
});

Ext.reg('grommunio.recurrencecontentpanel', Grommunio.common.recurrence.dialogs.RecurrenceContentPanel);
