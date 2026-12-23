function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    // JSON malformado no corpo da requisição (express.json)
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            success: false,
            message: 'JSON inválido no corpo da requisição.'
        });
    }

    if (err.type === 'entity.too.large') {
        return res.status(413).json({
            success: false,
            message: 'Corpo da requisição excede o tamanho máximo permitido.'
        });
    }

    const status = err.status || err.statusCode || 500;
    if (status >= 500) {
        console.error('[HTTP Error]', err);
    }

    return res.status(status).json({
        success: false,
        message: status < 500 ? err.message : 'Erro interno do servidor.'
    });
}

module.exports = errorHandler;
