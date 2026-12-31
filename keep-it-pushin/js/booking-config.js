/* One place to switch booking, payments, and photo storage.
   Leave stripePaymentLink empty until a real Stripe Payment Link exists.
   locationFee stays null. Paige sets the location fee per booking in admin. It is not added to the online estimate.
   supabasePublishableKey is a placeholder. Paste the publishable key only.
   Never put a secret key or service role key in this file. */
window.KIP_BOOKING = {
  businessName: "Keep It Pushin Cleaning Services LLC",
  ownerName: "Andrea-Paige Lewis",
  email: "KeepItPushinCleaningServices@gmail.com",
  adminEmail: "KeepItPushinCleaningServices@gmail.com",
  smsPhone: "+13476146606",
  smsPhoneDisplay: "(347) 614-6606",
  venmoHandle: "@KeepItPushinCleaning",
  venmoUrl: "https://venmo.com/u/KeepItPushinCleaning",
  depositAmount: 40,
  depositLabel: "$40",
  locationFee: null,
  stripePaymentLink: "",
  supabaseUrl: "https://jrmdutydltpjoezalczn.supabase.co",
  supabasePublishableKey: "YOUR_SUPABASE_PUBLISHABLE_KEY",
};
