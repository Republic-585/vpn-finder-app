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
| stats | stats.tgs.txt | stats.tgs |
| partners | partners.tgs.txt | stats_earn.tgs |
| formats | formats.tgs.txt | filters.tgs |
| search | search.tgs.txt | search.tgs |

The .tgs.txt files contain the original gzip-compressed TGS bytes encoded as Base64 so they can be stored as UTF-8 assets and decoded by the Mini App at runtime. The animations are rendered locally with the existing Lottie renderer; no third-party animation CDN is used.

## Favorites heart animation

The Finder `favorites` benefit uses the standard **Red Heart (❤, variant 1)** animation from the `saeedtahmtan/telemoji` repository: https://github.com/saeedtahmtan/telemoji. The bundled source is `tgs/animated/U+2764_1.tgs`, stored locally as `favorites-heart.tgs.txt` in Base64 form for the existing TGS loader.

The Telemoji README credits Telegram's Animated Emoji pack as the source of its emoji animations and notes that use should comply with Telegram's terms and conditions. The repository does not declare a separate license for these original Telegram animation assets. Source file: https://github.com/saeedtahmtan/telemoji/blob/main/tgs/animated/U%2B2764_1.tgs.
