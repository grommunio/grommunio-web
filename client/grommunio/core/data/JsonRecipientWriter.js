/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.core.data');

/**
 * @class Grommunio.core.data.JsonRecipientWriter
 * @extends Grommunio.core.data.JsonWriter
 */
Grommunio.core.data.JsonRecipientWriter = Ext.extend(Grommunio.core.data.JsonWriter, {
	/**
	 * Similar to {@link Ext.data.JsonWriter#toHash}
	 *
	 * Convert recipients into a hash. Recipients exists as
	 * {@link Grommunio.core.data.IPMRecipientRecord IPMRecipientRecord} within
	 * a {@link Grommunio.core.data.IPMRecord IPMRecord} and thus must be serialized
	 * separately into the hash object.
	 *
	 * @param {Ext.data.Record} record The record to hash
	 * @return {Object} The hashed object
	 * @override
	 * @private
	 */
	toPropHash: function(record)
	{
		var recipientStore = record.getRecipientStore();
		var hash = {};

		if (!Ext.isDefined(recipientStore)) {
			return hash;
		}

		// Get list of modified (modified and newly added) records
		var modifiedRecords = recipientStore.getModifiedRecords();
		// Get list of removed records
		var deletedRecords = recipientStore.getRemovedRecords().slice();
		var serializeAllRecipients = Ext.isFunction(record.isUnsent) &&
			record.isUnsent() &&
			!record.phantom &&
			(modifiedRecords.length > 0 || deletedRecords.length > 0);
		var changedRecords = serializeAllRecipients ? recipientStore.getRange() : modifiedRecords;

		if(changedRecords.length > 0 || deletedRecords.length > 0) {
			hash.recipients = {};

			// Existing unsent items need the retained recipient rows as well, otherwise
			// moving one recipient between fields can drop the untouched rows on save.
			for (var i = 0; i < changedRecords.length; i++) {
				var recipient = changedRecords[i];

				if(recipient.isMeetingOrganizer()) {
					// organizer information shouldn't be passed in recipient table at all
					continue;
				}

				var data = recipient.data;
				var rowid = recipient.get('rowid');
				var entryid = recipient.get('entryid');
				if (Ext.isEmpty(rowid) && !Ext.isEmpty(entryid)) {
					var deletedIndex = deletedRecords.findIndex(function(item) {
						return item.get('entryid') === entryid && !Ext.isEmpty(item.get('rowid')) && !item.isMeetingOrganizer();
					});
					if (deletedIndex !== -1) {
						var deletedRecipient = deletedRecords.splice(deletedIndex, 1)[0];
						var recipientType = recipient.get('recipient_type');
						if (recipientType === deletedRecipient.get('recipient_type')) {
							continue;
						}

						// Reuse the saved row when a recipient is re-added in a different field.
						rowid = deletedRecipient.get('rowid');
						data = Ext.apply({}, deletedRecipient.data);
						data.recipient_type = recipientType;
					}
				}

				if (Ext.isEmpty(rowid)) {
					// If recipient does not have a rowid the recipient is new
					if(!Ext.isDefined(hash.recipients.add)) {
						hash.recipients.add = [];
					}

					hash.recipients.add.push(data);
				} else {
					// Recipient already exists and needs to be updated
					if(!Ext.isDefined(hash.recipients.modify)) {
						hash.recipients.modify = [];
					}

					hash.recipients.modify.push(data);
				}
			}

			// Adding the removed records to the remove part of the recipients bit
			for (var i = 0; i < deletedRecords.length; i++) {
				var recipient = deletedRecords[i];
				var data = recipient.data;

				if(recipient.isMeetingOrganizer()) {
					// organizer information shouldn't be passed in recipient table at all
					continue;
				}

				if (!Ext.isDefined(hash.recipients.remove)) {
					hash.recipients.remove = [];
				}

				hash.recipients.remove.push(data);
			}
		}

		return hash;
	}
});
