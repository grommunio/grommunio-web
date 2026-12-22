/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.core.ui');

/**
 * @class Grommunio.core.ui.ButtonGroup
 * @extends Ext.ButtonGroup
 * @xtype grommunio.buttongroup
 */
Grommunio.core.ui.ButtonGroup = Ext.extend(Ext.ButtonGroup, {
	/**
	 * @constructor
	 * @param config
	 */
	constructor: function(config)
	{
		Ext.apply(this, config, {
			xtype: 'grommunio.buttongroup'
		});

		Grommunio.core.ui.ButtonGroup.superclass.constructor.call(this, config);
	}
});

Ext.reg('grommunio.buttongroup', Grommunio.core.ui.ButtonGroup);
