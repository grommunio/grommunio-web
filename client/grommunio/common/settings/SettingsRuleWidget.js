/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.common.settings');

/**
 * @class Grommunio.common.settings.SettingsRuleWidget
 * @extends Grommunio.settings.ui.SettingsWidget
 * @xtype grommunio.settingsrulewidget
 *
 * The {@link Grommunio.settings.ui.SettingsWidget widget} for configuring
 * delegation options in the {@link Grommunio.common.settings.SettingsRuleCategory rule category}.
 */
Grommunio.common.settings.SettingsRuleWidget = Ext.extend(Grommunio.settings.ui.SettingsWidget, {

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};

		Ext.applyIf(config, {
			title: _('Rules'),
			xtype: 'grommunio.settingsrulewidget',
			cls: 'grommunio-settings-widget k-rules-widget k-settings-nogap',
			layout: {
				// override from SettingsWidget
				type: 'fit'
			},
			items: [{
				xtype: 'grommunio.rulespanel',
				ref: 'rulesPanel'
			}]
		});

		Grommunio.common.settings.SettingsRuleWidget.superclass.constructor.call(this, config);
	},

	/**
	 * @return {Grommunio.common.rules.data.RulesStore} The store which is holds all rules
	 */
	getRulesStore: function()
	{
		return this.rulesPanel.store;
	},

	/**
	 * initialize events for the {@link Grommunio.common.settings.SettingsDelegateWidget SettingsDelegateWidget}.
	 * @private
	 */
	initEvents: function()
	{
		Grommunio.common.settings.SettingsRuleWidget.superclass.initEvents.call(this);

		// Rules are saved as soon as they change, not with the settings
		this.saveTask = new Ext.util.DelayedTask(this.rulesPanel.saveChanges, this.rulesPanel);

		this.mon(this.getRulesStore(), {
			// Don't listen to the 'add' event,
			// when the UI adds a rule, it will fire
			// the 'update' event when the rule is
			// completely filled in.
			'remove': this.doStoreRemove,
			'update': this.doStoreUpdate,
			'exception': this.onStoreException,
			scope: this
		});
	},

	/**
	 * Event handler for the {@link Ext.data.Store#remove} event which is fired
	 * by the {@link Ext.data.Store} inside the {@link #rulesPanel}.
	 * This will save the rules, unless the rule was never saved.
	 * @param {Ext.data.Store} store The store which fired the event
	 * @param {Ext.data.Record} record The record which was removed
	 * @private
	 */
	doStoreRemove: function(store, record)
	{
		if (record.phantom !== true) {
			this.saveTask.delay(0);
		}
	},

	/**
	 * Event handler for the {@link Ext.data.Store#update} event which is fired
	 * by the {@link Ext.data.Store} inside the {@link #rulesPanel}.
	 * This will save the rules; changes made together go in one request.
	 * @param {Ext.data.Store} store The store which fired the event
	 * @param {Ext.data.Record} record The record which was updated
	 * @param {String} operation The update operation being performed.
	 * @private
	 */
	doStoreUpdate: function(store, record, operation)
	{
		if (operation !== Ext.data.Record.COMMIT) {
			this.saveTask.delay(0);
		}
	},

	/**
	 * Event handler for the {@link Ext.data.Store#exception} event which is fired
	 * by the {@link Ext.data.Store} inside the {@link #rulesPanel}. When saving
	 * failed, the rules are loaded again so that the list shows what is in effect.
	 * @param {Ext.data.DataProxy} proxy The proxy which sent the request
	 * @param {String} type The value of this parameter will be either 'response' or 'remote'.
	 * @param {String} action Name of the action
	 * @private
	 */
	onStoreException: function(proxy, type, action)
	{
		if (action === Ext.data.Api.actions.update) {
			this.rulesPanel.discardChanges();
		}
	}
});

Ext.reg('grommunio.settingsrulewidget', Grommunio.common.settings.SettingsRuleWidget);
