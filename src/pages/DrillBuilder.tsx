import { useState } from 'react';

import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { DrillBuilder } from '@/components/training/drill-board/DrillBuilder';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { useNavigate, useSearchParams } from '@/lib/router-compat';

export default function DrillBuilderPage() {
  // Turning a phone on its side makes it as wide as a small computer. Swapping the page then would throw the drawing away.
  const [phone] = useState(useMobileDetection());
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const library = () => navigate('/training?view=drills');
  const builder = <DrillBuilder drillId={params.get('drill')} leaveTo="Drills" onSaved={library} onLeave={library} />;
  return phone ? <MobileLayout headerTitle="Drill builder" showTabs={false}>{builder}</MobileLayout> : <SafeDashboardLayout>{builder}</SafeDashboardLayout>;
}
