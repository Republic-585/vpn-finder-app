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

## Additional Lottie animation

The Finder `favorites` benefit uses **Heart Like Pulse Icon** by Tiana Poyi, sourced from LottieFiles: https://lottiefiles.com/free-animation/heart-like-pulse-icon-oK6s2UJOMU. The animation is bundled locally as `favorites-heart.json` (extracted from the published `.lottie` package) and is used under the Lottie Simple License: https://lottiefiles.com/page/license.
