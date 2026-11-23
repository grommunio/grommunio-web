/*
 * SPDX-FileCopyrightText: Copyright 2026 WISE Group
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Activity Stream: Settings → Mail gets a switch, the kinds of mail to move and
 * the senders never to move. Saving creates, changes or removes one server rule
 * (module activitystreammodule), so it works for every client of the mailbox.
 */
(function() {
	var G = Grommunio;
	var MODULE = 'activitystreammodule';

	var STR = {
		pl: {
			title: 'Strumień aktywności',
			enable: 'Włącz Strumień aktywności',
			bulk: 'Wiadomości masowe i marketingowe (newslettery, powiadomienia z serwisów)',
			list: 'Wiadomości z list mailingowych i dystrybucyjnych',
			notme: 'Wiadomości, w których nie ma mnie (ani moich aliasów) w polu Do ani DW',
			except: 'Nie przenoś wiadomości od (adres lub domena):',
			badExcept: 'Nieprawidłowy wpis w wyjątkach: {0}',
			custom: 'Reguła „{0}” została zmieniona ręcznie (ma własne warunki, wyjątki lub akcje), więc tu jej nie zmieniam. Edytuj ją w Ustawienia → Reguły.',
			needOne: 'Zaznacz co najmniej jeden rodzaj wiadomości albo wyłącz Strumień aktywności.',
			saveError: 'Nie udało się zapisać ustawień Strumienia aktywności.',
			loadError: 'Nie udało się odczytać ustawień Strumienia aktywności.',
			error: 'Błąd',
			ruleName: 'Strumień aktywności',
			folderName: 'Strumień aktywności',
			runBtn: 'Przenieś pasujące wiadomości ze Skrzynki odbiorczej…',
			runApplyFirst: 'Najpierw zapisz zmiany (Zastosuj).',
			runNone: 'W Skrzynce odbiorczej nie ma pasujących wiadomości.',
			runConfirm: 'Przenieść {0} wiadomości ze Skrzynki odbiorczej do folderu „{1}”?',
			runProgress: 'Przenoszenie… {0} z {1}',
			runDone: 'Przeniesiono {0} wiadomości do folderu „{1}”.',
			runLeft: ' Nie udało się przenieść {0} – spróbuj ponownie.',
			runError: 'Nie udało się przenieść wiadomości.',
			noRule: 'Najpierw włącz Strumień aktywności i zapisz ustawienia.'
		},
		en: {
			title: 'Activity Stream',
			enable: 'Enable Activity Stream',
			bulk: 'Bulk and marketing messages (newsletters, service notifications)',
			list: 'Messages from mailing and distribution lists',
			notme: 'Messages that do not have me (or my aliases) in the To or Cc field',
			except: 'Never move messages from (address or domain):',
			badExcept: 'Invalid entry in the exceptions: {0}',
			custom: 'The rule "{0}" was changed by hand (own conditions, exceptions or actions), so it is not changed here. Edit it under Settings → Rules.',
			needOne: 'Select at least one kind of message or turn Activity Stream off.',
			saveError: 'Could not save the Activity Stream settings.',
			loadError: 'Could not load the Activity Stream settings.',
			error: 'Error',
			ruleName: 'Activity Stream',
			folderName: 'Activity Stream',
			runBtn: 'Move matching messages from the Inbox…',
			runApplyFirst: 'Apply your changes first.',
			runNone: 'There are no matching messages in the Inbox.',
			runConfirm: 'Move {0} messages from the Inbox to the folder "{1}"?',
			runProgress: 'Moving… {0} of {1}',
			runDone: 'Moved {0} messages to the folder "{1}".',
			runLeft: ' {0} could not be moved – try again.',
			runError: 'Could not move the messages.',
			noRule: 'Turn Activity Stream on and apply the settings first.'
		}
	};

	function lang()
	{
		var l = '';
		try {
			l = container.getSettingsModel().get('grommunio/v1/main/language') || '';
		} catch (e) {}
		return String(l).substr(0, 2).toLowerCase() === 'pl' ? 'pl' : 'en';
	}

	function t(key)
	{
		var s = STR[lang()];
		var v = s[key] !== undefined ? s[key] : STR.en[key];
		for (var i = 1; i < arguments.length; i++) {
			v = v.replace('{' + (i - 1) + '}', Ext.util.Format.htmlEncode(String(arguments[i])));
		}
		return v;
	}

	Ext.namespace('Grommunio.plugins.activitystream');
	var P = G.plugins.activitystream;

	/* ------------------------------------------------------- response handler */

	P.ResponseHandler = Ext.extend(G.core.data.AbstractResponseHandler, {
		callbackFn: undefined,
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

	/* --------------------------------------------------------- settings widget */

	P.SettingsWidget = Ext.extend(G.settings.ui.SettingsWidget, {
		status: null,
		dirty: false,
		suspendChange: false,
		loading: false,
		saving: false,
		running: false,

		constructor: function(config)
		{
			config = config || {};
			var hintStyle = 'color:#6b7375;font-size:12px;';

			Ext.applyIf(config, {
				title: t('title'),
				layout: 'form',
				items: [{
					xtype: 'checkbox',
					ref: 'enableCheck',
					boxLabel: t('enable'),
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
						boxLabel: t('bulk'),
						hideLabel: true,
						disabled: true,
						listeners: { check: this.onChange, scope: this }
					}, {
						xtype: 'checkbox',
						ref: '../listCheck',
						boxLabel: t('list'),
						hideLabel: true,
						disabled: true,
						listeners: { check: this.onChange, scope: this }
					}, {
						xtype: 'checkbox',
						ref: '../notmeCheck',
						boxLabel: t('notme'),
						hideLabel: true,
						disabled: true,
						listeners: { check: this.onChange, scope: this }
					}, {
						xtype: 'displayfield',
						hideLabel: true,
						style: 'padding-top:6px;',
						value: t('except')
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
						text: t('runBtn'),
						disabled: true,
						handler: this.onRunClick,
						scope: this
					}]
				}, {
					xtype: 'displayfield',
					hideLabel: true,
					ref: 'infoField',
					style: hintStyle,
					hidden: true,
					value: ''
				}]
			});

			P.SettingsWidget.superclass.constructor.call(this, config);
		},

		getContextModel: function()
		{
			var ctx = this.settingsContext || (this.ownerCt && this.ownerCt.settingsContext);
			if (!ctx && container.getContextByName) {
				ctx = container.getContextByName('settings');
			}
			return ctx && ctx.getModel ? ctx.getModel() : null;
		},

		initEvents: function()
		{
			P.SettingsWidget.superclass.initEvents.call(this);

			var model = this.getContextModel();
			if (model) {
				this.mon(model, 'beforesavesettings', this.onBeforeSaveSettings, this);
				this.mon(model, 'savesettings', this.onSaveSettings, this);
				this.mon(model, 'discardsettings', this.onDiscardSettings, this);
			}
		},

		/* Called by the category when it is shown and after settings were saved. */
		update: function()
		{
			if (!this.saving) {
				this.loadStatus();
			}
		},

		loadStatus: function()
		{
			if (this.loading) {
				return;
			}
			this.loading = true;
			container.getRequest().singleRequest(MODULE, 'status', {}, new P.ResponseHandler({
				callbackFn: this.onStatus,
				scope: this
			}));
		},

		onStatus: function(success, data)
		{
			this.loading = false;
			if (!success || !data) {
				this.setInfo(t('loadError'));
				return;
			}
			this.status = data;
			this.applyStatus(data);
		},

		applyStatus: function(s)
		{
			this.suspendChange = true;
			this.enableCheck.setValue(!!s.enabled);
			this.bulkCheck.setValue(!!s.bulk);
			this.listCheck.setValue(!!s.list);
			this.notmeCheck.setValue(!!s.notme);
			this.exceptField.setValue(Ext.isArray(s.except) ? s.except.join('\n') : '');
			this.suspendChange = false;
			this.dirty = false;
			this.updateRunButton();

			this.setInfo(s.custom ? t('custom', s.rule_name || t('ruleName')) : '');
			this.enableCheck.setDisabled(!!s.custom);
			this.updateCriteriaState();
		},

		/* Text under the options only when something needs attention (hand-edited rule, load error). */
		setInfo: function(text)
		{
			this.infoField.setValue(text);
			this.infoField.setVisible(!!text);
			if (this.ownerCt && this.ownerCt.doLayout) {
				this.ownerCt.doLayout();
			}
		},

		/* Run-now uses the saved rule, so it is available only for an enabled, saved rule. */
		updateRunButton: function()
		{
			if (this.running) {
				return;
			}
			var s = this.status;
			this.runButton.setDisabled(!s || !s.exists || !s.enabled || this.dirty);
		},

		updateCriteriaState: function()
		{
			var off = !this.status || this.status.custom || !this.enableCheck.getValue();
			this.bulkCheck.setDisabled(off);
			this.listCheck.setDisabled(off);
			this.notmeCheck.setDisabled(off);
			this.exceptField.setDisabled(off);
		},

		onEnableCheck: function()
		{
			this.updateCriteriaState();
			this.onChange();
		},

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

		onBeforeSaveSettings: function()
		{
			if (!this.dirty) {
				return true;
			}
			var v = this.getValues();
			if (v.enabled && !v.bulk && !v.list && !v.notme) {
				container.getNotifier().notify('warning.activitystream', t('title'), t('needOne'));
				return false;
			}
			var bad = this.badException(v.except);
			if (v.enabled && bad) {
				container.getNotifier().notify('warning.activitystream', t('title'), t('badExcept', bad));
				return false;
			}
			return true;
		},

		/* First entry the server would refuse (same rules as parseExceptions), or ''. */
		badException: function(text)
		{
			var parts = String(text || '').split(/[\s,;]+/);
			var re = /^[\p{L}\p{N}.!#$%&*+\/=?^_`{|}~@-]+$/u;
			for (var i = 0; i < parts.length; i++) {
				var w = parts[i].replace(/^[<>"']+|[<>"']+$/g, '');
				if (w !== '' && (w.length > 254 || !re.test(w))) {
					return w;
				}
			}
			return '';
		},

		onSaveSettings: function()
		{
			if (!this.dirty || !this.status || this.status.custom) {
				return;
			}
			var category = this.ownerCt;
			var data = this.getValues();
			data.rule_name = t('ruleName');
			data.folder_name = t('folderName');

			this.saving = true;
			if (category && category.displaySavingMask) {
				category.displaySavingMask();
			}
			container.getRequest().singleRequest(MODULE, 'save', data, new P.ResponseHandler({
				callbackFn: function(success, response) {
					this.saving = false;
					if (category && category.hideSavingMask) {
						category.hideSavingMask(success);
					}
					if (success) {
						this.onStatus(true, response);
						this.refreshRulesLists();
					} else {
						this.showError(response, 'saveError');
						// keep what was typed when only the exception list was refused
						if (!(response && response.info && response.info.code === 'bad_except')) {
							this.loadStatus();
						}
					}
				},
				scope: this
			}));
		},

		onDiscardSettings: function()
		{
			if (this.status) {
				this.applyStatus(this.status);
			}
		},

		showError: function(response, fallbackKey)
		{
			var info = response && response.info ? response.info : {};
			var msg = info.code === 'need_one' ? t('needOne') :
			          info.code === 'bad_except' ? t('badExcept', info.display_message || '') :
			          info.code === 'no_rule' ? t('noRule') :
			          info.code === 'custom' ? t('custom', (this.status && this.status.rule_name) || t('ruleName')) :
			          t(fallbackKey || 'saveError') + (info.display_message ? ' (' + Ext.util.Format.htmlEncode(info.display_message) + ')' : '');
			container.getNotifier().notify('error.activitystream', t('error'), msg);
		},

		request: function(action, data, fn)
		{
			container.getRequest().singleRequest(MODULE, action, data, new P.ResponseHandler({
				callbackFn: fn,
				scope: this
			}));
		},

		onRunClick: function()
		{
			if (this.dirty) {
				container.getNotifier().notify('warning.activitystream', t('title'), t('runApplyFirst'));
				return;
			}
			this.running = true;
			this.runButton.disable();
			this.request('runnow', { move: false }, function(success, d) {
				if (!success || !d) {
					this.finishRun();
					this.showError(d, 'runError');
					return;
				}
				if (!d.remaining) {
					this.finishRun();
					container.getNotifier().notify('info.activitystream', t('title'), t('runNone'));
					return;
				}
				Ext.MessageBox.show({
					title: t('title'),
					msg: t('runConfirm', d.remaining, d.folder || t('folderName')),
					buttons: Ext.MessageBox.YESNO,
					fn: function(button) {
						if (button === 'yes') {
							this.runMove(0, d.remaining, d.folder || t('folderName'));
						} else {
							this.finishRun();
						}
					},
					scope: this
				});
			});
		},

		runMove: function(moved, total, folder)
		{
			this.runButton.setText(t('runProgress', moved, total));
			this.request('runnow', { move: true }, function(success, d) {
				if (!success || !d) {
					this.finishRun();
					this.showError(d, 'runError');
					return;
				}
				moved += d.moved || 0;
				folder = d.folder || folder;
				if (d.remaining > 0 && d.moved > 0 && !d.stuck) {
					this.runMove(moved, Math.max(total, moved + d.remaining), folder);
					return;
				}
				this.finishRun();
				var msg = t('runDone', moved, folder) + (d.remaining > 0 ? t('runLeft', d.remaining) : '');
				container.getNotifier().notify(d.remaining > 0 ? 'warning.activitystream' : 'info.activitystream', t('title'), msg);
				this.reloadMailList();
			});
		},

		finishRun: function()
		{
			this.running = false;
			this.runButton.setText(t('runBtn'));
			this.updateRunButton();
		},

		/* Show the result in an open mail list without waiting for notifications. */
		reloadMailList: function()
		{
			try {
				var ctx = container.getContextByName('mail');
				var model = ctx && ctx.getModel ? ctx.getModel() : null;
				if (model && Ext.isFunction(model.reload)) {
					model.reload();
				}
			} catch (e) {}
		},

		/* An open Settings → Rules list was loaded before our change; reload it so a later save there keeps our rule. */
		refreshRulesLists: function()
		{
			Ext.ComponentMgr.all.each(function(cmp) {
				if (cmp !== this && Ext.isFunction(cmp.getRulesStore)) {
					try {
						var store = cmp.getRulesStore();
						if (store && Ext.isFunction(store.load)) {
							store.load();
						}
					} catch (e) {}
				}
			}, this);
		}
	});

	Ext.reg('activitystream.settingswidget', P.SettingsWidget);

	/* ------------------------------------------------------------------ plugin */

	P.ActivityStreamPlugin = Ext.extend(G.core.Plugin, {
		initPlugin: function()
		{
			P.ActivityStreamPlugin.superclass.initPlugin.apply(this, arguments);
			this.registerInsertionPoint('context.settings.category.mail', this.createSettingsWidget, this);
		},

		createSettingsWidget: function()
		{
			return { xtype: 'activitystream.settingswidget' };
		}
	});

	G.onReady(function() {
		container.registerPlugin(new G.core.PluginMetaData({
			name: 'activitystream',
			displayName: t('title'),
			// always on: the feature itself has its own switch in Settings → Mail
			allowUserDisable: false,
			pluginConstructor: P.ActivityStreamPlugin
		}));
	});
})();
