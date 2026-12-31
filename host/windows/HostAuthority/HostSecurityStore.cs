using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.Sqlite;

namespace SuperAgents.HostAuthority;

internal sealed class HostSecurityStore : IDisposable
{
    private static readonly byte[] SigningKeyEntropy = Encoding.UTF8.GetBytes(
        "SuperAgents.HostAuthority.SigningKey.v1");
    private static readonly byte[] IdentityKeyEntropy = Encoding.UTF8.GetBytes(
        "SuperAgents.HostAuthority.IdentityKey.v2");
    private readonly byte[] _signingKey;
    private readonly byte[] _identityKey;

    private HostSecurityStore(string dataDirectory, byte[] signingKey, byte[] identityKey)
    {
        DataDirectory = dataDirectory;
        _signingKey = signingKey;
        _identityKey = identityKey;
        try
        {
            Ledger = new ApprovalLedger(Path.Combine(dataDirectory, "host-authority.sqlite3"));
        }
        catch
        {
            CryptographicOperations.ZeroMemory(_signingKey);
            CryptographicOperations.ZeroMemory(_identityKey);
            throw;
        }
    }

    public string DataDirectory { get; }
    public ApprovalLedger Ledger { get; }

    public static HostSecurityStore OpenDefault()
    {
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (string.IsNullOrWhiteSpace(localAppData))
            throw new InvalidOperationException("Windows LocalAppData is unavailable.");
        return OpenAtDirectory(Path.Combine(localAppData, "SuperAgents", "HostAuthority"));
    }

    internal static HostSecurityStore OpenAtDirectory(string directory)
    {
        if (!OperatingSystem.IsWindows())
            throw new PlatformNotSupportedException("Host Authority requires Windows DPAPI.");

        Directory.CreateDirectory(directory);
        var signingKey = LoadOrCreateKey(Path.Combine(directory, "signing-key.dpapi"), SigningKeyEntropy);
        byte[]? identityKey = null;
        try
        {
            identityKey = LoadOrCreateKey(Path.Combine(directory, "identity-key-v2.dpapi"), IdentityKeyEntropy);
            return new HostSecurityStore(directory, signingKey, identityKey);
        }
        catch
        {
            CryptographicOperations.ZeroMemory(signingKey);
            if (identityKey is not null)
                CryptographicOperations.ZeroMemory(identityKey);
            throw;
        }
    }

    internal ReadOnlySpan<byte> SigningKey => _signingKey;
    internal ReadOnlySpan<byte> IdentityKey => _identityKey;

    private static byte[] LoadOrCreateKey(string keyPath, byte[] entropy)
    {
        if (File.Exists(keyPath))
            return UnprotectKey(ReadProtectedKeyFile(keyPath), entropy);

        var plaintext = RandomNumberGenerator.GetBytes(32);
        byte[] protectedBytes;
        try
        {
            protectedBytes = ProtectedData.Protect(
                plaintext, entropy, DataProtectionScope.CurrentUser);
        }
        catch
        {
            CryptographicOperations.ZeroMemory(plaintext);
            throw;
        }

        var temporaryPath = keyPath + "." + Convert.ToHexString(RandomNumberGenerator.GetBytes(8)) + ".tmp";
        try
        {
            using (var stream = new FileStream(
                temporaryPath, FileMode.CreateNew, FileAccess.Write, FileShare.None,
                4096, FileOptions.WriteThrough))
            {
                stream.Write(protectedBytes);
                stream.Flush(flushToDisk: true);
            }

            try
            {
                File.Move(temporaryPath, keyPath, overwrite: false);
                return plaintext.ToArray();
            }
            catch (IOException) when (File.Exists(keyPath))
            {
                return UnprotectKey(File.ReadAllBytes(keyPath), entropy);
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(protectedBytes);
            CryptographicOperations.ZeroMemory(plaintext);
            try
            {
                if (File.Exists(temporaryPath))
                    File.Delete(temporaryPath);
            }
            catch (IOException)
            {
                // A leftover DPAPI ciphertext is not signing-key plaintext.
            }
        }
    }

    private static byte[] ReadProtectedKeyFile(string keyPath)
    {
        var length = new FileInfo(keyPath).Length;
        if (length is <= 0 or > 4096)
            throw new CryptographicException("Stored DPAPI key blob has an invalid size.");
        return File.ReadAllBytes(keyPath);
    }

    private static byte[] UnprotectKey(byte[] protectedBytes, byte[] entropy)
    {
        try
        {
            var key = ProtectedData.Unprotect(
                protectedBytes, entropy, DataProtectionScope.CurrentUser);
            if (key.Length != 32)
            {
                CryptographicOperations.ZeroMemory(key);
                throw new CryptographicException("Stored Host Authority key has an invalid length.");
            }
            return key;
        }
        finally
        {
            CryptographicOperations.ZeroMemory(protectedBytes);
        }
    }

    public void Dispose()
    {
        try
        {
            Ledger.Dispose();
        }
        finally
        {
            CryptographicOperations.ZeroMemory(_signingKey);
            CryptographicOperations.ZeroMemory(_identityKey);
        }
    }
}

internal sealed class ApprovalLedger : IDisposable
{
    private readonly string _connectionString;

