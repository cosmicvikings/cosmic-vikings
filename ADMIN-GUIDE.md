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
Edits live in `/var/www/cosmicvikings/content/site.js` and `/var/www/cosmicvikings/uploads/`, outside Git, so a normal
site update never overwrites them. After adding new text or photos to a page's HTML, run `py tools/tag-editable.py`
once so staff can edit them.
