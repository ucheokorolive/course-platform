// Central place for configuration. Everything optional falls back to dev-friendly defaults.
export const env = {
  appUrl: (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""),
  siteName: process.env.SITE_NAME || "My Course School",
  currency: process.env.DEFAULT_CURRENCY || "NGN",
  cronSecret: process.env.CRON_SECRET ?? "",
  // Used to sign local-storage URLs in development.
  signingSecret: process.env.SIGNING_SECRET || "dev-only-signing-secret-change-me",

  paystackSecret: process.env.PAYSTACK_SECRET_KEY ?? "",
  flutterwaveSecret: process.env.FLUTTERWAVE_SECRET_KEY ?? "",
  flutterwaveWebhookHash: process.env.FLUTTERWAVE_WEBHOOK_HASH ?? "",
  // Amount (minor units) charged — then refunded — to save a card when a trial starts.
  trialVerificationAmount: Number(process.env.TRIAL_VERIFICATION_AMOUNT || 10000),

  r2: {
    accountId: process.env.R2_ACCOUNT_ID ?? "",
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    bucket: process.env.R2_BUCKET ?? "",
  },
};

export const r2Configured = () =>
  Boolean(env.r2.accountId && env.r2.accessKeyId && env.r2.secretAccessKey && env.r2.bucket);

// The mock provider lets you test checkout end-to-end without payment keys. Never in production.
export const mockPaymentsEnabled = () =>
  process.env.NODE_ENV !== "production" || process.env.ENABLE_MOCK_PAYMENTS === "true";
