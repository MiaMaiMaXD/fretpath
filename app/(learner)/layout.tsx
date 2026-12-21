import Link from 'next/link';
import { BottomNav, HeaderTabs } from '@/components/app/AppNav';
import { UserMenu } from '@/components/app/UserMenu';
import { MiniPlayer } from '@/components/practice/MiniPlayer';
import { PracticeSessionProvider } from '@/components/practice/PracticeSession';
import { plexThai } from '@/lib/fonts';
import { currentUser } from '@/lib/data/session';
import { createClient } from '@/lib/supabase/server';
import { LogoMark } from '@/components/LogoMark';
import './learner.css';

export default async function LearnerLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const loadProfile = async () => {
    const user = await currentUser();
    if (!user) return { user, prof: null };
    const { data: prof } = await supabase.from('profiles').select('avatar_url, display_name').eq('id', user.id).maybeSingle();
    return { user, prof };
  };
  const [{ data: isAdmin }, { user, prof }] = await Promise.all([supabase.rpc('is_admin'), loadProfile()]);
  const name = prof?.display_name?.trim() || user?.email?.split('@')[0] || 'ผู้เรียน';
  return (
    <div className={`fp-app ${plexThai.variable}`}>
      <header className="app-header">
        <div className="wrap">
          <Link href="/dashboard" className="logo" aria-label="FretPath ภาพรวมการเรียน">
            <LogoMark />
            FretPath
          </Link>
          <HeaderTabs />
          <UserMenu name={name} avatarUrl={prof?.avatar_url ?? null} isAdmin={Boolean(isAdmin)} />
        </div>
      </header>
      <PracticeSessionProvider>
        <div className="app-main wrap">{children}</div>
        <MiniPlayer />
      </PracticeSessionProvider>
      <BottomNav />
    </div>
  );
}
