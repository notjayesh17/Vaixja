import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-[12px] border px-3 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--vx-warning) 18%, var(--vx-surface-elevated))',
        borderColor: 'color-mix(in srgb, var(--vx-warning) 45%, var(--vx-border))',
        color: 'var(--vx-warning)',
      }}
    >
      <WifiOff className="h-3.5 w-3.5" />
      Offline Mode — Local SQLite active
    </div>
  );
}
