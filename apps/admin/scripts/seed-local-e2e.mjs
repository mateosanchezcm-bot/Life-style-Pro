import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !serviceRoleKey || !/^http:\/\/(127\.0\.0\.1|localhost):54321$/.test(url)) {
  console.error('This fixture script only runs against local Supabase at http://127.0.0.1:54321.');
  process.exit(1);
}
if (!anonKey) throw new Error('Set ANON_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local first.');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const adminEnvPath = resolve(root, 'apps/admin/.env.local');
const mobileEnvPath = resolve(root, 'apps/mobile/.env');
const ownerEmail = (process.env.E2E_OWNER_EMAIL ?? 'owner.e2e@lsp.local').toLowerCase();
const userEmail = (process.env.E2E_USER_EMAIL ?? 'user.e2e@lsp.local').toLowerCase();
const ownerPassword = process.env.E2E_OWNER_PASSWORD ?? randomBytes(27).toString('base64url');
const userPassword = process.env.E2E_USER_PASSWORD ?? randomBytes(27).toString('base64url');
const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUser(email) {
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match || data.users.length < 1000) return match;
  }
}

async function ensureUser(email, password, displayName) {
  const existing = await findUser(email);
  if (!existing) {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
    if (error || !data.user)
      throw new Error(`Could not create local E2E user: ${error?.message ?? 'no user returned'}`);
    return data.user.id;
  }

  const { error } = await supabase.auth.admin.updateUserById(existing.id, {
    password,
    email_confirm: true,
    user_metadata: { ...existing.user_metadata, display_name: displayName },
  });
  if (error) throw new Error(`Could not refresh local E2E user: ${error.message}`);
  return existing.id;
}

const ownerId = await ensureUser(ownerEmail, ownerPassword, 'Owner de prueba');
await ensureUser(userEmail, userPassword, 'Usuario de prueba');

const { data: existingOwners, error: ownersError } = await supabase
  .from('user_roles')
  .select('user_id')
  .eq('role', 'owner');
if (ownersError) throw new Error(`Could not inspect local owner: ${ownersError.message}`);
if (!existingOwners?.length) {
  const { error } = await supabase.rpc('bootstrap_owner_once', { target_user: ownerId });
  if (error) throw new Error(`Could not bootstrap local E2E owner: ${error.message}`);
} else if (!existingOwners.some((owner) => owner.user_id === ownerId)) {
  throw new Error(
    'A different local owner already exists; remove it explicitly before reseeding E2E users.',
  );
}

const appValues = [
  `NEXT_PUBLIC_SUPABASE_URL=${url}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}`,
  `NEXT_PUBLIC_SITE_URL=http://localhost:3000`,
  `E2E_OWNER_EMAIL=${ownerEmail}`,
  `E2E_OWNER_PASSWORD=${ownerPassword}`,
  `E2E_USER_EMAIL=${userEmail}`,
  `E2E_USER_PASSWORD=${userPassword}`,
  '',
].join('\n');
await mkdir(dirname(adminEnvPath), { recursive: true });
await writeFile(adminEnvPath, appValues, { mode: 0o600 });
await writeFile(
  mobileEnvPath,
  [`EXPO_PUBLIC_SUPABASE_URL=${url}`, `EXPO_PUBLIC_SUPABASE_ANON_KEY=${anonKey}`, ''].join('\n'),
  { mode: 0o600 },
);
console.log(
  `Created local E2E owner (${ownerEmail}) and user (${userEmail}); credentials stored in ignored app env files.`,
);
