import type { LeadPlan, LeadPlanTier } from "src/domain/leadplan.entity";

export type DefaultPlan = Omit<LeadPlan, "id" | "updatedById" | "createdAt" | "updatedAt">;

/*
  What each plan starts with, before a lead admin edits it. Written for the
  owner across the table: concrete things they get, not adjectives.

  Who pays for what:
  - RoomBazar builds the website and hosts it on its own VPS servers, with
    free SSL. That hosting is the only running cost RoomBazar carries, so
    from year 2 the plan charges a yearly hosting fee.
  - Everything else is the restaurant's own account, in its own name, paid
    by the restaurant: domain, payment gateway, business email, Meta and
    Google ad accounts and ad budget, WhatsApp Business. RoomBazar connects
    them to the website (the "integration" lines).

  Two kinds of money:
  - The price is one-time: building the website and integrating the
    restaurant's accounts. 50% up front, the rest on handover. The agent's
    commission is on this price.
  - SEO and digital marketing are ongoing work, billed separately every
    month (monthlyPrice). No advance and no commission on the monthly part.

  The plans compare line by line: a line starting with ✗ is something a
  higher plan has and this one does not.

  The agent's commission, paid when the lead closes: Silver 10%, Gold 10%
  plus ₹5,000, Platinum 15%.
*/
const OWN_ACCOUNTS = "The restaurant buys its domain in its own name; we connect it to the website";
const BILLING = "SEO and digital marketing are billed separately, every month from the month the website goes live";

/** The monthly SEO and marketing work, the same on every plan. */
const MONTHLY_SEO = [
  "Local SEO for the restaurant's area and cuisines",
  "A check of the site on Google every month, with fixes",
  "4 Google Business Profile posts a month",
  "Replies to Google reviews",
  "Monthly report: visitors, calls and Google ranking",
];
const MONTHLY_MARKETING = [
  "8 designed posts a month on Instagram and Facebook",
  "1 offer message a month, sent from the restaurant's WhatsApp Business",
  "Reels and running paid ads are quoted separately (the restaurant pays the ad budget)",
];

export const DEFAULT_PLANS: Record<LeadPlanTier, DefaultPlan> = {
  silver: {
    tier: "silver",
    name: "Silver",
    tagline: "A clean, fast website that gets the restaurant found on Google.",
    badge: null,
    price: 5_000,
    advancePercent: 50,
    commissionPercent: 10,
    commissionBonus: 0,
    monthlyPrice: 5_000,
    features: {
      website: [
        "Up to 5 pages: Home, Menu, About, Gallery, Contact",
        "Mobile-friendly design on a ready-made theme, in the restaurant's colours",
        "Menu page with up to 40 dishes and prices",
        "Call, WhatsApp and Google Maps buttons on every page",
        "Photo gallery of up to 20 photos, from the restaurant's own photos",
        "Google Business Profile and Search Console set up",
        "✗ Custom design",
        "✗ Digital menu with dish photos and a QR code menu for the tables",
        "✗ Table booking",
        "✗ Online ordering, connected to the restaurant's own payment gateway",
        "✗ Business email connected",
        "✗ Meta Pixel and Google Analytics connected",
      ],
      seo: MONTHLY_SEO,
      marketing: MONTHLY_MARKETING,
      deployment: [
        "Hosting on our VPS with SSL (https) for 1 year",
        OWN_ACCOUNTS,
        "Weekly backups",
        "Live within 7 working days of getting the menu and photos",
        "From year 2: hosting ₹2,000 a year",
        "✗ Daily backups and uptime monitoring",
      ],
      management: [
        "1 month of free changes after launch",
        "Support on WhatsApp, 10 am to 7 pm, Monday to Saturday",
        BILLING,
        "✗ Priority support",
      ],
    },
  },

  gold: {
    tier: "gold",
    name: "Gold",
    tagline: "A custom website with a digital menu, table booking and business email.",
    badge: "Most popular",
    price: 15_000,
    advancePercent: 50,
    commissionPercent: 10,
    commissionBonus: 5_000,
    monthlyPrice: 5_000,
    features: {
      website: [
        "Up to 10 pages with a custom design",
        "Full digital menu with categories, dish photos and veg / non-veg marks",
        "QR code menu for the tables",
        "Table booking form that sends each booking to WhatsApp and email",
        "Google reviews and Instagram feed on the home page",
        "Google Business Profile, Search Console and schema markup set up",
        "Business email connected (the restaurant's own Google Workspace or Zoho account)",
        "Google Analytics connected",
        "✗ Online ordering, connected to the restaurant's own payment gateway",
        "✗ Website in English and Hindi",
        "✗ Meta Pixel connected for ads",
      ],
      seo: MONTHLY_SEO,
      marketing: MONTHLY_MARKETING,
      deployment: [
        "Hosting on our VPS with SSL (https) for 1 year",
        OWN_ACCOUNTS,
        "Daily backups",
        "Live within 10 working days of getting the menu and photos",
        "From year 2: hosting ₹3,000 a year",
        "✗ Uptime monitoring",
      ],
      management: [
        "3 months of free changes after launch",
        "Priority support on WhatsApp",
        BILLING,
      ],
    },
  },

  platinum: {
    tier: "platinum",
    name: "Platinum",
    tagline: "Online ordering with the restaurant's own payment gateway, in English and Hindi.",
    badge: "All-in-one",
    price: 20_000,
    advancePercent: 50,
    commissionPercent: 15,
    commissionBonus: 0,
    monthlyPrice: 5_000,
    features: {
      website: [
        "Up to 15 pages with a premium custom design",
        "Online ordering with a cart, connected to the restaurant's own payment gateway (the gateway's fees are the restaurant's)",
        "Order alerts on WhatsApp and email",
        "Table booking and a QR code menu",
        "Website in English and Hindi",
        "Offers and events pages the restaurant can update itself",
        "Google Business Profile, Search Console and schema markup set up",
        "Business email connected (the restaurant's own Google Workspace or Zoho account)",
        "Google Analytics and Meta Pixel connected, ready for the restaurant's own ads",
      ],
      seo: MONTHLY_SEO,
      marketing: MONTHLY_MARKETING,
      deployment: [
        "Hosting on our VPS with SSL (https) for 1 year, with the ordering database",
        OWN_ACCOUNTS,
        "Daily backups and uptime monitoring",
        "Live within 15 working days of getting the menu and photos",
        "From year 2: hosting ₹5,000 a year",
      ],
      management: [
        "6 months of free changes after launch",
        "Priority support on WhatsApp and phone",
        BILLING,
      ],
    },
  },
};
