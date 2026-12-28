import { logger } from '@/lib/logger';
import { loadSquads, setTeamNameDisplay } from '@/lib/playerNames';
import { nameDisplayOf } from '@/utils/nameUtils';
import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { supabase } from '@/integrations/supabase/client';
import type { User, Session } from '@supabase/supabase-js';
import { Team, Club, Profile, GameFormat, SubscriptionType } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { securityService } from '@/services/securityService';
import { clearPersistedQueryCache } from '@/lib/queryPersister';
import { clearOfflineCache } from '@/lib/offlineCache';

interface ConnectedPlayer {
  id: string;
  name: string;
  photoUrl?: string | null;
  team: Team;
  relationship: string;
  squadNumber: number;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  teams: Team[];
  clubs: Club[];
  connectedPlayers: ConnectedPlayer[];
  allTeams: Team[]; // Combined teams from direct membership + connected players
  currentTeam: Team | null;
  loading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: { message: string } | null }>;
  signUp: (email: string, password: string, name: string) => Promise<{ data: { session: Session | null } | null; error: { message: string } | null }>;
  signOut: () => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [connectedPlayers, setConnectedPlayers] = useState<ConnectedPlayer[]>([]);
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [, setNamesLoaded] = useState(0);
  const [initialized, setInitialized] = useState(false);
  // Prevents onAuthStateChange and getSession() from both triggering data loads
  const dataLoadStarted = useRef(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    let mounted = true;
    let initializationTimeout: NodeJS.Timeout;

    const initializeAuth = async () => {
      try {
        logger.log('Starting auth initialization...');
        
        // Set up auth state listener FIRST
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
          logger.log('Auth state changed:', event, session?.user?.id);
          
          if (!mounted) return;
          
          try {
            if (session?.user) {
              logger.log('User session found, setting user data...');
              setUser(session.user);
              setSession(session);

              // Enhanced security: Track session and validate security
              setTimeout(() => {
                if (mounted) {
                  securityService.trackSession().catch(error => {
                    logger.error('Session tracking error:', error);
                  });
                }
              }, 100);

              // Load user data without blocking — guard prevents double-load when
              // both onAuthStateChange(INITIAL_SESSION) and getSession() fire together
              if (!dataLoadStarted.current) {
                dataLoadStarted.current = true;
                setTimeout(() => {
                  if (mounted) {
                    Promise.all([
                      fetchProfile(session.user.id),
                      fetchTeams(session.user.id),
                      fetchClubs(session.user.id),
                      fetchConnectedPlayers(session.user.id)
                    ]).catch(error => {
                      logger.error('Error loading user data after auth change:', error);
                    });
                  }
                }, 0);
              }
            } else {
              logger.log('No user session, clearing data...');
              dataLoadStarted.current = false; // allow reload on next sign-in

              // Persisted queries outlive the session that wrote them, so the
              // next person to sign in on this device would otherwise restore
              // the previous one's rosters and fixtures before their own load.
              if (event === 'SIGNED_OUT') {
                clearPersistedQueryCache().catch((err) =>
                  logger.error('Failed clearing persisted cache on sign-out:', err),
                );
                clearOfflineCache();
              }
              setUser(null);
              setSession(null);
              setTeams([]);
              setClubs([]);
              setConnectedPlayers([]);
              setAllTeams([]);
              setProfile(null);
            }
          } finally {
            if (mounted && !initialized) {
              logger.log('Auth state processed, setting loading to false');
              setLoading(false);
              setInitialized(true);
            }
          }
        });

        // Then check for existing session
        logger.log('Checking for existing session...');
        const { data: { session: existingSession }, error } = await supabase.auth.getSession();
        
        if (error) {
          logger.error('Session error:', error);
          throw error;
        }

        if (!mounted) return undefined;

        if (existingSession?.user) {
          logger.log('Existing session found, setting initial state...');
          setUser(existingSession.user);
          setSession(existingSession);

          // Only load data if onAuthStateChange didn't already start it
          if (!dataLoadStarted.current) {
            dataLoadStarted.current = true;
            setTimeout(() => {
              if (mounted) {
                Promise.all([
                  fetchProfile(existingSession.user.id),
                  fetchTeams(existingSession.user.id),
                  fetchClubs(existingSession.user.id),
                  fetchConnectedPlayers(existingSession.user.id)
                ]).catch(error => {
                  logger.error('Error loading initial user data:', error);
                }).finally(() => {
                  if (mounted && !initialized) {
                    logger.log('Initial data load complete');
                    setLoading(false);
                    setInitialized(true);
                  }
                });
              }
            }, 0);
          }
        } else {
          logger.log('No existing session found');
          if (mounted && !initialized) {
            setLoading(false);
            setInitialized(true);
          }
        }

        return () => {
          mounted = false;
          subscription.unsubscribe();
        };
      } catch (error: any) {
        logger.error('Error during auth initialization:', error);
        if (mounted) {
          toast({
            title: 'Authentication Error',
            description: 'Failed to initialize authentication. Please refresh the page.',
            variant: 'destructive',
          });
          if (!initialized) {
            setLoading(false);
            setInitialized(true);
          }
        }
        return undefined;
      }
    };

    // Set a fallback timeout
    initializationTimeout = setTimeout(() => {
      if (mounted && !initialized) {
        logger.warn('Auth initialization timeout, forcing loading to false');
        setLoading(false);
        setInitialized(true);
      }
    }, 5000);

    const cleanup = initializeAuth();
    
    return () => {
      mounted = false;
      if (initializationTimeout) {
        clearTimeout(initializationTimeout);
      }
      cleanup?.then(cleanupFn => cleanupFn?.());
    };
  }, [toast]);

  // Guards against duplicate expiry handling when several 401s land at once
  const sessionExpiredHandled = useRef(false);

  useEffect(() => {
    if (user) sessionExpiredHandled.current = false;
  }, [user]);

  const expireSession = () => {
    if (sessionExpiredHandled.current) return;
    sessionExpiredHandled.current = true;

    logger.warn('Session expired, redirecting to login');
    // Token is already invalid server-side; clear local storage best-effort
    supabase.auth.signOut().catch(() => {});
    setUser(null);
    setSession(null);
    setTeams([]);
    setClubs([]);
    setConnectedPlayers([]);
    setAllTeams([]);
    setProfile(null);
    toast({
      title: 'Session expired',
      description: 'Please sign in again to continue.',
      variant: 'destructive',
    });
    navigate('/auth');
  };

  // 401s detected outside this provider (e.g. react-query's global error
  // handler) signal expiry through this window event.
  useEffect(() => {
    const onSessionExpired = () => {
      if (user) expireSession();
    };
    window.addEventListener('auth:session-expired', onSessionExpired);
    return () => window.removeEventListener('auth:session-expired', onSessionExpired);
  }, [user]);

  // Proactive token refresh — fires 60 s before expiry so the user is never
  // forced to re-login mid-match.  Supabase sessions expire after 1 hour by
  // default; we poll every 45 minutes to refresh with headroom.
  useEffect(() => {
    if (!user) return;

    const REFRESH_INTERVAL_MS = 45 * 60 * 1000; // 45 minutes
    const intervalId = setInterval(async () => {
      try {
        const { error } = await supabase.auth.refreshSession();
        if (error) {
          logger.error('Proactive session refresh failed:', error);
          // Only force re-login on definitive auth failures; transient
          // network errors will be retried on the next interval.
          const status = (error as { status?: number }).status;
          if (status === 400 || status === 401 || status === 403) {
            expireSession();
          }
        } else {
          logger.log('Session refreshed proactively');
        }
      } catch (err) {
        logger.error('Session refresh exception:', err);
      }
    }, REFRESH_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [user]);

  // Refresh the session when the native app returns to the foreground — the
  // device may have been asleep past token expiry, and the 45-minute interval
  // does not fire while backgrounded.
  useEffect(() => {
    if (!user || !Capacitor.isNativePlatform()) return;

    const listenerPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) return;
      supabase.auth
        .refreshSession()
        .then(({ error }) => {
          if (error) {
            logger.error('Session refresh on app resume failed:', error);
            const status = (error as { status?: number }).status;
            if (status === 400 || status === 401 || status === 403) {
              expireSession();
            }
          } else {
            logger.log('Session refreshed on app resume');
          }
        })
        .catch(err => logger.error('Session refresh on resume exception:', err));
    });

    return () => {
      listenerPromise.then(listener => listener.remove()).catch(() => {});
    };
  }, [user]);

  const fetchProfile = async (userId: string) => {
    try {
      logger.log('Fetching profile for user:', userId);
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (profileError) {
        throw profileError;
      }

      if (!profileData) {
        logger.warn('No profile found for user:', userId);
        return;
      }

      // Fetch managed player IDs from user_players table
      const { data: playerLinks } = await supabase
        .from('user_players')
        .select('player_id')
        .eq('user_id', userId);

      const managedPlayerIds = playerLinks?.map(link => link.player_id) || [];
      logger.log('Managed player IDs loaded:', managedPlayerIds);

      const transformedProfile: Profile = {
        id: profileData.id,
        name: profileData.name,
        email: profileData.email,
        phone: profileData.phone,
        roles: profileData.roles || [],
        fa_id: profileData.fa_id,
        coaching_badges: Array.isArray(profileData.coaching_badges) 
          ? profileData.coaching_badges 
          : [],
        managed_player_ids: managedPlayerIds,
        avatar_url: (profileData as any).avatar_url ?? null,
        created_at: profileData.created_at as string,
        updated_at: profileData.updated_at as string,
      };

      setProfile(transformedProfile);
      logger.log('Profile loaded successfully');
    } catch (error: any) {
      logger.error('Error fetching profile:', error.message);
      // Check for timeout specifically
      const isTimeout = error.message?.includes('statement timeout') || error.message?.includes('timeout');
      toast({
        title: isTimeout ? 'Connection slow' : "Your profile didn't load",
        description: isTimeout ? 'Loading your profile is taking longer than expected...' : error.message,
        variant: isTimeout ? 'default' : 'destructive',
      });
    }
  };

  const fetchTeams = async (userId: string) => {
    try {
      logger.log('Fetching teams for user:', userId);
      
      // Fetch direct team memberships and club memberships in parallel
      const teamFields = `
        id, name, age_group, season_start, season_end, club_id,
        year_group_id, game_format, subscription_type,
        performance_categories, kit_icons, logo_url, kit_designs,
        manager_name, manager_email, manager_phone, game_duration,
        header_display_type, header_image_url, name_display_option,
        created_at, updated_at
      `;

      const [userTeamsResult, userClubsResult] = await Promise.all([
        supabase
          .from('user_teams')
          .select(`role, teams!fk_user_teams_team_id (${teamFields})`)
          .eq('user_id', userId),
        supabase
          .from('user_clubs')
          .select('club_id')
          .eq('user_id', userId),
      ]);

      const { data, error } = userTeamsResult;
      if (error) {
        logger.error('Error fetching teams:', error);
        throw error;
      }

      logger.log('Raw team data:', data);

      // Deduplicate teams by team ID and aggregate roles
      const teamMap = new Map<string, Team>();

      data?.forEach((item: any) => {
        const teamId = item.teams.id;
        
        if (teamMap.has(teamId)) {
          // Team already exists, add the new role to its roles array
          const existingTeam = teamMap.get(teamId)!;
          // Aggregate roles logic would go here
        } else {
          // Create new team entry
          const teamData: Team = {
            id: item.teams.id,
            name: item.teams.name,
            ageGroup: item.teams.age_group,
            seasonStart: item.teams.season_start,
            seasonEnd: item.teams.season_end,
            clubId: item.teams.club_id,
            yearGroupId: item.teams.year_group_id,
            gameFormat: item.teams.game_format as GameFormat,
            subscriptionType: (item.teams.subscription_type as SubscriptionType) || 'free',
            performanceCategories: item.teams.performance_categories || [],
            kitIcons: typeof item.teams.kit_icons === 'object' && item.teams.kit_icons !== null ? 
              item.teams.kit_icons as { home: string; away: string; training: string; goalkeeper: string; } : 
              { home: '', away: '', training: '', goalkeeper: '' },
            logoUrl: item.teams.logo_url,
            kitDesigns: item.teams.kit_designs ? item.teams.kit_designs as any : undefined,
            managerName: item.teams.manager_name,
            managerEmail: item.teams.manager_email,
            managerPhone: item.teams.manager_phone,
            gameDuration: item.teams.game_duration || 90,
            headerDisplayType: item.teams.header_display_type,
            headerImageUrl: item.teams.header_image_url,
            nameDisplayOption: nameDisplayOf(item.teams.name_display_option),
            createdAt: item.teams.created_at,
            updatedAt: item.teams.updated_at,
            userRole: item.role, // Include user's role for this team
          };
          
          teamMap.set(teamId, teamData);
        }
      });

      // Use the already-fetched club memberships (loaded in parallel above)
      const userClubsData = userClubsResult.data;

      if (userClubsData && userClubsData.length > 0) {
        const clubIds = userClubsData.map(uc => uc.club_id);
        logger.log('User belongs to clubs:', clubIds);
        
        // Fetch teams linked to these clubs
        const { data: clubTeamsData } = await supabase
          .from('club_teams')
          .select(`
            club_id,
            teams (
              id, name, age_group, season_start, season_end, club_id,
              year_group_id, game_format, subscription_type,
              performance_categories, kit_icons, logo_url, kit_designs,
              manager_name, manager_email, manager_phone, game_duration,
              header_display_type, header_image_url, name_display_option,
              created_at, updated_at
            )
          `)
          .in('club_id', clubIds);
        
        // Add club teams to the map if not already present
        clubTeamsData?.forEach((item: any) => {
          const teamId = item.teams.id;
          
          if (!teamMap.has(teamId)) {
            const teamData: Team = {
              id: item.teams.id,
              name: item.teams.name,
              ageGroup: item.teams.age_group,
              seasonStart: item.teams.season_start,
              seasonEnd: item.teams.season_end,
              clubId: item.teams.club_id,
              yearGroupId: item.teams.year_group_id,
              gameFormat: item.teams.game_format as GameFormat,
              subscriptionType: (item.teams.subscription_type as SubscriptionType) || 'free',
              performanceCategories: item.teams.performance_categories || [],
              kitIcons: typeof item.teams.kit_icons === 'object' && item.teams.kit_icons !== null ? 
                item.teams.kit_icons as { home: string; away: string; training: string; goalkeeper: string; } : 
                { home: '', away: '', training: '', goalkeeper: '' },
              logoUrl: item.teams.logo_url,
              kitDesigns: item.teams.kit_designs ? item.teams.kit_designs as any : undefined,
              managerName: item.teams.manager_name,
              managerEmail: item.teams.manager_email,
              managerPhone: item.teams.manager_phone,
              gameDuration: item.teams.game_duration || 90,
              headerDisplayType: item.teams.header_display_type,
              headerImageUrl: item.teams.header_image_url,
              nameDisplayOption: nameDisplayOf(item.teams.name_display_option),
              createdAt: item.teams.created_at,
              updatedAt: item.teams.updated_at,
              userRole: 'club_member', // Mark as club-based access (no direct team role)
            };
            
            teamMap.set(teamId, teamData);
            logger.log('Added club team:', teamData.name);
          }
        });
      }

      const deduplicatedTeams = Array.from(teamMap.values());
      logger.log('All teams (including club teams):', deduplicatedTeams.length);
      
      if (deduplicatedTeams.length === 0) {
        logger.log('No teams found for user');
      }
      
      setTeams(deduplicatedTeams);
      
      // Update allTeams after teams are loaded
      updateAllTeams(deduplicatedTeams);

    } catch (error: any) {
      logger.error('Error in fetchTeams:', error);
      toast({
        title: "Your teams didn't load",
        description: error.message,
        variant: 'destructive',
      });
      setTeams([]);
    }
  };

  const fetchClubs = async (userId: string) => {
    try {
      logger.log('Fetching clubs for user:', userId);
      const { data: clubsData, error: clubsError } = await supabase
        .from('user_clubs')
        .select('club_id, role')
        .eq('user_id', userId);

      if (clubsError) {
        throw clubsError;
      }

      if (!clubsData || clubsData.length === 0) {
        logger.log('No clubs found for user');
        setClubs([]);
        return;
      }

      const clubIds = clubsData.map(uc => uc.club_id);
      const { data: clubRows, error: clubFetchError } = await supabase
        .from('clubs')
        .select('*')
        .in('id', clubIds);

      if (clubFetchError) {
        throw clubFetchError;
      }

      // Someone can hold more than one role in a club: the one that runs it counts.
      const rolesHere = (clubId: string) => {
        const roles = clubsData.filter(uc => uc.club_id === clubId).map(uc => uc.role);
        return roles.find(role => role === 'club_admin' || role === 'club_chair') ?? roles[0];
      };
      const validClubs: Club[] = (clubRows || []).map(clubData => ({
        id: clubData.id,
        name: clubData.name,
        referenceNumber: clubData.reference_number as string,
        serialNumber: clubData.serial_number as string,
        logoUrl: clubData.logo_url,
        teams: [],
        subscriptionType: (clubData.subscription_type || 'free') as Club['subscriptionType'],
        userGroupTier: clubData.user_group_tier as NonNullable<Club['userGroupTier']>,
        nation: clubData.nation,
        officials: [],
        facilities: [],
        createdAt: clubData.created_at as string,
        updatedAt: clubData.updated_at as string,
        userRole: rolesHere(clubData.id) ?? "club_member",
      }));

      setClubs(validClubs);
      logger.log('Clubs loaded successfully:', validClubs.length);

    } catch (error: any) {
      logger.error('Error fetching clubs:', error.message);
      toast({
        title: "Your clubs didn't load",
        description: error.message,
        variant: 'destructive',
      });
      setClubs([]);
    }
  };

  const fetchConnectedPlayers = async (userId: string) => {
    try {
      logger.log('Fetching connected players for user:', userId);
      // Optimized query: only select needed team columns to reduce payload and avoid timeouts
      const { data: playerConnections, error: connectionsError } = await supabase
        .from('user_players')
        .select(`
          player_id,
          relationship,
          players!inner(
            id,
            name,
            squad_number,
            photo_url,
            team_id,
            teams!inner(
              id, name, age_group, season_start, season_end, club_id, 
              year_group_id, game_format, subscription_type, 
              kit_icons, logo_url, game_duration,
              header_display_type, header_image_url, name_display_option,
              created_at, updated_at
            )
          )
        `)
        .eq('user_id', userId);

      if (connectionsError) {
        throw connectionsError;
      }

      if (!playerConnections || playerConnections.length === 0) {
        logger.log('No connected players found for user');
        setConnectedPlayers([]);
        return;
      }

      const connectedPlayersData: ConnectedPlayer[] = playerConnections.map(connection => {
        const player = connection.players;
        const team = player.teams;
        
        return {
          id: player.id,
          name: player.name,
          photoUrl: player.photo_url,
          team: {
            id: team.id,
            name: team.name,
            ageGroup: team.age_group,
            seasonStart: team.season_start,
            seasonEnd: team.season_end,
            clubId: team.club_id,
            yearGroupId: team.year_group_id,
            subscriptionType: team.subscription_type,
            gameFormat: team.game_format,
            gameDuration: team.game_duration || 90,
            kitIcons: (team.kit_icons as any) || { home: '', away: '', training: '', goalkeeper: '' },
            logoUrl: team.logo_url,
            performanceCategories: [],
            headerDisplayType: team.header_display_type,
            headerImageUrl: team.header_image_url,
            nameDisplayOption: nameDisplayOf(team.name_display_option),
            createdAt: team.created_at,
            updatedAt: team.updated_at,
          } as Team,
          relationship: connection.relationship,
          squadNumber: player.squad_number
        };
      });

      setConnectedPlayers(connectedPlayersData);
      logger.log('Connected players loaded successfully:', connectedPlayersData.length);
      
      // Update allTeams with connected player teams
      updateAllTeams(teams, connectedPlayersData.map(cp => cp.team));

    } catch (error: any) {
      logger.error('Error fetching connected players:', error.message);
      // Check for timeout specifically
      const isTimeout = error.message?.includes('statement timeout') || error.message?.includes('timeout');
      toast({
        title: isTimeout ? 'Connection slow' : "Your players didn't load",
        description: isTimeout ? 'Loading your account is taking longer than expected. Please wait...' : error.message,
        variant: isTimeout ? 'default' : 'destructive',
      });
      setConnectedPlayers([]);
    }
  };

  const updateAllTeams = (directTeams: Team[] = teams, connectedTeams: Team[] = []) => {
    // Combine direct teams and connected player teams, removing duplicates
    const allTeamsMap = new Map<string, Team>();
    
    // Add direct teams
    directTeams.forEach(team => {
      allTeamsMap.set(team.id, team);
    });
    
    // Add connected player teams
    connectedTeams.forEach(team => {
      if (!allTeamsMap.has(team.id)) {
        allTeamsMap.set(team.id, team);
      }
    });
    
    const combinedTeams = Array.from(allTeamsMap.values());
    combinedTeams.forEach(team => setTeamNameDisplay(team.id, team.nameDisplayOption));
    setAllTeams(combinedTeams);
    // Told apart by an extra initial once the squads are in; the new count redraws the names already on screen.
    void loadSquads(combinedTeams.map(team => team.id)).then(() => setNamesLoaded(count => count + 1));
    logger.log('All teams updated:', combinedTeams.length);
  };

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error };
  };

  const signUp = async (email: string, password: string, name: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name: name,
        },
      },
    });
    return { data, error };
  };

  const signOut = async () => {
    logger.log('Starting signOut process...');
    setLoading(true);
    
    try {
      // Clear local state immediately to prevent UI issues
      setUser(null);
      setSession(null);
      setTeams([]);
      setClubs([]);
      setConnectedPlayers([]);
      setAllTeams([]);
      setProfile(null);
      
      // Then attempt to sign out from Supabase
      const { error } = await supabase.auth.signOut();
      
      if (error) {
        logger.error('Supabase signOut error:', error);
        toast({
          title: 'Sign out warning',
          description: 'Local session cleared, but there may have been an issue with the server.',
          variant: 'destructive',
        });
      } else {
        logger.log('Sign out successful');
      }
      
      // Navigate to auth page instead of home
      navigate('/auth');
    } catch (error: any) {
      logger.error('Error during sign out:', error);
      toast({
        title: 'Sign out completed',
        description: 'You have been signed out locally.',
      });
      
      // Navigate regardless of error
      navigate('/auth');
    } finally {
      setLoading(false);
    }
  };

  const login = async () => {
    setLoading(true);
    try {
      await supabase.auth.signInWithOAuth({
        provider: 'google',
      });
    } catch (error: any) {
      logger.error('Error during login:', error.message);
      toast({
        title: 'Login failed',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await signOut();
  };

  const refreshUserData = async () => {
    if (user) {
      setLoading(true);
      try {
        await Promise.all([
          fetchProfile(user.id),
          fetchTeams(user.id),
          fetchClubs(user.id),
          fetchConnectedPlayers(user.id)
        ]);
      } catch (error: any) {
        logger.error('Error refreshing user data:', error.message);
        toast({
          title: 'Refresh failed',
          description: error.message,
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
      }
    }
  };

  const value: AuthContextType = {
    user,
    session,
    profile,
    teams,
    clubs,
    connectedPlayers,
    allTeams,
    currentTeam: allTeams && allTeams.length > 0 ? allTeams[0] ?? null : null,
    loading,
    login,
    logout: signOut,
    signIn,
    signUp,
    signOut,
    refreshUserData,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
