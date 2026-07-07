import Link from "next/link";
import { prisma, type Prisma } from "@legalos/db";
import { requireUser } from "@/lib/rbac";
import { allowedRecipients, markThreadRead, sendMessage } from "@/lib/message-actions";
import { Card, EmptyState, PageHeader, SubmitButton, inputCls } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

function initials(first: string, last: string): string {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export default async function MessagesPage(props: {
  searchParams: Promise<{ with?: string }>;
}) {
  const user = await requireUser("message.use");
  const { with: withId } = await props.searchParams;

  const recipientIds = await allowedRecipients(user);
  const contacts = await prisma.user.findMany({
    where: { id: { in: recipientIds }, active: true },
    orderBy: [{ role: "asc" }, { firstName: "asc" }],
  });

  const unread = await prisma.message.groupBy({
    by: ["senderId"],
    where: { receiverId: user.id, readAt: null },
    _count: { _all: true },
  });
  const unreadBySender = Object.fromEntries(unread.map((u) => [u.senderId, u._count._all]));

  const activeContact = withId ? contacts.find((c) => c.id === withId) : undefined;

  let thread: Prisma.MessageGetPayload<{ include: { sender: true } }>[] = [];
  if (activeContact) {
    thread = await prisma.message.findMany({
      where: {
        OR: [
          { senderId: user.id, receiverId: activeContact.id },
          { senderId: activeContact.id, receiverId: user.id },
        ],
      },
      include: { sender: true },
      orderBy: { createdAt: "asc" },
      take: 200,
    });
    await markThreadRead(user.id, activeContact.id);
  }

  return (
    <>
      <PageHeader title="Messages" subtitle="Conversations stay inside the firm workspace." />

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        {/* ── contacts ── */}
        <Card className="h-fit">
          {contacts.length === 0 ? (
            <EmptyState>No contacts available yet.</EmptyState>
          ) : (
            <ul className="stagger-list divide-y divide-slate-50">
              {contacts.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/messages?with=${c.id}`}
                    className={`flex items-center gap-3 px-5 py-3.5 transition-colors duration-200 ${
                      c.id === withId ? "bg-azure-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-azure-500 to-azure-700 text-xs font-extrabold text-white">
                      {initials(c.firstName, c.lastName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-extrabold text-navy-900">
                        {c.firstName} {c.lastName}
                      </div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-mute-400">
                        {c.role}
                      </div>
                    </div>
                    {unreadBySender[c.id] > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-tile-red px-1.5 text-[10px] font-extrabold text-white">
                        {unreadBySender[c.id]}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* ── thread ── */}
        <Card className="flex min-h-[460px] flex-col">
          {!activeContact ? (
            <EmptyState>Select a conversation to start messaging.</EmptyState>
          ) : (
            <>
              <div className="border-b border-slate-100 px-6 py-4 text-[17px] font-extrabold tracking-tight text-navy-900">
                {activeContact.firstName} {activeContact.lastName}
                <span className="ml-2 text-[11px] font-bold uppercase tracking-wide text-mute-400">
                  {activeContact.role}
                </span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto px-6 py-5">
                {thread.length === 0 ? (
                  <p className="text-center text-sm font-semibold text-mute-300">
                    No messages yet — say salaam. 👋
                  </p>
                ) : (
                  thread.map((m) => {
                    const mine = m.senderId === user.id;
                    return (
                      <div key={m.id} className={`anim-fade-up flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[70%] rounded-2xl px-4 py-2.5 text-sm font-semibold ${
                            mine
                              ? "rounded-br-md bg-azure-500 text-white"
                              : "rounded-bl-md bg-slate-100 text-navy-900"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <div className={`mt-1 text-[10px] font-bold ${mine ? "text-white/70" : "text-mute-400"}`}>
                            {fmtDateTime(m.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form action={sendMessage} className="flex gap-3 border-t border-slate-100 px-6 py-4">
                <input type="hidden" name="receiverId" value={activeContact.id} />
                <input
                  name="body"
                  required
                  maxLength={4000}
                  placeholder="Write a message…"
                  autoComplete="off"
                  className={inputCls}
                />
                <SubmitButton>Send</SubmitButton>
              </form>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
