const { VALID_INFLUENCES } = require('./BaseActionStrategy');
const RendaAction = require('./RendaAction');
const AjudaExternaAction = require('./AjudaExternaAction');
const GolpeDeEstadoAction = require('./GolpeDeEstadoAction');
const TaxaAction = require('./TaxaAction');
const AssassinarAction = require('./AssassinarAction');
const RoubarAction = require('./RoubarAction');
const TrocarAction = require('./TrocarAction');

function createDefaultActionRegistry() {
    const strategies = [
        new RendaAction(),
        new AjudaExternaAction(),
        new GolpeDeEstadoAction(),
        new TaxaAction(),
        new AssassinarAction(),
        new RoubarAction(),
        new TrocarAction()
    ];

    const registry = Object.create(null);
    for (const strategy of strategies) {
        registry[strategy.id] = strategy;
    }
    return registry;
}

const ACTIONS = createDefaultActionRegistry();

module.exports = {
    ACTIONS,
    VALID_INFLUENCES,
    createDefaultActionRegistry
};
