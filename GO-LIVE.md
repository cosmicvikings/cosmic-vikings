# Cosmic Vikings website: go-live steps for Kiran

The site is already online at https://cosmicvikings.github.io/cosmic-vikings/

It has no server and no database. Everything runs from this GitHub repo, so "the backend" is two things: one settings file (`js/config.js`) and the DNS records at the company that sold you the domain.

Work through the steps in order. Steps 1 and 2 take about 10 minutes. Step 3 takes 15 minutes of clicking plus up to 24 hours of waiting for DNS.

---

## How to edit a file in this repo (you'll do this a few times)

1. Sign in to GitHub as **cosmicvikings** and open the repo.
2. Click the file, for example `js/config.js`.
3. Click the pencil icon (top right of the file).
4. Make the change, click **Commit changes**, then **Commit changes** again.
5. The live site updates in 1 to 2 minutes. If you still see the old version, press Ctrl+F5 (Cmd+Shift+R on a Mac).

---

## Step 1. WhatsApp

Every "Book a table", "Events" and "Feedback" form has a WhatsApp button. It opens a chat with your number, with the guest's details already written. The green WhatsApp button on every page uses the same number.

1. Open `js/config.js`.
2. Put the main booking number in `whatsapp`, digits only, with the country code and no + or spaces:
   ```js
   whatsapp: "971501234567",
   ```
3. Optional: a different number for an outlet. Remove the `//` in front of the line and add the number:
   ```js
   venueWhatsapp: {
     "Sips 'N' Taps": "971524940873",
     "Cosmic Kitchen, Al Barsha": "971500000000"
   }
   ```
   The name before the colon must match the outlet name exactly as it appears on the site. Anything not listed uses the main number.
4. Commit. Then open the site on your phone, tap **Book a table**, fill it in and press **Send on WhatsApp**. Your number should open with the booking text ready.

Note: the Sips 'N' Taps Instagram posts show +971 52 494 0873 for reservations. If that's the Sips booking line, use it as above. It isn't set yet because nobody has confirmed it.

---

## Step 2. Email (bookings, event enquiries, feedback)

The **Send by email** buttons can deliver straight to your inbox. You pick one of two ways.

### Option A: Web3Forms (free, easiest)

1. Go to https://web3forms.com and enter the inbox that should receive the forms (for example reservations@yourdomain.com).
2. They email you an **access key**. It's safe to put in the website code. Web3Forms says so in their own docs.
3. Open `js/config.js` and paste it:
   ```js
   email: "reservations@yourdomain.com",
   web3formsKey: "paste-the-key-here",
   ```
4. Commit. Send a test from the **Feedback** page and check the inbox (and the spam folder the first time).

### Option B: your own system

If you'd rather send the forms into a CRM, Zapier, Make, Formspree or your own server, put its URL in `formEndpoint`. The site sends a JSON POST with:
`form` (booking, enquiry or feedback), `subject`, `message` (the full text) and every field (`outlet`, `date`, `time`, `guests`, `name`, `mobile`, `email` and so on).
If `formEndpoint` is filled in, it is used instead of Web3Forms.

If neither A nor B is set, the email button still works: it opens the guest's own mail app with everything filled in, addressed to `email`.

### Who gets what

- **Book a table**: pop-up on every page. Outlet, date, time, guests, name, mobile, optional email and notes.
- **Events and private bookings** (`enquire.html`): occasion (corporate, birthday, private party, match screening, engagement, other), outlet, date, time, guests, budget, name, company, mobile, email, details.
- **Feedback** (`feedback.html`): outlet, visit date, star ratings, comments and an optional call-back request.

Every message includes the outlet and branch, so one inbox can handle all four venues. To split them, use Option B and route on the `outlet` field.

---

## Step 3. Put the site on your own domain

Do these in order. Adding the domain on GitHub before touching DNS matters: GitHub's docs warn that doing it the other way round can let someone else host a site on your domain.

