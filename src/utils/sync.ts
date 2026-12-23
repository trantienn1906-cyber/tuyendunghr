export type SyncTopic = 'jobs' | 'settings' | 'applications' | 'zones' | 'portal' | 'profiles';

interface SyncMessage {
  topic: SyncTopic;
  timestamp: number;
  senderId: string;
}

const CHANNEL_NAME = 'hrcnd_data_sync_v1';
const STORAGE_KEY = 'hrcnd_data_sync_event';
const SENDER_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!channel) {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return channel;
}

export function notifyDataSync(topic: SyncTopic): void {
  const payload: SyncMessage = {
    topic,
    timestamp: Date.now(),
    senderId: SENDER_ID,
  };

  try {
    getChannel()?.postMessage(payload);
  } catch {
    // ignore channel errors
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function subscribeDataSync(handler: (topic: SyncTopic) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const bc = getChannel();
  const onChannelMessage = (event: MessageEvent<SyncMessage>) => {
    const data = event.data;
    if (!data || data.senderId === SENDER_ID || !data.topic) return;
    handler(data.topic);
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const data = JSON.parse(event.newValue) as SyncMessage;
      if (!data || data.senderId === SENDER_ID || !data.topic) return;
      handler(data.topic);
    } catch {
      // ignore malformed payloads
    }
  };

  if (bc) {
    bc.addEventListener('message', onChannelMessage);
  }
  window.addEventListener('storage', onStorage);

  return () => {
    if (bc) {
      bc.removeEventListener('message', onChannelMessage);
    }
    window.removeEventListener('storage', onStorage);
  };
}
