import readline from "readline";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_DATABASE_URL ||
    process.env.DATABASE_URL_UNPOOLED;
}

const prisma = new PrismaClient();

function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function parseCliArgs() {
  const args = process.argv.slice(2);
  const result: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      const key = args[i].substring(2);
      const next = args[i + 1];
      if (next && !next.startsWith("--")) {
        result[key] = next;
        i++;
      } else {
        result[key] = "true";
      }
    }
  }
  return result;
}

export async function provisionAdmin() {
  console.log("\n=======================================================");
  console.log("  THE NAIL LOUNGE — SINGLE-ADMIN PROVISIONING CLI");
  console.log("=======================================================\n");

  const cli = parseCliArgs();
  let username = cli.username;
  let password = cli.password;

  const existingAdmin = await prisma.adminAccount.findFirst();

  if (existingAdmin) {
    console.log(`Found existing administrator account: '${existingAdmin.username}'`);
    if (!cli.username && !cli.password) {
      const proceed = await prompt("Do you want to reset password / update this administrator? (y/N): ");
      if (proceed.toLowerCase() !== "y") {
        console.log("Aborted. No changes made.");
        await prisma.$disconnect();
        process.exit(0);
      }
    }
  }

  if (!username) {
    username = await prompt(existingAdmin ? `Enter username (default: ${existingAdmin.username}): ` : "Enter admin username: ");
    if (!username && existingAdmin) {
      username = existingAdmin.username;
    }
  }

  if (!username || username.length < 3) {
    console.error("[ERROR] Username must be at least 3 characters long.");
    await prisma.$disconnect();
    process.exit(1);
  }

  if (!password) {
    password = await prompt("Enter secure admin password (min 8 chars): ");
  }

  if (!password || password.length < 8) {
    console.error("[ERROR] Password must be at least 8 characters long.");
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log("\nHashing password securely with bcrypt...");
  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(password, salt);

  if (existingAdmin) {
    const updated = await prisma.adminAccount.update({
      where: { id: existingAdmin.id },
      data: {
        username,
        passwordHash,
        isActive: true,
        updatedAt: new Date(),
      },
    });

    // Revoke all existing sessions on password reset
    const revoked = await prisma.adminSession.deleteMany({
      where: { adminId: existingAdmin.id },
    });

    console.log(`\n✅ Administrator '${updated.username}' updated successfully!`);
    console.log(`   Revoked ${revoked.count} existing active session(s).`);
  } else {
    const created = await prisma.adminAccount.create({
      data: {
        username,
        passwordHash,
        isActive: true,
      },
    });

    console.log(`\n✅ Administrator '${created.username}' provisioned successfully!`);
  }

  console.log("Single-account policy enforced. You may now log in at /admin/login.\n");
  await prisma.$disconnect();
}

if (require.main === module) {
  provisionAdmin().catch((err) => {
    console.error("[FATAL] Admin provisioning failed:", err.message);
    process.exit(1);
  });
}
