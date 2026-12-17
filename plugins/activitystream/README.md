# Activity Stream Plugin

Keeps newsletters, notifications and mailing-list mail out of the Inbox. The user
turns it on under Settings → Mail; the plugin then writes one ordinary server rule
into the Inbox that moves such mail to an "Activity Stream" folder, named in the
user's language. The rule runs on the server, so it applies to every client of the
mailbox, and it is listed under Settings → Rules like any other rule.

## Options

| Option | Effect |
| ------ | ------ |
| Enable Activity Stream | Creates or updates the rule. Off disables it and keeps its options; the folder and its mail stay. |
| Bulk and marketing messages | Transport headers contain `List-Unsubscribe` or `Precedence: bulk`. |
| Messages from mailing and distribution lists | Transport headers contain `List-Id` or `Precedence: list`. |
| Messages that do not have me in To or Cc | Neither the primary address nor an alias of the account is a To or Cc recipient. |
| Never move messages from | Addresses or domains, matched against the From and Sender addresses. Up to 100 entries. |
| Move matching messages from the Inbox… | Applies the saved rule to mail already in the Inbox. |

## The rule

- Moves matching mail to the Activity Stream folder and stops processing further rules.
- A new rule goes to the end of the rule list; a changed rule keeps its position.
- The rule keeps its name when the user's language changes; it is recognised by its condition.
- An existing top-level folder of that name, or named "Activity Stream", is used;
  otherwise one is created next to the Inbox.
- gromox marks a message as sent "to me" only for the primary address, so the
  aliases of the account (from the address book) are part of the rule. They are
  refreshed when the user opens the settings.
- A rule that was changed by hand under Settings → Rules is left alone; the
  settings then show it read-only.

## Limitations

- Only the user's own mailbox.
- Mail without transport headers, such as migrated mail, does not match the header criteria.
- Mail received through Bcc counts as not sent to the user.
