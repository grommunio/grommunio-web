/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.common.categories');

/**
 * @class Grommunio.common.categories.Util
 * @extends Object
 *
 * Collection of common functions to handle categories
 */
Grommunio.common.categories.Util = {
	/**
	 * An instance of the categoryStore class
	 * @property
	 * @type {Grommunio.common.categories.data.CategoriesStore}
	 */
	categoriesStore: null,

	/**
	 * The color that will be used for labels of categories that don't have a color. It is a rbg hex string.
	 * @property
	 * @type {String}
	 */
	defaultCategoryColor: '#BDC3C7',

	/**
	 * The template of the category blocks
	 * @property
	 * @type {Ext.Template/String}
	 */
	categoriesHtmlTemplate:
		'<tpl if="!Ext.isEmpty(values)">' +
			'<tpl for=".">' +
				'<span class="k-category-block {colorClass}" role="listitem" '+
						'<tpl if="!Ext.isEmpty(values.backgroundColor)">style="background-color:{backgroundColor}!important;"</tpl>'+
				'>' +
					'{name}' +
				'</span>' +
			'</tpl>' +
		'</tpl>',

	/**
	 * Will (re)create the {@link #categoriesStore}, so it will have the latest changes
	 * If any changes are done to the categories, the code that did the change must
	 * call this function!
	 */
	loadCategoriesStore: function()
	{
		this.categoriesStore = new Grommunio.common.categories.data.CategoriesStore();
	},

	/**
	 * Returns the categories of all messages of a conversation.
	 *
	 * @param {Grommunio.core.data.IPMRecord} header The conversation header record
	 * @return {String[]} An array of strings, one for each category
	 */
	getConversationCategories: function(header)
	{
		var store = header.getStore();
		if (!store || !Ext.isFunction(store.getConversationItemsFromHeaderRecord)) {
			return [];
		}

		return this.getAllCategories(store.getConversationItemsFromHeaderRecord(header));
	},

	/**
	 * Transforms the category property string of a {@link Grommunio.core.data.IPMRecord record}
	 * into an array with strings.
	 *
	 * @param {Grommunio.core.data.IPMRecord} record
	 * @return {String[]} An array of strings, one for each category
	 */
	getCategories: function(record)
	{
		// It can happen that callers pass a null/undefined record when clearing a view.
		// Guard the helper so it quietly returns an empty array instead of crashing.
		if (!record || typeof record.get !== 'function') {
			return [];
		}

		var categories = [];
		if ( !Ext.isEmpty(record.get('categories')) ){
			categories = record.get('categories').replace(/;?\s*$/, '').split('; ');
		}

		// Old-style coloured flags (set before follow-up flags existed, or by
		// other clients) are shown as a category of the matching colour. A red
		// flag is the modern follow-up / tracking flag - Outlook uses it in
		// every locale and IMAP sets it too - so it must stay a flag only and
		// never turn into a "Red" category. Keying off the icon (rather than a
		// localised flag_request text) keeps this locale- and client-independent.
		if ( record.get('flag_status')===Grommunio.core.mapi.FlagStatus.flagged && record.get('flag_icon')!==Grommunio.core.mapi.FlagIcon.red ){
			var flagColor = record.get('flag_icon');
			var flagCategoryName = this.getCategoryNameByFlagColor(flagColor, record.get('store_entryid'));

			// The flag could already be set as a real category. In that case
			// we will not add it again.
			if ( flagCategoryName && categories.indexOf(flagCategoryName) === -1 ){
				categories.push(flagCategoryName);
			}
		}

		// Since the new implementation of categories, labels are deprecated and will
		// also be displayed as categories. So if a label was set, we will add it
		// to the categories.
		if ( record.get('label') ) {
			var label = Grommunio.core.mapi.AppointmentLabels.getName(record.get('label'));
			if (label) {
				label = label.replace("_", " ");
				var index = categories.indexOf(label);
				if ( index > -1 ){
					// The set label is also set as a category. A label will always
					// be added as last category (because that defines the color of
					// an appointment), so we will remove it from the categories first,
					// and then add it as last.
					categories.splice(index, 1);
				}
				categories.push(label);
			}
		}

		// If a category exists in the managed category list we must make sure we
		// will use the name in the list to avoid case sensitivity issues. Resolve
		// against the record's own mailbox list so items in a shared mailbox
		// normalise against that mailbox rather than the current user's list.
		var categoriesStore = this.getCategoriesStoreForId(record.get('store_entryid'));
		categories = categories.map(function(category){
			var index = categoriesStore.findExactCaseInsensitive('category', category);
			if ( index>=0 ){
				return categoriesStore.getAt(index).get('category');
			}

			return category;
		}, this);


		return categories;
	},

	/**
	 * Sets the given categories on the given records.
	 *
	 * @param {Grommunio.core.data.IPMRecord[]} records The record(s) on which the
	 * given categories must be set.
	 * @param {String[]} categories An array with the category names that must be
	 * set on the record(s)
	 * @param {Boolean} doSave Set to true to save the records to the backend
	 */
	setCategories: function(records, categories, doSave)
	{
		// Make sure we have a boolean
		doSave = doSave === true;

		var stores = [];

		if ( categories.length>0 ){
			categories = categories.join('; ') + ';';
		} else {
			categories = '';
		}

		Ext.each(records, function(record){
			record.set('categories', categories);
			// Notes remember whether categories or their color dropdown most recently
			// controlled the background. A category change makes categories current.
			if (record.fields && record.fields.get('use_category_color')) {
				record.set('use_category_color', true);
			}
			if ( doSave && record.store && stores.indexOf(record.store)===-1 ){
				stores.push(record.store);
			}
		}, this);

		// Save the changes if requested
		if ( doSave ){
			Ext.each(stores, function(store){
				store.save();
			});
		}
	},

	/**
	 * Adds the given category to all given records. Saves the
	 * records if requested.
	 *
	 * @param {Grommunio.core.data.IPMRecord[]} records The records
	 * to which the category will be added.
	 * @param {String} category The category name that must be
	 * added to the record(s)
	 * @param {Boolean} doSave Set to true to save the records to the backend
	 * @param {Grommunio.core.data.IPMStore} store (optional) store holding
	 * records on which categories apply.
	 */
	addCategory: function(records, category, doSave, store)
	{
		// Make sure we have a boolean
		doSave = doSave === true;

		// Add the category to all records
		Ext.each(records, function(record){
			// when categories context menu is open and mean while
			// if grid gets reload in that case record.store is null.
			// to overcome this problem we again find that record from given store
			// in parameter.
			if(Ext.isEmpty(record.getStore()) && Ext.isDefined(store)) {
				record = store.getById(record.get('entryid'));
			}

			var categories = this.getCategories(record);
			if ( categories.indexOf(category) === -1 ){
				// If the record has a label, we will first remove that
				// (labels have been deprecated since the implementation
				// of the new categories)
				// Note: The getCategories function has already added the flag
				// to the categories
				if ( record.get('label') ){
					record.set('label', 0);
				}

				categories.push(category);
				this.setCategories(record, categories, false);

				if ( doSave ){
					record.save();
				}
			}
		}, this);
	},

	/**
	 * Returns an array with all categories that all the given records have in common.
	 *
	 * @param {Grommunio.core.data.IPMRecord[]} records
	 * @return {String[]} An array of strings, one for each category
	 */
	getCommonCategories: function(records)
	{
		if ( Ext.isEmpty(records) ){
			return [];
		}

		if ( !Ext.isArray(records) ){
			records = [records];
		}

		// We'll start with the categories of the first record, and will then remove
		// any category that isn't set on one of the other records
		var selectedCategories = Grommunio.common.categories.Util.getCategories(records[0]);
		Ext.each(records, function(record, index){
			if ( index === 0 ) {
				return;
			}
			var categories = Grommunio.common.categories.Util.getCategories(record);
			var categoriesToBeRemovedFromSelection = [];
			Ext.each(selectedCategories, function(category) {
				if ( categories.indexOf(category) === -1 ){
					categoriesToBeRemovedFromSelection.push(category);
				}
			}, this);
			Ext.each(categoriesToBeRemovedFromSelection, function(categoryToBeRemovedFromSelection){
				selectedCategories.splice(selectedCategories.indexOf(categoryToBeRemovedFromSelection), 1);
			});
		}, this);

		return selectedCategories;
	},

	/**
	 * Returns an array with all categories that are set on the given records.
	 *
	 * @param {Grommunio.core.data.IPMRecord[]} records
	 * @return {String[]} An array of strings, one for each category
	 */
	getAllCategories: function(records) {
		if ( !Ext.isArray(records) ){
			records = [records];
		}

		var categories = [];
		Ext.each(records, function(record){
			categories = categories.concat(this.getCategories(record));
		}, this);

		return Ext.unique(categories);
	},

	/**
	 * Removes a given category from the given records
	 *
	 * @param {Grommunio.core.data.IPMRecord[]} records The records for which the category
	 * will be removed
	 * @param {String} category The category that will be removed
	 * @param {Boolean} doSave Set to true to save the records to the backend
	 * @param {Grommunio.core.data.IPMStore} store (optional) holding
	 * records on which category going to remove.
	 */
	removeCategory: function(records, category, doSave, store)
	{
		if ( !Ext.isArray(records) ){
			records = [records];
		}

		// Make sure we have a boolean
		doSave = doSave === true;

		Ext.each(records, function(record){
			// when categories context menu is open and mean while
			// if grid gets reload in that case record.store is null.
			// to overcome this problem we again find that record from given store
			// in parameter.
			if(Ext.isEmpty(record.getStore()) && Ext.isDefined(store)) {
				record = store.getById(record.get('entryid'));
			}
			var categories = this.getCategories(record);
			var index = categories.indexOf(category);
			var label = record.get('label') ? Grommunio.core.mapi.AppointmentLabels.getDisplayName(record.get('label')) : '';
			if ( index > -1 ){
				categories.splice(index, 1);
				this.setCategories(record, categories, false);
			}

			// Since the new implementation of categories, flags will be
			// displayed as a category. This means that the category that
			// is being removed could also be a flag!
			// Note that the getCategories method has already added it.
			// Mirror the icon-based discriminator used in getCategories: a red
			// flag is the follow-up/tracking flag and is never a category.
			if ( record.get('flag_status') === Grommunio.core.mapi.FlagStatus.flagged && record.get('flag_icon')!==Grommunio.core.mapi.FlagIcon.red ){
				var flagColor = record.get('flag_icon');
				var flagCategoryName = this.getCategoryNameByFlagColor(flagColor, record.get('store_entryid'));
				if ( flagCategoryName === category ){
					var flagProperties = Grommunio.common.flags.Util.getFlagBaseProperties();
					Ext.apply(flagProperties, Grommunio.common.flags.Util.getFlagPropertiesNoDate());
					record.beginEdit();
					for ( var property in flagProperties ){
						record.set(property, flagProperties[property]);
					}
					record.endEdit();
				}
			}

			// Since the new implementation of categories, labels will be
			// displayed as a category. This means that the category that
			// is removed could also be a label
			// Note that the getCategories method has already added it!
			if ( label === category ){
				record.set('label', 0);
			}

			// flag_icon covers clearing a colour flag whose flag_request
			// already read 'Follow up' (English Outlook quick flags)
			var recordModified = record.isModified('categories') || record.isModified('label') ||
				record.isModified('flag_request') || record.isModified('flag_icon');
			if ( recordModified && doSave ){
				record.save();
			}
		}, this);
	},

	/**
	 * Matches a flag color to a category name and returns this category name.
	 *
	 * @param {Grommunio.core.mapi.FlagIcon} flagColorIndex The flag color
	 * @return {String} The matching category name
	 */
	getCategoryNameByFlagColor: function(flagColorIndex, storeEntryId)
	{
		// Prefer the per-mailbox list when it has been loaded.
		if ( storeEntryId && Grommunio.common.categories.CategoryListManager ){
			var perStore = Grommunio.common.categories.CategoryListManager.getCategoriesStore(storeEntryId);
			if ( perStore ){
				var name = '';
				perStore.each(function(category){
					if ( category.get('standardIndex') === flagColorIndex ){
						name = category.get('category');
						return false;
					}
				});
				return name;
			}
		}

		var settingsModel = container.getPersistentSettingsModel();
		var categories = settingsModel.get('grommunio/main/categories', true);
		var retVal = '';
		Ext.iterate(categories, function(category){
			if ( category.standardIndex === flagColorIndex ){
				retVal = category.name;
				return true;
			}
		});

		if (!Ext.isEmpty(flagColorIndex)) {
			var mergedCategory = settingsModel.get('grommunio/main/merged_categories/'+flagColorIndex, true);
			if(mergedCategory) {
				retVal = mergedCategory;
			}
		}
		return retVal;
	},

	/**
	 * Returns the {@link Grommunio.common.categories.data.CategoriesStore} that holds
	 * the available categories for the given mailbox. When that mailbox's list has
	 * been loaded by {@link Grommunio.common.categories.CategoryListManager} it is
	 * used; otherwise the shared per-user store is returned as a fallback.
	 *
	 * @param {String} storeEntryId (optional) The entryid of the mailbox
	 * @return {Grommunio.common.categories.data.CategoriesStore}
	 */
	getCategoriesStoreForId: function(storeEntryId)
	{
		if ( storeEntryId && Grommunio.common.categories.CategoryListManager ){
			var perStore = Grommunio.common.categories.CategoryListManager.getCategoriesStore(storeEntryId);
			if ( perStore ){
				return perStore;
			}
		}

		// Instantiate the fallback (per-user) category store only once. If any
		// changes are done to it, the code that did the change must call
		// {#loadCategoriesStore}!
		if ( !this.categoriesStore ){
			this.loadCategoriesStore();
		}

		return this.categoriesStore;
	},

	/**
	 * Returns the color (css) for the given category
	 *
	 * @param {String} category The category name
	 * @param {String} storeEntryId (optional) The entryid of the mailbox whose
	 * category list should resolve the colour. When omitted (or not yet loaded)
	 * the shared per-user list is used.
	 * @return {String} The color of the category (hex code)
	 */
	getCategoryColor: function(category, storeEntryId)
	{
		var categoriesStore = this.getCategoriesStoreForId(storeEntryId);

		var catIndex = categoriesStore.findExactCaseInsensitive('category', category);
		if ( catIndex > -1 ){
			return categoriesStore.getAt(catIndex).get('color');
		}

		return Grommunio.common.categories.Util.defaultCategoryColor;
	},

	/**
	 * Finds the unencoded category name of a record from the
	 * {@link Ext.util.Format.htmlEncode htmlEncoded} category name
	 *
	 * @param {String} encodedCategory The html encoded version of the
	 * category name
	 * @param {Grommunio.core.data.IPMRecord/Grommunio.core.data.IPMRecord[]} records The record(s)
	 * on which the category is set.
	 * @return {String} The unencoded category name
	 */
	getCategoryFromHtmlEncoded: function(encodedCategory, records)
	{
		var categories = this.getAllCategories(records);
		var unencoded = encodedCategory;
		Ext.each(categories, function(category){
			if ( Ext.util.Format.htmlEncode(category) === encodedCategory ){
				unencoded = category;
				return true;
			}
		}, this);

		return unencoded;
	},

	/**
	 * Returns the html of the categories as blocks (as displayed in the grid
	 * and item header)
	 *
	 * @param {String} categories The category name
	 * @return {String} The html of the categories as colored blocks
	 */
	getCategoriesHtml: function(categories, storeEntryId)
	{
		// Compile the template string if not done yet
		if (Ext.isString(this.categoriesHtmlTemplate)) {
			this.categoriesHtmlTemplate = new Ext.XTemplate(this.categoriesHtmlTemplate, {
				compiled: true
			});
		}

		var data = categories.map(function(category){
			var dataEntry = {
				name: Ext.util.Format.htmlEncode(category),
				backgroundColor: this.getCategoryColor(category, storeEntryId)
			};
			if ( dataEntry.backgroundColor ){
				dataEntry.colorClass = Grommunio.core.ColorSchemes.getLuma(dataEntry.backgroundColor) < 200 ? 'grommunio-dark' : '';
			}

			return dataEntry;
		}, this);

		return this.categoriesHtmlTemplate.apply(data);
	},

	/**
	 * Returns the SVG icon for a category of the given color
	 * @param {String} color The CSS color value of the category
	 * @return {String} The string with the SVG element tag
	 */
	getCategoryIconSVG: function(color,size)
	{
		return '<svg width="'+size+'" height="'+size+'" fill="none" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M19.75 2A2.25 2.25 0 0 1 22 4.25v5.462a3.25 3.25 0 0 1-.952 2.298l-8.5 8.503a3.255 3.255 0 0 1-4.597.001L3.489 16.06a3.25 3.25 0 0 1-.003-4.596l8.5-8.51A3.25 3.25 0 0 1 14.284 2h5.465Zm0 1.5h-5.465c-.465 0-.91.185-1.239.513l-8.512 8.523a1.75 1.75 0 0 0 .015 2.462l4.461 4.454a1.755 1.755 0 0 0 2.477 0l8.5-8.503a1.75 1.75 0 0 0 .513-1.237V4.25a.75.75 0 0 0-.75-.75ZM17 5.502a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z" fill="'+color+'"/></svg>';
	},

	/**
	 * Will check all registered {@link Grommunio.core.data.IPMStore IPMStores} and send 'fake' update events
	 * to all records that have categories set. This will make sure that the views are updated.
	 */
	updateStoresAfterCategoryUpdate: function()
	{
		var IPMStores = Grommunio.core.data.IPMStoreMgr.IPMStores;

		IPMStores.each(function(store){
			store.each(function(record){
				// Refresh records showing categories, incl. old-style coloured
				// flags (same icon-based discriminator as getCategories).
				if ( !Ext.isEmpty(record.get('categories')) ||
					(record.get('flag_status') === Grommunio.core.mapi.FlagStatus.flagged &&
						record.get('flag_icon') !== Grommunio.core.mapi.FlagIcon.red)){
					store.fireEvent('update', store, record, Ext.data.Record.COMMIT);
				}
			}, this);

		}, this);
	}
};
