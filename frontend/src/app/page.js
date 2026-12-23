"use client";

import { useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { useGameSession } from '@/hooks/useGameSession';
import { useRanking } from '@/hooks/useRanking';
import AuthScreen from '@/components/AuthScreen';
import LobbyMenu from '@/components/LobbyMenu';
import JoinRoomScreen from '@/components/JoinRoomScreen';
import RankingView from '@/components/RankingView';
import WaitingRoom from '@/components/WaitingRoom';
import GameBoard from '@/components/GameBoard';
import styles from './Home.module.scss';

export default function Home() {
  const { token, user, isAuthLoading, login, register, logout } = useAuth();
  const { socket } = useSocket();
  const session = useGameSession({ socket, user, logout });
  const {
    setCurrentScreen,
    handleLogout: logoutSession,
    setNotification,
    activeScreen,
  } = session;

  const openRankingView = useCallback(() => {
    setCurrentScreen('RANKING_VIEW');
  }, [setCurrentScreen]);

  const ranking = useRanking({
    token,
    onUnauthorized: logoutSession,
    onNotify: setNotification,
    onOpenView: openRankingView,
  });
  const { clearRanking } = ranking;

  const handleLogout = useCallback(() => {
    clearRanking();
    logoutSession();
  }, [clearRanking, logoutSession]);

  return (
    <main className={styles.mainContainer}>
      {activeScreen !== 'WAITING_ROOM' && activeScreen !== 'GAME_BOARD' && (
        <div className={styles.heroSection}>
          <h1 className={styles.gameTitle}>COUP</h1>
          <p className={styles.subtitle}>Apenas um sobreviverá.</p>
        </div>
      )}

      {activeScreen !== 'GAME_BOARD' && (
        <div className={styles.card}>
          {activeScreen === 'AUTH' && (
            <AuthScreen
              isAuthLoading={isAuthLoading}
              onLogin={login}
              onRegister={register}
              onAuthenticated={() => session.setCurrentScreen('ACTION_CHOICE')}
            />
          )}

          {activeScreen === 'ACTION_CHOICE' && user && (
            <LobbyMenu
              user={user}
              onCreateRoom={session.handleCreateRoom}
              onGoToJoin={() => session.setCurrentScreen('JOIN_INPUT')}
              onOpenRanking={ranking.fetchRanking}
              onLogout={handleLogout}
            />
          )}

          {activeScreen === 'JOIN_INPUT' && (
            <JoinRoomScreen
              roomIdInput={session.roomIdInput}
              onChangeRoomId={session.setRoomIdInput}
              onJoinRoom={session.handleJoinRoom}
              onBack={() => session.setCurrentScreen('ACTION_CHOICE')}
            />
          )}

          {activeScreen === 'RANKING_VIEW' && (
            <RankingView
              rankingList={ranking.rankingList}
              isAdmin={user?.role === 'admin'}
              onDeletePlayer={ranking.deleteRankingPlayer}
              onResetRanking={ranking.resetRanking}
              onBack={() => session.setCurrentScreen('ACTION_CHOICE')}
            />
          )}

          {activeScreen === 'WAITING_ROOM' && session.currentRoom && (
            <WaitingRoom
              currentRoom={session.currentRoom}
              myPlayerId={session.myPlayerId}
              onStartGame={session.handleStartGame}
            />
          )}
        </div>
      )}

      {activeScreen === 'GAME_BOARD' && session.publicGameState && (
        <GameBoard
          currentRoom={session.currentRoom}
          myPlayerId={session.myPlayerId}
          privateHand={session.privateHand}
          publicGameState={session.publicGameState}
          selectedTargetId={session.selectedTargetId}
          onSelectTarget={session.setSelectedTargetId}
          reactionRequest={session.reactionRequest}
          hasReacted={session.hasReacted}
          revealRequest={session.revealRequest}
          pendingCoup={session.pendingCoup}
          onCancelCoup={() => session.setPendingCoup(false)}
          exchangeData={session.exchangeData}
          chatLogs={session.chatLogs}
          onSendAction={session.sendAction}
          onConfirmCoup={session.confirmCoup}
          onAllowAction={session.allowAction}
          onBlockAction={session.blockAction}
          onChallengeAction={session.challengeAction}
          onRevealInfluence={session.revealInfluence}
          onResolveExchange={session.resolveExchange}
          onPlayAgain={session.playAgain}
        />
      )}

      {session.notification && (
        <div className={styles.notificationToast}>{session.notification}</div>
      )}
    </main>
  );
}
