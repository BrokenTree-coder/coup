// Especificação E2E (Cypress) seguindo os seletores semânticos data-cy (Cap. 8, Slides 97–111)

describe('Coup Online — Fluxos E2E (Auth JWT, RBAC, Hall da Fama e Sala WebSocket)', () => {
  const uniqueLogin = `player_${Date.now()}`;
  const password = 'Password123';

  beforeEach(() => {
    cy.clearLocalStorage();
  });

  it('abre a aplicação na tela de autenticação e exibe erro ao tentar login inválido', () => {
    cy.visit('/');
    cy.get('[data-cy="auth-login-input"]').type('usuario_inexistente');
    cy.get('[data-cy="auth-password-input"]').type('senha_errada');
    cy.get('[data-cy="auth-submit-btn"]').click();

    cy.get('[data-cy="auth-error"]').should('be.visible');
  });

  it('cadastra novo jogador (user), acessa o Hall da Fama sem privilégios admin e cria uma sala', () => {
    cy.visit('/');

    // 1. Cadastro JWT
    cy.get('[data-cy="auth-tab-register"]').click();
    cy.get('[data-cy="auth-login-input"]').type(uniqueLogin);
    cy.get('[data-cy="auth-password-input"]').type(password);
    cy.get('[data-cy="auth-submit-btn"]').click();

    // 2. Hall da Fama autenticado (user comum não deve ver botão admin de reset)
    cy.get('[data-cy="btn-open-ranking"]').should('be.visible').click();
    cy.contains('Hall da Fama').should('be.visible');
    cy.get('[data-cy="btn-reset-ranking"]').should('not.exist');
    cy.contains('Voltar').click();

    // 3. Criação de sala via WebSocket autenticado
    cy.get('[data-cy="btn-create-room"]').click();
    cy.get('[data-cy="waiting-room-code"]').should('not.be.empty');
    cy.get('[data-cy="waiting-players-list"]')
      .children()
      .should('have.length', 1)
      .first()
      .should('contain.text', uniqueLogin);
    cy.get('[data-cy="btn-start-game"]').should('be.visible');
  });

  it('permite login de administrador (RBAC) e reset do Hall da Fama via interface', () => {
    cy.visit('/');

    cy.get('[data-cy="auth-login-input"]').type('admin_e2e');
    cy.get('[data-cy="auth-password-input"]').type('AdminPassword123');
    cy.get('[data-cy="auth-submit-btn"]').click();

    cy.contains('ADMIN').should('be.visible');
    cy.get('[data-cy="btn-open-ranking"]').click();
    cy.get('[data-cy="ranking-table"]').should('be.visible');
    cy.get('[data-cy="btn-reset-ranking"]').should('be.visible').click();

    cy.contains('Nenhum registro de vitória ainda...').should('be.visible');
  });
});
