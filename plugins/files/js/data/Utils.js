/*
 * SPDX-FileCopyrightText: Copyright 2020 - 2026 grommunio GmbH
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

Ext.namespace('Grommunio.plugins.files.data');

/**
 * @class Grommunio.plugins.files.data.Utils
 * @singleton
 *
 * This class contains some static helper methods.
 */
Grommunio.plugins.files.data.Utils = {

	/**
	 * Base64 methods.
	 */
	Base64: {

		_keyStr: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=",

		/**
		 * Encode the given string to base64.
		 *
		 * @param {String} input
		 * @return {String}
		 */
		encode: function (input) {
			var output = "";
			var chr1, chr2, chr3, enc1, enc2, enc3, enc4;
			var i = 0;

			input = this._utf8_encode(input);

			while (i < input.length) {

				chr1 = input.charCodeAt(i++);
				chr2 = input.charCodeAt(i++);
				chr3 = input.charCodeAt(i++);

				enc1 = chr1 >> 2;
				enc2 = ((chr1 & 3) << 4) | (chr2 >> 4);
				enc3 = ((chr2 & 15) << 2) | (chr3 >> 6);
				enc4 = chr3 & 63;

				if (isNaN(chr2)) {
					enc3 = enc4 = 64;
				} else if (isNaN(chr3)) {
					enc4 = 64;
				}

				output = output +
				this._keyStr.charAt(enc1) + this._keyStr.charAt(enc2) +
				this._keyStr.charAt(enc3) + this._keyStr.charAt(enc4);

			}

			return output;
		},

		/**
		 * Decode the given base64 encoded string.
		 *
		 * @param {String} input
		 * @return {String}
		 */
		decode: function (input) {
			var output = "";
			var chr1, chr2, chr3;
			var enc1, enc2, enc3, enc4;
			var i = 0;

			input = input.replace(/[^A-Za-z0-9\+\/\=]/g, "");

			while (i < input.length) {

				enc1 = this._keyStr.indexOf(input.charAt(i++));
				enc2 = this._keyStr.indexOf(input.charAt(i++));
				enc3 = this._keyStr.indexOf(input.charAt(i++));
				enc4 = this._keyStr.indexOf(input.charAt(i++));

				chr1 = (enc1 << 2) | (enc2 >> 4);
				chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
				chr3 = ((enc3 & 3) << 6) | enc4;

				output = output + String.fromCharCode(chr1);

				if (enc3 != 64) {
					output = output + String.fromCharCode(chr2);
				}
				if (enc4 != 64) {
					output = output + String.fromCharCode(chr3);
				}

			}

			output = this._utf8_decode(output);

			return output;

		},

		/**
		 * Decodes the given base64 encoded utf-8 string.
		 *
		 * @param {String} input
		 * @return {String}
		 * @private
		 */
		_utf8_decode: function (utftext) {
			var string = "";
			var i = 0;
			var c = 0
			var c2 = 0;
			var c3 = 0;

			while (i < utftext.length) {

				c = utftext.charCodeAt(i);

				if (c < 128) {
					string += String.fromCharCode(c);
					i++;
				}
				else if ((c > 191) && (c < 224)) {
					c2 = utftext.charCodeAt(i + 1);
					string += String.fromCharCode(((c & 31) << 6) | (c2 & 63));
					i += 2;
				}
				else {
					c2 = utftext.charCodeAt(i + 1);
					c3 = utftext.charCodeAt(i + 2);
					string += String.fromCharCode(((c & 15) << 12) | ((c2 & 63) << 6) | (c3 & 63));
					i += 3;
				}

			}

			return string;
		},

		/**
		 * Encode the given string to base64 in utf-8.
		 *
		 * @param {String} input
		 * @return {String}
		 * @private
		 */
		_utf8_encode: function (string) {
			string = string.replace(/\r\n/g, "\n");
			var utftext = "";

			for (var n = 0; n < string.length; n++) {

				var c = string.charCodeAt(n);

				if (c < 128) {
					utftext += String.fromCharCode(c);
				} else if ((c > 127) && (c < 2048)) {
					utftext += String.fromCharCode((c >> 6) | 192);
					utftext += String.fromCharCode((c & 63) | 128);
				}
				else {
					utftext += String.fromCharCode((c >> 12) | 224);
					utftext += String.fromCharCode(((c >> 6) & 63) | 128);
					utftext += String.fromCharCode((c & 63) | 128);
				}

			}

			return utftext;
		}
	},

	/**
	 * Rendering methods
	 */
	Renderer: {
		/**
		 * Render a filename and explain why an oversized file cannot be downloaded.
		 *
		 * @param {String} value The filename
		 * @param {Object} p An object with metadata
		 * @param {Ext.data.Record} record The file record
		 * @return {String} The encoded filename
		 */
		filenameRenderer: function (value, p, record) {
			var tooltip = '';
			if (record.get('type') === Grommunio.plugins.files.data.FileTypes.FILE) {
				tooltip = Grommunio.plugins.files.data.Utils.Validator.getDownloadMemoryLimitTooltip(
					record.get('message_size'),
				);
			}
			if (tooltip) {
				p.attr = 'ext:qtip="' + Ext.util.Format.htmlEncode(tooltip) + '"';
			}

			return Ext.util.Format.htmlEncode(value);
		},

		/**
		 * Typerenderer for folders or files.
		 *
		 * @param {Object} value The data value for the cell.
		 * @param {Object} p An object with metadata
		 * @param {Ext.data.record} record The {Ext.data.Record} from which the data was extracted.
		 * @return {String} The formatted string
		 */
		typeRenderer: function (value, p, record) {
			switch (value) {
				case Grommunio.plugins.files.data.FileTypes.FOLDER:
					p.css = "grommunio-files-listview-icon " + Grommunio.plugins.files.data.Utils.File.getIconClass("folder", "16");
					break;
				case Grommunio.plugins.files.data.FileTypes.FILE:
					p.css = "grommunio-files-listview-icon " + Grommunio.plugins.files.data.Utils.File.getIconClass(record.get('filename'), "16");
					break;
				default :
					break;
			}

			p.css += ' grommunio-grid-empty-cell';

			return '';
		},

		/**
		 * Sharedrenderer for folders or files.
		 *
		 * @param {Object} value The data value for the cell.
		 * @param {Object} p An object with metadata
		 * @param {Ext.data.record} record The {Ext.data.Record} from which the data was extracted.
		 * @return {String} The formatted string
		 */
		sharedRenderer: function (value, p, record) {
			if (value) {
				p.css = "grommunio-files-listview-icon files_icon_16_share";
			}

			p.css += ' grommunio-grid-empty-cell';

			return '';
		},

		/**
		 * Renders timestamps.
		 *
		 * @param {Object} value The data value for the cell.
		 * @param {Object} p An object with metadata
		 * @param {Ext.data.record} record The {Ext.data.Record} from which the data was extracted.
		 * @return {String} The formatted string
		 */
		datetimeRenderer: function (value, p, record) {
			p.css = 'mail_date';

			value = new Date(value);
			return Ext.isDate(value) ? value.format(_('l d/m/Y G:i')) : _('Never');
		}
	},

	/**
	 * Formatting methods
	 */
	Format: {

		/**
		 * Simple format for a file size (xxx bytes, xxx KB, xxx MB, xxx GB).
		 *
		 * @param {Number/String} size The numeric value to format
		 * @return {String} The formatted file size
		 */
		fileSize: function (size) {
			if (size === -1 || size === "none") {
				return "";
			} else {
				if (size < 1024) {
					return size + " bytes";
				} else if (size < 1048576) {
					return (Math.round(((size * 10) / 1024)) / 10) + " KB";
				} else if (size < 1073741824) {
					return (Math.round(((size * 10) / 1048576)) / 10) + " MB";
				} else {
					return (Math.round(((size * 10) / 1073741824)) / 10) + " GB";
				}
			}
		},

		/**
		 * Simple format for a file size (xxx KB, xxx MB, xxx GB, xxx TB).
		 * It will display bytes in KB.
		 *
		 * @param {Number/String} size The numeric value to format
		 * @return {String} The formatted file size
		 */
		fileSizeList: function (size) {
			if (size === -1 || size === "none") {
				return "";
			} else {
				if (size < 1024) {
					if (size <= 100 && size != 0) {
						return "0.1 &nbsp;KB";
					} else {
						return (Math.round(((size * 10) / 1024)) / 10) + " &nbsp;KB";
					}
				} else if (size < 1048576) {
					return (Math.round(((size * 10) / 1024)) / 10) + " &nbsp;KB";
				} else if (size < 1073741824) {
					return (Math.round(((size * 10) / 1048576)) / 10) + " &nbsp;MB";
				} else if (size < 1099511627776) {
					return (Math.round(((size * 10) / 1073741824)) / 10) + " &nbsp;GB";
				} else {
					return (Math.round(((size * 10) / 1099511627776)) / 10) + " &nbsp;TB";
				}
			}
		},

		/**
		 * This functions truncates a string that is longer then the given length and appends
		 * three dots to the end of the truncated string.
		 *
		 * @param {String} string
		 * @param {Number} length
		 * @return {string}
		 */
		truncate: function (string, length) {
			return string.length > length ? string.substr(0, length - 1) + '&hellip;' : string;
		}
	},

	/**
	 * File/Path methods
	 */
	File: {

		/**
		 * Get the extension from the filename.
		 *
		 * @param {String} filename
		 * @return {String} Extension string without dot
		 */
		getExtension: function (filename) {
			var i = filename.lastIndexOf('.');
			return (i < 0) ? '' : filename.substr(i + 1);
		},

		/**
		 * Get the icon class for the filetype.
		 *
		 * @param {String} filename
		 * @param {String} size Iconsize without px
		 * @return {String} Icon class
		 */
		getIconClass: function (filename, size) {
			if (!Ext.isDefined(size)) {
				size = "48";
			}
			var existingIcons = ["aac", "aif", "cda", "aiff", "mpa", "ogg", "wma", "mp3", "mid", "midi", "ai",
				"apk", "avi", "flv", "mp4", "mov", "mpeg", "wmv", "vob", "swf", "mkv", "m4v",
				"h264", "3g2", "3gp", "mpg", "bmp", "ico", "icns", "gif", "jpg", "jpeg", "png",
				"tif", "tiff", "tga", "c", "cpp", "cc", "h", "cs", "class", "swift", "hpp", "java",
				"js", "php", "asp", "aspx", "jsp", "rb", "qt", "py", "pyc", "sh", "tcsh", "ksh",
				"pl", "vbs", "css", "sass", "scss", "xml", "yaml", "htm", "html", "xhtml",
				"rss", "csv", "xls", "xlsm", "xlsx", "ods", "ots", "zip", "tgz", "gz", "7z",
				"lzma", "cab", "rar", "deb", "rpm", "z", "pkg", "arj", "doc", "docx", "dotx",
				"odt", "ott", "rtf", "wpd", "tex", "eps", "dwg", "dxf", "svg", "ics", "vcf", "iso",
				"vhd", "vhdx", "ova", "img", "bin", "dmg", "toast", "vcd", "pdf", "ps", "ppt",
				"pptx", "odp", "pps", "key", "psd", "sql", "mdb", "mde", "db", "sqlite", "txt",
				"log", "cfg", "conf", "ini", "tmp", "lnk", "wav", "eml", "emlx", "msg", "oft",
				"ost", "pst", "fnt", "fon", "otf", "ttf", "exe", "bat", "ps1", "cgi", "jar",
				"wsf", "com"];

			if (filename === "folder") {
				return "files" + size + "icon_folder";
			}

			var extension = this.getExtension(filename).toLowerCase();
			var exists = existingIcons.indexOf(extension);

			if (Ext.isEmpty(extension) || exists === -1) {
				return "files" + size + "icon_blank";
			}

			return "files" + size + "icon_" + extension;
		},

		/**
		 * Check if the filename (or foldername) includes unwanted characters.
		 *
		 * @param {String} filename
		 * @return {Boolean} true if filename is valid
		 */
		isValidFilename: function (filename) {

			// empty filenames are not allowed
			if (Ext.isEmpty(filename)) {
				return false;
			}

			// filename must not contain a slash
			if (filename.indexOf("/") !== -1) {
				return false;
			}

			// this symbols are not allowed in owncloud
			if (filename.indexOf("\\") !== -1
				|| filename.indexOf("<") !== -1
				|| filename.indexOf(">") !== -1
				|| filename.indexOf(":") !== -1
				|| filename.indexOf("'") !== -1
				|| filename.indexOf("|") !== -1
				|| filename.indexOf("?") !== -1
				|| filename.indexOf("*") !== -1
			) {
				return false;
			}

			return true;
		},

		/**
		 * Parse the account ID from the complete file ID.
		 * File ID might be something like "#R#89621e82/folder/file.png"
		 * so the account ID is "89621e82" then.
		 *
		 * @param fileid
		 * @return {string|null}
		 */
		getAccountId: function (fileid) {
			if (!Ext.isDefined(fileid)) {
				return null;
			}

			if(fileid.indexOf("/") === -1) {
				return null;
			}

			var startpos = 0;
			if (fileid.indexOf("#R#") == 0) {
				startpos = 3;
			}
			return fileid.substr(startpos, fileid.indexOf('/') - startpos);
		},

		/**
		 * Remove the account ID from the complete file ID.
		 * File ID might be something like "#R#89621e82/folder/file.png"
		 *
		 * @param fileid
		 * @return {string}
		 */
		stripAccountId: function (fileid) {
			if (!Ext.isDefined(fileid)) {
				return false;
			}

			if(fileid.indexOf("/") === -1) {
				return '#R#';
			}

			return fileid.substr(fileid.indexOf('/'));
		},

		/**
		 * Return the filename for the given path.
		 *
		 * @param path
		 * @returns {String}
		 */
		getFileName: function (path) {
			return path.replace(/^.*[\\\/]/, '');
		},

		/**
		 * Return the parent foldername for the given path.
		 *
		 * @param path
		 * @returns {String}
		 */
		getDirName: function (path) {
			return path.replace(/\\/g, '/').replace(/\/[^\/]*\/?$/, '');
		},

		/**
		 * The OnlyOffice app of the Nextcloud behind an account, derived from the
		 * backend configuration: the WebDAV base path minus its remote.php endpoint
		 * is the web root, so "/files/remote.php/webdav" gives "/files" and a
		 * root-level "/remote.php/webdav" gives "".
		 *
		 * @param {Grommunio.plugins.files.data.AccountRecord} account The files account
		 * @return {Object|Boolean} { origin, app } with app ending in "/index.php/apps/<office app>/",
		 * false when the account does not point at a Nextcloud.
		 */
		getOfficeUrls: function (account) {
			var config = (account && account.get('backend_config')) || {};
			var match = String(config.server_path || '').match(/^(.*?)\/?remote\.php(\/|$)/);
			if (!match || Ext.isEmpty(config.server_address)) {
				return false;
			}

			var ssl = !!config.server_ssl;
			var port = String(config.server_port || '');
			var origin = (ssl ? 'https://' : 'http://') + config.server_address;
			if (!Ext.isEmpty(port) && port !== (ssl ? '443' : '80')) {
				origin += ':' + port;
			}

			var webroot = match[1].replace(/\/+$/, '');
			if (webroot && webroot.charAt(0) !== '/') {
				webroot = '/' + webroot;
			}

			// The app id comes from the admin config. Anything that is not a plain app id
			// falls back to the default instead of ending up in the URL path.
			var appName = String(container.getSettingsModel().get('grommunio/v1/plugins/files/onlyoffice_app') || '');
			if (!/^[A-Za-z0-9_-]+$/.test(appName)) {
				appName = 'onlyoffice';
			}

			return {
				origin: origin,
				app: origin + webroot + '/index.php/apps/' + appName + '/'
			};
		}
	},

	/**
	 * grommunio Web Core methods
	 */
	Core: {
		/**
		 * This will return the maximum upload size.
		 *
		 * @return {Number} Maximum upload size in bytes.
		 */
		getMaxUploadFilesize: function () {
			// PLUGIN_FILES_MAX_UPLOAD_SIZE; 0 (or not set) = the mail attachment limit
			var size = container.getSettingsModel().get('grommunio/v1/plugins/files/max_upload_size');

			return size > 0 ? size : container.getServerConfig().getMaxAttachmentSize();
		}
	},

	/**
	 * Validator methods
	 */
	Validator: {
		/**
		 * Check whether a file exceeds PHP's memory limit.
		 *
		 * @param {Number} fileSize The file size in bytes
		 * @return {Boolean} True when the file is too large to download
		 */
		fileExceedsMemoryLimit: function (fileSize) {
			var memoryLimit = container.getServerConfig().getMemoryLimit();

			return memoryLimit !== -1 && fileSize > memoryLimit;
		},

		/**
		 * Get the warning shown when a file exceeds PHP's memory limit.
		 *
		 * @param {Number} fileSize The file size in bytes
		 * @return {String} The warning, or an empty string when downloading is allowed
		 */
		getDownloadMemoryLimitTooltip: function (fileSize) {
			if (!this.fileExceedsMemoryLimit(fileSize)) {
				return '';
			}

			var memoryLimit = container.getServerConfig().getMemoryLimit();
			return String.format(
				_('This file is too large to download. The PHP memory_limit value ({0}) is too low.'),
				Grommunio.plugins.files.data.Utils.Format.fileSize(memoryLimit),
			);
		},

		/**
		 * Check whether all selected files fit within PHP's memory limit.
		 *
		 * @param {Grommunio.plugins.files.data.FilesRecord[]} records The selected files
		 * @return {Boolean} True when the selection can be downloaded
		 */
		downloadSelectionFitsMemoryLimit: function (records) {
			records = Ext.isArray(records) ? records : [records];
			for (var i = 0; i < records.length; i++) {
				if (records[i] && this.fileExceedsMemoryLimit(records[i].get('message_size'))) {
					return false;
				}
			}

			return true;
		},

		/**
		 * This filter should be applied to all action buttons. It will for example hide the button if
		 * a special functionality is not available.
		 *
		 * @param records
		 * @param singleSelectOnly
		 * @param fileOnly
		 * @param folderOnly
		 * @param noRoot
		 * @returns {boolean}
		 */
		actionSelectionVisibilityFilter: function (records, singleSelectOnly, fileOnly, folderOnly, noRoot) {

			if(!Ext.isDefined(records) || Ext.isEmpty(records)) {
				return false;
			}

			if (singleSelectOnly) {
				if (Ext.isArray(records) && records.length != 1) {
					return false;
				}
			}

			if (fileOnly || folderOnly || noRoot) {
				for (var i = 0; i < records.length; i++) {
					if ( 
						(fileOnly && records[i].get('type') == Grommunio.plugins.files.data.FileTypes.FOLDER) ||
						(folderOnly && records[i].get('type') !== Grommunio.plugins.files.data.FileTypes.FOLDER) ||
						(noRoot && records[i].get('filename') === '..')
					) {
						return false;
					}
				}
			}

			return true;
		}
	}
};