    public ApprovalLedger(string databasePath)
    {
        var directory = Path.GetDirectoryName(databasePath)
            ?? throw new InvalidOperationException("Approval database path has no parent directory.");
        Directory.CreateDirectory(directory);

        _connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = databasePath,
            Mode = SqliteOpenMode.ReadWriteCreate,
            Cache = SqliteCacheMode.Private,
            Pooling = false,
            DefaultTimeout = 5
        }.ToString();

        using var connection = OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = """
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = FULL;
            PRAGMA busy_timeout = 5000;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS approval_requests (
                request_id TEXT PRIMARY KEY NOT NULL,
                operation_id TEXT NOT NULL UNIQUE,
                capability TEXT NOT NULL,
                binding_digest TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                expires_at INTEGER NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('PENDING', 'GRANT_ISSUED', 'REJECTED', 'EXPIRED'))
            );

            CREATE TABLE IF NOT EXISTS audit_events (
                event_id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id TEXT NOT NULL,
                event_type TEXT NOT NULL,
                occurred_at INTEGER NOT NULL,
                metadata TEXT NOT NULL,
                FOREIGN KEY(request_id) REFERENCES approval_requests(request_id)
            );

            CREATE TABLE IF NOT EXISTS issued_grants (
                grant_id TEXT PRIMARY KEY NOT NULL,
                request_id TEXT NOT NULL UNIQUE,
                operation_id TEXT NOT NULL UNIQUE,
                issued_at INTEGER NOT NULL,
                expires_at INTEGER NOT NULL,
                envelope_digest TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('ISSUED', 'REVOKED', 'EXPIRED')),
                FOREIGN KEY(request_id) REFERENCES approval_requests(request_id)
            );

            CREATE INDEX IF NOT EXISTS idx_approval_status_expiry
                ON approval_requests(status, expires_at);
            """;
        command.ExecuteNonQuery();
    }

    public void RecordPending(
        string requestId, string operationId, string capability,
        string bindingDigest, long createdAt, long expiresAt)
    {
        if (expiresAt <= createdAt || expiresAt - createdAt > 60)
            throw new InvalidDataException("Approval request lifetime must be between 1 and 60 seconds.");

        using var connection = OpenConnection();
        using var transaction = connection.BeginTransaction();
        using (var insert = connection.CreateCommand())
        {
            insert.Transaction = transaction;
            insert.CommandText = """
                INSERT INTO approval_requests
                    (request_id, operation_id, capability, binding_digest, created_at, expires_at, status)
                VALUES
                    ($requestId, $operationId, $capability, $digest, $createdAt, $expiresAt, 'PENDING');
                """;
            insert.Parameters.AddWithValue("$requestId", requestId);
            insert.Parameters.AddWithValue("$operationId", operationId);
            insert.Parameters.AddWithValue("$capability", capability);
            insert.Parameters.AddWithValue("$digest", bindingDigest);
            insert.Parameters.AddWithValue("$createdAt", createdAt);
            insert.Parameters.AddWithValue("$expiresAt", expiresAt);
            insert.ExecuteNonQuery();
        }

        InsertAudit(connection, transaction, requestId, "PENDING", createdAt);
        transaction.Commit();
    }

    public bool RecordRejectedDecision(string requestId, long decidedAt)
    {
        using var connection = OpenConnection();
        using var transaction = connection.BeginTransaction();

        using (var update = connection.CreateCommand())
        {
            update.Transaction = transaction;
            update.CommandText = """
                UPDATE approval_requests
                SET status = 'REJECTED'
                WHERE request_id = $requestId
                  AND status = 'PENDING'
                  AND expires_at > $decidedAt;
                """;
            update.Parameters.AddWithValue("$requestId", requestId);
            update.Parameters.AddWithValue("$decidedAt", decidedAt);
            if (update.ExecuteNonQuery() == 1)
            {
                InsertAudit(connection, transaction, requestId, "REJECTED", decidedAt);
                transaction.Commit();
                return true;
            }
        }

        if (MarkExpired(connection, transaction, requestId, decidedAt))
        {
            transaction.Commit();
            return false;
        }

        throw new InvalidOperationException("Approval is unknown or already decided.");
    }

