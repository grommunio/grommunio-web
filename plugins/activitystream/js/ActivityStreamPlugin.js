/*
 * SPDX-FileCopyrightText: Copyright 2026 WISE Group
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.plugins.activitystream');

/**
 * @class Grommunio.plugins.activitystream.ResponseHandler
 * @extends Grommunio.core.data.AbstractResponseHandler
 *
 * Passes the answer of an activitystreammodule request to {@link #callbackFn}.
 */
Grommunio.plugins.activitystream.ResponseHandler = Ext.extend(Grommunio.core.data.AbstractResponseHandler, {
	/**
	 * @cfg {Function} callbackFn Called once with (success, data).
	 */
	callbackFn: undefined,

	/**
	 * @cfg {Object} scope The scope of {@link #callbackFn}.
	 */
	scope: undefined,

	called: false,

	doStatus: function(data)
	{
		this.finish(true, data);
	},

	doRunnow: function(data)
	{
		this.finish(true, data);
	},

	doError: function(response)
	{
		this.finish(false, response);
	},

	done: function()
	{
		this.finish(false, null);
	},

	finish: function(success, data)
	{
		if (this.called) {
			return;
		}
		this.called = true;
		if (Ext.isFunction(this.callbackFn)) {
			this.callbackFn.call(this.scope || this, success, data);
		}
	}
});

/**
 * @class Grommunio.plugins.activitystream.SettingsWidget
 * @extends Grommunio.settings.ui.SettingsWidget
 * @xtype activitystream.settingswidget
 *
 * Settings → Mail: the switch, the kinds of mail to move and the senders never
 * to move. Saving creates, changes or removes one server rule in the Inbox.
 */
