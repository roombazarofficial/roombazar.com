import { api } from "./client";

export type TicketStatus = "open" | "inprogress" | "closed";
export type TicketCategory = "listing" | "booking" | "payment" | "account" | "other";

export const ticketCategoryLabels: Record<TicketCategory, string> = {
  listing: "A problem with a listing",
  booking: "Visit / booking",
  payment: "Payment or scam",
  account: "My account",
  other: "Something else",
};

export const ticketStatusLabels: Record<TicketStatus, string> = {
  open: "Open",
  inprogress: "In progress",
  closed: "Closed",
};

export interface TicketSummary {
  id: string;
  reference: string;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  listingId: string | null;
  lastMessageAt: string;
  createdAt: string;
  closedAt: string | null;
  myRole: "customer" | "lister" | null;
}

export interface TicketMessage {
  id: string;
  fromMe: boolean;
  fromSupport: boolean;
  text: string;
  createdAt: string;
}

export interface TicketDetail {
  ticket: TicketSummary;
  listing: { id: string; slug: string; title: string } | null;
  messages: TicketMessage[];
}

export function listMyTickets() {
  return api.get<TicketSummary[]>("/support/tickets");
}

export function getMyTicket(id: string) {
  return api.get<TicketDetail>(`/support/tickets/${id}`);
}

export function openTicket(input: {
  subject: string;
  category: TicketCategory;
  listingId: string | null;
  message: string;
}) {
  return api.post<{ id: string }>("/support/tickets", input);
}

export function replyToTicket(id: string, text: string) {
  return api.post<TicketMessage>(`/support/tickets/${id}/messages`, { text });
}
