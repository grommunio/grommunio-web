<?php

/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * This enables/disables the WHOLE plugin.
 */
define('PLUGIN_FILES_USER_DEFAULT_ENABLE', false);

/*
 * This enables/disables the Onlyoffice Tab(s) when doubleclicking office-type files.
 * Default: false
 */
define('PLUGIN_FILES_ONLYOFFICE_ENABLE', false);

/*
 * This defined the filetypes which will be opened inside an onlyoffice tab.
 * If a filetype isn't set here, those files will just be downloaded
 * Available filetypes:
 * .csv,.doc,.docm,.docxf,.oform,.dotx,.epub,.html,.odp,.ods,.odt,.otp,.ots,.ott,.pdf,.potm,
 * .potx,.ppsm,.ppsx,.ppt,.pptm,.pptx,.rtf,.txt,.xls,.xlsm,.xlsx,.xltm,.xltx
 */
define('PLUGIN_FILES_ONLYOFFICE_FILETYPES', ".doc,.docx,.docxf,.oform,.odp,.ods,.odt,.ppt,.pptx,.xls,.xlsx");

/*
 * Name of the Nextcloud app that serves the office editor. The Files plugin builds
 * <server>/<webroot>/index.php/apps/<name>/ from it. Use the default for the ONLYOFFICE
 * connector. Set it to "eurooffice" for the Euro-Office connector, which exposes the same
 * routes under its own app id. Only letters, digits, "_" and "-" are accepted.
 * Default: onlyoffice
 */
define('PLUGIN_FILES_ONLYOFFICE_APP', 'onlyoffice');

/*
 * Display a confirmation popup to the user before a file gets deleted.
 */
define('PLUGIN_FILES_ASK_BEFORE_DELETE', true);

/*
 * Largest file in bytes that can be uploaded through the Files panel, e.g. 1073741824 for 1 GiB.
 * The panel sends the file as the raw request body, so only the web server's body size limit for
 * grommunio Web must allow it (nginx: client_max_body_size, 50M in grommunio-web.conf). PHP's
 * upload_max_filesize and post_max_size do not apply here; they keep limiting mail attachments.
 * 0: the mail attachment limit, as before.
 */
define('PLUGIN_FILES_MAX_UPLOAD_SIZE', 0);

/*
 * Set the verbosity of the plugin.
 *
 * Possible values: DEBUG, NORMAL, ERROR, NONE
 *
 * This setting is not editable within grommunio Web
 */
define('PLUGIN_FILESBROWSER_LOGLEVEL', "ERROR");

/*
 * Redis host for phpFastCache.
 */
define('PLUGIN_FILES_REDIS_HOST', 'localhost');

/*
 * Redis port for phpFastCache.
 */
define('PLUGIN_FILES_REDIS_PORT', '6379');

/*
 * Redis authentication for phpFastCache - leave empty to connect without authentication (default)
 */
define('PLUGIN_FILES_REDIS_AUTH', '');

/*
 * Redis database (index) for the listing cache. Reloading the Files hierarchy and
 * updating the plugin clear the cache with FLUSHDB, which empties the whole
 * database: use one that nothing else on this Redis server uses (grommunio-sync
 * and grommunio-antispam use 0 by default).
 */
define('PLUGIN_FILES_REDIS_DATABASE', 1);

/*
 * Seconds a folder listing stays cached before the backend is asked again, a positive number.
 */
define('PLUGIN_FILES_CACHE_TTL', 900);

/*
 * The server address of a Files account is chosen by the user, so grommunio Web
 * refuses to send requests to link-local (cloud metadata), multicast and reserved
 * addresses, and reaches this server itself only on port 443.
 * Hosts listed here are exempt, as "host" or "host:port" separated by spaces,
 * e.g. "localhost:8080 files.example.lan".
 */
define('PLUGIN_FILES_ALLOWED_HOSTS', '');

/*
 * Also refuse private network addresses (10/8, 172.16/12, 192.168/16, 100.64/10, fc00::/7).
 * Leave this off when file servers live in the local network, or list them above.
 */
define('PLUGIN_FILES_BLOCK_PRIVATE_NETWORKS', false);

/*
 * The TLS certificate of a file server is verified against the system trust
 * store, except on this server itself. Hosts listed here, same syntax as above,
 * are reached without verification, e.g. a file server with a self-signed
 * certificate.
 */
define('PLUGIN_FILES_UNVERIFIED_HOSTS', '');
