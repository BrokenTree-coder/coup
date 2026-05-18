import './globals.scss'; 
import { SocketProvider } from '@/context/SocketContext';

export const metadata = {
  title: 'Coup Online',
  description: 'Desafio de blefe em tempo real',
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body>
        {/* Envolvemos o children para que todas as páginas tenham acesso ao socket */}
        <SocketProvider>
          {children}
        </SocketProvider>
      </body>
    </html>
  );
}