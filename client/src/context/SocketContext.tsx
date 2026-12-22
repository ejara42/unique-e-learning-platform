import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { INotification } from '../types';
import { api, getSessionToken, getSocketBaseUrl } from '../api';
import { useApp } from './AppContext';

interface SocketContextType {
  socket: Socket | null;
  notifications: INotification[];
  unreadCount: number;
  isConnected: boolean;
  refreshNotifications: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useApp();
  const [notifications, setNotifications] = useState<INotification[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [socketState, setSocketState] = useState<Socket | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const refreshNotifications = useCallback(async () => {
    if (!currentUser || typeof api.getNotifications !== 'function') {
      setNotifications([]);
      return;
    }
    try {
      const res = await api.getNotifications();
      setNotifications(Array.isArray(res?.notifications) ? res.notifications : []);
    } catch {
      // keep silent in degraded / mock modes
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      setNotifications([]);
      setIsConnected(false);
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketState(null);
      return;
    }

    void refreshNotifications();

    let socket: Socket | null = null;
    try {
      const sessionToken = getSessionToken();
      socket = io(getSocketBaseUrl(), {
        withCredentials: true,
        auth: sessionToken ? { token: sessionToken } : undefined,
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
      });

      socket.on('connect', () => setIsConnected(true));
      socket.on('disconnect', () => setIsConnected(false));
      socket.on('notification:new', (incoming: INotification) => {
        if (!incoming?.id) return;
        setNotifications(prev => {
          if (prev.some(item => item.id === incoming.id)) return prev;
          return [incoming, ...prev].slice(0, 50);
        });
      });

      socketRef.current = socket;
      setSocketState(socket);
    } catch {
      setIsConnected(false);
      setSocketState(null);
    }

    return () => {
      if (socket) {
        socket.disconnect();
      }
      socketRef.current = null;
      setSocketState(null);
      setIsConnected(false);
    };
  }, [currentUser, refreshNotifications]);

  const markRead = useCallback(async (id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
    if (typeof api.markNotificationRead === 'function') {
      try {
        await api.markNotificationRead(id);
      } catch {
        // non-fatal optimistic update
      }
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    if (typeof api.markAllNotificationsRead === 'function') {
      try {
        await api.markAllNotificationsRead();
      } catch {
        // non-fatal optimistic update
      }
    }
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <SocketContext.Provider
      value={{
        socket: socketState,
        notifications,
        unreadCount,
        isConnected,
        refreshNotifications,
        markRead,
        markAllRead,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    return {
      socket: null,
      notifications: [],
      unreadCount: 0,
      isConnected: false,
      refreshNotifications: async () => undefined,
      markRead: async () => undefined,
      markAllRead: async () => undefined,
    } as SocketContextType;
  }
  return ctx;
};
