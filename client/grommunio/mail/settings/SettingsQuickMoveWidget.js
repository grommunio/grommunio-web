/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.mail.settings');

/**
 * @class Grommunio.mail.settings.SettingsQuickMoveWidget
 * @extends Grommunio.settings.ui.SettingsWidget
 * @xtype grommunio.settingsquickmovewidget
 *
 * The {@link Grommunio.settings.ui.SettingsWidget widget} for the folders which the
 * 'Move to Folder' submenu of the mail context menu offers.
 */
Grommunio.mail.settings.SettingsQuickMoveWidget = Ext.extend(Grommunio.settings.ui.SettingsWidget, {
	/**
	 * @cfg {String} foldersSetting The setting which holds the folders
	 */
	foldersSetting: 'grommunio/v1/contexts/mail/quick_move_folders',

	/**
	 * Settings model instance which will be used to get current settings
	 * @property
	 * @type Grommunio.settings.SettingsModel
	 */
	model: undefined,

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};

		Ext.applyIf(config, {
			title: _('Move to Folder'),
			xtype: 'grommunio.settingsquickmovewidget',
			items: [{
				xtype: 'displayfield',
				hideLabel: true,
				value: _('These folders are offered when you right-click a message and choose Move to Folder.')
			}, {
				xtype: 'container',
				layout: 'hbox',
				height: 160,
				style: 'margin-top: 6px;',
				items: [{
					xtype: 'grid',
					ref: '../folderGrid',
					flex: 1,
					height: 160,
					border: true,
					enableHdMenu: false,
					viewConfig: {
						forceFit: true,
						deferEmptyText: false,
						emptyText: '<div class="emptytext">' + _('No folders chosen') + '</div>'
					},
					store: new Ext.data.JsonStore({
						fields: ['entryid', 'display_name'],
						data: []
					}),
					columns: [{
						dataIndex: 'display_name',
						header: _('Folder'),
						renderer: Ext.util.Format.htmlEncode
					}],
					selModel: new Ext.grid.RowSelectionModel({
						singleSelect: true,
						listeners: {
							selectionchange: this.onFolderSelectionChange,
							scope: this
						}
					})
				}, {
					xtype: 'container',
					width: 110,
					height: 160,
					layout: { type: 'vbox', align: 'stretch' },
					defaults: { margins: '0 0 6 10' },
					items: [{
						xtype: 'button',
						text: _('Add') + '...',
						handler: this.onAddFolder,
						scope: this
					}, {
						xtype: 'button',
						text: _('Remove'),
						ref: '../../removeBtn',
						disabled: true,
						handler: this.onRemoveFolder,
						scope: this
					}, {
						xtype: 'button',
						text: _('Move Up'),
						ref: '../../upBtn',
						disabled: true,
						direction: -1,
						handler: this.onMoveFolder,
						scope: this
					}, {
						xtype: 'button',
						text: _('Move Down'),
						ref: '../../downBtn',
						disabled: true,
						direction: 1,
						handler: this.onMoveFolder,
						scope: this
					}]
				}]
			}]
		});

		Grommunio.mail.settings.SettingsQuickMoveWidget.superclass.constructor.call(this, config);
	},

	/**
	 * Event handler for a selection change in the folder list.
	 * @param {Ext.grid.RowSelectionModel} selectionModel The selection model
	 * @private
	 */
	onFolderSelectionChange: function(selectionModel)
	{
		var store = this.folderGrid.getStore();
		var record = selectionModel.getSelected();
		var index = record ? store.indexOf(record) : -1;

		this.removeBtn.setDisabled(!record);
		this.upBtn.setDisabled(index <= 0);
		this.downBtn.setDisabled(index === -1 || index >= store.getCount() - 1);
	},

	/**
	 * Event handler for the 'Add' button. Opens the folder selection dialog.
	 * @private
	 */
	onAddFolder: function()
	{
		Grommunio.hierarchy.Actions.openFolderSelectionContent({
			IPMFilter: 'IPF.Note',
			hideTodoList: true,
			callback: this.onFolderSelected,
			scope: this
		});
	},

	/**
	 * Callback of the folder selection dialog. Adds the folder to the list
	 * unless it is already in there.
	 * @param {Grommunio.hierarchy.data.MAPIFolderRecord} folder The selected folder
	 * @private
	 */
	onFolderSelected: function(folder)
	{
		if (!folder) {
			return;
		}

		var store = this.folderGrid.getStore();
		var entryid = folder.get('entryid');
		var known = store.findBy(function(record) {
			return Grommunio.core.EntryId.compareEntryIds(record.get('entryid'), entryid);
		}) !== -1;

		if (!known) {
			store.loadData([{ entryid: entryid, display_name: folder.getFullyQualifiedDisplayName() }], true);
			this.saveFolders();
		}
	},

	/**
	 * Event handler for the 'Remove' button.
	 * @private
	 */
	onRemoveFolder: function()
	{
		var record = this.folderGrid.getSelectionModel().getSelected();
		if (record) {
			this.folderGrid.getStore().remove(record);
			this.saveFolders();
		}
	},

	/**
	 * Event handler for the 'Move up' and 'Move down' buttons.
	 * @param {Ext.Button} button The button which was clicked
	 * @private
	 */
	onMoveFolder: function(button)
	{
		var selectionModel = this.folderGrid.getSelectionModel();
		var record = selectionModel.getSelected();
		if (!record) {
			return;
		}

		var store = this.folderGrid.getStore();
		var index = store.indexOf(record) + button.direction;
		if (index < 0 || index >= store.getCount()) {
			return;
		}

		store.remove(record);
		store.insert(index, record);
		selectionModel.selectRecords([record]);
		this.saveFolders();
	},

	/**
	 * Write the folders which are in the list into the settings.
	 * @private
	 */
	saveFolders: function()
	{
		if (!this.model) {
			return;
		}

		var entryids = [];
		this.folderGrid.getStore().each(function(record) {
			entryids.push(record.get('entryid'));
		});

		this.model.set(this.foldersSetting, entryids.join(';'));
	},

	/**
	 * Update the view with the new values of the settings model.
	 * @param {Grommunio.settings.SettingsModel} settingsModel The settings to display
	 */
	update: function(settingsModel)
	{
		this.model = settingsModel;

		var hierarchyStore = container.getHierarchyStore();
		var data = [];

		Ext.each((settingsModel.get(this.foldersSetting) || '').split(';'), function(entryid) {
			if (Ext.isEmpty(entryid)) {
				return;
			}

			// Kept when its store is not opened, so it does not drop out of the settings
			var folder = hierarchyStore.getFolder(entryid);
			data.push({
				entryid: entryid,
				display_name: folder ? folder.getFullyQualifiedDisplayName() : _('Unknown folder')
			});
		});

		this.folderGrid.getStore().loadData(data);
		this.onFolderSelectionChange(this.folderGrid.getSelectionModel());
		this.doLayout();
	}
});

Ext.reg('grommunio.settingsquickmovewidget', Grommunio.mail.settings.SettingsQuickMoveWidget);
