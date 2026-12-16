/* =====================================================================
   COSMIC VIKINGS: SITE SETTINGS
   The only file to edit to switch on bookings, event enquiries and feedback.
   ===================================================================== */
window.CV_CONFIG = {

  /* The site's public address. Menu QR codes point here so they work when
     printed or shared. Keep the GitHub address even after a custom domain is
     added: GitHub forwards it to the new domain automatically. */
  siteUrl: "https://cosmicvikings.github.io/cosmic-vikings/",

  /* Main WhatsApp number for bookings and enquiries.
     Digits only, with country code, no + or spaces. Example: 971501234567 */
  whatsapp: "971525523152",

  /* Inbox shown on the site and used when a guest sends from their own mail app. */
  email: "reservations@cosmicvikings.com",

  /* EMAIL DELIVERY: fill ONE of the two below so forms land straight in the inbox.

     Option A (easiest): Web3Forms access key. Free at https://web3forms.com
     Enter the inbox email there, the key arrives by mail, paste it here. */
  web3formsKey: "",

  /* Option B: any form service or your own server that accepts a JSON POST
     (Formspree, Getform, Zapier/Make webhook, a CRM, your own API).
     If this is set it is used instead of Web3Forms. Each submission sends:
     form ("booking" | "enquiry" | "feedback"), subject, message (full text),
     plus every field (outlet, date, time, guests, name, mobile, email ...). */
  formEndpoint: "/api/book",

  /* Optional: a different WhatsApp number per outlet or per venue.
     Use the exact outlet name ("Cosmic Kitchen, Al Barsha") or just the
     venue name ("Sips 'N' Taps"). Anything not listed uses the main number. */
  venueWhatsapp: {
    // "Cosmic Kitchen, World Trade Centre": "971500000000",
    // "Cosmic Kitchen, Al Barsha": "971500000000",
    // "Caf-De-Caf": "971500000000",
    // "Sips 'N' Taps": "971500000000",
    // "The Lounge by Cosmic": "971500000000"
  }
};
