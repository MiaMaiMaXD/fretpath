import { cache } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

/**
 * The signed-in user, checked with Supabase Auth once per page render: layout, page and data functions all share
 * the answer instead of each asking again. `cache` never outlives one request, so users cannot see each other's.
 */
export const currentUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});
