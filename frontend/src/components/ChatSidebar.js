"use client";

import styles from '@/app/Home.module.scss';

export default function ChatSidebar({ chatLogs }) {
  return (
    <div className={styles.chatSidebar}>
      <h3>Registro da Mesa</h3>
      <div data-cy="chat-log-container" className={styles.logContainer}>
        {chatLogs.map((log) => (
          <div key={log.id} className={styles.logEntry}>
            {log.text}
          </div>
        ))}
      </div>
    </div>
  );
}