Below, replace `yourdomain.com` with the domain you bought.

### 3a. Verify the domain with GitHub (recommended, 5 minutes)

1. On GitHub, click the profile picture (top right), then **Settings**. In the left menu click **Pages**. This is the account settings, not the repo settings.
2. Click **Add a domain**, type `yourdomain.com`, click **Add domain**.
3. GitHub shows a **TXT record** (name starts with `_github-pages-challenge-cosmicvikings`). Add it at your domain company (see 3c for where).
4. Wait until it's picked up (minutes, sometimes up to 24 hours), then click **Verify**. Leave the TXT record in place afterwards.

### 3b. Tell the repo about the domain

1. Open this repo, click **Settings**, then **Pages** in the left menu.
2. Under **Custom domain**, type `yourdomain.com` and click **Save**.
3. GitHub adds a file called `CNAME` to the repo. Leave it there.

### 3c. Add the DNS records at your domain company

Log in where you bought the domain (GoDaddy, Namecheap, Cloudflare, an .ae registrar, etc.) and open its **DNS** or **Manage DNS** page.

1. Delete any default "parking" or "forwarding" records on `@` and `www`.
2. Add these records:

| Type | Name / Host | Value / Points to |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| AAAA (optional) | @ | 2606:50c0:8000::153 |
| AAAA (optional) | @ | 2606:50c0:8001::153 |
| AAAA (optional) | @ | 2606:50c0:8002::153 |
| AAAA (optional) | @ | 2606:50c0:8003::153 |
| CNAME | www | cosmicvikings.github.io |

3. The `www` record points to `cosmicvikings.github.io` only. No `/cosmic-vikings` on the end.
4. Don't add a wildcard record (`*`). GitHub warns it opens the domain to takeover.
5. Don't touch MX records. Those are for your email and stay as they are.

With both `@` and `www` set, GitHub sends visitors from one to the other automatically.

### 3d. Wait, then switch on HTTPS

1. DNS can take up to 24 hours. Usually it's much faster.
2. Back in the repo's **Settings > Pages**, tick **Enforce HTTPS** once it's clickable. That can also take up to 24 hours to appear.
3. To check from a Windows PC, open PowerShell and run:
   ```powershell
   Resolve-DnsName yourdomain.com
   ```
   You should see the four 185.199.x.153 addresses.

### 3e. After the domain works

1. Open `js/config.js` and change `siteUrl` to your domain:
   ```js
   siteUrl: "https://yourdomain.com/",
   ```
2. Commit.

The old GitHub address keeps working. GitHub forwards it to your domain, so links already shared won't break. The menu QR codes switch to your domain automatically.

---

## Step 4. Content still missing

Send these to Om, or edit them yourself in the venue's `.html` file:

- Caf-De-Caf opening hours (both branches show TBC), menu and Instagram
- Confirm the Sips 'N' Taps hours: shown as 12:30 pm to 2 am weekdays and 12:30 pm to 3 am weekends
- Confirm Cosmic Kitchen is open 24 hours at both WTC and Al Barsha (Marriott's site still lists 6:30 am to 11:30 pm for WTC)
- A Cosmic Vikings group logo, if there is one (the home page uses the name in text for now)

To update a menu PDF, replace the file in `menus/` keeping the same name. The QR codes keep working.

---

## Final check before you announce it

- [ ] Home page and all 4 venue pages open on your phone
- [ ] **Book a table** sends to WhatsApp and to email
- [ ] An **Events** enquiry reaches the inbox
- [ ] A **Feedback** message reaches the inbox
- [ ] Menu QR codes open the menus when scanned from a phone
- [ ] `https://yourdomain.com` and `https://www.yourdomain.com` both load the site with the padlock

Questions: Om Kashyap, +971 55 765 9627

Sources for step 3: [GitHub, managing a custom domain](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) and [GitHub, verifying your custom domain](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages).
