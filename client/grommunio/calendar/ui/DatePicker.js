/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.calendar.ui');
/**
* @class Grommunio.calendar.ui.DatePicker
* @extends Ext.DatePicker
* @xtype grommunio.datepicker
* This overridden DatePicker takes the default calendar folder of the user, and displays days in which there are appointments differently.
* Currently the x-date-busy CSS class is applied to these days.
*/
Grommunio.calendar.ui.DatePicker = Ext.extend(Ext.DatePicker, {
	/**
	 * A {@link Grommunio.calendar.data.busytime.BusyTimeStore} store used for keeping appointments (containing only time and busy status)
	 * @property
	 * @type Grommunio.calendar.data.busytime.BusyTimeStore
	 * @private
	 */
	store: undefined,

	/**
	 * Beginning of the current month
	 * @property
	 * @type Date
	 * @private
	 */
	monthStart: undefined,

	/**
	 * End of the current month
	 * @property
	 * @type Date
	 * @private
	 */
	monthEnd: undefined,

	/**
	 * Start of the day which is marked as today
	 * @property
	 * @type Number
	 * @private
	 */
	today: undefined,

	/**
	 * Id of the timer which waits for the next day
	 * @property
	 * @type Number
	 * @private
	 */
	nextDayTimer: undefined,

	/**
	 * constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};
		if(!config.store){
			config.store = new Grommunio.calendar.data.busytime.BusyTimeStore();
		}
		Grommunio.calendar.ui.DatePicker.superclass.constructor.call(this, config);

		this.addEvents(
			/**
			 * @event daychange
			 * Fires when a new day has started.
			 * @param {Grommunio.calendar.ui.DatePicker} picker This date picker
			 */
			'daychange'
		);

		// When the component is destroyed, we have to destroy the store
		this.on('destroy', this.store.destroy, this.store);

		this.today = new Date().clearTime().getTime();

		// Set timer to change highlighted date in date picker
		// after date change during the session
		this.setNextDayTimer();
	},

	/**
	 * Stops the {@link #setNextDayTimer timer} when the component is destroyed.
	 * @private
	 * @override
	 */
	onDestroy: function()
	{
		clearTimeout(this.nextDayTimer);
		Grommunio.calendar.ui.DatePicker.superclass.onDestroy.apply(this, arguments);
	},

	/**
	 * function called after the component has been rendered (right before the 'afterrender' event has fired)
	 * calls {@link #reloadStore}, which loads data from the store
	 * @private
	 */
	afterRender: function()
	{
		Grommunio.calendar.ui.DatePicker.superclass.afterRender.call(this);

		// Attach event handlers
		// When store has finished loading, apply data from newly loaded appointments
		this.mon(this.store, 'load', this.onLoad, this);
	},

	/**
	 * used as a handler for the 'load' event. Invoked when the store has finished loading.
	 * @param {Grommunio.calendar.data.busytime.BusyTimeStore} store The store bound to this datepicker
	 * @param {Ext.data.Record[]} records an array of records loaded
	 * @param {Object} options The loading options specified
	 * @private
	 */
	onLoad: function(store, records, options)
	{
		this.clearCells();
		if (!this.settingIsSet()) {
			return false;
		}

		for (var i = 0, len = this.cells.elements.length; i < len; i++) {
			var cell = Ext.get(this.cells.elements[i]);
			var pickerDate = cell.dom.firstChild.dateValue;
			var foundAppt = false;

			for(var j = 0, len2 = records.length; j < len2; j++){
				var record = records[j];
				var storeDate = record.get('startdate').clearTime(true).getTime();
				if(pickerDate == storeDate && record.get('busystatus') != Grommunio.core.mapi.BusyStatus['FREE']){
					foundAppt=true;
					break;
				}
			}
			if (foundAppt) {
				cell.addClass('x-date-busy');
			} else {
				cell.removeClass('x-date-busy');
			}
		}
	},

	/**
	 * Event handler which is called when the component is made visible
	 * @private
	 */
	onShow: function()
	{
		this.reloadStore(this.cells.first().dom.firstChild.dateValue, this.cells.last().dom.firstChild.dateValue);
		Grommunio.calendar.ui.DatePicker.superclass.onShow.apply(this, arguments);
	},

	/**
	 * Event handler which is called when the component is hidden
	 * @private
	 */
	onHide: function()
	{
		this.store.cancelLoadRequests();
		Grommunio.calendar.ui.DatePicker.superclass.onHide.apply(this, arguments);
	},

	/**
	 * reload the store with date restrictions taken from the first and last cells of the table
	 * @param {Number} startDate beginning date for range in milliseconds
	 * @param {Number} dueDate final date for range in milliseconds
	 * @private
	 */
	reloadStore: function(startDate, dueDate)
	{
		var folder = container.getHierarchyStore().getDefaultFolder('calendar');
		if (folder) {
			this.monthStart = this.value.clone();
			this.monthStart.setDate(1);
			this.monthEnd = this.monthStart.add(Date.MONTH, 1);

			this.store.load({
				actionType: Grommunio.core.Actions['list'],
				params: {
					entryid: folder.get('entryid'),
					store_entryid: folder.get('store_entryid'),
					restriction: {
						startdate: startDate / 1000,
						duedate: dueDate / 1000
					}
				}
			});
		}
	},

	/**
	 * update function called when date has been changed (by clicking on date, through month picker, etc.)
	 * @param {Date} date The newly selected date
	 * @param {Boolean} forceRefresh
	 * @private
	 * @override
	 */
	update: function(date, forceRefresh)
	{
		Grommunio.calendar.ui.DatePicker.superclass.update.call(this, date, forceRefresh);
		if (!this.hidden && this.dateIsChanged(date)) {
			this.reloadStore(this.cells.first().dom.firstChild.dateValue, this.cells.last().dom.firstChild.dateValue);
		}
	},

	/**
	 * check if the passed date is in a different month or year than the current date
	 * @param {Date} date
	 * @return {Boolean}
	 * @private
	 */
	dateIsChanged: function(date)
	{
		var time = date.getTime();
		return (!this.monthStart || !this.monthEnd || time < this.monthStart.getTime() || this.monthEnd.getTime() <= time);
	},

	/**
	 * check whether setting for bolding days with appointments is set
	 * @return {Boolean}
	 * @private
	 */
	settingIsSet: function()
	{
		return container.getSettingsModel().get('grommunio/v1/contexts/calendar/datepicker_show_busy');
	},

	/**
	 * remove highlighting class from all cells
	 * @private
	 */
	clearCells: function()
	{
		this.cells.each(function(c){
			c.removeClass('x-date-busy');
		});
	},

	/**
	 * Function which is Sets a timer to update the highlighted date in the datepicker
	 * after the date has been changed to a new day during a session.
	 */
	setNextDayTimer: function ()
	{
		var now = new Date();
		// a timer which waits for midnight is late after the machine was suspended
		var delay = Math.min(Date.diff(Date.MILLI, now.clearTime(true).add(Date.DAY, 1), now), 60000);

		this.nextDayTimer = Ext.defer(this.onNextDayTimer, delay, this);
	},

	/**
	 * Marks the new day once the day has changed and waits for the next one.
	 * @private
	 */
	onNextDayTimer: function()
	{
		// a printed page goes away without destroying its date pickers
		if (this.rendered && !this.el.dom.ownerDocument.defaultView) {
			return;
		}

		this.setNextDayTimer();

		var today = new Date().clearTime().getTime();
		if (today !== this.today) {
			this.today = today;
			this.markToday();
			this.fireEvent('daychange', this);
		}
	},

	/**
	 * Marks the cell of {@link #today}, and no other, as today.
	 * @private
	 */
	markToday: function()
	{
		if (!this.rendered) {
			return;
		}

		this.cells.each(function(cell) {
			if (cell.dom.firstChild.dateValue === this.today && !cell.hasClass('x-date-disabled')) {
				cell.addClass('x-date-today');
				cell.dom.title = Ext.util.Format.htmlDecode(this.todayText);
			} else if (cell.hasClass('x-date-today')) {
				cell.removeClass('x-date-today');
				cell.dom.title = '';
			}
		}, this);

		if (this.todayBtn) {
			this.todayBtn.setTooltip(String.format(this.todayTip, new Date(this.today).dateFormat(this.format)));
		}
	}
});

Ext.reg('grommunio.datepicker', Grommunio.calendar.ui.DatePicker);
