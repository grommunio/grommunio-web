/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-FileCopyrightText: Copyright (c) 2010 Ed Spencer
 * SPDX-License-Identifier: AGPL-3.0-or-later AND MIT
 */

// -*- coding: utf-8; indent-tabs-mode: nil -*-
Ext.namespace('Grommunio.common.printer.renderers');

/**
 * @class Grommunio.common.printer.renderers.RecordRenderer
 * @extends Grommunio.common.printer.renderers.BaseRenderer
 * Utility functions for a record renderer class. Don't use this directly, use a subclass instead.
 */
Grommunio.common.printer.renderers.RecordRenderer = Ext.extend(Grommunio.common.printer.renderers.BaseRenderer, {
	/**
	 * @property customStylesheetPath
	 * @type String
	 * The path at which the print stylesheets can be found for the record renderer
	 */
	customStylesheetPath: 'client/resources/css/external/print.record.css',

	/**
	 * Print a single table row
	 * @param {String} header to place in the table before the record value
	 * @param {String} data value
	 * @private
	 */
	addRow: function(header, data) {
		var args = Ext.toArray(arguments);
		var tpl = '<tr>';

		tpl += '<th valign="top">' + header + (Ext.isEmpty(header) ? '' : ':') + '</th>';

		for (var i = 1, len = args.length; i < len; i++) {
			tpl += '<td valign="top">' + args[i] + '</td>';
		}

		tpl += '</tr>\n';

		return tpl;
	},

	/**
	 * Helper function to print an optional column in the email header table
	 * @param {Grommunio.core.data.MAPIRecord} record to get data value from
	 * @param {String} header to place in the table before the record value
	 * @param {String} tag to get from the record
	 * @param {String} format The template string which should be added
	 * @private
	 */
	optionalRow: function(header, tag, format) {
		var html = '';
		html += '<tpl if="!Ext.isEmpty(values.'+tag+')">';
		html += this.addRow(header, format);
		html += '</tpl>';
		return html;
	},

	/**
	 * Returns the record's HTML body for inclusion in the template source.
	 * @param {Grommunio.core.data.MAPIRecord} record The record to print
	 * @return {String} The sanitized body with XTemplate tags neutralized
	 */
	getTemplateBody: function(record) {
		// print what the reading pane shows
		var body = Ext.isFunction(record.isShownAsText) && record.isShownAsText() ?
			Grommunio.core.HTMLParser.convertPlainToHTML(record.getTextBody()) : record.getBody(true) || '';
		if (!Ext.isEmpty(body) && container.getServerConfig().getDOMPurifyEnabled()) {
			body = DOMPurify.sanitize(body);
		}
		// U+2028/U+2029 break the string literal XTemplate compiles
		return body.replace(/{/g, '&#123;').replace(/}/g, '&#125;').replace(/\u2028/g, '').replace(/\u2029/g, '');
	},

	/**
	 * Prepares data for any record for use in the XTemplate
	 * @param {Grommunio.core.data.MAPIRecord} record The mapi record to print
	 * @return {Array} Data suitable for use in the XTemplate
	 */
	prepareData: function(record) {
		// copy all properties
		var data = Ext.apply({}, record.data);
		data['fullname'] = container.getUser().getDisplayName();

		// HTML Escape all data
		for (var key in data) {
			if(Ext.isString(data[key])) {
				data[key] = Ext.util.Format.htmlEncode(data[key]);
			}
		}

		// remove default values
		var opt = record.get('sensitivity');
		if (!Ext.isEmpty(opt) && opt === 0) {
			delete data['sensitivity'];
		}
		opt = record.get('importance');
		if (!Ext.isEmpty(opt) && opt == 1) {
			delete data['importance'];
		}

		// add printer specific tags
		data['attachment_names'] = Ext.util.Format.htmlEncode(record.getAttachmentNames());

		return data;
	}
});
