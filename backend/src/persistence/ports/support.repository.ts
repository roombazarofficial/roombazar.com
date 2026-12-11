import type {
  SupportChannel,
  SupportSenderRole,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketMessage,
  SupportTicketStatus,
} from "src/domain/support.entity";

export const SUPPORT_REPOSITORY = Symbol("SUPPORT_REPOSITORY");

export interface CreateTicketInput {
  customerId: string;
  listingId: string | null;
  subject: string;
  category: SupportTicketCategory;
  firstMessage: string;
}

export interface AddSupportMessageInput {
  ticketId: string;
  senderId: string;
  senderRole: SupportSenderRole;
  channel: SupportChannel;
  text: string;
}

export interface SupportRepository {
  create(input: CreateTicketInput): Promise<SupportTicket>;
  findById(id: string): Promise<SupportTicket | null>;

  /** Tickets a person raised, or was brought into as the lister. */
  listForUser(userId: string): Promise<SupportTicket[]>;
  listForAdmin(status: SupportTicketStatus | null): Promise<SupportTicket[]>;
  /** Tickets raised by, or involving, this user — for the admin user page. */
  listInvolvingUser(userId: string): Promise<SupportTicket[]>;
  countByStatus(): Promise<Record<SupportTicketStatus, number>>;

  update(
    id: string,
    patch: Partial<
      Pick<SupportTicket, "status" | "listerId" | "closedAt" | "closedById">
    >,
  ): Promise<SupportTicket>;

  /** Adds a message and bumps the ticket's lastMessageAt. */
  addMessage(input: AddSupportMessageInput): Promise<SupportTicketMessage>;
  /** Messages in date order, optionally only one channel. */
  listMessages(
    ticketId: string,
    channel?: SupportChannel,
  ): Promise<SupportTicketMessage[]>;
}
