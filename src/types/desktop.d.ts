export type DesktopResolution = '1280x720' | '1600x900' | '1920x1080' | '2560x1440' | 'native';

export interface DesktopWindowState {
  fullscreen: boolean;
  maximized: boolean;
  bounds: { x: number; y: number; width: number; height: number } | null;
  display: { width: number; height: number } | null;
}

export interface AetherfallDesktopBridge {
  readonly isDesktop: true;
  readonly platform: string;
  readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  minimize(): Promise<boolean>;
  close(): Promise<boolean>;
  toggleFullscreen(): Promise<boolean>;
  setResolution(preset: DesktopResolution): Promise<boolean>;
  getWindowState(): Promise<DesktopWindowState>;
  onWindowState(callback: (state: DesktopWindowState) => void): () => void;
}

declare global {
  interface Window {
    aetherfallDesktop?: AetherfallDesktopBridge;
  }
  interface GlobalThis {
    aetherfallDesktop?: AetherfallDesktopBridge;
  }
}

export {};
