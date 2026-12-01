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
		var templateStrArr = [
			'<div class="grommunio-contact-cardview">',
				'<tpl for=".">',
					'<div class="grommunio-contact-cardview-card">',
						'<div class="x-panel">',
							'<div class="x-panel-tl">',
								'<div class="x-panel-tr">',
									'<div class="x-panel-tc">',
										'<div class="x-panel-header">',
											'<span class="x-panel-header-text">',
												'<tpl if="values.message_class==\'IPM.DistList\'">' + _('[Group]') + " " +'</tpl>{fileas:htmlEncodeUndef}',
											'</span>',
										'</div>',
									'</div>',
								'</div>',
							'</div>',
							'<div class="x-panel-bwrap">',
								'<div class="x-panel-body grommunio-card-body">',
									// content
									'<p class="grommunio-contact-cardview-card-title">{display_name:htmlEncode}</p>',
									'<p>{company_name:htmlEncodeUndef}</p>',
									'<table>',
										'<tpl if="!Ext.isEmpty(values.title)"><td><p>{title:htmlEncodeUndef}</p></td></tpl>',
										'<tpl if="!Ext.isEmpty(values.department_name) && Ext.isEmpty(values.title)">',
											'<td><p>{department_name:htmlEncodeUndef}</p></td>',
										'</tpl>',
										'<tpl if="!Ext.isEmpty(values.business_telephone_number)">',
											'<tr><td class="contact-card-label">' + _('Work:') + ' {business_telephone_number:htmlEncode}</td></tr>',
										'</tpl>',
										'<tpl if="!Ext.isEmpty(values.business2_telephone_number) && Ext.isEmpty(values.business_telephone_number)">',
											'<tr><td class="contact-card-label">' + _('Work:') + ' {business2_telephone_number:htmlEncode}</td></tr>',
										'</tpl>',
										'<tpl if="!Ext.isEmpty(values.primary_telephone_number) && Ext.isEmpty(values.business_telephone_number)',
											'&& Ext.isEmpty(values.business2_telephone_number)">',
											'<tr><td class="contact-card-label">' + _('Primary:') + ' {primary_telephone_number:htmlEncode}</td></tr>',
										'</tpl>',
										'<tpl if="!Ext.isEmpty(values.cellular_telephone_number)">',
											'<tr><td class="contact-card-label">' + _('Mobile:') + ' {cellular_telephone_number:htmlEncode}</td></tr>',
										'</tpl>',
										'<tpl if="!Ext.isEmpty(values.email_address_1)"><tr><td>{email_address_1:htmlEncode}</td></tr></tpl>',
										'<tpl if="!Ext.isEmpty(values.email_address_2) && Ext.isEmpty(values.email_address_1)">',
											'<tr><td>{email_address_2:htmlEncode}</td></tr>',
										'</tpl>',
										'<tpl if="!Ext.isEmpty(values.email_address_3) && Ext.isEmpty(values.email_address_2) && Ext.isEmpty(values.email_address_1)">',
											'<tr><td>{email_address_3:htmlEncode}</td></tr>',
										'</tpl>',
										'<tr><td>{[this.getCategories(values)]}</td></tr>',
									'</table>',
								'</div>',
								'{[this.getInitials(values)]}',
							'</div>',
						'</div>',
					'</div>',
				'</tpl>',
			'</div>'
		];

		return new Ext.XTemplate(templateStrArr.join(''), {
			compiled: true, // compile immediately

			store: store,

			getInitials: function(values)
			{
				var record = this.store.getById(values.entryid);
				if (record.isOpened() && record.get('has_picture')){
					var attachmentStore = record.getAttachmentStore();
					var index = attachmentStore.findBy(function(item) {
						return item.get('attachment_contactphoto') === true && item.get('hidden') === true;
					});
					var contactPhoto = attachmentStore.getAt(index);

					return `<div class="k-contact_cardview_photo">
						<img src=${contactPhoto.getInlineImageUrl()} alt="${Ext.util.Format.htmlEncode(values.display_name || '')}">
					</div>`;
				} else if (values.contact_photo_attach_num !== -1){
					var url = container.getBaseURL();
					url = Ext.urlAppend(url, 'store=' + values.store_entryid);
					url = Ext.urlAppend(url, 'entryid=' + values.entryid);
					url = Ext.urlAppend(url, 'load=download_attachment');
					url = Ext.urlAppend(url, 'attachNum[]=' + encodeURIComponent(values.contact_photo_attach_num));
					url = Ext.urlAppend(url, 'contentDispositionType=inline');

					return `<div class="k-contact_cardview_photo">
						<img src=${url} alt="${Ext.util.Format.htmlEncode(values.display_name || '')}">
					</div>`;
				} else {
					// Contacts can have empty display names. Fall back to question mark.
					var contactInitials = "?";
					var displayName = `${values.given_name} ${values.surname}`;
					if (!Ext.isEmpty(displayName)) {
						 displayName = displayName.replace(/\(.*?\)/g, '').trim().split(' ');
						contactInitials = displayName.length > 1 ? displayName.shift().charAt(0) + displayName.pop().charAt(0) : displayName.shift().charAt(0);
					}
					return `<div class="k-contact-cardview-initials"> ${contactInitials.toUpperCase()} </div>`;
				}
			},

			getCategories: function(values)
			{
				var record = this.store.getById(values.entryid);
				var categories = Grommunio.common.categories.Util.getCategories(record);
				return Grommunio.common.categories.Util.getCategoriesHtml(categories);
			}
		});
	}
});

Ext.reg('grommunio.contactcardview', Grommunio.contact.ui.ContactCardView);

