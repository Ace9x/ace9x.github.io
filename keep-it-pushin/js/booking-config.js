/* One place to switch the deposit step later.
   Leave stripePaymentLink empty until a real Stripe Payment Link exists.
   When it is set, the confirmation screen uses that link instead of Venmo.
   Do not put secret keys in this file. */
window.KIP_BOOKING = {
  businessName: "Keep It Pushin Cleaning Services LLC",
  ownerName: "Andrea-Paige Lewis",
  email: "KeepItPushinCleaningServices@gmail.com",
  smsPhone: "+13476146606",
  smsPhoneDisplay: "(347) 614-6606",
  venmoHandle: "@KeepItPushinCleaning",
  venmoUrl: "https://venmo.com/u/KeepItPushinCleaning",
  depositLabel: "$40",
  stripePaymentLink: "",
};
