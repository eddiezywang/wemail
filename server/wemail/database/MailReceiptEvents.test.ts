import assert from "node:assert/strict";
import test from "node:test";
import type { MailMessage } from "../../../shared/wemail/mail.js";
import { createMailDatabase } from "./Database.js";
import { MailDatabaseWriter } from "./MailDatabaseWriter.js";
import { MailDatabaseQueryRepository } from "./MailDatabaseQueryRepository.js";
import { insertCanonicalTestAccount } from "./MailDatabase.test-support.js";

const timestamp = "2026-12-04T01:12:00.000Z";

function message(input: {
  uid: number;
  folder: string;
  messageId: string;
  subject?: string;
  report?: MailMessage["report"];
}): MailMessage {
  return {
    id: `acct-1:${input.folder}:17:${input.uid}`,
    accountId: "acct-1",
    folder: input.folder,
    messageId: input.messageId,
    from: { email: input.folder === "Sent Messages" ? "me@example.test" : "peer@example.test" },
    to: [{ email: input.folder === "Sent Messages" ? "peer@example.test" : "me@example.test" }],
    cc: [],
    bcc: [],
    subject: input.subject ?? "Hello",
    snippet: "",
    bodyText: "",
    receivedAt: timestamp,
    hasAttachments: false,
    attachments: [],
    ...(input.report ? { report: input.report } : {}),
    flags: { seen: false, flagged: false, answered: false, draft: false },
    sync: { uid: input.uid, uidValidity: 17, internalDate: timestamp },
  };
}

function writer() {
  const db = createMailDatabase(":memory:");
  insertCanonicalTestAccount(db, { id: "acct-1" });
  return { db, writer: new MailDatabaseWriter(db), queries: new MailDatabaseQueryRepository(db) };
}

test("receipt event round-trip: MDN correlates to the sent mail and idempotent re-syncs", () => {
  const { db, writer: w, queries } = writer();
  try {
    w.persistMetadata({
      accountId: "acct-1",
      origin: "manual",
      messages: [message({ uid: 1, folder: "Sent Messages", messageId: "<sent-1@example.test>", subject: "季度报告" })],
    });
    const mdn = message({
      uid: 2,
      folder: "INBOX",
      messageId: "<mdn-1@example.test>",
      subject: "已读：季度报告",
      report: { kind: "mdn", action: "displayed", originalMessageId: "SENT-1@example.test" },
    });
    w.persistMetadata({ accountId: "acct-1", origin: "manual", messages: [mdn] });

    const sent = db.prepare(`
      SELECT messages.id, messages.public_id FROM mail_messages messages
      JOIN mail_folders folders ON folders.id = messages.primary_folder_id
      WHERE folders.role = 'sent'
    `).get() as { id: bigint; public_id: string };
    const event = db.prepare("SELECT original_message_id, kind, action, source_message_id FROM mail_receipt_events").get() as {
      original_message_id: bigint;
      kind: string;
      action: string;
      source_message_id: bigint;
    };
    assert.equal(event.kind, "mdn");
    assert.equal(event.action, "displayed");
    assert.equal(event.original_message_id, sent.id);

    // Re-sync of the same receipt mail must not duplicate the event.
    w.persistMetadata({ accountId: "acct-1", origin: "manual", messages: [mdn] });
    assert.equal(db.prepare("SELECT COUNT(*) FROM mail_receipt_events").pluck().get(), 1n);

    // Sent list row surfaces the receipt; the report mail itself is hidden
    // from the default inbox list and its counts.
    const sentList = queries.list({ accountId: "acct-1", folder: "Sent Messages" });
    assert.equal(sentList.messages.length, 1);
    assert.equal(sentList.messages[0]!.id, sent.public_id);
    assert.deepEqual(sentList.messages[0]!.receipt, { action: "displayed", receivedAt: timestamp });

    // Default listings (no folder scope = every mail) keep the sent mail but
    // drop the suppressed report; the inbox route's folder=INBOX view drops it too.
    const inbox = queries.list({ accountId: "acct-1" });
    assert.deepEqual(inbox.messages.map((m) => m.id), [sent.public_id]);
    const inboxFolder = queries.list({ accountId: "acct-1", folder: "INBOX" });
    assert.equal(inboxFolder.messages.length, 0);
    assert.equal(inboxFolder.totalCount, 0);
    assert.equal(inboxFolder.unreadCount, 0);

    // The report row itself stays for audit (unique event per report mail).
    assert.equal(db.prepare("SELECT COUNT(*) FROM mail_messages").pluck().get(), 2n);

    const snapshot = queries.getSnapshot(sent.public_id);
    assert.deepEqual(snapshot.message?.receipt, { action: "displayed", receivedAt: timestamp });
  } finally {
    db.close();
  }
});

