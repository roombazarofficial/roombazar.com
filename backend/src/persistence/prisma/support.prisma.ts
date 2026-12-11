import { Injectable } from "@nestjs/common";
import type {
  SupportTicket as TicketRow,
  SupportTicketMessage as MessageRow,
} from "@prisma/client";
import type {
  SupportChannel,
  SupportSenderRole,
  SupportTicket,
  SupportTicketMessage,
  SupportTicketStatus,
} from "src/domain/support.entity";
import type {
  AddSupportMessageInput,
  CreateTicketInput,
  SupportRepository,
} from "src/persistence/ports/support.repository";
import { PrismaService } from "./prisma.service";
import { isValidObjectId } from "./mappers";

@Injectable()
export class PrismaSupportRepository implements SupportRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateTicketInput): Promise<SupportTicket> {
    const row = await this.prisma.supportTicket.create({
      data: {
        customerId: input.customerId,
        listingId: input.listingId,
        subject: input.subject,
        category: input.category,
        messages: {
          create: {
            senderId: input.customerId,
            senderRole: "customer",
            channel: "customer",
            text: input.firstMessage,
          },
        },
      },
    });

    return toTicket(row);
  }

  async findById(id: string): Promise<SupportTicket | null> {
    if (!isValidObjectId(id)) return null;
    const row = await this.prisma.supportTicket.findUnique({ where: { id } });
    return row ? toTicket(row) : null;
  }

  async listForUser(userId: string): Promise<SupportTicket[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: { OR: [{ customerId: userId }, { listerId: userId }] },
      orderBy: { lastMessageAt: "desc" },
    });
    return rows.map(toTicket);
  }

  async listInvolvingUser(userId: string): Promise<SupportTicket[]> {
    return this.listForUser(userId);
  }

  async listForAdmin(status: SupportTicketStatus | null): Promise<SupportTicket[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: status ? { status } : {},
      orderBy: { lastMessageAt: "desc" },
      take: 500,
    });
    return rows.map(toTicket);
  }

  async countByStatus(): Promise<Record<SupportTicketStatus, number>> {
    const groups = await this.prisma.supportTicket.groupBy({
      by: ["status"],
      _count: { _all: true },
    });
    const counts: Record<SupportTicketStatus, number> = {
      open: 0,
      inprogress: 0,
      closed: 0,
    };
    for (const group of groups) counts[group.status] = group._count._all;
    return counts;
  }

  async update(
    id: string,
    patch: Partial<
      Pick<SupportTicket, "status" | "listerId" | "closedAt" | "closedById">
    >,
  ): Promise<SupportTicket> {
    const row = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        ...(patch.status !== undefined && { status: patch.status }),
        ...(patch.listerId !== undefined && { listerId: patch.listerId }),
        ...(patch.closedAt !== undefined && {
          closedAt: patch.closedAt ? new Date(patch.closedAt) : null,
        }),
        ...(patch.closedById !== undefined && { closedById: patch.closedById }),
      },
    });
    return toTicket(row);
  }

  async addMessage(input: AddSupportMessageInput): Promise<SupportTicketMessage> {
    const [row] = await this.prisma.$transaction([
      this.prisma.supportTicketMessage.create({
        data: {
          ticketId: input.ticketId,
          senderId: input.senderId,
          senderRole: input.senderRole,
          channel: input.channel,
          text: input.text,
        },
      }),
      this.prisma.supportTicket.update({
        where: { id: input.ticketId },
        data: { lastMessageAt: new Date() },
      }),
    ]);
    return toMessage(row);
  }

  async listMessages(
    ticketId: string,
    channel?: SupportChannel,
  ): Promise<SupportTicketMessage[]> {
    const rows = await this.prisma.supportTicketMessage.findMany({
      where: { ticketId, ...(channel && { channel }) },
      orderBy: { createdAt: "asc" },
    });
    return rows.map(toMessage);
  }
}

function toTicket(row: TicketRow): SupportTicket {
  return {
    id: row.id,
    customerId: row.customerId,
    listingId: row.listingId ?? null,
    listerId: row.listerId ?? null,
    subject: row.subject,
    category: row.category,
    status: row.status,
    closedAt: row.closedAt?.toISOString() ?? null,
    closedById: row.closedById ?? null,
    lastMessageAt: row.lastMessageAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toMessage(row: MessageRow): SupportTicketMessage {
  return {
    id: row.id,
    ticketId: row.ticketId,
    senderId: row.senderId,
    senderRole: row.senderRole as SupportSenderRole,
    channel: row.channel,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
  };
}
