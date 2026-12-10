/* =====================================================================
   COSMIC VIKINGS: SITE SETTINGS
   This is the only file the venue team needs to edit to go live.
   ===================================================================== */
window.CV_CONFIG = {

  /* WhatsApp number that receives booking requests.
     Digits only, with country code, no + or spaces. Example: 971501234567 */
  whatsapp: "",

  /* Inbox that receives booking requests by email. */
  email: "",

  /* Web3Forms access key: lets the email booking go straight to the inbox
     above without opening the guest's mail app.
     Get one free at https://web3forms.com (enter the inbox email, the key
     arrives by mail) and paste it here. Leave empty to fall back to the
     guest's own mail app. */
  web3formsKey: "",

  /* Instagram handle without @ (optional). Shows in the footer. */
  instagram: "",

  /* Optional: a different WhatsApp number per venue. Leave a venue out to
     use the main number above. Keys must match the venue names exactly. */
  venueWhatsapp: {
    // "Cosmic Kitchen": "971500000000",
    // "Sips 'N' Taps": "971500000000",
    // "Caf-De-Caf": "971500000000",
    // "The Lounge by Cosmic": "971500000000"
  }
};
