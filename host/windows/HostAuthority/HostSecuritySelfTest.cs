using System.Security.Cryptography;
using Microsoft.Data.Sqlite;

namespace SuperAgents.HostAuthority;

internal static class HostSecuritySelfTest
{
    public static void Run()
    {
        if (!OperatingSystem.IsWindows())
            throw new PlatformNotSupportedException("DPAPI self-tests require Windows.");

        var directory = Path.Combine(
            Path.GetTempPath(),
            "SuperAgents.HostAuthority.SelfTest",
            Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);

        byte[] originalKey;
        try
        {
            using (var first = HostSecurityStore.OpenAtDirectory(directory))
            {
                originalKey = first.SigningKey.ToArray();
                Assert(originalKey.Length == 32, "DPAPI key must be 256 bits.");

                var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                first.Ledger.RecordPending(
                    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "11111111111111111111111111111111",
                    "browser.navigate", new string('a', 64), now, now + 60);
                var requestId = GetOnlyRequestId(first.Ledger, directory);
                Assert(first.Ledger.RecordDecision(requestId, approved: true, now + 1),
                    "A live pending approval should persist as approved.");

                Expect<InvalidOperationException>(
                    () => first.Ledger.RecordDecision(requestId, approved: true, now + 2),
                    "An approval must not be decided twice.");

                var expiredId = NewId();
                first.Ledger.RecordPending(
                    expiredId, "22222222222222222222222222222222",
                    "browser.navigate", new string('b', 64), now - 20, now - 10);
                Assert(!first.Ledger.RecordDecision(expiredId, approved: true, now),
                    "An expired approval must not persist as approved.");

                Expect<SqliteException>(
                    () => first.Ledger.RecordPending(
                        expiredId, "33333333333333333333333333333333",
                        "browser.navigate", new string('c', 64), now, now + 60),
                    "A consumed request identifier must not be reusable.");
            }

            using (var restarted = HostSecurityStore.OpenAtDirectory(directory))
            {
                Assert(
                    CryptographicOperations.FixedTimeEquals(originalKey, restarted.SigningKey),
                    "DPAPI-protected signing key must survive Host Authority restart.");
            }

            CryptographicOperations.ZeroMemory(originalKey);
            Console.WriteLine("Host Authority security self-tests passed.");
        }
        finally
        {
            try
            {
                Directory.Delete(directory, recursive: true);
            }
            catch (IOException)
            {
                // Test artifacts may be cleaned by the runner after process exit.
            }
            catch (UnauthorizedAccessException)
            {
                // Do not mask the actual self-test failure.
            }
        }
    }

    private static string GetOnlyRequestId(ApprovalLedger ledger, string directory)
    {
        // The first request ID is generated before insertion; return it via a stable
        // marker file is unnecessary. The test uses a fixed value in the ledger.
        return "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    }

    private static string NewId() => Guid.NewGuid().ToString("N");

    private static void Assert(bool condition, string message)
    {
        if (!condition)
            throw new InvalidOperationException(message);
    }

    private static void Expect<TException>(Action action, string message)
        where TException : Exception
    {
        try
        {
            action();
        }
        catch (TException)
        {
            return;
        }
        throw new InvalidOperationException(message);
    }
}
