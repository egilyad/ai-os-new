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

        byte[] originalKey = Array.Empty<byte>();
        try
        {
            using (var first = HostSecurityStore.OpenAtDirectory(directory))
            {
                originalKey = first.SigningKey.ToArray();
                Assert(originalKey.Length == 32, "DPAPI key must be 256 bits.");

                var vectorKey = Enumerable.Range(0, 32).Select(value => (byte)value).ToArray();
                var vector = ExecutionEnvelopeSigner.Create(
                    vectorKey,
                    new string('a', 32),
                    new string('f', 32),
                    "browser.navigate",
                    "agent-1",
                    "run-1",
                    "invoke-1",
                    new string('b', 32),
                    1,
                    1_000_000,
                    1_030_000,
                    new
                    {
                        action = "goto",
                        url = "https://example.com/",
                        allowedDomains = new[] { "example.com" }
                    });
                Assert(
                    vector.ArgsDigest == "532e472fc17f859abc71bba297bf79db9a468f8c997f3cc8e52928802a4735cb",
                    "C# payload digest must match the Python canonical JSON vector.");
                Assert(
                    vector.Proof == "a04a743c39595a2182659337dcef459a15141e1220f9c83117b4d2f154e2ec40",
                    "C# HMAC proof must match the Python verifier golden vector.");
                CryptographicOperations.ZeroMemory(vectorKey);

                var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                const string approvedRequestId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
                const string approvedOperationId = "11111111111111111111111111111111";
                const string grantId = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
                first.Ledger.RecordPending(
                    approvedRequestId, approvedOperationId,
                    "browser.navigate", new string('a', 64), now, now + 60);
                Expect<InvalidOperationException>(
                    () => first.Ledger.IssueApprovedGrant(
                        approvedRequestId, grantId, approvedOperationId, new string('b', 64),
                        new string('d', 64), (now + 1) * 1000, (now + 31) * 1000, now + 1),
                    "A changed approval binding must not issue a grant.");
                Assert(first.Ledger.IssueApprovedGrant(
                    approvedRequestId, grantId, approvedOperationId, new string('a', 64),
                    new string('d', 64), (now + 1) * 1000, (now + 31) * 1000, now + 1),
                    "A live pending approval should atomically issue one grant.");

                Expect<InvalidOperationException>(
                    () => first.Ledger.IssueApprovedGrant(
                        approvedRequestId, "cccccccccccccccccccccccccccccccc",
                        approvedOperationId, new string('a', 64), new string('e', 64),
                        (now + 2) * 1000, (now + 32) * 1000, now + 2),
                    "An approval must not issue a second grant.");

                var expiredId = NewId();
                first.Ledger.RecordPending(
                    expiredId, "22222222222222222222222222222222",
                    "browser.navigate", new string('b', 64), now - 20, now - 10);
                Assert(!first.Ledger.IssueApprovedGrant(
                    expiredId, "33333333333333333333333333333333",
                    "22222222222222222222222222222222", new string('b', 64), new string('c', 64),
                    now * 1000, (now + 30) * 1000, now),
                    "An expired approval must not issue a grant.");

                Expect<SqliteException>(
                    () => first.Ledger.RecordPending(
                        expiredId, "44444444444444444444444444444444",
                        "browser.navigate", new string('f', 64), now, now + 60),
                    "A consumed request identifier must not be reusable.");
            }

            using (var restarted = HostSecurityStore.OpenAtDirectory(directory))
            {
                Assert(
                    CryptographicOperations.FixedTimeEquals(originalKey, restarted.SigningKey),
                    "DPAPI-protected signing key must survive Host Authority restart.");
                Assert(restarted.Ledger.HasIssuedGrant("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"),
                    "Issued grant record must survive Host Authority restart.");
            }

            Console.WriteLine("Host Authority security self-tests passed.");
        }
        finally
        {
            if (originalKey.Length > 0)
                CryptographicOperations.ZeroMemory(originalKey);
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
