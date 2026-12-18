/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.plugins.ai');

/**
 * @class Grommunio.plugins.ai.AIClient
 * @singleton
 *
 * Central helper for talking to the server-side AI module. Owns the settings
 * lookups (which features/actions are available), the UI-language mapping, and
 * the request payload construction. The API key lives only on the server, so
 * nothing secret passes through here.
 */
Grommunio.plugins.ai.AIClient = {

	/**
	 * @property {String} MODULE The server module name.
	 */
	MODULE: 'pluginaimodule',

	/**
	 * Read a plugin setting.
	 * @param {String} key Key below grommunio/v1/plugins/ai/.
	 * @param {Mixed} defaultValue Returned when unset.
	 * @return {Mixed}
	 */
	getSetting: function(key, defaultValue)
	{
		var value = container.getSettingsModel().get('grommunio/v1/plugins/ai/' + key, true);
		return Ext.isDefined(value) ? value : defaultValue;
	},

	/**
	 * The key-free server info injected at login (provider, model, features).
	 * @return {Object}
	 */
	getServerInfo: function()
	{
		return this.getSetting('server', {}) || {};
	},

	/**
	 * The configured model's display name.
	 * @param {String} feature (optional) 'translate' runs on the fast model
	 * @return {String}
	 */
	getModelName: function(feature)
	{
		var info = this.getServerInfo();
		return (feature === 'translate' && info.fast_model) || info.model || '';
	},

	/**
	 * Whether the plugin is enabled for the user and configured on the server.
	 * @return {Boolean}
	 */
	isPluginEnabled: function()
	{
		// Opt-in: a missing 'enable' is treated as disabled. 'configured' reflects
		// the administrator's master switch (PLUGIN_AI_ENABLE) plus a usable
		// provider, so the assistant only appears once the admin has unlocked it.
		return this.getSetting('enable', false) === true && this.getServerInfo().configured === true;
	},

	/**
	 * Whether a feature is usable: enabled by the admin and not turned off by
	 * the user.
	 * @param {String} feature summarize | translate | compose | actions
	 * @return {Boolean}
	 */
	isFeatureEnabled: function(feature)
	{
		if (!this.isPluginEnabled()) {
			return false;
		}
		var serverFeatures = this.getServerInfo().features || {};
		if (serverFeatures[feature] === false) {
			return false;
		}
		return this.getSetting('feature_' + feature, true) !== false;
	},

	/**
	 * Whether a smart action is usable (admin enabled and user enabled).
	 * @param {String} action meeting | task | contact | reply
	 * @return {Boolean}
	 */
	isActionEnabled: function(action)
	{
		if (!this.isFeatureEnabled('actions')) {
			return false;
		}
		var serverActions = this.getServerInfo().actions || {};
		if (serverActions[action] === false) {
			return false;
		}
		return this.getSetting('action_' + action, true) !== false;
	},

	/**
	 * Whether any smart action at all is usable.
	 * @return {Boolean}
	 */
	anyActionEnabled: function()
	{
		return this.isActionEnabled('meeting') || this.isActionEnabled('task') ||
			this.isActionEnabled('contact') || this.isActionEnabled('reply');
	},

	/**
	 * Whether token streaming should be attempted.
	 * @return {Boolean}
	 */
	isStreamingEnabled: function()
	{
		if (this.getServerInfo().streaming === false) {
			return false;
		}
		return this.getSetting('streaming', true) !== false;
	},

	/**
	 * The English name of the user's UI language, or '' if unknown.
	 * @return {String}
	 */
	uiLanguageName: function()
	{
		var lang = container.getSettingsModel().get('grommunio/v1/main/language') || '';
		return this.codeToLanguage(lang);
	},

	/**
	 * The effective translation target: the user's configured target, or their
	 * UI language when set to 'auto'.
	 * @return {String}
	 */
	translateTarget: function()
	{
		var target = this.getSetting('translate_target', 'auto');
		if (!target || target === 'auto') {
			return this.uiLanguageName() || 'English';
		}
		return target;
	},

	/**
	 * Map a locale code (e.g. 'de_DE.UTF-8') to an English language name.
	 * @param {String} code
	 * @return {String}
	 */
	codeToLanguage: function(code)
	{
		if (!code) {
			return '';
		}
		var key = code.toLowerCase().split('.')[0].split('_')[0];
		var map = {
			en: 'English', de: 'German', fr: 'French', es: 'Spanish', it: 'Italian',
			nl: 'Dutch', pt: 'Portuguese', pl: 'Polish', ru: 'Russian', cs: 'Czech',
			sk: 'Slovak', hu: 'Hungarian', tr: 'Turkish', zh: 'Chinese', ja: 'Japanese',
			ko: 'Korean', ar: 'Arabic', uk: 'Ukrainian', sv: 'Swedish', da: 'Danish',
			fi: 'Finnish', nb: 'Norwegian', no: 'Norwegian', el: 'Greek', ro: 'Romanian',
			bg: 'Bulgarian', hr: 'Croatian', sl: 'Slovenian', sr: 'Serbian', et: 'Estonian',
			lv: 'Latvian', lt: 'Lithuanian', he: 'Hebrew', hi: 'Hindi', th: 'Thai',
			vi: 'Vietnamese', id: 'Indonesian', fa: 'Persian', ca: 'Catalan'
		};
		return map[key] || '';
	},

	/**
	 * Convert AI plain-text output into HTML suitable for the rich mail editor.
	 * Unlike HTMLParser.convertPlainToHTML (which wraps text in a <pre>, forcing
	 * a monospace font), this produces normal paragraphs that inherit the
	 * editor's default font. Blank lines become paragraph breaks; single line
	 * breaks become <br>.
	 * @param {String} text
	 * @return {String} HTML
	 */
	toEditorHtml: function(text)
	{
		// Decode any HTML entities the model emitted (e.g. &nbsp;) so they don't
		// show up literally, then escape for safety, then preserve every line
		// break as <br> (keeps the original spacing; no <pre>, so the editor's
		// default font is used).
		var decoded = this.decodeEntities(String(text || ''));
		var escaped = Ext.util.Format.htmlEncode(decoded);
		return escaped.replace(/\r\n?/g, '\n').replace(/\n/g, '<br />');
	},

	/**
	 * Decode HTML entities (named/numeric) in a string to their characters.
	 * Used so model output like "&nbsp;" or "&amp;" is shown as the real
	 * character instead of the literal entity. Safe: a detached <textarea>
	 * decodes entities without executing markup.
	 * @param {String} text
	 * @return {String}
	 */
	decodeEntities: function(text)
	{
		text = String(text || '');
		if (text.indexOf('&') === -1) {
			return text;
		}
		var textarea = document.createElement('textarea');
		textarea.innerHTML = text;
		return textarea.value;
	},

	/**
	 * Build the request payload identifying a message plus feature options.
	 * @param {Grommunio.core.data.IPMRecord} record
	 * @param {Object} opts Extra fields (scope, length, target, language).
	 * @return {Object}
	 */
	payloadFor: function(record, opts)
	{
		return Ext.apply({
			entryid: record.get('entryid'),
			parent_entryid: record.get('parent_entryid'),
			store_entryid: record.get('store_entryid')
		}, opts || {});
	},

	/**
	 * Run a feature against a message, delivering output into the given panel.
	 * @param {String} feature
	 * @param {Grommunio.core.data.IPMRecord} record
	 * @param {Object} opts Request options.
	 * @param {Grommunio.plugins.ai.ui.AIAssistantPanel} panel
	 */
	run: function(feature, record, opts, panel)
	{
		var data = this.payloadFor(record, opts);
		if (this.isStreamingEnabled() && typeof window.fetch === 'function' && window.ReadableStream) {
			this.streamRequest(feature, data, panel);
		} else {
			this.moduleRequest(feature, data, panel);
		}
	},

	/**
	 * Run the compose feature on draft text (no stored message involved).
	 * @param {Object} opts operation, text, tone/target
	 * @param {Grommunio.plugins.ai.ui.AIAssistantPanel} panel
	 */
	runCompose: function(opts, panel)
	{
		var data = Ext.apply({}, opts);
		if (this.isStreamingEnabled() && typeof window.fetch === 'function' && window.ReadableStream) {
			this.streamRequest('compose', data, panel);
		} else {
			this.moduleRequest('compose', data, panel);
		}
	},

	/**
	 * Request suggested smart actions for a message (always buffered — the
	 * response is structured JSON, not streamed). Renders chips into the window
	 * on success.
	 * @param {Grommunio.core.data.IPMRecord} record
	 * @param {Grommunio.plugins.ai.ui.AIAssistantPanel} panel
	 * @param {Grommunio.plugins.ai.ui.AIAssistantWindow} win
	 */
	suggestActions: function(record, panel, win)
	{
		var self = this;
		var data = this.payloadFor(record, { language: this.uiLanguageName() });

		container.getRequest().singleRequest(
			this.MODULE,
			'suggest_actions',
			data,
			new Grommunio.plugins.ai.data.AIResponseHandler({
				successCallback: function(response) {
					var actions = (response && response.actions) || [];
					actions = actions.filter(function(action) {
						return self.isActionEnabled(action.type);
					});
					if (!actions.length) {
						panel.setResult(_('No suggested actions were found for this message.'));
						return;
					}
					panel.setResult(_('Suggested actions — each opens a prefilled dialog you review before saving:'));
					if (win && win.setChips) {
						win.setChips(actions, record);
					}
				},
				errorCallback: function(message) {
					panel.setError(message);
				},
				scope: self
			})
		);
	},

	/**
	 * The relative URL of the streaming endpoint.
	 * @return {String}
	 */
	streamUrl: function()
	{
		return 'plugins/ai/php/stream.php';
	},

	/**
	 * Attempt a streamed request via Server-Sent Events, falling back to the
	 * buffered module path on any transport failure (network error, non-200,
	 * or an empty stream).
	 * @param {String} feature
	 * @param {Object} data Request payload (without feature).
	 * @param {Grommunio.plugins.ai.ui.AIAssistantPanel} panel
	 */
	streamRequest: function(feature, data, panel)
	{
		var self = this;
		// The request carries an id: when the stream breaks (a tablet puts the browser to
		// sleep, the network drops), the server goes on and keeps the outcome under that id,
		// and the window fetches it.
		var job = this.newRequestId();
		var ctl = typeof window.AbortController === 'function' ? new window.AbortController() : null;
		var state = { gotEvent: false, finalized: false, fellBack: false, job: job, lastByte: Date.now(), ended: false, stopResume: null };
		var watch = null;
		// the server no longer stops when the browser goes away: the window's earlier request is cancelled when it asks
		// again, and its request when it is closed (else it would hold the model for minutes)
		if (panel.cancelRequest) {
			panel.cancelRequest();
		}
		panel.cancelRequest = function() {
			panel.cancelRequest = null;
			if (state.finalized) {
				return;
			}
			state.finalized = true;
			state.ended = true;
			if (watch) {
				watch.stop();
			}
			if (state.stopResume) {
				state.stopResume();
			}
			if (ctl) {
				ctl.abort();
			}
			window.fetch(self.streamUrl(), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ cancel: true, job: job }),
				credentials: 'same-origin',
				keepalive: true
			}).catch(function() {});
		};
		if (!panel.cancelHooked) {
			panel.cancelHooked = true;
			panel.on('beforedestroy', function() {
				if (panel.cancelRequest) {
					panel.cancelRequest();
				}
			});
		}

		// Fall back to the buffered path only while nothing has streamed yet.
		var fallback = function() {
			if (state.fellBack || state.gotEvent) {
				return;
			}
			state.fellBack = true;
			self.moduleRequest(feature, data, panel);
		};

		// The stream ended without a 'done'/'error' event and the server does not know the request: keep the text
		// already shown, but mark it as possibly incomplete.
		var finalize = function() {
			if (!state.finalized) {
				state.finalized = true;
				panel.setResult(panel.getText());
				if (panel.getText()) {
					panel.markInterrupted();
				}
			}
		};

		// the stream broke or ended without its outcome: ask the server for it (as before when it does not know it)
		var broken = function() {
			if (state.ended) {
				return;
			}
			state.ended = true;
			if (watch) {
				watch.stop();
			}
			if (state.finalized || state.fellBack) {
				return;
			}
			self.resumeRequest(panel, state, function() {
				// the server does not know the request: nothing there to cancel
				if (panel.cancelRequest && !panel.isDestroyed) {
					panel.cancelRequest = null;
				}
				if (state.gotEvent) {
					finalize();
				} else {
					panel.startLoading(_('Thinking…'));
					fallback();
				}
			});
		};

		// a stream that has been quiet for 30 s (the server sends a keep-alive every 5 s) is given up for the stored
		// outcome: checked when the page comes back to the foreground and every 10 s while it is visible
		watch = this.watchForeground(function() {
			if (!state.ended && Date.now() - state.lastByte > 30000) {
				if (ctl) {
					ctl.abort();
				}
				broken();
			}
		});

		window.fetch(this.streamUrl(), {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(Ext.apply({ feature: feature, job: job }, data)),
			credentials: 'same-origin',
			signal: ctl ? ctl.signal : undefined
		}).then(function(response) {
			if (!response.ok || !response.body || !response.body.getReader) {
				broken();
				return undefined;
			}

			var reader = response.body.getReader();
			var decoder = new TextDecoder('utf-8');
			var buffer = '';

			var pump = function() {
				return reader.read().then(function(result) {
					if (state.ended) {
						return undefined;
					}
					state.lastByte = Date.now();
					if (result.done) {
						if (state.finalized) {
							state.ended = true;
							watch.stop();
						} else {
							broken();
						}
						return undefined;
					}

					buffer += decoder.decode(result.value, { stream: true });
					var index;
					while ((index = buffer.indexOf('\n\n')) !== -1) {
						self.handleStreamEvent(buffer.substring(0, index), panel, state);
						buffer = buffer.substring(index + 2);
					}
					if (state.finalized) {
						state.ended = true;
						watch.stop();
					}
					return pump();
				});
			};

			return pump();
		}).catch(function() {
			broken();
		});
	},

	/**
	 * calls check() when the page comes back to the foreground or online, and
	 * every 10 s while it is visible.
	 * @return {Object} with stop()
	 */
	watchForeground: function(check)
	{
		var onShow = function() {
			if (document.visibilityState !== 'hidden') {
				check();
			}
		};
		var timer = window.setInterval(onShow, 10000);
		document.addEventListener('visibilitychange', onShow);
		window.addEventListener('pageshow', onShow);
		window.addEventListener('online', onShow);
		window.addEventListener('focus', onShow);
		return {
			stop: function() {
				window.clearInterval(timer);
				document.removeEventListener('visibilitychange', onShow);
				window.removeEventListener('pageshow', onShow);
				window.removeEventListener('online', onShow);
				window.removeEventListener('focus', onShow);
			}
		};
	},

	/**
	 * fetches the outcome of a request whose stream broke: at once, every 3 s
	 * while the page is visible (5 s while the server cannot be reached), and when the page comes back to the
	 * foreground or online; until it is there, the window is closed, or the server does not know the request
	 * (then unknown()).
	 */
	resumeRequest: function(panel, state, unknown)
	{
		var self = this;
		var over = false;
		var busy = false;
		var timer = null;
		var watch = null;
		var finish = function() {
			over = true;
			window.clearTimeout(timer);
			if (watch) {
				watch.stop();
			}
		};
		var later = function(ms) {
			window.clearTimeout(timer);
			timer = window.setTimeout(poll, ms);
		};
		state.stopResume = finish;
		var poll = function() {
			if (over || busy) {
				return;
			}
			if (panel.isDestroyed) {
				finish();
				return;
			}
			if (document.visibilityState === 'hidden') {
				return;
			}
			busy = true;
			window.fetch(self.streamUrl(), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ poll: true, job: state.job }),
				credentials: 'same-origin',
				cache: 'no-store'
			}).then(function(response) {
				if (response.status >= 400 && response.status < 500) {
					busy = false;
					finish();
					unknown();
					return undefined;
				}
				if (!response.ok) {
					throw new Error('status ' + response.status);
				}
				return response.json().then(function(outcome) {
					busy = false;
					if (over || panel.isDestroyed) {
						finish();
						return;
					}
					if (outcome.state === 'done') {
						finish();
						state.finalized = true;
						panel.setResult(outcome.text || '');
						if (outcome.truncated) {
							panel.markTruncated();
						}
					} else if (outcome.state === 'error') {
						finish();
						state.finalized = true;
						panel.setError(outcome.message || _('The AI request failed.'));
					} else {
						if (outcome.status && !panel.getText()) {
							panel.startLoading(outcome.status);
						}
						later(3000);
					}
				});
			}).catch(function() {
				busy = false;
				later(5000);
			});
		};
		if (!panel.getText()) {
			panel.startLoading(_('The connection was interrupted. The assistant goes on working; its answer will appear here.'));
		}
		watch = this.watchForeground(poll);
		poll();
	},

	/**
	 * a random id for one request (32 hex digits).
	 * @return {String}
	 */
	newRequestId: function()
	{
		var bytes = new Uint8Array(16);
		window.crypto.getRandomValues(bytes);
		var id = '';
		for (var i = 0; i < bytes.length; i++) {
			id += ('0' + bytes[i].toString(16)).slice(-2);
		}
		return id;
	},

	/**
	 * Parse one raw SSE event block and apply it to the panel.
	 * @param {String} raw The text between event boundaries.
	 * @param {Grommunio.plugins.ai.ui.AIAssistantPanel} panel
	 * @param {Object} state Streaming state flags.
	 * @private
	 */
	handleStreamEvent: function(raw, panel, state)
	{
		var lines = raw.split('\n');
		var event = 'message';
		var dataStr = '';
		for (var i = 0; i < lines.length; i++) {
			var line = lines[i];
			if (line.indexOf('event:') === 0) {
				event = line.substring(6).trim();
			} else if (line.indexOf('data:') === 0) {
				dataStr += line.substring(5).trim();
			}
		}

		var payload;
		try {
			payload = dataStr ? JSON.parse(dataStr) : {};
		} catch (e) {
			return;
		}

		state.gotEvent = true;
		if (event === 'delta') {
			panel.appendDelta(payload.text || '');
		} else if (event === 'done') {
			panel.setResult(payload.text ? payload.text : panel.getText());
			if (payload.truncated) {
				panel.markTruncated();
			}
			state.finalized = true;
		} else if (event === 'error') {
			panel.setError(payload.message || _('The AI request failed.'));
			state.finalized = true;
		}
	},

	/**
	 * Perform a buffered (non-streaming) module request.
	 * @param {String} feature
	 * @param {Object} data Request payload.
	 * @param {Grommunio.plugins.ai.ui.AIAssistantPanel} panel
	 */
	moduleRequest: function(feature, data, panel)
	{
		container.getRequest().singleRequest(
			this.MODULE,
			feature,
			data,
			new Grommunio.plugins.ai.data.AIResponseHandler({
				successCallback: function(response) {
					panel.setResult(response.text || '');
					if (response.truncated) {
						panel.markTruncated();
					}
				},
				errorCallback: function(message) {
					panel.setError(message);
				},
				scope: this
			})
		);
	}
};
