/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.mail.ui');

/**
 * @class Grommunio.mail.ui.MailGridView
 * @extends Grommunio.common.ui.grid.GridView
 */
Grommunio.mail.ui.MailGridView = Ext.extend(Grommunio.common.ui.grid.GridView, {
	/**
	 * Render date group labels as buttons so they can also be toggled with the keyboard.
	 * @private
	 */
	initTemplates: function()
	{
		this.groupTextTpl =
			'<tpl if="values.dateGroup"><button type="button" class="k-date-group-toggle" aria-expanded="{expanded}">{text:htmlEncode}</button></tpl>' +
			'<tpl if="!values.dateGroup">{text:htmlEncode}</tpl>';

		Grommunio.mail.ui.MailGridView.superclass.initTemplates.call(this);
	},

	/**
	 * Add the folding control only to groups rendered by a mail date column.
	 * @private
	 */
	doGroupStart: function(buffer, group)
	{
		var dateFields = ['message_delivery_time', 'client_submit_time', 'deferred_send_time', 'last_modification_time'];
		group.dateGroup = dateFields.includes(this.getGroupField());
		if (group.dateGroup) {
			group.expanded = !group.cls;
			group.cls += ' k-date-group';
		}

		Grommunio.mail.ui.MailGridView.superclass.doGroupStart.apply(this, arguments);
	},

	/**
	 * This is called internally, once, by this.render after the HTML elements are added to the grid element.
	 * This is always intended to be called after renderUI. Sets up listeners on the UI elements
	 * and sets up options like column menus, moving and resizing.
	 * This function is overridden to use a {@link Grommunio.common.ui.grid.GridDragZone} for the {@link #dragZone},
	 * rather then the default {@link Ext.grid.GridDragZone}.
	 * This is always intended to be called after renderUI. Sets up listeners on the UI elements
	 * and sets up options like column menus, moving and resizing. It will overwrite to hide the
	 * 'Group By This Field' button from header menu and change css class for the check box.
	 * @private
	 */
	afterRenderUI: function()
	{
		Grommunio.mail.ui.MailGridView.superclass.afterRenderUI.apply(this, arguments);

		this.mainBody.on('click', this.onDateGroupClick, this, { delegate: '.x-grid-group-hd' });

		// Override the this.columnDrop to avoid switch the icon column in
		// conversation view.
		if (this.grid.enableColumnMove) {
			this.columnDrop = new Grommunio.mail.ui.MailGridHeaderDropZone(this.grid, this.mainHd.dom);
		}
	},

	/**
	 * Fold or unfold a date group from anywhere in its header.
	 * @private
	 */
	onDateGroupClick: function(event, header)
	{
		var group = header.parentNode;
		if (!group.classList.contains('k-date-group')) {
			return;
		}

		event.stopPropagation();
		this.toggleGroup(group, group.classList.contains('x-grid-group-collapsed'));
	},

	/**
	 * Apply explicit state changes from clicks and row selection. ExtJS also
	 * requests an implicit toggle on mouse-down and silently reselects rows on refresh.
	 * @private
	 */
	toggleGroup: function(group, expanded)
	{
		if (!Ext.isDefined(expanded) || this.grid.getSelectionModel().silent) {
			return;
		}

		var groupEl = Ext.get(group);
		var button = groupEl.dom.firstChild.querySelector('.k-date-group-toggle');
		if (button) {
			Ext.grid.GroupingView.prototype.toggleGroup.call(this, groupEl, expanded);
			button.setAttribute('aria-expanded', expanded);
		}
	},

	/**
	 * Function used to set the focus on {@link Grommunio.mail.ui.MailGrid MailGrid}.
	 */
	setFocus : function()
	{
        if (Ext.isGecko) {
            this.focusEl.focus();
        } else {
	this.focusEl.focus.defer(1, this.focusEl);
        }
	}
});

