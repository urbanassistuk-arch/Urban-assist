/**
 * In-Memory Capacitor Bridge Mocks for Urban Assist Pro E2E Testing
 * Provides realistic hardware event simulation, listener subscriptions, and state persistence
 */

export interface MockPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export class MockPreferences {
  private store: Map<string, string> = new Map();

  async set(options: { key: string; value: string }): Promise<void> {
    this.store.set(options.key, options.value);
  }

  async get(options: { key: string }): Promise<{ value: string | null }> {
    return { value: this.store.get(options.key) ?? null };
  }

  async remove(options: { key: string }): Promise<void> {
    this.store.delete(options.key);
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  // Inspection helper
  dump(): Record<string, string> {
    return Object.fromEntries(this.store.entries());
  }
}

export class MockCamera {
  public lastRequestedSource: string | null = null;
  public mockPhotoResult: { base64String?: string; format?: string } | null = null;
  public shouldThrowCancellation: boolean = false;

  async getPhoto(options: { source?: any; resultType?: any; quality?: number }): Promise<any> {
    this.lastRequestedSource = options.source;
    if (this.shouldThrowCancellation) {
      throw new Error('User cancelled photos app');
    }
    if (!this.mockPhotoResult) {
      return {
        base64String: 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        format: 'jpeg',
      };
    }
    return this.mockPhotoResult;
  }
}

export class MockGeolocation {
  public mockPosition: MockPosition = {
    latitude: 51.5080,
    longitude: -0.1281,
    accuracy: 8,
    timestamp: Date.now(),
  };
  public permissionState: 'granted' | 'denied' | 'prompt' = 'granted';

  async checkPermissions(): Promise<{ location: string }> {
    return { location: this.permissionState };
  }

  async requestPermissions(): Promise<{ location: string }> {
    return { location: this.permissionState };
  }

  async getCurrentPosition(options?: any): Promise<{ coords: MockPosition; timestamp: number }> {
    if (this.permissionState !== 'granted') {
      throw new Error('Location permission denied');
    }
    return {
      coords: { ...this.mockPosition },
      timestamp: this.mockPosition.timestamp || Date.now(),
    };
  }

  setPosition(pos: Partial<MockPosition>) {
    this.mockPosition = {
      ...this.mockPosition,
      ...pos,
      timestamp: Date.now(),
    };
  }
}

export class MockPushNotifications {
  private listeners: Map<string, Array<(...args: any[]) => void>> = new Map();
  public registeredToken: string | null = null;
  public permissionState: 'granted' | 'denied' = 'granted';
  public registrationCalled: boolean = false;

  async checkPermissions(): Promise<{ receive: string }> {
    return { receive: this.permissionState };
  }

  async requestPermissions(): Promise<{ receive: string }> {
    return { receive: this.permissionState };
  }

  async addListener(eventName: string, callback: (...args: any[]) => void): Promise<{ remove: () => void }> {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, []);
    }
    this.listeners.get(eventName)!.push(callback);
    return {
      remove: () => {
        const list = this.listeners.get(eventName) || [];
        this.listeners.set(eventName, list.filter(cb => cb !== callback));
      },
    };
  }

  async register(): Promise<void> {
    this.registrationCalled = true;
    this.registeredToken = 'mock-fcm-device-token-abc123xyz456';
    // Emit registration event
    const regCallbacks = this.listeners.get('registration') || [];
    for (const cb of regCallbacks) {
      cb({ value: this.registeredToken });
    }
  }

  // Simulation triggers
  simulateIncomingNotification(notification: any) {
    const list = this.listeners.get('pushNotificationReceived') || [];
    for (const cb of list) {
      cb(notification);
    }
  }

  simulateNotificationAction(action: any) {
    const list = this.listeners.get('pushNotificationActionPerformed') || [];
    for (const cb of list) {
      cb(action);
    }
  }

  getListenerCount(eventName: string): number {
    return (this.listeners.get(eventName) || []).length;
  }
}

export class MockHaptics {
  public history: Array<{ method: string; options?: any }> = [];

  async impact(options: { style: string }): Promise<void> {
    this.history.push({ method: 'impact', options });
  }

  async notification(options: { type: string }): Promise<void> {
    this.history.push({ method: 'notification', options });
  }

  async vibrate(options?: any): Promise<void> {
    this.history.push({ method: 'vibrate', options });
  }

  clear() {
    this.history = [];
  }
}

export class MockApp {
  private backButtonListeners: Array<(event: { canGoBack: boolean }) => void> = [];
  public exitAppCalled: boolean = false;

  addListener(eventName: 'backButton', callback: (event: { canGoBack: boolean }) => void): { remove: () => void } {
    if (eventName === 'backButton') {
      this.backButtonListeners.push(callback);
    }
    return {
      remove: () => {
        this.backButtonListeners = this.backButtonListeners.filter(cb => cb !== callback);
      },
    };
  }

  exitApp(): void {
    this.exitAppCalled = true;
  }

  simulateHardwareBackButton(canGoBack: boolean = true) {
    for (const cb of this.backButtonListeners) {
      cb({ canGoBack });
    }
  }
}

export class MockNetwork {
  private listeners: Array<(status: { connected: boolean; connectionType: string }) => void> = [];
  public currentStatus = { connected: true, connectionType: 'wifi' };

  addListener(
    eventName: 'networkStatusChange',
    callback: (status: { connected: boolean; connectionType: string }) => void
  ): { remove: () => void } {
    this.listeners.push(callback);
    return {
      remove: () => {
        this.listeners = this.listeners.filter(cb => cb !== callback);
      },
    };
  }

  setStatus(connected: boolean, connectionType: string = 'cellular') {
    this.currentStatus = { connected, connectionType };
    for (const cb of this.listeners) {
      cb(this.currentStatus);
    }
  }
}

export interface MockCapacitorEnvironment {
  isNative: boolean;
  preferences: MockPreferences;
  camera: MockCamera;
  geolocation: MockGeolocation;
  pushNotifications: MockPushNotifications;
  haptics: MockHaptics;
  app: MockApp;
  network: MockNetwork;
}

export function createMockCapacitorEnvironment(isNative: boolean = true): MockCapacitorEnvironment {
  return {
    isNative,
    preferences: new MockPreferences(),
    camera: new MockCamera(),
    geolocation: new MockGeolocation(),
    pushNotifications: new MockPushNotifications(),
    haptics: new MockHaptics(),
    app: new MockApp(),
    network: new MockNetwork(),
  };
}
