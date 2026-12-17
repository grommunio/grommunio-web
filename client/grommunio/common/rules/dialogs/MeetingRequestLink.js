/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * #dependsFile client/grommunio/common/rules/dialogs/BaseLink.js
 */
Ext.namespace('Grommunio.common.rules.dialogs');

/**
 * @class Grommunio.common.rules.dialogs.MeetingRequestLink
 * @extends Grommunio.common.rules.dialogs.BaseLink
 * @xtype grommunio.meetingrequestlink
 *
 * Condition component for the {@link Grommunio.common.rules.data.ConditionFlags#MEETING_REQUEST MEETING_REQUEST}
 * verifies if the message is a meeting invitation, update or cancellation.
 */
Grommunio.common.rules.dialogs.MeetingRequestLink = Ext.extend(Grommunio.common.rules.dialogs.BaseLink, {
	/**
	 * Obtain the condition as configured by the user
	 * @return {Object} The condition
	 */
	getCondition: function()
	{
		if (this.isModified !== true) {
			return this.condition;
		}

		if (this.conditionFlag !== Grommunio.common.rules.data.ConditionFlags.MEETING_REQUEST) {
			return false;
		}

		var conditionFactory = container.getRulesFactoryByType(Grommunio.common.data.RulesFactoryType.CONDITION);
		var conditionDefinition = conditionFactory.getConditionById(this.conditionFlag);
		return conditionDefinition();
	}
});

Ext.reg('grommunio.meetingrequestlink', Grommunio.common.rules.dialogs.MeetingRequestLink);
