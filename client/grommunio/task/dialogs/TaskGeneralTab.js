/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.task.dialogs');

/**
 * @class Grommunio.task.dialogs.TaskGeneralTab
 * @extends Ext.form.FormPanel
 * @xtype grommunio.taskgeneraltab
 *
 * Main tab in the {@link Grommunio.task.dialogs.TaskPanel}
 * that is used to create Tasks and also Assign Task
 */
Grommunio.task.dialogs.TaskGeneralTab = Ext.extend(Ext.form.FormPanel, {
	/**
	 * Warning shown when either task date is before today.
	 * @cfg {String}
	 */
	pastDateWarningString: pgettext('task.dialog', 'This task occurs in the past.'),

	/**
	 * @constructor
	 * @param {Object} config configuration object.
	 */
	constructor: function(config)
	{
		config = config || {};

		config.plugins = Ext.value(config.plugins, []);
		config.plugins.push('grommunio.recordcomponentupdaterplugin');

		Ext.applyIf(config, {
			xtype: 'grommunio.taskgeneraltab',
			cls: 'k-taskgeneraltab',
			title: _('Task'),
			layout: {
				type: 'vbox',
				align: 'stretch'
			},
			border: false,
			items: [
				this.createPastDateWarningPanel(),
				this.createExtraInfoPanel(),
				this.createTaskInfoPanel(),
				this.createAttachmentInfoPanel(),
				this.createRecipientPanel(),
				this.createSubjectPanel(),
				this.createDateTimePanel(),
				this.createTaskRequestSettingPanel(),
				this.createAttachmentPanel(),
				this.createBodyPanel()
			]
		});

		Grommunio.task.dialogs.TaskGeneralTab.superclass.constructor.call(this, config);
	},

	/**
	 * Create the notice shown for tasks with a start or due date in the past.
	 * @return {Object} Configuration object for the warning panel
	 * @private
	 */
	createPastDateWarningPanel: function()
	{
		return {
			xtype: 'container',
			cls: 'grommunio-calendar-appointment-extrainfo',
			ref: 'pastDateWarningPanel',
			autoHeight: true,
			hidden: true,
			html: '<div>' + this.pastDateWarningString + '</div>'
		};
	},

	/**
	 * Create the {@link Ext.Container container} containing the information about request/response
	 * from assigner/assignee and some extra information regarding assigned task item.
	 *
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createExtraInfoPanel: function()
	{
		return {
			xtype: 'container',
			cls: 'k-extrainfopanel',
			hidden: true,
			ref: 'taskExtraInfo',
			autoHeight: true,
			items: [{
				xtype:'grommunio.extrainfolinks'
			}]
		};
	},

	/**
	 * Create the {@link Ext.DataView DataView} containing the information about assigned task request
	 * from assigner/assignee.
	 *
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createTaskInfoPanel: function ()
	{
		return {
			xtype: 'grommunio.taskinfo',
			cls: 'k-taskinfopanel',
			ref: 'taskInfoPanel',
			autoHeight: true,
			hidden: true
		};
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the information about attachments
	 * which contains by the {@link Grommunio.task.TaskRecord record}.
	 *
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createAttachmentInfoPanel: function ()
	{
		return {
			xtype: 'panel',
			autoScroll: true,
			cls: 'k-task-attachment-info-panel',
			anchor: '100%',
			border: false,
			hidden: true,
			autoHeight: true,
			ref: 'taskAttachInfo',
			items: [{
				xtype: 'grommunio.attachmentlinks'
			}]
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
			anchor: '100%',
			autoHeight: false,
			items: [{
				xtype: 'button',
				autoHeight: true,
				text: Grommunio.util.Translations.Label(_('To')),
				handler: function() {
					Grommunio.task.Actions.openRecipientSelectionContent(this.record, {
						defaultRecipientType: Grommunio.core.mapi.RecipientType.MAPI_TO
					});
				},
				scope: this
			},{
				xtype: 'grommunio.recipientfield',
				fieldLabel: _('To'),
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				flex: 1
			}]

		};
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the form elements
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
			ref: 'subjectPanel',
			labelWidth: 125,
			labelAlign: 'left',
			autoHeight: true,
			border: false,
			items: [{
				xtype: 'textfield',
				fieldLabel: _('Subject'),
				anchor: '99%',
				name: 'subject',
				listeners:{
					'change': this.onPropertyChange,
					scope: this
				}
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel panel} containing the following elements
	 * in a table layout: start date and status in the first row, due date,
	 * priority, and completion in the second row, and reminder in the last row.
	 * @return {Object} Configuration object for the panel containing the fields
	 * @private
	 */
	createDateTimePanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-datetime-panel',
			ref: 'datetimePanel',
			border: false,
			autoHeight: true,
			layout: {
				type: 'table',
				columns: 2
			},
			items: [
				this.createDatePanel(),
				this.createStatusPanel(),
				this.createPriorityCompletePanel(),
				this.createReminderPanel()
			]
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
			rowspan: 2,
			ref: '../datePanel',
			autoHeight: true,
			autoWidth: true,
			border: false,
			items: [{
				xtype: 'grommunio.dateperiodfield',
				ref: '../../dateField',
				allowBlank: true,
				defaultPeriod: container.getSettingsModel().get('grommunio/v1/contexts/task/default_task_period'),
				width: 330,
				layout: 'form',
				labelWidth: 125,
				labelAlign: 'left',
				listeners: {
					change: this.onDateRangeFieldChange,
					scope: this
				},
				startFieldConfig: {
					fieldLabel: _('Start date'),
					labelWidth: 125,
					labelAlign: 'left',
					cls: 'from-field',
					width: 150
				},
				endFieldConfig: {
					fieldLabel: _('Due date'),
					labelWidth: 125,
					labelAlign: 'left',
					cls: 'to-field',
					width: 150
				}
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} containing the status of the task.
	 * @return {Object} Configuration object for the panel
	 * @private
	 */
	createStatusPanel: function()
	{
		var statusStore = {
			xtype: 'jsonstore',
			fields: ['name', 'value'],
			data: Grommunio.task.data.TaskStatus.status
		};

		return {
			xtype: 'panel',
			cls: 'k-status-panel',
			layout: 'form',
			autoHeight: true,
			border: false,
			labelWidth: 100,
			labelAlign: 'left',
			items: [{
				xtype: 'combo',
				width: 285,
				fieldLabel:_('Status'),
				editable: false,
				mode: 'local',
				triggerAction: 'all',
				autoSelect: true,
				store: statusStore,
				displayField: 'name',
				valueField: 'value',
				value: statusStore.data[0].value,
				lazyInit: false,
				name: 'status',
				listeners: {
					scope: this,
					'select': this.onStatusSelect
				}
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} containing the priority and the
	 * complete percentage of the task.
	 * @return {Object} Configuration object for the panel
	 * @private
	 */
	createPriorityCompletePanel: function()
	{
		var importanceStore = {
			xtype: 'jsonstore',
			fields: ['name', 'value'],
			data: Grommunio.common.data.ImportanceFlags.flags
		};

		return {
			xtype: 'panel',
			cls: 'k-priority-complete-panel',
			layout: 'hbox',
			anchor: '100%',
			border: false,
			items: [{
				xtype: 'combo',
				plugins: [ 'grommunio.fieldlabeler' ],
				fieldLabel:_('Priority'),
				labelWidth: 100,
				labelAlign: 'left',
				width: 100,
				editable: false,
				mode: 'local',
				triggerAction: 'all',
				autoSelect: true,
				store: importanceStore,
				displayField: 'name',
				valueField: 'value',
				value: importanceStore.data[1].value,
				name: 'importance',
				listeners:{
					select: this.onImportanceSelect,
					scope: this
				}
			},{
				xtype: 'spacer',
				width: 10
			},{
				xtype: 'grommunio.spinnerfield',
				plugins: [ 'grommunio.fieldlabeler', 'grommunio.percentspinner' ],
				fieldLabel: _('% Complete'),
				labelWidth: 100,
				name: 'percent_complete',
				width: 70,
				minValue: 0,
				defaultValue: 0,
				incrementValue: 0.25,
				maxValue: 1,
				listeners:{
					spin: this.onCompleteSpin,
					change: this.onCompleteSpin,
					scope: this
				}
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} containing the form fields
	 * for setting the reminder information.
	 * @return {Object} Configuration object for the panel with reminder fields
	 * @private
	 */
	createReminderPanel: function()
	{
		return {
			xtype: 'panel',
			cls: 'k-reminder-panel',
			colspan: 2,
			ref: '../reminderPanel',
			autoHeight: true,
			border: false,
			items: [{
				xtype: 'grommunio.compositefield',
				autoHeight: true,
				items: [{
					xtype: 'label',
					text: Grommunio.util.Translations.Label(_('Reminder')),
					width: 125,
					cls: 'k-reminder-label'
				},{
					xtype: 'checkbox',
					ref: '../../../reminderCheckbox',
					name: 'reminder',
					width: 20,
					handler: this.onToggleReminder,
					scope: this
				},{
					xtype:'grommunio.datetimefield',
					ref: '../../../reminderTimeField',
					name: 'reminder_time',
					disabled: true,
					width: 217,
					timeIncrement: container.getSettingsModel().get('grommunio/v1/contexts/task/reminder_time_stepping'),
					listeners:{
						'change': this.onPropertyChange,
						scope: this
					},
					dateFieldConfig: {
						flex: 0
					}
				}]
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} containing the form fields
	 * for setting progress tracking and owner of the task request.
	 * @return {Object} Configuration object for the panel
	 * @private
	 */
	createTaskRequestSettingPanel: function()
	{
		return{
			xtype: 'panel',
			layout: 'hbox',
			border: false,
			ref: 'taskRequestSettingPanel',
			cls: 'k-taskrequestsettings',
			autoHeight: true,
			items: [{
				xtype: 'checkbox',
				boxLabel: _('Track progress'),
				tooltip: _('Keep updated copy of task and receive automated status reports'),
				plugins: 'grommunio.formfieldtooltipplugin',
				name: 'taskupdates',
				width: 200,
				listeners:{
					'change': this.onPropertyChange,
					scope: this
				}
			}, {
				hideLabel: true,
				xtype: 'textfield',
				cls: 'k-ownerfield',
				ref: '../ownerField',
				plugins: [ 'grommunio.fieldlabeler' ],
				fieldLabel: _('Owner'),
				labelWidth: 78,
				autoWidth: true,
				readOnly: true,
				flex: 1,
				name: 'owner',
				listeners:{
					'change': this.onPropertyChange,
					scope: this
				}
			}]
		};
	},

	/**
	 * Create the {@link Ext.Panel Panel} which contains all attachment selection fields
	 * @return {Object} configuration object for the panel containing the attachment fields
	 * @private
	 */
	createAttachmentPanel: function()
	{
		return {
			xtype: 'grommunio.resizablecompositefield',
			hideLabel: true,
			anchor: '100%',
			cls: 'k-field-attachments',
			autoHeight: true,
			ref: 'attachmentPanel',
			items: [{
				xtype: 'grommunio.attachmentbutton',
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
				width: 100,
				text: Grommunio.util.Translations.Label(_('Attachments')),
				autoHeight: true
			},{
				xtype: 'grommunio.attachmentfield',
				plugins: [ 'grommunio.recordcomponentupdaterplugin' ],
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
			minHeight: 180,
			items: [{
				xtype: 'grommunio.editorfield',
				ref: '../editorField',
				hideLabel: true,
				flex: 1,
				useHtml: true,
				readOnly: false,
				listeners: {
					change: this.onBodyChange,
					scope: this
				}
			}]
		};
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
		var taskHistory = record.get('taskhistory');
		var taskState = record.get('taskstate');
		var taskMode = record.get('taskmode');
		var layout = false;
		// Don't show extra info link if task is normal task.
		this.taskExtraInfo.setVisible(taskHistory !== Grommunio.core.mapi.TaskHistory.NONE);

		if ((taskHistory === Grommunio.core.mapi.TaskHistory.ASSIGNED ||
			taskHistory === Grommunio.core.mapi.TaskHistory.DECLINED ||
			taskMode === Grommunio.core.mapi.TaskMode.DECLINE ||
			record.isTaskOrganized()) && contentReset && record.isOpened()) {

			this.taskInfoPanel.setVisible(true);
			this.taskAttachInfo.setVisible(record.get('hasattach'));

			this.editorField.setReadOnly(taskMode !== Grommunio.core.mapi.TaskMode.DECLINE);

			this.recipientPanel.setVisible(false);
			this.taskRequestSettingPanel.setVisible(false);
			this.attachmentPanel.setVisible(false);
			this.datetimePanel.setVisible(false);
			this.subjectPanel.setVisible(false);
			layout = true;
		} else {
			if (contentReset && taskState === Grommunio.core.mapi.TaskState.OWNER_NEW && !record.isTaskRequest()) {
				this.taskExtraInfo.setVisible(false);
				this.taskInfoPanel.setVisible(false);
				this.taskAttachInfo.setVisible(false);
				this.taskRequestSettingPanel.setVisible(false);
				this.recipientPanel.setVisible(false);
				this.editorField.setReadOnly(false);
				this.attachmentPanel.setVisible(true);
				this.datetimePanel.setVisible(true);
				this.subjectPanel.setVisible(true);
				layout = true;
			}
			var startDate = record.get('startdate');
			var startDateUpdate = contentReset || record.isModifiedSinceLastUpdate('startdate') || record.isModifiedSinceLastUpdate('taskhistor');
			if (Ext.isDate(startDate)) {
				startDate = startDate.toUTC(); // The startdate is an UTC representation
			}

			var dueDate = record.get('duedate');
			var dueDateUpdate = contentReset || record.isModifiedSinceLastUpdate('duedate') || record.isModifiedSinceLastUpdate('taskhistory');
			if (Ext.isDate(dueDate)) {
				dueDate = dueDate.toUTC(); // The duedate is an UTC representation
			}

			if (startDateUpdate || dueDateUpdate) {
				this.dateField.getValue().set(startDate, dueDate, true);
			}

			if (contentReset === true || record.isModifiedSinceLastUpdate('taskmode')) {
				switch (record.get('taskmode')) {
					case Grommunio.core.mapi.TaskMode.REQUEST:
						this.recipientPanel.setVisible(true);
						this.taskRequestSettingPanel.setVisible(true);
						break;
					case Grommunio.core.mapi.TaskMode.NOTHING:
					/* falls through */
					default:
						this.recipientPanel.setVisible(false);
						this.taskRequestSettingPanel.setVisible(false);
						this.reminderPanel.setVisible(true);
				}
				layout = true;
			}


			if (contentReset === true) {
				// Check if the store in which the record is located is the public store
				// if it is, then the owner field should be made editable.
				var store = container.getHierarchyStore().getById(record.get('store_entryid'));
				if (store) {
					this.ownerField.setReadOnly(!store.isPublicStore());
				}
			}
		}

		if ( this.editorField.readOnly ){
			this.editorField.getEditor().getEl().set({placeholder: ''});
		} else {
			this.editorField.getEditor().getEl().set({placeholder: _('Type your message here…')});
		}

		if(layout) {
			this.doLayout();
		}
	},

	/**
	 * Function is used to update values of form fields when ever
	 * an updated {@link Grommunio.core.data.IPMRecord record} is received.
	 * @param {Grommunio.core.data.IPMRecord} record The record update the panel with.
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 */
	update: function(record, contentReset)
	{
		this.record = record;
		this.updateUI(record, contentReset);

		// Existing recurring tasks might not yet carry the required due date.
		// Update both the bound field and the client record when opening or
		// refreshing such a task.
		var dateRange = this.dateField.getValue();
		if (this.ensureRecurringTaskDueDate(record, dateRange)) {
			this.updateStartDueDate(record, dateRange);
		}

		this.updatePastDateWarning(record);

		if (contentReset && record.isOpened()) {
			this.editorField.setValue(record.getBody(this.editorField.isHtmlEditor()));
		}

		if(contentReset || record.isModifiedSinceLastUpdate('reminder_time')) {
			// Update reminder
			record.set('flag_due_by', record.get('reminder_time'));
		}

		if (contentReset || record.isModifiedSinceLastUpdate('reminder')) {
			this.reminderTimeField.setDisabled(!record.get('reminder'));
		}

		this.getForm().loadRecord(record);
	},

	/**
	 * Function is used to update values of form fields when ever
	 * an updated {@link Grommunio.core.data.IPMRecord record} is received.
	 * @param {Grommunio.core.data.IPMRecord} record The record update the panel with.
	 */
	updateRecord: function(record)
	{
		var taskHistory = record.get('taskhistory');
		if (taskHistory === Grommunio.core.mapi.TaskHistory.ASSIGNED ||
			taskHistory === Grommunio.core.mapi.TaskHistory.DECLINED ||
			record.isTaskOrganized()) {
			return;
		}

		record.beginEdit();

		this.getForm().updateRecord(record);

		// Update the start & due date
		var dateRange = this.dateField.getValue();
		this.ensureRecurringTaskDueDate(record, dateRange);
		this.updateStartDueDate(record, dateRange);

		// Update the body
		this.onBodyChange(this.editorField.getEditor(), this.editorField.getValue());

		// If user is task owner and task is accepted or updated then
		// set the message action for sending task update notification to assigner.
		if (record.dirty && record.isTaskOwner() && (record.isTaskAccepted() || record.isTaskUpdated())) {
			record.addMessageAction('response_type', Grommunio.core.mapi.TaskMode.UPDATE);
		}

		if (!record.phantom && record.isModified('subject')) {
			record.set('conversation_topic', record.get('subject'));
		}
		record.endEdit();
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
	onPropertyChange: function(field, newValue, oldValue)
	{
		if (!Ext.isEmpty(field.name) && field.validateValue(field.processValue(newValue))) {
			this.record.set(field.name, newValue);
		}
	},

	/**
	 * Event handler which is triggered when priority field
	 * has been changed by the user. It will validate the new value,
	 * and if correct, will apply it to the {@link Grommunio.core.data.IPMRecord record}.
	 * @param {Ext.form.Field} field The {@link Ext.form.Field field} which was changed.
	 * @param {Ext.data.Record} record The data record returned from the underlying store
	 * @param {Number} index The index of the selected item in the dropdown list
	 * @private
	 */
	onImportanceSelect: function(field, record, selectedIndex)
	{
		var newValue = record.get(field.valueField);
		if (!Ext.isEmpty(field.name) && field.validateValue(field.processValue(newValue))) {
			this.record.set(field.name, newValue);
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

		record.beginEdit();
		record.setBody(this.editorField.getValue(), this.editorField.isHtmlEditor());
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
		this.reminderTimeField.setDisabled(!checked);
		this.record.beginEdit();
		this.record.set('reminder', checked);
		if (checked) {
			if (!Ext.isDate(this.record.get('reminder_time'))) {
				var reminderDate = this.record.get('duedate');
				reminderDate = Ext.isDate(reminderDate) ? reminderDate.toUTC() : new Date().add(Date.DAY, 1);
				var time = container.getSettingsModel().get('grommunio/v1/contexts/task/default_reminder_time');

				this.record.set('reminder_time', reminderDate.clearTime(true).add(Date.MINUTE, time));
			}
		} else {
			this.record.set('reminder_time', null);
		}
		this.record.endEdit();
	},

	/**
	 * Event handler which is triggered when status fields
	 * has been changed by the user. It will validate the new value,
	 * and if correct, will apply it to the {@link Grommunio.core.data.IPMRecord record}.
	 * @param {Ext.form.Field} field The {@link Ext.form.Field field} which was changed.
	 * @param {Ext.data.Record} record The data record returned from the underlying store
	 * @param {Number} index The index of the selected item in the dropdown list
	 * @private
	 */
	onStatusSelect: function(field, record, number)
	{
		var newValue = record.get(field.valueField);

		this.record.beginEdit();
		this.record.set(field.name, newValue);

		var complete = newValue === Grommunio.core.mapi.TaskStatus.COMPLETE;
		if(complete){
			this.record.set('complete', true);
			this.record.set('percent_complete', 1);
			this.record.set('date_completed', new Date());
		} else if (newValue === Grommunio.core.mapi.TaskStatus.NOT_STARTED) {
			this.record.set('complete', false);
			this.record.set('percent_complete', 0);
			this.record.set('date_completed', null);
		} else {
			this.record.set('complete', false);

			// When the status is in progress, we reset the percent_complete
			// counts to 75% when it was previously marked as complete,
			// and we set it to 25% when it was previously marked as not started.
			var curComplete = this.record.get('percent_complete');
			if (curComplete === 0) {
				this.record.set('percent_complete', 0.25);
			} else if (curComplete === 1) {
				this.record.set('percent_complete', 0.75);
			}

			this.record.set('date_completed', null);
		}

		// Set flags related properties.
		this.setFlagsProperties(complete);
		this.record.endEdit();
	},

	/**
	 * Event handler which is triggered when status fields
	 * has been changed by the user. It will validate the new value,
	 * and if correct, will apply it to the {@link Grommunio.core.data.IPMRecord record}.
	 * @param {Ext.form.Field} field The {@link Ext.form.Field field} which was spun.
	 * @private
	 */
	onCompleteSpin: function(field)
	{
		var newValue = field.getValue();

		this.record.beginEdit();
		if(newValue >= 0 && newValue < 0.1){
			this.record.set('status', Grommunio.core.mapi.TaskStatus.NOT_STARTED);
			this.record.set('complete', false);
			this.record.set('percent_complete', newValue);
			this.record.set('date_completed', null);
		} else if(newValue >= 0.1 && newValue < 1){
			this.record.set('status', Grommunio.core.mapi.TaskStatus.IN_PROGRESS);
			this.record.set('complete', false);
			this.record.set('percent_complete', newValue);
			this.record.set('date_completed', null);
		} else if(newValue === 1 || newValue > 1){
			this.record.set('status', Grommunio.core.mapi.TaskStatus.COMPLETE);
			this.record.set('complete', true);
			this.record.set('percent_complete', 1); // 100%
			this.record.set('date_completed', new Date());
		}
		this.setFlagsProperties(newValue === 1 || newValue > 1);
		this.record.endEdit();
	},

	/**
	 * Set flags related properties to task record when
	 * percentage complete or status was changed.
	 *
	 * @param {Boolean} complete true if selected record marked as a completed.
	 */
	setFlagsProperties: function (complete)
	{
		this.record.set('flag_icon', complete ? Grommunio.core.mapi.FlagIcon.clear : Grommunio.core.mapi.FlagIcon.red);
		this.record.set('flag_complete_time', complete ? new Date() : null);
		this.record.set('flag_request', complete ? '' : 'Follow up');
		this.record.set('flag_status', complete ? Grommunio.core.mapi.FlagStatus.completed : Grommunio.core.mapi.FlagStatus.flagged);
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
		var dateRange = field.getValue();
		this.ensureRecurringTaskDueDate(this.record, dateRange);
		newRange = dateRange.clone();

		this.updateStartDueDate(this.record, newRange);
		this.updatePastDateWarning(this.record);
	},

	/**
	 * Restore the required due date when it was cleared from a recurring,
	 * non-regenerating task.
	 *
	 * @param {Grommunio.core.data.MAPIRecord} record task record to inspect
	 * @param {Grommunio.core.DateRange} daterange task date range to update
	 * @return {Boolean} true when the date range was changed
	 * @private
	 */
	ensureRecurringTaskDueDate: function(record, daterange)
	{
		// Recurrence details can be absent on the task-list record before the
		// task is opened. Only an explicit zero identifies a non-regenerating
		// recurrence.
		if (!record.get('recurring') || record.get('recurrence_regen') !== 0 ||
			Ext.isDate(daterange.getDueDate())) {
			return false;
		}

		var dueDate = new Date().clearTime(true);
		var startDate = daterange.getStartDate();

		// Keep the range valid if an inconsistent start-only value reaches this
		// safeguard. Clearing the visible due date normally clears the start too.
		if (Ext.isDate(startDate) && startDate.getTime() > dueDate.getTime()) {
			startDate = dueDate.clone();
		}

		daterange.set(startDate, dueDate, true);
		return true;
	},

	/**
	 * Show inline notice when either task start or due date is in the past.
	 * Today is not considered to be in the past.
	 * @param {Grommunio.core.data.MAPIRecord} record task record to inspect
	 * @private
	 */
	updatePastDateWarning: function(record)
	{
		var today = new Date().clearTime(true).getTime();
		var startDate = record.get('startdate');
		var dueDate = record.get('duedate');
		var isPast = function(date) {
			return Ext.isDate(date) && date.toUTC().clearTime(true).getTime() < today;
		};

		this.pastDateWarningPanel.setVisible(isPast(startDate) || isPast(dueDate));
		if (this.rendered) {
			this.doLayout();
		}
	},

	/**
	 * Update the 'startdate' and 'duedate' in the given record from
	 * the given daterange.
	 * @param {Grommunio.core.data.MAPIRecord} record the Record to update
	 * @param {Grommunio.core.DateRange} daterange the Daterange to apply
	 * @private
	 */
	updateStartDueDate: function(record, daterange)
	{
		var startDate = daterange.getStartDate();
		var dueDate = daterange.getDueDate();

		record.beginEdit();

		if(Ext.isDate(startDate)) {
			// The startDate is represented in UTC time,
			// so convert it to local to get the time for the property
			record.set('startdate', startDate.fromUTC());
			record.set('commonstart', startDate.clone());
		} else {
			record.set('startdate', null);
			record.set('commonstart', null);
		}

		if(Ext.isDate(dueDate)) {
			// The dueDate is represented in UTC time,
			// so convert it to local to get the time for the property
			record.set('duedate', dueDate.fromUTC());
			record.set('commonend', dueDate.clone());
		} else {
			record.set('duedate', null);
			record.set('commonend', null);
		}

		record.endEdit();
	}
});

Ext.reg('grommunio.taskgeneraltab', Grommunio.task.dialogs.TaskGeneralTab);
