# Home

The **Home** tab chooses what opens when you press **Home** on the remote, described under [Launchers](launchers.md), and sets up **Glasshouse Home**, the home screen this page is about: an ad-free replacement for LG's, with your own background, rows of apps, inputs and channels, [IPTV](iptv.md) and Home Assistant.

![AUROR's Glasshouse Home, in its demo: the greeting, the clock and the top bar's buttons, and Jellyfin's Continue watching on the Top Shelf over the Apps row's banners](../screenshots/auror-home.jpg)

## What is on screen

Glasshouse Home displays a Top Shelf over up to five rows (any row with no visible items is automatically hidden; rows taller than the space under it move up beneath it to keep the focused one whole). The Top Shelf shows the focused tile, fading in as the focus moves:

* **Jellyfin**: Continue watching, or Recently added when nothing is under way, or that the server is not answering or no longer accepts the key. It is linked from a phone, in **Settings › Jellyfin** (below).
* **Glasshouse**: the SoC temperature, CPU, memory in use and Wi-Fi signal (none on a cable), from `/api/stats`, read again every 10 s while it has the focus and Home is in front.
* **An HDMI input**: the name of the device on it.
* **Any other app**: its colours as a glow across the shelf with its symbol large and faint, its logo and name, **Last opened** over the app opened last, and for well-known apps a line saying what the app is. Jellyfin with nothing to show, and LG's Home, look the same.

