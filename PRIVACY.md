# Privacy and permissions

Reddit Video Downloader has no developer-operated server, account, advertising or telemetry.

## Before a download

The content script examines post markup locally to find videos and the menu in the main feed. It watches for new posts so the button can follow scrolling. The extension starts its own media requests only when you click the arrow.

## After a click

The selected post's media URLs, ID and title pass to the extension's background page inside Firefox. The extension requests the playlist and media from Reddit. If the player does not expose enough information, it can request public metadata from www.reddit.com using the post ID. These requests omit cookies and the referrer. Reddit receives the requested resource addresses and normal network information such as the IP address.

The title supplies a local progress label and filename. The browser combines separate tracks locally, saves the file using Firefox Downloads and releases the temporary object URL after completion or interruption. Firefox controls the saved file and its download history. The extension keeps no separate history.

## Permissions

- Access to reddit.com, www.reddit.com and sh.reddit.com places the controls in the modern Reddit interface and allows the metadata fallback.
- Access to v.redd.it, packaged-media.redd.it, preview.redd.it and external-preview.redd.it retrieves playlists and media from Reddit.
- `downloads` saves the MP4 and checks whether Firefox finished writing it. Progress notices appear inside the current tab.

You can disable or remove the extension from `about:addons` at any time.
