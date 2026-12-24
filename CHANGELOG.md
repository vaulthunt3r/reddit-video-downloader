# Changelog

## 1.1.0

- Track download progress across both video and audio using received bytes. Show separate merging and saving stages.
- Keep independent status notices visible when the feed scrolls. Confirm a save after Firefox reports completion.
- Reuse a single control when Reddit replaces or copies a post header.
- Fetch separate media tracks in parallel and combine them locally without re-encoding.

## 1.0.0

- Added one-click MP4 downloads for Reddit-hosted video in the main feed and open posts.
- Added support for the DASH and CMAF files used by Reddit, including crossposts and silent clips.
- Excluded sidebar content and Recent Posts.
