"use client";

import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '@/config/env';
import { useAuth } from '@/context/AuthContext';

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const { token, logout } = useAuth();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!token) {
      return undefined;
    }

    // Conecta ao servidor Backend enviando o JWT no handshake
    const socketInstance = io(SOCKET_URL, {
      transports: ['websocket'],
      auth: { token },
    });

    socketInstance.on('connect', () => {
      console.log('✅ Conectado ao servidor de Coup!');
      setSocket(socketInstance);
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      console.log('❌ Desconectado do servidor.');
      setIsConnected(false);
    });

    socketInstance.on('connect_error', (err) => {
      console.error('❌ Erro de conexão Socket.IO:', err.message);
      setIsConnected(false);
      if (err.message === 'UNAUTHORIZED') {
        logout();
      }
    });

    return () => {
      socketInstance.disconnect();
      setSocket(null);
      setIsConnected(false);
    };
  }, [token, logout]);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
