/**
 * Demo seeding writes sample sales into the merchant's fiscal journal, so the backend refuses it in
 * production. Hide the buttons there too (they would only return 404).
 */
export const DEMO_TOOLS_ENABLED = process.env.NODE_ENV !== "production";
