// Production bootstrap seed.
// Creates firm settings and the initial ADMIN account from environment
// variables. No demo data, no self-registration — the admin provisions all
// other users from the Users screen.

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    console.error(
      `\n✖ Missing required environment variable: ${name}\n` +
        `  Set it in packages/db/.env (or the deployment environment) and re-run the seed.\n` +
        `  Required: ADMIN_EMAIL, ADMIN_PASSWORD. Optional: ADMIN_FIRST_NAME, ADMIN_LAST_NAME,\n` +
        `  FIRM_NAME, FIRM_EMAIL, FIRM_PHONE, FIRM_ADDRESS, CASE_PREFIX.\n`
    );
    process.exit(1);
  }
  return value.trim();
}

async function main() {
  const adminEmail = required("ADMIN_EMAIL").toLowerCase();
  const adminPassword = required("ADMIN_PASSWORD");
  if (adminPassword.length < 8) {
    console.error("✖ ADMIN_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }

  const firmName = process.env.FIRM_NAME?.trim() || "LegalOS";

  await prisma.firmSettings.upsert({
    where: { id: 1 },
    update: {
      name: firmName,
      email: process.env.FIRM_EMAIL?.trim() || null,
      phone: process.env.FIRM_PHONE?.trim() || null,
      address: process.env.FIRM_ADDRESS?.trim() || null,
      casePrefix: process.env.CASE_PREFIX?.trim() || "CASE",
    },
    create: {
      id: 1,
      name: firmName,
      email: process.env.FIRM_EMAIL?.trim() || null,
      phone: process.env.FIRM_PHONE?.trim() || null,
      address: process.env.FIRM_ADDRESS?.trim() || null,
      casePrefix: process.env.CASE_PREFIX?.trim() || "CASE",
    },
  });

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: "ADMIN", active: true },
    create: {
      email: adminEmail,
      passwordHash,
      firstName: process.env.ADMIN_FIRST_NAME?.trim() || "System",
      lastName: process.env.ADMIN_LAST_NAME?.trim() || "Administrator",
      role: "ADMIN",
      active: true,
      mustChangePassword: true,
    },
  });

  console.log(`✔ Firm "${firmName}" initialised.`);
  console.log(`✔ Admin account ready: ${adminEmail}`);
  console.log("  You will be asked to set a new password on first sign-in.");
  console.log("  From there, create the rest of your team from the Users screen.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
