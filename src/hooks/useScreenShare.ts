import mqtt, { type MqttClient } from 'mqtt';
import { useCallback, useEffect, useRef, useState } from 'react';

export type ShareMode = 'home' | 'host' | 'viewer' | 'sync' | 'ai-screen';

export type ConnectionStatus =
  | 'idle'
  | 'starting'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export type QualityPreset = 'auto' | 'fhd' | 'saver';

interface PeerEntry {
  pc: RTCPeerConnection;
  pendingCandidates: RTCIceCandidateInit[];
  state: RTCPeerConnectionState;
}

const MQTT_BROKERS = [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
];

const TOPIC_PREFIX = 'screenbridge/live/v1';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 4,
};

function randomId(length = 8): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      out += chars[bytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return out;
}

function generateRoomCode(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return (100000 + (arr[0] % 900000)).toString();
  }
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function getVideoConstraints(preset: QualityPreset): MediaTrackConstraints {
  switch (preset) {
    case 'fhd':
      return {
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        frameRate: { ideal: 30, max: 60 },
      };
    case 'saver':
      return {
        width: { ideal: 854 },
        height: { ideal: 480 },
        frameRate: { ideal: 20, max: 24 },
      };
    case 'auto':
    default:
      return {
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 },
        frameRate: { ideal: 24, max: 30 },
      };
  }
}

function getMaxBitrate(preset: QualityPreset): number {
  switch (preset) {
    case 'fhd':
      return 3_500_000;
    case 'saver':
      return 850_000;
    case 'auto':
    default:
      return 1_800_000;
  }
}

async function captureScreenStream(preset: QualityPreset): Promise<MediaStream> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
    throw new Error(
      'Screen sharing is not supported in this browser. Please open in Google Chrome. (Yeh browser screen share support nahi karta — Google Chrome mein kholein.)'
    );
  }

  const video = getVideoConstraints(preset);

  try {
    return await navigator.mediaDevices.getDisplayMedia({
      video,
      audio: true,
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      throw err;
    }

    try {
      return await navigator.mediaDevices.getDisplayMedia({
        video,
        audio: false,
      });
    } catch (secondErr) {
      const secondName = secondErr instanceof DOMException ? secondErr.name : '';
      if (secondName === 'NotAllowedError' || secondName === 'AbortError') {
        throw secondErr;
      }
      return await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
    }
  }
}

function connectSingleBroker(url: string): Promise<MqttClient> {
  return new Promise((resolve, reject) => {
    const client = mqtt.connect(url, {
      clientId: `sb_${randomId(10)}`,
      protocolVersion: 4,
      keepalive: 30,
      reconnectPeriod: 2500,
      connectTimeout: 7000,
      clean: true,
    });

    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        client.end(true);
        reject(new Error(`Timeout connecting to ${url}`));
      }
    }, 7500);

    client.once('connect', () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(client);
      }
    });

    client.once('error', (err) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        client.end(true);
        reject(err);
      }
    });
  });
}

