# Cosmic Vikings website

**Kiran: start with [GO-LIVE.md](GO-LIVE.md). It walks through WhatsApp, email, the booking forms and connecting your domain, step by step.**

Static website for Cosmic Vikings: Cosmic Kitchen, Sips 'N' Taps, Caf-De-Caf and The Lounge by Cosmic,
at Courtyard by Marriott World Trade Centre and Courtyard by Marriott Al Barsha, Dubai.
Plain HTML, CSS and JavaScript. No server, no database, nothing to install. Hosted on GitHub Pages.

## Pages
| File | Page |
|---|---|
| index.html | Home: all venues, both locations |
| cosmic-kitchen.html | Cosmic Kitchen (WTC and Al Barsha) |
| sips-n-taps.html | Sips 'N' Taps (WTC) |
| caf-de-caf.html | Caf-De-Caf (WTC and Al Barsha) |
| the-lounge.html | The Lounge by Cosmic (WTC) |
| enquire.html | Events and private bookings enquiry form |
| feedback.html | Guest feedback form |

## Go live: edit one file
Open `js/config.js` and fill in:
1. `whatsapp`: main WhatsApp number, digits only with country code, e.g. `971501234567`
2. `email`: the inbox that should receive bookings, enquiries and feedback
3. Email delivery, pick one:
   - `web3formsKey`: free key from https://web3forms.com (enter the inbox, the key arrives by mail), or
   - `formEndpoint`: URL of any service or server that accepts a JSON POST (Formspree, a Zapier or Make webhook, a CRM, your own API)
4. Optional `venueWhatsapp`: a separate WhatsApp number per outlet or venue

Commit. The site updates within a minute or two. Nothing else needs touching.

## How the forms work
Three forms, all sent the same way:
- **Book a table** (pop-up on every page): outlet, date, time, guests, name, mobile, email, notes
- **Events and private bookings** (enquire.html): occasion (corporate, birthday, private party, match screening, engagement, other), outlet, date, time, guests, budget, name, company, mobile, email, details
- **Feedback** (feedback.html): outlet, visit date, star ratings (overall, food and drinks, service, atmosphere), comments, optional contact and call-back request

Each form can be sent two ways:
- **Email**: goes straight to the inbox via `formEndpoint` or Web3Forms. If neither is set, the guest's mail app opens with everything filled in.
- **WhatsApp**: opens a chat with the outlet's number, message already written. The guest presses send.

Every submission includes the outlet, so one inbox can serve all venues.
Spam protection: a hidden honeypot field. Guests can be linked straight to a venue: `enquire.html#sips-n-taps`, `feedback.html#cosmic-kitchen`, any page with `#book`.

## Menus
Menus are QR codes drawn live on each page (so they always point at the current web address):
- Cosmic Kitchen: food and drinks menus, PDFs in `menus/` (replace the files to update)
- Sips 'N' Taps: the eMenu (food and drinks)
- The Lounge: the eMenu bar menu
Menu links are set in the venue HTML files (`data-qr` and the button link next to it).

## Custom domain (DNS)
Done by whoever controls the domain. Order matters:
1. GitHub: repo Settings > Pages > Custom domain. Enter the domain (e.g. `cosmicvikings.com`) and Save.
   Recommended first: verify the domain under your GitHub account settings > Pages, so nobody else can claim it.
2. At the domain provider, add:
   - Apex domain, four A records: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - Optional AAAA records: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
   - `www`: CNAME to `cosmicvikings.github.io` (account name only, no repo name)
3. Back in Pages settings, tick "Enforce HTTPS" once it becomes available (can take up to 24 hours).
Source: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site

## Folder structure
```
*.html                  Pages (text, hours and links live inside each file)
js/config.js            Settings: WhatsApp, email, form delivery  <- edit this to go live
js/site.js              Forms, star sky, galleries, QR codes (no need to touch)
js/qrcode.js            QR code library (MIT licence, Kazuhiko Arase)
css/site.css            All styling; venue colours in the "venue themes" block
photos/                 Venue photos (WebP)
media/                  Caf-De-Caf video and poster
menus/                  Cosmic Kitchen menu PDFs
assets/logos/           Venue logos
assets/patterns/        Background patterns per venue
assets/cursor/          Star mouse cursor
```

## Editing content
Each page is plain HTML. To change hours, text or a photo, edit that page and commit.
To swap a photo, replace the file in `photos/` keeping the same name.

## Still open
- Caf-De-Caf opening hours (shown as TBC)
- Caf-De-Caf menu (no menu section until one exists) and Instagram
- Cosmic Vikings group logo (home page uses a text wordmark)
