/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.mail.ui');

/**
 * @class Grommunio.mail.ui.MailRowSelectionModel
 * @extends Ext.grid.RowSelectionModel
 *
 * The {@link Grommunio.mail.ui.MailRowSelectionModel MailRowSelectionModel}
 * is the {@link Ext.grid.RowSelectionModel RowSelectionModel} used in the
 * {@link Grommunio.mail.ui.MailGrid MailGrid}.
 * It checks columns that have the preventRowSelection property and triggers actions depending on it.
 * See {@link #handleMouseDown}
 */
Grommunio.mail.ui.MailRowSelectionModel = Ext.extend(Ext.grid.RowSelectionModel, {
	/**
	 * This property will help to store value for {@link #last} property.
	 * As we loose the track for {@link #last} because of the dynamically addition of rows
	 * on the expansion of the conversations.
	 *
	 * @property
	 * @type Number
	 */
	updatedLast: undefined,

	/**
	 * Overridden to test for custom columns.
	 * If one of the columns of interest is clicked, then the row should not be selected.
	 * Otherwise call original handler.
	 * 'cellmousedown' does not fire when drag&drop is installed on a component,
	 * otherwise it may have been possible to cancel selection from there by returning false.
	 *
	 * @param {Grommunio.mail.ui.MailGrid} g The mail grid from which the event came
	 * @param {Number} rowIndex Index of the row that was clicked
	 * @param {Ext.EventObject} event The mouse event
	 *
	 * @override
	 * @private
	 */
	handleMouseDown: function (g, rowIndex, event) {
		var cm = g.getColumnModel();
		var view = g.getView();
		// get cell index from event object
		var cellIndex = view.findCellIndex(event.getTarget());
		// boolean to determine what we are going to do
		var preventRowSelection = false;
		if (Ext.get(event.target).hasClass('icon_flag')) {
			preventRowSelection = true;
		} else if (cellIndex !== false && cm.config[cellIndex].dataIndex === 'sent_representing_name' && Ext.fly(event.target).hasClass('k-icon')) {
			preventRowSelection = true;
		} else if (cellIndex !== false && cellIndex >= 0) {
			preventRowSelection = cm.config[cellIndex].preventRowSelection;
		} else if (cellIndex === false && Ext.get(event.target).hasClass('k-category-add')) {
			// Prevent selection when the mousedown event is on the 'add category icon'
			preventRowSelection = true;
		}
		if (view.isGroupingByCategory() && event.button === 0 && !this.isLocked()) {
			var row = view.findRow(event.getTarget());
			if (row) {
				if (!preventRowSelection && event.shiftKey && !this.singleSelect) {
					this.selectCategoryRow(row, true, event.ctrlKey);
					return;
				}
				view.activeCategoryRow = row;
				if (!preventRowSelection) {
					this.categorySelectionAnchor = row;
				}
			}
		}
		if (preventRowSelection === true) {
			// We must still set the focus on the clicked element, or else the grid will jump to
			// the previous focussed element when we close a dialog
			g.getView().focusRow(rowIndex);
		} else {
			if (event.shiftKey && !this.singleSelect && this.last !== false) {
				// Store the last index record as it might get changed after the expansion of the conversation.
				// So later it will be used to get the correct index for rowIndex.
				// No need to store the start index as we are maintaining {@link #updatedLast}. Which will update
				// {@link #last}.
				var store = this.grid.getStore();
				var recordAtEndIndex = store.getAt(rowIndex);

				if (this.updatedLast) {
					this.last = this.updatedLast;
					this.clearUpdatedLast();
				}

				// Index of the last record might have changed.
				// So, fetch the latest index for the last record.
				rowIndex = store.indexOf(recordAtEndIndex);
			}

			Grommunio.mail.ui.MailRowSelectionModel.superclass.handleMouseDown.call(this, g, rowIndex, event);
		}
	},

	/**
	 * Select by visual order in category groups, using each message only once
	 * when a range crosses more than one occurrence.
	 * @private
	 */
	selectCategoryRow: function(row, extend, keepExisting)
	{
		var view = this.grid.getView();
		var anchor = this.categorySelectionAnchor;

		if (extend && this.last !== false) {
			var rows = view.getVisibleCategoryRows();
			if (!rows.includes(anchor)) {
				anchor = view.getRow(this.last);
			}
			var start = rows.indexOf(anchor);
			var end = rows.indexOf(row);
			if (start !== -1 && end !== -1) {
				var range = rows.slice(Math.min(start, end), Math.max(start, end) + 1);
				view.activeCategoryRow = row;
				this.selectRows(Array.from(new Set(Ext.pluck(range, 'rowIndex'))), keepExisting);
				this.last = anchor.rowIndex;
				this.lastActive = row.rowIndex;
				this.categorySelectionAnchor = anchor;
				view.focusRow(row.rowIndex);
				return;
			}
		}

		view.activeCategoryRow = row;
		this.selectRow(row.rowIndex, keepExisting);
		this.categorySelectionAnchor = row;
		view.focusRow(row.rowIndex);
	},

	/**
	 * Helper function to know whether the given index is out of range for this grid or not.
	 *
	 * @param {Number} index Number which required to be checked if it exists in grid.
	 */
	isIndexOutOfRange: function(index)
	{
		return index < 0 || index >= this.grid.store.getCount();
	},

	/**
	 * Selects the row immediately following the last selected row.
	 * @param {Boolean} keepExisting (optional) <tt>true</tt> to keep existing selections
	 * @param {Integer} rowIndex (optional) The index of row whose next row needs to be selected.
	 * @return {Boolean} <tt>true</tt> if there is a next row, else <tt>false</tt>
	 */
	selectNext: function(keepExisting, rowIndex)
	{
		var nextRowIndex = Ext.isEmpty(rowIndex) ? this.last + 1 : rowIndex+1;
		if (!this.isIndexOutOfRange(nextRowIndex)){
			var store = this.grid.getStore();
			var record = store.getAt(nextRowIndex);
			// Check if its header record.
			if (record.isConversationHeaderRecord()) {
				// If conversation was opened then skip the header record and
				// select the first item of the conversation instead.
				if (store.isConversationOpened(record)) {
					return this.selectNext(keepExisting, nextRowIndex);
				}

				// If conversation was closed then expand it and select its first item.
				store.expandConversation(record);
				nextRowIndex += 1;
			}

			this.selectRow(nextRowIndex, keepExisting);
			this.grid.getView().focusRow(this.last);

			if (this.grid.expandSingleConversation && !keepExisting) {
				var currHeader = store.getHeaderRecordFromItem(store.getAt(nextRowIndex));
				store.collapseAllConversation(currHeader);
			}

			return true;
		}
		return false;
	},

	/**
	* Selects the row that precedes the last selected row.
	* @param {Boolean} keepExisting (optional) <tt>true</tt> to keep existing selections
	 * @param {Integer} rowIndex (optional) The index of row whose previous row needs to be selected.
	* @return {Boolean} <tt>true</tt> if there is a previous row, else <tt>false</tt>
	*/
	selectPrevious: function(keepExisting, rowIndex)
	{
		var prvRowIndex = Ext.isEmpty(rowIndex) ? this.last-1 : rowIndex-1;
		if (!this.isIndexOutOfRange(prvRowIndex)) {
			var store = this.grid.getStore();
			var record = store.getAt(prvRowIndex);
			var isHeaderRecord = record.isConversationHeaderRecord();
			// Check if its header record.
			if (isHeaderRecord) {
				// If conversation was opened the select previous record of the header record.
				if (store.isConversationOpened(record)) {
					this.selectPrevious(keepExisting, prvRowIndex);
					return true;
				}

				// If conversation was closed then select last item of it.
				// Note: conversation_count can include sent items that have not
				// been fetched yet, so count the actually present items.
				store.expandConversation(record);
				prvRowIndex += store.getConversationItemsFromHeaderRecord(record).length;
			}

			this.selectRow(prvRowIndex, keepExisting);
			this.grid.getView().focusRow(this.last);

			if (this.grid.expandSingleConversation && !keepExisting) {
				var currHeader = store.getHeaderRecordFromItem(record);
				store.collapseAllConversation(currHeader);
			}

			return true;
		}
		return false;
	},

	/**
	 * Helper function of {@link #onKeyPress} function.
	 * Which will update the end index for the selection range. It will also expand the conversation found at the endIndex.
	 * This might also update {@link #updatedLast} as new rows would be added in the grid due to expansion of the conversations.
	 *
	 * @param {Number} endIndex end index of the selection range
	 * @param {Boolean} up true if up key is pressed.
	 * @param {Number} add addend to add in endIndex in accordance with the direction.
	 */
	prepareEndSelectionIndex: function(endIndex, up, add)
	{
		var store = this.grid.getStore();
		var record = store.getAt(endIndex);
		var isHeaderRecord = record.isConversationHeaderRecord();

		// If header record is found at the end index of the selection range
		// and if that conversation is closed then expand that conversation.
		// And update endIndex according to the selection direction.
		if (isHeaderRecord && !store.isConversationOpened(record)) {
			store.expandConversation(record);
			if (up) {
				// If selection direction is up then select last item of the conversation.
				// And update the {@link #updatedLast}.
				// Note: conversation_count can include sent items that have not
				// been fetched yet, so count the actually present items.
				var conversationCount = store.getConversationItemsFromHeaderRecord(record).length;
				endIndex += conversationCount;
				this.updatedLast += conversationCount;
			} else {
				// If selection direction is down then select first item of the conversation.
				// No need to update the {@link #updatedLast} for downwards selection.
				endIndex += add;
			}
		} else if (isHeaderRecord && !this.isIndexOutOfRange(endIndex + add)) {
			// If header record of an open conversation is found at the endIndex then
			// extend the endIndex and check whether new endIndex is out of range.
			// If its in the range then check for the closed conversation at the new endIndex;
			endIndex = this.prepareEndSelectionIndex(endIndex + add, up, add);
		}

		return endIndex;
	},

	/**
	 * This function will reset the config {@link #updatedLast}
	 */
	clearUpdatedLast: function()
	{
		this.updatedLast = undefined;
	},

	/**
	 * Returns the records represented by the selected rows. A conversation
	 * header is a synthetic record and cannot be moved or copied itself, so
	 * expose all real records in that conversation instead. This also makes a
	 * header selection usable by the normal grid drag/drop implementation.
	 *
	 * Records are de-duplicated because an expanded conversation can have both
	 * its header and one or more of its items selected.
	 *
	 * @return {Grommunio.core.data.IPMRecord[]} The selected real records.
	 */
	getResolvedSelections: function()
	{
		var selectedRows = Grommunio.mail.ui.MailRowSelectionModel.superclass.getSelections.call(this);
		var records = [];

		var addRecord = function(record) {
			if (records.indexOf(record) === -1) {
				records.push(record);
			}
		};

		Ext.each(selectedRows, function(record) {
			if (record.isConversationHeaderRecord()) {
				var store = record.getStore();
				if (store && Ext.isFunction(store.getConversationItemsFromHeaderRecord)) {
					Ext.each(store.getConversationItemsFromHeaderRecord(record), addRecord);
				}
			} else {
				addRecord(record);
			}
		});

		return records;
	},

	/**
	 * Overridden to batch select all rows without firing events per row.
	 * The base implementation calls selectRow in a loop for every row.
	 */
	selectAll: function()
	{
		var count = this.grid.store.getCount();
		if (this.isLocked() || count === 0) {
			return;
		}
		// Clear selection data without per-row deselect events,
		// matching the base selectAll behavior.
		this.selections.clear();
		this.selectRange(0, count - 1, true);
	},

	/**
	 * @param {Number} startRow The index of the first row in the range
	 * @param {Number} endRow The index of the last row in the range
	 * @param {Boolean} keepExisting (optional) True to retain existing selections
	 */
	selectRange: function(startRow, endRow, keepExisting)
	{
		var rows = [];
		var step = startRow <= endRow ? 1 : -1;
		var count = Math.abs(endRow - startRow) + 1;
		for (var i = 0; i < count; i++) {
			rows.push(startRow + i * step);
		}
		this.selectRows(rows, keepExisting);
	},

	/**
	 * Batch large selections from contiguous ranges or category groups to
	 * avoid refreshing the selection UI for every message.
	 */
	selectRows: function(rows, keepExisting)
	{
		if (this.isLocked()) {
			return;
		}
		if (rows.length <= 20 || this.singleSelect) {
			Grommunio.mail.ui.MailRowSelectionModel.superclass.selectRows.call(this, rows, keepExisting);
			return;
		}
		if (!keepExisting) {
			this.clearSelections();
		}

		var view = this.grid.getView();
		var store = this.grid.store;
		this.silent = true;
		rows.forEach(function(index) {
			var record = store.getAt(index);
			if (record && !this.isSelected(index) && this.fireEvent('beforerowselect', this, index, true, record) !== false) {
				this.selections.add(record);
				this.last = this.lastActive = index;
				view.onRowSelect(index);
			}
		}, this);
		this.silent = false;

		// Fire events once for the entire batch
		this.fireEvent('selectionchange', this);
	},

	/**
	 * Handler for the key press event.
	 *
	 * Note: we need to modify this function because dynamically adding rows to the grid
	 * {@link #last} might be changed. So to overcome this situation we are getting updated value
	 * for {@link #last} from {@link #selectRange} method.
	 *
	 * @param {Ext.EventObject} e keypress event
	 * @param {String} name The name of the key which is pressed.
	 */
	onKeyPress: function(e, name)
	{
		var view = this.grid.getView();
		if (view.isGroupingByCategory()) {
			if (this.isLocked()) {
				return;
			}
			var rows = view.getVisibleCategoryRows();
			var current = rows.indexOf(view.activeCategoryRow);
			if (current === -1) {
				current = rows.indexOf(view.getRow(this.lastActive));
			}
			var next = rows[current + (name === 'up' ? -1 : 1)];
			if (next) {
				this.selectCategoryRow(next, e.shiftKey && !this.singleSelect);
			}
			return;
		}

		var up = name == 'up',
			method = up ? 'selectPrevious' : 'selectNext',
			add = up ? -1 : 1,
			last;
		if (!e.shiftKey || this.singleSelect){
			this[method](false);
		} else if (this.last !== false && this.lastActive !== false){
				this.updatedLast = this.last;
				var endIndex = this.lastActive + add;

				// Avoid getting endIndex for out of range index.
				if (!this.isIndexOutOfRange(endIndex)) {
					endIndex = this.prepareEndSelectionIndex(endIndex, up, add);
				}

				last = this.updatedLast;
				this.clearUpdatedLast();
				this.selectRange(last, endIndex, undefined, up);
				this.grid.getView().focusRow(this.lastActive);
				if (last !== false){
					this.last = last;
				}
		} else {
			this.selectFirstRow();
		}
	}

});

Ext.reg('grommunio.mailrowselectionmodel', Grommunio.mail.ui.MailRowSelectionModel);
