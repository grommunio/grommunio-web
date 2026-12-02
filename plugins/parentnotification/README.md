# Parent Notification Plugin

An optional grommunio-web plugin for sending notifications to the parent window when grommunio-web is embedded in a same-origin iframe.

## How it works

The Parent Notification Plugin uses `window.postMessage()` for the communication with the parent window (simplified example):

```
window.parent.postMessage({
  source: 'grommunio-web',
  type: 'notification',
  version: 1,
  category: 'info.newmail',
  title: String(title == null ? '' : title),
  message: String(message == null ? '' : message),
  timestamp: Date.now()
  }, window.location.origin);
```

## Notification types

grommunio-web provides a centralized notification dispatcher which the Parent Notification Plugin uses to send its own notifications to the parent window. The table below summarizes what comma-separated values might be configured in `PLUGIN_PARENTNOTIFICATION_CATEGORIES`. The default value is `'info.newmail,info.reminder'`. The following table summarizes available categories for notifications dispatched by grommunio-web.

| Category           | Description                 |
| ------------       | --------------------------- |
| `info.newmail`     | New incoming email          |
| `info.reminder`    | Calendar and task reminders |
| `error`            | Application errors          |
| `error.connection` | Connection errors           |
| `warning`          | Application warnings        |
| `info`             | General information         |


## Parent window

The parent window must embed grommunio-web in an iframe and register a message listener. An example iframe configuration:

```
<iframe
  id="grommunio-web"
  src="https://mail.example.com/web/"
></iframe>
```

A message listener:
```
const iframe = document.getElementById('grommunio-web');
const trustedOrigin = 'https://mail.example.com';

window.addEventListener('message', function(event) {
  if (event.origin !== trustedOrigin) {
    return;
  }

  if (event.source !== iframe.contentWindow) {
    return;
  }

  const data = event.data;

  if (
    !data ||
    data.source !== 'grommunio-web' ||
    data.type !== 'notification' ||
    data.version !== 1 ||
    typeof data.title !== 'string' ||
    typeof data.message !== 'string'
  ) {
    return;
  }

  switch (data.category) {
    case 'info.newmail':
      console.log('New email:', data);
      break;

    case 'info.reminder':
      console.log('Reminder:', data);
      break;
  }
});
```

The parent application would receive an object similar to this:

```
{
    "source": "grommunio-web",
    "type": "notification",
    "version": 1,
    "category": "info.newmail",
    "title": "New mail",
    "message": "John Doe: foo bar",
    "timestamp": 1796133600000
}
```
