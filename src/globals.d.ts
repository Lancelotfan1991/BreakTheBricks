interface CapacitorHapticsPlugin {
  impact(opts: { style: string }): Promise<void>;
  vibrate(opts: { duration: number }): Promise<void>;
}

interface Window {
  webkitAudioContext?: typeof AudioContext;
  __game?: Record<string, unknown>;
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: { Haptics?: CapacitorHapticsPlugin };
  };
}