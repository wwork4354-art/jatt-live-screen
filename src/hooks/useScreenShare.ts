import { useCallback, useEffect, useRef, useState } from 'react';

export type ShareMode = 'home' | 'host' | 'viewer';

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

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.services.mozilla.com' },
  ],
  iceCandidatePoolSize: 4,
};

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
      'Screen sharing is not supported in this browser. Please open this page in Google Chrome. (Yeh browser screen share support nahi karta — Google Chrome mein kholein.)'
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

    // Many older Android phones throw when audio: true is requested with getDisplayMedia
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
      // Final fallback with minimal constraints for legacy WebRTC implementations
      return await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
    }
  }
}

function getWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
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

  const wsRef = useRef<WebSocket | null>(null);
  const pingIntervalRef = useRef<number | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const hostPeersRef = useRef<Map<string, PeerEntry>>(new Map());
  const viewerPeerRef = useRef<PeerEntry | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const qualityRef = useRef<QualityPreset>('auto');
  const modeRef = useRef<ShareMode>('home');

  qualityRef.current = quality;
  modeRef.current = mode;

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

  const closeSocket = useCallback(() => {
    if (pingIntervalRef.current !== null) {
      window.clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'leave-room' }));
        }
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
  }, []);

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
      closeAllPeers();
      closeSocket();
      stopLocalTracks();
      releaseWakeLock();
      setRemoteStream(null);
      setViewerCount(0);
      setRoomCode('');
      setStatus(nextStatus);
      setMode(nextMode);
    },
    [closeAllPeers, closeSocket, releaseWakeLock, stopLocalTracks]
  );

  const sendSignal = useCallback((payload: Record<string, unknown>, targetId?: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'signal',
          ...(targetId ? { targetId } : {}),
          payload,
        })
      );
    }
  }, []);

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

  const connectWebSocket = useCallback((): Promise<WebSocket> => {
    closeSocket();
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      const timeout = window.setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          reject(new Error('Connection timed out. Please check your internet. (Connection time out ho gaya.)'));
        }
      }, 10000);

      ws.onopen = () => {
        window.clearTimeout(timeout);
        pingIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
        resolve(ws);
      };

      ws.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Could not connect to signaling server. (Server se rabta nahi ho saka.)'));
      };
    });
  }, [closeSocket]);

  const handleHostPeerJoin = useCallback(
    async (viewerId: string) => {
      const stream = localStreamRef.current;
      if (!stream) return;

      // Close existing connection for same viewerId if any
      const existing = hostPeersRef.current.get(viewerId);
      if (existing) {
        existing.pc.close();
        hostPeersRef.current.delete(viewerId);
      }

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
            // Older Android Chrome may reject setParameters — safe to ignore
          }
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal({ candidate: event.candidate.toJSON() }, viewerId);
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
          sendSignal({ sdp: pc.localDescription.toJSON() }, viewerId);
        }
      } catch {
        hostPeersRef.current.delete(viewerId);
        syncHostConnectionStatus();
      }
    },
    [sendSignal, syncHostConnectionStatus]
  );

  const handleHostSignal = useCallback(
    async (fromId: string, payload: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) => {
      const entry = hostPeersRef.current.get(fromId);
      if (!entry) return;

      try {
        if (payload.sdp) {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          for (const candidate of entry.pendingCandidates) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
          entry.pendingCandidates = [];
        } else if (payload.candidate) {
          if (entry.pc.remoteDescription) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } else {
            entry.pendingCandidates.push(payload.candidate);
          }
        }
      } catch {
        // Ignore transient signaling race
      }
    },
    []
  );

  const handleViewerSignal = useCallback(
    async (payload: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) => {
      try {
        if (payload.sdp && payload.sdp.type === 'offer') {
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
              sendSignal({ candidate: event.candidate.toJSON() });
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

          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          for (const candidate of entry.pendingCandidates) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
          entry.pendingCandidates = [];

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (pc.localDescription) {
            sendSignal({ sdp: pc.localDescription.toJSON() });
          }
        } else if (payload.candidate && viewerPeerRef.current) {
          const entry = viewerPeerRef.current;
          if (entry.pc.remoteDescription) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } else {
            entry.pendingCandidates.push(payload.candidate);
          }
        }
      } catch {
        setErrorMessage('WebRTC connection failed. Please try reconnecting. (Rabta toot gaya — dobara koshish karein.)');
        setStatus('error');
      }
    },
    [sendSignal]
  );

  const startSharing = useCallback(
    async (selectedQuality?: QualityPreset) => {
      const activeQuality = selectedQuality ?? qualityRef.current;
      if (selectedQuality) {
        setQuality(selectedQuality);
        qualityRef.current = selectedQuality;
      }

      setErrorMessage(null);
      closeAllPeers();
      closeSocket();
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

        const ws = await connectWebSocket();
        ws.onmessage = (event) => {
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(event.data as string) as Record<string, unknown>;
          } catch {
            return;
          }

          if (msg.type === 'room-created' && typeof msg.code === 'string') {
            setRoomCode(msg.code);
            setStatus('waiting');
          } else if (msg.type === 'viewer-joined' && typeof msg.viewerId === 'string') {
            void handleHostPeerJoin(msg.viewerId);
          } else if (msg.type === 'viewer-left' && typeof msg.viewerId === 'string') {
            const peer = hostPeersRef.current.get(msg.viewerId);
            if (peer) {
              peer.pc.close();
              hostPeersRef.current.delete(msg.viewerId);
            }
            syncHostConnectionStatus();
          } else if (msg.type === 'signal' && typeof msg.fromId === 'string' && msg.payload) {
            void handleHostSignal(
              msg.fromId,
              msg.payload as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }
            );
          }
        };

        ws.onclose = () => {
          if (modeRef.current === 'host' && localStreamRef.current) {
            setStatus('disconnected');
          }
        };

        ws.send(JSON.stringify({ type: 'create-room' }));
      } catch (err) {
        stopLocalTracks();
        releaseWakeLock();
        const domName = err instanceof DOMException ? err.name : '';
        if (domName === 'NotAllowedError' || domName === 'AbortError') {
          setErrorMessage(
            'Screen permission was cancelled. Tap Share Mobile Screen to allow access. (Screen ki ijazat nahi mili — dobara button dabayein.)'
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
      closeAllPeers,
      closeSocket,
      connectWebSocket,
      handleHostPeerJoin,
      handleHostSignal,
      releaseWakeLock,
      requestWakeLock,
      stopAll,
      stopLocalTracks,
      syncHostConnectionStatus,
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
      closeAllPeers();
      closeSocket();
      stopLocalTracks();
      setRemoteStream(null);
      setRoomCode(code);
      setMode('viewer');
      setStatus('connecting');
      void requestWakeLock();

      try {
        const ws = await connectWebSocket();
        ws.onmessage = (event) => {
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(event.data as string) as Record<string, unknown>;
          } catch {
            return;
          }

          if (msg.type === 'room-joined') {
            setStatus('connecting');
          } else if (msg.type === 'signal' && msg.payload) {
            void handleViewerSignal(
              msg.payload as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }
            );
          } else if (msg.type === 'host-left') {
            closeAllPeers();
            setRemoteStream(null);
            setStatus('disconnected');
            setErrorMessage(
              'Mobile stopped sharing the screen. (Mobile se screen sharing band kar di gayi hai.)'
            );
          } else if (msg.type === 'error') {
            const message =
              typeof msg.message === 'string'
                ? msg.message
                : 'Could not join room. (Room join nahi ho saka.)';
            closeAllPeers();
            setErrorMessage(message);
            setStatus('error');
          }
        };

        ws.onclose = () => {
          if (modeRef.current === 'viewer') {
            setStatus((prev) => (prev === 'connected' ? 'disconnected' : prev));
          }
        };

        ws.send(JSON.stringify({ type: 'join-room', code }));
      } catch (err) {
        releaseWakeLock();
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Connection error. Please check your network. (Network masla — dobara koshish karein.)'
        );
        setStatus('error');
      }
    },
    [
      closeAllPeers,
      closeSocket,
      connectWebSocket,
      handleViewerSignal,
      releaseWakeLock,
      requestWakeLock,
      stopLocalTracks,
    ]
  );

  const openViewerMode = useCallback(() => {
    setErrorMessage(null);
    setMode('viewer');
    setStatus('idle');
  }, []);

  const stopSharing = useCallback(() => {
    setErrorMessage(null);
    stopAll('home', 'idle');
  }, [stopAll]);

  useEffect(() => {
    return () => {
      stopAll('home', 'idle');
    };
  }, [stopAll]);

  return {
    mode,
    status,
    roomCode,
    viewerCount,
    localStream,
    remoteStream,
    errorMessage,
    quality,
    setQuality,
    setErrorMessage,
    startSharing,
    joinRoom,
    openViewerMode,
    stopSharing,
  };
}
