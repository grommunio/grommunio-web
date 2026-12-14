# grommunio Files Plugin

This plugin will integrate external storage providers in grommunio-web.

# Dependencies

This plugin requires the following dependencies:

* PHP Curl
* php-sodium

# Configuration

The plugin configuration can be found in the **'config.php'** file.

```define('PLUGIN_FILES_USER_DEFAULT_ENABLE', true);```

This configuration flag will enable/disable the plugin by default for all users. If this is set to false, each user has to enable
the plugin by itself in the web settings. (Settings -> Plugins -> Check the files plugin)

```define('PLUGIN_FILES_ASK_BEFORE_DELETE', true);```

If this flag is true, a confirmation dialog will be shown before a file gets deleted. Otherwise the file is deleted instantly (dangerous!).

```define('PLUGIN_FILES_MAX_UPLOAD_SIZE', 0);```

Largest file in bytes that can be uploaded through the Files panel; 0 uses the mail attachment limit. The web server's body size limit for grommunio Web (nginx: `client_max_body_size`) must allow it; PHP's `upload_max_filesize` and `post_max_size` do not apply to these uploads.

```define('PLUGIN_FILESBROWSER_LOGLEVEL', "ERROR");```

If you experience any problems with the plugin, set this flag to **'DEBUG'** and send your nginx/php-fpm/grommunio web error log to the grommunio developers.

```define('PLUGIN_FILES_REDIS_HOST', 'localhost');```

Redis host for phpFastCache.

```define('PLUGIN_FILES_REDIS_PORT', '6379');```

Redis port for phpFastCache.

```define('PLUGIN_FILES_REDIS_AUTH', '');```

Redis authentication for phpFastCache - leave empty to connect without authentication (default)

```define('PLUGIN_FILES_REDIS_DATABASE', 1);```

Redis database for phpFastCache. Reloading the Files hierarchy empties the whole database, so use one that nothing else uses (grommunio-sync and grommunio-antispam use 0).

```define('PLUGIN_FILES_CACHE_TTL', 900);```

Seconds a folder listing stays cached in Redis before the backend is asked again, a positive number.
