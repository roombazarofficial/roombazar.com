export type SupportTicketStatus = "open" | "inprogress" | "closed";

export type SupportTicketCategory =
  | "listing"
  | "booking"
  | "payment"
  | "account"
  | "other";

/** Which side's thread a message is in. Customer and lister never see each other's. */
export type SupportChannel = "customer" | "lister";

export type SupportSenderRole = "customer" | "lister" | "admin";

export interface SupportTicket {
  id: string;
  customerId: string;
  listingId: string | null;
  listerId: string | null;
  subject: string;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  closedAt: string | null;
  closedById: string | null;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicketMessage {
  id: string;
  ticketId: string;
  senderId: string;
  senderRole: SupportSenderRole;
  channel: SupportChannel;
  text: string;
  createdAt: string;
}
