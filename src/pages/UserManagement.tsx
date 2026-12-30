
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/layout/PageHeader";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { EnhancedUserManagement } from "@/components/users/EnhancedUserManagement";
import { StaffManagementDashboard } from "@/components/admin/StaffManagementDashboard";

const UserManagement = () => {
  return (
    <DashboardLayout>
      <PageHeader title="People" detail="Everyone with an account, and what each of them can do" className="mb-6" />
      <Tabs defaultValue="users" className="space-y-5">
        <TabsList>
          <TabsTrigger value="users">Accounts</TabsTrigger>
          <TabsTrigger value="staff">Staff</TabsTrigger>
        </TabsList>
        <TabsContent value="users">
          <EnhancedUserManagement />
        </TabsContent>
        <TabsContent value="staff">
          <StaffManagementDashboard />
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  );
};

export default UserManagement;
