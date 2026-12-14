import Link from "next/link";
import { currentUser, serverGet } from "@/lib/api/server";
import { StatusBadge } from "@/components/statusbadge";
import { ActivityForm } from "@/components/activityform";
import { AssignForm } from "@/components/assignform";
import { DeleteLeadButton } from "@/components/deleteleadbutton";
import { DocumentThumb } from "@/components/documentthumb";
import { LeadPhoto } from "@/components/leadphoto";
import { WorkMeter } from "@/components/workmeter";
import { PlanForm } from "@/components/planpicker";
import { buttonStyles } from "@/components/ui/button";
import { cloudinaryUrl, fileHref } from "@/lib/cloudinary";
import {
  DOCUMENT_KIND_LABEL,
  FOLLOW_UP_STATUSES,
  KIND_LABEL,
  PAYMENT_LABEL,
  STATUS_LABEL,
  TYPE_LABEL,
  formatDate,
  formatDateTime,
  formatRupees,
  isOverdue,
} from "@/lib/format";
import { commissionRule, planLocked, planMoney } from "@/lib/plans";
import { isLeadAdmin, type Activity, type Lead, type LeadPlan, type TeamMember } from "@/types/lead";

export const metadata = { title: "Lead" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  const admin = user ? isLeadAdmin(user) : false;
  const [{ lead, activities }, agents, plans] = await Promise.all([
    serverGet<{ lead: Lead; activities: Activity[] }>(`/restaurant-leads/${id}`),
    admin ? serverGet<TeamMember[]>("/lead-agents") : Promise.resolve(null),
    serverGet<LeadPlan[]>("/lead-plans"),
  ]);

  const followsUp = FOLLOW_UP_STATUSES.includes(lead.status);
  const working = lead.status === "open" || lead.status === "closed";
  const payments = activities.filter((activity) => activity.kind === "progress" && activity.depositAmount);
  const address = [lead.address, lead.area, lead.city, lead.pincode].filter(Boolean).join(", ");
  const mapUrl =
    lead.latitude != null && lead.longitude != null
      ? `https://www.google.com/maps?q=${lead.latitude},${lead.longitude}`
      : address
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lead.restaurantName} ${address}`)}`
        : null;
  const hasOwner = Boolean(lead.ownerName || lead.contactPhone || lead.altPhone || lead.email);
  const processHref = `/leads/${lead.id}/process`;
  const editHref = `/leads/${lead.id}/edit`;
  const money = lead.plan ? planMoney(lead.plan, lead.depositTotal) : null;
  // An owner who said no needs no plan, unless one was already recorded.
  const showPlan = lead.plan !== null || lead.status !== "notinterested";
  const earner = user && lead.agentId === user.id ? "You earn" : `${lead.agentName} earns`;

  return (
    <div className="space-y-6">
      <Link href="/leads" className="text-sm text-ink-muted hover:text-ink">
        ← All leads
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight break-words text-ink">{lead.restaurantName}</h1>
          <p className="text-sm text-ink-muted">
            {[lead.restaurantType && TYPE_LABEL[lead.restaurantType], lead.cuisine].filter(Boolean).join(" · ") ||
              "Type not recorded"}
          </p>
          <div className="mt-2">
            <StatusBadge status={lead.status} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {lead.status === "open" && (
            <Link href={processHref} className={buttonStyles({ size: "sm" })}>
              Process
            </Link>
          )}
          {lead.status !== "notinterested" && (
            <Link href={`/leads/${lead.id}/quotation`} className={buttonStyles({ size: "sm", variant: "secondary" })}>
              Quotation
            </Link>
          )}
          <Link href={editHref} className={buttonStyles({ size: "sm", variant: "secondary" })}>
            Edit
          </Link>
          {admin && <DeleteLeadButton leadId={lead.id} name={lead.restaurantName} />}
        </div>
      </div>

      {lead.photoUrls.length > 0 && (
        <section
          aria-label="Photos"
          className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0"
        >
          {lead.photoUrls.map((url, index) => (
            <a
              key={url}
              href={cloudinaryUrl(url, 1600)}
              target="_blank"
              rel="noreferrer"
              className="relative block aspect-[4/3] w-60 shrink-0 snap-start overflow-hidden rounded-card border border-line bg-surface-sunken sm:w-auto"
            >
              <LeadPhoto
                src={url}
                alt={`${lead.restaurantName}, photo ${index + 1}`}
                sizes="(min-width: 640px) 25vw, 15rem"
                priority={index === 0}
              />
            </a>
          ))}
        </section>
      )}

      {/*
        Three grid items. On a desktop the aside takes the right column beside
        both the others; on a phone they stack in order, so the status box an
        agent needs at the restaurant comes before the long history.
      */}
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 space-y-6 lg:col-start-1">
          {showPlan && (
            <Card title={lead.plan ? `${lead.plan.name} plan` : "Plan"} plain>
              {lead.plan && money ? (
                <dl className="mb-4 space-y-2">
                  <Row
                    label={lead.plan.monthlyPrice > 0 ? "One-time price" : "Price"}
                    value={<span className="font-semibold tabular-nums">{formatRupees(lead.plan.price)}</span>}
                  />
                  {lead.plan.monthlyPrice > 0 && (
                    <Row
                      label="Every month"
                      value={
                        <span>
                          <span className="font-semibold tabular-nums">{formatRupees(lead.plan.monthlyPrice)}</span>
                          <span className="text-ink-muted"> · SEO & digital marketing</span>
                        </span>
                      }
                    />
                  )}
                  <Row
                    label={`Advance (${lead.plan.advancePercent}%)`}
                    value={
                      <>
                        <span className="tabular-nums">{formatRupees(money.advance)}</span>
                        {money.advanceDue === 0 ? (
                          <span className="font-medium text-success"> · received ✓</span>
                        ) : (
                          <span className="font-medium text-warning"> · {formatRupees(money.advanceDue)} still due</span>
                        )}
                      </>
                    }
                  />
                  <Row label="Received" value={<span className="tabular-nums">{formatRupees(lead.depositTotal)}</span>} />
                  <Row
                    label="Balance"
                    value={money.balance === 0 ? "Paid in full" : <span className="tabular-nums">{formatRupees(money.balance)}</span>}
                  />
                  <Row
                    label="Commission"
                    value={
                      <>
                        {earner} <span className="font-semibold tabular-nums">{formatRupees(money.commission)}</span>
                        <span className="text-ink-muted">
                          {" "}
                          · {commissionRule(lead.plan)}
                          {lead.status === "closed" && lead.closedAt
                            ? `, earned ${formatDate(lead.closedAt)}`
                            : ", when the lead closes"}
                        </span>
                      </>
                    }
                  />
                  <Row label="Chosen" value={formatDate(lead.plan.chosenAt)} />
                </dl>
              ) : (
                <p className="mb-3 text-sm text-ink-muted">
                  No plan chosen yet. Pick the one the owner takes;{" "}
                  <Link href="/plans" className="font-medium text-brand-700 underline">
                    compare the plans
                  </Link>
                  .
                </p>
              )}
              <PlanForm leadId={lead.id} plans={plans} current={lead.plan} locked={!admin && planLocked(lead)} />
            </Card>
          )}

          {working && (
            <Card title={lead.status === "open" ? "Work in progress" : "Work finished"} plain>
              <div className="space-y-4">
                <WorkMeter value={lead.workProgress} />
                <dl className="space-y-2">
                  <Row label="Deposits" value={<span className="font-semibold">{formatRupees(lead.depositTotal)}</span>} />
                  {lead.openedAt && <Row label="Work started" value={formatDate(lead.openedAt)} />}
                  {lead.closedAt && <Row label="Finished" value={formatDate(lead.closedAt)} />}
                </dl>

                {payments.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold text-ink-muted">Payments</h3>
                    <ul className="divide-y divide-line rounded-control border border-line">
                      {payments.map((payment) => (
                        <li key={payment.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
                          <span className="font-semibold tabular-nums text-ink">
                            {formatRupees(payment.depositAmount ?? 0)}
                            {payment.paymentMethod && (
                              <span className="font-normal text-ink-muted"> · {PAYMENT_LABEL[payment.paymentMethod]}</span>
                            )}
                          </span>
                          <span className="text-xs text-ink-muted">
                            {formatDateTime(payment.createdAt)} · {payment.agentName}
                            {payment.receiptUrl && (
                              <>
                                {" · "}
                                <a href={fileHref(payment.receiptUrl)} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                                  Receipt
                                </a>
                              </>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {lead.status === "open" && (
                  <Link href={processHref} className={buttonStyles({ size: "sm", fullWidth: true })}>
                    Process: update the work or add a deposit
                  </Link>
                )}
              </div>
            </Card>
          )}

          <Card title="Owner">
            {hasOwner ? (
              <>
                {lead.ownerName && <Row label="Name" value={lead.ownerName} />}
                {lead.contactPhone && (
                  <Row label="Mobile" value={<a className="text-brand-700 underline" href={`tel:+91${lead.contactPhone}`}>{lead.contactPhone}</a>} />
                )}
                {lead.altPhone && (
                  <Row label="Alternate" value={<a className="text-brand-700 underline" href={`tel:+91${lead.altPhone}`}>{lead.altPhone}</a>} />
                )}
                {lead.email && (
                  <Row label="Email" value={<a className="text-brand-700 underline" href={`mailto:${lead.email}`}>{lead.email}</a>} />
                )}
                {lead.contactPhone && (
                  <div className="flex gap-2 pt-2">
                    <a href={`tel:+91${lead.contactPhone}`} className={buttonStyles({ size: "sm" })}>
                      📞 Call
                    </a>
                    <a
                      href={`https://wa.me/91${lead.contactPhone}`}
                      target="_blank"
                      rel="noreferrer"
                      className={buttonStyles({ size: "sm", variant: "secondary" })}
                    >
                      WhatsApp
                    </a>
                  </div>
                )}
              </>
            ) : (
              <Missing href={editHref}>No owner details yet.</Missing>
            )}
          </Card>

          <Card title="Restaurant">
            {address ? <Row label="Address" value={address} /> : <Missing href={editHref}>No address yet.</Missing>}
            {lead.seatingCapacity != null && <Row label="Seats" value={lead.seatingCapacity} />}
            {mapUrl && (
              <Row
                label="Map"
                value={
                  <a className="text-brand-700 underline" href={mapUrl} target="_blank" rel="noreferrer">
                    {lead.latitude != null ? "Open tagged location" : "Search on map"}
                  </a>
                }
              />
            )}
          </Card>

          {/* Leads no longer collect documents; ones saved earlier still show. */}
          {lead.documents.length > 0 && (
            <Card title={`Documents (${lead.documents.length})`} plain>
                <ul className="-my-2 divide-y divide-line">
                  {lead.documents.map((document) => (
                    <li key={document.url} className="flex items-center gap-3 py-2">
                      <DocumentThumb url={document.url} />
                      <div className="min-w-0 flex-1">
                        <a
                          href={fileHref(document.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium text-brand-700 underline-offset-2 hover:underline"
                        >
                          {DOCUMENT_KIND_LABEL[document.kind]}
                        </a>
                        <p className="truncate text-xs text-ink-muted">
                          {document.name} · {document.uploadedByName ?? "Unknown"}, {formatDate(document.uploadedAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
            </Card>
          )}

          <Card title="Pipeline">
            <Row label="Status" value={STATUS_LABEL[lead.status]} />
            {followsUp && (
              <Row
                label="Next follow-up"
                value={
                  <span className={isOverdue(lead.nextFollowUpAt) ? "font-semibold text-danger" : ""}>
                    {formatDate(lead.nextFollowUpAt)}
                  </span>
                }
              />
            )}
            {lead.notInterestedReason && <Row label="Reason" value={lead.notInterestedReason} />}
            <Row label="Assigned to" value={lead.agentName} />
            <Row label="Added" value={`${formatDate(lead.createdAt)}${lead.createdByName ? ` by ${lead.createdByName}` : ""}`} />
            {lead.notes && <Row label="Notes" value={<span className="whitespace-pre-line">{lead.notes}</span>} />}
          </Card>

        </div>

        <aside className="space-y-6 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          {admin && agents && user && (
            <Card title="Assign" plain>
              <AssignForm
                leadId={lead.id}
                current={{ id: lead.agentId, name: lead.agentName }}
                agents={agents}
                me={{ id: user.id, name: user.name }}
              />
            </Card>
          )}
          <Card title="Update status" plain>
            <ActivityForm leadId={lead.id} currentStatus={lead.status} />
          </Card>
        </aside>

        <section className="min-w-0 lg:col-start-1">
          <h2 className="mb-3 text-base font-semibold text-ink">History</h2>
          {activities.length === 0 ? (
            <p className="text-sm text-ink-muted">No visits, calls or work updates logged yet.</p>
          ) : (
            <ol className="space-y-3 border-l-2 border-line pl-4">
              {activities.map((activity) => (
                <li key={activity.id} className="relative">
                  <span aria-hidden className="absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full bg-brand-600" />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <span className="font-semibold text-ink">{KIND_LABEL[activity.kind]}</span>
                    <span>{formatDateTime(activity.createdAt)}</span>
                    <span>· {activity.agentName}</span>
                    <StatusBadge status={activity.outcome} />
                  </div>
                  {activity.kind === "progress" && (
                    <p className="mt-1 text-sm text-ink">
                      Work {activity.progress ?? 0}% done
                      {activity.depositAmount ? (
                        <>
                          {" · "}
                          {formatRupees(activity.depositAmount)}
                          {activity.paymentMethod && ` by ${PAYMENT_LABEL[activity.paymentMethod]}`}
                        </>
                      ) : null}
                      {activity.receiptUrl && (
                        <>
                          {" · "}
                          <a href={fileHref(activity.receiptUrl)} target="_blank" rel="noreferrer" className="text-brand-700 underline">
                            Receipt
                          </a>
                        </>
                      )}
                    </p>
                  )}
                  {activity.note && <p className="mt-1 whitespace-pre-line text-sm text-ink">{activity.note}</p>}
                  {activity.latitude != null && (
                    <a
                      className="text-xs text-brand-700 underline"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.google.com/maps?q=${activity.latitude},${activity.longitude}`}
                    >
                      📍 Visit location
                    </a>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function Card({ title, children, plain }: { title: string; children: React.ReactNode; plain?: boolean }) {
  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-card">
      <h2 className="mb-3 text-sm font-semibold text-ink">{title}</h2>
      {plain ? children : <dl className="space-y-2">{children}</dl>}
    </section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{value}</dd>
    </div>
  );
}

/** Inside a <dl>, so it is a description pair like every other row. */
function Missing({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <div className="text-sm">
      <dt className="sr-only">Missing</dt>
      <dd className="text-ink-muted">
        {children}{" "}
        <Link href={href} className="font-medium text-brand-700 underline">
          Add it
        </Link>
      </dd>
    </div>
  );
}
