/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * #dependsFile client/grommunio/contact/ui/ContactCardView.js
 * #dependsFile client/grommunio/common/ui/CharacterStrip.js
 */
Ext.namespace('Grommunio.contact.ui');

/**
 * @class Grommunio.contact.ui.ContactCardPanel
 * @extends Ext.Panel
 * @xtype grommunio.contactcardpanel
 *
 * This is a wrapper panel for contact card view as data view doesn't support adding paging bar
 * so we need to add a wrapper panel to handle that, this class will also add {@link Grommunio.common.ui.CharacterStrip CharacterStrip}
 * to right side of view.
 */
Grommunio.contact.ui.ContactCardPanel = Ext.extend(Ext.Panel, {
	/**
	 * @cfg {Grommunio.contact.ContactContext} context The context to which this panel belongs
	 */
	context: undefined,

	/**
	 * The {@link Grommunio.contact.ContactContextModel} which is obtained from the {@link #context}.
	 * @property
	 * @type Grommunio.contact.ContactContextModel
	 */
	model: undefined,

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};

		if (!Ext.isDefined(config.model) && Ext.isDefined(config.context)) {
			config.model = config.context.getModel();
		}

		Ext.applyIf(config, {
			xtype: 'grommunio.contactcardpanel',
			border: false,
			layout: 'border',
			layoutConfig: {
				targetCls: ''		// hack to remove background from panel
			},
			/*
			 * Providing extra container for scrolling. So that mouse events, like mouse up and mouse down, doesn't fire in scrollbar of contact card view.
			 * Because, IE9 does not fire the 'mouseup' event while clicking on scrollbar which cause an unnecessary drag start and selection.
			 * For more info: https://connect.microsoft.com/IE/feedback/details/783058/scrollbar-trigger-mousedown-but-not-mouseup
			 */
			items: [{
				xtype: 'container',
				autoScroll: true,
				region: 'center',
				ref: 'cardScroller',
				items: [{
					xtype: 'grommunio.contactcardview',
					ref: '../cardView',
					context: config.context
				}]
			}, {
				region: 'east',
				xtype: 'grommunio.characterstrip',
				ref: 'characterStrip',
				cls: 'contact-characterstrip',
				width: 34,
				autoWidth: false,
				layout: {
					type: 'vbox',
					align: 'stretch'
				},
				// all contacts are listed, so there is no "all" entry
				characterData: [ '123', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
					'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z' ],
				listeners: {
					selectionchanged: this.onSelectionChanged,
					scope: this
				}
			}]
		});

		Grommunio.contact.ui.ContactCardPanel.superclass.constructor.call(this, config);
	},

	/**
	 * Starts following the scroll position of the cards with the {@link #characterStrip}.
	 * @private
	 */
	initEvents: function()
	{
		Grommunio.contact.ui.ContactCardPanel.superclass.initEvents.apply(this, arguments);

		this.indicatorTask = new Ext.util.DelayedTask(this.updateActiveCharacter, this);
		// the border layout renders the scroller after this panel
		var bindScroll = function() {
			this.mon(this.cardScroller.getEl(), 'scroll', this.onCardsScroll, this);
		};
		if (this.cardScroller.rendered) {
			bindScroll.call(this);
		} else {
			this.mon(this.cardScroller, 'afterrender', bindScroll, this, { single: true });
		}

		var store = this.model.getStore();
		this.mon(store, 'load', function() {
			this.indicatorTask.delay(50);
		}, this);
		this.mon(store, 'exception', this.cancelSeek, this);
		this.mon(this.model, {
			folderchange: this.cancelSeek,
			datamodechange: this.cancelSeek,
			searchstart: this.cancelSeek,
			scope: this
		});

		// Only the cards show photos, so only they ask the server to look them up
		this.on('show', this.onCardsShow, this);
		this.on('hide', this.onCardsHide, this);
		if (this.isVisible()) {
			this.onCardsShow();
		}
	},

	/**
	 * Asks the server for the contact photos while the cards are shown, and reloads
	 * the list once when it was loaded for another view without them.
	 * @private
	 */
	onCardsShow: function()
	{
		var store = this.model.getStore();
		if (store.baseParams.contact_photos === true) {
			return;
		}
		store.setBaseParam('contact_photos', true);
		// a list that is still loading was asked for without the photos
		if (store.isExecuting('list')) {
			store.on('load', this.reloadForPhotos, this, { single: true });
		} else {
			this.reloadForPhotos();
		}
	},

	/**
	 * Reloads the list when it holds contacts with a photo but without its attachment number.
	 * @private
	 */
	reloadForPhotos: function()
	{
		var store = this.model.getStore();
		var missing = store.getRange().some(function(record) {
			return record.get('has_picture') && record.get('contact_photo_attach_num') === -1;
		});
		if (missing && store.baseParams.contact_photos === true && !store.isExecuting('list')) {
			this.model.reload();
		}
	},

	/**
	 * @private
	 */
	onCardsHide: function()
	{
		delete this.model.getStore().baseParams.contact_photos;
		this.cancelSeek();
	},

	/**
	 * Event handler for the {@link Grommunio.common.ui.CharacterStrip#selectionchanged} event.
	 * Scrolls to the first contact filed under the character.
	 *
	 * @param {Grommunio.common.ui.CharacterStrip} strip Instance of {@link Grommunio.common.ui.CharacterStrip}
	 * @param {String} character character that is selected currently
	 * @private
	 */
	onSelectionChanged: function(strip, character)
	{
		this.seekCharacter(character);
	},

	/**
	 * Drops a running seek, e.g. when another folder is shown.
	 */
	cancelSeek: function()
	{
		this.seekToken = null;
		if (this.seekLoadHandler) {
			this.model.getStore().un('load', this.seekLoadHandler, this);
			delete this.seekLoadHandler;
		}
	},

	/**
	 * @param {Object} token The token of a seek
	 * @return {Boolean} true if the seek is still the current one and its folder is still shown
	 * @private
	 */
	isSeekCurrent: function(token)
	{
		var folder = this.model.getDefaultFolder();
		return !!token && token === this.seekToken && !!folder &&
			Grommunio.core.EntryId.compareEntryIds(token.folder, folder.get('entryid'));
	},

	/**
	 * Scrolls to the first contact whose "file as" starts with the character or comes
	 * after it. The server tells how many contacts come before it, so the ones that
	 * are not loaded yet are loaded up to there first.
	 * @param {String} character The character to seek
	 */
	seekCharacter: function(character)
	{
		var store = this.model.getStore();
		var folder = this.model.getDefaultFolder();
		this.cancelSeek();
		if (!folder) {
			return;
		}
		var token = this.seekToken = { folder: folder.get('entryid'), character: character };

		// The position is only meaningful in the order of the cards
		var sort = store.sortInfo || {};
		if (sort.field !== 'fileas' || sort.direction !== 'ASC') {
			this.seekLoadHandler = function() {
				this.cancelSeekLoad();
				if (this.isSeekCurrent(token)) {
					this.seekCharacter(character);
				}
			};
			store.on('load', this.seekLoadHandler, this);
			store.sort('fileas', 'ASC');
			return;
		}

		if (character === '123') {
			this.seekIndex(0, token);
			return;
		}

		var restriction = Grommunio.core.data.RestrictionFactory.dataResProperty('PT_STRING8:PSETID_Address:0x8005',
			Grommunio.core.mapi.Restrictions.RELOP_LT, character);

		// one row is enough, the answer is the number of contacts filed before the character
		container.getRequest().singleRequest('contactlistmodule', 'list', {
			store_entryid: folder.get('store_entryid'),
			entryid: folder.get('entryid'),
			restriction: { search: restriction, start: 0, limit: 1 }
		}, new Grommunio.core.data.AbstractResponseHandler({
			doList: function(response) {
				if (this.isSeekCurrent(token) && response && response.page) {
					this.seekIndex(response.page.totalrowcount, token);
				}
			}.createDelegate(this)
		}));
	},

	/**
	 * @private
	 */
	cancelSeekLoad: function()
	{
		if (this.seekLoadHandler) {
			this.model.getStore().un('load', this.seekLoadHandler, this);
			delete this.seekLoadHandler;
		}
	},

	/**
	 * Loads the contacts up to the given position in the folder and scrolls to the
	 * first card of the sought character there. The position only tells how far to
	 * load: the list can hold fewer contacts than the folder, e.g. without the private
	 * ones of a delegate, so the card itself is looked up among the loaded ones.
	 * @param {Number} index The number of contacts filed before the character
	 * @param {Object} token The seek this belongs to
	 * @private
	 */
	seekIndex: function(index, token)
	{
		var store = this.model.getStore();
		var total = store.getTotalCount();
		if (!this.isSeekCurrent(token) || total === 0) {
			return;
		}
		index = Math.min(index, total - 1);

		var pageSize = container.getSettingsModel().get('grommunio/v1/main/page_size');
		var liveScroll = container.isLiveScrollEnabled();
		var loaded = store.getStoreLength();
		var restriction = store.lastOptions && store.lastOptions.params && store.lastOptions.params.restriction;
		var start = (!liveScroll && restriction) ? (restriction.start || 0) : 0;
		var pageStart = liveScroll ? 0 : Math.floor(index / pageSize) * pageSize;

		// Done when the contact is loaded, or when nothing more can be loaded for it:
		// everything is there, the right page is shown, or the last block added nothing.
		var covered = index >= start && index < start + loaded;
		var exhausted = liveScroll ? (loaded >= total || loaded === token.loaded) : pageStart === start;
		if ((covered || exhausted) && !store.isExecuting('list')) {
			this.scrollToCard(this.findCard(Math.min(index - start, loaded - 1), token.character));
			return;
		}

		// Retry after the next load; a load for something else, like a reload, then
		// only leads to another look instead of ending the seek.
		this.cancelSeekLoad();
		this.seekLoadHandler = function() {
			this.cancelSeekLoad();
			this.seekIndex(index, token);
		};
		store.on('load', this.seekLoadHandler, this);
		if (store.isExecuting('list') || store.isExecuting('updatelist')) {
			return;
		}

		if (liveScroll) {
			token.loaded = loaded;
			// in blocks of at most ten pages, so a far letter does not load everything at once
			this.model.startLiveScroll(loaded, undefined, Math.min(index - loaded + pageSize, 10 * pageSize));
		} else {
			this.model.load({ params: { restriction: { start: pageStart, limit: pageSize } } });
		}
	},

	/**
	 * The first loaded card of the character, searched from the given index: back
	 * while the previous card is of the character or later, forward while the card
	 * comes before it.
	 * @param {Number} index The index to start from
	 * @param {String} character The sought character
	 * @return {Number} the index of the card
	 * @private
	 */
	findCard: function(index, character)
	{
		var store = this.model.getStore();
		var rank = this.getCharacterRank(character);
		var rankAt = function(i) {
			var record = store.getAt(i);
			return record ? this.getCharacterRank(this.getCharacter(record.get('fileas'))) : 0;
		}.createDelegate(this);

		index = Math.max(0, index);
		while (index > 0 && rankAt(index - 1) >= rank) {
			index--;
		}
		while (index < store.getCount() - 1 && rankAt(index) < rank) {
			index++;
		}
		return index;
	},

	/**
	 * Scrolls the card at the index to the top and marks it briefly.
	 * @param {Number} index The index of the card in the view
	 * @private
	 */
	scrollToCard: function(index)
	{
		var node = this.cardView.getNode(index);
		if (!node) {
			return;
		}
		// a pending update from a load would replace the sought character
		this.indicatorTask.cancel();
		if (this.seekToken) {
			this.characterStrip.setActiveCharacter(this.seekToken.character);
		}
		var scroller = this.cardScroller.getEl().dom;
		var top = scroller.scrollTop + node.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16;

		// The strip keeps the sought character: the contact may not reach the top when
		// it is near the end. Only the user's own scrolling moves the mark again.
		top = Math.max(0, Math.min(top, scroller.scrollHeight - scroller.clientHeight));
		if (Math.abs(top - scroller.scrollTop) > 1) {
			this.seeking = true;
			var done = function() {
				this.seeking = false;
			}.createDelegate(this);
			scroller.addEventListener('scrollend', done, { once: true });
			// fallback for browsers without scrollend
			Ext.defer(done, 3000);
			scroller.scrollTo({ top: top, behavior: 'smooth' });
		}

		Ext.fly(node).addClass('k-ccard-sought');
		Ext.defer(function() {
			Ext.fly(node).removeClass('k-ccard-sought');
		}, 1200);
	},

	/**
	 * Called when the cards scroll. Updates the {@link #characterStrip} when the user scrolls.
	 * @private
	 */
	onCardsScroll: function()
	{
		if (!this.seeking) {
			this.indicatorTask.delay(50);
		}
	},

	/**
	 * Marks the character of the first visible card in the {@link #characterStrip}.
	 * @private
	 */
	updateActiveCharacter: function()
	{
		if (this.seeking || !this.rendered || !this.cardView.rendered) {
			return;
		}
		var top = this.cardScroller.getEl().dom.getBoundingClientRect().top;
		var nodes = this.cardView.all.elements;
		for (var i = 0; i < nodes.length; i++) {
			if (nodes[i].getBoundingClientRect().bottom > top + 8) {
				var record = this.cardView.getRecord(nodes[i]);
				if (record) {
					this.characterStrip.setActiveCharacter(this.getCharacter(record.get('fileas')));
				}
				return;
			}
		}
	},

	/**
	 * The entry of the {@link #characterStrip} under which a "file as" is sorted. The
	 * server compares case-insensitively but byte by byte, so accented and other
	 * non-ASCII initials come after z.
	 * @param {String} fileas The "file as" of a contact
	 * @return {String} the character
	 * @private
	 */
	getCharacter: function(fileas)
	{
		var first = String(fileas || '').trim().charAt(0).toLowerCase();
		if ((/[a-z]/).test(first)) {
			return first;
		}
		return first > 'z' ? 'z' : '123';
	},

	/**
	 * @param {String} character An entry of the {@link #characterStrip}
	 * @return {Number} its position in the order of the cards
	 * @private
	 */
	getCharacterRank: function(character)
	{
		return character === '123' ? 0 : character.charCodeAt(0) - 96;
	}
});

Ext.reg('grommunio.contactcardpanel', Grommunio.contact.ui.ContactCardPanel);
