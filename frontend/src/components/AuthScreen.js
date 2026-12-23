"use client";

import { useState } from 'react';
import styles from '@/app/Home.module.scss';

export default function AuthScreen({ isAuthLoading, onLogin, onRegister, onAuthenticated }) {
  const [authMode, setAuthMode] = useState('login');
  const [loginInput, setLoginInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isAuthLoading) {
    return (
      <div className={styles.step}>
        <p>Verificando sessão...</p>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAuthError(null);

    if (!loginInput.trim() || !passwordInput) {
      setAuthError('Preencha login e senha.');
      return;
    }

    setIsSubmitting(true);
    const result = authMode === 'register'
      ? await onRegister(loginInput.trim(), passwordInput)
      : await onLogin(loginInput.trim(), passwordInput);
    setIsSubmitting(false);

    if (result.success) {
      setPasswordInput('');
      onAuthenticated();
    } else {
      setAuthError(result.message);
    }
  };

  return (
    <form className={styles.step} onSubmit={handleSubmit}>
      <div className={styles.authTabs}>
        <button
          type="button"
          data-cy="auth-tab-login"
          className={`${styles.authTab} ${authMode === 'login' ? styles.authTabActive : ''}`}
          onClick={() => { setAuthMode('login'); setAuthError(null); }}
        >
          Entrar
        </button>
        <button
          type="button"
          data-cy="auth-tab-register"
          className={`${styles.authTab} ${authMode === 'register' ? styles.authTabActive : ''}`}
          onClick={() => { setAuthMode('register'); setAuthError(null); }}
        >
          Criar Conta
        </button>
      </div>

      <h2>{authMode === 'login' ? 'Acessar Conta' : 'Novo Jogador'}</h2>

      <input
        type="text"
        data-cy="auth-login-input"
        placeholder="Login (3-30 caracteres)"
        value={loginInput}
        onChange={(e) => setLoginInput(e.target.value)}
        autoComplete="username"
        autoFocus
      />

      <input
        type="password"
        data-cy="auth-password-input"
        placeholder="Senha (mínimo 6 caracteres)"
        value={passwordInput}
        onChange={(e) => setPasswordInput(e.target.value)}
        autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
      />

      {authError && <p data-cy="auth-error" className={styles.authError}>{authError}</p>}

      <button type="submit" data-cy="auth-submit-btn" className={styles.primaryBtn} disabled={isSubmitting}>
        {isSubmitting
          ? 'Aguarde...'
          : (authMode === 'login' ? 'Entrar' : 'Criar Conta e Jogar')}
      </button>
    </form>
  );
}
