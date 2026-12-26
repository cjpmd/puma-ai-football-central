import { useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { JoinTeam } from '@/components/start/JoinTeam';
import { useAuth } from '@/contexts/AuthContext';

/** Linking an account to a player: only with the code their coach gives out, checked by the database. */
const AccountLinking = () => {
  const { refreshUserData } = useAuth();
  const [joins, setJoins] = useState(0);
  return (
    <DashboardLayout>
      <div className="safe-area-root container mx-auto max-w-md py-10">
        <JoinTeam
          key={joins}
          onJoined={(joined) => {
            toast.success(joined.pending ? `Request sent. ${joined.teamName}'s staff approve you first.` : `You've joined ${joined.teamName}`);
            setJoins((count) => count + 1);
            void refreshUserData();
          }}
        />
      </div>
    </DashboardLayout>
  );
};

export default AccountLinking;
