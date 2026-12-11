import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  SUPPORT_REPOSITORY,
  type SupportRepository,
} from "src/persistence/ports/support.repository";
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from "src/persistence/ports/users.repository";
import {
  LISTINGS_REPOSITORY,
  type ListingsRepository,
} from "src/persistence/ports/listings.repository";
import type { User } from "src/domain/user.entity";
import type {
  SupportChannel,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketMessage,
  SupportTicketStatus,
} from "src/domain/support.entity";
import { NotFound, ValidationFailed } from "src/common/errors/domain.errors";
import { AdminAlertsService } from "src/modules/adminalerts/adminalerts.service";
import { MailService } from "src/modules/mail/mail.service";
import { NotificationService } from "src/modules/notifications/notifications.service";

/** How a person relates to a ticket; decides which thread they can see. */
type Side = "customer" | "lister";

/**
 * Support tickets.
 *
 * A customer raises a ticket. A super admin answers it, can bring in the
 * owner of the listing it is about, and closes it. The admin talks to the
 * customer and to the lister in two separate threads ("channels"), so neither
 * of them sees what the other wrote.
 */
@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);
  private readonly siteUrl: string;

  constructor(
    config: ConfigService,
    @Inject(SUPPORT_REPOSITORY) private readonly support: SupportRepository,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    @Inject(LISTINGS_REPOSITORY) private readonly listings: ListingsRepository,
    private readonly alerts: AdminAlertsService,
    private readonly mail: MailService,
    private readonly notifications: NotificationService,
  ) {
    this.siteUrl = (
      config.get<string>("PUBLIC_SITE_URL") ?? "https://www.roombazar.com"
    ).replace(/\/+$/, "");
  }

  // ─── Customer & lister ─────────────────────────────────────────────────────

  async open(
    customer: User,
    input: {
      subject: string;
      category: SupportTicketCategory;
      listingId: string | null;
      message: string;
    },
  ): Promise<SupportTicket> {
    if (input.listingId) {
      const listing = await this.listings.findById(input.listingId);
      if (!listing) throw new ValidationFailed("That listing does not exist.");
    }

    const ticket = await this.support.create({
      customerId: customer.id,
      listingId: input.listingId,
      subject: input.subject,
      category: input.category,
      firstMessage: input.message,
    });

    this.alerts.notify({
      kind: "ticketopened",
      customer,
      ticketId: ticket.id,
      subject: ticket.subject,
      text: input.message,
    });

    return ticket;
  }

  async listMine(user: User) {
    const tickets = await this.support.listForUser(user.id);
    return tickets.map((ticket) => ({
      ...summary(ticket),
      myRole: sideOf(ticket, user.id),
    }));
  }

  async getMine(user: User, ticketId: string) {
    const ticket = await this.requireTicket(ticketId);
    const side = sideOf(ticket, user.id);
    if (!side) throw new NotFound("Ticket");

    const [messages, listing] = await Promise.all([
      this.support.listMessages(ticket.id, side),
      ticket.listingId ? this.listings.findById(ticket.listingId) : null,
    ]);

    return {
      ticket: { ...summary(ticket), myRole: side },
      listing: listing ? { id: listing.id, slug: listing.slug, title: listing.title } : null,
      messages: messages.map((message) => presentMessage(message, user.id)),
    };
  }

  async replyAsParticipant(user: User, ticketId: string, text: string) {
    const ticket = await this.requireTicket(ticketId);
    const side = sideOf(ticket, user.id);
    if (!side) throw new NotFound("Ticket");
    if (ticket.status === "closed") {
      throw new ValidationFailed("This ticket is closed. Open a new one if you still need help.");
    }

    const message = await this.support.addMessage({
      ticketId: ticket.id,
      senderId: user.id,
      senderRole: side,
      channel: side,
      text,
    });

    this.alerts.notify({
      kind: "ticketreply",
      sender: user,
      role: side,
      ticketId: ticket.id,
      subject: ticket.subject,
      text,
    });

    return presentMessage(message, user.id);
  }

  // ─── Super admin ───────────────────────────────────────────────────────────

  async adminList(status: SupportTicketStatus | null) {
    const [tickets, counts] = await Promise.all([
      this.support.listForAdmin(status),
      this.support.countByStatus(),
    ]);
    const people = await this.users.findManyByIds([
      ...new Set(tickets.flatMap((t) => [t.customerId, t.listerId ?? ""]).filter(Boolean)),
    ]);

    return {
      counts,
      items: tickets.map((ticket) => ({
        ...summary(ticket),
        customer: brief(people.get(ticket.customerId)),
        lister: ticket.listerId ? brief(people.get(ticket.listerId)) : null,
      })),
    };
  }

  async adminGet(ticketId: string) {
    const ticket = await this.requireTicket(ticketId);
    const [messages, listing] = await Promise.all([
      this.support.listMessages(ticket.id),
      ticket.listingId ? this.listings.findById(ticket.listingId) : null,
    ]);

    const people = await this.users.findManyByIds([
      ...new Set([
        ticket.customerId,
        ...(ticket.listerId ? [ticket.listerId] : []),
        ...(listing ? [listing.ownerId] : []),
        ...messages.map((m) => m.senderId),
        ...(ticket.closedById ? [ticket.closedById] : []),
      ]),
    ]);

    return {
      ticket: summary(ticket),
      customer: contact(people.get(ticket.customerId)),
      lister: ticket.listerId ? contact(people.get(ticket.listerId)) : null,
      listing: listing
        ? {
            id: listing.id,
            slug: listing.slug,
            title: listing.title,
            status: listing.status,
            owner: contact(people.get(listing.ownerId)),
          }
        : null,
      closedBy: ticket.closedById ? brief(people.get(ticket.closedById)) : null,
      messages: messages.map((message) => ({
        id: message.id,
        channel: message.channel,
        senderRole: message.senderRole,
        sender: brief(people.get(message.senderId)),
        text: message.text,
        createdAt: message.createdAt,
      })),
    };
  }

  async adminReply(admin: User, ticketId: string, channel: SupportChannel, text: string) {
    const ticket = await this.requireTicket(ticketId);
    if (ticket.status === "closed") {
      throw new ValidationFailed("Reopen the ticket before replying.");
    }
    if (channel === "lister" && !ticket.listerId) {
      throw new ValidationFailed("Bring the lister into this ticket first.");
    }

    await this.support.addMessage({
      ticketId: ticket.id,
      senderId: admin.id,
      senderRole: "admin",
      channel,
      text,
    });
    if (ticket.status === "open") {
      await this.support.update(ticket.id, { status: "inprogress" });
    }

    const recipientId = channel === "customer" ? ticket.customerId : ticket.listerId!;
    this.tellParticipant(recipientId, ticket, `RoomBazar support replied: ${ticket.subject}`, text);

    return this.adminGet(ticket.id);
  }

  /**
   * Brings the owner of the ticket's listing into the ticket so the admin can
   * ask them about it. Only listing-linked tickets have a lister.
   */
  async involveLister(admin: User, ticketId: string, question: string) {
    const ticket = await this.requireTicket(ticketId);
    if (ticket.status === "closed") {
      throw new ValidationFailed("Reopen the ticket before involving the lister.");
    }
    if (!ticket.listingId) {
      throw new ValidationFailed("This ticket is not about a listing, so there is no lister to ask.");
    }

    const listing = await this.listings.findById(ticket.listingId);
    if (!listing) throw new ValidationFailed("The listing no longer exists.");
    if (listing.ownerId === ticket.customerId) {
      throw new ValidationFailed("The customer is the owner of this listing.");
    }

    await this.support.update(ticket.id, {
      listerId: listing.ownerId,
      status: "inprogress",
    });

    return this.adminReply(admin, ticket.id, "lister", question);
  }

  async close(admin: User, ticketId: string) {
    const ticket = await this.requireTicket(ticketId);
    if (ticket.status === "closed") return this.adminGet(ticket.id);

    await this.support.update(ticket.id, {
      status: "closed",
      closedAt: new Date().toISOString(),
      closedById: admin.id,
    });

    this.tellParticipant(
      ticket.customerId,
      ticket,
      `Your support ticket was closed: ${ticket.subject}`,
      "We have closed this ticket. If you still need help, open a new ticket from your dashboard.",
    );

    return this.adminGet(ticket.id);
  }

  async reopen(ticketId: string) {
    const ticket = await this.requireTicket(ticketId);
    await this.support.update(ticket.id, {
      status: "inprogress",
      closedAt: null,
      closedById: null,
    });
    return this.adminGet(ticket.id);
  }

  async listInvolvingUser(userId: string) {
    const tickets = await this.support.listInvolvingUser(userId);
    return tickets.map((ticket) => ({
      ...summary(ticket),
      role: ticket.customerId === userId ? "customer" : "lister",
    }));
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private async requireTicket(id: string): Promise<SupportTicket> {
    const ticket = await this.support.findById(id);
    if (!ticket) throw new NotFound("Ticket");
    return ticket;
  }

  /** Email + push to a customer or lister. Never fails the request. */
  private tellParticipant(
    userId: string,
    ticket: SupportTicket,
    subject: string,
    text: string,
  ): void {
    const link = `${this.siteUrl}/dashboard/support/${ticket.id}`;

    void (async () => {
      const user = await this.users.findById(userId);
      if (!user || user.deletedAt) return;

      await Promise.allSettled([
        this.mail.send({
          to: user.email,
          subject,
          html: supportEmailHtml(user.name, ticket.subject, text, link),
          text: `Hi ${user.name},\n\n${text}\n\nTicket: ${ticket.subject}\nView and reply: ${link}\n\n— RoomBazar support`,
        }),
        this.notifications.sendToUser(user.id, {
          title: subject,
          body: text.slice(0, 140),
          data: { type: "SYSTEM_NOTIFICATION", url: `/dashboard/support/${ticket.id}` },
        }),
      ]);
    })().catch((error: unknown) => {
      this.logger.warn(
        `Support notification failed: ${error instanceof Error ? error.message : "unknown"}`,
      );
    });
  }
}

