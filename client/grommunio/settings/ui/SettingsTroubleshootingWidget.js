/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.settings.ui');

/**
 * @class Grommunio.settings.ui.SettingsTroubleshootingWidget
 * @extends Grommunio.settings.ui.SettingsWidget
 * @xtype grommunio.settingstroubleshootingwidget
 */
Grommunio.settings.ui.SettingsTroubleshootingWidget = Ext.extend(Grommunio.settings.ui.SettingsWidget, {
	constructor: function(config)
	{
		config = config || {};

		Ext.applyIf(config, {
			title: _('Troubleshooting'),
			items: [{
				xtype: 'checkbox',
				name: 'grommunio/v1/main/troubleshooting/debugging_gweb',
				ref: 'debugging',
				boxLabel: _('Activate grommunio-web debugging'),
				hideLabel: true,
				listeners: {
					check: this.onDebuggingCheck,
					scope: this
				}
			}]
		});

		Grommunio.settings.ui.SettingsTroubleshootingWidget.superclass.constructor.call(this, config);
	},

	update: function(settingsModel)
	{
		this.model = settingsModel;
		this.debugging.setValue(settingsModel.get(this.debugging.name));
	},

	updateSettings: function(settingsModel)
	{
		settingsModel.set(this.debugging.name, this.debugging.getValue());
	},

	onDebuggingCheck: function(field, checked)
	{
		var model = this.model;
		if (!model || Boolean(model.get(field.name)) === checked) {
			return;
		}
		if (!checked) {
			field.setValue(true);
			this.confirmDisableDebugging(model, field);
			return;
		}

		// Keep the checkbox off while the confirmation is open, including during Apply.
		field.setValue(false);
		Ext.MessageBox.show({
			title: _('Troubleshooting'),
			msg: _('Debug information may contain sensitive data and grow very large very fast. Do you want to enable grommunio-web debugging?'),
			cls: Ext.MessageBox.WARNING_CLS,
			buttons: Ext.MessageBox.YESNO,
			fn: function(button) {
				if (button === 'yes' && !field.isDestroyed) {
					model.set(field.name, true);
					field.setValue(true);
				}
			}
		});
	},

	confirmDisableDebugging: function(model, field)
	{
		new Grommunio.common.dialogs.CustomMessageBox({
			title: _('Stop grommunio-web debugging'),
			msg: _('What would you like to do with the collected debug data?'),
			customButtons: [{
				name: 'email',
				text: _('Retrieve by email'),
				cls: 'grommunio-action'
			},{
				name: 'drop',
				text: _('Drop debug data')
			},{
				name: 'cancel',
				text: _('Cancel')
			}],
			fn: function(button) {
				if (!field.isDestroyed && (button.name === 'email' || button.name === 'drop')) {
					model.set(field.name, false, false, {debugLogAction: button.name});
					field.setValue(false);
				}
			}
		});
	}
});

Ext.reg('grommunio.settingstroubleshootingwidget', Grommunio.settings.ui.SettingsTroubleshootingWidget);
