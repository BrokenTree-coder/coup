function notFoundHandler(req, res) {
    return res.status(404).json({
        success: false,
        message: 'Recurso não encontrado.'
    });
}

module.exports = notFoundHandler;
