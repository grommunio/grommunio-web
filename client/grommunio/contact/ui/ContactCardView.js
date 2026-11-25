/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.contact.ui');

/**
 * @class Grommunio.contact.ui.ContactCardView
 * @extends Grommunio.common.ui.DraggableDataView
 * @xtype grommunio.contactcardview
 *
 * this class creates layout of the cards view
 * dataview doesn't automatically manage the scrollbars itself
 * so we are adding a div as a container for card layout and giving it scrollbars manually
 */
Grommunio.contact.ui.ContactCardView = Ext.extend(Grommunio.common.ui.DraggableDataView, {
	/**
	 * @cfg {Grommunio.contact.ContactContext} context The context to which this view belongs
	 */
	context: undefined,

	/**
	 * The {@link Grommunio.contact.ContactContextModel} which is obtained from the {@link #context}.
	 * @property
	 * @type Grommunio.contact.ContactContextModel
	 */
	model: undefined,

	/**
	 * The {@link Grommunio.contact.ContactStore} which is obtained from the {@link #model}.
	 * @property
	 * @type Grommunio.contact.ContactStore
	 */
	store: undefined,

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
		if (!Ext.isDefined(config.store) && Ext.isDefined(config.model)) {
			config.store = config.model.getStore();
		}

		config.store = Ext.StoreMgr.lookup(config.store);

		config.plugins = Ext.value(config.plugins, []);
		config.plugins.push('grommunio.icondragselectorplugin');

		Ext.apply(this, config, {
			xtype: 'grommunio.contactcardview',
			border: false,
			loadingText: _('Loading contacts') + '...',
			deferEmptyText: false,
			emptyText: '<div class="emptytext-context">' +_('There are no items to show in this list. Update the filter for more results.') +'</div>',
			tpl: this.initTemplate(config.store),

			/*
			 * this is a required property
			 * itemSelector is used as an element selector query and it guides dataview to start re-rendering
			 * all elements that are child of this element, so without this property dataview will not know
			 * from which element it has to re-render elements so it will give error on refresh or store update
			 */
			itemSelector: 'div.grommunio-contact-cardview-card',
			multiSelect: true,
			selectedClass: 'grommunio-contact-cardview-card-selected',
			enableDrag: true,
			ddGroup: 'dd.mapiitem',
			supportLiveScroll: true
		});

		Grommunio.contact.ui.ContactCardView.superclass.constructor.call(this, config);

		this.initEvents();
	},

	/**
	 * initialize events for the card view
	 * @private
	 */
	initEvents: function()
	{
		this.on({
			'dblclick': this.onNodeDblClick,
			'contextmenu': this.onNodeContextMenu,
			'selectionchange': this.onSelectionChange,
			'afterrender': this.onAfterRender,
			scope: this
		});
	},

	/**
	 * Event handler called when contact card view rendered properly.
	 */
	onAfterRender: function()
	{
		var cardViewEl = Ext.get('contact-cardview');
		cardViewEl.on({
			'mouseenter': this.onMouseEnter.createDelegate(this, [cardViewEl], true),
			'mouseleave': this.onMouseLeave,
			scope: this
		});
	},

	/**
	 * The cards scroll in the container around the view.
	 * @return {Ext.Element} the scrolling element
	 */
	getLiveScrollEl: function()
	{
		return this.ownerCt.getEl();
	},

	/**
	 * The live scroll slider is shown in the card panel, which does not scroll.
	 * @return {Ext.Element} the element for the slider
	 */
	getSliderEl: function()
	{
		return Ext.get('contact-cardview') || this.getEl();
	},

	/**
	 * Event handler function will be called when any node is double clicked.
	 * @param {Grommunio.contact.ContactCardView} dataView data view object
	 * @param {Number} index index of node
	 * @param {HTMLElement} node node object
	 * @param {Ext.EventObject} event event object
	 * @private
	 */
	onNodeDblClick: function(dataView, index, node, event)
	{
		Grommunio.contact.Actions.openDialog(dataView.getSelectedRecords());
	},

	/**
	 * Event handler which is triggered when the {@link Grommunio.contact.ui.ContactCardView ContactCardView}
	 * {@link Grommunio.core.data.IPMRecord record} selection is changed. This will inform
	 * the {@link Grommunio.contact.ContactContextModel contextmodel} about the change.
	 *
	 * @param {Grommunio.contact.ui.ContactCardView} dataView The view object.
	 * @param {HTMLElement[]} selection Array of selected nodes.
	 * @private
	 */
	onSelectionChange: function(dataView, selections)
	{
		this.model.setSelectedRecords(dataView.getSelectedRecords());
	},

	/**
	 * Function will initialize {@link Ext.XTemplate XTemplate} and create layout for data view
	 *
	 * @param {Grommunio.contact.ContactStore} store The {@link Grommunio.contact.ContactStore} which contains all contacts.
	 * @return {Ext.XTemplate} xtemplate for layout
	 * @private
	 */
	initTemplate: function(store)
	{
		return new Ext.XTemplate(
			'<div class="grommunio-contact-cardview">',
				'<tpl for=".">',
					'{[this.renderCard(values)]}',
				'</tpl>',
			'</div>',
			{
				compiled: true, // compile immediately

				store: store,

				/**
				 * Hues for the avatars of contacts without a photo, picked by name so a
				 * contact keeps its colour.
				 */
				avatarHues: [ 211, 262, 328, 12, 32, 152, 178, 196 ],

				renderCard: function(values)
				{
					var encode = Ext.util.Format.htmlEncode;
					var isGroup = values.message_class === 'IPM.DistList';
					var name = values.display_name || values.fileas || values.company_name || '';

					var subtitle;
					if (isGroup) {
						subtitle = [ _('Distribution list') ];
					} else {
						// a contact without a name is shown by its company already
						subtitle = [ values.title || values.department_name, values.company_name ].filter(function(part) {
							return !Ext.isEmpty(part) && part !== name;
						});
					}

					var rows = [];
					var email = values.email_address_1 || values.email_address_2 || values.email_address_3;
					if (!Ext.isEmpty(email)) {
						rows.push(this.renderRow('mail', _('Email'), email));
					}
					var workPhone = values.business_telephone_number || values.business2_telephone_number;
					if (!Ext.isEmpty(workPhone)) {
						rows.push(this.renderRow('phone', _('Work'), workPhone));
					} else if (!Ext.isEmpty(values.primary_telephone_number)) {
						rows.push(this.renderRow('phone', _('Primary:'), values.primary_telephone_number));
					}
					if (!Ext.isEmpty(values.cellular_telephone_number)) {
						rows.push(this.renderRow('mobile', _('Mobile'), values.cellular_telephone_number));
					}

					return '<div class="grommunio-contact-cardview-card' + (isGroup ? ' k-ccard-group' : '') + '">' +
						'<div class="k-ccard-head">' +
							this.renderAvatar(values, isGroup) +
							'<div class="k-ccard-ident">' +
								'<div class="k-ccard-name" title="' + encode(name) + '">' + encode(name) + '</div>' +
								(subtitle.length ? '<div class="k-ccard-sub" title="' + encode(subtitle.join(' · ')) + '">' +
									encode(subtitle.join(' · ')) + '</div>' : '') +
							'</div>' +
						'</div>' +
						(rows.length ? '<div class="k-ccard-rows">' + rows.join('') + '</div>' : '') +
						'<div class="k-ccard-categories">' + this.getCategories(values) + '</div>' +
					'</div>';
				},

				renderRow: function(icon, label, value)
				{
					var encode = Ext.util.Format.htmlEncode;
					return '<div class="k-ccard-row" title="' + encode(label) + '">' +
						this.icons[icon] +
						'<span class="k-ccard-value">' + encode(value) + '</span>' +
					'</div>';
				},

				icons: {
					mail: '<svg class="k-ccard-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/></svg>',
					phone: '<svg class="k-ccard-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h2.6l1.4 4-2 1.4a12 12 0 0 0 6.5 6.5l1.4-2 4 1.4v2.6a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2.1-2.2z"/></svg>',
					mobile: '<svg class="k-ccard-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.3h2"/></svg>',
					group: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="17" cy="9.5" r="2.6"/><path d="M15.6 14.4A5 5 0 0 1 21 19.5"/></svg>'
				},

				renderAvatar: function(values, isGroup)
				{
					var url = this.getPhotoUrl(values);
					if (url) {
						return '<div class="k-ccard-avatar k-ccard-photo"><img src="' + Ext.util.Format.htmlEncode(url) + '" alt="" loading="lazy" decoding="async"></div>';
					}

					var key = values.display_name || values.fileas || values.company_name || '';
					var hash = 0;
					for (var i = 0; i < key.length; i++) {
						hash = (hash * 31 + key.charCodeAt(i)) % 9973;
					}
					var hue = this.avatarHues[hash % this.avatarHues.length];
					var content = isGroup ? this.icons.group : Ext.util.Format.htmlEncode(this.getInitials(values));

					return '<div class="k-ccard-avatar" style="--k-ccard-hue: ' + hue + ';" aria-hidden="true">' + content + '</div>';
				},

				getPhotoUrl: function(values)
				{
					var record = this.store.getById(values.entryid);
					if (record && record.isOpened() && record.get('has_picture')) {
						var attachmentStore = record.getAttachmentStore();
						var photo = attachmentStore.getAt(attachmentStore.findBy(function(item) {
							return item.get('attachment_contactphoto') === true && item.get('hidden') === true;
						}));
						if (photo) {
							return photo.getInlineImageUrl();
						}
					}
					if (Ext.isDefined(values.contact_photo_attach_num) && values.contact_photo_attach_num !== -1) {
						var url = container.getBaseURL();
						url = Ext.urlAppend(url, 'store=' + values.store_entryid);
						url = Ext.urlAppend(url, 'entryid=' + values.entryid);
						url = Ext.urlAppend(url, 'load=download_attachment');
						url = Ext.urlAppend(url, 'attachNum[]=' + encodeURIComponent(values.contact_photo_attach_num));
						return Ext.urlAppend(url, 'contentDispositionType=inline');
					}
					return null;
				},

				/**
				 * The first letters of the given name and the surname, or of the first and
				 * last word of the name. Digits and punctuation are skipped.
				 */
				getInitials: function(values)
				{
					var first = function(text) {
						var match = String(text || '').match(/\p{L}/u);
						return match ? match[0] : '';
					};
					var initials = first(values.given_name) + first(values.surname);
					if (initials.length < 2) {
						var words = String(values.display_name || values.fileas || values.company_name || '')
							.replace(/\(.*?\)/g, '').split(/\s+/).filter(function(word) {
								return (/\p{L}/u).test(word);
							});
						initials = words.length > 1 ? first(words[0]) + first(words[words.length - 1]) : first(words[0]);
					}
					return initials ? initials.toUpperCase() : '?';
				},

				getCategories: function(values)
				{
					var record = this.store.getById(values.entryid);
					var categories = Grommunio.common.categories.Util.getCategories(record);
					return Grommunio.common.categories.Util.getCategoriesHtml(categories);
				}
			}
		);
	}
});

Ext.reg('grommunio.contactcardview', Grommunio.contact.ui.ContactCardView);

