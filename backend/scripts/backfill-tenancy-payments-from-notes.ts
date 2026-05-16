/**
 * Backfill `tenancy_payments` from legacy `[Payment …]` lines in `tenancies.notes`.
 *
 * Usage (from `backend/`; loads `.env` in current working directory):
 *   npx ts-node scripts/backfill-tenancy-payments-from-notes.ts
 *   npx ts-node scripts/backfill-tenancy-payments-from-notes.ts --apply
 *   npx ts-node scripts/backfill-tenancy-payments-from-notes.ts --apply --strip-notes
 *
 * Default is dry-run. `--apply` inserts missing rows (deduped against existing payments).
 * `--strip-notes` removes all `[Payment …]` lines from `notes` (only with `--apply`).
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';

function loadEnvFromBackendDotenv(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, 'utf8');
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvFromBackendDotenv();

const prisma = new PrismaClient();

const LINE_RE = /^\[Payment ([^\]]+)\]\s+([\d.]+)\s+-\s+(.+)$/;

type Parsed = {
  recordedAt: Date;
  amount: number;
  reference: string | null;
  notes: string | null;
};

function parsePaymentLines(notes: string): Parsed[] {
  const out: Parsed[] = [];
  for (const line of notes.split('\n')) {
    const m = line.trim().match(LINE_RE);
    if (!m) continue;
    const [, iso, amountStr, tail] = m;
    const recordedAt = new Date(iso);
    if (Number.isNaN(recordedAt.getTime())) continue;
    const amount = parseFloat(amountStr);
    if (!Number.isFinite(amount)) continue;
    const parts = tail.split(' - ');
    const reference = (parts[0] ?? '').trim() || null;
    const notesRest = parts.length > 1 ? parts.slice(1).join(' - ').trim() : null;
    out.push({
      recordedAt,
      amount,
      reference,
      notes: notesRest,
    });
  }
  return out;
}

function matchesExisting(
  existing: { recordedAt: Date; amount: Prisma.Decimal; reference: string | null }[],
  p: Parsed,
): boolean {
  return existing.some((e) => {
    const dt = Math.abs(e.recordedAt.getTime() - p.recordedAt.getTime());
    if (dt > 3000) return false;
    if (Number(e.amount) !== p.amount) return false;
    const er = (e.reference ?? '').trim();
    const pr = (p.reference ?? '').trim();
    return er === pr;
  });
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const stripNotes = args.includes('--strip-notes');

  const tenancies = await prisma.tenancy.findMany({
    where: { notes: { not: null } },
    select: { id: true, notes: true },
  });

  let wouldInsert = 0;
  let skippedDup = 0;
  let skippedNoPaymentLines = 0;

  for (const t of tenancies) {
    const notes = t.notes ?? '';
    const parsed = parsePaymentLines(notes);
    if (parsed.length === 0) {
      skippedNoPaymentLines++;
      continue;
    }

    const existing = await prisma.tenancyPayment.findMany({
      where: { tenancyId: t.id },
      select: { recordedAt: true, amount: true, reference: true },
    });

    const toInsert = parsed.filter((p) => {
      if (matchesExisting(existing, p)) {
        skippedDup++;
        return false;
      }
      return true;
    });

    wouldInsert += toInsert.length;

    if (apply) {
      if (toInsert.length > 0) {
        await prisma.$transaction(
          toInsert.map((p) =>
            prisma.tenancyPayment.create({
              data: {
                tenancyId: t.id,
                amount: new Prisma.Decimal(p.amount),
                reference: p.reference,
                notes: p.notes,
                recordedAt: p.recordedAt,
                recordedById: null,
              },
            }),
          ),
        );
      }

      if (stripNotes) {
        const remaining = notes
          .split('\n')
          .map((l) => l.trimEnd())
          .filter((l) => l.trim().length > 0 && !LINE_RE.test(l.trim()))
          .join('\n')
          .trim();
        await prisma.tenancy.update({
          where: { id: t.id },
          data: { notes: remaining.length > 0 ? remaining : null },
        });
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        dryRun: !apply,
        stripNotes: apply && stripNotes,
        tenanciesScanned: tenancies.length,
        paymentRowsWouldInsert: wouldInsert,
        skippedDuplicateOrExistingMatch: skippedDup,
        tenanciesWithNotesButNoPaymentLines: skippedNoPaymentLines,
      },
      null,
      2,
    ),
  );

  if (!apply) {
    console.log(
      '\nDry run only. Re-run with --apply to insert rows. Add --strip-notes to remove legacy [Payment …] lines from notes.',
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
