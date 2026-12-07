/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.settings.ui');

/**
 * @class Grommunio.settings.ui.SettingsDisplayWidget
 * @extends Grommunio.settings.ui.SettingsWidget
 * @xtype grommunio.settingsdisplaywidget
 *
 * The Webapp Display settings widget. Gives the option to show dates in long, short or ISO 8601 format.
 */
Grommunio.settings.ui.SettingsDisplayWidget = Ext.extend(Grommunio.settings.ui.SettingsWidget, {

	/**
	 * @cfg {Grommunio.settings.SettingsModel} settingsModel The settingsModel on which
	 * to work with the settings.
	 */
	settingsModel: undefined,

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function (config)
	{
		config = config || {};

		// The preview of the long format is in the format of the language
		var isoDates = Translations.isoDates;
		Translations.isoDates = false;
		var longFormat = _('l d/m/Y {0}');
		Translations.isoDates = isoDates;

		Ext.applyIf(config, {
			xtype: 'grommunio.settingsdisplaywidget',
			title: _('Display'),
			layout: 'form',
			items: [{
				xtype: 'displayfield',
				cls: 'k-settings-section-header',
				hideLabel: true,
				value: _('Date & Time')
			},{
				xtype: 'radiogroup',
				name: 'grommunio/v1/main/datetime_display_format',
				ref: 'datetimeDisplayFormat',
				fieldLabel: _('Date format'),
				hideLabel: true,
				columns: 1,
				items: [{
					xtype: 'radio',
					inputValue: 'short',
					name: 'datetimeDisplayFormat',
					boxLabel: _('Short') + '<span class="k-settings-label-minor">(' + new Date().formatDefaultTime(_('D {0}')) + ')</span>'
				},{
					xtype: 'radio',
					name: 'datetimeDisplayFormat',
					inputValue: 'long',
					boxLabel: _('Long') + '<span class="k-settings-label-minor">(' + new Date().formatDefaultTime(longFormat) + ')</span>'
				},{
					xtype: 'radio',
					name: 'datetimeDisplayFormat',
					inputValue: 'iso',
					boxLabel: 'ISO 8601<span class="k-settings-label-minor">(' + new Date().format('Y-m-d H:i') + ')</span>'
				}],
				listeners: {
					change: this.onDateFormatChange,
					scope: this
				}
			},{
				xtype: 'radiogroup',
				name: 'grommunio/v1/main/datetime_time_format',
				ref: 'datetimeTimeformat',
				fieldLabel: _('Time format'),
				hideLabel: true,
				width: 200,
				columns: 2,
				items: [{
					xtype: 'radio',
					inputValue: Grommunio.common.data.TimeFormat.TWELVEHOUR,
					name: 'datetimeTimeformat',
					boxLabel: _('12h clock')
				},{
					xtype: 'radio',
					inputValue: Grommunio.common.data.TimeFormat.TWENTYFOURHOUR,
					name: 'datetimeTimeformat',
					boxLabel: _('24h clock'),
					checked: true
				}],
				listeners: {
					change: this.onRadioChangeTimeFormat,
					scope: this
				}
			},{
				xtype: 'displayfield',
				cls: 'k-settings-section-header',
				hideLabel: true,
				value: _('Favorites')
			},{
				xtype: 'checkbox',
				name: 'grommunio/v1/contexts/hierarchy/hide_favorites',
				ref: 'hideFavorites',
				boxLabel: _('Hide favorites'),
				hideLabel: true,
				listeners: {
					change: this.onHideFavoritesChange,
					scope: this
				}
			},{
				xtype: 'checkbox',
				name: 'grommunio/v1/contexts/hierarchy/scroll_favorites',
				ref: 'scrollFavorites',
				boxLabel: _('Unpin favorites from top'),
				hideLabel: true,
				listeners: {
					change: this.onFieldChange,
					scope: this
				}
			},{
				xtype: 'radiogroup',
				name: 'grommunio/v1/contexts/hierarchy/show_favorites_in_context',
				ref: 'contextFavorites',
				hideLabel: true,
				columns: 1,
				items: [{
					xtype: 'radio',
					name: 'contextFavorites',
					inputValue: 'none',
					boxLabel: _('Show favorites in the mail folder list only')
				},{
					xtype: 'radio',
					name: 'contextFavorites',
					inputValue: 'same_type',
					boxLabel: _('Show favorites of the same type in every folder list')
				},{
					xtype: 'radio',
					name: 'contextFavorites',
					inputValue: 'all_types',
					boxLabel: _('Show all favorites in every folder list')
				}],
				listeners: {
					change: this.onContextFavoritesChange,
					scope: this
				}
			},{
				xtype: 'displayfield',
				cls: 'k-settings-section-header',
				hideLabel: true,
				value: _('Interface')
			},{
				xtype: 'checkbox',
				name: 'grommunio/v1/main/unread_borders',
				ref: 'unreadBorders',
				boxLabel: _('Give unread items a colored border'),
				hideLabel: true,
				listeners: {
					change: this.onFieldChange,
					scope: this
				}
			},{
				xtype: 'radiogroup',
				name: 'grommunio/v1/main/density',
				ref: 'density',
				hideLabel: true,
				columns: 1,
				items: [{
					xtype: 'radio',
					name: 'density',
					inputValue: 'comfortable',
					boxLabel: _('Comfortable list spacing')
				},{
					xtype: 'radio',
					name: 'density',
					inputValue: 'compact',
					boxLabel: _('Compact list spacing')
				}],
				listeners: {
					change: this.onRadioChange,
					scope: this
				}
			},{
				xtype: 'checkbox',
				name: 'grommunio/v1/main/help_manual/show',
				ref: 'helpManual',
				hideLabel: true,
				requiresReload: true,
				appliedPluginSetting: false,
				pluginSettingPath: 'grommunio/v1/plugins/webappmanual/enable',
				boxLabel: _('Show \'help\' button in top-right corner'),
				listeners: {
					change: this.onFieldChange,
					scope: this
				}
			},{
				xtype: 'checkbox',
				name: 'grommunio/v1/main/title_counter/show',
				ref: 'titleCounter',
				hideLabel: true,
				requiresReload: true,
				appliedPluginSetting: false,
				pluginSettingPath: 'grommunio/v1/plugins/titlecounter/enable',
				boxLabel: _('Show unread mail counter in application title'),
				listeners: {
					change: this.onFieldChange,
					scope: this
				}
			},{
				xtype: 'checkbox',
				name: 'grommunio/v1/widgets/sidebar/hide_widgetpanel',
				ref: 'hideWidgetpanel',
				hideLabel: true,
				hidden: !container.getServerConfig().isWidgetEnabled(),
				requiresReload: true,
				boxLabel: _('Hide widget panel'),
				listeners: {
					change: this.onFieldChange,
					scope: this
				}
			},

			// Insertion point at the end of the display widget
			container.populateInsertionPoint('settings.display.last')]
		});

		Grommunio.settings.ui.SettingsDisplayWidget.superclass.constructor.call(this, config);
	},

	/**
	 * Called by the {@link Grommunio.settings.ui.SettingsCategory Category} when
	 * it has been called with {@link grommunio.settings.ui.SettingsCategory#update}.
	 * This is used to load the latest version of the settings from the
	 * {@link Grommunio.settings.SettingsModel} into the UI of this category.
	 * @param {Grommunio.settings.SettingsModel} settingsModel The settings to load
	 */
	update: function (settingsModel)
	{
		this.model = settingsModel;
		this.datetimeDisplayFormat.setValue(settingsModel.get(this.datetimeDisplayFormat.name));
		this.datetimeTimeformat.setValue(settingsModel.get(this.datetimeTimeformat.name));
		this.hideFavorites.setValue(settingsModel.get(this.hideFavorites.name));
		this.scrollFavorites.setValue(settingsModel.get(this.scrollFavorites.name));
		var favoritesMode = settingsModel.get(this.contextFavorites.name);
		if ([ 'same_type', 'all_types' ].indexOf(favoritesMode) < 0) {
			favoritesMode = 'none';
		}
		this.contextFavorites.setValue(favoritesMode);
		this.contextFavorites.setDisabled(this.hideFavorites.getValue() === true);
		this.unreadBorders.setValue(settingsModel.get(this.unreadBorders.name));
		this.density.setValue(settingsModel.get(this.density.name) === 'compact' ? 'compact' : 'comfortable');
		this.hideWidgetpanel.setValue(settingsModel.get(this.hideWidgetpanel.name));
		// Check if help manual plugin's settings available else check main settings.
		var helpManualPluginSetting = settingsModel.get(this.helpManual.pluginSettingPath);
		this.helpManual.appliedPluginSetting = Ext.isDefined(helpManualPluginSetting);
		this.helpManual.setValue(this.helpManual.appliedPluginSetting ? helpManualPluginSetting : settingsModel.get(this.helpManual.name));

		// Check if title counter plugin's settings available else check main settings.
		var titleCounterPluginSetting = settingsModel.get(this.titleCounter.pluginSettingPath);
		this.titleCounter.appliedPluginSetting = Ext.isDefined(titleCounterPluginSetting);
		this.titleCounter.setValue(this.titleCounter.appliedPluginSetting ? titleCounterPluginSetting : settingsModel.get(this.titleCounter.name));
	},

	/**
	 * Called by the {@link Grommunio.settings.ui.SettingsCategory Category} when
	 * it has been called with {@link grommunio.settings.ui.SettingsCategory#updateSettings}.
	 * This is used to update the settings from the UI into the {@link Grommunio.settings.SettingsModel settings model}.
	 * @param {Grommunio.settings.SettingsModel} settingsModel The settings to update
	 */
	updateSettings: function (settingsModel)
	{
		var datetimeDisplayFormat = this.datetimeDisplayFormat.getValue().inputValue;
		var datetimeTimeFormat = settingsModel.get(this.datetimeTimeformat.name);
		settingsModel.set(this.datetimeDisplayFormat.name, datetimeDisplayFormat);
		settingsModel.set(this.datetimeTimeformat.name, datetimeTimeFormat);
		settingsModel.set(this.hideFavorites.name, this.hideFavorites.getValue());
		settingsModel.set(this.scrollFavorites.name, this.scrollFavorites.getValue());
		var contextFavorites = this.contextFavorites.getValue();
		if (contextFavorites) {
			settingsModel.set(this.contextFavorites.name, contextFavorites.inputValue);
		}
		settingsModel.set(this.unreadBorders.name, this.unreadBorders.getValue());
		var density = this.density.getValue();
		if (density) {
			settingsModel.set(this.density.name, density.inputValue);
		}
		settingsModel.set(this.hideWidgetpanel.name, this.hideWidgetpanel.getValue());

		// Remove webapp manual plugin settings.
		if (this.helpManual.appliedPluginSetting) {
			settingsModel.remove('grommunio/v1/plugins/webappmanual', {type: 'deprecated'});
		}
		settingsModel.set(this.helpManual.name, this.helpManual.getValue());

		// Remove title counter plugin settings.
		if (this.titleCounter.appliedPluginSetting) {
			settingsModel.remove('grommunio/v1/plugins/titlecounter', {type: 'deprecated'});
		}
		settingsModel.set(this.titleCounter.name, this.titleCounter.getValue());

		// Hide favorites
		if (this.hideFavorites.getValue() === true) {
			Ext.getBody().addClass('hideFavorites');
		} else {
			Ext.getBody().removeClass('hideFavorites');
		}

		// Scroll favorites
		if (this.scrollFavorites.getValue() === true) {
			Ext.getBody().addClass('scrollFavorites');
		} else {
			Ext.getBody().removeClass('scrollFavorites');
		}

		// Unread borders
		if (this.unreadBorders.getValue() === true) {
			Ext.getBody().addClass('k-unreadborders');
		} else {
			Ext.getBody().removeClass('k-unreadborders');
		}
	},

	/**
	 * Event handler which is fired when the value of the datetime format radio button has been changed.
	 * @param {Ext.form.Field} field The field which has fired the event
	 * @param {Ext.form.Radio} radio The radio which was enabled
	 * @private
	 */
	onRadioChange: function (field, radio)
	{
		if (this.model) {
			// FIXME: The settings model should be able to detect if
			// a change was applied
			if (this.model.get(field.name) !== radio.inputValue) {
				this.model.set(field.name, radio.inputValue);
			}
		}
	},

	/**
	 * Event handler which is fired when the date format has been changed. The
	 * formats are read while the client loads, so ISO dates need a reload.
	 * @param {Ext.form.Field} field The field which has fired the event
	 * @param {Ext.form.Radio} radio The radio which was enabled
	 * @private
	 */
	onDateFormatChange: function (field, radio)
	{
		if (this.model && radio && (radio.inputValue === 'iso') !== Translations.isoDates) {
			this.model.requiresReload = true;
		}
		this.onRadioChange(field, radio);
	},

	/**
	 * Event handler which is fired when the value of the datetime time format radio button has been changed.
	 * @param {Ext.form.Field} field The field which has fired the event
	 * @param {Ext.form.Radio} radio The radio which was enabled
	 */
	onRadioChangeTimeFormat: function(field, radio)
	{
		if (this.model) {
			var timeFormatString = container.settingsModel.get('grommunio/v1/main/datetime_time_format');
			if (timeFormatString !== radio.inputValue) {
				if (radio.inputValue === 'G:i') {
					this.model.set(this.datetimeTimeformat.name, Grommunio.common.data.TimeFormat.TWENTYFOURHOUR);
				} else {
					this.model.set(this.datetimeTimeformat.name, Grommunio.common.data.TimeFormat.TWELVEHOUR);
				}
			}
		}
	},

	/**
	 * Event handler for the 'Hide favorites' checkbox, which leaves the radio group below it
	 * nothing to decide about.
	 * @param {Ext.form.Field} field The field which has fired the event
	 * @param {Boolean} value The new value
	 * @private
	 */
	onHideFavoritesChange: function(field, value)
	{
		this.onFieldChange(field, value);
		this.contextFavorites.setDisabled(value === true);
	},

	/**
	 * Event handler which is fired when the favorites visibility radio group has been changed.
	 * A hierarchy is built once at startup, so the new value only shows after a reload.
	 * @param {Ext.form.Field} field The field which has fired the event
	 * @param {Ext.form.Radio} radio The radio which was enabled
	 * @private
	 */
	onContextFavoritesChange: function(field, radio)
	{
		if (radio && this.model && this.model.get(field.name) !== radio.inputValue) {
			this.model.set(field.name, radio.inputValue);
			this.model.requiresReload = true;
		}
	},

	/**
	 * Event handler which is called when one of the textfields has been changed.
	 * This will apply the new value to the settings.
	 * @param {Ext.form.Field} field The field which has fired the event
	 * @param {String} value The new value
	 * @private
	 */
	onFieldChange: function(field, value)
	{
		if (this.model) {
			// FIXME: The settings model should be able to detect if
			// a change was applied
			var property = field.appliedPluginSetting === true && Ext.isDefined(field['pluginSettingPath']) ? 'pluginSettingPath' : 'name';
			if (this.model.get(field[property]) !== value) {
				this.model.set(field[property], value);

				// Reload only when this config has been set in the field component.
				if (Ext.isDefined(field.requiresReload) && field.requiresReload) {
					this.model.requiresReload = true;
				}
			}
		}
	}
});

Ext.reg('grommunio.settingsdisplaywidget', Grommunio.settings.ui.SettingsDisplayWidget);
