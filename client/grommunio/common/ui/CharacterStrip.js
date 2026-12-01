/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.common.ui');

/**
 * @class Grommunio.common.ui.CharacterStrip
 * @extends Ext.Container
 * @xtype grommunio.characterstrip
 *
 * This class will add a vertical character strip to any container which is specified
 * in renderTo config option, it will maintain selection for character, view can register on selectionchanged
 * event to change data if selection is changed in this strip.
 */
Grommunio.common.ui.CharacterStrip = Ext.extend(Ext.Container, {
	/**
	 * @cfg {Array} characterData array of characters that will be used to render view
	 */
	characterData: ['...', '123', 'a', 'b', 'c', 'd', 'e', 'f',
						'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o',
						'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x',
						'y', 'z'],

	/**
	 * @cfg {String} selectedChar character that is currently selected.
	 * defaults to null.
	 */
	selectedChar: null,

	/**
	 * @constructor
	 * @param {Object} config Configuration object
	 */
	constructor: function(config)
	{
		config = config || {};

		Ext.applyIf(config, {
			xtype: 'grommunio.characterstrip',
			layout: {
				type: 'vbox',
				align: 'stretchmax'
			},
			border: false,
			autoWidth: true
		});

		this.addEvents(
			/**
			 * @event selectionchanged
			 * Event handler will be called when selection of selected character will be changed.
			 * @param {Grommunio.common.ui.CharacterStrip} CharacterStrip object of {@link Grommunio.common.ui.CharacterStrip}
			 * @param {String} character character that is selected currently
			 */
			'selectionchanged',
			/**
			 * @event selectioncleared
			 * Event handler will be called when selection of selected character will be cleared.
			 * @param {Grommunio.common.ui.CharacterStrip} CharacterStrip object of {@link Grommunio.common.ui.CharacterStrip}
			 */
			'selectioncleared'
		);

		Grommunio.common.ui.CharacterStrip.superclass.constructor.call(this, config);
	},

	/**
	 * Initializes the component.
	 */
	initComponent: function() {
		// create buttons for all characters
		this.items = [];

		Ext.each(this.characterData, function(character) {
			this.items.push(
				new Ext.Button({
					text: character,
					enableToggle: true,
					scale: 'small',
					toggleGroup: 'chargroup',
					handler: this.onButtonClick,
					scope: this,
					flex: 1,
					pressed: this.selectedChar == character,
					allowDepress: false,
					ref: 'char_' + character
				})
			);
		}, this);

		Grommunio.common.ui.CharacterStrip.superclass.initComponent.call(this, arguments);
	},

	/**
	 * Event handler will be called on toggle vent of any button.
	 * @param {Ext.Button} button button component
	 * @param {Boolean} pressed state of the button which is toggled
	 * @private
	 */
	onButtonClick: function(button, eventObj)
	{
		if(button.pressed) {
			this.selectedChar = button.getText();
			this.fireEvent('selectionchanged', this, this.selectedChar);
		}
	},

	/**
	 * Marks the given character as the current one without firing an event,
	 * e.g. to show where a list is scrolled to.
	 * @param {String} character The character to mark
	 */
	setActiveCharacter: function(character)
	{
		if (character === this.selectedChar) {
			return;
		}
		this.selectedChar = character;
		this.items.each(function(button) {
			// the toggle group listens to the toggle event, so mark every button
			button.toggle(button.getText() === character, true);
		});
	},

	/**
	 * Function will be used to clear selection of any character.
	 */
	clearSelection: function()
	{
		// find currently selected button and remove selection
		var button = this['char_' + this.selectedChar];
		button.toggle(false);

		this.selectedChar = null;

		this.fireEvent('selectioncleared', this);
	}
});

Ext.reg('grommunio.characterstrip', Grommunio.common.ui.CharacterStrip);
