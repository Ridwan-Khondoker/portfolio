// npm run seed:admin: one-time creation of the first admin. Prints an invite link (72 hours, single use) where the
// admin sets a password (2FA is optional unless Settings requires it). Refuses to run once an active admin exists
// unless --force.
//
// At server start (--if-none) it also issues the invites listed in STARTUP_INVITES ("email:ROLE,email:ROLE", roles
// ADMIN | EDITOR | VIEWER) for anyone who has no account and no open invite yet, and prints each link to the deploy
// log. That's how to invite people before anyone can sign in to the Users page; remove the variable once they've joined.
import type { Role } from '@prisma/client';
import { prisma } from '../src/lib/db';
import { createLink, isEmail, normalizeEmail } from '../src/lib/server/accounts';
import { appUrl } from '../src/lib/env';
import { audit } from '../src/lib/security/audit';

const ROLES: Role[] = ['ADMIN', 'EDITOR', 'VIEWER'];
const link = (token: string) => new URL(`/invite/${token}`, appUrl()).toString();

async function openInvite(email: string, role?: Role): Promise<boolean> {
  return (await prisma.authToken.count({ where: { email, kind: 'INVITE', ...(role ? { role } : {}), usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } } })) > 0;
}

// --if-none: do nothing when an admin exists or an admin invite is still open, so restarts never invalidate a link
// someone is using. Run `npm run seed:admin -- --force` to issue a fresh link.
async function firstAdmin(ifNone: boolean) {
  const email = normalizeEmail(process.env.ADMIN_EMAIL || '');
  if (!isEmail(email)) {
    if (ifNone) return console.log('[seed:admin] ADMIN_EMAIL not set; skipping first-admin bootstrap.');
    throw new Error('Set ADMIN_EMAIL to the first admin’s email address.');
  }
  const existing = await prisma.user.count({ where: { role: 'ADMIN', active: true, passwordHash: { not: null } } });
  if (existing && !process.argv.includes('--force')) {
    if (ifNone) return;
    console.error('An admin already exists. Invite more users from the Users page (or pass --force to issue another admin invite).');
    process.exit(1);
  }
  if (ifNone && (await openInvite(email, 'ADMIN'))) {
    return console.log('[seed:admin] An admin invite is already open (see the earlier log line). Run `npm run seed:admin -- --force` for a new link.');
  }
  const token = await createLink({ kind: 'INVITE', email, role: 'ADMIN', createdById: null });
  await audit({ action: 'invite.created', email, target: email, details: { role: 'ADMIN', via: 'seed:admin' } });
  console.log(`\nAdmin invite for ${email} (valid 72 hours, single use):\n\n  ${link(token)}\n\nOpen it and choose a password.\n`);
}

async function startupInvites() {
  const entries = (process.env.STARTUP_INVITES || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const entry of entries) {
    const [rawEmail = '', rawRole = 'VIEWER'] = entry.split(':');
    const email = normalizeEmail(rawEmail);
    const role = rawRole.trim().toUpperCase() as Role;
    if (!isEmail(email) || !ROLES.includes(role)) {
      console.error(`[seed:admin] STARTUP_INVITES: skipping “${entry}” (expected email:ADMIN|EDITOR|VIEWER).`);
      continue;
    }
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) continue; // already has an account
    if (await openInvite(email)) {
      console.log(`[seed:admin] An invite for ${email} is already open (see an earlier deploy log).`);
      continue;
    }
    const token = await createLink({ kind: 'INVITE', email, role, createdById: null });
    await audit({ action: 'invite.created', email, target: email, details: { role, via: 'STARTUP_INVITES' } });
    console.log(`\nInvite for ${email} as ${role} (valid 72 hours, single use):\n\n  ${link(token)}\n`);
  }
}

async function main() {
  const ifNone = process.argv.includes('--if-none');
  await firstAdmin(ifNone);
  if (ifNone) await startupInvites();
}

main()
  .catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
