using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;

namespace SuperAgents.HostAuthority;

/// <summary>
/// Host-owned identity binding. The caller SID must come from an authenticated
/// OS pipe impersonation token; never pass a SID read from an IPC JSON frame.
/// Runtime/session fields must come from a host-validated registration.
/// </summary>
internal sealed class TrustedIdentityResolver : IDisposable
{
    private static readonly Regex SafeRuntimeId = new(
        "^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$", RegexOptions.CultureInvariant);

    private readonly byte[] _identityKey;

    public TrustedIdentityResolver(ReadOnlySpan<byte> hostKey)
    {
        if (hostKey.Length != 32)
            throw new CryptographicException("Host identity key must be exactly 32 bytes.");
        _identityKey = hostKey.ToArray();
    }

    public TrustedCallerContext Resolve(
        SecurityIdentifier authenticatedPrincipal,
        HostSessionRegistration registration,
        DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(authenticatedPrincipal);
        ArgumentNullException.ThrowIfNull(registration);

        var sid = authenticatedPrincipal.Value;
        if (string.IsNullOrWhiteSpace(sid))
            throw new InvalidDataException("Authenticated Windows principal has no SID.");

        ValidateRegistration(registration, now);

        return new TrustedCallerContext(
            SubjectId: DeriveId("subject", sid),
            TenantId: DeriveId("tenant", sid),
            ActorId: registration.AgentId,
            ActorType: "agent",
            DeviceId: DeriveId("device", "host-instance"),
            SessionId: registration.SessionId,
            SessionGeneration: registration.SessionGeneration,
            RuntimeId: registration.RuntimeId,
            RunId: registration.RunId,
            InvocationId: registration.InvocationId,
            IssuedAt: now.ToUnixTimeMilliseconds(),
            ExpiresAt: registration.ExpiresAt.ToUnixTimeMilliseconds());
    }

    internal TrustedCallerContext ResolveForTest(
        string authenticatedSid,
        HostSessionRegistration registration,
        DateTimeOffset now)
    {
        SecurityIdentifier sid;
        try
        {
            sid = new SecurityIdentifier(authenticatedSid);
        }
        catch (ArgumentException exception)
        {
            throw new InvalidDataException("Authenticated Windows principal SID is malformed.", exception);
        }
        return Resolve(sid, registration, now);
    }

    internal string GetSubjectId(SecurityIdentifier authenticatedPrincipal)
    {
        ArgumentNullException.ThrowIfNull(authenticatedPrincipal);
        var sid = authenticatedPrincipal.Value;
        if (string.IsNullOrWhiteSpace(sid))
            throw new InvalidDataException("Authenticated Windows principal has no SID.");
        return DeriveId("subject", sid);
    }

    private static void ValidateRegistration(HostSessionRegistration registration, DateTimeOffset now)
    {
        RequireSafeId(registration.AgentId, nameof(registration.AgentId));
        RequireSafeId(registration.RuntimeId, nameof(registration.RuntimeId));
        RequireSafeId(registration.RunId, nameof(registration.RunId));
        RequireSafeId(registration.InvocationId, nameof(registration.InvocationId));
        RequireSafeId(registration.SessionId, nameof(registration.SessionId));

        if (registration.SessionGeneration < 1)
            throw new InvalidDataException("Session generation must be positive.");
        if (registration.ExpiresAt <= now || registration.ExpiresAt - now > TimeSpan.FromMinutes(10))
            throw new InvalidDataException("Host session registration is expired or exceeds its maximum lifetime.");
    }

    private static void RequireSafeId(string value, string field)
    {
        if (string.IsNullOrWhiteSpace(value) || !SafeRuntimeId.IsMatch(value))
            throw new InvalidDataException($"Host-validated {field} is malformed.");
    }

    public void Dispose() => CryptographicOperations.ZeroMemory(_identityKey);

    private string DeriveId(string purpose, string value)
    {
        var input = Encoding.UTF8.GetBytes($"SuperAgents.TIA.v2.identity.{purpose}\0{value}");
        try
        {
            var digest = HMACSHA256.HashData(_identityKey, input);
            try
            {
                return Convert.ToHexString(digest).ToLowerInvariant();
            }
            finally
            {
                CryptographicOperations.ZeroMemory(digest);
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(input);
        }
    }
}

internal sealed record HostSessionRegistration(
    string AgentId,
    string RuntimeId,
    string RunId,
    string InvocationId,
    string SessionId,
    int SessionGeneration,
    DateTimeOffset ExpiresAt);

internal sealed record TrustedCallerContext(
    string SubjectId,
    string TenantId,
    string ActorId,
    string ActorType,
    string DeviceId,
    string SessionId,
    int SessionGeneration,
    string RuntimeId,
    string RunId,
    string InvocationId,
    long IssuedAt,
    long ExpiresAt);
