import type { LeadPlan, LeadPlanTier } from "src/domain/leadplan.entity";

export type DefaultPlan = Omit<LeadPlan, "id" | "updatedById" | "createdAt" | "updatedAt">;

/*
  What each plan starts with, before a lead admin edits it. Written for the
  owner across the table: concrete things they get, not adjectives.

  Each plan stands on its own (no "everything in Silver"), so editing one
  never leaves another pointing at something that has changed.

  Every plan takes 50% up front. The agent's commission, paid when the lead
  closes: Silver 10%, Gold 10% plus ₹5,000, Platinum 15%.
*/
export const DEFAULT_PLANS: Record<LeadPlanTier, DefaultPlan> = {
  silver: {
    tier: "silver",
    name: "Silver",
    tagline: "A clean, fast website that gets the restaurant found on Google.",
    badge: null,
    price: 30_000,
    advancePercent: 50,
    commissionPercent: 10,
    commissionBonus: 0,
    features: {
      website: [
        "Up to 5 pages: Home, Menu, About, Gallery, Contact",
        "Mobile-friendly design on a ready-made theme, in the restaurant's colours",
        "Menu page with up to 40 dishes and prices",
        "Call, WhatsApp and Google Maps buttons on every page",
        "Photo gallery of up to 20 photos",
      ],
      seo: [
        "Page titles, descriptions and headings set up for Google",
        "Google Business Profile set up or claimed, with photos and opening hours",
        "Site submitted to Google Search Console with a sitemap",
      ],
      marketing: [
        "Links to the restaurant's Instagram and Facebook pages",
        "One launch post designed for social media",
      ],
      deployment: [
        ".com or .in domain for 1 year",
        "Hosting and SSL (https) for 1 year",
        "Live within 7 working days of getting the menu and photos",
      ],
      management: [
        "1 month of free changes after launch",
        "Support on WhatsApp, 10 am to 7 pm, Monday to Saturday",
      ],
    },
  },

  gold: {
    tier: "gold",
    name: "Gold",
    tagline: "A custom website with table booking, local SEO and three months of social media.",
    badge: "Most popular",
    price: 40_000,
    advancePercent: 50,
    commissionPercent: 10,
    commissionBonus: 5_000,
    features: {
      website: [
        "Up to 10 pages with a custom design",
        "Full digital menu with categories, dish photos and veg / non-veg marks",
        "QR code menu for the tables",
        "Table booking form that sends each booking to WhatsApp and email",
        "Google reviews and Instagram feed on the home page",
      ],
      seo: [
        "On-page SEO for every page",
        "Local SEO for the restaurant's area and cuisines",
        "Restaurant and menu schema markup, for rich results on Google",
        "Speed tuning: compressed images and caching",
        "Listed on 10 local directories",
      ],
      marketing: [
        "Instagram and Facebook business pages set up or cleaned up",
        "8 designed posts a month for 3 months",
        "WhatsApp Business set up with a menu catalogue and quick replies",
      ],
      deployment: [
        ".com or .in domain for 1 year",
        "Faster hosting and SSL (https) for 1 year",
        "2 business email addresses",
        "Daily backups",
        "Google Analytics set up",
        "Live within 10 working days of getting the menu and photos",
      ],
      management: [
        "3 months of updates: menu, prices, offers and photos",
        "Monthly report: visitors, calls and bookings",
        "Priority support on WhatsApp",
      ],
    },
  },

  platinum: {
    tier: "platinum",
    name: "Platinum",
    tagline: "Online ordering, ads and six months of SEO and management: the complete package.",
    badge: "All-in-one",
    price: 50_000,
    advancePercent: 50,
    commissionPercent: 15,
    commissionBonus: 0,
    features: {
      website: [
        "Up to 15 pages with a premium custom design",
        "Online ordering with a cart and payment gateway (UPI and cards)",
        "Order alerts on WhatsApp and email",
        "Table booking and a QR code menu",
        "Website in English and Hindi",
        "Offers and events pages the restaurant can update itself",
      ],
      seo: [
        "Keyword research for the restaurant's area and cuisines",
        "On-page and local SEO with schema markup, kept up for 6 months",
        "2 blog posts a month for 6 months",
        "Weekly posts on the Google Business Profile",
        "Listed on 25 local directories",
      ],
      marketing: [
        "12 designed posts and 4 reels a month for 3 months",
        "Meta and Google ads set up (the restaurant pays the ad spend)",
        "One professional food photo shoot, up to 30 dishes",
        "WhatsApp broadcast list set up for offers to regulars",
      ],
      deployment: [
        ".com or .in domain for 1 year",
        "Premium hosting with a CDN and SSL (https) for 1 year",
        "5 business email addresses",
        "Daily backups and uptime monitoring",
        "Analytics that track calls, bookings and orders",
        "Live within 15 working days of getting the menu and photos",
      ],
      management: [
        "6 months of updates: menu, prices, offers and photos",
        "A dedicated account manager",
        "Monthly report and review call",
        "Priority support on WhatsApp and phone",
      ],
    },
  },
};
