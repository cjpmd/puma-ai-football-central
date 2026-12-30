
import { logger } from '@/lib/logger';
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, AlertCircle, CheckCircle } from 'lucide-react';
import { playerStatsRebuilder } from '@/services/stats/playerStatsRebuilder';
import { toast } from 'sonner';

export const PlayerStatsRebuilder: React.FC = () => {
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [rebuildStatus, setRebuildStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleSafeRebuild = async () => {
    setIsRebuilding(true);
    setRebuildStatus('idle');
    
    try {
      logger.log('🚀 Starting SAFE database function rebuild...');
      toast.info('Starting safe rebuild using database functions...');
      
      // Use ONLY the safe database function approach
      await playerStatsRebuilder.rebuildAllPlayerStats();
      
      logger.log('✅ Safe rebuild completed successfully');
      setRebuildStatus('success');
      toast.success('Successfully rebuilt all player statistics!');
      
      // Refresh the page to show updated data
      setTimeout(() => {
        window.location.reload();
      }, 2000);
      
    } catch (error) {
      logger.error('Error in safe rebuild:', error);
      setRebuildStatus('error');
      toast.error('Failed to rebuild player statistics. Check console for details.');
    } finally {
      setIsRebuilding(false);
    }
  };

  return (
    <Card className="border-success/30 bg-success/10">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-success">
          <RefreshCw className="h-5 w-5" />
          Safe Player Statistics Rebuilder
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="text-sm text-success">
          <p className="font-medium mb-2">Simple Position Tracking</p>
          <p>Positions and minutes should exactly match what was selected in Team Selection.</p>
          <p className="mt-2 font-medium">Process:</p>
          <ul className="list-disc list-inside space-y-1 text-xs">
            <li>Uses database function to safely clear and regenerate data</li>
            <li>Copies exact positions from event_selections to event_player_stats</li>
            <li>No position mapping or transformation - direct 1:1 copy</li>
            <li>Updates all player match_stats using proven database functions</li>
          </ul>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Button
            onClick={handleSafeRebuild}
            disabled={isRebuilding}
            className="flex items-center gap-2 bg-success hover:bg-success/90"
            variant="default"
          >
            <RefreshCw className={`h-4 w-4 ${isRebuilding ? 'animate-spin' : ''}`} />
            {isRebuilding ? 'Rebuilding...' : 'Safe Database Rebuild'}
          </Button>
        </div>

        {rebuildStatus === 'success' && (
          <div className="flex items-center gap-2 text-success">
            <CheckCircle className="h-4 w-4" />
            <span className="text-sm">Safe rebuild completed successfully! Page will refresh shortly.</span>
          </div>
        )}

        {rebuildStatus === 'error' && (
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-4 w-4" />
            <span className="text-sm">Rebuild failed. Check the console for error details.</span>
          </div>
        )}

        <Badge variant="outline" className="text-xs bg-success/10">
          Direct position copy - no transformations
        </Badge>
      </CardContent>
    </Card>
  );
};
