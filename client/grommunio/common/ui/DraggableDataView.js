/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.common.ui');

/**
 * @class Grommunio.common.ui.DraggableDataView
 * @extends Ext.DataView
 * @xtype grommunio.draggabledataview
 */
Grommunio.common.ui.DraggableDataView = Ext.extend(Ext.DataView, {
	/**
	 * @cfg {String} ddGroup The DD group this DataView belongs to. Defaults to 'DataDD' if not specified.
	 */
	ddGroup: undefined,

	/**
	 * @cfg {Boolean} enableDragDrop Enables dragging of the selected items of the DataView. Defaults to false.
	 */
	enableDragDrop: false,

	/**
	 * @cfg {Boolean} enableDrop true to enable just drag
	 */
	enableDrop: false,

	/**
	 * The dropZone used by this tree if drop is enabled (see {@link #enableDrop})
	 * @property
	 * @type Ext.dd.DropZone
	 */
	dropZone: undefined,

	/**
	 * @cfg {Object} dropConfig Custom config to pass to the {@link Ext.dd.DropZone} instance
	 */
	dropConfig: undefined,

	/**
	 * @cfg {Boolean} enableDrop true to enable just drag
	 */
	enableDrag: false,

	/**
	 * The dragZone used by this tree if drag is enabled (see {@link #enableDrag})
	 * @property
	 * @type Ext.dd.DragZone
	 */
	dragZone: undefined,

	/**
	 * @cfg {Object} dragConfig Custom config to pass to the {@link Ext.dd.DragZone} instance
	 */
	dragConfig: undefined,

	/**
	 * We are creating this element as div element, to render template within this element.
	 * @property
	 * @type Ext.Element
	 * @private
	 */
	templateEl: undefined,

	/**
	 * @cfg {Boolean} supportLiveScroll True if the view loads the next block of items
	 * when it is scrolled near its end, while infinite scroll is enabled.
	 */
	supportLiveScroll: false,

	/**
	 * The live scroll loading indicator shown below the items.
	 * @property
	 * @type Ext.Element
	 * @private
	 */
	liveScrollMask: undefined,

	/**
	 * The number of loaded items when the view last asked for more items because
	 * it could not scroll. Stops asking again when that request added nothing.
	 * @property
	 * @type Number
	 * @private
	 */
	liveScrollFillCursor: undefined,

	/**
	 * @constructor
	 * @param {Object} config configuration object.
	 */
	constructor: function(config)
	{
		config = config || {};

		config.plugins = Ext.value(config.plugins, []);
		config.plugins.push({
			ptype: 'grommunio.enablefocusplugin'
		});

		Grommunio.common.ui.DraggableDataView.superclass.constructor.call(this, config);
	},

	/**
	 * Called during rendering of the DataView. When {@link #enableDD Drag & Drop} has
	 * been enabled. This will initialize the {@link #dropZone} and {@link #dragZone}
	 * to enable drag & drop for this view.
	 * @private
	 */
	onRender: function()
	{
		Grommunio.common.ui.DraggableDataView.superclass.onRender.apply(this, arguments);

		/*
		 * We are using 'grommunio.enablefocusplugin' plugin with this view, the plugin adds
		 * anchor element within component's {@link #el element}, Dataview also renders its
		 * template inside {@link #el element}. So whenever data is changed, dataview
		 * recreates the {@link #el element} so anchor tag added by the plugin will be removed,
		 * so here we are creating new templateEl inside {@link #el element} as a child in which
		 * data view will render its template.
		 */
		var element = this.getEl();
		this.templateEl = element.createChild({ tag: this.autoEl });

		if (this.supportLiveScroll) {
			this.on('afterrender', this.initLiveScroll, this, { single: true });
		}

		if ((this.enableDragDrop || this.enableDrop) && !this.dropZone) {
			this.dropZone = new Ext.dd.DropZone(this.getEl(), this.dropConfig || {
				ddGroup: this.ddGroup || 'DataDD'
			});
		}

		// Initialize a special DragZone which has support for dragging MAPIRecord objects
		// from a DataView into the hierarchy.
		if ((this.enableDragDrop || this.enableDrag) && !this.dragZone) {
			this.dragZone = new Grommunio.common.ui.DataDragZone(this, this.dragConfig || {
				ddGroup: this.ddGroup || 'DataDD'
			});
		}
	},

	/**
	 * Called when the data-view has been rendered.
	 * This activate the keymap on the element of this component after the normal operations of
	 * afterRender have been completed.
	 * @private
	 */
	afterRender: function()
	{
		Grommunio.common.ui.DraggableDataView.superclass.afterRender.apply(this, arguments);
		// This will activate keymaps for mapID 'view.mapimessage'
		Grommunio.core.KeyMapMgr.activate(this, 'view.mapimessage');

		// Keyboard requests never reach the template element the view listens on.
		this.mon(this.getEl(), 'contextmenu', this.onKeyboardContextMenu, this);
	},

	/**
	 * Event handler which is triggered when the user opens the context menu on a node.
	 *
	 * @param {Grommunio.common.ui.DraggableDataView} dataView This view
	 * @param {Number} index The index of the node
	 * @param {HTMLElement} node The node on which the context menu was requested
	 * @param {Ext.EventObject} event The event structure
	 * @private
	 */
	onNodeContextMenu: function(dataView, index, node, event)
	{
		this.openContextMenuForNode(index, node, event);
	},

	/**
	 * Open the context menu for the given node.
	 *
	 * @param {Number} index The index of the node
	 * @param {HTMLElement} node The node to open the context menu for
	 * @param {Ext.EventObject} event The event which requested the context menu
	 * @return {Ext.menu.Menu} The context menu which was opened
	 * @protected
	 */
	openContextMenuForNode: function(index, node, event)
	{
		if (!this.isSelected(node)) {
			this.select(node);
		}

		return Grommunio.core.data.UIFactory.openDefaultContextMenu(this.getSelectedRecords(), { position: event.getXY() });
	},

	/**
	 * Event handler for the 'contextmenu' event on the {@link #el element}. The context
	 * menu key (and Shift + F10) fire the event on the off-screen focus element of the
	 * {@link Grommunio.core.plugins.EnableFocusPlugin plugin} instead of on a node. Such a
	 * request is handled on the node which was selected last.
	 *
	 * @param {Ext.EventObject} event The event structure
	 * @private
	 */
	onKeyboardContextMenu: function(event)
	{
		if (!Grommunio.core.data.UIFactory.isKeyboardContextMenu(event)) {
			return;
		}

		// 'last' is false when the view has no selection.
		var index = this.last;
		var node = Ext.isNumber(index) ? this.getNode(index) : null;
		if (!node) {
			return;
		}

		event.stopEvent();

		// The keyboard provides no position and the focus element is off-screen.
		var menuEvent = new Ext.EventObjectImpl(event);
		var xy = Ext.fly(node).getXY();
		menuEvent.xy = [xy[0] + 8, xy[1] + 16];

		var menu = this.openContextMenuForNode(index, node, menuEvent);
		var plugin = this.enableFocusPlugin;
		Grommunio.core.data.UIFactory.initKeyboardMenuNavigation(menu, plugin ? plugin.focusEl : undefined);
	},

	/**
	 * Override the method {@link Ext.DataView#getTemplateTarget} to change target element
	 * for template to render, we have create new templateEl otherwise when template is
	 * rendered it will remove our focus {@link #focusEl element}.
	 * @private
	 */
	getTemplateTarget: function()
	{
		if(this.templateEl) {
			return this.templateEl;
		} else {
			return Grommunio.common.ui.DraggableDataView.superclass.getTemplateTarget.apply(this);
		}
	},

	/**
	 * Called to get grid's drag proxy text.
	 * This will use 'ngettext' to return a properly formatted plural sentence.
	 * @return {String} The text
	 */
	getDragDropText: function()
	{
		var count = this.getSelectionCount();
		return String.format(ngettext('{0} selected item', '{0} selected items', count), count);
	},

	/**
	 * Event handler which triggered when mouse enter/over the {@link Ext.DataView}.
	 * It will also shows the notification/slider at bottom-center of {@link Ext.DataView}.
	 * which contains the {@link Grommunio.common.ui.PagingToolbar PagingToolbar}.
	 * @param {Ext.EventObjectImpl} EventObjImpl Event object
	 * @param {HTMLElement} node The target node
	 * @param {Ext.EventObject} eventObj The raw event object
	 * @param {Ext.Element} parentCt The element on which paging slider should show.
	 */
	onMouseEnter: function(EventObjImpl, node, eventObj ,parentCt)
	{
		if (!this.isPagingEnabled()) {
			return;
		}
		container.getNotifier().notify('pagination.paging', undefined, undefined,{
			parentEl: !Ext.isEmpty(parentCt) ? parentCt : this.getEl(),
			model: this.model,
			store: this.store
		});
	},

	/**
	 * Event handler which triggered when mouse leaves the {@link Ext.DataView}
	 * It will destroy the slider from bottom-center of {@link Ext.DataView}.
	 */
	onMouseLeave: function()
	{
		if (!this.isPagingEnabled()) {
			return;
		}
		container.getNotifier().notify('pagination.paging', undefined, undefined,{
			destroy: true
		});
	},

	/**
	 * @return {Boolean} true if the view offers pages instead of loading more items on scrolling
	 */
	isPagingEnabled: function()
	{
		return !container.isLiveScrollEnabled() || !this.supportLiveScroll;
	},

	/**
	 * The element which scrolls the items. Views whose items scroll in a container
	 * or in a wrapper of their template override this.
	 * @return {Ext.Element} the scrolling element
	 */
	getLiveScrollEl: function()
	{
		return this.getEl();
	},

	/**
	 * The element in which the live scroll slider is shown. It must not scroll itself.
	 * @return {Ext.Element} the element for the slider
	 */
	getSliderEl: function()
	{
		return this.getEl();
	},

	/**
	 * Starts listening for scrolling and for the loads of the {@link #store}.
	 * @private
	 */
	initLiveScroll: function()
	{
		// Scroll events do not bubble, but they can be captured. The scrolling element
		// may be a wrapper inside the template that is rendered again on every refresh,
		// or a container around the view.
		var scrollEl = this.getLiveScrollEl();
		var bindEl = scrollEl.contains(this.getEl()) && scrollEl.dom !== this.getEl().dom ? scrollEl : this.getEl();
		var onScroll = this.onLiveScrollElScroll.createDelegate(this);
		bindEl.dom.addEventListener('scroll', onScroll, true);
		this.on('beforedestroy', function() {
			if (bindEl.dom) {
				bindEl.dom.removeEventListener('scroll', onScroll, true);
			}
		}, this, { single: true });

		this.mon(this.store, {
			load: this.onLiveScrollStoreLoad,
			exception: this.hideLiveScrollMask,
			write: this.onLiveScrollStoreWrite,
			scope: this
		});

		// The store may have been loaded before the view was shown, and a larger
		// view may leave room for more items. Check whenever that can change.
		var scrollOwner = this.ownerCt && scrollEl.dom === this.ownerCt.getEl().dom ? this.ownerCt : this;
		this.mon(scrollOwner, 'resize', this.checkLiveScrollFill, this);
		var card = this.findParentBy(function(c) {
			return c.ownerCt && c.ownerCt.getLayout && c.ownerCt.getLayout() instanceof Ext.layout.CardLayout;
		});
		if (!card && this.ownerCt && this.ownerCt.getLayout && this.ownerCt.getLayout() instanceof Ext.layout.CardLayout) {
			card = this;
		}
		if (card) {
			this.mon(card, { activate: this.checkLiveScrollFill, show: this.checkLiveScrollFill, scope: this });
		}
		this.checkLiveScrollFill();
	},

	/**
	 * Called when the {@link #getLiveScrollEl scrolling element} scrolls. Shows how many items
	 * are loaded and loads the next block near the end.
	 * @private
	 */
	onLiveScrollElScroll: function()
	{
		if (this.isPagingEnabled()) {
			return;
		}

		var el = this.getLiveScrollEl().dom;
		var max = el.scrollHeight - el.clientHeight;
		if (max > 0 && el.scrollTop > max * 0.9) {
			this.loadNextBlock();
		}

		container.getNotifier().notify('pagination.livescroll', undefined, undefined, {
			parentEl: this.getSliderEl(),
			model: this.model,
			store: this.store
		});
	},

	/**
	 * Asks the model for the next block of items, unless everything is loaded or
	 * a load is running.
	 * @return {Boolean} true if a block was requested
	 * @private
	 */
	loadNextBlock: function()
	{
		var store = this.store;
		if (this.isPagingEnabled() || !this.model || store.isExecuting('list') || store.isExecuting('updatelist')) {
			return false;
		}

		var cursor = store.getStoreLength();
		if (cursor >= store.getTotalCount()) {
			return false;
		}

		this.model.startLiveScroll(cursor);
		return true;
	},

	/**
	 * Loads further items while the loaded ones do not fill the view, as nothing
	 * can be scrolled then. Also refills the view after items were deleted.
	 * @private
	 */
	checkLiveScrollFill: function()
	{
		Ext.defer(function() {
			if (this.isDestroyed || !this.rendered || this.isPagingEnabled() || !this.getEl().isVisible(true)) {
				return;
			}

			var el = this.getLiveScrollEl().dom;
			var cursor = this.store.getStoreLength();
			if (el.clientHeight > 0 && el.scrollHeight <= el.clientHeight && cursor !== this.liveScrollFillCursor) {
				if (this.loadNextBlock()) {
					this.liveScrollFillCursor = cursor;
				}
			}
		}, 1, this);
	},

	/**
	 * Refills the view once deleted items are gone on the server as well. Asking
	 * earlier would offset the next block by items that are about to disappear.
	 * @param {Ext.data.Store} store The store
	 * @param {String} action The write action
	 * @private
	 */
	onLiveScrollStoreWrite: function(store, action)
	{
		if (action === 'destroy') {
			// fewer items mean another offset for the next block
			delete this.liveScrollFillCursor;
			this.checkLiveScrollFill();
		}
	},

	/**
	 * Skips the loading text of the DataView for a live scroll block, which would
	 * replace the items that are already shown. Shows a loading indicator below them instead.
	 * @param {Ext.data.Store} store The store which is loading
	 * @param {Object} options The load options
	 * @private
	 */
	onBeforeLoad: function(store, options)
	{
		if (options && options.actionType === Grommunio.core.Actions['updatelist']) {
			this.showLiveScrollMask();
			return;
		}
		Grommunio.common.ui.DraggableDataView.superclass.onBeforeLoad.apply(this, arguments);
	},

	/**
	 * Called when the {@link #store} has loaded.
	 * @param {Ext.data.Store} store The store
	 * @param {Ext.data.Record[]} records The loaded records
	 * @param {Object} options The load options
	 * @private
	 */
	onLiveScrollStoreLoad: function(store, records, options)
	{
		this.hideLiveScrollMask();

		// A new list (another folder or letter) starts at the top. Otherwise the old
		// scroll position could immediately ask for its next block.
		if (options && options.actionType === Grommunio.core.Actions['list']) {
			delete this.liveScrollFillCursor;
			if (options.reload !== true && this.rendered) {
				this.getLiveScrollEl().dom.scrollTop = 0;
			}
		}

		this.checkLiveScrollFill();
	},

	/**
	 * @private
	 */
	showLiveScrollMask: function()
	{
		if (this.rendered && !this.liveScrollMask) {
			this.liveScrollMask = this.getTemplateTarget().createChild({
				cls: 'k-dataview-livescroll-loading',
				html: '<div class="loading-indicator">' + Ext.util.Format.htmlEncode(this.loadingText || _('Loading') + '...') + '</div>'
			});
		}
	},

	/**
	 * @private
	 */
	hideLiveScrollMask: function()
	{
		if (this.liveScrollMask) {
			this.liveScrollMask.remove();
			delete this.liveScrollMask;
		}
	}
});

Ext.reg('grommunio.draggabledataview', Grommunio.common.ui.DraggableDataView);