    public bool IssueApprovedGrant(
        string requestId,
        string grantId,
        string operationId,
        string bindingDigest,
        string envelopeDigest,
        long issuedAtMs,
        long expiresAtMs,
        long nowSeconds)
    {
        if (!IsHexValue(grantId, 32) || !IsHexValue(operationId, 32) ||
            !IsHexValue(bindingDigest, 64) || !IsHexValue(envelopeDigest, 64))
            throw new InvalidDataException("Grant identifiers or envelope digest are malformed.");
        if (expiresAtMs <= issuedAtMs || expiresAtMs - issuedAtMs > 60_000)
            throw new InvalidDataException("Grant lifetime must be between 1 and 60 seconds.");

        using var connection = OpenConnection();
        using var transaction = connection.BeginTransaction();

        using (var update = connection.CreateCommand())
        {
            update.Transaction = transaction;
            update.CommandText = """
                UPDATE approval_requests
                SET status = 'GRANT_ISSUED'
                WHERE request_id = $requestId
                  AND operation_id = $operationId
                  AND binding_digest = $bindingDigest
                  AND status = 'PENDING'
                  AND expires_at > $nowSeconds;
                """;
            update.Parameters.AddWithValue("$requestId", requestId);
            update.Parameters.AddWithValue("$operationId", operationId);
            update.Parameters.AddWithValue("$bindingDigest", bindingDigest);
            update.Parameters.AddWithValue("$nowSeconds", nowSeconds);
            if (update.ExecuteNonQuery() != 1)
            {
                if (MarkExpired(connection, transaction, requestId, nowSeconds))
                {
                    transaction.Commit();
                    return false;
                }
                throw new InvalidOperationException("Approval is unknown, mismatched, expired, or already consumed.");
            }
        }

        using (var insert = connection.CreateCommand())
        {
            insert.Transaction = transaction;
            insert.CommandText = """
                INSERT INTO issued_grants
                    (grant_id, request_id, operation_id, issued_at, expires_at, envelope_digest, status)
                VALUES
                    ($grantId, $requestId, $operationId, $issuedAt, $expiresAt, $digest, 'ISSUED');
                """;
            insert.Parameters.AddWithValue("$grantId", grantId);
            insert.Parameters.AddWithValue("$requestId", requestId);
            insert.Parameters.AddWithValue("$operationId", operationId);
            insert.Parameters.AddWithValue("$issuedAt", issuedAtMs);
            insert.Parameters.AddWithValue("$expiresAt", expiresAtMs);
            insert.Parameters.AddWithValue("$digest", envelopeDigest);
            insert.ExecuteNonQuery();
        }

        InsertAudit(
            connection, transaction, requestId, "GRANT_ISSUED", nowSeconds,
            "{\"grantId\":\"" + grantId + "\",\"envelopeDigest\":\"" + envelopeDigest + "\"}");
        transaction.Commit();
        return true;
    }

    public bool HasIssuedGrant(string grantId)
    {
        using var connection = OpenConnection();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT 1 FROM issued_grants WHERE grant_id = $grantId AND status = 'ISSUED' LIMIT 1;";
        command.Parameters.AddWithValue("$grantId", grantId);
        return command.ExecuteScalar() is not null;
    }

    private static bool MarkExpired(
        SqliteConnection connection, SqliteTransaction transaction,
        string requestId, long nowSeconds)
    {
        using var expire = connection.CreateCommand();
        expire.Transaction = transaction;
        expire.CommandText = """
            UPDATE approval_requests
            SET status = 'EXPIRED'
            WHERE request_id = $requestId
              AND status = 'PENDING'
              AND expires_at <= $nowSeconds;
            """;
        expire.Parameters.AddWithValue("$requestId", requestId);
        expire.Parameters.AddWithValue("$nowSeconds", nowSeconds);
        if (expire.ExecuteNonQuery() != 1)
            return false;

        InsertAudit(connection, transaction, requestId, "EXPIRED", nowSeconds);
        return true;
    }

    private static bool IsHexValue(string value, int length) =>
        value.Length == length && value.All(character =>
            character is >= '0' and <= '9' or >= 'a' and <= 'f');

    private SqliteConnection OpenConnection()
    {
        var connection = new SqliteConnection(_connectionString);
        connection.Open();
        using var command = connection.CreateCommand();
        command.CommandText = "PRAGMA busy_timeout = 5000; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;";
        command.ExecuteNonQuery();
        return connection;
    }

    private static void InsertAudit(
        SqliteConnection connection, SqliteTransaction transaction,
        string requestId, string eventType, long occurredAt, string metadata = "{}")
    {
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO audit_events (request_id, event_type, occurred_at, metadata)
            VALUES ($requestId, $eventType, $occurredAt, $metadata);
            """;
        command.Parameters.AddWithValue("$requestId", requestId);
        command.Parameters.AddWithValue("$eventType", eventType);
        command.Parameters.AddWithValue("$occurredAt", occurredAt);
        command.Parameters.AddWithValue("$metadata", metadata);
        command.ExecuteNonQuery();
    }

    public void Dispose() => SqliteConnection.ClearAllPools();
}
