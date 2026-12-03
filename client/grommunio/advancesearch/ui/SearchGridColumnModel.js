/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * #dependsFile client/grommunio/common/ui/grid/Renderers.js
 */
Ext.namespace('Grommunio.advancesearch.ui');

/**
 * @class Grommunio.advancesearch.ui.SearchGridColumnModel
 * @extends Grommunio.common.ui.grid.ColumnModel
 *
 */
Grommunio.advancesearch.ui.SearchGridColumnModel = Ext.extend(Grommunio.common.ui.grid.ColumnModel, {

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

		this.defaultColumns = this.createDefaultColumns(config);
		this.compactColumns = this.createCompactColumns(config);

		Ext.applyIf(config, {
			columns: this.defaultColumns
		});

		// Switch to compact view if needed
		if (config.useCompactView === true) {
			config.columns = this.compactColumns;
		}

		Grommunio.advancesearch.ui.SearchGridColumnModel.superclass.constructor.call(this, config);
	},

	/**
	 * Create an array of {@link Ext.grid.Column columns} which must be visible within
	 * the default view of this {@link Ext.grid.ColumnModel ColumnModel}.
	 *
	 * @return {Ext.grid.Column[]} The array of columns
	 * @private
	 */
	createDefaultColumns: function (config)
	{
		var grid = config.grid;
		var columns = [{
			id: 'column_icon',
			dataIndex: 'icon_index',
			fixed: true,
			width: 28,
			renderer: Grommunio.common.ui.grid.Renderers.icon,
			preventRowSelection: true
		}, {
			id: 'name',
			sortable: false,
			hideable: false,
			width: 125,
			fixed: true,
			renderer: Grommunio.advancesearch.ui.SearchGridRenderers.nameColumn
		}, {
			id: grid.getId() + '-col0',
			sortable: false,
			hideable: false,
			renderer: Grommunio.advancesearch.ui.SearchGridRenderers.subjectWithBodyColumn
		}, {
			dataIndex: 'hasattach',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.attachment,
			fixed: true
		}];

		columns = columns.concat(this.createAppointmentDateColumns(config), [{
			id: grid.getId() + '-col1',
			dataIndex: 'searchdate',
			header: _('Date'),
			// Wide enough for the localized date-with-time formats
			// (e.g. '17.06.2026 13:44').
			width: 140,
			fixed: true,
			resizable: false,
			sortable: true,
			tooltip: _('Sort by: Date'),
			hideable: false,
			renderer: Grommunio.advancesearch.ui.SearchGridRenderers.dateColumn,
			css: 'padding: 0; margin:0;'
		}, this.createFlagColumn()]);

		return columns;
	},

	/**
	 * Create an array of {@link Ext.grid.Column columns} which must be visible within
	 * the compact view of this {@link Ext.grid.ColumnModel ColumnModel}.
	 *
	 * @return {Ext.grid.Column[]} The array of columns
	 * @private
	 */
	createCompactColumns: function (config)
	{
		var grid = config.grid;
		var columns = [{
			id: 'column_icon',
			dataIndex: 'icon_index',
			fixed: true,
			width: 28,
			renderer: Grommunio.common.ui.grid.Renderers.icon,
			preventRowSelection: true
		}, {
			id: 'name',
			sortable: false,
			hideable: false,
			renderer: Grommunio.advancesearch.ui.SearchGridRenderers.nameColumn
		}, {
			dataIndex: 'hasattach',
			width: 24,
			renderer: Grommunio.common.ui.grid.Renderers.attachment,
			fixed: true
		}];

		columns = columns.concat(this.createAppointmentDateColumns(config), [{
			id: grid.getId() + '-col1',
			dataIndex: 'searchdate',
			header: _('Date'),
			// Wide enough for the localized date-with-time formats
			// (e.g. '17.06.2026 13:44').
			width: 140,
			fixed: true,
			resizable: false,
			sortable: true,
			tooltip: _('Sort by: Date'),
			hideable: false,
			renderer: Grommunio.advancesearch.ui.SearchGridRenderers.dateColumn,
			css: 'padding: 0; margin:0;'
		}, this.createFlagColumn()]);

		return columns;
	},

	/**
	 * Create the appointment date columns when the search was started from a
	 * calendar folder.
	 *
	 * @param {Object} config Configuration of this column model
	 * @return {Ext.grid.Column[]} The appointment date columns, if applicable
	 * @private
	 */
	createAppointmentDateColumns: function(config)
	{
		var folder = config.folder;
		if (!folder || !Ext.isFunction(folder.isCalendarFolder) || !folder.isCalendarFolder()) {
			return [];
		}

		return [{
			header: _('Start Date'),
			dataIndex: 'startdate',
			width: 160,
			fixed: true,
			hideable: false,
			sortable: false,
			renderer: Grommunio.common.ui.grid.Renderers.datetime
		}, {
			header: _('End Date'),
			dataIndex: 'duedate',
			width: 160,
			fixed: true,
			hideable: false,
			sortable: false,
			renderer: Grommunio.common.ui.grid.Renderers.datetime
		}];
	},

	/**
	 * @return {Object} The config for the flag column, used by both views.
	 * @private
	 */
	createFlagColumn: function()
	{
		return {
			header: '<p class="icon_flag">&nbsp;<span class="title">' + _('Flag') + '</span></p>',
			headerCls: 'grommunio-icon-column flag',
			dataIndex: 'flag_due_by',
			width: 24,
			fixed: true,
			sortable: false,
			renderer: Grommunio.common.ui.grid.Renderers.flag
		};
	},

	/**
	 * This will switch the {@link Grommunio.advancesearch.ui.SearchGridColumnModel columnmodel}
	 * configuration to either the compact or extended configuration.
	 *
	 * @param {Boolean} compact True to enable the compact view
	 */
	setCompactView: function(compact)
	{
		if (this.useCompactView !== compact) {
			this.useCompactView = compact;

			if (compact) {
				// Extjs will store the this.columns into this.config after it has constructed
				// all the columns. At that point this.columns consists of the configuration objects,
				// while this.columns consists of all the allocated columns.
				this.defaultColumns = this.config;
				this.columns = this.compactColumns;
			} else {
				this.compactColumns = this.config;
				this.columns = this.defaultColumns;
			}

			this.setConfig(this.columns, false);
		}
	}
});

