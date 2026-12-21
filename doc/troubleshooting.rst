===============
Troubleshooting
===============

Use the grommunio-web per-user debug log to trace server-side PHP code while
developing a feature. The mapi-header-php library stores the log in
``PT_STRING8:PSETID_GROMOX:webdebug`` on an associated message in the user's
default mailbox store.

Usage
=====

Call `UserDebugLog::collect() <../server/includes/core/class.userdebuglog.php>`_
after the authenticated user's settings are available. Pass text, numbers, and
arrays as separate arguments. The collector encodes arrays as JSON and joins the
arguments directly, so include any spaces or separators you want in the output.

For example, use the action and paging metadata already available in a PHP
message-list handler.

.. code-block:: php

	UserDebugLog::collect('messageList action: ', $actionType);
	UserDebugLog::collect('messageList page: ', [
		'start' => $data['page']['start'] ?? 0,
		'rowcount' => $data['page']['rowcount'] ?? 0,
	]);

The collector formats and buffers entries only when
``grommunio/v1/main/troubleshooting/debugging_gweb`` is enabled. PHP evaluates
arguments before calling the collector, so gate any expensive diagnostics behind
``$GLOBALS['settings']->get(UserDebugLog::SETTING, false) === true``. Select
the fields needed for the investigation, such as counts and status flags. Keep
credentials, tokens, and raw message contents out of the log.

Each entry starts with a UTC timestamp in ``YYYY-MM-DDTHH:MM:SSZ`` format.
At request shutdown, the collector clears the request buffer and checks that
debugging is still enabled. If it is, the collector appends the buffered entries
and a timestamped ``-------- End`` line to the stored log in a single write.

An example request log follows.

.. code-block:: text

	2026-12-21T17:36:55Z messageList action: list
	2026-12-21T17:36:55Z messageList page: {"start":0,"rowcount":50}
	2026-12-21T17:36:56Z -------- End

Verify an instrumentation change
================================

Enable **Activate grommunio-web debugging** under **Settings → General →
Troubleshooting** in a test account and apply the change. Exercise the
instrumented code path. Then clear the checkbox, select **Retrieve by email**,
and apply again. Open ``grommunio-web-debug.txt`` from the test account's Inbox
and check the entries and request footer.
