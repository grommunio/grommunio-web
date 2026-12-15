/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * #dependsFile client/grommunio/common/ui/grid/Renderers.js
 */
Ext.namespace('Grommunio.mail.ui');

/**
 * @class Grommunio.mail.ui.MailGridColumnModel
 * @extends Grommunio.common.ui.grid.ColumnModel
 *
 * The {@link Grommunio.mail.ui.MailGridColumnModel MailGridColumnModel}
 * is the default {@link Ext.grid.ColumnModel ColumnModel} containing two
 * different sets of {@link Ext.grid.Column columns}. The first set contains
 * all {@link Ext.grid.Column columns} which should be available in the
 * {@link Grommunio.mail.ui.MailGrid MailGrid} (either hidden by default,
 * or directly visible). For a more compact view, a more compact set is
 * provided. Switching between the two sets can be done using
 * {@link Grommunio.mail.ui.MailGridColumnModel.useCompactView useCompactView}
 * during configuration, or {@link Grommunio.mail.ui.MailGridColumnModel.setCompactView setCompactView}
 * when the {@link Grommunio.mail.ui.MailGridColumnModel MailGridColumnModel} is already active.
 */
Grommunio.mail.ui.MailGridColumnModel = Ext.extend(Grommunio.common.ui.grid.ColumnModel, {
	/**
	 * @cfg {Boolean} useCompactView If true the compact column model will be
	 * used by default. Otherwise the default column model will be used which
	 * contains all possible columns.
	 */
	useCompactView: false,
	/**
	 * @constructor
	 * @param config Configuration structure
	 */
	constructor: function(config)
	{
		config = config || {};

		this.defaultColumns = this.createDefaultColumns();
		this.compactColumns = this.createCompactColumns();

		// Insertion point to allow more columns
		var insertColumns = container.populateInsertionPoint('context.mail.griddefaultcolumn', this) || [];
		this.defaultColumns = this.defaultColumns.concat(insertColumns);
		this.compactColumns = this.compactColumns.concat(insertColumns);

		Ext.applyIf(config, {
			columns: this.defaultColumns,
			defaults: {
				sortable: true
			}
		});

		// Switch to compact view if needed
		if (config.useCompactView === true) {
			config.columns = this.compactColumns;
		}

		Grommunio.mail.ui.MailGridColumnModel.superclass.constructor.call(this, config);
	},

	/**
	 * Create an array of {@link Ext.grid.Column columns} which must be visible within
	 * the default view of this {@link Ext.grid.ColumnModel ColumnModel}.
	 *
	 * @return {Ext.grid.Column[]} The array of columns
	 * @private
	 */
	createDefaultColumns: function()
	{
		return [{
			id: 'column_icon',
			header: '<p class="icon_index">&nbsp;<span class="title">' + _('Icon') + '</span></p>',
			headerCls: 'grommunio-icon-column icon',
			dataIndex: 'icon_index',
			width: 24,
			hideable: !container.isEnabledConversation(),
			renderer: Grommunio.common.ui.grid.Renderers.icon,
			fixed: true,
			preventColSwitch: container.isEnabledConversation(),
			tooltip: _('Sort by: Icon'),
			preventRowSelection: true
		},{
			header: '<p class="icon_importance">&nbsp;<span class="title">' + _('Importance') + '</span></p>',
			headerCls: 'grommunio-icon-column importance',
			dataIndex: 'importance',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.importance,
			fixed: true,
			tooltip: _('Sort by: Importance')
		},{
			header: '<p class="icon_paperclip">&nbsp;<span class="title">' + _('Attachment') + '</span></p>',
			headerCls: 'grommunio-icon-column attachment',
			dataIndex: 'hasattach',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.attachment,
			fixed: true,
			tooltip: _('Sort by: Attachment')
		},{
			header: _('From'),
			dataIndex: 'sent_representing_name',
			width: 100,
			renderer: Grommunio.common.ui.grid.Renderers.sender,
			tooltip: _('Sort by: From'),
			groupRenderer:this.groupHeaderBySender
		},{
			header: _('To'),
			dataIndex: 'display_to',
			width: 320,
			renderer: Grommunio.common.ui.grid.Renderers.to,
			tooltip: _('Sort by: To')
		},{
			header: _('Subject'),
			dataIndex: 'subject',
			width: 400,
			renderer: Grommunio.common.ui.grid.Renderers.subject,
			tooltip: _('Sort by: Subject')
		},{
			header: _('Categories'),
			dataIndex: 'categories',
			width: 160,
			renderer: Grommunio.common.ui.grid.Renderers.categories,
			tooltip: _('Sort by: Categories')
		},{
			header: _('Received'),
			dataIndex: 'message_delivery_time',
			width: 160,
			// Setting the renderer with createDelegate to be able to pass a meta object to the renderer.
			// This way we can add a css-class to the element (used by Selenium tests)
			renderer: Grommunio.common.ui.grid.Renderers.datetime.createDelegate(null, [{css: 'mail-received'}], true),
			tooltip: _('Sort by: Received'),
			groupRenderer: this.groupHeaderByDate.createDelegate(this, ['message_delivery_time'], 0)
		},{
			header: _('Sent'),
			dataIndex: 'client_submit_time',
			width: 160,
			// Setting the renderer with createDelegate to be able to pass a meta object to the renderer.
			// This way we can add a css-class to the element (used by Selenium tests)
			renderer: Grommunio.common.ui.grid.Renderers.datetime.createDelegate(null, [{css: 'mail-sent'}], true),
			tooltip: _('Sort by: Sent'),
			groupRenderer : this.groupHeaderByDate.createDelegate(this, ['client_submit_time'], 0)
		},{
			header: _('Scheduled'),
			dataIndex: 'deferred_send_time',
			width: 160,
			// Setting the renderer with createDelegate to be able to pass a meta object to the renderer.
			// This way we can add a css-class to the element (used by Selenium tests)
			renderer: Grommunio.common.ui.grid.Renderers.datetime.createDelegate(null, [{css: 'mail-sent'}], true),
			tooltip: _('Sort by: Scheduled'),
			groupRenderer : this.groupHeaderByDate.createDelegate(this, ['deferred_send_time'], 0)
		},{
			header: _('Modified'),
			dataIndex: 'last_modification_time',
			width: 160,
			// Setting the renderer with createDelegate to be able to pass a meta object to the renderer.
			// This way we can add a css-class to the element (used by Selenium tests)
			renderer: Grommunio.common.ui.grid.Renderers.datetime.createDelegate(null, [{css: 'mail-modified'}], true),
			hidden: true,
			tooltip: _('Sort by: Modified'),
			groupRenderer : this.groupHeaderByDate.createDelegate(this, ['last_modification_time'], 0)
		},{
			header: _('Size'),
			dataIndex: 'message_size',
			width: 80,
			renderer: Grommunio.common.ui.grid.Renderers.size,
			tooltip: _('Sort by: Size'),
			groupRenderer: this.groupHeaderBySize
		},{
			header: '<p class="icon_flag">&nbsp;<span class="title">' + _('Flag') + '</span></p>',
			headerCls: 'grommunio-icon-column flag',
			dataIndex: 'flag_due_by',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.flag,
			fixed: true,
			tooltip: _('Sort by: flag')
		}];
	},

	/**
	 * Create an array of {@link Ext.grid.Column columns} which must be visible within
	 * the compact view of this {@link Ext.grid.ColumnModel ColumnModel}.
	 *
	 * @return {Ext.grid.Column[]} The array of columns
	 * @private
	 */
	createCompactColumns: function()
	{
		return [{
			header: '<p class="icon_index">&nbsp;<span class="title">' + _('Icon') + '</span></p>',
			dataIndex: 'icon_index',
			headerCls: 'grommunio-icon-column icon',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.icon,
			fixed: true,
			hideable: !container.isEnabledConversation(),
			preventColSwitch: container.isEnabledConversation(),
			tooltip: _('Sort by: Icon'),
			preventRowSelection: true
		},{
			header: _('From'),
			dataIndex: 'sent_representing_name',
			width: 160,
			renderer: Grommunio.common.ui.grid.Renderers.sender,
			tooltip: _('Sort by: From'),
			groupRenderer:this.groupHeaderBySender
		},{
			header: _('To'),
			dataIndex: 'display_to',
			width: 160,
			renderer: Grommunio.common.ui.grid.Renderers.to,
			tooltip: _('Sort by: To')
		},{
			header: _('Received'),
			dataIndex: 'message_delivery_time',
			width: 160,
			// Setting the renderer with createDelegate to be able to pass a meta object to the renderer.
			// This way we can add a css-class to the element (used by Selenium tests)
			renderer: Grommunio.common.ui.grid.Renderers.datetime.createDelegate(null, [{css: 'mail-received'}], true),
			tooltip: _('Sort by: Received'),
			groupRenderer: this.groupHeaderByDate.createDelegate(this, ['message_delivery_time'], 0)
		},{
			header: _('Sent'),
			dataIndex: 'client_submit_time',
			width: 160,
			// Setting the renderer with createDelegate to be able to pass a meta object to the renderer.
			// This way we can add a css-class to the element (used by Selenium tests)
			renderer: Grommunio.common.ui.grid.Renderers.datetime.createDelegate(null, [{css: 'mail-sent'}], true),
			tooltip: _('Sort by: Sent'),
			groupRenderer: this.groupHeaderByDate.createDelegate(this, ['client_submit_time'], 0)
		},{
			header: _('Scheduled'),
			dataIndex: 'deferred_send_time',
			width: 160,
			// Setting the renderer with createDelegate to be able to pass a meta object to the renderer.
			// This way we can add a css-class to the element (used by Selenium tests)
			renderer: Grommunio.common.ui.grid.Renderers.datetime.createDelegate(null, [{css: 'mail-sent'}], true),
			tooltip: _('Sort by: Scheduled'),
			groupRenderer: this.groupHeaderByDate.createDelegate(this, ['deferred_send_time'], 0)
		},{
			header: _('Modified'),
			dataIndex: 'last_modification_time',
			width: 160,
			sortable: true,
			// Setting the renderer with createDelegate to be able to pass a meta object to the renderer.
			// This way we can add a css-class to the element (used by Selenium tests)
			renderer: Grommunio.common.ui.grid.Renderers.datetime.createDelegate(null, [{css: 'mail-modified'}], true),
			tooltip: _('Sort by: Modified'),
			groupRenderer: this.groupHeaderByDate.createDelegate(this, ['last_modification_time'], 0)
		},{
			header: _('Size'),
			dataIndex: 'message_size',
			width: 80,
			hidden: true,
			renderer: Grommunio.common.ui.grid.Renderers.size,
			tooltip: _('Sort by: Size'),
			groupRenderer: this.groupHeaderBySize
		},{
			header: '<p class="icon_importance">&nbsp;<span class="title">' + _('Importance') + '</span></p>',
			headerCls: 'grommunio-icon-column importance',
			dataIndex: 'importance',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.importance,
			fixed: true,
			tooltip: _('Sort by: Importance')
		},{
			header: '<p class="icon_paperclip">&nbsp;<span class="title">' + _('Attachment') + '</span></p>',
			headerCls: 'grommunio-icon-column attachment',
			dataIndex: 'hasattach',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.attachment,
			fixed: true,
			tooltip: _('Sort by: Attachment')
		},{
			header: '<p class="icon_flag">&nbsp;<span class="title">' + _('Flag') + '</span></p>',
			headerCls: 'grommunio-icon-column flag',
			dataIndex: 'flag_due_by',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.flag,
			fixed: true,
			tooltip: _('Sort by: flag')
		},{
			// A sort handle, not a data column: compact view already shows the
			// categories as chips in the row body, so the cells stay empty and
			// the column is hidden until switched on from the header menu.
			// Saved column state is keyed by column id, which defaults to the
			// ordinal position. The column is appended so the other columns keep
			// their ids, and its own fixed id keeps a layout saved before it
			// existed from applying a plugin column's entry to it.
			id: 'categories',
			header: '<p class="icon_categories">&nbsp;<span class="title">' + _('Categories') + '</span></p>',
			headerCls: 'grommunio-icon-column categories',
			dataIndex: 'categories',
			width: 24,
			hidden: true,
			fixed: true,
			renderer: function() { return ''; },
			tooltip: _('Sort by: Categories')
		}];
	},

	/**
	 * This will switch the {@link Grommunio.mail.ui.MailGridColumnModel columnmodel}
	 * configuration to either the compact or extended configuration.
	 *
	 * @param {Boolean} compact True to enable the compact view
	 */
	setCompactView: function(compact)
	{
		var name;
		var isEnabledConversation = container.isEnabledConversation();
		if(compact) {
			name = isEnabledConversation ? 'conversation_compact' : 'compact';
		} else {
			name = isEnabledConversation ? 'conversation_default' : 'default';
		}

		if (this.useCompactView !== compact || this.name !== name) {
			this.useCompactView = compact;

			if (compact) {
				// Extjs will store the this.columns into this.config after it has constructed
				// all the columns. At that point this.columns consists of the configuration objects,
				// while this.columns consists of all the allocated columns.
				if (this.name !== "conversation_compact" && this.name !== 'compact') {
					this.defaultColumns = this.config;
				}
				this.columns = this.compactColumns;
			} else {
				if (this.name !== "conversation_default" && this.name !== 'default') {
					this.compactColumns = this.config;
				}
				this.columns = this.defaultColumns;
			}

			this.name = name;
			this.setConfig(this.columns, false);

			if (!compact && isEnabledConversation) {
        this.updateRenderer('subject', Grommunio.common.ui.grid.Renderers.body);
      }
    }
	},

	/**
	 * Function which will change a renderer for the given column dataIndex.
	 * @param {String} dataIndex dataIndex of column whose renderer needs to be changed.
	 * @param {Grommunio.common.ui.grid.Renderers} renderer which should be applied on column.
	 */
	updateRenderer: function (dataIndex, renderer)
	{
		var colIndex = this.findColumnIndex(dataIndex);
		this.setRenderer(colIndex, renderer);
	},

	/**
	 * Function which prepare the title for the grouping header based on the given sender name.
	 * @param {String} sender The sender which is used to the header.
	 * @return {String} formatted title for the grouping headers.
	 */
	groupHeaderBySender: function(sender)
	{
		return Ext.isEmpty(sender) ? _('Unknown') : sender;
	},

	/**
	 * Function which prepare the title for the grouping header based on the given date.
	 *
	 * @param {String} type The index property for the column
	 * @param {Ext.Date} date The date which is used to format the header.
	 * @param {undefined} unused Unused argument (weirdness by ExtJS)
	 * @param {Grommunio.core.data.MAPIRecord} record The record for which the group header is requested
	 * @return {String} formatted title for the grouping headers.
	 */
	groupHeaderByDate: function (type, date, unused, record)
	{
		// Keep all expanded conversation rows inside the period of their header.
		if (record?.conversationHeaderId) {
			var header = record.getStore()?.getHeaderRecordFromItem(record);
			if (header) {
				date = header.get(type);
			}
		}

		if (!Ext.isDate(date)) {
			return _('Older');
		}

		var recordDate = date.clone().setToNoon();
		var today = new Date().setToNoon();
		if (recordDate.getTime() === today.getTime()) {
			return _('Today');
		}

		if (recordDate.getTime() === today.add(Date.DAY, -1).getTime()) {
			return _('Yesterday');
		}

		// Current week.
		var weekStart = container.getSettingsModel().get('grommunio/v1/main/week_start');
		var startDateOfCurrentWeek;
		if (today.getDay() < weekStart) {
			startDateOfCurrentWeek = today.getPreviousWeekDay(weekStart);
		} else {
			var day = (today.getDay() - weekStart ) * -1;
			startDateOfCurrentWeek = today.add(Date.DAY, day);
		}

		var lastDateOfCurrentWeek = startDateOfCurrentWeek.add(Date.DAY, 6);
		if (recordDate.between(startDateOfCurrentWeek,lastDateOfCurrentWeek)) {
			return recordDate.format('l');
		}

		// Previews week
		var firstDateOfLastWeek = startDateOfCurrentWeek.add(Date.DAY, -7);
		var lastDateOfLastWeek = firstDateOfLastWeek.add(Date.DAY, 7);
		if (recordDate.between(firstDateOfLastWeek, lastDateOfLastWeek)) {
			return _('Last Week');
		}

		// Previews Two week
		var firstDateOfTwoWeek = firstDateOfLastWeek.add(Date.DAY, -7);
		if (recordDate.between(firstDateOfTwoWeek, firstDateOfLastWeek)) {
			return _('Two Weeks Ago');
		}

		// Previews Third week
		var firstDateOfThirdWeek = firstDateOfTwoWeek.add(Date.DAY, -7);
		if (recordDate.between(firstDateOfThirdWeek, firstDateOfTwoWeek)) {
			return _('Three Weeks Ago');
		}

		// Last Months
		var firstDateOfLastMonth = today.add(Date.MONTH, -1).getFirstDateOfMonth();
		if (recordDate.between(firstDateOfLastMonth, firstDateOfThirdWeek)) {
			return _('Last Month');
		}

		return _('Older');
	},

	/**
	 * Function which prepare the title for the grouping header based on the given size.
	 * @param {Number} size The size of mail which is used to format the header.
	 * @return {String} formatted title for grouping headers.
	 */
	groupHeaderBySize: function (size)
	{
		if (size <= 1024 * 50) {
			return _('Small') + ' - 50kb';
		} else if (size >= 1024 * 50 && size <= 1024 * 500 ) {
			return _('Medium') + ' 50kb - 500kb';
		} else if (size >= 1024 * 500 && size <= 1024 * 5120) {
			return _('Large') + ' 500kb - 5mb';
		} else if (size >= 1024 * 5120 && size <= 1024 * 20480) {
			return _('Very large') + ' 5mb - 20mb';
		}

		return _('Huge') + ' + 20mb';
	}
});