function sideOf(ticket: SupportTicket, userId: string): Side | null {
  if (ticket.customerId === userId) return "customer";
  if (ticket.listerId === userId) return "lister";
  return null;
}

function summary(ticket: SupportTicket) {
  return {
    id: ticket.id,
    reference: ticketReference(ticket.id),
    subject: ticket.subject,
    category: ticket.category,
    status: ticket.status,
    listingId: ticket.listingId,
    hasLister: Boolean(ticket.listerId),
    lastMessageAt: ticket.lastMessageAt,
    createdAt: ticket.createdAt,
    closedAt: ticket.closedAt,
  };
}

/** Short code people can quote, e.g. "RB-3F9A2C". */
export function ticketReference(id: string): string {
  return `RB-${id.slice(-6).toUpperCase()}`;
}

function presentMessage(message: SupportTicketMessage, viewerId: string) {
  return {
    id: message.id,
    fromMe: message.senderId === viewerId,
    fromSupport: message.senderRole === "admin",
    text: message.text,
    createdAt: message.createdAt,
  };
}

function brief(user: User | undefined) {
  return user ? { id: user.id, name: user.name } : null;
}

/**
 * Contact details for the admin console. Returned as public* so the response
 * serializer (which strips `phone`) passes them through as `email` / `phone`.
 */
function contact(user: User | undefined) {
  return user
    ? { id: user.id, name: user.name, publicEmail: user.email, publicPhone: user.phone }
    : null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function supportEmailHtml(name: string, subject: string, text: string, link: string): string {
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f7f8fa;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#101828">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;padding:28px">
    <p style="margin:0 0 20px;font-size:18px;font-weight:600">Room<span style="color:#d13b25">Bazar</span> <span style="font-size:12px;color:#98a2b3;font-weight:500">Support</span></p>
    <p style="margin:0 0 12px;font-size:14px">Hi ${escapeHtml(name)},</p>
    <p style="margin:0 0 16px;font-size:14px;white-space:pre-wrap">${escapeHtml(text)}</p>
    <p style="margin:0 0 20px;font-size:13px;color:#667085">Ticket: ${escapeHtml(subject)}</p>
    <a href="${escapeHtml(link)}" style="display:inline-block;background:#d13b25;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600">View and reply</a>
  </div>
</body></html>`;
}
