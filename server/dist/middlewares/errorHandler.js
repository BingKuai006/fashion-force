export function errorHandler(err, req, res, next) {
    console.error('[Error]', err.message, err.stack);
    const statusCode = res.statusCode !== 200 ? res.statusCode : 500;
    res.status(statusCode).json({
        error: {
            code: err.code || 'INTERNAL_ERROR',
            message: err.message || 'An unexpected error occurred',
            details: err.details || undefined
        }
    });
}
