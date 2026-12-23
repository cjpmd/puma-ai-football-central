import { MobileLayout } from '@/components/layout/MobileLayout';
import { TrainingHome } from '@/components/training/TrainingHome';

export default function TrainingMobile() {
  return (
    <MobileLayout headerTitle="Training" showTabs={false}>
      <TrainingHome heading={false} />
    </MobileLayout>
  );
}
