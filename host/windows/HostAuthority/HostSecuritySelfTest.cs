using System.Security.Cryptography;
using Microsoft.Data.Sqlite;
using System.Security.Principal;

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
        byte[] originalIdentityKey = Array.Empty<byte>();
        string? originalSubjectId = null;
        try
        {
            TestTrustedIdentityResolver();
            TestHostRuntimeSupervisor();
            using (var first = HostSecurityStore.OpenAtDirectory(directory))
            {
                originalKey = first.SigningKey.ToArray();
                originalIdentityKey = first.IdentityKey.ToArray();
                Assert(originalKey.Length == 32, "DPAPI signing key must be 256 bits.");
                Assert(originalIdentityKey.Length == 32, "DPAPI identity key must be 256 bits.");
                Assert(!CryptographicOperations.FixedTimeEquals(originalKey, originalIdentityKey),
                    "Identity derivation and grant signing must use independent random keys.");

                using (var identityResolver = new TrustedIdentityResolver(first.IdentityKey))
                {
                    var identityNow = DateTimeOffset.UtcNow;
                    var registration = new HostSessionRegistration(
                        "agent-persistence", "runtime-persistence", "run-persistence",
                        "invocation-persistence", "session-persistence", 1, identityNow.AddMinutes(5));
                    originalSubjectId = identityResolver.ResolveForTest(
                        "S-1-5-21-100-200-300-1001", registration, identityNow).SubjectId;
                }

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
                Assert(
                    CryptographicOperations.FixedTimeEquals(originalIdentityKey, restarted.IdentityKey),
                    "DPAPI-protected identity key must survive Host Authority restart.");
                using (var identityResolver = new TrustedIdentityResolver(restarted.IdentityKey))
                {
                    var identityNow = DateTimeOffset.UtcNow;
                    var registration = new HostSessionRegistration(
                        "agent-persistence", "runtime-persistence", "run-persistence",
                        "invocation-persistence", "session-persistence", 1, identityNow.AddMinutes(5));
                    var restartedSubjectId = identityResolver.ResolveForTest(
                        "S-1-5-21-100-200-300-1001", registration, identityNow).SubjectId;
                    Assert(originalSubjectId == restartedSubjectId,
                        "Host subject identity must remain stable after Host Authority restart.");
                }
                Assert(restarted.Ledger.HasIssuedGrant("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"),
                    "Issued grant record must survive Host Authority restart.");
            }

            Console.WriteLine("Host Authority security self-tests passed.");
        }
        finally
        {
            if (originalKey.Length > 0)
                CryptographicOperations.ZeroMemory(originalKey);
            if (originalIdentityKey.Length > 0)
                CryptographicOperations.ZeroMemory(originalIdentityKey);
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

    private static void TestHostRuntimeSupervisor()
    {
        var key = RandomNumberGenerator.GetBytes(32);
        try
        {
            using var resolver = new TrustedIdentityResolver(key);
            var registry = new HostSessionRegistry(resolver);
            using var identity = WindowsIdentity.GetCurrent(TokenAccessLevels.Query);
            var principal = identity.User
                ?? throw new InvalidOperationException("Self-test process has no Windows SID.");

            using var supervisor = new HostRuntimeSupervisor(registry);
            var now = DateTimeOffset.UtcNow;
            var session = supervisor.StartSelfTestRuntimeAsync(
                principal, now, CancellationToken.None).GetAwaiter().GetResult();

            var resolved = supervisor.Resolve(
                principal, session.SessionId, session.SessionGeneration, DateTimeOffset.UtcNow);
            Assert(resolved.RuntimeId == session.RuntimeId,
                "Supervisor must resolve the runtime identity registered after bootstrap.");

            var unrelatedPrincipal = new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null);
            Expect<UnauthorizedAccessException>(
                () => supervisor.Resolve(
                    unrelatedPrincipal, session.SessionId, session.SessionGeneration, DateTimeOffset.UtcNow),
                "A different Windows principal must not inspect or revoke another principal's runtime session.");
            var stillOwned = supervisor.Resolve(
                principal, session.SessionId, session.SessionGeneration, DateTimeOffset.UtcNow);
            Assert(stillOwned.RuntimeId == session.RuntimeId,
                "A rejected cross-principal lookup must leave the legitimate runtime session intact.");
            Assert(resolved.ActorId == "host-supervisor-self-test",
                "Supervisor actor identity must come from its host-owned registration.");
            Assert(session.ProcessId > 0 && session.ImageSha256.Length == 64,
                "Supervisor must retain the launched process identity and image digest.");

            supervisor.StopAsync(session.SessionId).GetAwaiter().GetResult();
            Expect<InvalidDataException>(
                () => supervisor.Resolve(
                    principal, session.SessionId, session.SessionGeneration, DateTimeOffset.UtcNow),
                "A stopped runtime process must no longer resolve.");
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
        }
    }

    private static void TestTrustedIdentityResolver()
    {
        var key = Enumerable.Range(0, 32).Select(value => (byte)value).ToArray();
        try
        {
            using var resolver = new TrustedIdentityResolver(key);
            var now = DateTimeOffset.FromUnixTimeMilliseconds(1_800_000_000_000);
            var registration = new HostSessionRegistration(
                "agent-1", "runtime-1", "run-1", "invocation-1",
                "session-1", 3, now.AddMinutes(5));
            var first = resolver.ResolveForTest("S-1-5-21-100-200-300-1001", registration, now);
            var repeated = resolver.ResolveForTest("S-1-5-21-100-200-300-1001", registration, now);
            var otherUser = resolver.ResolveForTest("S-1-5-21-100-200-300-1002", registration, now);

            Assert(first.SubjectId == repeated.SubjectId, "Same authenticated SID must derive a stable subject ID.");
            Assert(first.TenantId == repeated.TenantId, "Same authenticated SID must derive a stable tenant ID.");
            Assert(first.DeviceId == repeated.DeviceId, "Same host key must derive a stable device ID.");
            Assert(first.SubjectId != otherUser.SubjectId, "Different authenticated SIDs must not share a subject ID.");
            Assert(first.ActorId == registration.AgentId, "Actor identity must come from host session registration.");
            Assert(first.SessionGeneration == 3, "Session generation must come from host session registration.");
            Assert(first.ExpiresAt == registration.ExpiresAt.ToUnixTimeMilliseconds(),
                "Caller context expiry must be bounded by host session registration.");

            Expect<InvalidDataException>(
                () => resolver.ResolveForTest(
                    "S-1-5-21-100-200-300-1001",
                    registration with { SessionGeneration = 0 }, now),
                "A non-positive session generation must be rejected.");
            Expect<InvalidDataException>(
                () => resolver.ResolveForTest(
                    "S-1-5-21-100-200-300-1001",
                    registration with { ExpiresAt = now }, now),
                "An expired host session registration must be rejected.");
            Expect<InvalidDataException>(
                () => resolver.ResolveForTest(
                    "not-a-sid", registration, now),
                "A malformed authenticated SID must be rejected.");
            Expect<InvalidDataException>(
                () => resolver.ResolveForTest(
                    "S-1-5-21-100-200-300-1001",
                    registration with { RuntimeId = "renderer supplied runtime" }, now),
                "Unsafe runtime identity must be rejected.");

            var hostPrincipal = new SecurityIdentifier("S-1-5-21-100-200-300-1001");
            PipeHost.EnsureSamePrincipal(hostPrincipal, hostPrincipal);
            Expect<UnauthorizedAccessException>(
                () => PipeHost.EnsureSamePrincipal(
                    hostPrincipal,
                    new SecurityIdentifier("S-1-5-21-100-200-300-1002")),
                "A named-pipe client running as a different Windows principal must be rejected.");

            var registry = new HostSessionRegistry(resolver);
            var principal = new SecurityIdentifier("S-1-5-21-100-200-300-1001");
            var differentPrincipal = new SecurityIdentifier("S-1-5-21-100-200-300-1002");
            registry.Register(principal, registration, now);
            var registered = registry.Resolve(principal, "session-1", 3, now);
            Assert(registered.ActorId == "agent-1" && registered.RuntimeId == "runtime-1",
                "Resolved actor and runtime identity must come from the host registration.");
            Expect<InvalidDataException>(
                () => registry.Resolve(differentPrincipal, "session-1", 3, now),
                "A different authenticated principal must not resolve another user's session.");
            Expect<InvalidDataException>(
                () => registry.Resolve(principal, "session-1", 2, now),
                "A stale session generation must not resolve.");
            Expect<InvalidOperationException>(
                () => registry.Register(principal, registration, now),
                "A duplicate session registration must not overwrite the host registry.");
            Assert(registry.Revoke(principal, "session-1"),
                "The authenticated principal must be able to revoke its own session.");
            Expect<InvalidDataException>(
                () => registry.Resolve(principal, "session-1", 3, now),
                "A revoked session must no longer resolve.");
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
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
