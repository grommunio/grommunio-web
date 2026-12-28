/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.common.recurrence.dialogs');

/**
 * @class Grommunio.common.recurrence.dialogs.RecurrencePanel
 * @extends Ext.Panel
 * @xtype grommunio.recurrencepanel
 *
 * Panel that is used to create Recurrences
 */
Grommunio.common.recurrence.dialogs.RecurrencePanel = Ext.extend(Ext.Panel, {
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
			xtype: 'grommunio.recurrencepanel',
			layout: 'form',
			border: false,
			defaults: {
				border: false,
				bodyStyle: 'padding: 8px 10px;',
				style: 'margin-bottom: 6px;'
			},
			items: [
				this.createTimePanel(),
				this.createRecurrencePanel(),
				this.createRangePanel()
			]
		});

		Grommunio.common.recurrence.dialogs.RecurrencePanel.superclass.constructor.call(this, config);
	},

	/**
	 * Creates the Time panel in which the user can select the message time.
	 * @return {Object} The configuration object for the Time
	 * @private
	 */
	createTimePanel: function()
	{
		return {
			xtype: 'panel',
			ref: 'timePanel',
			title: _('Time'),
			layout: {
				type: 'vbox',
				align: 'stretch'
			},
			anchor: '100%',
			height: 120,
			items: [{
				xtype: 'box',
				ref: '../timeperiodLabel',
				cls: 'k-recurrence-duration',
				height: 24,
				autoEl: {
					tag: 'div',
					cn: [
						{ tag: 'span', cls: 'k-recurrence-duration-label' },
						{ tag: 'span', cls: 'k-recurrence-duration-value' }
					]
				}
			},{
				xtype: 'panel',
				layout: 'hbox',
				anchor: '100% 100%',
				border: false,
				bodyStyle: 'background-color: inherit;',
				items: [{
					xtype: 'grommunio.timeperiodfield',
					ref: '../../timeperiodField',
					layout: 'hbox',
					defaultPeriod: 30,
					defaultPeriodType: Date.MINUTE,
					flex: 0.7,
					// The start label holds the column the duration above aligns to
					// (its widest translation is 115px); the end label only has
					// to fit itself.
					startFieldConfig: { labelWidth: 125, width: 228 },
					spacerConfig: {
						// room between the start field and the end label
						width: 24
					},
					listeners: {
						change: this.onDurationChange,
						scope: this
					}
				},{
					xtype: 'spacer',
					width: 5
				},{
					xtype: 'container',
					flex: 0.3,
					border: false,
					style: 'background-color: inherit;',
					items: [{
						xtype: 'checkbox',
						ref: '../../../alldayCheckbox',
						name: 'alldayevent',
						boxLabel: _('All Day Event'),
						handler: this.onToggleAllDay,
						scope: this
					}]
				}]
			}]
		};
	},

	/**
	 * Creates the recurrence recurrence pattern panel, in which the user can configure
	 * the recurrence pattern (daily/weekly/monthly/yearly) for this message.
	 * @return {Object} The configuration object for the Recurrence Pattern
	 * @private
	 */
	createRecurrencePanel: function()
	{
		return {
			xtype: 'panel',
			layout: {
				type: 'hbox',
				align: 'stretch'
			},
			title: _('Recurrence pattern'),
			anchor: '100%',
			height: 190,
			items: [{
				xtype: 'radiogroup',
				ref: '../recurrencePatternSelect',
				width: 130,
				border: false,
				columns: 1,
				items: [{
					boxLabel: _('Daily'),
					name: 'pattern',
					targetId: 'card-daily',
					patternValue: Grommunio.common.recurrence.data.RecurrenceType.DAILY,
					handler: this.onSwitchRecurrenceView,
					scope: this
				},{
					boxLabel: _('Weekly'),
					name: 'pattern',
					targetId: 'card-weekly',
					patternValue: Grommunio.common.recurrence.data.RecurrenceType.WEEKLY,
					handler: this.onSwitchRecurrenceView,
					scope: this
				},{
					boxLabel: _('Monthly'),
					name: 'pattern',
					targetId: 'card-monthly',
					patternValue: Grommunio.common.recurrence.data.RecurrenceType.MONTHLY,
					handler: this.onSwitchRecurrenceView,
					scope: this
				},{
					boxLabel: _('Yearly'),
					name: 'pattern',
					targetId: 'card-yearly',
					patternValue: Grommunio.common.recurrence.data.RecurrenceType.YEARLY,
					handler: this.onSwitchRecurrenceView,
					scope: this
				}]
			},{
				xtype: 'panel',
				ref: '../recurrencePattern',
				layout: 'card',
				flex: 1,
				border: true,
				bodyStyle: 'background-color: inherit; border-style: none none none solid; padding: 0px 10px 0px 10px',
				defaults: {
					border: false,
					bodyStyle: 'background-color: inherit;',
					autoHeight: true
				},
				items: [{
					xtype: 'grommunio.recurrencedailypanel',
					id: 'card-daily'
				},{
					xtype: 'grommunio.recurrenceweeklypanel',
					id: 'card-weekly'
				},{
					xtype: 'grommunio.recurrencemonthlypanel',
					id: 'card-monthly'
				},{
					xtype: 'grommunio.recurrenceyearlypanel',
					id: 'card-yearly'
				}]
			}]
		};
	},

	/**
	 * Creates the recurrence recurrence pattern panel, in which the user can configure
	 * the recurrence range for this message.
	 * @return {Object} The configuration object for the Recurrence Range
	 * @private
	 */
	createRangePanel: function()
	{
		return {
			xtype: 'panel',
			layout: 'column',
			title: _('Range of recurrence'),
			anchor: '100%',
			items: [{
				xtype: 'panel',
				layout: 'form',
				columnWidth: 0.4,
				border: false,
				items: [{
					xtype: 'datefield',
					ref: '../../startDateField',
					name: 'recurrence_start',
					fieldLabel: _('Start'),
					// # TRANSLATORS: See http://docs.sencha.com/extjs/3.4.0/#!/api/Date for the meaning of these formatting instructions
					format: _('d/m/Y'),
					listeners: {
						select: this.onUTCFieldChange,
						change: this.onUTCFieldChange,
						scope: this
					}
				}]
			},{
				xtype: 'panel',
				layout: 'form',
				ref: '../endPatternPanel',
				cls: 'k-recurrence-end-pattern',
				columnWidth: 0.6,
				border: false,
				bodyStyle: 'background-color: inherit;',
				defaults: {
					anchor:'100%',
					border: false,
					bodyStyle: 'background-color: inherit;',
					defaults: {
						height: 30,
						labelWidth: 75
					}
				},
				items: [{
					xtype: 'panel',
					layout: 'hbox',
					items: [{
						xtype: 'radio',
						name: 'recurrence_term',
						endTerm: Grommunio.common.recurrence.data.RecurrenceEnd.NEVER,
						hideLabel: true,
						width: 25,
						listeners: {
							check: this.onSwitchRecurrenceTerm,
							scope: this
						}
					},{
						xtype: 'displayfield',
						value: _('No end date'),
						hideLabel: true
					}]
				},{
					xtype: 'panel',
					layout: 'hbox',
					items: [{
						xtype: 'radio',
						name: 'recurrence_term',
						endTerm: Grommunio.common.recurrence.data.RecurrenceEnd.N_OCCURRENCES,
						hideLabel: true,
						width: 25,
						listeners: {
							check: this.onSwitchRecurrenceTerm,
							scope: this
						}
					},{
						xtype: 'grommunio.compositefield',
						plugins: [ 'grommunio.splitfieldlabeler' ],
						fieldLabel: _('End after {A} occurrences'),
						labelWidth: 170,
						flex: 1,
						items: [{
							xtype: 'grommunio.spinnerfield',
							plugins: [ 'grommunio.numberspinner' ],
							ref: '../../../../endOccurrencesSpinner',
							name: 'recurrence_numoccur',
							labelSplitter: '{A}',
							allowNegative: false,
							minValue: 1,
							width: 65,
							enableKeyEvents: true,
							listeners: {
								change: this.onFieldChange,
								keypress: this.onKeyPress,
								scope: this
							}
						}]
					}]
				},{
					xtype: 'panel',
					layout: 'hbox',
					items: [{
						xtype: 'radio',
						ref: '../../../endByRadio',
						name: 'recurrence_term',
						endTerm: Grommunio.common.recurrence.data.RecurrenceEnd.ON_DATE,
						hideLabel: true,
						width: 25,
						listeners: {
							check: this.onSwitchRecurrenceTerm,
							scope: this
						}
					},{
						xtype: 'grommunio.compositefield',
						plugins: [ 'grommunio.splitfieldlabeler' ],
						fieldLabel: _('End by {A}'),
						labelWidth: 80,
						flex: 1,
						combineErrors: false,
						items: [{
							xtype: 'datefield',
							ref: '../../../../endOnDateField',
							name: 'recurrence_end',
							width: 120,
							labelSplitter: '{A}',
							// # TRANSLATORS: See http://docs.sencha.com/extjs/3.4.0/#!/api/Date for the meaning of these formatting instructions
							format: _('d/m/Y'),
							listeners: {
								select: this.onUTCFieldChange,
								change: this.onUTCFieldChange,
								scope: this
							}
						}]
					}]
				}]
			}]
		};
	},

	/**
	 * Event handler which is fired when either the All Day checkbox has been
	 * checked, or when the timeDuration field has been updated. In both situations
	 * the label belonging to the field will be updated to reflect the new duration.
	 * @private
	 */
	updateDurationLabel: function()
	{
		if (!this.record) {
			return;
		}

		var duration = Math.floor(this.timeperiodField.getValue().getDuration(Date.MINUTE));
		var days = Math.floor(duration / (24 * 60));
		duration %= (24 * 60);
		var hours = Math.floor(duration / 60);
		duration %= 60;
		var minutes = Math.floor(duration);

		// # TRANSLATORS: This informs the user what the exact duration of the appointment is. Where {D} represents the days, {H} the hours and {M} the minutes.
		// # For example: 'Occurrence duration: 1 day 2 hours 45 minutes', or when the appointment is shorter then 1 day: 'Occurrence duration: 1 hour'
		var label = _('Occurrence duration: {D} {H} {M}');
		if (days > 0) {
			label = label.replace('{D}', String.format(ngettext('{0} day', '{0} days', days), days));
		} else {
			label = label.replace('{D} ', '');
		}
		if (hours > 0) {
			label = label.replace('{H}', String.format(ngettext('{0} hour', '{0} hours', hours), hours));
		} else {
			label = label.replace('{H} ', '');
		}
		if (minutes > 0) {
			label = label.replace('{M}', String.format(ngettext('{0} minute', '{0} minutes', minutes), minutes));
		} else {
			label = label.replace('{M}', '');
		}

		this.setDurationLabel(label);
	},

	/**
	 * Writes the duration into its two columns. The string is one sentence, so
	 * its colon is what separates the two; without one it is all value.
	 * @param {String} text The rendered duration sentence
	 * @private
	 */
	setDurationLabel: function(text)
	{
		if (!this.timeperiodLabel || !this.timeperiodLabel.el) {
			return;
		}

		var at = Math.max(text.indexOf(':'), text.indexOf('\uff1a'));
		var label = at < 0 ? '' : text.substr(0, at + 1);
		var value = at < 0 ? text : text.substr(at + 1);

		this.timeperiodLabel.el.child('.k-recurrence-duration-label').update(Ext.util.Format.htmlEncode(label));
		this.timeperiodLabel.el.child('.k-recurrence-duration-value').update(Ext.util.Format.htmlEncode(value.trim()));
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
	 * Event handler which is fired when the recurrence start or end date has
	 * been changed. This will convert the value to the UTC start of the day,
	 * and update the record.
	 * @param {Ext.form.Field} field The field which has changed
	 * @param {Mixed} newValue The new value for the field
	 * @param {Mixed} oldValue The original value for the field
	 * @private
	 */
	onUTCFieldChange: function(field, newValue, oldValue)
	{
		var name = field.getName();
		// The field is represented in UTC time,
		// so convert it to local to get the time for the property
		this.record.set(name, newValue.fromUTC());
		if (name === 'recurrence_end' && (!this.endByRadio || !this.endByRadio.disabled)) {
			Ext.each(this.endPatternPanel.findByType('radio'), function(radio) {
				radio.setValue(radio.endTerm == Grommunio.common.recurrence.data.RecurrenceEnd.ON_DATE);
			});
		}
	},

	/**
	 * Check that a series which ends by a date does not end before it starts.
	 * @return {String} The error to show, or an empty string
	 */
	getEndDateError: function()
	{
		if (this.record.get('recurrence_term') !== Grommunio.common.recurrence.data.RecurrenceEnd.ON_DATE) {
			return '';
		}

		this.endOnDateField.setMinValue(this.startDateField.getValue());
		return this.endOnDateField.validate() ? '' : this.endOnDateField.getActiveError();
	},

	/**
	 * Event handler which is fired when the duration field has been updated.
	 * This will calculate the correct startocc and endocc values, and updates the record.
	 * @param {Ext.form.Field} field The field which has changed
	 * @param {Mixed} newValue The new value for the field
	 * @param {Mixed} oldValue The original value for the field
	 * @private
	 */
	onDurationChange: function(field, newValue, oldValue)
	{
		var startOcc = (newValue.getStartDate().getHours() * 60) + newValue.getStartDate().getMinutes();
		var endOcc = startOcc + newValue.getDuration(Date.MINUTE);

		this.record.beginEdit();
		this.record.set('recurrence_startocc', startOcc);
		this.record.set('recurrence_endocc', endOcc);
		this.record.endEdit();
	},

	/**
	 * Event handler which is fired when the Recurrence End radio button
	 * has been toggled. This will change the recurrence term status.
	 *
	 * @param {Ext.form.Radio} radio The radio which has changed
	 * @param {Boolean} checked True if the radio was checked
	 * @private
	 */
	onSwitchRecurrenceTerm: function(radio, checked)
	{
		if (checked) {
			this.record.set('recurrence_term', radio.endTerm);
		}
	},

	/**
	 * Event handler which is fired when a checkbox has been toggled
	 * to switch the recurrence pattern. This will change the recurrence
	 * pattern panel to the selected type.
	 *
	 * @param {Ext.form.CheckBox} checkbox The checkbox which was changed
	 * @param {Boolean} Checked True if the checkbox was checked
	 * @private
	 */
	onSwitchRecurrenceView: function(checkbox, checked)
	{
		if (checked) {
			this.record.set('recurrence_type', checkbox.patternValue);
			this.recurrencePattern.getLayout().setActiveItem(checkbox.targetId);
			var activePanel = this.recurrencePattern.getLayout().activeItem;
			if (activePanel && Ext.isFunction(activePanel.updateRecord)) {
				activePanel.updateRecord(this.record);
			}
			this.updateRegenerationState(this.record);
			this.recurrencePattern.doLayout();
		}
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
		// When the user already has an appointment that last a more then a day, we should
		// round the end of the occurrences up to a whole number of days.
		var days = Math.ceil(this.timeperiodField.getValue().getDuration(Date.MINUTE) / 1440);

		this.record.beginEdit();
		this.record.set('alldayevent', checked);
		var busyStatus = checked ? container.getSettingsModel().get('grommunio/v1/contexts/calendar/default_allday_busy_status') : Grommunio.core.mapi.BusyStatus.BUSY;
		this.record.set('busystatus', busyStatus);
		this.record.set('recurrence_startocc', 0);
		this.record.set('recurrence_endocc', days * 1440);
		this.record.endEdit();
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
		var isTask = this.isTaskRecord(record);

		if (!isTask && (contentReset === true || record.isModifiedSinceLastUpdate('alldayevent'))) {
			if (record.get('alldayevent')) {
				this.timeperiodField.disable();
			} else {
				this.timeperiodField.enable();
			}
		}

		if (contentReset === true || record.isModifiedSinceLastUpdate('message_class')) {
			this.timePanel.setVisible(!isTask);
			this.alldayCheckbox.setVisible(!isTask);

			layout = true;
		}

		if (layout) {
			this.doLayout();
		}
	},

	/**
	 * Tasks use date-only recurrence and regenerating tasks cannot end on a
	 * fixed date.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record record being edited
	 * @private
	 */
	updateRegenerationState: function(record)
	{
		var regenerating = this.isTaskRecord(record) && !!record.get('recurrence_regen');

		// The recurrence type radios may fire while the nested range controls are
		// still being initialized.
		if (!this.endByRadio || !this.endOnDateField) {
			return;
		}

		this.endByRadio.setDisabled(regenerating);
		this.endOnDateField.setDisabled(regenerating);

		if (regenerating && record.get('recurrence_term') === Grommunio.common.recurrence.data.RecurrenceEnd.ON_DATE) {
			record.set('recurrence_term', Grommunio.common.recurrence.data.RecurrenceEnd.NEVER);
			Ext.each(this.endPatternPanel.findByType('radio'), function(radio) {
				radio.setValue(radio.endTerm === Grommunio.common.recurrence.data.RecurrenceEnd.NEVER);
			});
		}
	},

	/**
	 * @param {Grommunio.core.data.IPMRecord} record record to inspect
	 * @return {Boolean} true for tasks and task-request subclasses
	 * @private
	 */
	isTaskRecord: function(record)
	{
		return record && record.isMessageClass('IPM.Task', true);
	},

	/**
	 * Panel updater. This will initialize all UI components inside the panel with
	 * the data from the {@link Grommunio.core.data.IPMRecord record}.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record The record used to update the panel
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 */
	update: function(record, contentReset)
	{
		this.record = record;
		this.updateUI(record, contentReset);

		var type = record.get('recurrence_type');
		this.recurrencePatternSelect.items.each(function(radio) {
			radio.setValue(radio.patternValue == type);
		});

		var startDate = record.get('recurrence_start');
		if (startDate) {
			// The start date is an UTC representation
			startDate = startDate.toUTC();
		} else {
			startDate = new Date().clearTime();
		}
		var endDate = record.get('recurrence_end');
		if (endDate) {
			// The end date is an UTC representation
			endDate = endDate.toUTC();
		} else {
			endDate = startDate.clone();
		}
		this.startDateField.setValue(startDate);
		this.endOnDateField.setMinValue(startDate.clearTime(true));
		if (!this.isTaskRecord(record)) {
			var startOcc = record.get('recurrence_startocc');
			var endOcc = record.get('recurrence_endocc');

			// Construct times on the first day of the year to remain DST safe.
			var startTime = new Date().clearTime();
			startTime.setDate(1);
			startTime.setMonth(0);
			startTime.setHours(startOcc / 60);
			startTime.setMinutes(startOcc % 60);

			var endTime = new Date().clearTime();
			endTime.setDate(1);
			endTime.setMonth(0);
			endTime.setHours(endOcc / 60);
			endTime.setMinutes(endOcc % 60);

			this.timeperiodField.getValue().set(startTime, endTime);

			if(contentReset === true || record.isModifiedSinceLastUpdate('recurrence_startocc') || record.isModifiedSinceLastUpdate('recurrence_endocc')) {
				this.updateDurationLabel();
			}
		}

		var endTerm = record.get('recurrence_term');
		Ext.each(this.endPatternPanel.findByType('radio'), function(radio) {
			radio.setValue(radio.endTerm == endTerm);
		});
		this.updateRegenerationState(record);
		endTerm = record.get('recurrence_term');

		switch (endTerm) {
			case Grommunio.common.recurrence.data.RecurrenceEnd.NEVER:
				// Only apply default values at the first update
				if (contentReset === true) {
					this.endOccurrencesSpinner.setValue(10);
				}
				if (contentReset === true || (record.isModifiedSinceLastUpdate('recurrence_start') && startDate > this.endOnDateField.getValue())) {
					this.endOnDateField.setValue(startDate.clearTime(true));
				}
				break;
			case Grommunio.common.recurrence.data.RecurrenceEnd.N_OCCURRENCES:
				// Only apply default values at the first update
				if (contentReset === true || record.isModifiedSinceLastUpdate('recurrence_numoccur')) {
					this.endOccurrencesSpinner.setValue(record.get('recurrence_numoccur'));
				}
				if (contentReset === true || (record.isModifiedSinceLastUpdate('recurrence_start') && startDate > this.endOnDateField.getValue())) {
					this.endOnDateField.setValue(startDate.clearTime(true));
				}
				break;
			case Grommunio.common.recurrence.data.RecurrenceEnd.ON_DATE:
				// Only apply default values at the first update
				if (contentReset === true) {
					this.endOccurrencesSpinner.setValue(10);
				}
				if (contentReset === true || record.isModifiedSinceLastUpdate('recurrence_end')) {
					this.endOnDateField.setValue(endDate.clearTime(true));
				}
				break;
		}
		this.endOnDateField.validate();

		if (!this.isTaskRecord(record)) {
			this.alldayCheckbox.setValue(record.get('alldayevent'));
		}
	},

	/**
	 * Record updater. This will update the record with all data from the UI components
	 * inside the Panel.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record The record to update
	 * @private
	 */
	updateRecord: function(record)
	{
		record.beginEdit();

		var pattern = this.recurrencePatternSelect.getValue();
		if (pattern) {
			record.set('recurrence_type', pattern.patternValue);
		} else {
			record.set('recurrence_type', Grommunio.common.recurrence.data.RecurrenceType.NONE);
		}

		// The start is represented in UTC time,
		// so convert it to local to get the time for the property
		record.set('recurrence_start', this.startDateField.getValue().fromUTC());

		Ext.each(this.endPatternPanel.findByType('radio'), function(radio) {
			if (radio.getValue()) {
				record.set('recurrence_term', radio.endTerm);
				return false;
			}
		});

		switch (record.get('recurrence_term')) {
			case Grommunio.common.recurrence.data.RecurrenceEnd.NEVER:
				record.set('recurrence_numoccur', undefined);
				// The end is represented in UTC time,
				// so convert it to local to get the time for the property
				record.set('recurrence_end', new Date('Jan 01 4501').fromUTC());
				break;
			case Grommunio.common.recurrence.data.RecurrenceEnd.N_OCCURRENCES:
				record.set('recurrence_numoccur', this.endOccurrencesSpinner.getValue());
				// The end is represented in UTC time,
				// so convert it to local to get the time for the property
				record.set('recurrence_end', new Date('Jan 01 4501').fromUTC());
				break;
			case Grommunio.common.recurrence.data.RecurrenceEnd.ON_DATE:
				record.set('recurrence_numoccur', undefined);
				// The end is represented in UTC time,
				// so convert it to local to get the time for the property
				record.set('recurrence_end', this.endOnDateField.getValue().fromUTC());
				break;
		}

		if (this.isTaskRecord(record)) {
			record.set('recurrence_startocc', 0);
			record.set('recurrence_endocc', 0);
			// TaskRecurrence uses the current task dates and completion state when
			// applying a new recurrence pattern, even when those values were not
			// edited in the task form itself.
			record.set('startdate', record.get('startdate'), true);
			record.set('duedate', record.get('duedate'), true);
			record.set('complete', record.get('complete'), true);
			record.endEdit();
			return;
		}

		// The recurrence_start and the time values might have changed, time
		// to update the appointment data now as well.
		record.set('alldayevent', this.alldayCheckbox.getValue());

		var timeRange = this.timeperiodField.getValue();
		var startOcc = (timeRange.getStartDate().getHours() * 60) + timeRange.getStartDate().getMinutes();
		var endOcc = startOcc + timeRange.getDuration(Date.MINUTE);

		record.set('recurrence_startocc', startOcc);
		record.set('recurrence_endocc', endOcc);

		var startDate = this.startDateField.getValue();
		var dueDate = startDate.clone();

		// Small workaround for allday appointments, in Brasil the DST occurs at 00:00,
		// which means for allday events, that we might think the appointment should start
		// at 01:00, but that might be because that is the start of the actual day. Hence
		// we need to correct the startOcc here for that.
		if (record.get('alldayevent') && startDate.clearTime(true).getTime() === startDate.getTime()) {
			var offset = startDate.getHours() * 60;
			startOcc -= offset;
			endOcc -= offset;
		}

		startDate = startDate.add(Date.MINUTE, startOcc);
		record.set('startdate', startDate);
		record.set('commonstart', startDate);

		dueDate = dueDate.add(Date.MINUTE, endOcc);
		record.set('duedate', dueDate);
		record.set('commonend', dueDate);

		record.endEdit();
	},

	/**
	 * Event is fired when keypress event is fired on recurrence_numoccur field,
	 * e.g. the user enters the number of the occurrences manually.
	 * @param {HtmlElement} element The target of the event
	 * @param {Ext.EventObject} event The Ext.EventObject encapsulating the DOM event
	 */
	onKeyPress: function(element, event)
	{
		Ext.each(this.endPatternPanel.findByType('radio'), function(radio) {
			radio.setValue(radio.endTerm == Grommunio.common.recurrence.data.RecurrenceEnd.N_OCCURRENCES);
		});
	}
});

Ext.reg('grommunio.recurrencepanel', Grommunio.common.recurrence.dialogs.RecurrencePanel);
