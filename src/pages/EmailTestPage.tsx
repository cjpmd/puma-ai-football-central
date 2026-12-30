
import React from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { EmailTestPanel } from '@/components/users/EmailTestPanel';
import { InvitationResendPanel } from '@/components/users/InvitationResendPanel';

const EmailTestPage = () => {
  return (
    <DashboardLayout>
      <div className="safe-area-root container mx-auto py-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Invitations and email</h1>
          <p className="text-muted-foreground mt-2">
            Invitations you can send again or cancel, and a check that emails leave.
          </p>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <EmailTestPanel />
          <InvitationResendPanel />
        </div>
      </div>
    </DashboardLayout>
  );
};

export default EmailTestPage;
