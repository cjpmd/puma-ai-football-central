import type { ReactNode } from 'react';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { useMobileDetection } from '@/hooks/useMobileDetection';

/** The frame around the trip pages, for either size of screen. */
export function TripFrame({ children }: { children: ReactNode }) {
  const isMobile = useMobileDetection();
  const body = <div className="mx-auto max-w-4xl space-y-5 pb-10">{children}</div>;
  return isMobile ? <MobileLayout headerTitle="Trips away">{body}</MobileLayout> : <SafeDashboardLayout>{body}</SafeDashboardLayout>;
}
