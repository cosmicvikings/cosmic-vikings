# Cosmic Vikings website

Static website for Cosmic Vikings: Cosmic Kitchen, Sips 'N' Taps, Caf-De-Caf and The Lounge by Cosmic.
Plain HTML, CSS and JavaScript. No server, no database, no build step needed to run it. Hosted on GitHub Pages.

## Pages
| File | Page |
|---|---|
| index.html | Cosmic Vikings home, links to all four venues |
| cosmic-kitchen.html | Cosmic Kitchen (restaurant) |
| sips-n-taps.html | Sips 'N' Taps (sports bar) |
| caf-de-caf.html | Caf-De-Caf (café and deli) |
| the-lounge.html | The Lounge by Cosmic (shisha lounge) |

## Go live: edit one file
Open `js/config.js` and fill in:

1. `whatsapp`: booking WhatsApp number, digits only with country code, e.g. `971501234567`
2. `email`: inbox that receives booking requests
3. `web3formsKey`: free key from https://web3forms.com (enter the inbox email, the key arrives by mail). With it, email bookings land straight in the inbox. Without it, the guest's own mail app opens instead.
4. `instagram`: handle without @ (optional)
5. `venueWhatsapp`: optional separate number per venue

Commit the change. The site updates on GitHub Pages within a minute or two.

## How booking works
Every page has a "Book a table" form (venue, date, time, guests, name, mobile, optional email and notes).
- **Send on WhatsApp** opens a chat with the venue number, booking already written. The guest presses send.
- **Send by email** posts the booking to the inbox through Web3Forms, or opens the guest's mail app if no key is set.
- A floating WhatsApp button on every page opens a chat with the venue.
- Link straight to the form with `#book`, e.g. `https://yourdomain.com/sips-n-taps.html#book`.

## Custom domain
GitHub repo > Settings > Pages > Custom domain. Enter the domain, then add the DNS records GitHub shows at your domain provider. Tick "Enforce HTTPS" once it's available.

## Still to replace before launch
- Menus, prices and venue descriptions are samples (marked on each page)
- Opening hours are TBC (Cosmic Kitchen hours taken from Marriott's listing, confirm them)
- Photos: none yet
- Cosmic Vikings group logo: the home page uses a text wordmark

## Folder structure
```
index.html              Home page (all venues)
cosmic-kitchen.html     Venue pages: text, menu and hours live inside each file
sips-n-taps.html
caf-de-caf.html
the-lounge.html
js/config.js            Settings: WhatsApp, email, form key, Instagram  <- edit this to go live
js/site.js              Booking form and star animation (no need to touch)
css/site.css            All styling and venue colours
assets/logos/           Venue logos (PNG, transparent)
assets/patterns/        Background patterns per venue (SVG)
assets/favicon.svg      Browser tab icon
```

## Editing content
Each page is plain HTML. To change a menu item, price, hours or description, open that venue's `.html` file, edit the text, commit. No build tools, no frameworks, nothing to install.
To swap a logo, replace the file in `assets/logos/` keeping the same file name.
