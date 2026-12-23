"use client";

import { useState, useCallback } from 'react';
import { API_URL } from '@/config/env';

/**
 * Hook dedicado ao Hall da Fama (SRP):
 * isola as requisições REST autenticadas (JWT + RBAC) de ranking do fluxo WebSocket da partida.
 */
export function useRanking({ token, onUnauthorized, onNotify, onOpenView }) {
  const [rankingList, setRankingList] = useState([]);

  const clearRanking = useCallback(() => {
    setRankingList([]);
  }, []);

  const fetchRanking = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/ranking`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        onUnauthorized();
        onNotify('🔒 Sessão expirada. Faça login novamente.');
        return;
      }

      const data = await response.json();
      if (response.ok && data.success) {
        setRankingList(data.ranking);
        onOpenView();
      } else {
        onNotify(`❌ ${data.message || 'Não foi possível carregar o ranking.'}`);
      }
    } catch {
      onNotify('❌ Erro de conexão ao buscar o ranking.');
    }
  }, [token, onUnauthorized, onNotify, onOpenView]);

  const deleteRankingPlayer = useCallback(async (targetName) => {
    try {
      const response = await fetch(`${API_URL}/api/ranking/${encodeURIComponent(targetName)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 204) {
        setRankingList((prev) => prev.filter((p) => p.name !== targetName));
        onNotify(`🗑️ Registro de ${targetName} removido.`);
      } else if (response.status === 401) {
        onUnauthorized();
        onNotify('🔒 Sessão expirada. Faça login novamente.');
      } else {
        const data = await response.json().catch(() => ({}));
        onNotify(`❌ ${data.message || 'Sem permissão para remover registro.'}`);
      }
    } catch {
      onNotify('❌ Erro de conexão ao remover registro.');
    }
  }, [token, onUnauthorized, onNotify]);

  const resetRanking = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/ranking`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 204) {
        setRankingList([]);
        onNotify('🧹 Hall da Fama zerado com sucesso.');
      } else if (response.status === 401) {
        onUnauthorized();
        onNotify('🔒 Sessão expirada. Faça login novamente.');
      } else {
        const data = await response.json().catch(() => ({}));
        onNotify(`❌ ${data.message || 'Sem permissão para zerar o ranking.'}`);
      }
    } catch {
      onNotify('❌ Erro de conexão ao zerar o ranking.');
    }
  }, [token, onUnauthorized, onNotify]);

  return {
    rankingList,
    clearRanking,
    fetchRanking,
    deleteRankingPlayer,
    resetRanking,
  };
}
