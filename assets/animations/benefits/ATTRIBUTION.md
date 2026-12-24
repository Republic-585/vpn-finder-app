# Telegram Desktop animation assets

These eight original Telegram Desktop TGS animations are bundled for the Finder benefit carousel.

Source repository: https://github.com/telegramdesktop/tdesktop
Source directory: Telegram/Resources/animations/
Source branch used: dev
License: GNU General Public License v3.0 (see LICENSE-GPL-3.0.txt)

| Finder benefit page | Bundled file | Original Telegram Desktop asset |
|---|---|---|
| catalog | catalog.tgs.txt | chat_link.tgs |
| traffic | traffic.tgs.txt | starref_link.tgs |
| audience | audience.tgs.txt | discussion.tgs |
| promotion | promotion.tgs.txt | stats_boosts.tgs |
| partners | partners.tgs.txt | stats_earn.tgs |
| formats | formats.tgs.txt | filters.tgs |
| search | search.tgs.txt | search.tgs |

The .tgs.txt files contain the original gzip-compressed TGS bytes encoded as Base64 so they can be stored as UTF-8 assets and decoded by the Mini App at runtime. The animations are rendered locally with the existing Lottie renderer; no third-party animation CDN is used.

## Statistics animation

The Finder `stats` benefit now uses Telegram Web K's **StatsEmoji** animation, the statistics-themed graph character used by Telegram Web's own statistics empty state. The original Lottie/TGS JSON is bundled locally without modification as `StatsEmoji.json`.

Source asset: https://github.com/morethanwords/tweb/blob/e37907d1a27e39f07743571e68fbf13aa803f7c7/public/assets/tgs/StatsEmoji.json

Telegram Web K source code is distributed under GPL-3.0; the animation is Telegram's original artwork. Attribution does not grant rights beyond the applicable upstream terms. Review upstream license notices before redistributing this project outside its current context.

## Favorites heart animation

The Finder `favorites` benefit uses the standard **Red Heart (❤, variant 1)** animation from the `saeedtahmtan/telemoji` repository: https://github.com/saeedtahmtan/telemoji. The bundled source is `tgs/animated/U+2764_1.tgs`, stored locally as `favorites-heart.tgs.txt` in Base64 form for the existing TGS loader.

The Telemoji README credits Telegram's Animated Emoji pack as the source of its emoji animations and notes that use should comply with Telegram's terms and conditions. The repository does not declare a separate license for these original Telegram animation assets. Source file: https://github.com/saeedtahmtan/telemoji/blob/main/tgs/animated/U%2B2764_1.tgs.

## Utya character scenes

The following original Telegram Utya Lottie/TGS scene files are bundled locally and rendered with the existing Lottie renderer. The original JSON animation data is retained without modification.

| Finder benefit page | Bundled file | Original source |
|---|---|---|
| catalog | utya-links.json | [Telegram Web K — UtyanLinks.json](https://github.com/morethanwords/tweb/blob/f1bbe3bf09b47c92d6c4c7375cfb902b1bdb61da/public/assets/tgs/UtyanLinks.json) |
| traffic | utya-call.json | [Telegram Android — utyan_call.json](https://github.com/TelegramMessenger/Telegram-Android/blob/4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7/TMessagesProj/src/main/res/raw/utyan_call.json) |
| promotion | utya-megaphone.json | [Telegram Android — utyan_gigagroup.json](https://github.com/TelegramMessenger/Telegram-Android/blob/4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7/TMessagesProj/src/main/res/raw/utyan_gigagroup.json) |
| partners | utya-discussion.json | [Telegram Web K — UtyanDiscussion.json](https://github.com/morethanwords/tweb/blob/f1bbe3bf09b47c92d6c4c7375cfb902b1bdb61da/public/assets/tgs/UtyanDiscussion.json) |
| formats | utya-stories.json | [Telegram Web K — UtyanStories.json](https://github.com/morethanwords/tweb/blob/8125029807ad94a6c35492229113d4386c3a8f52/public/assets/tgs/UtyanStories.json) |
| search | utya-search.json | [Telegram Web K — UtyanSearch.json](https://github.com/morethanwords/tweb/blob/8125029807ad94a6c35492229113d4386c3a8f52/public/assets/tgs/UtyanSearch.json) |

Telegram Web K source code is distributed under GPL-3.0; Telegram Android source code is distributed under GPL-2.0. The animation assets are Telegram's original artwork. Their inclusion here is attributed to the respective source repositories; attribution alone does not grant rights beyond the applicable upstream terms. Review the upstream license notices before redistributing this project outside its current context.

The existing audience animation ("Новая аудитория") and favorites heart animation were intentionally left unchanged. The former Telegram Desktop stats animation was replaced with Telegram Web K's StatsEmoji asset.
