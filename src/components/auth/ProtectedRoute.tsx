
import { useEffect, useMemo } from 'react';
import { logger } from '@/lib/logger';
import { useLocation, useNavigate } from '@/lib/router-compat';
import { useAuth } from '@/contexts/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { session, loading, user } = useAuth();
  const location = useLocation();
  // Stable, plain snapshot of where the visitor was heading. Passing the live
  // location object would nest the previous state inside the new one on every
  // render and loop the redirect.
  const from = useMemo(
    () => ({ pathname: location.pathname, search: location.search, hash: location.hash }),
    [location.pathname, location.search, location.hash],
  );

  const navigate = useNavigate();
  const signedOut = !loading && (!session || !user);

  // Redirect once per signed-out state. A <Navigate> element here re-fires on
  // every re-render the navigation itself causes, which loops.
  useEffect(() => {
    if (signedOut) {
      logger.log('No session or user, redirecting to auth');
      navigate('/auth', { state: { from }, replace: true });
    }
  }, [signedOut, navigate, from]);

  logger.log('ProtectedRoute - loading:', loading, 'session:', !!session, 'user:', !!user);

  if (loading) {
    return (
      <div className="safe-area-root flex justify-center items-center h-dvh">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
        <span className="ml-2">Loading...</span>
      </div>
    );
  }

  if (!session || !user) {
    return null;
  }

  return <>{children}</>;
};
