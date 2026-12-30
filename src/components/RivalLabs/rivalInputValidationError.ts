export class RivalInputValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RivalInputValidationError';
    }
}
