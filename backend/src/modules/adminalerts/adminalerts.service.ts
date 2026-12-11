import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from "src/persistence/ports/users.repository";
import type { User } from "src/domain/user.entity";
import { MailService } from "src/modules/mail/mail.service";
import { NotificationService } from "src/modules/notifications/notifications.service";

export type AdminAlertEvent =
  | { kind: "signup"; user: User }
  | { kind: "login"; user: User; userAgent: string | null; ipAddress: string | null }
  | { kind: "selfdelete"; user: User }
  | { kind: "admindelete"; user: User; admin: User }
  | { kind: "listingsubmitted"; owner: User; listingId: string; title: string }
  | { kind: "ticketopened"; customer: User; ticketId: string; subject: string; text: string }
  | {
      kind: "ticketreply";
      sender: User;
      role: "customer" | "lister";
      ticketId: string;
      subject: string;
      text: string;
    };

interface Rendered {
  subject: string;
  heading: string;
  rows: [label: string, value: string][];
  /** Path inside the admin console the alert links to. */
  path: string;
}

/**
 * Tells the RoomBazar team when something happens on the site: a new
 * registration, a login, an account deletion, a listing waiting for approval.
 *
 * Each alert goes out two ways:
 *  - email, to every super admin and to the addresses in ADMIN_ALERT_EMAILS
 *    (the official company inbox);
 *  - Firebase push, to every super admin who has allowed notifications.
 *
 * Alerts are fire-and-forget. A mail or push failure is logged and never
 * fails the action that caused it: nobody should be unable to sign in because
 * the alert email bounced.
 */
@Injectable()
export class AdminAlertsService {
  private readonly logger = new Logger(AdminAlertsService.name);
  private readonly extraEmails: string[];
  private readonly consoleUrl: string;

  constructor(
    config: ConfigService,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    private readonly mail: MailService,
    private readonly notifications: NotificationService,
  ) {
    this.extraEmails = (config.get<string>("ADMIN_ALERT_EMAILS") ?? "")
      .split(",")
      .map((address) => address.trim().toLowerCase())
      .filter(Boolean);
    this.consoleUrl = (
      config.get<string>("ADMIN_CONSOLE_URL") ?? "https://manage.roombazar.com"
    ).replace(/\/+$/, "");
  }

  /** Sends the alert in the background; returns immediately. */
  notify(event: AdminAlertEvent): void {
    void this.deliver(event).catch((error: unknown) => {
      this.logger.error(
        `Admin alert "${event.kind}" failed: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    });
  }

  private async deliver(event: AdminAlertEvent): Promise<void> {
    const admins = await this.users.findByRole("superadmin");
    const rendered = render(event);
    const link = `${this.consoleUrl}${rendered.path}`;

    const recipients = [
      ...new Set([
        ...admins.map((admin) => admin.email.toLowerCase()),
        ...this.extraEmails,
      ]),
    ];

    const jobs: Promise<unknown>[] = [];

    if (recipients.length > 0) {
      jobs.push(
        this.mail.send({
          to: recipients,
          subject: `[RoomBazar] ${rendered.subject}`,
          html: html(rendered, link),
          text: text(rendered, link),
        }),
      );
    }

    if (admins.length > 0 && this.notifications.enabled) {
      jobs.push(
        this.notifications.sendToUsers(
          admins.map((admin) => admin.id),
          {
            title: rendered.subject,
            body: rendered.rows.map(([, value]) => value).slice(0, 2).join(" · "),
            data: { type: "SYSTEM_NOTIFICATION", url: link },
          },
        ),
      );
    }

    const results = await Promise.allSettled(jobs);
    for (const result of results) {
      if (result.status === "rejected") {
        this.logger.warn(
          `Admin alert "${event.kind}" partly failed: ${
            result.reason instanceof Error ? result.reason.message : "unknown error"
          }`,
        );
      }
    }
  }
}

function when(): string {
  return new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function person(user: User): [string, string][] {
  return [
    ["Name", user.name],
    ["Email", user.email],
    ["Phone", user.phone ?? "Not added"],
  ];
}

function render(event: AdminAlertEvent): Rendered {
  switch (event.kind) {
    case "signup":
      return {
        subject: `New registration: ${event.user.name}`,
        heading: "A new account was created",
        rows: [...person(event.user), ["Time", when()]],
        path: `/users/${event.user.id}`,
      };
    case "login":
      return {
        subject: `Login: ${event.user.name}`,
        heading: "A user signed in",
        rows: [
          ...person(event.user),
          ["Device", event.userAgent ?? "Unknown"],
          ["IP address", event.ipAddress ?? "Unknown"],
          ["Time", when()],
        ],
        path: `/users/${event.user.id}`,
      };
    case "selfdelete":
      return {
        subject: `Account deleted: ${event.user.name}`,
        heading: "A user deleted their own account",
        rows: [...person(event.user), ["Time", when()]],
        path: "/users",
      };
    case "admindelete":
      return {
        subject: `Account deleted: ${event.user.name}`,
        heading: "A super admin deleted an account",
        rows: [
          ...person(event.user),
          ["Deleted by", `${event.admin.name} (${event.admin.email})`],
          ["Time", when()],
        ],
        path: "/audit-log",
      };
    case "listingsubmitted":
      return {
        subject: `New listing to approve: ${event.title}`,
        heading: "A listing is waiting for approval",
        rows: [
          ["Listing", event.title],
          ["Owner", `${event.owner.name} (${event.owner.email})`],
          ["Owner phone", event.owner.phone ?? "Not added"],
          ["Time", when()],
        ],
        path: `/approvals/${event.listingId}`,
      };
    case "ticketopened":
      return {
        subject: `New support ticket: ${event.subject}`,
        heading: "A customer raised a support ticket",
        rows: [
          ["Subject", event.subject],
          ...person(event.customer),
          ["Message", event.text],
          ["Time", when()],
        ],
        path: `/support/${event.ticketId}`,
      };
    case "ticketreply":
      return {
        subject: `Support reply from ${event.role}: ${event.subject}`,
        heading: `The ${event.role} replied on a support ticket`,
        rows: [
          ["Subject", event.subject],
          ["From", `${event.sender.name} (${event.sender.email})`],
          ["Message", event.text],
          ["Time", when()],
        ],
        path: `/support/${event.ticketId}`,
      };
  }
}

function escape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function html(rendered: Rendered, link: string): string {
  const rows = rendered.rows
    .map(
      ([label, value]) => `<tr>
        <td style="padding:6px 12px 6px 0;font-size:13px;color:#667085;white-space:nowrap;vertical-align:top">${escape(label)}</td>
        <td style="padding:6px 0;font-size:14px;color:#101828;word-break:break-word">${escape(value)}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f7f8fa;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#101828">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;padding:28px">
    <p style="margin:0 0 20px;font-size:18px;font-weight:600">Room<span style="color:#d13b25">Bazar</span> <span style="font-size:12px;color:#98a2b3;font-weight:500">Admin alert</span></p>
    <h1 style="margin:0 0 16px;font-size:20px;font-weight:600">${escape(rendered.heading)}</h1>
    <table style="border-collapse:collapse;width:100%">${rows}</table>
    <p style="margin:24px 0 0"><a href="${escape(link)}" style="display:inline-block;background:#d13b25;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600">Open in admin console</a></p>
  </div>
</body></html>`;
}

function text(rendered: Rendered, link: string): string {
  return [
    rendered.heading,
    "",
    ...rendered.rows.map(([label, value]) => `${label}: ${value}`),
    "",
    `Open in admin console: ${link}`,
  ].join("\n");
}
