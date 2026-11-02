import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();

if (!url || !serviceRoleKey || !ownerEmail) {
  console.error('Required: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and OWNER_EMAIL.');
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let matchedUser;
for (let page = 1; page <= 100; page += 1) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw new Error(`Could not list Auth users: ${error.message}`);
  matchedUser = data.users.find((user) => user.email?.toLowerCase() === ownerEmail);
  if (matchedUser || data.users.length < 1000) break;
}

if (!matchedUser) {
  console.error(`No Auth account found for ${ownerEmail}. Create and verify this account first.`);
  process.exit(1);
}

const { error } = await supabase.rpc('bootstrap_owner_once', { target_user: matchedUser.id });
if (error) {
  console.error(`Owner bootstrap failed: ${error.message}`);
  process.exit(1);
}

console.log(
  `Owner access enabled for ${ownerEmail}. Remove the service role key from the environment.`,
);