test("uncorrelated reports still record an event and stay out of the inbox", () => {
  const { db, writer: w, queries } = writer();
  try {
    w.persistMetadata({
      accountId: "acct-1",
      origin: "manual",
      messages: [
        message({ uid: 3, folder: "Sent Messages", messageId: "<sent-2@example.test>" }),
        message({
          uid: 4, folder: "INBOX", messageId: "<mdn-2@example.test>",
          report: { kind: "mdn", action: "deleted" },
        }),
      ],
    });
    const event = db.prepare("SELECT original_message_id, action FROM mail_receipt_events").get() as {
      original_message_id: bigint | null;
      action: string;
    };
    assert.equal(event.action, "deleted");
    assert.equal(event.original_message_id, null);
    // Suppressed from the inbox view; the sent mail remains listed.
    assert.deepEqual(
      queries.list({ accountId: "acct-1", folder: "INBOX" }).messages.map((m) => m.subject),
      [],
    );
    // No receipt surfaces on the sent row for a deleted (unread) MDN.
    const sentList = queries.list({ accountId: "acct-1", folder: "Sent Messages" });
    assert.equal(sentList.messages[0]!.receipt, undefined);
  } finally {
    db.close();
  }
});

test("DSN delivered/failed events pick the strongest status for the sent row", () => {
  const { db, writer: w, queries } = writer();
  try {
    w.persistMetadata({
      accountId: "acct-1",
      origin: "manual",
      messages: [
        message({ uid: 5, folder: "Sent Messages", messageId: "<sent-3@example.test>" }),
        message({
          uid: 6, folder: "INBOX", messageId: "<dsn-1@example.test>",
          report: { kind: "dsn", action: "delivered", originalMessageId: "sent-3@example.test" },
        }),
      ],
    });
    const sentList = queries.list({ accountId: "acct-1", folder: "Sent Messages" });
    assert.deepEqual(sentList.messages[0]!.receipt, { action: "delivered", receivedAt: timestamp });

    w.persistMetadata({
      accountId: "acct-1",
      origin: "manual",
      messages: [message({
        uid: 7, folder: "INBOX", messageId: "<dsn-2@example.test>",
        report: { kind: "dsn", action: "failed", originalMessageId: "sent-3@example.test" },
      })],
    });
    // failed outranks delivered (the actionable state).
    const updated = queries.list({ accountId: "acct-1", folder: "Sent Messages" });
    assert.equal(updated.messages[0]!.receipt?.action, "failed");
    // An MDN displayed would outrank both — recorded, mapping stays correct.
    w.persistMetadata({
      accountId: "acct-1",
      origin: "manual",
      messages: [message({
        uid: 8, folder: "INBOX", messageId: "<mdn-3@example.test>",
        report: { kind: "mdn", action: "displayed", originalMessageId: "sent-3@example.test" },
      })],
    });
    assert.equal(queries.list({ accountId: "acct-1", folder: "Sent Messages" }).messages[0]!.receipt?.action, "displayed");
  } finally {
    db.close();
  }
});

test("requestReadReceipt survives draft save, outbox enqueue, and claim", () => {
  const { db, writer: w } = writer();
  try {
    const saved = w.saveDraft({
      accountId: "acct-1",
      to: [{ email: "peer@example.test" }],
      subject: "回执",
      bodyText: "body",
      bodyHtml: "<p>body</p>",
      requestReadReceipt: true,
    });
    assert.equal(saved.value.requestReadReceipt, true);
    w.enqueueSend({
      accountId: "acct-1",
      draftId: saved.value.id,
      to: [{ email: "peer@example.test" }],
      subject: "回执",
      bodyText: "body",
      bodyHtml: "<p>body</p>",
      requestReadReceipt: true,
      idempotencyKey: "send-receipt-1",
    });
    const claimed = w.claimSend("acct-1", "owner-1");
    assert.equal(claimed?.draft.requestReadReceipt, true);
    // Different flag under the same idempotency key is a conflict.
    assert.throws(() => w.enqueueSend({
      accountId: "acct-1",
      draftId: saved.value.id,
      to: [{ email: "peer@example.test" }],
      subject: "回执",
      bodyText: "body",
      bodyHtml: "<p>body</p>",
      idempotencyKey: "send-receipt-1",
    }), /idempotency-key-conflict/);
  } finally {
    db.close();
  }
});
