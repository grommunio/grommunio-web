/*
 * SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.plugins.parentnotification');

Grommunio.plugins.parentnotification.ParentNotification = Ext.extend(Grommunio.core.Plugin, {
	initPlugin: function() {
		Grommunio.plugins.parentnotification.ParentNotification.superclass.initPlugin.apply(this, arguments);

		if (window.parent === window) {
			return;
		}

		var settings = container.getSettingsModel();
		var base = this.getSettingsBase();
		var path = settings.get(base + '/path');
		var categories = String(settings.get(base + '/categories') || '')
			.split(',').map(function(category) {
				return category.trim().toLowerCase();
			});
		var targetOrigin = window.location.origin;
		var isPath = function() {
			// Fail closed on cross-origin frames, unrelated parents or opaque origins.
			try {
				return targetOrigin !== 'null' &&
					window.parent.location.origin === targetOrigin &&
					typeof path === 'string' &&
					window.parent.location.pathname === path;
			} catch (error) {
				return false;
			}
		};

		if (!isPath()) {
			console.error(`The configured path ${path} is not valid.`);
			return;
		}

		var notifier = container.getNotifier();
		if (notifier.parentBridgeInstalled) {
			console.log("notifier.parentBridgeInstalled");
			return;
		}

		var originalNotify = notifier.notify;
		notifier.notify = function(category, title, message, config) {
			var categoryName = String(category).toLowerCase();
			var forwarded = false;

			// Do not export update/destroy operations or internal ExtJS references.
			if (categories.indexOf(categoryName) !== -1 &&
				!(config && (config.update || config.destroy)) && isPath()) {
				try {
					window.parent.postMessage({
						source: 'grommunio-web',
						type: 'notification',
						version: 1,
						category: categoryName,
						title: String(title == null ? '' : title),
						message: String(message == null ? '' : message),
						timestamp: Date.now()
					}, targetOrigin);
					forwarded = true;
				} catch (error) {
					// Forwarding must never prevent normal local notifications.
					console.warn('Parent Notification:', error);
				}
			}

			// Only allow replacement for the two known fire-and-forget categories.
			// All other categories keep their original renderer and return values.
			if (forwarded &&
				(categoryName === 'info.newmail' || categoryName === 'info.reminder') &&
				!(config && (config.persistent || config.reference || config.listeners))) {
				console.log("no original notify");
				return;
			}
			return originalNotify.apply(this, arguments);
		};

		// The existing parent recognizes this marker and avoids double forwarding.
		notifier.parentBridgeInstalled = true;
	}
});

Grommunio.onReady(function() {
	container.registerPlugin(new Grommunio.core.PluginMetaData({
		name: 'parentnotification',
		displayName: _('Parent Notification'),
		pluginConstructor: Grommunio.plugins.parentnotification.ParentNotification
	}));
});
