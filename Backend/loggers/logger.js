const ts = () => new Date().toISOString();

const logger = {
    info: (message, meta) => {
        console.log(`[${ts()}] [INFO]  ${message}`, meta || '');
    },
    error: (message, meta) => {
        console.error(`[${ts()}] [ERROR] ${message}`, meta || '');
    },
    warn: (message, meta) => {
        console.warn(`[${ts()}] [WARN]  ${message}`, meta || '');
    }
};

module.exports = logger;