Jellyfin's and Glasshouse's are asked for only once the focus rests on the tile. App tiles are 16:9 colour banners that show their name only when focused: well-known apps have their logo in white on the brand's colour, from [Simple Icons](https://github.com/simple-icons/simple-icons) (CC0-1.0; Prime Video's from its 14.15.0, before it was removed) and, for Disney+, [Streamline's Logos](https://github.com/webalys-hq/streamline-vectors) (CC BY 4.0), the logos remaining their owners' trademarks, and any other app its own icon on a colour. YouTube AdFree and Moonlight, which stand in for YouTube and Steam Link, are named as those on their tiles and the Top Shelf. The clock, following the TV's 12-hour or 24-hour time setting, and the date sit at the top right with a row of buttons, reached with **Up**: [Search](#search) when it is on, the network, the sleep timer, the theme switch, the settings and switching off.

* **Network**: Wi-Fi, a cable or neither, with a dot that is green online, amber when connected with no way out to the internet and red with no network. **OK** opens LG's own network settings, where the network is changed and the TV's address shown.
* **Sleep timer**: **OK** goes through 30, 60, 90 and 120 minutes, then off, and the button shows the minutes left. It sets LG's own sleep timer, the one on the dashboard's Control tab, so it goes on while an app is in front and LG switches the TV off; a minute before, a toast says so. One set on the Control tab or in LG's menu is counted from when Home first sees it.
* **Switch off**: **OK** twice within three seconds switches the TV off; the first turns the button red and says so. With `allowPower` off in `config.json` the button is not shown, and neither is switching off after the screen saver.

At the top left a greeting changes each time Home comes back, by the time of day, with the owner's name when one is set in **Settings › Look**, on two lines where it needs them. Mimus or Quetza crossing Home when the theme changes take its colours at once.

The theme is light from sunrise to sunset at the place set for the [weather badge](#weather-badge) from the internet, worked out on the TV for each day, and from 06:00 to 17:00 where no place is set. Switching it by hand holds until the next of those changes. Against burn-in, the whole page wanders a few pixels, a whole pixel every 15 seconds, so no text stays on the same pixels and no edge is drawn between two. Every few minutes Mimus runs along the bottom or Quetza flies across the top. In December, round New Year and at Halloween Mimus runs in the season's hat, as in the [AUROR screen saver](screen-savers.md#auror).

### Settings from a browser

The web dashboard's **Home** tab has an **AUROR** section with the same, while Glasshouse Home is on: the owner's name, the network, the sleep timer, the photos behind Home (**Manage** opens their page in a new tab), Immich (**Link** opens its page, **Unlink**, the screen saver's album and the memories on the Top Shelf), Home Assistant (**Link** or **Choose** opens its page, **Unlink**, and its readings on the Top Shelf), SSH, and AUROR's automatic updates, with what they do beside the Server tab's daily check, a version rolled back and the last failed install. SSH is switched from there only with the dashboard's token in the address (`config.json`'s `token`); without it the switch is greyed out and says so.

**Computer for Steam Link** in that section is the computer Steam Link (Moonlight, under Steam's banner) streams from: opening the tile on Glasshouse Home first sends it a Wake-on-LAN magic packet, and the TV says it is waking it, as Moonlight shows the computer offline until it is up. With the computer on, type its IP address and **Find** takes its MAC address from the TV's ARP table; or type the MAC and **Save**. **Wake now** sends the packet at once, to try it. The packet goes to the network's broadcast address and to 255.255.255.255 on ports 9 and 7, and to the computer's address. The computer needs Wake-on-LAN switched on in its firmware and its operating system (on Linux, `ethtool -s <interface> wol g`, kept across boots), and is best on a cable: few Wi-Fi cards wake.

### Settings on the TV

The gear opens Glasshouse Home's own settings, worked with the remote; **‹ Home**, above the sections, goes back, and a list longer than the screen moves with the focus:

![Glasshouse Home's settings on the TV, Look open: the owner's name, the theme, the AUROR screen saver and its options](../screenshots/auror-settings.jpg)


* **Look**: the owner's name for the greeting, typed on the TV's keyboard, the theme (automatic, light or dark), the 24-hour clock (the TV's own setting, as on the Advanced tab), the [AUROR screen saver](screen-savers.md) and its brightness, Mimus and Quetza, and Mimus on the beat, for him to dance to the song's own tempo in the screen saver where the TV allows it. Under it, **Beat offset** moves him from the calibrated timing, from -100 to +400 ms in 50 ms steps, for speakers or headphones that add delay, and **Test** starts the screen saver to check it with music playing; Back returns to Home. Both wait until the AUROR screen saver without Immich's photos, Mimus and Quetza and Mimus on the beat are on. With Immich linked, the screen saver can show Immich's photos instead, from an album or the whole library.
* **Top Shelf**: what Jellyfin, Glasshouse, Immich, Home Assistant and the HDMI inputs show there.
* **Rows**: the apps' order, **Automatic** (the most used first) or **Manual** (as arranged), **Continue watching** while Jellyfin is linked, then hiding inputs with nothing connected, last watched, CEC addresses, the app count and fading, the same switches as on the dashboard.

With Jellyfin linked, a **Continue watching** row sits under Apps: what the server has half watched, with how far, asked for again every five minutes while Home is up. The Top Shelf shows the one in focus and the next two; OK opens Jellyfin's app, which picks up where it was. The row is left out while there is nothing to resume, is not arranged with the others, and goes with **Continue watching** off in **Rows**.
* **Tiles**: which apps show. LG's Home always does.
* **Backgrounds**: photos behind Home, one of them or all in turn, added from a phone or computer (see [Backgrounds](#backgrounds)).
* **Search**: the switch, and TMDB's key, linked from a phone by a QR code (see [Search](#search)).
* **Jellyfin**: the server and user linked, and a QR code. Scanned with a phone on the same network, it opens a page for the server's address and an API key (Jellyfin's **Dashboard › API Keys**), so neither is typed with the remote. The QR code stays the same while the page is open, and the code it holds lapses ten minutes after it was last shown or used, and links once; the details are tried before they are kept, and the key is kept on the TV only, in `/var/lib/tvweb/jellyfin.json`. What Jellyfin shows on Home is passed on only to the TV itself.
* **Immich**: the server and user linked, and a QR code, as for Jellyfin (see [Immich](#immich)).
* **Home Assistant**: the server and home linked, how many entities the TV shows, **Open Home Assistant's dashboard**, **Unlink**, and a QR code for linking and choosing from a phone (see [Home Assistant](#home-assistant)).
* **SSH**: the Homebrew Channel's SSH server, on or off. Switched on, it starts at once and at every start of the TV, as the Homebrew Channel's own setting; off, it stops, ending the sessions open. The rows say whether it is listening on port 22, whether a key or the root password lets in (the Homebrew Channel's `alpine` until changed, while there are no keys) and the address to connect to.
* **Glasshouse**: AUROR's automatic updates, under it the last failed install's reason or a version rolled back, which goes in again only by hand, **Update now**, which asks for AUROR's latest release and installs it at once, the version installed, and Glasshouse's TV app, for everything else.

<div class="grid cards" markdown>

-   **Apps**

    ---

    Installed applications with native icons, saved web pages, and quick tiles for **Notifications**, **Search**, **AirPlay** and **LG Home**. LG's promotional tiles (LG Channels, Sports, Always Ready, Alexa, Camera), LG's **Notifications** and **Search**, Netflix, Prime Video, Disney+, DAZN and NOW, and Glasshouse's own app, opened from **Settings › Glasshouse**, start hidden (each the first time it is seen, so one shown again stays shown), and apps [Hide home screen system apps](#hide-home-screen-system-apps) was hiding stay hidden here. An always-present **LG Home** tile comes at the end. Apps can be reordered, hidden, or grouped into a **More apps** folder.

-   **Magic Remote & navigation**

    ---

    Hover to focus, click to open, and rest near row edges to glide across off-screen tiles. Home remembers the focused tile and scroll position when you return from an app. **Up** and **Down** move to the tile directly above or below.

    Under **Behavior & startup → Navigation**, choose **Magic Remote wheel**. Minimal and uploaded launchers show **Navigation** directly. **Up and down** moves between rows, like the arrow keys. **Left and right** is the default.

    With **Left and right**, turn the wheel to scroll a long row one tile per notch. When the whole row fits or the pointer is off, the highlight moves instead. It stops at either end. Press the wheel to open the highlighted tile, or move the pointer to choose another.

    ![Glasshouse highlighted in the Apps row](../screenshots/home-wheel-before.jpg)
    ![YouTube highlighted after one notch down](../screenshots/home-wheel-after.jpg)

-   **Inputs & connected devices**

    ---

    Displays the TV tuner, HDMI ports with device icons, AV and Component inputs where the TV has them, HDMI-CEC devices behind receivers, and discovered Media Servers, USB storage, AirPlay, Screen Share, and All Inputs tiles. Configured on the [Inputs tab](inputs.md#your-inputs). See [Inputs and connected devices](#inputs-and-connected-devices).

-   **Channels**

    ---

    Favourite live broadcast TV channels added from the dashboard or TV app, showing current programme details from the TV guide when available. IP channels in Live TV, such as LG Channels', are listed too, unless the Privacy tab's blocker blocks LG Channels (the **Everything** level, or your own list).

-   **IPTV**

    ---

    The channels of your IPTV lineup put on Home, chosen on the dashboard or from the row itself, with logos and what is on now and next. See [IPTV](#iptv).

-   **Sport now**

    ---

    Today's events on the IPTV channels that are named after the one event they carry, as a sport provider's often are: those on now first, then those still to come. Shown only while there are any. See [Sport now](iptv.md#sport-now).

-   **Recommended**

    ---

    Shows continuing titles and recommendations from installed streaming apps (such as Netflix, Prime Video, Disney+, and YouTube) as a row of cards below Apps. Off by default. See [Recommended row](#recommended-row).

-   **Home Assistant**

    ---

    Control your home from Home: a row of your Home Assistant lights, switches, thermostats, fans, blinds, locks and scenes, with sensors shown as readings. **OK** toggles, holding **OK** opens the entity's card with its last 24 hours and every choice it offers, and the step buttons, or **Ch +** and **Ch -**, dim or adjust. Off by default. See [Home Assistant row](#home-assistant-row).

-   **Recent apps (`Back` button)**

    ---

    Press **Back** on Glasshouse Home for the [app switcher](remote.md#app-switcher). It shows recent apps and inputs with the last preview webOS saved. Press **OK** to switch, **Down** then **OK** to close one app, or **Up** then **OK** to close all eligible apps in the strip. Where **Back** returns directly to the picture, assign a remote button to open the switcher. The key that ends the screen saver over Home only wakes the screen, so **Back** there leaves the strip closed and **OK** opens nothing.

-   **Picture details plate**

    ---

    When **Picture details** is switched on, a badge at the bottom right of the Top Shelf shows the active picture preset, OLED light / backlight level, and signal format — live HDMI resolution, refresh rate, chroma, bit depth, HDR format, and VRR, or the last video format played in an app.

-   **Live preview**

    ---

    When **Live preview** is switched on, resting on an input or a TV channel for a moment shows it live and silent on the right of the Top Shelf, whose title says what it is. With **Picture details** on too, the plate moves beside the picture, level with its foot, and describes what it shows: the input's signal as it arrives, or the channel's resolution, frame rate and HDR as the tuner decodes it, and the picture mode and OLED light it gets. Devices behind one receiver share its HDMI input, so each shows what that input shows. An input with nothing coming in, or a channel off air, says so. Moving to another input takes the TV's HDMI receiver off the one that was on, without sending anything over CEC, and a channel previewed this way does not become the TV's last channel. It is off by default.

    Resting on the **TV** tile previews the channel it was last on. Two options show under Live preview while it is on, both off by default and not offered on webOS 4, where neither plays. **Keep the preview on** runs the preview whenever Glasshouse Home is on screen, not only while a tile with one is chosen: on the HDMI input last watched, or otherwise on the TV's last channel; choosing another input or channel moves it there. **Preview in the tile** shows it in the tile it previews, under the tile's own name, rather than beside the clock with the picture details under it.

-   **Weather badge**

    ---

    Displays current temperature, condition icon, and location level with the clock, sourced from Home Assistant or Open-Meteo. See [Weather badge](#weather-badge).

-   **Home Assistant: board**

    ---

    A short list beside the clock that Home Assistant sends, such as today's matches from a sports integration, a few lines at a time. See [Home Assistant: board](#home-assistant-board).

-   **Home Assistant: values at a glance**

    ---

    Up to four short lines from Home Assistant beside the clock: the next bin collection, a parcel on its way, a share price. Each reads an entity picked on the dashboard, or an automation sends them. See [Home Assistant: values at a glance](#home-assistant-values-at-a-glance).

-   **Badges & labels**

    ---

    Customizable status badges across rows: **Last watched** (top banner and active input highlight), **App count** (e.g. "4 of 18 shown"), **App labels** (show or hide app names beneath icons), **CEC addresses** on input tiles, and **Channel logos** for IPTV. See [Badges and labels](#badges-and-labels).

-   **Clock**

    ---

    **Clock and date** is on by default, in the top right corner with the top bar's buttons to its left; switched off, the buttons keep the corner. AUROR's rows sit along the bottom already, so neither dashboard offers Glasshouse's **Rows along the bottom** or **Alternative View**.

-   **Animations**

    ---

    Independent switches for motion and transitions: smooth row scrolling, wallpaper drift, cross-fades between times of day, sliding panels, and smooth fade transitions when opening apps or inputs. See [Animations](#animations).

-   **Colours & themes**

    ---

    AUROR's view has its own colours: light from sunrise to sunset (06:00 to 17:00 without a weather place) and dark after, with the switch at its top right keeping the other until the next change. Neither dashboard offers Glasshouse's colour presets.

    **Home tiles and bars** switches between **Graphite** (the default) and **Blue-grey**. It colours the tiles in Alternative View, app cards without artwork, the Home Assistant row, all three bars and Glasshouse Settings. Find it under **Appearance & wallpaper**, or above the bar settings when Glasshouse Bar is the launcher. **Use the default colours** also restores Graphite. AUROR's own view keeps its light and dark colours whichever is chosen.

    **Transparent bars** lets the picture show through Glasshouse Bar, the Input bar, the Home Assistant bar and Glasshouse Settings. Settings has a darker background to keep text readable. Focused tiles and app artwork stay solid. The switch works with either colour and is also available under **Inputs**. It starts off unless **Transparent tiles** was already on for the Input bar.

</div>

## Inputs and connected devices

The standard layout fits four inputs across the screen. Each HDMI device shows its port and connection status below its name.

![Four inputs on Glasshouse Home with sample apps and guide data](../screenshots/home-inputs.jpg)

The **Inputs** row displays the TV's tuner, HDMI ports, and connected media/casting sources:

* **Live TV tuner:** A **TV** tile comes first on TVs with channels tuned, showing the last active channel; selecting it opens Live TV.
* **HDMI ports and CEC devices:** Each HDMI port is listed, alongside separate tiles for connected HDMI-CEC devices discovered through an AV receiver or soundbar (for example, *"HDMI 2, through STEREO 70s"*). A receiver listed as both a tuner and an audio system at the same address and under the same name appears once. Selecting a CEC tile wakes the device and switches intermediary receivers to that source.
* **Media servers, USB, AirPlay & Screen Share:** Attached USB storage, AirPlay, Screen Share, LG's All Inputs / Home Hub, and (when **Show media servers** is switched on under [Inputs](inputs.md#your-inputs)) discovered DLNA media servers are offered alongside your HDMI inputs. Screen Share opens Home Hub's guide to sharing a phone's screen, and is offered only where Home Hub has that guide: LG's Screen Share app itself opens only while a phone is connected. Where AirPlay is also on the Apps row, Glasshouse Bar shows it there only, so hiding it there hides it from the Bar.
* **Device icons:** Each tile automatically picks an icon matching the source or device name (console, handheld, streaming box, soundbar, disc player, PC, cable box, media server, USB, AirPlay, Screen Share, or HDMI plug).
* **Customising inputs:** Renaming, showing/hiding, reordering, and **Hide inputs with nothing connected** live on the [Inputs tab](inputs.md#your-inputs) so they can be arranged whether a Glasshouse launcher or the [Glasshouse Input bar](inputs.md#glasshouse-input-bar) is in use. Inputs can also be reordered and hidden directly in arrange mode on Glasshouse Home. An input keeps its name, place and hiding when the TV starts or stops listing the device on it, as many consoles and boxes drop off that list when switched off; where a port has two devices, such as a console behind a receiver, each keeps its own.

## Recommended row

The **Recommended** row surfaces content cards provided by installed streaming apps:

* **Content cards:** Displays titles that apps put on LG's Home, such as Netflix's *Continue watching*, Prime Video picks, Disney+, HBO Max, and YouTube, with each app's artwork, title, and category. Pressing **OK** opens the app directly at that title.
* **App-specific filtering:** When an app is focused in the Apps row (via remote keys or pointer), the Recommended row filters to show only cards from that service (*From Netflix*), accessible by pressing **Down**. When focusing a tile with no recommendations (such as an input or LG Home), cards from all apps are shown in the Apps row's order. Hidden apps show no recommendations.
* **Row positioning:** The row appears under Apps by default and can be reordered like other rows, though individual cards within it are ordered by the respective streaming apps.
* **Privacy:** Artwork is loaded directly from each app's own servers, as on LG's Home; no extra telemetry is sent.
* **Availability:** Switched off by default in the Recommended row settings on the dashboard or TV app. Supported on webOS 10 and webOS 4.10; on TVs where the system reports no app recommendations (such as a C2 on webOS 9.2), the row remains hidden and the switch indicates none are available.

## Home Assistant row

When Glasshouse is connected to Home Assistant and at least one entity is configured in the [Home Assistant control bar](../HOME-ASSISTANT.md#home-assistant-control-bar) on the **Home Assistant** tab, a **Home Assistant** row toggle appears under **Rows and tiles** on the web dashboard and under **Rows** on the TV app (off by default).

The selected tile has a light background, like the Home Assistant bar. Device names and readings line up across the row, with level indicators along the bottom.

* **Shared entity list:** Displays and controls the same entities configured for the control bar (`habar.json`), without maintaining a separate list.
* **Sensors:** a temperature, humidity, power or other sensor shows its reading, with an icon for what it measures, and is not toggled.
* **Inline control:** **OK** or clicking a tile toggles a switch, light, climate device, cover, or lock, or runs a scene, script, or button (a climate device switched back on returns to the mode it was in, such as drying, and its tile names it as a state, **Drying**, where the card's buttons say what each mode does, **Dry**); clickable step buttons on focused adjustable tiles (**−** and **+**, or **▼** and **▲** on a cover, here and on the Home Assistant bar) or **Ch +** / **Ch -** on the remote adjust brightness, fan percentage, cover state, or target temperature while leaving **Up** and **Down** for row navigation. Where **Ch +** and **Ch -** are set to **Brightness up** and **Brightness down** on the [Remote](remote.md) tab, they step the tile in focus instead while one that steps has focus, and set the TV's brightness everywhere else. A tile gives its state first and then how far, as **Closed · 0%** on a cover and **On · 64%** or **Off · 0%** on a dimmable light or a fan, and a climate device what it is doing and the room's temperature, **Heating · 21.0°**, with its target under them.
* **Entity card:** Holding **OK** on a tile (with the arrows or the Magic Remote pointer), or clicking a light's colour dot, opens the entity's card in the middle of the screen, as Home Assistant's own card does: its name and state, its last 24 hours from Home Assistant's history (a line for a reading in numbers, and for a climate device its room temperature with the target set as a dashed line, the scale on the left and the values now above it; bands of state for anything else), and its choices. A light offers brightness and saturation as sliders the height of the card on its left, and to their right its history, brightness presets, a colour slider with colour swatches, a white slider within the bulb's Kelvin range with white presets, and on and off; a climate device its modes, with a target temperature slider the height of the card on its left in the entity's own steps and range, with **−** and **+** under it (two, heat to and cool to, where it keeps a range), and, where the entity has them, its fan modes, vertical and horizontal swing, a target humidity slider and, last, its presets (named air direction where they are a Mitsubishi i-See sensor's), with what it is doing and the room's humidity under its reading; a cover open, stop and close, with a position slider the height of the card on its left, **−** and **+** under it, and position presets of 0 to 100%, where its position can be set (on a climate device and a cover the arrows only move between the tall slider and the **−** and **+** under it, which change it with **OK**, while the pointer, the wheel and, with the slider in focus, **Ch +** and **Ch -** move the slider itself; a light's tall sliders move with **Up** and **Down**, and every slider with **Ch +** and **Ch -** while it has focus; **Left** and **Right** go between the tall sliders and the rest); a fan on and off and a speed slider; a switch on and off; a lock lock and unlock; a scene or script runs. **Left** and **Right** move a slider, faster while held, and the value goes to Home Assistant once they rest; the pointer sets it where it clicks, and the Magic Remote's wheel moves a slider while the pointer is over it, a step a notch. While Home Assistant is asked, a choice on its way or the history coming, a green bar pulses under the card's icon, and the tile under the card stays as it is. The card has its tile's ground and border, as the tile has them on, off or failed. A sensor, or an entity with control withheld, shows its state and history only. Its hint line follows **Button hints** on the Home Assistant tab. The day's history is read from Home Assistant at most every five minutes per entity, a sensor's from its 5-minute statistics where it has them. **Back** closes it. The [Home Assistant bar](../HOME-ASSISTANT.md#home-assistant-control-bar) opens the same card. Holding **OK** on a camera still opens Arrange mode, as **OK** already opens its card.

![Home Assistant row with a light selected beside a thermostat, switch, fan, blinds and lock](../screenshots/home-ha-row.png)

## Search

> [!WARNING]
> **Sends queries to TMDB and the Jellyfin server, or to LG:** Enabling **Search** sends what is typed to [TMDB](https://www.themoviedb.org) and to the Jellyfin server linked, and nowhere else; LG's search is not asked unless chosen in its place (below), and then only LG's is. It is **off by default** so nothing leaves the TV unless explicitly switched on.

When switched on, in **Settings › Search** on the TV or under **Home** on the web dashboard, **Search** adds a magnifier beside the theme switch and the settings, over the Top Shelf: **Up** from the rows reaches it. **OK** opens a search panel over the right of Glasshouse Home for films and series, typed on the TV's keyboard. Editing the query clears the previous titles immediately. Back closes the keyboard, then the panel, leaving the focus on the magnifier.

Each title says where it is to watch in Italy. Those in the Jellyfin library come first, with Jellyfin to open them; the others follow with the apps on this TV that stream them (Netflix, Prime Video, Disney+, NOW and the like, hidden or not), then the services that stream it with no app here (**Also on**), and those that rent or sell it. A title on no service in Italy is counted, not listed; one in the library is listed even when Jellyfin's app is not on the TV, with Jellyfin named under **Also on**. Where two apps are for the same service, the one named just that is used: YouTube rather than YouTube Kids. OK opens the app chosen at its start: TMDB knows where a title is, not its address in the app; on a title with no app on this TV, OK says so. The titles and where they are come from TMDB, which has the services from [JustWatch](https://www.justwatch.com); this product uses the TMDB API but is not endorsed or certified by TMDB.

TMDB needs an API key, free from themoviedb.org (**Settings › API**). **Settings › Search** on the TV shows a QR code: scanned with a phone on the same network, it opens a page that says how to get the key and takes it. The key is tried before it is kept, on the TV only, in `/var/lib/tvweb/tmdb.json`. Without it, only Jellyfin is searched.

A search answers within nine seconds with what has arrived, and the line under the query says when some titles were too slow, when TMDB did not answer or no longer accepts the key (the Jellyfin titles are still listed), and when neither TMDB nor Jellyfin is linked. Titles are matched with and without accents, so the library's "Amelie" and TMDB's "Amélie" are one title.

**Search with** in **Settings › Search** chooses LG's search in AUROR's place: the films and series LG's catalogue has on the TV's apps, from LG's cloud search service (`com.webos.service.nlpmanager` / `*.nextlgsdp.com`, the backend of LG's own Search app), each opened in its app at the title where the app allows it. TMDB and Jellyfin are then not asked. It needs the TV online and LG's search server (`gb.nextlgsdp.com` on a TV in the UK) reachable: where the ad blocker blocks that server, on **Everything** or through an uploaded hosts list, the magnifier is hidden and the **Search** switch is locked, with a note on the dashboard saying what blocks it. The switch keeps its setting, and search comes back when the blocker is set to **Ads & telemetry** or off, or with AUROR's search chosen again. With LG's search chosen, the **Jellyfin servers** saved under **Search** on the web dashboard add their films and series to it, opened in Litefin at the title; the keys stay on the TV.

## Immich

![Immich's albums over Home: the one in focus on the Top Shelf with its photos, months and cover, the albums four to a line under it](../screenshots/auror-immich.jpg)

Once an [Immich](https://immich.app) server is linked, an **Immich** tile joins the Apps row, arranged, hidden or put in More apps like any app. **OK** opens the albums the key can read, owned or shared, four to a line, with the one in focus on the Top Shelf: its cover, how many photos and videos, their months and whether it is shared. **OK** on an album shows its photos and videos, six to a line, a video with its length. **OK** on one opens it full screen, where **Left** and **Right** go through the album. **Back** goes back a step at a time.

**Up** from the first line, or the pointer, reaches the buttons in the corner. The first has the order in use and opens **Sort by** at the right of the screen. Albums are ordered by the one last added to, name, newest, oldest or most photos; an album's photos by newest, oldest, place or type, under a heading for each month, place or type with how many it has. Places are grouped by country, with photos that have none last. The order chosen is kept, for all albums; until one is, each album has its own from Immich. In an album, the second starts a slideshow from its first photo, and **Album** at the left goes back.

Full screen, the date, the place and the buttons show for a few seconds after each key. **Down** goes to the buttons, **Left** and **Right** move between them, **OK** presses one and **Up** leaves them. The keys do the same without them:

* **Photos:** **OK** starts and stops the slideshow, a photo every six seconds. **Up**, the wheel or **Channel up** zooms in, up to four times. The arrows or the pointer then move across the photo, with a small map of where that is, **OK** goes closer and, from the closest, back to the whole photo, as **Back** does. **Down** past the photo's lower edge goes to the buttons. With `asset.download` on the key, a zoomed photo is shown from the original; without it, and for photos over 25 megapixels, from Immich's preview, which is softer.
* **Videos:** one opened from the album plays at once, and **OK** pauses and plays it. **Left** and **Right** go back and forward ten seconds, further the longer they are held, **Rewind** and **Fast forward** thirty, and a click on the bar goes to that point. The bar has the time, the length and what has loaded, and stays while the video is paused. The buttons also go to the album's previous and next video. **Stop** ends it and leaves its picture, and **Back** returns to where it was opened from. A video the TV cannot play, or Immich does not send, says so.

![The Immich tile focused: this day in years past on the Top Shelf](../screenshots/auror-memories.jpg)

With the Immich tile focused, the Top Shelf shows this day in years past from Immich's memories, up to three years with how many photos and where, when the key has `memory.read`; without memories it shows the tile's name.

**Settings › Immich** on the TV shows a QR code: scanned with a phone on the same network, it opens a page for the server's address, its port and an API key. The address and port are those Immich opens with in a browser, which can be pasted whole; `https://` in front is kept to. Without `http://` or `https://`, both are tried, and without a port, 2283, 443 and 80. The key goes only where Immich has answered. It is made in Immich under **Account settings › API keys** with `album.read`, `asset.read` and `asset.view`, `memory.read` for the memories, and `asset.download` to zoom into photos at full detail. The key is tried on the albums and on one album's cover before it is kept, so one that cannot show pictures is refused, on the TV only, in `/var/lib/tvweb/immich.json`; the view never has it, as the server passes the pictures and videos on with the key added, and only to the TV itself, so another device on the network cannot read the library through it. The dashboard still lists the albums, to choose the screen saver's. Albums come from the timeline on current Immich releases, a few months at a time, a month that fails left out, and with the album itself from Immich 1. When Immich does not answer, the settings and the phone say why in words: the connection refused, an address the TV cannot reach, a name not known, no answer in time, an address that leads to another server or is not Immich's, or a certificate the TV does not trust. Memories Immich did not answer for are asked again the next time the tile is focused.

## Home Assistant

![Home Assistant's entities over Home: heating, lights, covers, scenes, sensors and cameras as tiles four to a line](../screenshots/auror-ha.jpg)

Once a [Home Assistant](https://www.home-assistant.io) server is linked, a **Home Assistant** tile joins the Apps row. **OK** opens the entities chosen for the TV as tiles, four to a line, grouped as heating and air conditioning, lights and switches, covers, scenes and scripts, sensors and cameras, with their state asked again every five seconds while the panel is open. **OK** on a tile turns a light, switch or fan on or off, opens or closes a cover, runs a scene or script, and shows a camera full screen, live, where **Left** and **Right** go to the next camera. Sensors are read only. The last tile opens Home Assistant's own dashboard in the TV's browser, for everything else.

![The heating's panel: the target temperature large, the room's now, and its modes](../screenshots/auror-ha-heating.jpg)

**OK** on heating or air conditioning opens its own panel: **Up** and **Down** change the target temperature by the entity's step, sent once the keys rest, and **Left** and **Right** move through its modes, the one shown sent once the keys rest, so going from heating to cooling does not switch it off on the way. A target or mode Home Assistant does not take goes back to what the entity has, with why. With the tile focused, the Top Shelf shows up to four readings, read again every 30 s: the rooms' temperatures, then the sensors chosen.

**Settings › Home Assistant** on the TV shows a QR code. The page it opens on a phone takes Home Assistant's address (its port is usually 8123; the local address is best, as the TV may not know newer certificates) and a long-lived access token, made in Home Assistant under the profile's **Security** tab. The token is tried before it is kept, on the TV only, in `/var/lib/tvweb/auror-ha.json`; the view never has it, as the server asks Home Assistant and passes the cameras on. The same page then lists the entities by kind to choose those the TV shows, 80 at most; until a choice is saved, the TV shows a first pick of up to 40, taken a kind at a time so many lights do not crowd out the rest: heating, lights, covers, scenes, cameras and temperature, humidity, power and air quality sensors. A sensor with no reading says **Unavailable**. Only the entities chosen can be acted on, with the services each kind has here. Locks and alarms are not offered.

This is separate from the [MQTT bridge](../HOME-ASSISTANT.md), which puts the TV into Home Assistant.

## Backgrounds

AUROR's own backgrounds are photos put on the TV from a browser on the same network. **Settings › Backgrounds** on the TV shows a QR code and its address: the page they open lists the photos on the TV and adds more, any number at once. Each is shrunk to 1920 × 1080 at most by the browser before it is sent: a landscape photo cut to the TV's 16:9 in the middle, and one standing up or near square kept whole over a blurred, darkened copy of itself; the server takes only JPEGs it can check, up to 5 MB, and keeps 60 at most in `/var/lib/tvweb/auror-photos`. The page says when the TV is full, or busy with another photo, and how many of a batch went in. The page's code stays good while it is shown on the TV or used, and for half an hour after.

On the TV or on that page, **Background** is **No photo** (Glasshouse's wallpapers, below), **One photo**, the one picked, or **All, in turn**, the next every 5, 15, 30, 60 or 180 minutes. A photo stands in for every time of day's wallpaper, dimmed as they are, with the Top Shelf letting it through; a moving background (below) draws over it, which **Settings › Backgrounds**, the page and the dashboard's AUROR section say. In turn, a photo added or removed leaves the one on screen there. The choice, and the photo the turn runs from, are kept in `/var/lib/tvweb/auror-photos.json`.

## Background

The **Background** section chooses what is behind Glasshouse Home, and shows only the settings for that choice:

* **None**, the default: AUROR's plain dark or light background, which leaves the TV's [screen saver](screen-savers.md) untouched.
* **Pictures**: a picture for each part of the day, or your own pictures in a random order.
* **Animated**: light that moves slowly behind the rows.

The TV app's **Background** row moves through the three with OK, followed by the rows for the one chosen.

### Pictures

A picture for each of four times of day: **Morning** (06:00 to 11:00), **Afternoon** (11:00 to 17:00), **Evening** (17:00 to 21:00) and **Night** (21:00 to 06:00), or a collection of your own shown in turn. There are four to choose from:

* **Landscape**, a loch at four times of day, and **Abstract**, four flowing abstract pictures. A set is downloaded to the TV when it is chosen, about 820 KB, from [glasshouse-wallpapers](https://github.com/rorygallagher2024/glasshouse-wallpapers), so it adds nothing to the Glasshouse download. Only the chosen set is kept on the TV.
* **Your own**: pictures uploaded from the browser, one for each time of day. They are kept while a set or another background is chosen, and come back with **Your own**. Uploading a picture chooses **Your own**.
* **Your own, shuffled**: up to 50 pictures uploaded from the browser, shown one at a time in a random order. Each comes round once before any comes again, and never the same one twice running. They are kept while something else is chosen, and adding one chooses **Your own, shuffled**.

The web dashboard shows the day as a strip from midnight to midnight, each time of day filled with its picture across its hours and a marker at the time now, and below it each time of day as a small Glasshouse Home: its picture behind the clock in the chosen text colour, so how readable the clock will be shows before it is on the TV. The time of day showing now is marked **Now**.

With **Your own** chosen:

* Choosing a time of day, on the strip or its preview, or dropping an image on it, sets its picture. JPEG, PNG and WebP images up to 25 MB are taken; the browser scales each to fit 1920 × 1080 as a JPEG before saving it to `/var/lib/tvweb/home-wallpaper-uploads` on the TV.
* **Replace** and **Remove** under a time of day change or remove its picture alone; one without a picture has AUROR's plain background.
* **Remove all** takes every picture away.

With **Your own, shuffled** chosen, the times of day give way to the collection:

* **A new picture every** sets how long each stays: 1, 5, 10 (the default), 15 or 30 minutes, or an hour. The next comes with the usual cross-fade. A picture stays while Home is out of sight, and the next waits for Home to be back on screen, so one is never changed unseen.
* **Add pictures**, or images dropped on it, takes several at once, uploaded one after another; under it, how many there are of the 50. Each is prepared as for the times of day and saved to `/var/lib/tvweb/home-wallpaper-shuffle` on the TV under a name made there.
* **Remove** under a picture takes it alone, and **Remove all** the whole collection.
* Each picture shows through the black as much as the time of day's own would, more in the day and less at night.

The TV app's **Pictures** row moves through the sets and your own with OK. With **Your own, shuffled**, **A new picture every** follows and moves through the intervals; the pictures are added on the web dashboard.

### Animated

Seven moving backgrounds, each drawn in place of the pictures:

* **Light waves**: soft bands of light with a bright thread along their edges, as on a games console's home screen.
* **Particles**: soft lights rising and twinkling.
* **Aquarium**: a tank seen through its side, with light from the surface, fish at every depth, waving weed and rising bubbles.
* **Aurora**: curtains of light hanging from the top, their lower edges swaying.
* **Glow**: a few large, soft pools of colour drifting and blending where they meet.
* **Constellations**: points of light drifting slowly, joined by fine lines while they are near one another.
* **Ripples**: a still surface where now and then a drop falls and spreads in thin rings.

An animated background keeps the TV busy while Glasshouse Home is on screen, and moving around Home can be less smooth, more so on older TVs, where it moves a little less often to make up for it. The animation pauses while an app, an input or the screen saver covers Home. It resumes when you return from an app or input, or within a second of the screen saver ending. With reduced motion asked for it is a still picture.

Its colours: **Time of day**, the default, follows the four times of day, and the aquarium dims in the evening and at night; five presets, **Night blue**, **Sunset**, **Emerald**, **Ember** and **Silver**; or **Your own**, a background and a light colour picked on the web dashboard. In the aquarium they are the water and the light through it. The TV app's **Animation** and **Background colours** rows move through the choices with OK.

### Video

Plays videos behind Glasshouse Home, and in the **Video** screen saver. Enter links in the box, one per line, and press **Save videos**: [Which video links work](#which-video-links-work) says what to enter. Up to 50 videos play, muted, streamed by the TV as they play and never copied to it. Links are read again only when **Save videos** is pressed; the other settings below save as they are changed. **Random order** plays every video once, in a new order each time round, before any plays again; otherwise they play in order and repeat. Home's existing darkening setting applies over the video.

**Captions** show each scene's name, and what is in view as it plays, where a [playlist](#which-video-links-work) gives them; a plain video link has none. They can be switched off, placed in any corner, made one of four sizes and set in Outfit or Manrope. They show on Glasshouse Home in its text colour (see Colours) and on the Video screen saver, whose clock, date and weather are set on the [Screen savers](screen-savers.md) tab.

While an IPTV channel, a TV channel or an input plays in a tile or full screen, the video wallpaper stops and gives the TV's video decoder to it, and starts again when it ends.

When the TV's screen saver is due, the video fades out and stops, so the screen saver can come on: LG's screen saver never starts over a playing video, which would leave Home's clock and tiles on screen for as long as the TV stays on. Where the TV keeps its screen saver time in LG's settings, as webOS 10 does, the video plays until that time and Home then starts the screen saver itself, since the TV's own timer does not run while a video plays. Elsewhere the video stops after two minutes without a key or the pointer, and on a B8 (webOS 4.4) and a C2 (webOS 9.2) the screen saver followed about two minutes later. Any key, the pointer, or coming back to Home plays the video again. With **Keep the preview on**, the preview still plays on a focused input or channel tile, but is not kept over the video elsewhere, as both cannot have the decoder.

#### Which video links work

Two kinds of link go in the box, and both can be mixed:

* **A link to a video file**, such as `https://example.com/videos/beach.mp4`. It has to be the file itself, not a page with a video on it: a YouTube, Vimeo or Google Drive page does not work. The TV fetches it, so it has to be reachable from the TV, on the internet or on your own network. On your network that can be a NAS or any computer that serves files over HTTP, or Home Assistant, which serves a file in its `www` folder at `http://<home-assistant>:8123/local/<file>`. MP4 or MOV files in H.264 play on every webOS TV, and most also play HEVC (H.265). 1080p is the safe choice: 4K needs a network and TV that keep up.
* **A link to a playlist**: a JSON file in the format Apple TV uses to list its aerial screen savers, which Aerial (macOS) and Aerial Views (Android TV) read too. Each video in it adds one to the list, with its scene's name as a caption, and, where it has them, captions that change at set points in the video. A playlist like this one adds a single video:

    ```json
    {"assets": [
      {"accessibilityLabel": "Greenland",
       "url-1080-H264": "https://example.com/videos/greenland.mov",
       "pointsOfInterest": {"0": "Over the ice", "20": "Past the ridge"}}
    ]}
    ```

    `accessibilityLabel` (or `title`) is the scene's name, and `pointsOfInterest` the captions, each at the second it starts. For the video, the first of `url-1080-H264`, `url-1080-SDR`, `url-1080-HDR`, `url-4K-SDR`, `url-4K-HDR` and `url` is played. The list is `assets` or `entries`; other fields are ignored.

    The playlists Apple publishes are a poor choice: in November 2026, almost every video in the two at `sylvan.apple.com` had been removed. A playlist you write or keep yourself, with links that work, is the reliable way.

Links with a user name or password in them are refused, and so is anything other than `http` and `https`. When a video does not play, the next one is tried.

### Darkening

**Darkening** sets how much the background is darkened behind the clock and the rows, which keeps them easy to read on a bright picture. It is 100% by default; the web dashboard's slider goes down in steps of 5% to **Off**, which shows the picture as it is, and the TV app's **Darkening** row steps through 100%, 75%, 50%, 25% and Off with OK. Behind an animated background it is lighter, as these are dark already. With **None** chosen it is not shown.

=== "A photo behind Home"

    ![AUROR's Glasshouse Home in the light theme with a photo behind it, the Top Shelf letting it through](../screenshots/auror-home-photo.jpg)

=== "Plain (default)"

    ![AUROR's Glasshouse Home on its plain dark background](../screenshots/auror-home.jpg)

=== "Upload controls"

    ![Personal wallpapers uploaded for all four time-of-day slots](../screenshots/home-wallpaper-upload.png)

## Arranging

Rows and tiles can be arranged from the **web dashboard**, the **TV app**, or **directly on Glasshouse Home**:

* **On the TV screen:** Hold **OK** on any tile to enter arrange mode. Press **OK** to pick a tile up and use the D-pad (**Left/Right** to move a tile, **Up/Down** to reorder rows), or put it down and press **Up** from the top row or **Down** from the bottom row to reach the bottom bar (**Up/Down** returns to the row). Press **Red** (or **Back** while held) to hide/show a tile or remove a channel, **Green** to move an app into or out of **More apps**, and **Yellow** or the bar's **Reset** and **Done** buttons to reset or finish.
* **Hiding a whole row:** In the web dashboard, each row under **Rows and tiles** has a **Shown** / **Hidden** switch beside **Row up** and **Row down**. A hidden row is left off Glasshouse Home whatever its tiles, and shows dimmed while arranging so it can still be moved. **Reset the layout** shows every row again.
* **More apps:** Apps that should not take up the Apps row can go into a folder instead of being hidden. While arranging, focus an app and choose **Into or out of More apps** in the bottom bar (or press the green button). The Apps row then ends with a **More apps** tile showing the first four banners; **OK** opens every app in it as a grid, and **Back** or **Home** closes the grid. The LG Home tile can go into the folder too. Hiding an app takes it out of the folder, and **Reset** empties the folder. In the web dashboard's Home tab, each app in the Apps row has a choice of **Shown**, **In More apps** or **Hidden**.
* **Row ordering (`Your order`, `Last opened` or `Most used`):** Each row can be set to stay in a fixed custom order (**Your order**), to move the most recently used app, input, or channel to the front (**Last opened**), or to put the most used first (**Most used**: each open counts once, however long the screen saver runs over it, and counts half as much three weeks on, so an old favourite gives way slowly), keeping **LG Home** pinned at the end. A row's Order on the TV, while arranging, goes between **Your order** and **Most used**. Like Last opened, Most used keeps a record (`/var/lib/tvweb/home-use.json`) only for the rows set to it, and forgets a row put back in its own order. The Channels row also offers **Last watched, then random**, set on the web dashboard: the channels watched last come first, and the rest follow in a random order that changes once a day. With no channel added, it fills the row from all channels but radio, up to 40.
* **Apps, Channels, Recommended & IPTV:** In the web dashboard, the Apps row groups apps under **Shown**, **More apps**, and a collapsed **Hidden** section; apps can be renamed inline, moved between those sections, or reordered within **Shown** and **More apps** by dragging a card's bottom-left grip or using its arrows. Inputs are configured on the [Inputs tab](inputs.md#your-inputs), and live TV channels are added by name or number under **Add channels** and removed when no longer needed.

In the TV app's Home section each row has one entry, in the rows' order, with
what it holds beside it: **7 of 9 shown**, **10 on Home**. While an entry is
chosen, the panel beside the list names the row's first tiles. **OK** opens
the row's own list: its tiles, its order, and the settings that change only
that row, such as **App count** and **Search** for Apps and **CEC addresses**
for Inputs. **Back** returns to the entry. **Animations** and **Row order and
reset** are lists of their own too.
The Apps preview shows **More apps** in place of the apps inside it; those
apps are labelled **In More apps** in its list. Hidden app, input and channel
rows are labelled **Hidden**.

=== "Arranging on the TV (hold OK)"

    ![Arranging on the TV: YouTube held in the Apps row, a hidden tile beside it, and the bar for hiding, More apps, resetting and finishing](../screenshots/auror-arrange.jpg)

=== "Web dashboard"

    ![Rows and tiles on the Home tab in the browser dashboard: each row with its Shown or Hidden switch, Row up and Row down, and + to open its tiles, with the Home Assistant row's entities edited on the Home Assistant tab](../screenshots/home-dashboard.png)

=== "TV app"

    ![The Home section of the TV app: inputs shown or hidden, channels removed with OK, and Add channels](../screenshots/home-tv-app.jpg)

## Home customisation

The Home tab's **Home customisation** section holds what applies to whichever Home is the TV's, grouped under headings. While Glasshouse Home is active, a bar switches between **Rows & tiles**, **Appearance & wallpaper**, **Behavior & startup** and **IPTV**:

### Starting layouts

AUROR's view has one layout of its own, so the Home tab does not offer Glasshouse's starting layouts.

![Home customisation on a C2, grouped under Starting up, Layout, Shown on Home, Live preview, Search and Animations](../screenshots/home-customisation.png)

* **Starting up** (above **Home customisation**, applying to whichever launcher is active): Open Home at power-on (all launchers), plus Let LG's Home open at power-on, Unresponsive remote control after a wake, and Hide LG's Home while the TV starts while any takeover launcher (Glasshouse Home, Minimal, Community, or Custom) is active.
* While Glasshouse Home is on:
    * **Starting up:** Open Home at power-on, Reopen Home after a wake, Hide LG's Home while the TV starts.
    * **Navigation:** Magic Remote pointer, wheel direction and sounds for pointer and button navigation.
    * **Shown on Home:** Clock and date, Last watched, App count, App labels, Pulse on the app in focus, Weather, Remote battery, Picture details, CEC addresses.
    * **Live preview:** Live preview, with Preview sound, Keep the preview on and Preview in the tile once it is on.
    * **Search.**
    * **Animations:** Fade in and out, Wallpaper drift, Wallpaper cross-fade, Smooth scrolling, Sliding panels.
* While LG's Home is: **Home screen layout** and **Hide home screen system apps** (with **Open Home at power-on** in **Starting up** above).

Each appears where the TV has it. A TV Glasshouse Home is not offered on, such as a webOS 8 TV, still has the Home tab for these; there it holds Open Home at power-on and whichever of LG's Home options the TV has. The TV app's Home section has the same rows.

### Rows & tiles

Which rows show, their order and their tiles are set with [Arranging](#arranging), on the TV or the dashboard.

#### Layout options

AUROR's clock and date sit in the top right corner, with the top bar's buttons to their left; switched off, the buttons keep the corner. AUROR's rows sit along the bottom already, so neither dashboard offers Glasshouse's **Rows along the bottom** or **Alternative View**.

#### App icons

With **Apps as cards** off, open **Home** → **Rows and tiles** → **Apps** in the web dashboard. Click an app’s icon and choose **Upload** or **Replace**. **Remove** brings back the original icon.

A square image works best. The dashboard fits the whole image into a 360 × 360 PNG. Each icon stays with its app through name changes. Wide cards keep their own artwork. The two share the storage limit in `home-icons` on the TV. Keep a separate copy of the images when backing up settings.

#### Card icons

![Glasshouse Home with a custom Cinema card alongside apps using their own icons](../screenshots/home-app-cards.jpg)

With **Apps as cards** on, each card can show a wide logo of your own. Glasshouse comes with none: you add the ones you want.

* **Adding one:** under **Rows and tiles** → **Apps**, each app shows its card in place of its icon; clicking it opens a dialog with the card as Home draws it, the sizes below, **Upload** (or **Replace**) and **Remove**. A PNG, JPEG, WebP or SVG image, picked or dropped on the card, is drawn whole on a clear 640 × 360 PNG, the card's shape, before it is sent, and saved under the app's title as below, or the name chosen for it, replacing one of that name. **Remove** deletes the one the app shows. Home updates within a few seconds. The icons can take up to 64 MB together; a pack of a thousand takes about 16.
* **Where:** PNG files in `/var/lib/tvweb/home-icons` on the TV. They can also be copied there over SSH (for example `scp youtube.png root@<tv>:/var/lib/tvweb/home-icons/`), and Home shows those the next time it opens.
* **Size:** 16:9, at most 1280 × 720 and 1 MB. 640 × 360 suits the card; another shape is scaled to fit inside it without cropping.
* **Look:** Uploaded artwork sits on black, so a light or full-colour logo on a transparent background works best. A logo with its own background fills the card. Without artwork, the app’s own icon sits on a blue-grey gradient.
* **Name:** lower case letters, digits and underscores only, at most 80 characters, then `.png`. Other files in the folder are ignored.

Each app takes the file named for its title, as renamed on the dashboard or its own: spaces and punctuation become underscores, `&` becomes `and` and `+` becomes `plus`, so "YouTube Music" takes `youtube_music.png` and "Disney+" takes `disney_plus.png`. Failing that, it takes one named for a part of its app id that is also a word of its title ("MBC Shahid", `net.mbc.shahid-lgapp`, takes `shahid.png`), then for the title's first word of four letters or more ("Spotify - Music and Podcasts" takes `spotify.png`). In an app's card icon dialog, **Or use an icon already on the TV** picks any of the files by name instead, and **Match by name** goes back to matching by title.

### Appearance & wallpaper

Colours and the [background](#background) are set here too.

#### Animations

Each kind of motion has its own switch:

* **Fade in and out (off by default):** Fades Glasshouse Home out before an app, input, channel, or recent app opens, and back in when returning. **Notifications** and **Search** open over Home without fading. Switching the TV off and on does not fade: Home is back as it was left.
* **Wallpaper drift (on by default):** The picture shifts sideways by one display pixel every 3.75 seconds without zooming, to reduce image retention on OLED panels.
* **Wallpaper cross-fade (on by default):** Cross-fades smoothly from one part of the day's background to the next.
* **Smooth scrolling (on by default):** Rows glide to the focused tile. Turning the wheel up or down changes direction mid-glide. The fade at the top returns when the wheel stops. Turn this off to move straight to the focused tile.
* **Sliding panels (on by default):** Slides Recent apps, Search, and More apps smoothly in and out.
* **Snow (off by default):** Snowflakes drift down over Home, each at its own size, speed and sway: **In December** only, **When it snows**, or **Always**. **When it snows** follows the weather Glasshouse Home shows, from Home Assistant's weather entity or the internet (see **Weather**): the flakes start when its condition becomes snowy, or snow and rain, and stop when it changes, so the weather must be on. **Snow settles on the tiles** (on by default, shown once Snow is on): while it snows on Home, a little snow builds up on the app icons and the tops of the tiles in four steps over about five minutes, unevenly from tile to tile and never over their names, also while the screen saver is over Home, and melts a step a minute once it stops falling. Leaving Home for an app, an input or a channel, or switching Snow or its settling off, clears it. Once the snow lies two steps deep and the weather on Home is −5° or colder, icicles grow under the app icons, short of their names. The flakes are taken off the page under the screen saver and while Home is hidden, and hidden while a channel, the guide, Search, a folder or Recent apps is open.

### Behavior & startup

#### Open Home at power-on

Opens the Home screen when the TV is switched on, rather than staying on the last input. LG calls this Home Auto Launch (`general.homeAutoLaunch`). While Glasshouse Home is on, the Home it opens is Glasshouse Home (see [Switching it on and off](launchers.md#switching-it-on-and-off)).

With Quick Start+ off, every power-on is a full start, and LG's Home would come up first and stay for about 25 seconds before Glasshouse Home could take its place. So while Glasshouse Home is on, Glasshouse switches LG's own setting off and keeps your choice itself: the TV starts on its last input, and Glasshouse Home opens over it once it is ready, 25 to 40 seconds after power-on. LG's Home settings then show Home Auto Launch as **Recent Input**. Use this switch to change it. Once it has been switched off here, it stays off, even on TVs such as the CX that turn LG's own setting back on at every start. Until then, a change made in LG's menu is taken as your choice and set back at the next start. Your setting is put back in LG's menu when Glasshouse Home is switched off.

For Glasshouse Home as soon as the TV is switched on, turn on Quick Start+ in LG's settings. Most power-ons are then a wake from standby, with Glasshouse Home already loaded, and it opens straight away. Some TVs still make a full start now and then, such as a C4, which powers off fully 4 hours after its last start.

On webOS 5 and 6, Glasshouse Home runs beside LG's Home, and after some wakes from Quick Start+ the TV puts LG's Home in front by itself rather than its last input. Glasshouse Home is then opened over it, with LG's Home showing for about two seconds.

#### Let LG's Home open at power-on

Shown only while Quick Start+ is off, the only time it changes anything. Off by default: Glasshouse stops LG's Home opening when the TV is switched on (see above), and the TV starts on its last input. With an HDMI input as the last input, the TV can switch on the device on it over HDMI-CEC at every power-on. On, Glasshouse leaves LG's Open Home at power-on as you have it, as it does with Quick Start+ on: LG's Home opens first, and Glasshouse Home takes its place once it is ready, about 25 seconds after power-on. Changes made in LG's own settings are kept while this is on.

While Glasshouse Home is on with this set, a TV switched on with Wake-on-LAN, from Home Assistant say, opens Home as the remote's power button does. LG's software otherwise starts the last input under it, and a console or set-top box on that input can wake with the TV over HDMI-CEC. This applies from the TV's next start.

#### Start on Glasshouse Home (experimental)

Off by default, and offered on webOS 4 to 10 while Glasshouse Home is on. On, the TV starts on Glasshouse Home, or on the launcher chosen in its place, rather than on the last input it was on.

Without it, the TV starts on its last input, and **Open Home at power-on** can only switch to Glasshouse Home once Glasshouse has started, 25 to 35 seconds in. Until then the last input, LG's Home, or a black screen is on screen. With it, Glasshouse Home is one of the TV's inputs and the one the TV starts on, so the TV opens it itself, about 20 seconds after a cold start. The Glasshouse logo shows on black until Glasshouse Home is ready, 35 to 45 seconds after power-on. A wake from Quick Start+ opens it straight away.

Glasshouse makes it the TV's last input again each time the TV is switched off, whatever was on screen. A device on an HDMI input is then no longer switched on with the TV over HDMI-CEC.

LG's own input list (Home Hub on webOS 9) shows it as an input, named after the launcher it opens: Glasshouse Home, or the launcher chosen in its place. Choosing it there opens that launcher. Glasshouse's own lists of inputs and apps leave it out.

Switching it off, or switching Glasshouse Home off, takes the input away and makes the last input the TV used before it the one it starts on again. So does a Glasshouse server that stops or fails to start: the watchdog takes the input away, so the TV starts on its last input as before. Tried on an OLED65B8SLC (webOS 4.4.3) and an OLED42C24LA (webOS 9.2.2).

#### Navigation

![Magic Remote pointer, wheel direction and sound controls](../screenshots/home-wheel-direction.png)

* **Magic Remote pointer:** On by default. Switched off, the remote's pointer is hidden on Glasshouse Home and moving the remote no longer moves the focus, so use the arrow keys or wheel to move and OK to open the highlighted tile. Apps, inputs and LG's menus keep the pointer.
* **Magic Remote wheel:** Glasshouse Home moves along a row or between rows. Glasshouse Minimal switches between Apps and Inputs with **Left and right**, or moves through the list with **Up and down**. Glasshouse Bar always moves along its single row. Prism 3D 1.1.2 moves between tiles or between its Apps, Inputs and Home Assistant rows. Other installed launchers can use the same preference through the launcher API. External pages handle the wheel themselves.
* **Sound when moving with the pointer:** The same choices for focus moved by the Magic Remote's pointer or wheel, and for a click. It is unavailable while Magic Remote pointer is off, and not shown with no Magic Remote paired. Until Home's settings are first saved after updating, it takes the buttons' sound; **Your own** is the file uploaded above.
* **Sound when moving with the buttons:** Off by default. A sound plays through the TV each time an arrow key moves focus to another tile, and each time OK or Back is pressed (once, however long it is held), or Left or Right opens or closes the channel list while playing, in Home's rows, the TV guide and the channel list while playing: **Click** or **Rollover**, from Kenney's UI Audio (CC0), at half their recorded volume, or **Your own**. The play button beside the choice plays it in the browser. With **Your own** chosen, **Upload a sound** takes an OGG, WAV or MP3 file of up to 512 KB, played as it is, and **Remove** deletes it; Home uses a new one within a few seconds. It is kept on the TV as `/var/lib/tvweb/home-sounds/nav.ogg` (or `nav.wav`, `nav.mp3`), so it can also be copied there over SSH.

#### Badges and labels

Individual toggles in the **Shown on Home** section control informative badges across the interface:

* **Last watched:** Displays the most recently active source in the top strip and highlights its tile. Behind an AV receiver, Last watched names the specific active downstream device (e.g. the console rather than the receiver) whenever recorded by the TV; if unrecorded, all connected devices on the port are named. The top strip stays empty until the saved layout loads. Switching it off leaves the clock in place.
* **App count:** Displays the count of visible vs total apps (e.g. *"4 of 18 shown"*) next to the Apps row header. (Hidden in Alternative View).
* **App labels:** Shows names below icons on Glasshouse Home and the highlighted app’s name above Glasshouse Bar. When using Glasshouse Bar, find **App labels** beside **Clock**. Input names stay visible. Individual apps can also be renamed inline under **Rows and tiles** → **Apps** on the web dashboard, applying across Glasshouse Home, Glasshouse Minimal, and Glasshouse Bar (clearing a custom name restores the TV's own title).
* **Apps as cards:** Not offered: AUROR's apps are banners already, so the Home tab hides this switch and **Card transparency**.
* **Pulse on the app in focus:** Off by default. The ring around the app in focus breathes, with a soft glow around it, as a card or a square tile. Both the ring and the glow take the accent of Home's colours. The frame of the channel in focus in the TV guide and in the player's channel list breathes too.
* **Picture details:** Displays the active picture preset, OLED light / backlight level, and signal format in the top-right corner.
* **CEC addresses:** Displays physical HDMI-CEC port addresses (such as `1.0.0.0` or `2.1.0.0`) on each input tile.

#### Weather badge

The weather badge displays the current temperature and an icon level with the clock, with the place and condition on the date line below. The **Weather** setting on the dashboard chooses where it comes from:

* **From Home Assistant (default):** Displays whatever was last written to the `text.lg_tv_weather` entity, a JSON string such as `{"condition":"partlycloudy","temp":14.2,"city":"Paris"}` ([entities](../HOME-ASSISTANT-ENTITIES.md)). The `city` field is optional, and the temperature is shown in the unit sent. An automation keeps this current ([example automation](../HOME-ASSISTANT.md#6-the-weather-on-glasshouse-home)).
* **From the internet:** Weather from [Open-Meteo](https://open-meteo.com/) for a location searched by name on the dashboard. The TV queries Open-Meteo every 30 minutes while the screen is on (sending only coordinates, never polling while the TV is off). Temperatures are in °C, or °F for US locations. *Weather data by Open-Meteo.com* appears in the bottom corner while shown.
* **Off:** Disables the badge completely.

The badge appears once data is received, is kept when the TV restarts, and is hidden once 3 hours pass without an update (or when an empty value is sent from Home Assistant).

#### Home Assistant: values at a glance

Up to four lines of your own after the weather unless [another order](#order-beside-the-clock) is chosen, or before the clock in the Alternative View, each an icon, a name and a value: *Bin 1 · collected on Wednesday*, *PostNord · arrives tomorrow*, *Viscaria · 14.58 SEK*. For Home Assistant users. The setting chooses where they come from, and offers only what is set up: **Entities you pick** needs the [Home Assistant API](../HOME-ASSISTANT.md#reading-home-assistant-entities) on the Home Assistant tab, and **Sent by an automation** needs MQTT. With neither, the setting is not shown.

* **Entities you pick (default):** each line reads a Home Assistant entity, every 30 seconds while Home is on screen. **Add a line** uses the Home Assistant entity picker (search by name, entity ID, unit or area, filter by entity type such as `Sensors` or `Weather` or by Home Assistant area, with entities grouped by area, unavailable ones marked and listed last, and more results loaded on scroll), up to four, picked one after another in its dialog until **Done** or all four are used, and says what it added, or why it could not. Each line can be moved or removed, and **Customise** gives it, all optional:
  * **Name:** shown in place of the entity's own name.
  * **Attribute:** one of its attributes in place of its state, such as `next_date` for a bin collection whose state is text.
  * **Text before:** a few words put in front of the value, such as *collected* or *arrives*, so a date reads *collected tomorrow*.

  Under each line, **Shows as** gives how it reads beside the clock.

  A date shows as today, tomorrow, a weekday within the week, or a day and month after that, in the page's language. A number shows with its own decimals, two at most, and its unit. Anything else shows as Home Assistant has it. The icon is the entity's own, or one for what it measures, drawn as a bin, mail, chart, car, bolt, battery, calendar, thermometer, house, parcel or flag, and a dot for any other.

  Some examples, with entity names as the integrations usually make them:

  | Entity | Attribute | Name | Text before | Shows |
  |---|---|---|---|---|
  | `sensor.bin_collection` (a bin's next collection) | `next_date` | Bin 1 | collected | *Bin 1 · collected on Wednesday* |
  | `sensor.postnord_delivery_12345` (PostNord) | `next_delivery` | PostNord | arrives | *PostNord · arrives tomorrow* |
  | `sensor.yahoofinance_visc_st` (Yahoo Finance) | | Viscaria | | *Viscaria · 14.58 SEK* |
  | `sensor.outdoor_temperature` | | Outside | | *Outside · 3.4 °C* |

  To find an attribute, open the entity in Home Assistant's **Developer tools → States**: its attributes are listed beside its state. An attribute shows without the entity's unit, which belongs to its state.
* **Sent by an automation:** whatever was last written to the `text.lg_tv_home_info` entity, a JSON list such as `[{"icon":"trash-can","label":"Bin 1","value":"in 4 days"}]` ([entities](../HOME-ASSISTANT-ENTITIES.md)), kept across a restart until the next one. An empty value or `[]` takes them away ([example automation](../HOME-ASSISTANT.md#7-your-own-lines-on-glasshouse-home)).
* **Off.**

Icons are [Material Design Icons](https://pictogrammers.com/library/mdi/) names, with or without `mdi:`. Glasshouse Home draws its own outline for names starting with trash, delete, recycle, mail, email, post, chart, trending, finance, cash, car, flash, lightning, power, battery, calendar, thermometer, home, package and truck, and a dot for any other.

#### Home Assistant: board

Beside the lines, a board of up to twenty lines that Home Assistant sends, shown four at a time, turning to the next four every 8 seconds, with a page count by its title. It keeps one width as the pages turn, that of its longest line, and a line too long for it slides to show its end and back. For Home Assistant users, and offered only with MQTT set up, as Home Assistant sends the board over it. The setting chooses whether it shows:

* **Sent by an automation:** whatever was last written to the `text.lg_tv_home_board` entity, `{"title":"Football today","minutes":10,"lines":[{"label":"Arsenal 2–1 Chelsea","value":"67'"}]}`. It is not kept across a restart, and with `minutes` it goes that long after the last push. An empty value takes it away at once. Glasshouse fetches nothing for it: the matches, or anything else, come from an integration of the owner's choice, such as a sports one, through an automation that writes the entity. [Home Assistant](../HOME-ASSISTANT.md#9-a-board-on-glasshouse-home) has an example.

  **Shown** puts the board **Beside the lines** (default) or **Running along the bottom**: there its lines open every run of the strip the news uses, with the next headlines after them, so a changed line comes round within a run. The strip shows even with the news off.
* **Off (default).**

#### Order beside the clock

AUROR's view places the weather, the values at a glance and the board its own way, so **Order beside the clock** is not offered.

#### News strip

Along the bottom, below the rows: the headlines of up to three news feeds, each after its source, on one line, eight headlines a run and the next eight the run after. The **News strip** setting turns it on. **Add a feed** takes a feed's address (RSS 2.0, RSS 1.0 or Atom, such as `https://www.svt.se/rss.xml`), up to three, and each feed's card then says whether it was read and how many headlines it gave, or why not: it could not be read, it is not a feed, or it is over 2 MB, which stops its download there. Feeds can be moved or removed, and **Customise** gives one a name to show in place of its own. The feeds take turns, up to fifteen headlines from each. Each feed is read every 10 minutes at most while the strip is on screen, and new headlines join at the end of a run, so none is cut off. The [News screen saver](screen-savers.md#news) reads the same feeds. **Headlines** shows them **One at a time** (default), each for a few seconds and fading to the next, or **Running** right to left. **Speed** is **Slow** (default) or **Normal**: 8 or 6 seconds a headline, or 60 or 100 pixels a second. Both apply to the board's matches when they are in the strip, and to the News screen saver. Running is less smooth on TVs whose browser cannot draw every frame, such as a C6.

#### Remote battery

The Magic Remote's battery, as a remote outline and a percentage after the date, in orange once it is down to 20%. It is the level the remote last reported, the same one the dashboard's Remote section shows. A remote that reports only High, Medium or Low (such as an MR19) shows that word instead, in orange at Low. The **Remote battery** setting chooses when it appears:

* **When low (default):** only once the battery is down to 20%, or at Low.
* **Always:** at any level, once the remote has reported one.
* **Off:** never.

The setting is not offered with no remote paired, or once the remote's battery has turned out not to be readable.

#### Live preview

When enabled, resting on an input or a TV channel for a moment shows it live on the right of AUROR's Top Shelf, whose title says what it is. Off by default. It has the one size there, so **Preview size** is not offered.

* **Picture details plate:** With [Picture details](#badges-and-labels) also enabled, the plate moves beside the preview window, level with its foot, and describes what it shows: incoming HDMI resolution, refresh rate, HDR, chroma, picture preset, and backlight/OLED light levels. Changing Picture details updates the plate during a preview without restarting video playback.
* **AV receiver handling:** Devices connected behind an AV receiver share its HDMI input, so each shows what that input shows. Moving to another input takes the TV's HDMI receiver off the active input without sending CEC commands.
* **Tuner channels:** Previewing a channel does not make it the TV's last-watched channel, except on webOS 4, whose browser plays channels only the way that does. An input with no incoming signal or a channel off-air displays a status notice; on webOS 4, which reports no signal for a channel, a channel that plays stays up.
* **Screen saver:** The preview pauses while the screen saver runs over Home, and resumes when dismissed. Pressing **OK** releases the preview while the input or channel opens full screen.
* **Preview size:** Small (356×200, the default), Medium (512×288) or Large (640×360) on the 1920×1080 view, in both the standard and Alternative views. Medium and Large keep the small preview's top right corner and grow down and left. Under them go the name of what they show, on the left, in place of Last watched, and the picture details, on the right; the rows start lower to make room. Not offered with Preview in the tile, where the tile sets the size. On the TV app, **OK** steps through the sizes.
* **Additional options (webOS 5+):**
    * **Preview sound (off by default):** Plays the sound of the input or channel in the preview. Off, the preview is silent. Switching it from a dashboard changes a preview already playing. Opening a channel full screen always has sound.
    * **Preview in the tile:** Renders the preview inside the hovered tile itself, under the tile's name, rather than beside the clock.
    * **Keep the preview on:** Runs the preview whenever Glasshouse Home is on screen, showing the last-watched HDMI input or TV channel until another is focused. Not with a [video background](#video), which it would keep from playing.
    *(These options are not offered on webOS 4, where background video playback in tiles is unsupported and preview sound was not tried.)*

#### Hiding apps from Recents

**Recent apps**, under the rows on the Home tab, lists the apps with a **Shown** or **Hidden** switch each. A hidden app never appears in the app switcher, and Glasshouse no longer serves its last screen, including one saved before it was hidden. Its tile stays on the Apps row; hiding a tile is the Apps row's own choice. This doesn't stop webOS taking its snapshots or change LG's own Recents.

The list is kept as `excludedRecents` in `/var/lib/tvweb/home.json`, a list of app IDs, and `POST /api/home/layout` takes it too, for example `{"excludedRecents":["private.app.id"]}`.
### LG's Home

For LG's own Home screen, whichever launcher is chosen.

#### Hide home screen system apps

![Hide home screen system apps switched on, with each built-in LG app as a tile marked hidden or shown](../screenshots/apps-system-apps.png)

Hides built-in LG apps that can't be uninstalled, such as Gallery, Music, Sports, Alexa and the User Guide, from the Home screen ribbon. Each app is a tile, dimmed and marked **Hidden** while hidden; choosing one hides or shows it. The apps themselves stay on the TV, and switching the feature off brings every one back. The Web Browser is not offered: hidden, it no longer opens, and saved web pages and links from other apps open in it. A TV that had it hidden shows it again.

On webOS 7, 9, 10, and 11, hidden apps come back hidden at each cold boot without restarting the app manager. On webOS 3 to 6 the app manager is restarted to read them, when a tile is hidden and at each cold boot, which can blank the screen for a moment before the active input returns, and the section says so.

On webOS 2, the TV's own delete hides the app, as LG's Home does for apps that can be deleted there, so only those can be hidden: the preinstalled store apps such as Netflix, Amazon and BBC iPlayer, and not LG's built-in apps. It needs no restart, stays at every boot, and is offered without turning on the experimental feature. An app shown again comes back after the TV next restarts, or straight away with the experimental feature on, which restarts the app manager. Showing all brings back only the apps Glasshouse hid: apps deleted with LG's own menu stay deleted.

It is for LG's Home, and is not offered while Glasshouse Home is on, which hides apps itself from [Arranging](#arranging) or the Apps row. Switching Glasshouse Home on switches it off, and the apps it was hiding stay hidden in Glasshouse Home, apart from any in More apps. Switching back to LG's Home, they show there again until it is switched on again.

It is experimental, and off until it is turned on under **Server** → **Advanced** → **Experimental features**; see [Experimental features](../experimental.md) for why. It is not offered on a Homebrew Channel install.

#### Home screen layout

![Home screen layout on webOS 9, with HDMI 1 and HDMI 2 on Home, the banner, Quick Cards and recent input hidden, and the app tiles shown](../screenshots/apps-home-layout.png)

Switches parts of LG's Home screen off, for a Home screen with only the apps and inputs on it:

* **Banner**: the large picture at the top, with LG's adverts or, with them off, its own message and a Go to Apps button. The profile, notifications, settings and search buttons beside it go with it; Settings and search stay on the remote's own buttons.
* **Quick Cards**: the coloured buttons for LG's offers, Sports, Gaming, Music and others.
* **App tiles**: the row of apps and inputs.
* **Recent Input and Device Functions**: the last input used, and cards for editing the app list, the TV guide, the user guide and Home Hub.

At least one part stays. A change takes a few seconds, while the Home screen starts again, and lasts through restarts and power cuts. It is shown while LG's Home is the TV's Home, and left out while Glasshouse Home is on; the layout set here is kept, and is what LG's Home shows when opened from Glasshouse Home or once Glasshouse Home is switched off. The rows further down, such as Live TV and LG Channels, come from LG's servers and stay.

**Inputs on Home** shows each HDMI input as a tile, dimmed while it is not on Home; choosing one adds or removes the Home screen's tile for it, named as the TV names the input. The input tiles go before the apps, in HDMI order; adding one moves any input tiles moved elsewhere back to the front, and starts the Home screen again to show it. It is LG's own tile for the input, so it can be moved or removed on the TV like any other.

On webOS 9, highlighting an input tile shows its HDMI port and the CEC device
names, including devices behind a receiver, or the TV's own name for the input
where no device gives one. Long names scroll in LG's title area. Titles are
read again when the Home screen opens and shortly after the TV switches on,
never while it is in standby. Only input tiles added by Glasshouse are updated;
a failed discovery keeps the last good title.

**Put back LG's Home screen** shows every part again and takes off the input tiles added here; ones added on the TV stay. The TV app has the same switches.

It is offered on webOS 9 (LG's webOS 24), where it has been tried on a C2, and as an [experimental feature](../experimental.md#home-screen-layout-on-webos-10) on webOS 10 (LG's webOS 25), where it has been tried on a C2 with webOS 10.3.1. webOS 3 and 4 have a much plainer Home screen, so they do not have it. A webOS 8 TV may have the same home app as webOS 9, and webOS 11 a layout of its own; neither is offered it until one has been tried.

On webOS 10 the section has a switch at the top, with its warning, and nothing in it changes until that is on. The parts that can be switched off there are the **Side buttons** (profile, notifications, settings and search), the **Quick Cards**, the **Recommended shelf** and the **Banner text**, the line inviting a new experience with webOS and its **Go to Apps** button. The banner stays, and **Banner picture** chooses what it shows: LG's picture, plain black, or your own. Your own is uploaded from the browser and cropped for each shape the banner can take, so it fills the banner whichever parts are shown; the banner grows into the space hidden rows leave, and with the side buttons hidden it reaches the screen's edges and top. It stops above the apps row, which LG draws on black.

### IPTV

Playlists, channels, guide and settings are on the [IPTV tab](iptv.md).

