/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.common.reminder.dialogs');

/**
 * @class Grommunio.common.reminder.dialogs.ReminderContentPanel
 * @extends Grommunio.core.ui.ContentPanel
 * @xtype grommunio.remindercontentpanel
 */
Grommunio.common.reminder.dialogs.ReminderContentPanel = Ext.extend(Grommunio.core.ui.ContentPanel, {
	/**
	 * @cfg {Grommunio.common.reminder.data.ReminderStore} store store that will be used to get reminder information.
	 */
	store: undefined,

	/**
	 * @cfg {Boolean} focusOnShow False when the dialog appears on its own, it then
	 * leaves the keyboard focus where it is.
	 */
	focusOnShow: true,

	/**
	 * @constructor
	 * @param config Configuration structure
	 */
	constructor: function(config)
	{
		config = config || {};

		if (!Ext.isDefined(config.store)) {
			config.store = container.getReminderStore();
		}

		config = Ext.applyIf(config, {
			xtype: 'grommunio.remindercontentpanel',
			layout: 'fit',
			title: _('Reminders'),
			border: false,
			width: 420,
			minWidth: 420,
			maxWidth: 420,
			height: 400,
			useInputAutoFocusPlugin: false,
			forceFullyOpenInMainWindow: true,
			items: [{
				xtype: 'grommunio.reminderpanel',
				ref: 'reminderPanel',
				store: config.store
			}]
		});

		Grommunio.common.reminder.dialogs.ReminderContentPanel.superclass.constructor.call(this, config);

		if (this.focusOnShow === false) {
			this.on('beforeshow', this.onWindowBeforeShow, this);
		}
		this.on('beforehide', this.onWindowBeforeHide, this);
	},

	/**
	 * A dialog which does not hold the keyboard focus does not hand it back when it closes.
	 * @param {Ext.Window} win The window which holds this panel
	 * @private
	 */
	onWindowBeforeHide: function(win)
	{
		var doc = win.el.dom.ownerDocument;
		var active = doc.activeElement;

		win.keepFocusOnClose = !!active && active !== doc.body && !win.el.contains(active);
		if (win.keepFocusOnClose) {
			delete win.previousFocus;
		}
	},

	/**
	 * Keeps the window from taking the keyboard focus while it is being shown.
	 * @param {Ext.Window} win The window which holds this panel
	 * @private
	 */
	onWindowBeforeShow: function(win)
	{
		win.focus = Ext.emptyFn;
		win.on('show', function() {
			delete win.focus;
		}, this, {single: true});
	},

	/**
	 * Brings the dialog to the front and puts the keyboard focus on its first button.
	 */
	focus: function()
	{
		var win = this.findParentByType('window');
		if (win) {
			win.manager.bringToFront(win);
		}
		this.reminderPanel.dismissAllButton.focus();
	}
});

Ext.reg('grommunio.remindercontentpanel', Grommunio.common.reminder.dialogs.ReminderContentPanel);
