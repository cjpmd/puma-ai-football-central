import { logger } from '@/lib/logger';
import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { useAuthorization } from './AuthorizationContext';

export type ViewRole = 'parent' | 'player' | 'coach' | 'team_manager' | 'club_admin' | 'global_admin';

interface SmartViewContextType {
  currentView: ViewRole;
  setCurrentView: (view: ViewRole) => void;
  availableViews: ViewRole[];
  isMultiRoleUser: boolean;
  primaryRole: ViewRole;
  getViewLabel: (view: ViewRole) => string;
}

const SmartViewContext = createContext<SmartViewContextType | undefined>(undefined);

export const SmartViewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, connectedPlayers, teams, clubs } = useAuth();
  const { isGlobalAdmin, isClubAdmin, isTeamManager } = useAuthorization();
  
  const [currentView, setCurrentView] = useState<ViewRole>('parent');
  const [availableViews, setAvailableViews] = useState<ViewRole[]>([]);
  const [primaryRole, setPrimaryRole] = useState<ViewRole>('parent');
  const [hasManuallySetView, setHasManuallySetView] = useState(false);

  // Load saved view preference on mount - only if it's still valid
  useEffect(() => {
    if (!profile || availableViews.length === 0) return;
    
    const savedView = localStorage.getItem(`smartview-${profile.id}`);
    // Only restore saved preference if it's a valid available view
    if (savedView && availableViews.includes(savedView as ViewRole)) {
      setCurrentView(savedView as ViewRole);
      setHasManuallySetView(true);
    } else {
      // Default to highest permission role (primaryRole will be set by the other useEffect)
      // Don't set here - let the primaryRole logic handle it
    }
  }, [profile, availableViews]);

  // Determine available views based on user's roles and relationships
  useEffect(() => {
    if (!profile) return;

    const views: ViewRole[] = [];
    logger.log('SmartView determining views for user:', profile.id);
    logger.log('Connected players:', connectedPlayers?.length);
    logger.log('Teams:', teams?.length);
    logger.log('Clubs:', clubs?.length);
    logger.log('Is global admin:', isGlobalAdmin);
    
    // Check for parent role (has connected players)
    if (connectedPlayers && connectedPlayers.length > 0) {
      views.push('parent');
      logger.log('Added parent view');
    }
    
    // Check for coach role (only if user has an actual staff role, not just team_parent)
    const staffRoles = ['coach', 'team_coach', 'team_manager', 'team_assistant_manager', 'admin', 'manager', 'global_admin'];
    const hasStaffRole = teams && teams.some(team => 
      team.userRole && staffRoles.includes(team.userRole)
    );
    
    if (hasStaffRole) {
      views.push('coach');
      logger.log('Added coach view - user has staff role:', teams?.map(t => t.userRole) || []);
    }
    
    // Check for team manager role
    if (isTeamManager()) {
      views.push('team_manager');
      logger.log('Added team_manager view');
    }
    
    // Check for club admin role
    if (isClubAdmin()) {
      views.push('club_admin');
      logger.log('Added club_admin view');
    }
    
    // Check for global admin role
    if (isGlobalAdmin) {
      views.push('global_admin');
      logger.log('Added global_admin view');
    }

    // Determine primary role based on activity and hierarchy
    let primary: ViewRole = 'parent';
    
    if (views.includes('global_admin')) {
      primary = 'global_admin';
    } else if (views.includes('club_admin')) {
      primary = 'club_admin';
    } else if (views.includes('team_manager')) {
      primary = 'team_manager';
    } else if (views.includes('coach') && teams && teams.length > 0) {
      primary = 'coach';
    } else if (views.includes('parent') && connectedPlayers && connectedPlayers.length > 0) {
      primary = 'parent';
    }

    logger.log('Available views:', views);
    logger.log('Primary role:', primary);
    
    setAvailableViews(views);
    setPrimaryRole(primary);
    
    // Until they choose one, the view follows their highest role. Roles arrive one after another, so someone who runs a
    // club must not stay on whichever of their other roles was read first.
    if (!hasManuallySetView && views.length > 0 && currentView !== primary) {
      setCurrentView(primary);
      logger.log('Auto-set current view to:', primary);
    }
  }, [profile, connectedPlayers, teams, clubs, isGlobalAdmin, isClubAdmin, isTeamManager, hasManuallySetView]);

  const isMultiRoleUser = availableViews.length > 1;

  const getViewLabel = (view: ViewRole): string => {
    const labels: Record<ViewRole, string> = {
      parent: 'Parent',
      player: 'Player',
      coach: 'Coach',
      team_manager: 'Team Manager',
      club_admin: 'Club Admin',
      global_admin: 'System Admin'
    };
    return labels[view];
  };

  // Enhanced setCurrentView function that persists to localStorage
  const handleSetCurrentView = (view: ViewRole) => {
    setCurrentView(view);
    setHasManuallySetView(true);
    if (profile) {
      localStorage.setItem(`smartview-${profile.id}`, view);
      logger.log('Manually set view to:', view);
    }
  };

  const value: SmartViewContextType = {
    currentView,
    setCurrentView: handleSetCurrentView,
    availableViews,
    isMultiRoleUser,
    primaryRole,
    getViewLabel,
  };

  return (
    <SmartViewContext.Provider value={value}>
      {children}
    </SmartViewContext.Provider>
  );
};

export const useSmartView = () => {
  const context = useContext(SmartViewContext);
  if (!context) {
    throw new Error('useSmartView must be used within a SmartViewProvider');
  }
  return context;
};