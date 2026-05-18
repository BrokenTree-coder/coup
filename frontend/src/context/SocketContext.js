"use client"; // No Next.js, arquivos que usam Hooks precisam dessa linha

import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Conecta ao servidor Backend na porta 3001
    const socketInstance = io('http://localhost:3001', {
      transports: ['websocket'],
    });

    socketInstance.on('connect', () => {
      console.log('✅ Conectado ao servidor de Coup!');
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      console.log('❌ Desconectado do servidor.');
      setIsConnected(false);
    });

    setSocket(socketInstance);

    // Limpa a conexão quando o navegador fechar
    return () => socketInstance.disconnect();
  }, []);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};

// Hook personalizado para facilitar o uso nos outros arquivos
export const useSocket = () => useContext(SocketContext);