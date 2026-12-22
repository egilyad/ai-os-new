using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.Sqlite;

namespace SuperAgents.HostAuthority;

internal sealed class HostSecurityStore : IDisposable
{
    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes(
        "SuperAgents.HostAuthority.SigningKey.v1");
    private readonly byte[] _signingKey;

    private HostSecurityStore(string dataDirectory, byte[] signingKey)
    {
        DataDirectory = dataDirectory;
        _signingKey = signingKey;
        Ledger = new ApprovalLedger(Path.Combine(dataDirectory, "host-authority.sqlite3"));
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
        var key = LoadOrCreateKey(Path.Combine(directory, "signing-key.dpapi"));
        try
        {
            return new HostSecurityStore(directory, key);
        }
        catch
        {
            CryptographicOperations.ZeroMemory(key);
            throw;
        }
    }

    internal ReadOnlySpan<byte> SigningKey => _signingKey;

    private static byte[] LoadOrCreateKey(string keyPath)
    {
        if (File.Exists(keyPath))
            return UnprotectKey(ReadProtectedKeyFile(keyPath));

        var plaintext = RandomNumberGenerator.GetBytes(32);
        byte[] protectedBytes;
        try
        {
            protectedBytes = ProtectedData.Protect(
                plaintext, Entropy, DataProtectionScope.CurrentUser);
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
                return UnprotectKey(File.ReadAllBytes(keyPath));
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

    private static byte[] UnprotectKey(byte[] protectedBytes)
    {
        try
        {
            var key = ProtectedData.Unprotect(
                protectedBytes, Entropy, DataProtectionScope.CurrentUser);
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
        Ledger.Dispose();
        CryptographicOperations.ZeroMemory(_signingKey);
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
                status TEXT NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'))
            );

            CREATE TABLE IF NOT EXISTS audit_events (
                event_id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id TEXT NOT NULL,
                event_type TEXT NOT NULL,
                occurred_at INTEGER NOT NULL,
                metadata TEXT NOT NULL,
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

    public bool RecordDecision(string requestId, bool approved, long decidedAt)
    {
        using var connection = OpenConnection();
        using var transaction = connection.BeginTransaction();
        var nextStatus = approved ? "APPROVED" : "REJECTED";

        using (var update = connection.CreateCommand())
        {
            update.Transaction = transaction;
            update.CommandText = """
                UPDATE approval_requests
                SET status = $status
                WHERE request_id = $requestId
                  AND status = 'PENDING'
                  AND expires_at > $decidedAt;
                """;
            update.Parameters.AddWithValue("$status", nextStatus);
            update.Parameters.AddWithValue("$requestId", requestId);
            update.Parameters.AddWithValue("$decidedAt", decidedAt);
            if (update.ExecuteNonQuery() == 1)
            {
                InsertAudit(connection, transaction, requestId, nextStatus, decidedAt);
                transaction.Commit();
                return approved;
            }
        }

        using (var expire = connection.CreateCommand())
        {
            expire.Transaction = transaction;
            expire.CommandText = """
                UPDATE approval_requests
                SET status = 'EXPIRED'
                WHERE request_id = $requestId
                  AND status = 'PENDING'
                  AND expires_at <= $decidedAt;
                """;
            expire.Parameters.AddWithValue("$requestId", requestId);
            expire.Parameters.AddWithValue("$decidedAt", decidedAt);
            if (expire.ExecuteNonQuery() == 1)
            {
                InsertAudit(connection, transaction, requestId, "EXPIRED", decidedAt);
                transaction.Commit();
                return false;
            }
        }

        throw new InvalidOperationException("Approval is unknown or already decided.");
    }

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
        string requestId, string eventType, long occurredAt)
    {
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO audit_events (request_id, event_type, occurred_at, metadata)
            VALUES ($requestId, $eventType, $occurredAt, '{}');
            """;
        command.Parameters.AddWithValue("$requestId", requestId);
        command.Parameters.AddWithValue("$eventType", eventType);
        command.Parameters.AddWithValue("$occurredAt", occurredAt);
        command.ExecuteNonQuery();
    }

    public void Dispose() => SqliteConnection.ClearAllPools();
}
