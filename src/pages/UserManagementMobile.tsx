
import { useState, useEffect } from 'react';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Search, Plus, MoreVertical, UserPlus, Shield, User } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface UserProfile {
  id: string;
  name: string;
  email: string;
  roles: string[];
  created_at: string;
  phone?: string;
}

const PAGE_SIZE = 100;

export default function UserManagementMobile() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const { toast } = useToast();
  const { user } = useAuth();

  useEffect(() => {
    setOffset(0);
    setUsers([]);
    loadUsers(0);
  }, [user]);

  const loadUsers = async (pageOffset: number) => {
    try {
      if (!user) return;

      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, email, phone, roles, created_at')
        .order('name')
        .range(pageOffset, pageOffset + PAGE_SIZE - 1);

      if (error) throw error;

      const transformedUsers: UserProfile[] = (data || []).map((profile: any) => ({
        id: profile.id,
        name: profile.name || 'No name',
        email: profile.email || 'No email',
        roles: profile.roles || ['player'],
        created_at: profile.created_at,
        phone: profile.phone
      }));

      if (pageOffset === 0) {
        setUsers(transformedUsers);
      } else {
        setUsers(prev => [...prev, ...transformedUsers]);
      }
      setHasMore(transformedUsers.length === PAGE_SIZE);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to load users',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setIsLoadingMore(false);
    }
  };

  const handleLoadMore = () => {
    const nextOffset = offset + PAGE_SIZE;
    setOffset(nextOffset);
    setIsLoadingMore(true);
    loadUsers(nextOffset);
  };

  const filteredUsers = users.filter(user =>
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.roles.some(role => role.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'global_admin':
        return 'bg-destructive';
      case 'club_admin':
        return 'bg-primary';
      case 'team_manager':
        return 'bg-success';
      case 'coach':
        return 'bg-primary';
      default:
        return 'bg-gray-500';
    }
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  return (
    <MobileLayout>
      <div className="space-y-4">
        {/* Search and Actions */}
        <div className="flex gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 h-12"
            />
          </div>
          <Button aria-label="Add a person" size="sm" className="h-12 px-3">
            <UserPlus className="h-4 w-4" />
          </Button>
        </div>

        {/* Users List */}
        <div className="space-y-3">
          {loading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
              <p className="mt-2 text-sm text-muted-foreground">Loading users...</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-8">
              <User className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No users found</p>
            </div>
          ) : (
            <>
              {filteredUsers.map((userProfile) => (
                <Card key={userProfile.id} className="touch-manipulation">
                  <CardContent className="p-4">
                    <div className="flex items-center space-x-4">
                      <Avatar className="h-12 w-12">
                        <AvatarFallback className="text-lg font-medium">
                          {getInitials(userProfile.name)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <h3 className="font-medium text-lg truncate">{userProfile.name}</h3>
                          <Button aria-label="More options" variant="ghost" size="sm" className="h-8 w-8 p-0">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="text-sm text-muted-foreground truncate mb-2">
                          {userProfile.email}
                        </div>
                        <div className="flex items-center space-x-2 flex-wrap">
                          {userProfile.roles.map((role, index) => (
                            <Badge
                              key={index}
                              className={`text-white text-xs ${getRoleColor(role)}`}
                            >
                              {role === 'global_admin' && <Shield className="h-3 w-3 mr-1" />}
                              {role.replace('_', ' ')}
                            </Badge>
                          ))}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          Joined {formatDate(userProfile.created_at)}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {hasMore && !searchTerm && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                >
                  {isLoadingMore ? 'Loading...' : `Load more users`}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </MobileLayout>
  );
}
