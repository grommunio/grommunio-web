# SPDX-FileCopyrightText: Copyright 2026 grommunio GmbH
# SPDX-License-Identifier: AGPL-3.0-or-later

include ../shared.mk

JSFILES = js/ParentNotificationPlugin.js

COPYFILES = manifest.xml config.php $(wildcard php/*.php) 

COPYFILESDEST = $(addprefix $(DESTDIR)/, $(COPYFILES))

all: $(COPYFILESDEST) $(JSDEPLOY)/parentnotification.js

$(JSDEPLOY)/parentnotification.js: $(JSFILES)
	mkdir -p $(DESTDIR)/js
	cat $(JSFILES) > $(@:.js=-debug.js)
	$(JSCOMPILER) $(@:.js=-debug.js) --output $@ \
		--source-map "base='$(@D)',url='$(@F).map'" \
	        $(JSOPTIONS)
