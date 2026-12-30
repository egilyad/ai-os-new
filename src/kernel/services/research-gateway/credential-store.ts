import type { IKeyVaultService } from '../../contracts/key-vault';
import type { ExternalSecretsService } from '../external-secrets-service';

const GATEWAY_TOKEN_PATH = 'research-gateway/access-token';

type VaultPort = Pick<IKeyVaultService, 'encryptKey' | 'decryptKey' | 'isLocked'>;
type SecretsPort = Pick<ExternalSecretsService, 'init' | 'getSecret' | 'setSecret' | 'deleteSecret'>;

/**
 * Stores the Research Gateway bearer token as KeyVault ciphertext in the
 * existing local secret store. The plaintext token is only returned to the
 * HTTP client at request time and is never written to the secret backend.
 */
export class ResearchGatewayCredentialStore {
    private initialized: Promise<boolean> | null = null;

    constructor(
        private readonly deps: {
            vault: VaultPort;
            secrets: SecretsPort;
        },
    ) {}

    private async ensureInitialized(): Promise<boolean> {
        if (!this.initialized) {
            this.initialized = this.deps.secrets.init().catch(() => false);
        }
        return this.initialized;
    }

    async getAccessToken(): Promise<string | null> {
        if (this.deps.vault.isLocked() || !(await this.ensureInitialized())) return null;

        const ciphertext = await this.deps.secrets.getSecret({ path: GATEWAY_TOKEN_PATH });
        if (!ciphertext) return null;

        return this.deps.vault.decryptKey(ciphertext);
    }

    async setAccessToken(token: string): Promise<boolean> {
        const normalized = token.trim();
        if (!normalized || this.deps.vault.isLocked() || !(await this.ensureInitialized())) {
            return false;
        }

        const ciphertext = await this.deps.vault.encryptKey(normalized);
        if (!ciphertext) return false;

        return this.deps.secrets.setSecret({ path: GATEWAY_TOKEN_PATH }, ciphertext);
    }

    async deleteAccessToken(): Promise<boolean> {
        if (!(await this.ensureInitialized())) return false;
        return this.deps.secrets.deleteSecret({ path: GATEWAY_TOKEN_PATH });
    }
}
