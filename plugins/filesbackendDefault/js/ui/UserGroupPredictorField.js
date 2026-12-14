/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.plugins.files.backend.Default.ui');

/**
 * @class Grommunio.plugins.files.backend.Default.ui.UserGroupPredictorField
 * @extends Ext.form.ComboBox
 * @xtype filesplugin.default.usergrouppredictorfield
 *
 * This ComboBox automatically searches for the correct user/group name.
 */
Grommunio.plugins.files.backend.Default.ui.UserGroupPredictorField = Ext.extend(
	Ext.form.ComboBox,
	{
		/**
		 * @constructor
		 * @param config
		 */
		constructor: function (config) {
			var recipientStore = new Ext.data.ArrayStore({
				proxy: new Ext.data.HttpProxy({
					method: 'GET',
					url: container.getBasePath() + 'index.php',
				}),
				method: 'GET',
				baseParams: {
					load: 'custom',
					name: 'files_get_recipients',
					id: config.recordId,
				},
				id: 1,
				fields: ['display_name', 'shareWith', 'object_type'],
			});
			config = config || {};
			Ext.applyIf(config, {
				store: recipientStore,
				displayField: 'display_name',
				typeAhead: false,
				forceSelection: true,
				triggerAction: 'query',
				itemId: 'predictor',
				mode: 'remote',
				minChars: 2,
				emptyText: _('Type to search'),
				loadingText: _('Loading…'),
				listEmptyText: _('No results'),
				itemSelector: 'div.ugpredic_search_item',
				tpl: new Ext.XTemplate(
					'<tpl for=".">',
					'<div class="ugpredic_search_item">',
					'<h3>',
					'<tpl if="object_type == Grommunio.plugins.files.backend.Default.data.RecipientTypes.USER"><span><div class="shareicon_16_user">&nbsp;</div></span></tpl>',
					'<tpl if="object_type == Grommunio.plugins.files.backend.Default.data.RecipientTypes.GROUP"><span><div class="shareicon_16_group">&nbsp;</div></span></tpl>',
					'<tpl if="object_type == Grommunio.plugins.files.backend.Default.data.RecipientTypes.REMOTE"><span><div class="shareicon_16_remote">&nbsp;</div></span></tpl>',
					'{display_name:htmlEncode}',
					'</h3>',
					'</div>',
					'</tpl>',
					'</tpl>',
				),
				onSelect: this.onSuggestionSelect,
				listeners: {
					invalid: this.onInvalid,
					scope: this,
				},
			});

			Grommunio.plugins.files.backend.Default.ui.UserGroupPredictorField.superclass.constructor.call(
				this,
				config,
			);
		},

		/**
		 * OnSelect handler for the userGroupPredictor combo box
		 * @param record the selected record
		 */
		onSuggestionSelect: function (record) {
			this.setRawValue(record.get('display_name'));
			// also set the type field
			var types = Grommunio.plugins.files.backend.Default.data.RecipientTypes;
			var type = parseInt(record.get('object_type'), 10);
			this.ownerCt['type'].setValue(
				type === types.USER ? 'user' : type === types.REMOTE ? 'remote' : 'group',
			);
			this.collapse();
		},

		/**
		 * Function which is fire after the field has been marked as invalid.
		 * It will collapse suggestions list if it's open.
		 */
		onInvalid: function () {
			if (this.isExpanded()) {
				this.store.removeAll();
				this.collapse();
			}
		},
	},
);

Ext.reg(
	'filesplugin.default.usergrouppredictorfield',
	Grommunio.plugins.files.backend.Default.ui.UserGroupPredictorField,
);
