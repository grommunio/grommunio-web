/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-FileCopyrightText: Copyright 2016 Kopano and its licensors
 * SPDX-FileCopyrightText: Copyright 2005 - 2016 Zarafa B.V. and its licensors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio');

// Deprecated alias for plugins written against the Zarafa namespace.
Object.defineProperty(window, 'Zarafa', {
	configurable: true,
	get: function() {
		if (!Grommunio.zarafaAliasWarned) {
			Grommunio.zarafaAliasWarned = true;
			console.warn('The Zarafa namespace is deprecated, use Grommunio instead');
		}
		return Grommunio;
	}
});

/**
 * @class Grommunio
 * Global convenience methods.
 * @singleton
 * #core
 */
Ext.apply(Grommunio, {
	/**
	 * The string we use to create the regular expressions for email address validation
	 *
	 * @property
	 * @type {String}
	 * @private
	 */
	emailAddressRegExpString: '(?:[a-zA-Z0-9.!#$%&\'*+\\-/=?^_`{|}~])+@[a-zA-Z0-9-]+(?:\\.[a-zA-Z0-9-]+)*\\.(?:[a-zA-Z0-9]{2,15})',

	/**
	 * A regular expression to test the validity of an email address
	 *
	 * @property
	 * @type {RegExp}
	 */
	reSingleEmailAddress: undefined,

	/**
	 * A regular expression to find email addresses in a string
	 *
	 * @property
	 * @type {RegExp}
	 */
	reMultipleEmailAddresses: undefined,

	/**
	 * Ready flag which indicates that Webapp has been loaded.
	 * (See {@link #onReady}).
	 * @property
	 * @type Boolean
	 */
	isReady: false,

	/**
	 * Registration object for {@link #onReady} onto which all event
	 * handlers are being registered which want to be notified when
	 * grommunio Web has been initialized and ready for plugin interaction.
	 *
	 * @property
	 * @type Ext.util.Event
	 * @private
	 */
	readyEvent: new Ext.util.Event(),

	/**
	 * Ready flag which indicates that Webapp UI has been loaded.
	 * (See {@link #onUIReady}).
	 * @property
	 * @type Boolean
	 */
	uiReady: false,

	/**
	 * Registration object for {@link #uiReady} onto which all event
	 * handlers are being registered which want to be notified when
	 * grommunio Web has drawn the main UI and has loaded the hierarchy panel.
	 *
	 * @property
	 * @type Ext.util.Event
	 * @private
	 */
	uiReadyEvent: new Ext.util.Event(),

	/**
	 * The time that the user has not done any action
	 * (like mousemove, click, or keypress) in grommunio Web.
	 *
	 * @property
	 * @type Integer
	 * @private
	 */
	idleTime: 0,

	/**
	 * True if the user is running DeskApp to view grommunio Web, false otherwise.
	 *
	 * @property
	 * @type {Boolean}
	 */
	isDeskApp: Ext.isDefined(window.nw),

	/**
	 * Adds a listener to be notified when grommunio Web is ready. This will be somewhere during {@link Ext.onReady}, when
	 * grommunio Web has initialized the bare essentials. When the event is fired, the {@link Grommunio.core.Container} will
	 * be available, and plugins are allowed to register.
	 *
	 * @param {Function} fn The method the event invokes.
	 * @param {Object} scope (optional) The scope (<code>this</code> reference) in which the handler function executes. Defaults to the browser window.
	 * @param {Boolean} options (optional) Options object as passed to {@link Ext.Element#addListener}. It is recommended that the options
	 * <code>{single: true}</code> be used so that the handler is removed on first invocation.
	 */
	onReady: function(fn, scope, options)
	{
		this.readyEvent.addListener(fn, scope, options);

		// If the environment is already ready, can
		// should call fireReady again to fire the
		// just registered event.
		if (this.isReady) {
			this.fireReady();
		}
	},

	/**
	 * Called when {@link Ext.onReady} has been invoked, and grommunio Web has been initialized.
	 * All handlers registered through {@link #onReady} will now be fired and {@link #isReady}
	 * will be set.
	 *
	 * @private
	 */
	fireReady: function()
	{
		this.isReady = true;
		this.readyEvent.fire();
		this.readyEvent.clearListeners();
	},

	/**
	 * Adds a listener to be notified when grommunio Web UI is drawn and the hierarchy is loaded.
	 * @param {Function} fn The method the event invokes.
	 * @param {Object} scope (optional) The scope (<code>this</code> reference) in which the handler function executes. Defaults to the browser window.
	 * @param {Boolean} options (optional) Options object as passed to {@link Ext.Element#addListener}. It is recommended that the options
	 * <code>{single: true}</code> be used so that the handler is removed on first invocation.
	 */
	onUIReady: function(fn, scope, options)
	{
		// Force single is true for events.
		options = options || {};
		options.single = true;

		this.uiReadyEvent.addListener(fn, scope, options);

		// If the environment is already ready, call fireUIReady again
		// to fire the just registered event.
		if (this.uiReady) {
			this.fireUIReady();
		}
	},

	/**
	 * Called when grommunio Web's UI has been loaded and the hierarchy is loaded.
	 * All handlers registered through {@link #onUIReady} will now be fired and {@link #uiReady}
	 * will be set.
	 *
	 * @private
	 */
	fireUIReady: function()
	{
		this.uiReady = true;
		this.uiReadyEvent.fire();
		this.uiReadyEvent.clearListeners();
	},

	/**
	 * Initialize all Global variables as used by grommunio Web.
	 *
	 * This will utilize some global objects as received by the PHP
	 * side, and apply them into the proper classes, after which the
	 * global objects will be destroyed.
	 *
	 * This will instantiate {@link Grommunio.core.Container container}.
	 * @private
	 */
	initializeGlobals: function()
	{
		// Use native json handling of browser for performance benefit
		Ext.USE_NATIVE_JSON = true;

		//show confirm dialog before user leave the page.
		Grommunio.core.Util.enableLeaveRequester();

		// When the browser is unloading, all active requests will be aborted and
		// If more than one browser windows are open then close all browser windows.
		const handlePageHide = function () {
			if (Grommunio.core.BrowserWindowMgr.browserWindows.length > 1) {
				Grommunio.core.BrowserWindowMgr.closeAllBrowserWindow();
			}
			container.getRequest().paralyze(Grommunio.core.data.ParalyzeReason.BROWSER_RELOADING);
		};
		window.addEventListener('pagehide', handlePageHide);

		// Initialize the regular expressions that can be used to validate email addresses
		this.reSingleEmailAddress = new RegExp('^' + this.emailAddressRegExpString + '$');
		this.reMultipleEmailAddresses = new RegExp('([^,;\\n\\r]*?<{0,1}' + Grommunio.emailAddressRegExpString + ')>{0,1}(?=(?:$|[,;\\n\\r\\s]))', 'g');

		// Create global container object
		container = new Grommunio.core.Container();

		// Set the server object
		/*global user version languages serverconfig settings:true*/
		container.setServerConfig(serverconfig);
		delete serverconfig;

		// Load all settings
		container.getSettingsModel().initialize(settings);
		delete settings;

		// Initialize dark mode system (handles OnlyOffice theme, TinyMCE, mail preview)
		Grommunio.core.DarkMode.init();
		Grommunio.core.Density.init();
		Grommunio.core.FolderType.init();

		// Load all persistent settings (i.e. settings that will not be deleted when the user resets his settings)
		// Persistent settings are not added to the welcome screen, so check if they exist first.
		if ( Ext.isDefined(window.persistentsettings) ){
			container.getPersistentSettingsModel().initialize(window.persistentsettings);
			delete window.persistentsettings;
		}

		// Set the user object
		container.setUser(user);
		delete user;

		// Set the version object
		container.setVersion(version);
		delete version;

		// Set the language object
		container.setLanguages(languages);
		delete languages;

		// Set up DOMPurify. Plugins that sanitize with their own instance start from this policy.
		Grommunio.sanitizerConfig = {
			FORBID_TAGS: ['iframe', 'webview', 'meta', 'html', 'head', 'link'],
			WHOLE_DOCUMENT: false,
			// Keep email <style> elements in the returned fragment. DOMPurify's
			// HTML parser may otherwise move a leading/head style element outside
			// the body fragment, which makes a safe stylesheet appear to vanish.
			FORCE_BODY: true,
			// Default regEx of DOMPurify for uri does not allow some protocols like file, smb, etc.
			// So we need to whitelist them by this new regEx.
			ALLOWED_URI_REGEXP: Object.seal(/^(?:(?:(?:f|ht)tps?|mailto|elodms|msteams|webexteams|zoommtg|zoomus|gotomeeting|tel|callto|cid|xmpp|smb|file):|[^a-z]|[a-z]:|[a-z+.-]+(?:[^a-z+.\-:]|$))/i),
			ALLOW_DATA_ATTR: true,
			ADD_TAGS: ['svg', 'use', 'symbol']
		};
		DOMPurify.setConfig(Grommunio.sanitizerConfig);

		DOMPurify.addHook('afterSanitizeAttributes', function(node) {
			// Set all elements owning target to target=_blank.
			if ('target' in node) {
				node.setAttribute('target', '_blank');
				// prevent https://www.owasp.org/index.php/Reverse_Tabnabbing
				node.setAttribute('rel', 'noopener noreferrer external');

				if (node.nodeName === "A" && !Ext.isEmpty(node.href)){
					node.setAttribute('title', `${node.href} \n ${_("Click the link to open the URL in a new window.")}`);
				}
			} else if (!node.hasAttribute('target') && (node.hasAttribute('xlink:href') || node.hasAttribute('href'))) {
				// set non-HTML/MathML links to xlink:show=new
				node.setAttribute('xlink:show', 'new');
			}
		});

	},

	/**
	 * Initialize the ExtJs/Web environment, register generic event listeners,
	 * This will listen to the 'contextmenu' event on the {@link Ext#getBody body element}
	 * as well as the exception events on the {@link Grommunio.core.data.IPMStoreMgr} and
	 * {@link Grommunio.core.ResponseRouter}.
	 * @private
	 */
	initializeEnvironment: function()
	{
		// Register the State provider which uses the SettingsModel.
		Ext.state.Manager.setProvider(new Grommunio.core.data.SettingsStateProvider());

		// Disable contextmenu globally
		Ext.getBody().on('contextmenu', this.onBodyContextMenu, this);

		// Disable default file drop behavior
		Ext.EventManager.on(window, 'dragover', this.onWindowDragDrop, this);
		Ext.EventManager.on(window, 'drop', this.onWindowDragDrop, this);

		// Add main event handlers to listen for errors
		container.getRequest().on('connectionparalyzed', this.onConnectionParalyze, this);
		container.getRequest().on('connectioninterrupted', this.onConnectionLoss, this);
		container.getRequest().on('connectionrestored', this.onConnectionRestore, this);
		container.getRequest().on('versionchanged', this.onVersionChanged, this);
		container.getResponseRouter().on('receiveexception', this.onReceiveException, this);
		// We listen on the Ext.data.DataProxy object to listen in on all exception events
		Ext.data.DataProxy.on('exception', this.onException, this);

		// Enable tooltips
		Ext.QuickTips.init();
		Grommunio.core.KeyboardFocus.init(document);
	},

	/**
	 * Event handler which is fired when the {@link Ext#getBody &lt;body&gt;} elements fires
	 * the 'contextmenu' event. If the element which fired the event doesn't have the
	 * 'grommunio-contextmenu-enabled' class and isn't a regular text input then the
	 * Browser contextmenu will be disabled.
	 * @param {Ext.EventObject} event The event object
	 * @param {Ext.Element} el The element on which the contextmenu was requested
	 * @private
	 */
	onBodyContextMenu: function(event, el)
	{
		el = Ext.get(el);

		// Don't disable the browser contextmenu when the
		// 'grommunio-contextmenu-enabled' CSS class is applied
		// on the element.
		if ( el.hasClass('grommunio-contextmenu-enabled') || el.up('div.grommunio-contextmenu-enabled')){
			return;
		}

		// Don't disable the browser contextmenu for regular
		// text inputs.
		if (el.dom.tagName.toUpperCase() === 'INPUT') {
			return;
		}

		// Disable contextmenu.
		event.preventDefault();
	},

	/**
	 * Event handler which is fired when the 'window' element fires the 'dragover' or
	 * the 'drop' event. This happens when the user drops a file over the webpage. On
	 * some UI fields this will provide a special action, but the browsers default is
	 * to open the file in the current page, which is not what we want.
	 * @param {Ext.EventObject} event The event object
	 * @private
	 */
	onWindowDragDrop: function(event)
	{
		event.stopPropagation();
		event.preventDefault();
		return false;
	},

	/**
	 * Event handler called when the {@link Ext.data.DataProxy} fired the
	 * {@link Ext.data.DataProxy#storeexception storeexception} event.
	 * This will check what type of exception it was ('response' or 'remote') and
	 * handle the exception accordingly.
	 *
	 * @param {Misc} misc See {@link Ext.data.DataProxy}#{@link Ext.data.DataProxy#exception exception}
	 * for description.
	 * @private
	 */
	onException: function(proxy, type, action, options, response, args)
	{
		var message;
		var detailsMessage = '';
		var notificationType = 'error.proxy';

		var title = _('Error');
		if (type === 'response') {
			// The error message can be in args when it is an Error object. This happens when the
			// processing of the response throws an Javascript Exception.
			if (Ext.isDefined(args) && args.error instanceof Error) {
				message = args.error.toString();
			} else {
				// When the exception has to do with the response itself we delegate this behavior to
				// onReceiveException
				this.onReceiveException(options, response);
				return;
			}
		} else if (response && response.error) {
			var errorObj = response.error;
			switch (errorObj.type) {
				case Grommunio.core.ErrorType['MAPI']:
				case Grommunio.core.ErrorType['GROMMUNIO']:
				case Grommunio.core.ErrorType['GENERAL']:
					message = errorObj.info.display_message;
					detailsMessage = errorObj.info.details_message || '';
					break;
				default:
					message = _('The server reported an unknown error on your request.');
					break;
			}
			if (!Ext.isEmpty(errorObj.info) && !Ext.isEmpty(errorObj.info.title)) {
				title = errorObj.info.title;
			}
		} else {
			message = _('The server reported an unspecified error on your request.');
		}

		if (Ext.get('loading')) {
			this.setErrorLoadingMask(title, message);
		} else {
			container.getNotifier().notify(notificationType, title, message, {
				details_message : detailsMessage
			});
		}
		// If the meeting request hasn't been sent yet, and there was an error sending it,
		// it should be possible to save it afterwards anyway.
		// See web issue #113
		if (args && Ext.isArray(args.sendRecords)) {
			args.sendRecords.forEach((record) => {
				if (typeof record.isMeetingSent === 'function' &&
				    !record?.isMeetingSent() &&
				    record?.hasMessageAction('send')) {
					record.deleteMessageAction('send');
				}
			});
		}
	},

	/**
	 * Called when the connection is being paralyzed and no further requests can be made
	 * to the server. Check if we should show a notification to the user about this, and
	 * ask if the user wishes to return to the logon page.
	 * @param {Grommunio.core.Request} request The request object
	 * @param {Grommunio.core.data.ParalyzeReason} reason The reason to paralyze grommunio Web
	 * @private
	 */
	onConnectionParalyze: function(request, reason)
	{
		var message = '';
		var logoutFn = Ext.emptyFn;

		switch (reason) {
			case Grommunio.core.data.ParalyzeReason.BROWSER_RELOADING:
			/* falls through */
			default:
				// No message for the user needed.
				return;
			case Grommunio.core.data.ParalyzeReason.SESSION_EXPIRED:
				message = _('The session has expired, reauthentication is required.');
				// When logging out, we preserve the username for convenience.
				logoutFn = container.logout.createDelegate(container, [ true ], false);
				break;
			case Grommunio.core.data.ParalyzeReason.SESSION_INVALID:
				message = _('The session in the current browser window has been closed from another browser window or tab.');
				// When logging out, we preserve the username for convenience,
				// but we won't close the session which was created in the other tab.
				logoutFn = container.logout.createDelegate(container, [ true, true ], false);
				break;
		}

		if (Ext.get('loading')) {
			this.setErrorLoadingMask(_('Error'), message);
		} else {
			Ext.MessageBox.show({
				title: _('Session expired'),
				msg: message + '<br>' + _('Do you wish to be redirected to the logon page?'),
				cls: Ext.MessageBox.ERROR_CLS,
				buttons: Ext.MessageBox.YESNO,
				fn: this.onConnectionParalyzeConfirmation,
				scope: this,
				logoutFn: logoutFn
			});
		}
	},

	/**
	 * Event handler for the {@link Ext.MessageBox MessageBox} which was opened by {@link #onConnectionParalyze}.
	 * This determines what the user has pressed, and if the user wishes to {@link Grommunio.core.Container#logout}
	 * immediately or not. If not, then a {@link Grommunio.core.ui.notifier.Notifier notification} will be shown
	 * to remind the user about the session.
	 * @param {String} button The button which was pressed by the user
	 * @param {String} id The id of the button which was clicked
	 * @param {Object} opt The options which was used to create the MessageBox.
	 * @private
	 */
	onConnectionParalyzeConfirmation: function(button, value, opt)
	{
		if (button === 'yes') {
			opt.logoutFn.call(this);
		} else {
			container.getNotifier().notify('error.connection', _('Session expired'), _('Reauthentication required, click here to go to back to logon page.'), {
				persistent: true,
				listeners: {
					click: opt.logoutFn
				}
			});
		}
	},

	/**
	 * Periodic function which is used to update the {@link Grommunio.core.ui.notification.Notifier notification}
	 * on the screen with the message that there is a connection problem, and the requests will be retried
	 * after the given timeout. This timeout counter will be updated every second.
	 * @param Grommunio.core.PingService} service The ping service handling the connection loss
	 * @param {Object} object Containing the information related to the connection loss
	 * @param {Number} timeout The number of seconds until the next retry to connect to the server
	 * @private
	 */
	onConnectionTimeupdate: function(service, object, timeout)
	{
		var request = container.getRequest();

		// Since we use defers, it is possible that the
		// connection was already restored. In that case,
		// we don't need to update the Notification message.
		if (!request.isInterrupted() || request.isParalyzed()) {
			return;
		}

		// Create the notification, we store the reference in connEl,
		// if it already exists, this will be an update action, otherwise
		// a new notification will be created.
		this.connEl = container.getNotifier().notify('error.connection', _('Connection problem'),
								 String.format(ngettext('Could not connect to server, retrying in {0} second', 'Could not connect to server, retrying in {0} seconds', timeout / 1000), timeout / 1000) + '\n' + _('Click to retry now'), {
			persistent: true,
			update: !!this.connEl,
			reference: this.connEl,
			listeners: {
				// If the user clicks on the notification,
				// immediately retry to connect to the server.
				click: service.retry,
				scope: service
			}
		});

		// Defer the function by 1 second, so we can update the retry counter.
		if (timeout > 1000) {
			this.connElTask.delay(1000, this.onConnectionTimeupdate, this, [ service, object, timeout - 1000 ]);
		}
	},

	/**
	 * Event handler for the {@link Grommunio.core.PingService#retry} event. This will
	 * cancel the currently scheduled call to {@link #onConnectionTimeupdate} and
	 * invoke it manually with the updated information.
	 * @param Grommunio.core.PingService} service The ping service handling the connection loss
	 * @param {Object} object Containing the information related to the connection loss
	 * @param {Number} timeout The number of seconds until the next retry to connect to the server
	 * @private
	 */
	onConnectionRetry: function(service, object, timeout)
	{
		// In case there was still a pending
		// update task, we interrupt that one.
		this.connElTask.cancel();

		// No we can update the notification
		this.onConnectionTimeupdate(service, object, timeout);
	},

	/**
	 * Event handler for the {@link Grommunio.core.Request#connectionloss} event. This will register the
	 * event handlers to the provided {@link Grommunio.core.PingService} which will give us the information
	 * about the next reconnect attempt.
	 * @param {Grommunio.core.Request} request The request object
	 * @param {Grommunio.core.PingService} service The ping service which is going to handle the connection loss
	 * @private
	 */
	onConnectionLoss: function(request, service)
	{
		this.connElTask = new Ext.util.DelayedTask(this.onConnectionTimeupdate, this);
		service.on('retry', this.onConnectionRetry, this);
	},

	/**
	 * Event handler for the {@link Grommunio.core.Request#connectionrestore} event. This will remove
	 * the error.connection {@link Grommunio.core.ui.notification.Notifier notification}
	 * and will show a info.connection.restore {@link Grommunio.core.ui.notification.Notifier notification}.
	 * @param {Grommunio.core.Request} request The request object
	 * @private
	 */
	onConnectionRestore: function(request)
	{
		if (this.connElTask) {
			this.connElTask.cancel();
			delete this.connElTask;
		}

		if (this.connEl) {
			container.getNotifier().notify('error.connection', null, null, {
				destroy: true,
				reference: this.connEl
			});
			container.getNotifier().notify('info.connection.restore', _('Connection restored'), _('Connection with server has been restored'));
			delete this.connEl;
		}
	},

	/**
	 * Offers a reload when the server runs another grommunio Web than this page.
	 * @param {Grommunio.core.Request} request
	 * @param {String} version The version the server runs now
	 * @private
	 */
	onVersionChanged: function(request, version)
	{
		container.getNotifier().notify('info.version', _('grommunio Web was updated'), _('A new version is available, click here to reload.'), {
			persistent: true,
			listeners: {
				click: Grommunio.core.Util.reloadWebapp,
				scope: Grommunio.core.Util
			}
		});
	},

	/**
	 * Event handler called when the PHP server returned an error
	 * in the root of the response. This indicates that the communication
	 * with the PHP server failed and the user should login again.
	 *
	 * @param {Object} requestdata The request data which was send to the server.
	 * @param {Object} xmlHttpRequest The raw browser response object
	 * @private
	 */
	onReceiveException: function(requestdata, xmlHttpRequest)
	{
		var loading = Ext.get('loading');
		var errorTitle;
		var errorMsg;

		if (xmlHttpRequest.status !== 200) {
			// # TRANSLATORS: Example: HTTP 404
			errorTitle = String.format(_('HTTP {0}'), xmlHttpRequest.status);
			errorMsg = xmlHttpRequest.statusText;
		} else {
			errorTitle = _('Error');
			errorMsg = _('Invalid data received from the server');
		}

		if (loading) {
			this.setErrorLoadingMask(errorTitle, errorMsg);
		} else {
			container.getNotifier().notify('error.json', errorTitle, errorMsg);
		}
	},

	/**
	 * Hide the loading mask which is shown before the {@link Ext.Viewport} is being rendered.
	 * The loadmask is marked with the element classname 'loading' and the background 'loading-mask'.
	 * @param {Function} callback An optional callback function that will be called when the
	 * loading mask is completely hidden.
	 * @private
	 */
	hideLoadingMask: function(callback)
	{
		var loadingMask = Ext.get('loading-mask');

		if ( loadingMask ) {
			// fade out over the client, which is usable right away
			loadingMask.addClass('k-loading-mask-hidden');
			loadingMask.remove.defer(400, loadingMask);
			if (Ext.isFunction(callback)) {
				callback();
			}
		}
	},

	/**
	 * Set an error text in the loading screen.
	 * @param {String} newError The title for the loading screen
	 * @param {String} newMessage The message for the loading screen
	 * @private
	 */
	setErrorLoadingMask: function(newTitle, newMessage)
	{
		var template = new Ext.Template('<div><b>{title}</b><br />{msg}</div>', { compiled: true, disableFormats: true });
		var message = Ext.get('loading-message');
		if (message) {
			message.dom.className = 'loading-error';
			template.overwrite(message, { title: newTitle, msg: newMessage });
		}
	},

	/**
	 * Validate the {@link Grommunio.hierarchy.data.HierarchyStore HierarchyStore} to determine
	 * if the {@link Grommunio.hierarchy.data.HierarchyStore#getDefaultStore Default Store} is present
	 * along with all the {@link Grommunio.hierarchy.data.HierarchyStore#getDefaultFolder Default Folders}.
	 * If there is a problem, this will show a {@link Grommunio.core.ui.notifier.Notifier Notification}
	 * indicating which store or folders are missing, and warning the user that not all functionality
	 * might be working as expected.
	 * @param {Grommunio.hierarchy.data.HierarchyStore} store The Hierarchy Store to validate
	 * @private
	 */
	validateHierarchy: function(store)
	{
		if (!store.getDefaultStore()) {
			container.getNotifier().notify('error.hierarchy.defaultfolder',
				_('Missing store'),
				_('The default store is missing from the hierarchy.') +
					'\n' +
					_('Not all functionality of grommunio Web might be working properly because of this.'),
				{
					persistent: true,
					listeners: {
						'click': this.onHierarchyNotifierClick,
						'scope': this
					}
				}
			);
			return;
		}

		// The following default folders are required to be present
		// to be able to properly work with grommunio Web.
		var defaultFolders = [{
			type: 'inbox',
			name: pgettext('hierarchy.foldername', 'Inbox')
		},{
			type: 'outbox',
			name: pgettext('hierarchy.foldername', 'Outbox')
		},{
			type: 'sent',
			name: pgettext('hierarchy.foldername', 'Sent Items')
		},{
			type: 'wastebasket',
			name: pgettext('hierarchy.foldername', 'Deleted items')
		},{
			type: 'calendar',
			name: pgettext('hierarchy.foldername', 'Calendar')
		},{
			type: 'contact',
			name: pgettext('hierarchy.foldername', 'Contacts')
		},{
			type: 'drafts',
			name: pgettext('hierarchy.foldername', 'Drafts')
		},{
			type: 'journal',
			name: pgettext('hierarchy.foldername', 'Journal')
		},{
			type: 'note',
			name: pgettext('hierarchy.foldername', 'Notes')
		},{
			type: 'task',
			name: pgettext('hierarchy.foldername', 'Tasks')
		},{
			type: 'junk',
			name: pgettext('hierarchy.foldername', 'Junk Email')
		}];

		var missing = [];

		// Go over all default folders which we expect to be present,
		// if any of them is missing we update the 'missing' array
		// and will show them in a notification box.
		for (var i = 0, len = defaultFolders.length; i < len; i++) {
			var folder = defaultFolders[i];

			if (!store.getDefaultFolder(folder.type)) {
				missing.push(folder.name);
			}
		}

		// If any of the folders is missing, show a notification to the
		// user to inform him of the missing folders.
		if (!Ext.isEmpty(missing)) {
			var list = missing.join(', ');

			container.getNotifier().notify('error.hierarchy.defaultfolder',
				_('Missing folders'),
				String.format(
					ngettext('The following required folder is missing in the hierarchy: {0}',
						 'The following required folders are missing in the hierarchy: {0}', missing.length), list) +
					'\n' + _('Not all functionality of grommunio Web might be working properly because of this.'),
				{
					persistent: true,
					listeners: {
						'click': this.onHierarchyNotifierClick,
						'scope': this
					}
				}
			);
		}
	},

	/**
	 * Event handler which is fired when the user clicked on the {@link Grommunio.core.ui.notifier.Notifier notification}.
	 * This will remove the notification.
	 * @param {Ext.Element} element The notification element
	 * @param {Ext.EventObject} event The event object
	 * @private
	 */
	onHierarchyNotifierClick: function(element, event)
	{
		container.getNotifier().notify('error.hierarchy.defaultfolder', null, null, {
			reference: element,
			destroy: true
		});
	},

	/**
	 * Event handler called when load is received in hierarchy. This will {@link #hideLoadingMask hide the loadmask}.
	 * @param {Grommunio.hierarchy.data.HierarchyStore} store The store which was loaded
	 * @param {Ext.data.Record[]} records The records which were loaded by the store
	 * @param {Object} options The options which were originally passed to {@link Ext.data.Store#load}.
	 * @private
	 */
	onHierarchyLoad: function(store, records, options)
	{
		if (!Ext.isEmpty(records)) {
			// We have the hierarchy, load the entire UI
			container.getMainPanel();

			// validate the hierarchy, if the hierarchy is not valid a warning
			// notification box will be shown to the user informing him of incompatibilities.
			this.validateHierarchy(store);

			// Remove loading mask, we might still be busy loading the data for the
			// store of the user, but the context will have its own loadmask for that.
			// The user is at least allowed to see the Hierarchy and press buttons.
			this.hideLoadingMask(function(){
				container.fireEvent('webapploaded');

				// Notify that grommunio Web UI is loaded.
				Grommunio.fireUIReady();
			});

			// Remove resize event listener of loading page
			window.removeEventListener('resize', resizeLoginBox);

			// Process data that was passed as URL data
			Grommunio.core.URLActionMgr.execute(urlActionData);
			delete urlActionData;

			// Start the keepalive to make sure we stay logged into the grommunio-server,
			// the keepalive is also used to get notifications back to the client.
			store.startKeepAlive();

			// Defer non-critical initialization so the mail-list load
			// (triggered by the context enable above) gets through the
			// PHP state-file lock first.  This avoids serialization
			// contention that would otherwise delay the first user
			// interaction after login.
			this.startDeferredServices.defer(1000, this);
		} else {
			this.setErrorLoadingMask(_('Error'), _('Loading model from server failed'));
		}
	},

	/**
	 * Start services that are not required for the initial UI render.
	 * Called with a short delay after {@link #onHierarchyLoad} so the
	 * critical mail-list request can claim the PHP state-file lock
	 * first, keeping the first user interaction responsive.
	 * @private
	 */
	startDeferredServices: function()
	{
		// Flush any settings saves that were accumulated during boot.
		// This is done here (1 s after hierarchy load) so the critical
		// hierarchy and mail-list requests finish first.
		container.getSettingsModel().setReady();

		// Out-of-office check
		var oofStore = container.getOutOfOfficeStore();
		oofStore.on('load', this.onOofStoreLoad, this, { single: true });

		this.confirmDebuggingSetting();

		// Reminder polling
		container.getReminderStore().initializeReminderInterval();

		// Shared stores unread email poller
		this.startSharedStoresHierarchyChecker();

		// Preload the per-mailbox master category list for every open store.
		this.prefetchCategoryLists();
	},

	/**
	 * Preload the per-mailbox category list ({@link Grommunio.common.categories.CategoryListManager})
	 * for every currently open store, and for any store opened later (e.g. a
	 * shared mailbox). Each mailbox has its own list, so categories on its
	 * messages resolve against that mailbox rather than the current user's.
	 * @private
	 */
	prefetchCategoryLists: function()
	{
		var manager = Grommunio.common.categories.CategoryListManager;
		if ( !manager ) {
			return;
		}

		// A store's list arrives asynchronously; re-render visible grids so a
		// grid rendered before its list loaded picks up the correct colours.
		manager.on('load', this.onCategoryListLoaded, this);

		var hierarchyStore = container.getHierarchyStore();
		var loadForRecords = function(records) {
			Ext.each(records, function(storeRecord) {
				var storeEntryId = storeRecord.get('store_entryid');
				if ( storeEntryId ) {
					manager.load(storeEntryId);
				}
			});
		};

		loadForRecords(hierarchyStore.getRange());

		// Stores opened after boot (shared mailboxes) also get their list.
		hierarchyStore.on('add', function(store, records) {
			loadForRecords(records);
		}, this);
	},

	/**
	 * Handler for {@link Grommunio.common.categories.CategoryListManager#load}.
	 * Schedules a re-render of the visible grids; the short delay coalesces
	 * the burst of per-store load events at startup into one refresh.
	 * @private
	 */
	onCategoryListLoaded: function()
	{
		if ( !this.categoryRefreshTask ) {
			this.categoryRefreshTask = new Ext.util.DelayedTask(this.refreshGridsForCategories, this);
		}
		this.categoryRefreshTask.delay(150);
	},

	/**
	 * Re-renders any currently visible grid so category colours resolved
	 * against a just-loaded per-mailbox list are applied. Best-effort and fully
	 * guarded: a category list also applies on the next navigation regardless.
	 * @private
	 */
	refreshGridsForCategories: function()
	{
		try {
			var contentPanel = container.getContentPanel();
			if ( !contentPanel || !Ext.isFunction(contentPanel.findByType) ) {
				return;
			}
			Ext.each(contentPanel.findByType('grid'), function(grid) {
				var view = Ext.isFunction(grid.getView) ? grid.getView() : null;
				if ( view && Ext.isFunction(view.refresh) ) {
					view.refresh();
				}
			});
		} catch (e) {
			// Ignore: the list will apply on the next grid render anyway.
		}
	},

	/**
	 * Ask the browser to open mailto: links with grommunio Web.
	 * The browser shows a prompt for this, so call it only on a user action.
	 */
	registerMailto: function()
	{
		if (Ext.isFunction(navigator.registerProtocolHandler)) {
			navigator.registerProtocolHandler('mailto', container.getBaseURL() + '?action=mailto&to=%s', 'grommunio Web');
		}
	},

	/**
	 * Load the default Webclient into the browser. This will initialize the environment,
	 * load the {@link Grommunio.hierarchy.data.HierarchyStore} and open the
	 * {@link Grommunio.core.ui.MainViewport MainViewport}.
	 */
	loadWebclient: function()
	{
		// Initialize globals & environment
		Grommunio.initializeGlobals();
		Grommunio.initializeEnvironment();

		// Recolor the icons if necessary
		this.recolorIcons();

		// Start loading all plugins
		Grommunio.fireReady();

		// Initialize context - check if there is one selected in settings
		this.initContext();

		// Setup the hierarchy, this will complete the initialization
		// and allow the Main Viewport to be opened
		var hierarchyStore = container.getHierarchyStore();

		// For the hierarchy we only need to register the event handler once,
		// as only during the first time we have to remove the load mask.
		hierarchyStore.on('load', this.onHierarchyLoad, this, { single: true });

		// Load the folder hierarchy as the first and only request during
		// boot.  Non-critical requests (OOF, reminders, shared-store
		// updates) are deferred to onHierarchyLoad so they do not
		// compete for the PHP state-file lock while the hierarchy and
		// the initial mail-list load are still in progress.
		hierarchyStore.load();

		// When a client timeout has been defined, we will start keeping track
		// of idle time.
		var server = container.getServerConfig();
		var clientTimeout = server.getClientTimeout();
		if (clientTimeout){
			this.startIdleTimeChecker(clientTimeout);
		}
	},

	/**
	 * Starts the checking of idle time.
	 * This function uses original javascript events because we cannot set
	 * the useCapture property with ExtJS events.
	 * See https://developer.mozilla.org/en/docs/Web/API/EventTarget.addEventListener
	 *
	 * @param {Number} clientTimeout The timeout time in seconds.
	 * @private
	 */
	startIdleTimeChecker: function(clientTimeout)
	{
		if ( !document.addEventListener ) {
			// User is using a browser that does not support addEventListener.
			// Probably IE<9 which we don't support.
			// However there is no reason to create errors for IE<9
			// Client timeout will still be handled by the backend though,
			// but the message will only be shown to the user when he tries to
			// connect to the backend after the session has timed out.
			return;
		}
		var me = this;

		var clickHandler = function(){
			me.idleTime = 0;
		};
		var moveHandler = function(){
			me.idleTime = 0;
		};

		try {
			document.addEventListener('click', clickHandler, { capture: true, passive: true });
			document.addEventListener('mousemove', moveHandler, { capture: true, passive: true });
		} catch (ex) {
			document.addEventListener('click', clickHandler, true);
			document.addEventListener('mousemove', moveHandler, true);
		}

		document.addEventListener('keydown', function(){
			me.idleTime = 0;
		}, true);

		var hierarchyStore = container.getHierarchyStore();

		// Start an interval for increasing the idle time
		Ext.TaskMgr.start.createDelegate(this, [{
			run: function(){
				// Add 5 seconds to the idle time counter
				this.idleTime += 5;
				if ( this.idleTime > clientTimeout ){
					hierarchyStore.sendDestroySession();
				}
			},
			scope: this,
			interval: 5000 //Run every 5 seconds
		}]).defer(5000); // Start after 5 seconds

		// Start an interval for sending keepalive requests
		// We need this keepalive to keep the connection alive if the user has made an
		// action in the grommunio Web without connecting to the server. (like mousemove, click, keydown)
		// Subtracting 5 seconds to account for latency
		var interval = (clientTimeout-5)*1000;
		if ( interval < 5000 ){
			// This one is especially for Sean who was so smart to set a client timeout of 5 seconds
			// causing keepalive requests to be sent constantly and thereby ddos'ing his own server :-)
			// Let's never send keepalive requests with an interval lower than 5 seconds.
			// Anyone who sets a timeout this low deserves to be logged out! (and punished severely)
			interval = 5000;
		}

		Ext.TaskMgr.start.createDelegate(this, [{
			run: function(){
				hierarchyStore.sendKeepAlive();
			},
			scope: this,
			interval: interval
		}]).defer(interval); //Start sending keepalives after interval milliseconds.
	},

	/**
	 * Start the Shared Stores unread mail poller, fetches the hierarchy
	 * once to fill the server side cache.
	 * @private
	 */
	startSharedStoresHierarchyChecker: function()
	{
		const interval = container.getServerConfig().getSharedStorePollingInterval();

		if (!Ext.isNumber(interval)) {
			return;
		}

		// Fetch shared stores state on login.
		container.getHierarchyStore().sendSharedStoreHierarchyUpdate(true);

		setInterval(function() {
			container.getHierarchyStore().sendSharedStoreHierarchyUpdate();
		}, interval);
	},

	/**
	 * init UI by lazily constructing the main panel (implicit in container.getMainPanel) and
	 * setting the default context to visible. Note that during onHierarchyLoad we will also
	 * open the default folder for that specific context to ensure the user can see all from
	 * the folder.
	 * @private
	 */
	initContext: function()
	{
		var defaultContext = container.getSettingsModel().get('grommunio/v1/main/default_context');
		var plugin = container.getContextByName(defaultContext);
		if (!plugin) {
			// If the defaultContext has an invalid name,
			// we will default to the 'mail' context
			plugin = container.getContextByName('mail');
		}
		container.switchContext(plugin);
	},

	/**
	 * When an iconset has SVG icons and it has defined the primary-color and/or
	 * secondary-color properties and the active theme has defined the
	 * icons-primary-color and/or icons-secondary-color property this function
	 * will rewrite the css rules of the iconset to update the colors of the icons.
	 */
	recolorIcons: function()
	{
		// Get the properties defined by the active iconset
		var serverConfig = container.getServerConfig();
		var iconsets = serverConfig.getIconsets();
		var activeIconsetName = serverConfig.getActiveIconset();
		var activeIconset = iconsets[activeIconsetName];

		// If the iconset did not define a primary or secondary color, we cannot
		// redefine the colors, so return without doing anything
		if ( !activeIconset['primary-color'] && !activeIconset['secondary-color'] ) {
			return;
		}

		// Get the primary and secondary icon color defined in the active theme
		// (themes can override the colors of iconsets that allow recoloring)
		var themeIconsPrimaryColor = serverConfig.getPrimaryIconColor();
		var themeIconsSecondaryColor = serverConfig.getSecondaryIconColor();

		// If the active theme did not define a new primary or secondary color
		// for the icons there is nothing to do, so return
		if ( !themeIconsPrimaryColor && !themeIconsSecondaryColor ) {
			return;
		}

		// Pre-compile the color regexes once instead of per-rule.
		var primaryRe = activeIconset['primary-color']
			? new RegExp(activeIconset['primary-color'], 'gi') : null;
		var secondaryRe = activeIconset['secondary-color']
			? new RegExp(activeIconset['secondary-color'], 'gi') : null;

		// Collect the full CSS text of the iconset stylesheet in memory,
		// recoloring SVG data URIs as we go.  This avoids per-rule
		// deleteRule/insertRule calls that each trigger a CSSOM
		// recalculation — with ~700 SVG rules that caused a multi-
		// second UI freeze.
		var sheet = document.getElementById('grommunio-iconset-stylesheet');
		var rules = sheet.sheet.cssRules;
		var svgUrlRe = /url\("data:image\/svg\+xml;base64,(.+?)"\)/;
		var parts = new Array(rules.length);

		for ( var i = 0; i < rules.length; i++ ) {
			var ruleText = rules[i].cssText;
			var matches = svgUrlRe.exec(ruleText);

			if ( matches !== null ) {
				var svg = atob(matches[1]);
				var svgRecolored = svg;
				if ( primaryRe ) {
					svgRecolored = svgRecolored.replace(
						primaryRe, themeIconsPrimaryColor);
				}
				if ( secondaryRe ) {
					svgRecolored = svgRecolored.replace(
						secondaryRe, themeIconsSecondaryColor);
				}

				if ( svg !== svgRecolored ) {
					ruleText = ruleText.replace(
						/url\("data:image\/svg\+xml;base64,(.+)"\)/,
						'url("data:image/svg+xml;base64,' +
							btoa(svgRecolored) + '")'
					);
				}
			}

			parts[i] = ruleText;
		}

		// Replace the <link> with a <style> element in one DOM
		// operation so the browser only recalculates styles once.
		var newStyle = document.createElement('style');
		newStyle.id = sheet.id;
		newStyle.textContent = parts.join('\n');
		sheet.parentNode.replaceChild(newStyle, sheet);
	},

	/**
	 * Asks whether to keep grommunio-web debugging enabled.
	 * @param {Number} [enabledAt] Enable time of an overdue log reported by the server.
	 * @param {Boolean} [initial] Whether the server reported the log on the login refresh.
	 * @private
	 */
	confirmDebuggingSetting: function(enabledAt, initial)
	{
		var settingsModel = container.getSettingsModel();
		var path = 'grommunio/v1/main/troubleshooting/debugging_gweb';
		if (settingsModel.get(path) !== true) {
			return;
		}
		if (enabledAt !== undefined) {
			if (this.remindedDebuggingEnableTime === enabledAt) {
				return;
			}
			this.remindedDebuggingEnableTime = enabledAt;
			if (initial || this.debuggingConfirmation) {
				return;
			}
		}

		// Use a separate dialog because the Out of Office check uses Ext.MessageBox.
		this.showDebuggingConfirmation({
			title: _('Troubleshooting'),
			msg: _('grommunio-web debugging is enabled. Would you like to keep it enabled?'),
			customButtons: [{
				text: _('Keep enabled'),
				cls: 'grommunio-action'
			},{
				name: 'disable',
				text: _('Turn off')
			}],
			fn: function(button) {
				if (button.name === 'disable') {
					Grommunio.confirmDisableDebugging(function(action) {
						settingsModel.set(path, false, false, {debugLogAction: action});
					});
				}
			}
		});
	},

	/**
	 * Ask how to handle the collected data before stopping grommunio-web debugging.
	 * @param {Function} onConfirm Called with the selected debug log action.
	 */
	confirmDisableDebugging: function(onConfirm)
	{
		this.showDebuggingConfirmation({
			title: _('Stop grommunio-web debugging'),
			msg: _('What would you like to do with the collected debug data?'),
			customButtons: [{
				name: 'email',
				text: _('Retrieve by email'),
				cls: 'grommunio-action'
			},{
				name: 'drop',
				text: _('Drop debug data')
			},{
				name: 'cancel',
				text: _('Cancel')
			}],
			fn: function(button) {
				if (button.name === 'email' || button.name === 'drop') {
					onConfirm(button.name);
				}
			}
		});
	},

	/**
	 * Track the active debugging dialog so the overdue reminder cannot open over it.
	 * @param {Object} config The message box configuration.
	 * @private
	 */
	showDebuggingConfirmation: function(config)
	{
		this.debuggingConfirmation = new Grommunio.common.dialogs.CustomMessageBox(config);
		this.debuggingConfirmation.on('destroy', function(dialog) {
			if (this.debuggingConfirmation === dialog) {
				this.debuggingConfirmation = undefined;
			}
		}, this);
	},

	/**
	 * Event handler called when load is received in outofoffice store.
	 * This will check if user is out of office If so, ask them if they want to switch OOF off.
	 *
	 * @param {Grommunio.common.outofoffice.data.OofStore} store The store which was loaded
	 * @param {Grommunio.common.outofoffice.data.OofRecord} records The records which were loaded by the store
	 * @param {Object} options The options which were originally passed to {@link Ext.data.Store#load}.
	 * @private
	 */
	onOofStoreLoad: function(store, records, options)
	{
		var oof = false;

		var loginUserEntryId = container.getUser().getEntryId();
		var oofUserSettings;

		// If logged in user is out of office then only this will give the user's out of office settings information.
		for (var i=0; i< records.length; i++) {
			if (Grommunio.core.EntryId.compareEntryIds(records[i].get('entryid'), loginUserEntryId)) {
				oofUserSettings = records[i];
				break;
			}
		}

		if (oofUserSettings) {
			var oofFrom = oofUserSettings.get('from');
			var oofUntil = oofUserSettings.get('until');
			var isOofSet = oofUserSettings.get('set');
			var date = new Date().getTime()/1000;

			if (isOofSet) {
				// Check if current date fall within the time span of OOF start-date and end-date, if configured.
				if (oofFrom <= date) {
					// Check if end-date is configured, no need to check otherwise
					if(oofUntil === 0 || oofUntil > date) {
						oof = true;
					} else {
						// Current date falls out of the configured time span, so disable the OOF
						oofUserSettings.set('set', false);
						store.save();
					}
				}
			}
		}

		if (oof) {
			Ext.MessageBox.show({
				title: _('Out of Office'),
				msg: _('Out of Office is currently activated. Would you like to turn it off?'),
				buttons: Ext.MessageBox.YESNO,
				fn: this.onOofConfirm,
				scope: oofUserSettings
			});
		}
	},

	/**
	 * Handler for the out of office confirmation box
	 * If the user pressed Yes/Ok, then disable out of office
	 * @param {String} id of the button that was clicked
	 * @private
	 */
	onOofConfirm: function(button)
	{
		if (button === 'yes') {
			this.set('set', false);
			this.save();
		}
	},

	/**
	 * Load the Welcome message for new users into the browser. This will initialize
	 * the environment and open the {@link Grommunio.core.ui.WelcomeViewport WelcomeViewport}.
	 */
	loadWelcome: function()
	{
		// Setup globals & environment
		this.initializeGlobals();
		this.initializeEnvironment();

		// Start loading all plugins
		this.fireReady();

		// Load the welcome view
		container.getWelcomePanel();
		this.hideLoadingMask();
	},

	//
	// Generic Utility functions, should probably be moved elsewhere
	//

	/**
	 * This will resize a canvas {@link Ext.Element element}.
	 * Canvas resizing is more tricky then one would expect. For canvas 2 settings are
	 * important: the CSS and attribute dimensions.
	 *
	 * As one would expect, the CSS dimensions, given through a CSS file, or
	 * 'style' attribute (controlled by the functions {@link Ext.Element#setWidth setWidth}
	 * and {@link Ext.Element#setHeight setHeight}) controls how big the element itself
	 * is. It however does not mean that the drawing area is of the same size. The drawing
	 * area is controlled by the element attributes 'width' and 'height'.
	 *
	 * Now for the fun part, if you use CSS to size of the element to 1000x1000px,
	 * thus the element looks like:
	 *   <canvas style="width=1000px; height=1000px;">
	 * and set the attributes to 50x50px, making the complete element look like:
	 *   <canvas style="width=1000px; height=1000px;" width="50" height="50">
	 * you can then draw anything you like on the canvas, but only the first
	 * 50x50px of the canvas will be resized to the entire element size. Making
	 * your cute little drawing of a giraffe completely stretched.
	 *
	 * @param {Ext.Element} canvas The canvas element which must be resized.
	 * @param {Number} width The desired width of the canvas element
	 * @param {Number} height The desired height of the canvas element
	 */
	resizeCanvas : function(canvas, width, height)
	{
		canvas.setWidth(canvas.dom.width = width);
		canvas.setHeight(canvas.dom.height = height);
	},

	/**
	 * Generate a random string.
	 * @param {Number} len Length of the string
	 * @return {String} Random string
	 */
	generateId: function(len)
	{
		var text = "";
		var possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

		for( var i = 0; i < len; i++ ) {
			text += possible.charAt(Math.floor(Math.random() * possible.length));
		}

		return text;
	},

	/**
	 * Determine if separate window popout is supported.
	 * Support is based on browser's ability to render any element into another browser window.
	 *
	 * @return {Boolean} True if popout is supported, false otherwise
	 */
	supportsPopOut: function()
	{
		// Currently, we do not support the popout in case of IE/Edge.
		return (!(Ext.isIE || Ext.isEdge || navigator.userAgent.includes('grommunio')));
	}
});
