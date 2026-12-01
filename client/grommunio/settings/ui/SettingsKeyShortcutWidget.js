/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.settings.ui');

/**
 * @class Grommunio.settings.ui.SettingsKeyShortcutWidget
 * @extends Grommunio.settings.ui.SettingsWidget
 * @xtype grommunio.settingskeyshortcutwidget
 *
 * The grommunio Web Keyboard Shortcut widget
 */
Grommunio.settings.ui.SettingsKeyShortcutWidget = Ext.extend(Grommunio.settings.ui.SettingsWidget, {

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};

		Ext.applyIf(config, {
			title: _('Keyboard Shortcuts'),
			layout: 'form',
			items: [{
				xtype: 'grommunio.compositefield',
				hideLabel: true,
				items: [{
					xtype: 'radiogroup',
					ref: '../keyShortcutGroup',
					columns: 1,
					fieldLabel: _('Keyboard shortcuts'),
					hideLabel: true,
					name: 'grommunio/v1/main/keycontrols',
					items: [{
						xtype: 'radio',
						boxLabel: _('Keyboard shortcuts off'),
						name: 'keyboardshortcut',
						inputValue: Grommunio.settings.data.KeyboardSettings.NO_KEYBOARD_SHORTCUTS
					},{
						xtype: 'radio',
						boxLabel: _('Basic keyboard shortcuts on'),
						name: 'keyboardshortcut',
						inputValue: Grommunio.settings.data.KeyboardSettings.BASIC_KEYBOARD_SHORTCUTS
					},{
						xtype: 'radio',
						boxLabel: _('Extended shortcuts on'),
						name: 'keyboardshortcut',
						inputValue: Grommunio.settings.data.KeyboardSettings.ALL_KEYBOARD_SHORTCUTS
					}],
					listeners: {
						change: this.enableKeyboardShortcuts,
						scope: this
					},
					flex: 1
				},{
					xtype: 'displayfield',
					hideLabel: true,
					height: 20,
					ref: '../keyShortcutWarning',
					flex: 2
				}]
			},{
				xtype: 'checkbox',
				name: 'grommunio/v1/main/confirm_shortcut_send',
				ref: 'confirmSendBox',
				boxLabel: _('Ask before sending an item with Ctrl+Enter'),
				hideLabel: true,
				listeners: {
					check: this.onConfirmSendCheck,
					scope: this
				}
			}]
		});

		Grommunio.settings.ui.SettingsKeyShortcutWidget.superclass.constructor.call(this, config);
	},

	/**
	 * Function initializes 'savesettings' event on {link #settingsContext} for the
	 * {@link Grommunio.settings.ui.SettingsKeyShortcutWidget}.
	 * @private
	 */
	initEvents: function()
	{
		Grommunio.settings.ui.SettingsKeyShortcutWidget.superclass.initEvents.call(this);

		// listen to savesettings to enable/disable Keyboard controls.
		var contextModel = this.settingsContext.getModel();

		this.mon(contextModel, 'savesettings', this.onSaveSettings, this);
	},

	/**
	 * Event handler will be called when
	 * {@link Grommunio.settings.SettingsContextModel#savesettings} event is fired.
	 * Function will enable/disable all keymaps registered with {@link Grommunio.core.KeyMapMgr}
	 * based on setting grommunio/v1/main/keycontrols.
	 *
	 * @param {Grommunio.settings.SettingsContextModel} settingsContextModel The
	 * context model of settings context.
	 * @param {Grommunio.settings.SettingsModel} settingsEditModel The settingsModel which is being saved.
	 *
	 * @private
	 */
	onSaveSettings: function(settingsContextModel, settingsEditModel)
	{
		var changed = false;
		var modifiedSettings = settingsEditModel.modified;

		if(!Ext.isEmpty(modifiedSettings)) {
			// Check whether keyboard settings are changed or not.
			for(var i = 0; i < modifiedSettings.length; i++) {
				if (modifiedSettings[i].path === this.keyShortcutGroup.name) {
					changed = true;
					break;
				}
			}
		}

		// keyboard control setting is toggled.
		if(changed === true) {
			// FIXME use isGloballyEnabled: function() in core/KeyMapMgr?
			if (settingsEditModel.get(this.keyShortcutGroup.name) !== Grommunio.settings.data.KeyboardSettings.NO_KEYBOARD_SHORTCUTS) {
				Grommunio.core.KeyMapMgr.enableAllKeymaps();
			} else {
				Grommunio.core.KeyMapMgr.disableAllKeymaps();
			}
		}
	},

	/**
	 * Called by the {@link Grommunio.settings.ui.SettingsCategory Category} when
	 * it has been called with {@link grommunio.settings.ui.SettingsCategory#update}.
	 * This is used to load the latest version of the settings from the
	 * {@link Grommunio.settings.SettingsModel} into the UI of this category.
	 * @param {Grommunio.settings.SettingsModel} settingsModel The settings to load
	 */
	update: function(settingsModel)
	{
		this.model = settingsModel;
		this.keyShortcutGroup.setValue(settingsModel.get(this.keyShortcutGroup.name));
		this.keyShortcutWarning.reset();
		this.confirmSendBox.setValue(settingsModel.get(this.confirmSendBox.name));
	},

	/**
	 * Called by the {@link Grommunio.settings.ui.SettingsCategory Category} when
	 * it has been called with {@link grommunio.settings.ui.SettingsCategory#updateSettings}.
	 * This is used to update the settings from the UI into the {@link Grommunio.settings.SettingsModel settings model}.
	 * @param {Grommunio.settings.SettingsModel} settingsModel The settings to update
	 */
	updateSettings: function(settingsModel)
	{
		settingsModel.beginEdit();
		settingsModel.set(this.keyShortcutGroup.name, this.keyShortcutGroup.getValue().inputValue);
		settingsModel.set(this.confirmSendBox.name, this.confirmSendBox.getValue());
		settingsModel.endEdit();
	},

	/**
	 * Event handler for the check event of the Ctrl+Enter confirmation checkbox.
	 * @param {Ext.form.Checkbox} checkbox The checkbox which fired the event
	 * @param {Boolean} checked True if the checkbox is checked
	 * @private
	 */
	onConfirmSendCheck: function(checkbox, checked)
	{
		if (this.model && this.model.get(checkbox.name) !== checked) {
			this.model.set(checkbox.name, checked);
		}
	},

	/**
	 * Event handler which is fired when the radiogroup has changed.
	 * If the radiogroup value has been changed it displays a warning which,
	 * informs the user that he needs to reload grommunio Web.
	 *
	 * @param {Ext.form.RadioGroup} group The radio group which fired the event
	 * @param {Ext.form.Radio} radio The radio which was enabled
	 * @private
	 */
	enableKeyboardShortcuts: function(group, radio)
	{
		if (this.model.get(group.name) !== radio.inputValue) {
			this.model.set(group.name, radio.inputValue);
		}

		// The shortcut level is only applied on reload; the other setting here is not
		if (radio.inputValue !== container.getSettingsModel().get(group.name)) {
			this.keyShortcutWarning.setValue(_('This change requires a reload of grommunio Web'));
			this.model.requiresReload = true;
		} else {
			this.keyShortcutWarning.reset();
		}
	}
});

Ext.reg('grommunio.settingskeyshortcutwidget', Grommunio.settings.ui.SettingsKeyShortcutWidget);
