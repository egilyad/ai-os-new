using System.Collections.Concurrent;
using System.Security.Principal;

namespace SuperAgents.HostAuthority;

/// <summary>
/// Process-local registry populated only by trusted Host Authority runtime
/// adapters. IPC request fields may select a registration but can never create it.
/// </summary>
internal sealed class HostSessionRegistry
{
    private readonly TrustedIdentityResolver _resolver;
    private readonly ConcurrentDictionary<(string SubjectId, string SessionId), HostSessionRegistration> _sessions = new();

    public HostSessionRegistry(TrustedIdentityResolver resolver) =>
        _resolver = resolver ?? throw new ArgumentNullException(nameof(resolver));

    public void Register(
        SecurityIdentifier authenticatedPrincipal,
        HostSessionRegistration registration,
        DateTimeOffset now)
    {
        var context = _resolver.Resolve(authenticatedPrincipal, registration, now);
        var key = (context.SubjectId, registration.SessionId);
        if (!_sessions.TryAdd(key, registration))
            throw new InvalidOperationException("A host session registration already exists; revoke it before replacing it.");
    }

    public TrustedCallerContext Resolve(
        SecurityIdentifier authenticatedPrincipal,
        string sessionId,
        int sessionGeneration,
        DateTimeOffset now)
    {
        var subjectId = _resolver.GetSubjectId(authenticatedPrincipal);
        if (!_sessions.TryGetValue((subjectId, sessionId), out var registration))
            throw new InvalidDataException("No host session is registered for this authenticated principal.");
        if (registration.SessionGeneration != sessionGeneration)
            throw new InvalidDataException("The requested session generation is stale or does not match.");
        return _resolver.Resolve(authenticatedPrincipal, registration, now);
    }

    public bool Revoke(SecurityIdentifier authenticatedPrincipal, string sessionId)
    {
        var subjectId = _resolver.GetSubjectId(authenticatedPrincipal);
        return _sessions.TryRemove((subjectId, sessionId), out _);
    }
}
