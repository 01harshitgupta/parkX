'use client';

import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { getAccessToken, SOCKET_URL } from '@/lib/api';

let sharedSocket: Socket | null = null;

export function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(SOCKET_URL, {
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return sharedSocket;
}

export function useSocket(active = true) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!active) return;
    const socket = getSocket();
    const token = getAccessToken();
    socket.auth = token ? { token } : {};

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);

    if (!socket.connected) {
      socket.connect();
    } else {
      setConnected(true);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [active]);

  return { socket: getSocket(), connected };
}
