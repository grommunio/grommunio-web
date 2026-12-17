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
	 * Render collapsible group labels as buttons for keyboard access.
	 * @private
	 */
	initTemplates: function()
	{
		this.groupTextTpl =
			'<tpl if="values.collapsible"><button type="button" class="k-mail-group-toggle" aria-expanded="{expanded}">{text:htmlEncode}</button></tpl>' +
			'<tpl if="!values.collapsible">{text:htmlEncode}</tpl>';

		Grommunio.mail.ui.MailGridView.superclass.initTemplates.call(this);
	},

	/**
	 * Add the folding control to date, sender and category groups.
	 * @private
	 */
	doGroupStart: function(buffer, group)
	{
		var collapsibleFields = [
			'message_delivery_time',
			'client_submit_time',
			'deferred_send_time',
			'last_modification_time',
			'sent_representing_name',
			'categories'
		];
		group.collapsible = collapsibleFields.includes(this.getGroupField());
		if (group.collapsible) {
			group.expanded = !group.cls;
			group.cls += ' k-collapsible-mail-group';
		}

		Grommunio.mail.ui.MailGridView.superclass.doGroupStart.apply(this, arguments);
	},

	isAllowGrouping: function(dataIndex)
	{
		return dataIndex === 'categories' ||
			Grommunio.mail.ui.MailGridView.superclass.isAllowGrouping.call(this, dataIndex);
	},

	isGroupingByCategory: function()
	{
		return this.canGroup() && this.getGroupField() === 'categories';
	},

	getGroups: function()
	{
		var groups = Grommunio.mail.ui.MailGridView.superclass.getGroups.call(this);
		if (this.isGroupingByCategory()) {
			// The live-scroll mask can also sit directly inside the grid body.
			return Array.prototype.filter.call(groups, function(group) {
				return group.nodeType === 1 && group.classList.contains('x-grid-group');
			});
		}
		return groups;
	},

	beforeMenuShow: function()
	{
		Grommunio.mail.ui.MailGridView.superclass.beforeMenuShow.apply(this, arguments);
		var item = this.hmenu.items.get('showGroups');
		if (item && this.cm.getDataIndex(this.hdCtxIndex) === 'categories') {
			item.setChecked(this.isGroupingByCategory(), true);
		}
	},

	/**
	 * Render the same store record in each of its category groups. Keep the
	 * store indexes for row events and reuse the rendered HTML for each copy.
	 * @private
	 */
	doRender: function(columns, records, store, startRow, colCount, stripe)
	{
		if (!this.isGroupingByCategory()) {
			this.categoryRowIndexes = null;
			return Grommunio.mail.ui.MailGridView.superclass.doRender.apply(this, arguments);
		}

		var groups = new Map();
		var rowHtml = records.map(function(record, index) {
			var categories = Grommunio.common.categories.Util.getCategories(record).filter(Boolean);
			new Set(categories.length ? categories : ['']).forEach(function(category) {
				if (!groups.has(category)) {
					groups.set(category, []);
				}
				groups.get(category).push(index);
			});

			return Ext.grid.GridView.prototype.doRender.call(this, columns, [record], store, startRow + index, colCount, stripe);
		}, this);

		var sort = store.getSortState();
		var direction = sort?.field === 'categories' && String(sort.direction).toUpperCase() === 'DESC' ? -1 : 1;
		var categories = Array.from(groups.keys()).sort(function(a, b) {
			return direction * a.localeCompare(b);
		});
		var buffer = [];
		var width = 'width:' + this.getTotalWidth() + ';';
		this.categoryRowIndexes = [];
		categories.forEach(function(category) {
			var groupId = this.getGroupId(category);
			if (!Ext.isDefined(this.state[groupId])) {
				this.state[groupId] = !this.startCollapsed;
			}
			this.doGroupStart(buffer, {
				groupId: groupId,
				text: category || Ext.util.Format.htmlDecode(_('(None)')),
				cls: this.state[groupId] ? '' : 'x-grid-group-collapsed',
				style: width
			});
			groups.get(category).forEach(function(index) {
				buffer.push(rowHtml[index]);
				this.categoryRowIndexes.push(startRow + index);
			}, this);
			this.doGroupEnd(buffer);
		}, this);

		return buffer.join('');
	},

	/**
	 * Associate each rendered occurrence with its canonical row index so
	 * selection, previews, and message actions all use the same store record.
	 * @private
	 */
	processRows: function()
	{
		var activeRow = this.activeCategoryRow;
		var activeId = activeRow && this.renderedRecordIds?.[activeRow.rowIndex];
		var activeGroup = activeRow?.parentNode?.id;

		Grommunio.mail.ui.MailGridView.superclass.processRows.apply(this, arguments);

		this.categoryRowsByIndex = null;
		this.activeCategoryRow = null;
		if (this.categoryRowIndexes) {
			this.categoryRowsByIndex = [];
			this.getRows().forEach(function(row, position) {
				var index = this.categoryRowIndexes[position];
				row.rowIndex = index;
				this.categoryRowsByIndex[index] ??= [];
				this.categoryRowsByIndex[index].push(row);
			}, this);
			if (activeId && activeGroup) {
				var rows = this.categoryRowsByIndex[this.ds.indexOfId(activeId)] || [];
				this.activeCategoryRow = rows.find(function(row) {
					return row.parentNode.id === activeGroup;
				});
			}
		}
	},

	getRow: function(index, groupBodyId)
	{
		if (!this.categoryRowsByIndex) {
			return Grommunio.mail.ui.MailGridView.superclass.getRow.call(this, index);
		}

		var rows = this.categoryRowsByIndex[index] || [];
		if (groupBodyId) {
			var matchingRow = rows.find(function(row) {
				return row.parentNode.id === groupBodyId && this.isCategoryRowVisible(row);
			}, this);
			if (matchingRow) {
				return matchingRow;
			}
		}
		if (rows.includes(this.activeCategoryRow) && this.isCategoryRowVisible(this.activeCategoryRow)) {
			return this.activeCategoryRow;
		}
		return rows.find(this.isCategoryRowVisible) || rows[0];
	},

	isCategoryRowVisible: function(row)
	{
		return !row.parentNode.parentNode.classList.contains('x-grid-group-collapsed');
	},

	getVisibleCategoryRows: function()
	{
		return this.getRows().filter(this.isCategoryRowVisible);
	},

	addRowClass: function(index, cls)
	{
		if (!this.categoryRowsByIndex) {
			Grommunio.mail.ui.MailGridView.superclass.addRowClass.apply(this, arguments);
			return;
		}
		(this.categoryRowsByIndex[index] || []).forEach(function(row) {
			this.fly(row).addClass(cls);
		}, this);
	},

	removeRowClass: function(index, cls)
	{
		if (!this.categoryRowsByIndex) {
			Grommunio.mail.ui.MailGridView.superclass.removeRowClass.apply(this, arguments);
			return;
		}
		(this.categoryRowsByIndex[index] || []).forEach(function(row) {
			this.fly(row).removeClass(cls);
		}, this);
	},

	onRowOver: function(event, target)
	{
		if (!this.categoryRowsByIndex) {
			Grommunio.mail.ui.MailGridView.superclass.onRowOver.apply(this, arguments);
			return;
		}
		var row = this.findRow(target);
		if (row) {
			this.fly(row).addClass(this.rowOverCls);
		}
	},

	onRowOut: function(event, target)
	{
		if (!this.categoryRowsByIndex) {
			Grommunio.mail.ui.MailGridView.superclass.onRowOut.apply(this, arguments);
			return;
		}
		var row = this.findRow(target);
		if (row && !event.within(row, true)) {
			this.fly(row).removeClass(this.rowOverCls);
		}
	},

	/**
	 * An update can change several occurrences or move them to new groups.
	 * @private
	 */
	refreshRow: function()
	{
		if (this.isGroupingByCategory()) {
			this.categoryRefreshTask ??= new Ext.util.DelayedTask(this.refreshCategoryGroups, this);
			this.categoryRefreshTask.delay(1);
			return;
		}
		Grommunio.mail.ui.MailGridView.superclass.refreshRow.apply(this, arguments);
	},

	onAdd: function()
	{
		var anchor = this.isGroupingByCategory() && this.getScrollAnchor();
		Grommunio.mail.ui.MailGridView.superclass.onAdd.apply(this, arguments);
		if (anchor) {
			this.restoreScrollAnchor(anchor);
		}
	},

	onRemove: function(store, record, index, isUpdate)
	{
		if (!this.categoryRowsByIndex) {
			Grommunio.mail.ui.MailGridView.superclass.onRemove.apply(this, arguments);
			return;
		}
		if (isUpdate !== true) {
			this.fireEvent('beforerowremoved', this, index, record);
		}
		if (index >= 0) {
			(this.categoryRowsByIndex[index] || []).forEach(function(row) {
				var body = row.parentNode;
				Ext.removeNode(row);
				if (!body.firstChild) {
					Ext.removeNode(body.parentNode);
				}
			});
			this.categoryRowIndexes = this.categoryRowIndexes.filter(function(rowIndex) {
				return rowIndex !== index;
			}).map(function(rowIndex) {
				return rowIndex > index ? rowIndex - 1 : rowIndex;
			});
			this.processRows(0, true);
			this.applyEmptyText();
		}
		if (isUpdate !== true) {
			this.fireEvent('rowremoved', this, index, record);
		}
	},

	refreshCategoryGroups: function()
	{
		if (this.isGroupingByCategory()) {
			var anchor = this.getScrollAnchor();
			this.refresh();
			this.restoreScrollAnchor(anchor);
		}
	},

	destroy: function()
	{
		this.categoryRefreshTask?.cancel();
		Grommunio.mail.ui.MailGridView.superclass.destroy.apply(this, arguments);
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

		this.mainBody.on('click', this.onGroupHeaderClick, this, { delegate: '.x-grid-group-hd' });

		// Override the this.columnDrop to avoid switch the icon column in
		// conversation view.
		if (this.grid.enableColumnMove) {
			this.columnDrop = new Grommunio.mail.ui.MailGridHeaderDropZone(this.grid, this.mainHd.dom);
		}
	},

	/**
	 * Fold or unfold a group from anywhere in its header.
	 * @private
	 */
	onGroupHeaderClick: function(event, header)
	{
		var group = header.parentNode;
		if (!group.classList.contains('k-collapsible-mail-group')) {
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
		var button = groupEl.dom.firstChild.querySelector('.k-mail-group-toggle');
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

