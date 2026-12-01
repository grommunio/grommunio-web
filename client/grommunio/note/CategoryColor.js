/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * #dependsFile client/grommunio/common/categories/Util.js
 */

Ext.namespace('Grommunio.note');

/**
 * Applies the color of a note's last category to note UI elements.
 */
Grommunio.note.CategoryColor = {
	/**
	 * Returns a record-like wrapper when template data is passed.
	 * @private
	 */
	asRecord: function(item)
	{
		if (item && Ext.isFunction(item.get)) {
			return item;
		}

		return {
			get: function(field) {
				return item ? item[field] : undefined;
			}
		};
	},

	/**
	 * Returns the color of the last category assigned to a note.
	 *
	 * @param {Grommunio.core.data.IPMRecord/Object} item A note record or template data
	 * @return {String/undefined} The category color, if the note has a category
	 */
	getColor: function(item)
	{
		var record = this.asRecord(item);
		var categories = Grommunio.common.categories.Util.getCategories(record);

		if (Ext.isEmpty(categories)) {
			return undefined;
		}

		return Grommunio.common.categories.Util.getCategoryColor(
			categories[categories.length - 1], record.get('store_entryid')
		);
	},

	/**
	 * Returns inline styles for a category-colored note.
	 */
	getStyle: function(item)
	{
		var color = this.getColor(item);

		if (!color) {
			return '';
		}

		return 'background-color:' + color + ' !important;';
	},

	/**
	 * Applies or removes a note's category color on an element.
	 */
	apply: function(element, item)
	{
		if (element && Ext.isFunction(element.getEl)) {
			element = element.getEl();
		}

		var dom = element && (element.dom || element);
		if (!dom || !dom.style) {
			return;
		}

		var color = item ? this.getColor(item) : undefined;
		if (!color) {
			dom.style.removeProperty('background-color');
			return;
		}

		dom.style.setProperty('background-color', color, 'important');
	}
};
