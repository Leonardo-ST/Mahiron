class MusicError extends Error {
    constructor(code, message, cause) {
        super(message, cause ? { cause } : undefined);
        this.name = 'MusicError';
        this.code = code;
    }
}

module.exports = { MusicError };
