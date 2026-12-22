/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.common.ui.grid');

/**
 * @class Grommunio.common.ui.grid.GridView
 * @extends Ext.grid.GridView
 * @xtype grommunio.gridview
 *
 * grommunio Web specific GridView which contain extra features and bugfixes
 * which could not be resolved by plugins or directly in extjs.
 */
Grommunio.common.ui.grid.GridView = Ext.extend(Ext.grid.GroupingView, {

	/**
	 * @cfg {Boolean} disableScrollToTop {@link Ext.grid.GridView} by default scrolls to top when data is loaded in
	 * {@link Grommunio.core.data.MAPIStore MAPIStore}, but in our case {@link Grommunio.core.ContextModel ContextModel} handles
	 * selection of records based on settings. so this flag will disable default functionality of {@link Ext.grid.GridView}.
	 */
	disableScrollToTop: undefined,

	/**
	 * @cfg {Boolean} isBuffering by default it was false which represent that no more rows are in buffer to
	 * insert in to {@link Grommunio.mail.ui.MailGrid mailgrid} and if it is true means there are some rows
	 * in buffer which are going to insert in {@link Grommunio.mail.ui.MailGrid mailgrid}, also it will not allow
	 * to fire {@link #livescrollstart} event till {@link #isBuffering} get false.
	 */
	isBuffering: false,

	/**
	 * @cfg {Boolean} enableGrouping true will enable grouping grid, false otherwise.
	 */
	enableGrouping: false,

	/**
	 * @cfg {String} searchingText Shown instead of the emptyText while a search is running.
	 */
	searchingText: undefined,

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		Ext.applyIf(config, {
			enableGroupingMenu: false,
			groupTextTpl: '{text:htmlEncode}',
			disableScrollToTop: false,
			deferEmptyText: true,
			emptyText: '<div class="emptytext">' + _('There are no items to show in this list') + '</div>',
			searchingText: '<div class="emptytext">' + _('Searching…') + '</div>',
			forceFit: true,
			autoFill: true,
			showGroupName: false
		});

		this.addEvents(
			/**
			 * @event beforelivescrollstart
			 * Fires when the scroll is being {@link #onScroll started}.
			 * @param {Grommunio.common.ui.grid.GridView} grid view The grid view which fired the event
			 * @param {HtmlElement} target The target of the event.
			 */
			'beforelivescrollstart',
			/**
			 * @event livescrollstart
			 * Fires when the scroll is being {@link #onScroll started}.
			 * @param {Number} cursor the cursor contains the last index of record in grid.
			 */
			'livescrollstart',
			/**
			 * @event beforesort
			 * Fires when the header of grid is being {@link #onHeaderClick clicked}.
			 * @param {Number} cursor the cursor contains the last index of record in grid.
			 */
			'beforesort'
		);
		Grommunio.common.ui.grid.GridView.superclass.constructor.call(this, config);
	},

	/**
	 * Binds a new Store and ColumnModel to this GridView. Removes any listeners from the old objects (if present)
	 * and adds listeners to the new ones
	 * @param {Ext.data.Store} newStore The new Store instance
	 * @param {Ext.grid.ColumnModel} newColModel The new ColumnModel instance
	 * @private
	 */
	initData: function(newStore, newColModel)
	{
		if (this.ds) {
			this.ds.un('exception', this.onException, this);
			this.ds.un('stopsearch', this.onStopSearch, this);
		}

		Grommunio.common.ui.grid.GridView.superclass.initData.apply(this, arguments);

		if (this.ds) {
			this.ds.on('exception', this.onException, this);
			this.ds.on('stopsearch', this.onStopSearch, this);
		}
	},

	/**
	 * Replaces the {@link #searchingText} of a stopped search.
	 * @private
	 */
	onStopSearch: function()
	{
		if (this.mainBody) {
			this.applyEmptyText();
		}
	},

	/**
	 * Event handler will be called when the {@link Grommunio.core.data.MAPIStore Store} has
	 * fired an exception event.
	 * @param {Ext.data.DataProxy} proxy The proxy which fired the event.
	 * No event handler may modify any properties inside the provided record.
	 * @param {String} type See {@link Ext.data.DataProxy}.{@link Ext.data.DataProxy#exception exception}
	 * for description.
	 * @param {String} action See {@link Ext.data.DataProxy}.{@link Ext.data.DataProxy#exception exception}
	 * for description.
	 * @param {Object} options See {@link Ext.data.DataProxy}.{@link Ext.data.DataProxy#exception exception}
	 * for description.
	 * @param {Object} response See {@link Ext.data.DataProxy}.{@link Ext.data.DataProxy#exception exception}
	 * for description.
	 * @param {Grommunio.core.data.MAPIRecord} record The record which was subject of the request
	 * that encountered an exception.
	 * @param {String} error (Optional) Passed when a thrown JS Exception or JS Error is
	 * available.
	 * @private
	 */
	onException: function(proxy, type, action, options, response, arg)
	{
		if (options && options.actionType === 'list') {
			this.mainBody.update('<div class="x-grid-empty"><div class="emptytext">' + response.error.info.display_message + '</div></div>');
		}
	},

	/**
	 * Event handler is used to execute {@link #scrollToTop} method to scroll to first item after
	 * {@link Grommunio.core.data.MAPIStore MAPIStore} has completed loading all data, but we don't need this
	 * default behaviour and handle it differently through {@link Grommunio.core.ContextModel ContextModel},
	 * so to disable this functionality we have provided a config {@link #disableScrollToTop}.
	 * @param {Ext.data.Store} store The store which was loaded
	 * @param {Ext.data.Record[]} records The records which were loaded into the store
	 * @param {Object} options The options which were used to load the data
	 */
	onLoad: function(store, record, options)
	{
		// Remember a live scroll block which added no records, so that it is not requested again
		var restriction = options.add && options.params ? options.params.restriction : undefined;
		var length = Ext.isFunction(store.getStoreLength) ? store.getStoreLength() : store.getCount();
		if (restriction && restriction.start === length) {
			this.exhaustedCursor = length;
		} else {
			delete this.exhaustedCursor;
		}

		// if grid view is destroyed then we shouldn't call this function.
		// if reload/search is called than we don't want to scroll, and if load is called than we should scroll to top.
		if (!Ext.isDefined(options.reload) && this.disableScrollToTop !== true && Ext.isDefined(this.scroller.dom) && options.actionType == 'list') {
			Grommunio.common.ui.grid.GridView.superclass.onLoad.apply(this, arguments);
		}
	},

	/**
	 * Event handler which is called when the data inside the store has changed.
	 * Because {@link #refresh} blocks {@link #applyEmptyText}, we have to call it
	 * here manually again.
	 * @private
	 */
	init: function(grid)
	{
		Grommunio.common.ui.grid.GridView.superclass.init.apply(this, arguments);

		// Keep track of which records the rendered rows belong to; the store
		// may already contain different data by the time the view refreshes
		// (see #getScrollAnchor).
		this.on('refresh', this.updateRenderedRecordIds, this);
		this.on('rowsinserted', this.updateRenderedRecordIds, this);
		this.on('rowremoved', this.updateRenderedRecordIds, this);
	},

	/**
	 * Remembers the ids of the records the currently rendered rows belong to.
	 * @private
	 */
	updateRenderedRecordIds: function()
	{
		this.renderedRecordIds = Ext.pluck(this.grid.store.getRange(), 'id');
	},

	onDataChange: function()
	{
		// Preserve the scroll position: the refresh caused by a data change
		// (e.g. expanding/collapsing a conversation, or a background reload
		// when new mail arrives) must not make the list jump.
		var anchor = this.getScrollAnchor();

		Grommunio.common.ui.grid.GridView.superclass.onDataChange.apply(this, arguments);
		this.applyEmptyText();

		this.restoreScrollAnchor(anchor);
	},

	/**
	 * Returns the current scroll position, anchored to the topmost visible row.
	 * Restoring an anchored position (see {@link #restoreScrollAnchor}) keeps
	 * that row in place even when rows above it were added or removed, which a
	 * plain pixel offset would not.
	 *
	 * Note that this runs when the store was already modified, while the DOM
	 * still shows the previous data: the anchored record is therefore resolved
	 * through {@link #renderedRecordIds}, not through the store.
	 *
	 * @return {Object|Boolean} The anchor, or false when there is nothing to restore.
	 * @private
	 */
	getScrollAnchor: function()
	{
		if (!this.scroller || !this.scroller.dom || !this.grid) {
			return false;
		}

		var scrollTop = this.scroller.dom.scrollTop;
		var anchor = { top: scrollTop };
		if (scrollTop === 0 || Ext.isEmpty(this.renderedRecordIds)) {
			return anchor;
		}

		var rows = this.getRows();
		for (var i = 0; i < rows.length; i++) {
			var row = rows[i];
			if (row.offsetTop + row.offsetHeight > scrollTop) {
				var recordId = this.renderedRecordIds[row.rowIndex ?? i];
				if (recordId) {
					anchor.recordId = recordId;
					anchor.groupBodyId = row.parentNode.id;
					anchor.delta = scrollTop - row.offsetTop;
				}
				break;
			}
		}

		return anchor;
	},

	/**
	 * Restores a scroll position obtained through {@link #getScrollAnchor}.
	 * When the anchored row is still present its position is restored exactly;
	 * otherwise the plain pixel offset is used.
	 *
	 * @param {Object|Boolean} anchor The anchor to restore.
	 * @private
	 */
	restoreScrollAnchor: function(anchor)
	{
		if (anchor === false || !this.scroller || !this.scroller.dom) {
			return;
		}

		var top = anchor.top;
		if (anchor.recordId) {
			var index = this.grid.store.indexOfId(anchor.recordId);
			if (index > -1) {
				var row = this.getRow(index, anchor.groupBodyId);
				if (row) {
					top = row.offsetTop + anchor.delta;
				}
			}
		}

		this.scroller.dom.scrollTop = top;
	},

	/**
	 * Displays the configured emptyText, or {@link #searchingText} while a search
	 * is running, if there are currently no rows to display
	 * @private
	 */
	applyEmptyText: function()
	{
		var store = this.grid.store;
		if (Ext.isFunction(store.isSearchRunning) && store.isSearchRunning()) {
			// a running search has found nothing yet, which is not the same as nothing
			if (!this.hasRows()) {
				this.mainBody.update('<div class="x-grid-empty">' + this.searchingText + '</div>');
			}

			return;
		}

		if (store.searchError) {
			if (!this.hasRows()) {
				this.mainBody.update('<div class="x-grid-empty"><div class="emptytext">' + Ext.util.Format.htmlEncode(store.searchError) + '</div></div>');
			}

			return;
		}

		// When we are reloading, do not apply the empty text, we do not
		// want to confuse the user by indicating no items are found, while we in fact
		// are still downloading the list of items.
		if (!store.isExecuting(Grommunio.core.Actions['list'])) {
			Grommunio.common.ui.grid.GridView.superclass.applyEmptyText.call(this);
		}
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
		// Called parent function of grouping view because
		// we have to override the header menu items for
		// grouping views.
		Ext.grid.GroupingView.superclass.afterRenderUI.call(this);

		// The grid focus anchor must never make the browser scroll: ExtJS
		// focuses it deferred after a mousedown, and when a refresh has moved
		// it in the meantime (onDataChange syncs it to row 0), the browser
		// would scroll the grid to wherever it ended up — this made the list
		// jump to the top on the first click after a data change. The grid
		// does its own scrolling through ensureVisible.
		if (this.focusEl && this.focusEl.dom) {
			var focusDom = this.focusEl.dom;
			var originalFocus = focusDom.focus;
			focusDom.focus = function() {
				originalFocus.call(this, { preventScroll: true });
			};
		}

		if (this.enableGroupingMenu && this.hmenu) {
			if (this.enableNoGroups) {
				this.hmenu.add({
					itemId: 'sortSepOne',
					xtype: 'menuseparator'
				}, {
					itemId:'showGroups',
					text: this.showGroupsText,
					checked: true,
					cls: 'showGroups',
					iconCls: this.enableGrouping ? '' : 'k-hide-img',
					checkHandler: this.onShowGroupsClick,
					scope: this
				});
			}

			this.hmenu.on('beforeshow', this.beforeMenuShow, this);
		}

		if (this.dragZone) {
			this.dragZone.destroy();

			this.dragZone = new Grommunio.common.ui.grid.GridDragZone(this.grid, {
				ddGroup: this.grid.ddGroup || 'GridDD'
			});
		}
	},

	/**
	 * Event handler which is triggered when scroll bar of an {@link Ext.grid.GridPanel Grid}
	 * scrolled. here it will fire {@link #livescrollstart} event, if {@link Ext.grid.GridPanel Grid}
	 * as rows and scroll bar is at the end of {@link Ext.grid.GridPanel Grid}.
	 * @param {Ext.EventObject} event The {@link Ext.EventObject} encapsulating the DOM event.
	 * @param {HtmlElement} target The target of the event.
	 * @param {Object} option The options configuration passed to the {@link #addListener} call.
	 */
	onScroll: function(event, target, option)
	{
		if(this.fireEvent('beforelivescrollstart', this, target) !== false) {
			// chrome dose not support scrollTopMax so we have to find the scrollTopMax manually.
			var scrollTopMax;
			if(!Ext.isDefined(target.scrollTopMax)) {
				scrollTopMax = target.scrollHeight - target.offsetHeight;
			} else {
				scrollTopMax = target.scrollTopMax;
			}

			var scrollState = scrollTopMax * 0.90;
			if(scrollState < target.scrollTop && !this.isBuffering) {
				// Use getStoreLength when the store provides it: it returns the
				// number of loaded folder items, which is the correct paging
				// offset when the store contains extra rows (conversation
				// headers, fetched sent items) or hides the rows of collapsed
				// conversations.
				var cursor = Ext.isFunction(this.ds.getStoreLength) ? this.ds.getStoreLength() : this.ds.getCount();
				if(cursor !== this.ds.totalLength && cursor !== this.exhaustedCursor) {
					this.fireEvent('livescrollstart', cursor);
				}
			}
		}
	},

	/**
	 * Function was used to reset the scroller position to top if it is not. also it will
	 * set the focus to first line of grid.
	 */
	resetScroll: function()
	{
		if(this.getScrollState().top > 0) {
			this.scrollToTop();
			// it is required in case when user load all records in grid and switch the
			// view of grid, then it will show the extra space in grid. once user click on grid
			// it will resize grid and remove the extra space. it happens because focus element of grid
			// will not resize when user switch the view so we have to set the focus on grid.
			this.focusRow(1);
		}
	},

	/**
	 * Called when the GridView has been rendered.
	 * This will check if the store has been loaded already, and apply
	 * the emptyText if needed.
	 * @private
	 */
	afterRender: function()
	{
		Grommunio.common.ui.grid.GridView.superclass.afterRender.apply(this, arguments);

		// When deferEmptyText is false, the emptyText will only be applied after
		// the store has been loaded (the 'load' event has been fired). However, when
		// we arrive here, while the store has already been loaded, we would show nothing,
		// since we missed the event.
		var store = this.grid.store;
		if (this.deferEmptyText === false && store) {
			if (!store.lastOptions || !Ext.isEmpty(Object.keys(store.lastOptions))) {
				this.applyEmptyText();
			}
		}
		this.scroller.on('scroll', this.onScroll, this);
	},

	/**
	 * Event handler triggered when header of {@link Ext.grid.GridPanel Grid}
	 * was clicked for sort the data of {@link Ext.grid.GridPanel Grid}.
	 * also it will fire the {@link #beforesort} event.
	 * @param {Ext.grid.GridPanel} grid The grid on which the user clicked
	 * @param {Number} index The index number of the header which clicked.
	 * @private
	 */
	onHeaderClick: function(grid, index)
	{
		var store = grid.getStore();
		if (this.enableGrouping) {
			this.hdCtxIndex = index;
			var colModel = grid.colModel;
			var dataIndex = colModel.getColumnAt(index).dataIndex;
			if (!this.isAllowGrouping(dataIndex)) {
				this.clearGrouping();
			} else {
				store.remoteGroup = false;
				store.remoteSort = false;
				this.applyGrouping();
				store.remoteGroup = true;
				store.remoteSort = true;
			}
		}

		if (this.fireEvent('beforesort', this) !== false) {
			Grommunio.common.ui.grid.GridView.superclass.onHeaderClick.apply(this, arguments);
		}
	},

	/**
	 * Check that given field support grouping. default sorted fields are by default
	 * support grouping.
	 *
	 * @param {String} dataIndex The dataIndex of field which needs to check
	 * field support grouping.
	 *
	 * @return return true if given field is supported groupings else false.
	 */
	isAllowGrouping: function(dataIndex)
	{
		var supportedColumns = ['message_size', 'sent_representing_name'];
		var store = this.grid.getStore();
		if (store.defaultSortInfo.field != dataIndex && supportedColumns.indexOf(dataIndex) === -1) {
			return false;
		}
		return true;
	},

	/**
	 * Event handler triggered when header menu item was clicked and the column show/hide submenu (if available).
	 * Performs sorting if the sorter buttons were clicked, otherwise hides/shows the column that was clicked.
	 * also it will fire the {@link #beforesort} event.
	 * @param {Ext.menu.Item} item The item which is being clicked
	 * @private
	 */
	handleHdMenuClick: function(item)
	{
		if(this.fireEvent('beforesort', this) !== false) {
			Grommunio.common.ui.grid.GridView.superclass.handleHdMenuClick.apply(this, arguments);
		}
	},

	/**
	 * Function used to insert the dummy row in grid and warp the loading mask on it.
	 * also it was {@link #isBuffering} set to true.
	 *
	 * @param {String} msg the message which load mask shows while loading.
	 */
	showGridRowLoadMask: function(msg)
	{
		if (!this.mainBody) {
			return;
		}
		this.isBuffering = true;
		var row = this.getRow(1) || this.getRow(0);
		var height = (row && row.offsetHeight) || 22;
		var width = this.getTotalWidth();

		// add dummy row at bottom of the grid.
		var style = {styles: 'width:'+width+'px; height:'+height+'px'};
		var tpl = new Ext.Template('<div id="dummy-row" style = "{styles}"> </div>');
		var html = tpl.apply(style);
		var dom = Ext.DomHelper.insertHtml('beforeEnd',this.mainBody.dom, html);

		// wrap the loading mask on the dummy row.
		Ext.get(dom).mask(msg, 'x-mask-loading x-mask-loading-row');
		var el = Ext.get(dom).child('.ext-el-mask', true);
		el.className += 'x-mask-row';
	},

	/**
	 * Function use to remove the dummy row which use to show the loading mask and
	 * {@link #isBuffering} set to false.
	 */
	removeGridRowLoadMask: function()
	{
		var rowMask = Ext.query('div#dummy-row', this.mainBody.dom)[0];
		if(Ext.isDefined(rowMask)) {
			Ext.get(rowMask).remove();
		}
		this.isBuffering = false;
	},

	/**
	 * Handler triggers when 'Show in groups' button was clicked.
	 * It is toggle the 'Show in groups' button and set the enable_grouping
	 * user settings.
	 *
	 * @param {Ext.menu.Item} mi The menu item which clicked.
	 * @param {Boolean} checked The checked true grouping is enabled else false.
	 */
	onShowGroupsClick: function(mi, checked)
	{
		if (!this.isAllowGrouping(this.cm.getDataIndex(this.hdCtxIndex))) {
			return true;
		}

		Grommunio.common.ui.grid.GridView.superclass.onShowGroupsClick.apply(this, arguments);

		var imgTag = mi.el.child('img');
		if(checked) {
			imgTag.addClass('x-menu-item-icon');
			imgTag.removeClass('k-hide-img');
		} else {
			imgTag.removeClass('x-menu-item-icon');
		}
		container.getSettingsModel().set('grommunio/v1/contexts/mail/enable_grouping', checked);
	},

	/**
	 * Handler triggers only when grouping is going to enable.
	 * @override
	 * @private
	 */
	onGroupByClick: function ()
	{
		this.applyGrouping();
		// Make sure the checkboxes get properly set when changing groups
		this.beforeMenuShow();
	},

	/**
	 * Apply grouping on store.
	 * It will apply grouping on default sort field.
	 */
	applyGrouping: function ()
	{
		var grid = this.grid;
		this.enableGrouping = true;

		// Grouping is allowed on default sort fields and message_size field
		// e.g For Inbox = message_delivery_time, Draft = last_modification_time
		// and message_size so on.
		var store = grid.getStore();

		var clickHeader = this.cm.getDataIndex(this.hdCtxIndex);
		var groupField = this.isAllowGrouping(clickHeader) ? clickHeader : store.defaultSortInfo.field;
		store.sortInfo.field = groupField;

		var direction = store.sortToggle[groupField];
		store.sortInfo.direction = Ext.isDefined(direction) ? direction : 'ASC';
		store.groupField = groupField;
		store.applyGrouping();
		grid.fireEvent('groupchange', grid, store.getGroupState());
		this.refresh();
	},

	/**
	 * Clear grouping from store.
	 */
	clearGrouping: function ()
	{
		var store = this.grid.getStore();
		store.remoteGroup = false;
		store.remoteSort = false;
		store.clearGrouping();
		store.remoteGroup = true;
		store.remoteSort = true;
		this.grid.fireEvent('groupchange', this, null);
	},

	/**
	 * Function which stop toggle the grouping.
	 */
	toggleGroup: Ext.emptyFn
});

Ext.reg('grommunio.gridview', Grommunio.common.ui.grid.GridView);
