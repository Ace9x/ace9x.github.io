/* One place to switch booking, payments, and photo storage.
   Leave stripePaymentLink empty until a real Stripe Payment Link exists.
   locationFee stays null. Paige sets the location fee per booking in admin. It is not added to the online estimate.
   supabasePublishableKey is the public browser key. It is safe to commit.
   Never put a secret key or service role key in this file. */
window.KIP_BOOKING = {
  businessName: "Keep It Pushin Cleaning Services LLC",
  ownerName: "Andrea-Paige Lewis",
  email: "KeepItPushinCleaningServices@gmail.com",
  adminEmail: "KeepItPushinCleaningServices@gmail.com",
  smsPhone: "+19179958329",
  smsPhoneDisplay: "(917) 995-8329",
  venmoHandle: "@KeepItPushinCleaning",
  venmoUrl: "https://venmo.com/u/KeepItPushinCleaning",
  depositAmount: 40,
  depositLabel: "$40",
  locationFee: null,
  stripePaymentLink: "",
  supabaseUrl: "https://jrmdutydltpjoezalczn.supabase.co",
  supabasePublishableKey: "sb_publishable_2uezdYQupOFod1yzLnpWcQ_-aiL7JjV",
};