Grommunio.plugins.activitystream.SettingsWidget = Ext.extend(Grommunio.settings.ui.SettingsWidget, {
	status: null,
	dirty: false,
	suspendChange: false,
	loading: false,
	saving: false,
	running: false,

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};

		Ext.applyIf(config, {
			title: _('Activity Stream'),
			layout: 'form',
			items: [{
				xtype: 'checkbox',
				ref: 'enableCheck',
				boxLabel: _('Enable Activity Stream'),
				hideLabel: true,
				disabled: true,
				listeners: { check: this.onEnableCheck, scope: this }
			}, {
				xtype: 'container',
				layout: 'form',
				style: 'padding-left:22px;',
				items: [{
					xtype: 'checkbox',
					ref: '../bulkCheck',
					boxLabel: _('Bulk and marketing messages (newsletters, service notifications)'),
					hideLabel: true,
					disabled: true,
					listeners: { check: this.onChange, scope: this }
				}, {
					xtype: 'checkbox',
					ref: '../listCheck',
					boxLabel: _('Messages from mailing and distribution lists'),
					hideLabel: true,
					disabled: true,
					listeners: { check: this.onChange, scope: this }
				}, {
					xtype: 'checkbox',
					ref: '../notmeCheck',
					boxLabel: _('Messages that do not have me (or my aliases) in the To or Cc field'),
					hideLabel: true,
					disabled: true,
					listeners: { check: this.onChange, scope: this }
				}, {
					xtype: 'displayfield',
					ref: '../exceptLabel',
					hideLabel: true,
					disabled: true,
					style: 'padding-top:6px;',
					value: _('Never move messages from (address or domain):')
				}, {
					xtype: 'textarea',
					ref: '../exceptField',
					hideLabel: true,
					width: 420,
					height: 72,
					disabled: true,
					enableKeyEvents: true,
					listeners: { keyup: this.onChange, change: this.onChange, scope: this }
				}]
			}, {
				xtype: 'container',
				style: 'padding:6px 0 2px 0;',
				items: [{
					xtype: 'button',
					ref: '../runButton',
					text: _('Move matching messages from the Inbox…'),
					disabled: true,
					handler: this.onRunClick,
					scope: this
				}]
			}, {
				xtype: 'displayfield',
				hideLabel: true,
				ref: 'infoField',
				fieldClass: 'x-form-display-field grommunio-settings-widget-extrainfo',
				hidden: true,
				value: ''
			}]
		});

		Grommunio.plugins.activitystream.SettingsWidget.superclass.constructor.call(this, config);
	},

	/**
	 * @return {Grommunio.settings.SettingsContextModel} The model of the settings context
	 * @private
	 */
	getContextModel: function()
	{
		var context = this.settingsContext || container.getContextByName('settings');
		return context ? context.getModel() : null;
	},

	/**
	 * Save the rule together with the other settings.
	 * @private
	 */
	initEvents: function()
	{
		Grommunio.plugins.activitystream.SettingsWidget.superclass.initEvents.call(this);

		var model = this.getContextModel();
		if (model) {
			this.mon(model, 'beforesavesettings', this.onBeforeSaveSettings, this);
			this.mon(model, 'savesettings', this.onSaveSettings, this);
			this.mon(model, 'discardsettings', this.onDiscardSettings, this);
		}
	},

	/**
	 * Called by the category when it is shown and after the settings were saved.
	 */
	update: function()
	{
		if (!this.saving) {
			this.loadStatus();
		}
	},

	/**
	 * Ask the server for the state of the rule.
	 * @private
	 */
	loadStatus: function()
	{
		if (this.loading) {
			return;
		}
		this.loading = true;
		this.request('status', {}, this.onStatus);
	},

	/**
	 * @param {Boolean} success False when the request failed
	 * @param {Object} data The state of the rule
	 * @private
	 */
	onStatus: function(success, data)
	{
		this.loading = false;
		if (!success || !data) {
			this.setInfo(_('Could not load the Activity Stream settings.'));
			return;
		}
		this.status = data;
		this.applyStatus(data);
	},

	/**
	 * @param {Object} status The state of the rule as the server sent it
	 * @private
	 */
	applyStatus: function(status)
	{
		this.suspendChange = true;
		this.enableCheck.setValue(!!status.enabled);
		this.bulkCheck.setValue(!!status.bulk);
		this.listCheck.setValue(!!status.list);
		this.notmeCheck.setValue(!!status.notme);
		this.exceptField.setValue(Ext.isArray(status.except) ? status.except.join('\n') : '');
		this.suspendChange = false;
		this.dirty = false;
		this.updateRunButton();

		this.setInfo(status.custom ? this.getCustomText() : '');
		this.enableCheck.setDisabled(!!status.custom);
		this.updateCriteriaState();
	},

	/**
	 * @return {String} The note that the rule was changed by hand
	 * @private
	 */
	getCustomText: function()
	{
		var name = (this.status && this.status.rule_name) || Ext.util.Format.htmlDecode(_('Activity Stream'));
		return String.format(_('The rule "{0}" was changed by hand (own conditions, exceptions or actions), so it is not changed here. Edit it under Settings → Rules.'), Ext.util.Format.htmlEncode(name));
	},

	/**
	 * Text under the options, only when something needs attention.
	 * @param {String} text HTML to show, or an empty string
	 * @private
	 */
	setInfo: function(text)
	{
		this.infoField.setValue(text);
		this.infoField.setVisible(!!text);
		if (this.ownerCt) {
			this.ownerCt.doLayout();
		}
	},

	/**
	 * Moving uses the saved rule, so it needs an enabled rule without pending changes.
	 * @private
	 */
	updateRunButton: function()
	{
		if (this.running) {
			return;
		}
		var status = this.status;
		this.runButton.setDisabled(!status || !status.exists || !status.enabled || this.dirty);
	},

	/**
	 * @private
	 */
	updateCriteriaState: function()
	{
		var off = !this.status || this.status.custom || !this.enableCheck.getValue();
		this.bulkCheck.setDisabled(off);
		this.listCheck.setDisabled(off);
		this.notmeCheck.setDisabled(off);
		this.exceptLabel.setDisabled(off);
		this.exceptField.setDisabled(off);
	},

	/**
	 * @private
	 */
	onEnableCheck: function()
	{
		this.updateCriteriaState();
		this.onChange();
	},

	/**
	 * @private
	 */
	onChange: function()
	{
		if (this.suspendChange || !this.status) {
			return;
		}
		this.dirty = true;
		this.updateRunButton();
		var model = this.getContextModel();
		if (model && !model.hasChanges()) {
			model.setDirty();
		}
	},

	/**
	 * @return {Object} The values to save
	 * @private
	 */
	getValues: function()
	{
		return {
			enabled: this.enableCheck.getValue(),
			bulk: this.bulkCheck.getValue(),
			list: this.listCheck.getValue(),
			notme: this.notmeCheck.getValue(),
			except: this.exceptField.getValue()
		};
	},

	/**
	 * Refuse to save what the server would refuse.
	 * @private
	 */
	onBeforeSaveSettings: function()
	{
		if (!this.dirty) {
			return true;
		}
		var values = this.getValues();
		if (values.enabled && !values.bulk && !values.list && !values.notme) {
			container.getNotifier().notify('warning.activitystream', _('Activity Stream'), _('Select at least one kind of message or turn Activity Stream off.'));
			return false;
		}
		var bad = this.badException(values.except);
		if (values.enabled && bad) {
			container.getNotifier().notify('warning.activitystream', _('Activity Stream'), this.getBadExceptionText(bad));
			return false;
		}
		return true;
	},

	/**
	 * @param {String} text The exceptions as typed
	 * @return {String} The first entry the server would refuse, or ''
	 * @private
	 */
	badException: function(text)
	{
		var parts = String(text || '').split(/[\s,;]+/);
		var re = /^[\p{L}\p{N}.!#$%&*+/=?^_`{|}~@-]+$/u;
		for (var i = 0; i < parts.length; i++) {
			var word = parts[i].replace(/^[<>"']+|[<>"']+$/g, '');
			if (word !== '' && (word.length > 254 || !re.test(word))) {
				return word;
			}
		}
		return '';
	},

	/**
	 * @param {String} entry The refused entry
	 * @return {String} HTML
	 * @private
	 */
	getBadExceptionText: function(entry)
	{
		return String.format(_('Invalid entry in the exceptions: {0}'), Ext.util.Format.htmlEncode(entry));
	},

	/**
	 * @private
	 */
	onSaveSettings: function()
	{
		if (!this.dirty || !this.status || this.status.custom) {
			return;
		}
		var category = this.ownerCt;

		this.saving = true;
		category.displaySavingMask();
		this.request('save', this.getValues(), function(success, response) {
			this.saving = false;
			category.hideSavingMask(success);
			if (success) {
				this.onStatus(true, response);
				this.reloadRulesLists();
			} else {
				this.showError(response, _('Could not save the Activity Stream settings.'));
				// keep what was typed when only the exceptions were refused
				if (!(response && response.info && response.info.code === 'bad_except')) {
					this.loadStatus();
				}
			}
		});
	},

	/**
	 * @private
	 */
	onDiscardSettings: function()
	{
		if (this.status) {
			this.applyStatus(this.status);
		}
	},

	/**
	 * @param {Object} response The error the server sent
	 * @param {String} fallback HTML for errors without a known code
	 * @private
	 */
	showError: function(response, fallback)
	{
		var info = response && response.info ? response.info : {};
		var msg;
		switch (info.code) {
			case 'need_one':
				msg = _('Select at least one kind of message or turn Activity Stream off.');
				break;
			case 'bad_except':
				msg = this.getBadExceptionText(info.display_message || '');
				break;
			case 'no_rule':
				msg = _('Turn Activity Stream on and apply the settings first.');
				break;
			case 'custom':
				msg = this.getCustomText();
				break;
			default:
				msg = fallback;
				if (info.display_message) {
					msg += ' (' + Ext.util.Format.htmlEncode(info.display_message) + ')';
				}
		}
		container.getNotifier().notify('error.activitystream', _('Error'), msg);
	},

	/**
	 * @param {String} action The module action
	 * @param {Object} data The action data
	 * @param {Function} fn Called with (success, data) in the scope of this widget
	 * @private
	 */
	request: function(action, data, fn)
	{
		container.getRequest().singleRequest('activitystreammodule', action, data, new Grommunio.plugins.activitystream.ResponseHandler({
			callbackFn: fn,
			scope: this
		}));
	},

	/**
	 * Count the matching mail in the Inbox and move it after confirmation.
	 * @private
	 */
	onRunClick: function()
	{
		if (this.dirty) {
			container.getNotifier().notify('warning.activitystream', _('Activity Stream'), _('Apply your changes first.'));
			return;
		}
		this.running = true;
		this.runButton.disable();
		this.request('runnow', { move: false }, function(success, data) {
			if (!success || !data) {
				this.finishRun();
				this.showError(data, _('Could not move the messages.'));
				return;
			}
			if (!data.remaining) {
				this.finishRun();
				container.getNotifier().notify('info.activitystream', _('Activity Stream'), _('There are no matching messages in the Inbox.'));
				return;
			}
			Ext.MessageBox.show({
				title: _('Activity Stream'),
				msg: String.format(ngettext('Move {0} message from the Inbox to the folder "{1}"?', 'Move {0} messages from the Inbox to the folder "{1}"?', data.remaining), data.remaining, Ext.util.Format.htmlEncode(data.folder)),
				buttons: Ext.MessageBox.YESNO,
				fn: function(button) {
					if (button === 'yes') {
						this.runMove(0, data.remaining, data.folder);
					} else {
						this.finishRun();
					}
				},
				scope: this
			});
		});
	},

	/**
	 * Move one round on the server, then the next until nothing is left.
	 * @param {Number} moved Messages moved so far
	 * @param {Number} total Messages to move
	 * @param {String} folder The name of the target folder
	 * @private
	 */
	runMove: function(moved, total, folder)
	{
		this.runButton.setText(String.format(_('Moving… {0} of {1}'), moved, total));
		this.request('runnow', { move: true }, function(success, data) {
			if (!success || !data) {
				this.finishRun();
				this.showError(data, _('Could not move the messages.'));
				return;
			}
			moved += data.moved || 0;
			folder = data.folder || folder;
			if (data.remaining > 0 && data.moved > 0 && !data.stuck) {
				this.runMove(moved, Math.max(total, moved + data.remaining), folder);
				return;
			}
			this.finishRun();
			var msg = String.format(ngettext('Moved {0} message to the folder "{1}".', 'Moved {0} messages to the folder "{1}".', moved), moved, Ext.util.Format.htmlEncode(folder));
			if (data.remaining > 0) {
				msg += ' ' + String.format(ngettext('{0} message could not be moved, try again.', '{0} messages could not be moved, try again.', data.remaining), data.remaining);
			}
			container.getNotifier().notify(data.remaining > 0 ? 'warning.activitystream' : 'info.activitystream', _('Activity Stream'), msg);
			this.reloadMailList();
		});
	},

	/**
	 * @private
	 */
	finishRun: function()
	{
		this.running = false;
		this.runButton.setText(_('Move matching messages from the Inbox…'));
		this.updateRunButton();
	},

	/**
	 * Show the result in an open mail list without waiting for notifications.
	 * @private
	 */
	reloadMailList: function()
	{
		var context = container.getContextByName('mail');
		if (context) {
			context.getModel().reload();
		}
	},

	/**
	 * The rules list saves all rules at once; one loaded before this change
	 * would drop or restore the old rule on its next save.
	 * @private
	 */
	reloadRulesLists: function()
	{
		Ext.ComponentMgr.all.each(function(cmp) {
			if (cmp instanceof Grommunio.common.settings.SettingsRuleWidget) {
				cmp.getRulesStore().load();
			}
		});
	}
});

Ext.reg('activitystream.settingswidget', Grommunio.plugins.activitystream.SettingsWidget);

/**
 * @class Grommunio.plugins.activitystream.ActivityStreamPlugin
 * @extends Grommunio.core.Plugin
 *
 * Adds the Activity Stream settings to Settings → Mail.
 */
Grommunio.plugins.activitystream.ActivityStreamPlugin = Ext.extend(Grommunio.core.Plugin, {
	initPlugin: function()
	{
		Grommunio.plugins.activitystream.ActivityStreamPlugin.superclass.initPlugin.apply(this, arguments);
		this.registerInsertionPoint('context.settings.category.mail', this.createSettingsWidget, this);
	},

	/**
	 * @return {Object} The settings widget
	 * @private
	 */
	createSettingsWidget: function()
	{
		return { xtype: 'activitystream.settingswidget' };
	}
});

Grommunio.onReady(function() {
	container.registerPlugin(new Grommunio.core.PluginMetaData({
		name: 'activitystream',
		displayName: _('Activity Stream'),
		pluginConstructor: Grommunio.plugins.activitystream.ActivityStreamPlugin
	}));
});
