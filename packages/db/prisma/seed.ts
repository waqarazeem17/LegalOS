import { PrismaClient, CaseEventType, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function daysFromNow(days: number, hour = 10): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d;
}

async function main() {
  console.log("Seeding demo firm…");

  await prisma.firmSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      name: "Demo Law Associates",
      address: "Suite 12, Turner Road, Lahore",
      phone: "+92 42 1234567",
      email: "info@demolaw.pk",
    },
  });

  const password = await bcrypt.hash("demo1234", 10);

  const [partner, senior, associate, paralegal] = await Promise.all(
    (
      [
        ["partner@demo.pk", "Barrister Ayesha Malik", Role.PARTNER],
        ["senior@demo.pk", "Adv. Bilal Sheikh", Role.SENIOR_LAWYER],
        ["associate@demo.pk", "Adv. Sara Qureshi", Role.ASSOCIATE],
        ["paralegal@demo.pk", "Hamza Tariq", Role.PARALEGAL],
      ] as const
    ).map(([email, name, role]) =>
      prisma.user.upsert({
        where: { email },
        update: {},
        create: { email, name, role, passwordHash: password, phone: "+923001234567" },
      })
    )
  );

  const clientA = await prisma.client.create({
    data: {
      name: "ABC Textiles (Pvt) Ltd",
      type: "COMPANY",
      email: "legal@abctextiles.pk",
      phone: "+92 42 5551234",
      whatsapp: "+923215551234",
      address: "Industrial Estate, Kot Lakhpat, Lahore",
    },
  });

  const clientB = await prisma.client.create({
    data: {
      name: "Muhammad Ahmed Khan",
      type: "INDIVIDUAL",
      cnic: "35202-1234567-1",
      phone: "+923009876543",
      whatsapp: "+923009876543",
      address: "House 45, Model Town, Lahore",
    },
  });

  const clientC = await prisma.client.create({
    data: {
      name: "Fatima Noor",
      type: "INDIVIDUAL",
      cnic: "35201-7654321-2",
      phone: "+923334445555",
    },
  });

  // ── Case 1: civil / breach of contract ────────────────────────────
  const case1 = await prisma.case.create({
    data: {
      caseNumber: "DLA-2026-001",
      courtCaseNumber: "CS-482/2026",
      title: "ABC Textiles vs XYZ Traders — Recovery of Rs. 25M",
      type: "CIVIL",
      status: "ACTIVE",
      court: "Civil Court, Lahore",
      judge: "Mr. Imran Baig",
      city: "Lahore",
      description:
        "Suit for recovery of Rs. 25,000,000 for breach of supply contract dated 12-01-2025.",
      opposingParty: "XYZ Traders",
      opposingCounsel: "Adv. Naveed Anjum",
      filedAt: new Date("2026-02-10"),
      clientId: clientA.id,
      assignments: {
        create: [
          { userId: partner.id, lead: true },
          { userId: associate.id },
        ],
      },
    },
  });

  await prisma.caseEvent.createMany({
    data: [
      { caseId: case1.id, type: CaseEventType.CASE_OPENED, title: "Case opened", date: new Date("2026-02-05"), createdById: partner.id },
      { caseId: case1.id, type: CaseEventType.PETITION_FILED, title: "Plaint filed in Civil Court Lahore", date: new Date("2026-02-10"), createdById: associate.id },
      { caseId: case1.id, type: CaseEventType.HEARING, title: "First hearing — summons issued", date: new Date("2026-03-15"), createdById: associate.id },
      { caseId: case1.id, type: CaseEventType.EVIDENCE_SUBMITTED, title: "Supply contract & invoices exhibited", date: new Date("2026-05-20"), createdById: paralegal.id },
    ],
  });

  await prisma.hearing.createMany({
    data: [
      { caseId: case1.id, date: daysFromNow(0, 11), court: "Civil Court, Lahore", judge: "Mr. Imran Baig", purpose: "Arguments on interim injunction", assignedToId: partner.id },
      { caseId: case1.id, date: daysFromNow(14, 10), court: "Civil Court, Lahore", judge: "Mr. Imran Baig", purpose: "Evidence of plaintiff", assignedToId: associate.id },
    ],
  });

  await prisma.deadline.createMany({
    data: [
      { caseId: case1.id, title: "File rejoinder to written statement", type: "FILING", dueAt: daysFromNow(5, 17), remindDaysBefore: 3 },
      { caseId: case1.id, title: "Submit list of witnesses", type: "COURT_DIRECTION", dueAt: daysFromNow(10, 17) },
    ],
  });

  // ── Case 2: criminal / bail ───────────────────────────────────────
  const case2 = await prisma.case.create({
    data: {
      caseNumber: "DLA-2026-002",
      courtCaseNumber: "BA-119/2026",
      title: "Bail Application — Muhammad Ahmed Khan (FIR 233/2026)",
      type: "CRIMINAL",
      status: "ACTIVE",
      court: "Sessions Court, Lahore",
      judge: "Mr. Khalid Mehmood",
      city: "Lahore",
      description: "Post-arrest bail under s.497 CrPC. FIR 233/2026, PS Model Town, u/s 420/468 PPC.",
      opposingParty: "The State",
      filedAt: new Date("2026-06-01"),
      clientId: clientB.id,
      assignments: {
        create: [{ userId: senior.id, lead: true }, { userId: paralegal.id }],
      },
    },
  });

  await prisma.caseEvent.createMany({
    data: [
      { caseId: case2.id, type: CaseEventType.FIR_REGISTERED, title: "FIR 233/2026 registered at PS Model Town", date: new Date("2026-05-25") },
      { caseId: case2.id, type: CaseEventType.BAIL_APPLICATION, title: "Post-arrest bail application filed", date: new Date("2026-06-01"), createdById: senior.id },
      { caseId: case2.id, type: CaseEventType.HEARING, title: "Notice issued to prosecution", date: new Date("2026-06-15"), createdById: senior.id },
    ],
  });

  await prisma.hearing.create({
    data: { caseId: case2.id, date: daysFromNow(1, 9), court: "Sessions Court, Lahore", judge: "Mr. Khalid Mehmood", purpose: "Arguments on bail", assignedToId: senior.id },
  });

  await prisma.deadline.create({
    data: { caseId: case2.id, title: "Collect certified copy of FIR & police report", type: "OTHER", dueAt: daysFromNow(2, 17), remindDaysBefore: 1 },
  });

  // ── Case 3: family ────────────────────────────────────────────────
  const case3 = await prisma.case.create({
    data: {
      caseNumber: "DLA-2026-003",
      title: "Fatima Noor — Khula & Maintenance",
      type: "FAMILY",
      status: "ACTIVE",
      court: "Family Court, Lahore",
      city: "Lahore",
      clientId: clientC.id,
      filedAt: new Date("2026-04-12"),
      assignments: { create: [{ userId: associate.id, lead: true }] },
    },
  });

  await prisma.caseEvent.createMany({
    data: [
      { caseId: case3.id, type: CaseEventType.PETITION_FILED, title: "Khula petition filed in Family Court", date: new Date("2026-04-12"), createdById: associate.id },
      { caseId: case3.id, type: CaseEventType.HEARING, title: "Reconciliation proceedings", date: new Date("2026-05-30"), createdById: associate.id },
    ],
  });

  await prisma.hearing.create({
    data: { caseId: case3.id, date: daysFromNow(3, 10), court: "Family Court, Lahore", purpose: "Recording of evidence", assignedToId: associate.id },
  });

  // ── Tasks ─────────────────────────────────────────────────────────
  await prisma.task.createMany({
    data: [
      { title: "Draft rejoinder in ABC Textiles case", caseId: case1.id, assigneeId: associate.id, createdById: partner.id, priority: "HIGH", dueAt: daysFromNow(4), status: "IN_PROGRESS" },
      { title: "Prepare bail arguments file", caseId: case2.id, assigneeId: paralegal.id, createdById: senior.id, priority: "URGENT", dueAt: daysFromNow(1) },
      { title: "Collect maintenance evidence documents", caseId: case3.id, assigneeId: paralegal.id, createdById: associate.id, priority: "MEDIUM", dueAt: daysFromNow(7) },
    ],
  });

  console.log("Seed complete.");
  console.log("Login: partner@demo.pk / demo1234 (also senior@, associate@, paralegal@)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
