# Cosmic Vikings site editor: staff guide

Address: **https://cosmicvikings.com/admin/** (bookmark it; it is not shown anywhere on the website).

## Change words
1. Sign in with your name and password.
2. Pick the page at the top (Home, Cosmic Kitchen, and so on).
3. Click any text in the preview on the right, or open a section on the left.
4. Type the new words. The preview changes as you type.
5. Press **Publish**. The website updates straight away.

Nothing is live until you press Publish. **Discard changes** throws away everything since the last Publish.
"Put back original" on any item restores the wording the page was built with.

## Change a photo
Open the photo's item, press **Upload a new photo** (straight from your phone or computer; big photos are shrunk
automatically), or **Pick from library** to reuse one. Fill in the short description (it is read aloud to blind visitors
and helps Google). Then press Publish. Use a photo with a similar shape (wide or tall) to the one it replaces.

## Made a mistake?
**History** lists every Publish. Press Restore on an earlier one and the site goes back to exactly that.
Restoring is itself saved, so nothing is ever lost.

## Website status ("Under construction")
Press **Website status** (top bar), tick **Show "under construction" to visitors**, edit the title and message if you like,
and press **Save**. Every page then shows a branded notice with the WhatsApp and email buttons, and the chat is hidden.
The button in the top bar turns pink while it is on. Untick it and Save to open the website again.
Staff can still edit and preview here as usual. To look at the real website while the notice is on, add `?cvstaff` to the
address (for example `https://cosmicvikings.com/?cvstaff`); that works in the current browser tab only.
Note: this is a visitor notice, not a lock. Search engines may still read the pages underneath.

## Chat assistant ("Chat with us")
Press **Chat settings** (top bar), tick **Show the chat on the website** and press **Save**. That is all: no key, no outside service.
The green WhatsApp corner button becomes "Chat with us". Untick it to go back to the WhatsApp button at any time.

What visitors get: instant answers about opening hours, where the outlets are, menus, booking and events, with buttons
to open the booking form, the menus, the event enquiry, WhatsApp or email. When a question is not covered (prices,
parking, offers, tonight's match) it says so and hands the visitor to your team on WhatsApp or email instead of guessing.
Under **Chat button look** pick the icon (chat, sparkle, help desk, question) and the button and icon colours; the preview
updates as you choose and "Back to default" restores the cream button with the pink icon.
You can change the assistant's name, its first message and the suggested questions in the same screen.

The built-in answers use the facts printed on the website pages. If opening hours, addresses or menus change, tell your
developer so the assistant's facts (top of `js/chat.js`) are updated together with the pages.

Optional: **connect an AI service (Langflow)** under "Optional" in the same screen. Questions then go to your AI first
and the built-in answers take over whenever it is unavailable. The key is stored on the server only and never shown again.
Its address must be reachable from the internet without a sign-in page in front of it.

## Good to know
- If two people edit at once, the second Publish keeps both people's changes.
- Page titles shown in Google, the booking form wording, opening hours inside the Google listing, phone and email
  settings are not edited here (ask your developer).
- Sign out when you finish on a shared computer.

## For whoever manages the server
Install or update: `sudo bash admin-setup.sh` (see `server/admin-setup.sh`).
Add a person: `sudo -u www-data python3 /opt/cosmicvikings-admin/admin.py adduser NAME --data /var/lib/cosmicvikings-admin`
Change a password: same command with `passwd`. Remove a person: `deluser`. List: `users`.
Activity log (who published what, failed sign-ins): `/var/lib/cosmicvikings-admin/activity.log`.
Chat settings and the key live in `/var/lib/cosmicvikings-admin/` (`settings.json`, `langflow.key`, private).
Edits live in `/var/www/cosmicvikings/content/site.js` and `/var/www/cosmicvikings/uploads/`, outside Git, so a normal
site update never overwrites them. After adding new text or photos to a page's HTML, run `py tools/tag-editable.py`
once so staff can edit them.
