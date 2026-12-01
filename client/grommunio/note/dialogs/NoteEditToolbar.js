/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.note.dialogs');

/**
 * @class Grommunio.note.dialogs.NoteEditToolbar
 * @extends Grommunio.core.ui.ContentPanelToolbar
 * @xtype grommunio.noteedittoolbar
 *
 * this class is used to create/view note edit panel
 */
Grommunio.note.dialogs.NoteEditToolbar = Ext.extend(Grommunio.core.ui.ContentPanelToolbar, {
	// Insertion points for this class
	/**
	 * @insert context.note.noteeditcontentpanel.toolbar.actions
	 * Insertion point for the Actions buttons in the Note Edit Toolbar
	 * @param {Grommunio.note.dialogs.NoteEditToolbar} toolbar This toolbar
	 */
	/**
	 * @insert context.note.noteeditcontentpanel.toolbar.options
	 * Insertion point for the Options buttons in the Note Edit Toolbar
	 * @param {Grommunio.note.dialogs.NoteEditToolbar} toolbar This toolbar
	 */

	/**
	 * @constructor
	 * @param config Configuration structure
	 */
	constructor: function(config)
	{
		config = config || {};

		config.plugins = Ext.value(config.plugins, []);
		config.plugins.push('grommunio.recordcomponentupdaterplugin');

		Ext.applyIf(config, {
			insertionPointBase: 'context.note.noteeditcontentpanel',

			actionItems: this.createActionButtons()
		});

		Grommunio.note.dialogs.NoteEditToolbar.superclass.constructor.call(this, config);
	},

	/**
	 * Function will create buttons for top toolbar and it will be
	 * attached to grommunio.contentpaneltoolbar
	 * @return {Array} array consist of buttons for note edit dialog
	 */
	createActionButtons: function()
	{
		return [{
			//Save button
			xtype: 'button',
			ref: 'saveBtn',
			text: _('Save'),
			overflowText: _('Save'),
			tooltip: _('Save') + Grommunio.core.KeyMapMgr.formatShortcutHint('Ctrl + S', true),
			cls: 'grommunio-action',
			iconCls: 'icon_save_white',
			handler: this.onSaveButton,
			scope: this
		}, {
			//Delete button
			xtype: 'button',
			ref: 'deleteBtn',
			overflowText: _('Delete'),
			tooltip: _('Delete'),
			cls: 'tb-notes-btn-delete',
			iconCls: 'icon_delete',
			handler: this.onDeleteButton,
			scope: this
		},{
			//Categories button
			xtype: 'button',
			overflowText: _('Set Category'),
			tooltip: _('Open the categories dialog'),
			cls: 'tb-notes-btn-categories',
			iconCls: 'icon_categories',
			handler: this.onOpenCategories,
			scope: this
		}, {
			xtype: 'button',
			overflowText: _('Print'),
			tooltip: _('Print note'),
			cls: 'tb-notes-btn-print',
			iconCls: 'icon_print',
			handler: this.onPrintRecord,
			scope: this
		}, {
			xtype: 'combo',
			width: 130,
			fieldLabel: _('Color'),
			overflowText: _('Color'),
			ref: 'colorCombo',
			cls: 'tb-notes-combo-color',
			store: {
				xtype: 'arraystore',
				fields: ['icon_index', 'name', 'color'],
				data: [ [768, _("Blue"), 'blue'],[769, _("Green"), 'green'],[770, _("Pink"), 'pink'],[771, _("Yellow"), 'yellow'],[772, _("White"), 'white']]
			},
			displayField: 'name',
			valueField: 'icon_index',
			mode: 'local',
			editable: false,
			triggerAction: 'all',
			tpl: new Ext.XTemplate(
				'<tpl for="."><div class="x-combo-list-item">',
					'<span class="k-note-dot k-note-dot-{color}"></span>{name:htmlEncode}',
				'</div></tpl>'
			),
			listeners: {
				select: this.onComboSelect,
				afterrender: this.onColorComboRender,
				scope: this
			},
			plugins: [ 'grommunio.fieldlabeler' ]
		}];
	},

	/**
	 * Event handler when the "Save" button has been pressed.
	 * This will {@link Grommunio.core.data.RecordContentPanel#saveRecord save} the given record.
	 *
	 * @param {Ext.Button} button The button which has been pressed
	 * @private
	 */
	onSaveButton: function()
	{
		this.dialog.saveRecord();
	},

	/**
	 * Event handler when the "Delete" button has been pressed.
	 * This will {@link Grommunio.core.data.RecordContentPanel#deleteRecord delete} the given record.
	 *
	 * @param {Ext.Button} button The button which has been pressed
	 * @private
	 */
	onDeleteButton: function()
	{
		this.dialog.deleteRecord();
	},

	/**
	 * Handler for Note dialogbox's toolbar's comboxe's select event
	 * @param {Object} form UI form object
	 * @param {Object} record object. this is not selected record.
	 * @param {Number} selected index of combo box
	 * @private
	 */
	/**
	 * Adds the swatch showing the selected colour in front of the field.
	 * @param {Ext.form.ComboBox} combo The colour combo
	 * @private
	 */
	onColorComboRender: function(combo)
	{
		this.colorDot = combo.wrap.createChild({ tag: 'span', cls: 'k-note-dot k-theme-combo-dot' });
		combo.wrap.addClass('k-theme-combo-known');
		this.updateColorDot();
	},

	/**
	 * @private
	 */
	updateColorDot: function()
	{
		if (!this.colorDot || !this.colorCombo) {
			return;
		}
		var index = this.colorCombo.store.find('icon_index', this.colorCombo.getValue());
		var color = index !== -1 ? this.colorCombo.store.getAt(index).get('color') : 'yellow';
		this.colorDot.dom.className = 'k-note-dot k-theme-combo-dot k-note-dot-' + color;
	},

	onComboSelect: function(form, record, selectedIndex)
	{
		this.updateColorDot();
		// set new icon index value for record
		this.record.set('icon_index', record.get('icon_index'));

		var colorIndex = Grommunio.core.mapi.NoteColor.getColorValue(record.get('icon_index'));
		this.record.set('color', colorIndex);
		this.record.set('use_category_color', false);

		var editPanel = this.getNoteEditPanel();
		if (editPanel) {
			editPanel.applyNoteColor();
		}
	},

	/**
	 * Handler for the Categories toolbar button
	 * This will call {@link Grommunio.common.Actions#openCategoriesContent}.
	 * @private
	 */
	onOpenCategories: function()
	{
		Grommunio.common.Actions.openCategoriesContent(this.record, {
			autoSave: false,
			callback: this.onCategoriesApplied,
			scope: this
		});
	},

	/**
	 * Applies the selected category after the categories dialog closes.
	 * @private
	 */
	onCategoriesApplied: function()
	{
		var editPanel = this.getNoteEditPanel();
		if (editPanel) {
			editPanel.applyCategoryColor(this.record);
		}
	},

	/**
	 * Returns the note editor paired with this toolbar.
	 * @private
	 */
	getNoteEditPanel: function()
	{
		var panels = this.dialog ? this.dialog.findByType('grommunio.noteeditpanel') : [];
		return panels.length ? panels[0] : undefined;
	},

	/**
	 * Handler for the Print toolbar button
	 * This will call {@link Grommunio.common.Actions#openPrintDialog}.
	 * @private
	 */
	onPrintRecord: function()
	{
		Grommunio.common.Actions.openPrintDialog(this.record);
	},

	/**
	 * Load record into form
	 *
	 * @param {Grommunio.core.data.IPMRecord} record The record to load
	 * @param {Boolean} contentReset force the component to perform a full update of the data.
	 * @private
	 */
	update: function(record, contentReset)
	{
		this.record = record;

		if(record.isSubMessage()) {
			this.deleteBtn.setVisible(false);
			this.saveBtn.setVisible(false);
		} else {
			this.saveBtn.setVisible(true);

			// Only enable Disabled button when it is not a phantom
			this.deleteBtn.setDisabled(record.phantom === true);
		}

		// set combobox selected value as record's color
		this.colorCombo.setValue(record.get('icon_index'));
		this.updateColorDot();

		this.doLayout();
	},

	/**
	 * Function to update the record whenever form fields are modified
	 * @param {Grommunio.core.data.IPMRecord} the record to update
	 * @private
	 */
	updateRecord: function(record)
	{
		record.set('icon_index', this.colorCombo.getValue());
	}
});
Ext.reg('grommunio.noteedittoolbar', Grommunio.note.dialogs.NoteEditToolbar);
