// Built-in help answers for the Help & Support page. Matched by simple word
// search — no AI and no cost. `link` opens the page the answer talks about.
export const HELP_ARTICLES = [
  {
    title: "Add a property",
    keywords: "add new property building house estate create shop store plaza commercial",
    body: "Go to Properties and press Add Property. Type the name and address, choose residential or commercial (shops/stores), then save. Next, add its rooms or stores.",
    link: { to: "/dashboard/staff/properties", label: "Open Properties" },
  },
  {
    title: "Add rooms and tenants",
    keywords: "add room flat unit tenant register new tenant occupant",
    body: "Open Rooms & Tenants, pick the property, add each room with its rent and how often it's paid. Then register a tenant into a room — their ID details, next of kin and the date rent starts.",
    link: { to: "/dashboard/staff/tenants", label: "Open Rooms & Tenants" },
  },
  {
    title: "Record a rent payment",
    keywords: "record payment paid rent cash transfer pos receipt enter money tenant paid",
    body: "Press Record Payment on the Overview page, or open the tenant and press Record Payment. Enter the amount, date and method. A receipt is created automatically and the tenant's balance updates.",
    link: { to: "/dashboard/staff/payments", label: "Open Rent & Payments" },
  },
  {
    title: "A tenant says they have paid",
    keywords: "tenant says paid payment report message confirm transfer check i have paid",
    body: "Tenants fill in an \"I have paid\" form in their app. It arrives in your Messages marked \"Payment report\" with the amount, date and sender name. Check your bank, then record the payment on the tenant's page.",
    link: { to: "/dashboard/staff/complaints", label: "Open Messages" },
  },
  {
    title: "Print receipts, invoices, statements and tenant files",
    keywords: "print pdf receipt invoice statement tenant file download document",
    body: "Open a tenant. Use the buttons at the top to print their statement, invoice or full Tenant File, and the receipt button next to any payment. Each opens a preview first.",
    link: { to: "/dashboard/staff/tenants", label: "Open Rooms & Tenants" },
  },
  {
    title: "Give a tenant their login",
    keywords: "tenant login link password access app send whatsapp invite tenant cant login",
    body: "Open the property's tenants and press Send Login Links to share links by WhatsApp, or open one tenant and press Get Login Link. A tenant without email can still log in with the link.",
    link: { to: "/dashboard/staff/tenants", label: "Open Rooms & Tenants" },
  },
  {
    title: "Let tenants pay into my bank account",
    keywords: "bank account number tenants pay transfer receive rent account details",
    body: "Open Receiving Rent and fill in Option 1 with your bank name, account number and account name. Tenants then see it under \"How to pay\" and tell you through the app after paying. Works on any plan.",
    link: { to: "/dashboard/staff/payout-setup", label: "Open Receiving Rent" },
    landlordOnly: true,
  },
  {
    title: "Online payments with Paystack",
    keywords: "paystack online card pay online automatic connect keys api webhook ussd",
    body: "Online payments need the Online plan and your own Paystack account. Open Receiving Rent → Option 2 and follow the steps: open a Paystack account, paste your public and secret keys, then add the webhook link in Paystack.",
    link: { to: "/dashboard/staff/payout-setup", label: "Open Receiving Rent" },
    landlordOnly: true,
  },
  {
    title: "What Paystack needs (and if I don't have it)",
    keywords: "paystack requirements cac bvn id documents registered business starter dont have papers",
    body: "Without a registered business, Paystack asks for your BVN, a valid ID and a bank account in your name. With one, your CAC documents. If you don't have these, use the Manual plan with your bank account (Option 1), or ask us to help set up another provider.",
    link: { to: "/dashboard/staff/payout-setup", label: "Open Receiving Rent" },
    landlordOnly: true,
  },
  {
    title: "Use Flutterwave, Moniepoint, OPay or another provider",
    keywords: "flutterwave moniepoint opay palmpay kuda other provider gateway register for me help setup",
    body: "Open Receiving Rent → Option 3 and tell us which provider you prefer, or ask us to set it up for you. It comes to us as a support message and we'll reply here.",
    link: { to: "/dashboard/staff/payout-setup", label: "Open Receiving Rent" },
    landlordOnly: true,
  },
  {
    title: "Pay for RentaFlow (my subscription)",
    keywords: "subscription pay rentaflow plan price renew trial manual online 5000 85000 bank transfer",
    body: "Open Subscription, choose the Manual plan (₦5,000/month) or the Online plan (₦7,500/month or ₦85,000/year), send the money to the account shown with your code in the description, then press \"I've paid\" and fill in the form.",
    link: { to: "/dashboard/staff/subscription", label: "Open Subscription" },
    landlordOnly: true,
  },
  {
    title: "My account says view-only",
    keywords: "view only locked cant add cant change blocked expired payment due",
    body: "Your free trial or paid time has ended. You can still see everything and nothing is deleted. Pay on the Subscription page; once RentaFlow confirms it, everything opens again.",
    link: { to: "/dashboard/staff/subscription", label: "Open Subscription" },
  },
  {
    title: "Add a secretary",
    keywords: "secretary staff assistant manager invite add user",
    body: "Open Secretaries and invite them by name and email. They can record payments and manage tenants, but can't change payment settings or your subscription.",
    link: { to: "/dashboard/staff/secretaries", label: "Open Secretaries" },
    landlordOnly: true,
  },
  {
    title: "Send a notice to tenants",
    keywords: "notice announcement message all tenants broadcast",
    body: "Open Notices and post a notice. Your tenants see it in their app.",
    link: { to: "/dashboard/staff/notices", label: "Open Notices" },
  },
  {
    title: "Accounts and financial reports",
    keywords: "accounts report income expenses general account property account financial summary",
    body: "Property Accounts shows each property's money in and out, General Account covers everything, and Financial Reports gives monthly summaries you can print.",
    link: { to: "/dashboard/staff/reports", label: "Open Financial Reports" },
  },
  {
    title: "See who changed what",
    keywords: "history log who changed deleted edited activity audit",
    body: "Open History log to see every change made by you or your secretaries, with the time and what changed.",
    link: { to: "/dashboard/staff/history", label: "Open History log" },
  },
  {
    title: "Forgot password or log out other phones",
    keywords: "password forgot reset change log out devices phone stolen security",
    body: "On the login page press Forgot password to get a reset link by email. To change your password or log out of every other device, open Settings.",
    link: { to: "/dashboard/staff/settings", label: "Open Settings" },
  },
  {
    title: "A tenant's balance looks wrong",
    keywords: "balance wrong owing incorrect figure charge rent from date arrears",
    body: "Open the tenant and check the \"Charge rent from\" date and their recorded payments. If they paid before using RentaFlow, set the date they're paid up to, or record the old payments.",
    link: { to: "/dashboard/staff/tenants", label: "Open Rooms & Tenants" },
  },
];

const STOP = new Set(["the", "a", "an", "i", "my", "to", "how", "do", "can", "is", "it", "of", "for", "and", "in", "on", "what", "me", "we", "you", "with", "not", "dont", "does"]);

function words(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9₦\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

// Top matching answers for a question (best first).
export function searchHelp(question, { isLandlord = true, limit = 3 } = {}) {
  const q = words(question);
  if (!q.length) return [];
  return HELP_ARTICLES.filter((a) => isLandlord || !a.landlordOnly)
    .map((a) => {
      const hay = words(`${a.title} ${a.keywords}`);
      let score = 0;
      for (const w of q) {
        if (hay.includes(w)) score += 2;
        else if (hay.some((h) => h.startsWith(w) || w.startsWith(h))) score += 1;
      }
      return { a, score };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, limit)
    .map((x) => x.a);
}
