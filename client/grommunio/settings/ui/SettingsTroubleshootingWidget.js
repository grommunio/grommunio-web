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
		if (this.model) {
			this.model.set(field.name, checked);
		}
	}
});

Ext.reg('grommunio.settingstroubleshootingwidget', Grommunio.settings.ui.SettingsTroubleshootingWidget);