export function useScreenShare() {
  const [mode, setMode] = useState<ShareMode>('home');
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [roomCode, setRoomCode] = useState<string>('');
  const [viewerCount, setViewerCount] = useState<number>(0);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [quality, setQuality] = useState<QualityPreset>('auto');
  const [syncedText, setSyncedText] = useState<string>('');

  const mqttRef = useRef<MqttClient | null>(null);
  const mqttConnectingRef = useRef<Promise<MqttClient> | null>(null);
  const activeTopicsRef = useRef<string[]>([]);
  const localStreamRef = useRef<MediaStream | null>(null);
  const hostPeersRef = useRef<Map<string, PeerEntry>>(new Map());
  const viewerPeerRef = useRef<PeerEntry | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const qualityRef = useRef<QualityPreset>('auto');
  const modeRef = useRef<ShareMode>('home');
  const roomCodeRef = useRef<string>('');
  const viewerIdRef = useRef<string>('');
  const syncSenderIdRef = useRef<string>(`txt_${randomId(8)}`);
  const syncPublishTimerRef = useRef<number | null>(null);
  const joinRetryTimerRef = useRef<number | null>(null);
  const joinTimeoutTimerRef = useRef<number | null>(null);

  qualityRef.current = quality;
  modeRef.current = mode;

  const clearJoinTimers = useCallback(() => {
    if (joinRetryTimerRef.current !== null) {
      window.clearTimeout(joinRetryTimerRef.current);
      joinRetryTimerRef.current = null;
    }
    if (joinTimeoutTimerRef.current !== null) {
      window.clearTimeout(joinTimeoutTimerRef.current);
      joinTimeoutTimerRef.current = null;
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      if ('wakeLock' in navigator && navigator.wakeLock) {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      }
    } catch {
      // Ignore if wakeLock is unavailable or denied
    }
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const entry of hostPeersRef.current.values()) {
      try {
        entry.pc.onicecandidate = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.oniceconnectionstatechange = null;
        entry.pc.close();
      } catch {
        // Ignore close errors
      }
    }
    hostPeersRef.current.clear();

    if (viewerPeerRef.current) {
      try {
        viewerPeerRef.current.pc.onicecandidate = null;
        viewerPeerRef.current.pc.ontrack = null;
        viewerPeerRef.current.pc.onconnectionstatechange = null;
        viewerPeerRef.current.pc.oniceconnectionstatechange = null;
        viewerPeerRef.current.pc.close();
      } catch {
        // Ignore close errors
      }
      viewerPeerRef.current = null;
    }
  }, []);

  const publishMqtt = useCallback((topic: string, data: Record<string, unknown>, qos: 0 | 1 = 1) => {
    const client = mqttRef.current;
    if (client && client.connected) {
      client.publish(topic, JSON.stringify(data), { qos });
    }
  }, []);

  const cleanupMqttSession = useCallback(() => {
    clearJoinTimers();
    if (syncPublishTimerRef.current !== null) {
      window.clearTimeout(syncPublishTimerRef.current);
      syncPublishTimerRef.current = null;
    }
    const client = mqttRef.current;
    const code = roomCodeRef.current;

    if (client && client.connected && code) {
      if (modeRef.current === 'host') {
        client.publish(
          `${TOPIC_PREFIX}/${code}/broadcast`,
          JSON.stringify({ type: 'host-left' }),
          { qos: 1 }
        );
      } else if (modeRef.current === 'viewer' && viewerIdRef.current) {
        client.publish(
          `${TOPIC_PREFIX}/${code}/host`,
          JSON.stringify({ type: 'leave', viewerId: viewerIdRef.current }),
          { qos: 1 }
        );
      }
    }

    if (client && activeTopicsRef.current.length > 0) {
      try {
        client.unsubscribe(activeTopicsRef.current);
      } catch {
        // Ignore unsubscribe error
      }
    }
    activeTopicsRef.current = [];

    if (client) {
      client.removeAllListeners('message');
    }
  }, [clearJoinTimers]);

  const stopLocalTracks = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.onended = null;
        track.stop();
      }
      localStreamRef.current = null;
    }
    setLocalStream(null);
  }, []);

  const stopAll = useCallback(
    (nextMode: ShareMode = 'home', nextStatus: ConnectionStatus = 'idle') => {
      cleanupMqttSession();
      closeAllPeers();
      stopLocalTracks();
      releaseWakeLock();
      roomCodeRef.current = '';
      viewerIdRef.current = '';
      setRemoteStream(null);
      setViewerCount(0);
      setRoomCode('');
      setStatus(nextStatus);
      setMode(nextMode);
    },
    [cleanupMqttSession, closeAllPeers, releaseWakeLock, stopLocalTracks]
  );

  const ensureMqttClient = useCallback(async (): Promise<MqttClient> => {
    if (mqttRef.current && mqttRef.current.connected) {
      return mqttRef.current;
    }

    if (mqttConnectingRef.current) {
      return mqttConnectingRef.current;
    }

    const promise = (async () => {
      if (mqttRef.current) {
        try {
          mqttRef.current.end(true);
        } catch {
          // Ignore
        }
        mqttRef.current = null;
      }

      for (const brokerUrl of MQTT_BROKERS) {
        try {
          const client = await connectSingleBroker(brokerUrl);
          mqttRef.current = client;
          return client;
        } catch {
          // Try next public MQTT broker
        }
      }

      throw new Error(
        'Could not connect to public signaling network. Check your internet. (Internet check karein — signaling se rabta nahi hua.)'
      );
    })();

    mqttConnectingRef.current = promise;
    try {
      return await promise;
    } finally {
      mqttConnectingRef.current = null;
    }
  }, []);

  // Pre-warm public MQTT connection quietly on page load so status stays "Ready / Tayyar Hai"
  useEffect(() => {
    ensureMqttClient().catch(() => {});
    return () => {
      if (mqttRef.current) {
        mqttRef.current.end(true);
        mqttRef.current = null;
      }
    };
  }, [ensureMqttClient]);

  const handleSyncIncoming = useCallback((payload: string) => {
    try {
      const msg = JSON.parse(payload) as { senderId?: unknown; text?: unknown };
      if (msg.senderId === syncSenderIdRef.current) return;
      if (typeof msg.text === 'string') {
        setSyncedText(msg.text);
      }
    } catch {
      // Ignore malformed sync payload
    }
  }, []);

  const sendSyncedText = useCallback(
    (nextText: string, immediate = false) => {
      setSyncedText(nextText);
      const code = roomCodeRef.current;
      if (!code) return;

      const syncTopic = `${TOPIC_PREFIX}/${code}/sync`;
      if (syncPublishTimerRef.current !== null) {
        window.clearTimeout(syncPublishTimerRef.current);
        syncPublishTimerRef.current = null;
      }

      const emit = () => {
        publishMqtt(
          syncTopic,
          {
            senderId: syncSenderIdRef.current,
            text: nextText,
            ts: Date.now(),
          },
          0
        );
      };

      if (immediate) {
        emit();
      } else {
        // Lightweight 70ms coalesce for lag-free typing on 3GB RAM Android phones
        syncPublishTimerRef.current = window.setTimeout(emit, 70);
      }
    },
    [publishMqtt]
  );

  const syncHostConnectionStatus = useCallback(() => {
    const entries = Array.from(hostPeersRef.current.values());
    if (entries.length === 0) {
      setViewerCount(0);
      setStatus('waiting');
      return;
    }
    const connectedCount = entries.filter((e) => e.state === 'connected').length;
    setViewerCount(entries.length);
    if (connectedCount > 0) {
      setStatus('connected');
    } else {
      setStatus('connecting');
    }
  }, []);

  const handleHostPeerJoin = useCallback(
    async (code: string, viewerId: string) => {
      const stream = localStreamRef.current;
      if (!stream) return;

      const existing = hostPeersRef.current.get(viewerId);
      if (existing) {
        existing.pc.close();
        hostPeersRef.current.delete(viewerId);
      }

      const viewerTopic = `${TOPIC_PREFIX}/${code}/viewer/${viewerId}`;
      const pc = new RTCPeerConnection(RTC_CONFIG);
      const entry: PeerEntry = { pc, pendingCandidates: [], state: 'connecting' };
      hostPeersRef.current.set(viewerId, entry);
      syncHostConnectionStatus();

      for (const track of stream.getTracks()) {
        if (track.kind === 'video' && 'contentHint' in track) {
          try {
            track.contentHint = 'detail';
          } catch {
            // Ignore unsupported contentHint
          }
        }
        const sender = pc.addTrack(track, stream);
        if (track.kind === 'video' && typeof sender.getParameters === 'function') {
          try {
            const params = sender.getParameters();
            if (params.encodings && params.encodings.length > 0) {
              params.encodings[0].maxBitrate = getMaxBitrate(qualityRef.current);
              await sender.setParameters(params);
            }
          } catch {
            // Safe to ignore on older Android Chrome
          }
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          publishMqtt(viewerTopic, {
            type: 'candidate',
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        entry.state = pc.connectionState;
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          hostPeersRef.current.delete(viewerId);
        }
        syncHostConnectionStatus();
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          entry.state = 'connected';
          syncHostConnectionStatus();
        } else if (pc.iceConnectionState === 'failed') {
          hostPeersRef.current.delete(viewerId);
          syncHostConnectionStatus();
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (pc.localDescription) {
          publishMqtt(viewerTopic, {
            type: 'offer',
            sdp: pc.localDescription.toJSON(),
          });
        }
      } catch {
        hostPeersRef.current.delete(viewerId);
        syncHostConnectionStatus();
      }
    },
    [publishMqtt, syncHostConnectionStatus]
  );

  const handleHostMessage = useCallback(
    async (code: string, msg: Record<string, unknown>) => {
      const viewerId = typeof msg.viewerId === 'string' ? msg.viewerId : '';
      if (!viewerId) return;

      if (msg.type === 'join') {
        await handleHostPeerJoin(code, viewerId);
        return;
      }

      if (msg.type === 'leave') {
        const peer = hostPeersRef.current.get(viewerId);
        if (peer) {
          peer.pc.close();
          hostPeersRef.current.delete(viewerId);
        }
        syncHostConnectionStatus();
        return;
      }

      const entry = hostPeersRef.current.get(viewerId);
      if (!entry) return;

      try {
        if (msg.type === 'answer' && msg.sdp) {
          await entry.pc.setRemoteDescription(
            new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)
          );
          for (const candidate of entry.pendingCandidates) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
          entry.pendingCandidates = [];
        } else if (msg.type === 'candidate' && msg.candidate) {
          const candidate = msg.candidate as RTCIceCandidateInit;
          if (entry.pc.remoteDescription) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
          } else {
            entry.pendingCandidates.push(candidate);
          }
        }
      } catch {
        // Ignore transient signaling race
      }
    },
    [handleHostPeerJoin, syncHostConnectionStatus]
  );

  const handleViewerMessage = useCallback(
    async (code: string, viewerId: string, msg: Record<string, unknown>) => {
      const hostTopic = `${TOPIC_PREFIX}/${code}/host`;

      if (msg.type === 'host-left') {
        clearJoinTimers();
        closeAllPeers();
        setRemoteStream(null);
        setStatus('disconnected');
        setErrorMessage(
          'Screen sharing stopped by host. (Doosri side se screen share band kar di gayi hai.)'
        );
        return;
      }

      try {
        if (msg.type === 'offer' && msg.sdp) {
          clearJoinTimers();
          if (viewerPeerRef.current) {
            viewerPeerRef.current.pc.close();
          }

          const pc = new RTCPeerConnection(RTC_CONFIG);
          const entry: PeerEntry = { pc, pendingCandidates: [], state: 'connecting' };
          viewerPeerRef.current = entry;
          setStatus('connecting');

          const fallbackStream = new MediaStream();

          pc.ontrack = (event) => {
            if (event.streams && event.streams[0]) {
              setRemoteStream(event.streams[0]);
            } else {
              fallbackStream.addTrack(event.track);
              setRemoteStream(new MediaStream(fallbackStream.getTracks()));
            }
          };

          pc.onicecandidate = (event) => {
            if (event.candidate) {
              publishMqtt(hostTopic, {
                type: 'candidate',
                viewerId,
                candidate: event.candidate.toJSON(),
              });
            }
          };

          pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'connected') {
              setStatus('connected');
            } else if (pc.connectionState === 'connecting') {
              setStatus('connecting');
            } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
              setStatus('disconnected');
            }
          };

          pc.oniceconnectionstatechange = () => {
            if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
              setStatus('connected');
            } else if (pc.iceConnectionState === 'failed') {
              setStatus('disconnected');
            }
          };

          await pc.setRemoteDescription(
            new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)
          );
          for (const candidate of entry.pendingCandidates) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
          entry.pendingCandidates = [];

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (pc.localDescription) {
            publishMqtt(hostTopic, {
              type: 'answer',
              viewerId,
              sdp: pc.localDescription.toJSON(),
            });
          }
        } else if (msg.type === 'candidate' && msg.candidate && viewerPeerRef.current) {
          const entry = viewerPeerRef.current;
          const candidate = msg.candidate as RTCIceCandidateInit;
          if (entry.pc.remoteDescription) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
          } else {
            entry.pendingCandidates.push(candidate);
          }
        }
      } catch {
        setErrorMessage(
          'WebRTC connection failed. Please reconnect. (Rabta toot gaya — dobara koshish karein.)'
        );
        setStatus('error');
      }
    },
    [clearJoinTimers, closeAllPeers, publishMqtt]
  );

  // Single-device local screen capture directly for Mobile-to-AI / PC-to-AI
  const startAiScreen = useCallback(async () => {
    setErrorMessage(null);
    cleanupMqttSession();
    closeAllPeers();
    stopLocalTracks();
    setMode('ai-screen');
    setStatus('starting');

    try {
      const stream = await captureScreenStream(qualityRef.current);
      localStreamRef.current = stream;
      setLocalStream(stream);
      setStatus('connected');
      void requestWakeLock();

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopAll('home', 'idle');
        };
      }
    } catch (err) {
      stopLocalTracks();
      releaseWakeLock();
      const domName = err instanceof DOMException ? err.name : '';
      if (domName === 'NotAllowedError' || domName === 'AbortError') {
        setErrorMessage(
          'Screen permission cancelled. Tap Share Screen to allow access. (Screen ki ijazat nahi mili.)'
        );
        setMode('home');
        setStatus('idle');
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : 'Could not share screen.');
      setMode('home');
      setStatus('error');
    }
  }, [cleanupMqttSession, closeAllPeers, releaseWakeLock, requestWakeLock, stopAll, stopLocalTracks]);

  const startSharing = useCallback(
    async (selectedQuality?: QualityPreset) => {
      const activeQuality = selectedQuality ?? qualityRef.current;
      if (selectedQuality) {
        setQuality(selectedQuality);
        qualityRef.current = selectedQuality;
      }

      setErrorMessage(null);
      cleanupMqttSession();
      closeAllPeers();
      stopLocalTracks();
      setMode('host');
      setStatus('starting');

      try {
        const stream = await captureScreenStream(activeQuality);
        localStreamRef.current = stream;
        setLocalStream(stream);
        void requestWakeLock();

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            stopAll('home', 'idle');
          };
        }

        const client = await ensureMqttClient();
        const code = generateRoomCode();
        const hostTopic = `${TOPIC_PREFIX}/${code}/host`;
        const syncTopic = `${TOPIC_PREFIX}/${code}/sync`;

        roomCodeRef.current = code;
        activeTopicsRef.current = [hostTopic, syncTopic];

        client.removeAllListeners('message');
        client.on('message', (topic, payload) => {
          if (topic === syncTopic) {
            handleSyncIncoming(payload.toString());
            return;
          }
          if (topic !== hostTopic) return;
          try {
            const msg = JSON.parse(payload.toString()) as Record<string, unknown>;
            void handleHostMessage(code, msg);
          } catch {
            // Ignore invalid JSON
          }
        });

        await new Promise<void>((resolve, reject) => {
          client.subscribe([hostTopic, syncTopic], { qos: 1 }, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });

        setRoomCode(code);
        setStatus('waiting');
      } catch (err) {
        stopLocalTracks();
        releaseWakeLock();
        const domName = err instanceof DOMException ? err.name : '';
        if (domName === 'NotAllowedError' || domName === 'AbortError') {
          setErrorMessage(
            'Screen permission was cancelled. Tap Share My Screen to allow access. (Screen ki ijazat nahi mili — dobara button dabayein.)'
          );
          setMode('home');
          setStatus('idle');
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Could not start screen sharing. (Screen share shuru nahi ho saki.)';
        setErrorMessage(message);
        setMode('home');
        setStatus('error');
      }
    },
    [
      cleanupMqttSession,
      closeAllPeers,
      ensureMqttClient,
      handleHostMessage,
      handleSyncIncoming,
      releaseWakeLock,
      requestWakeLock,
      stopAll,
      stopLocalTracks,
    ]
  );

  const joinRoom = useCallback(
    async (rawCode: string) => {
      const code = rawCode.replace(/\D/g, '').slice(0, 6);
      if (code.length !== 6) {
        setErrorMessage('Please enter a 6-digit Room Code. (6 hindson ka Room Code daalein.)');
        return;
      }

      setErrorMessage(null);
      cleanupMqttSession();
      closeAllPeers();
      stopLocalTracks();
      setRemoteStream(null);
      setRoomCode(code);
      setMode('viewer');
      setStatus('connecting');
      void requestWakeLock();

      try {
        const client = await ensureMqttClient();
        const viewerId = `v_${randomId(10)}`;
        const hostTopic = `${TOPIC_PREFIX}/${code}/host`;
        const viewerTopic = `${TOPIC_PREFIX}/${code}/viewer/${viewerId}`;
        const broadcastTopic = `${TOPIC_PREFIX}/${code}/broadcast`;
        const syncTopic = `${TOPIC_PREFIX}/${code}/sync`;

        roomCodeRef.current = code;
        viewerIdRef.current = viewerId;
        activeTopicsRef.current = [viewerTopic, broadcastTopic, syncTopic];

        client.removeAllListeners('message');
        client.on('message', (topic, payload) => {
          if (topic === syncTopic) {
            handleSyncIncoming(payload.toString());
            return;
          }
          if (topic !== viewerTopic && topic !== broadcastTopic) return;
          try {
            const msg = JSON.parse(payload.toString()) as Record<string, unknown>;
            void handleViewerMessage(code, viewerId, msg);
          } catch {
            // Ignore invalid JSON
          }
        });

        await new Promise<void>((resolve, reject) => {
          client.subscribe([viewerTopic, broadcastTopic, syncTopic], { qos: 1 }, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });

        publishMqtt(hostTopic, { type: 'join', viewerId });

        joinRetryTimerRef.current = window.setTimeout(() => {
          if (!viewerPeerRef.current && modeRef.current === 'viewer') {
            publishMqtt(hostTopic, { type: 'join', viewerId });
          }
        }, 2500);

        joinTimeoutTimerRef.current = window.setTimeout(() => {
          if (!viewerPeerRef.current && modeRef.current === 'viewer') {
            setErrorMessage(
              'No live video stream found for this code (Live Typing Sync is still active if both devices are in this room). (Is code par live screen nahi mili — agar sirf typing sync karni hai to neeche Text Pad use karein.)'
            );
            setStatus('waiting');
          }
        }, 9000);
      } catch (err) {
        releaseWakeLock();
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Connection error. Check your internet. (Internet masla — dobara koshish karein.)'
        );
        setStatus('error');
      }
    },
    [
      cleanupMqttSession,
      closeAllPeers,
      ensureMqttClient,
      handleSyncIncoming,
      handleViewerMessage,
      publishMqtt,
      releaseWakeLock,
      requestWakeLock,
      stopLocalTracks,
    ]
  );

  // Text-only sync room (connect Mobile & PC clipboard/typing without needing screen capture)
  const connectSyncRoom = useCallback(
    async (rawCode?: string) => {
      const code = rawCode ? rawCode.replace(/\D/g, '').slice(0, 6) : generateRoomCode();
      if (code.length !== 6) {
        setErrorMessage('Please enter a 6-digit Room Code. (6 hindson ka Room Code daalein.)');
        return;
      }

      setErrorMessage(null);
      cleanupMqttSession();
      closeAllPeers();
      stopLocalTracks();
      setRemoteStream(null);
      setRoomCode(code);
      setMode('sync');
      setStatus('connecting');

      try {
        const client = await ensureMqttClient();
        const syncTopic = `${TOPIC_PREFIX}/${code}/sync`;
        roomCodeRef.current = code;
        activeTopicsRef.current = [syncTopic];

        client.removeAllListeners('message');
        client.on('message', (topic, payload) => {
          if (topic === syncTopic) {
            handleSyncIncoming(payload.toString());
          }
        });

        await new Promise<void>((resolve, reject) => {
          client.subscribe(syncTopic, { qos: 1 }, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });

        setStatus('connected');
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Could not connect text sync room.'
        );
        setStatus('error');
      }
    },
    [cleanupMqttSession, closeAllPeers, ensureMqttClient, handleSyncIncoming, stopLocalTracks]
  );

  const stopSharing = useCallback(() => {
    setErrorMessage(null);
    stopAll('home', 'idle');
  }, [stopAll]);

  useEffect(() => {
    return () => {
      cleanupMqttSession();
      closeAllPeers();
      stopLocalTracks();
      releaseWakeLock();
    };
  }, [cleanupMqttSession, closeAllPeers, releaseWakeLock, stopLocalTracks]);

  return {
    mode,
    status,
    roomCode,
    viewerCount,
    localStream,
    remoteStream,
    errorMessage,
    quality,
    syncedText,
    setQuality,
    setErrorMessage,
    sendSyncedText,
    startAiScreen,
    startSharing,
    joinRoom,
    connectSyncRoom,
    stopSharing,
  };
}
