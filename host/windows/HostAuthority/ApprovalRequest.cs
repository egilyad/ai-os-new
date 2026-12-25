using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace SuperAgents.HostAuthority;

internal sealed record ApprovalRequest(
    string RequestId,
    string OperationId,
    string AgentId,
    string RunId,
    string InvocationId,
    string SessionId,
    int SessionGeneration,
    string RawUrl,
    IReadOnlyList<string> AllowedDomains,
    Uri Uri)
{
    private static readonly Regex HexId = new("^[a-f0-9]{32}$", RegexOptions.CultureInvariant);
    private static readonly Regex DomainName = new(
        "^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$",
        RegexOptions.CultureInvariant);

    public string ComputeBindingDigest()
    {
        var canonical = CanonicalJson.Serialize(new
        {
            agentId = AgentId,
            runId = RunId,
            invocationId = InvocationId,
            sessionId = SessionId,
            sessionGeneration = SessionGeneration,
            capability = "browser.navigate",
            args = new { url = RawUrl, allowedDomains = AllowedDomains }
        });
        return Convert.ToHexString(SHA256.HashData(canonical)).ToLowerInvariant();
    }

    public object ToSidecarPayload() => new
    {
        action = "goto",
        url = RawUrl,
        allowedDomains = AllowedDomains
    };

    public static ApprovalRequest Parse(JsonElement root)
    {
        RequireExact(root, "protocolVersion", "type", "requestId", "operationId", "binding");

        var requestId = ReadString(root, "requestId", 32);
        var operationId = ReadString(root, "operationId", 32);
        if (!HexId.IsMatch(requestId) || !HexId.IsMatch(operationId))
            throw new InvalidDataException("Request and operation IDs must be 32 lowercase hexadecimal characters.");

        var binding = root.GetProperty("binding");
        RequireExact(binding, "agentId", "runId", "invocationId", "sessionId", "sessionGeneration", "capability", "args");

        var capability = ReadString(binding, "capability", 64);
        if (capability != "browser.navigate")
            throw new InvalidDataException("Only browser.navigate is enabled in this prototype.");

        var generationElement = binding.GetProperty("sessionGeneration");
        if (!generationElement.TryGetInt32(out var generation) || generation < 1)
            throw new InvalidDataException("Session generation must be a positive integer.");

        var args = binding.GetProperty("args");
        RequireExact(args, "url", "allowedDomains");
        var rawUrl = ReadString(args, "url", 2048);
        if (!System.Uri.TryCreate(rawUrl, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) ||
            !string.IsNullOrEmpty(uri.UserInfo) ||
            string.IsNullOrWhiteSpace(uri.Host))
        {
            throw new InvalidDataException("Only absolute HTTP(S) URLs without user-info are allowed.");
        }

        var domainsElement = args.GetProperty("allowedDomains");
        if (domainsElement.ValueKind != JsonValueKind.Array ||
            domainsElement.GetArrayLength() is < 1 or > 32)
            throw new InvalidDataException("An explicit allowlist of 1 to 32 domains is required.");

        var domains = new List<string>();
        foreach (var item in domainsElement.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.String)
                throw new InvalidDataException("Allowed domains must be strings.");
            var domain = item.GetString() ?? string.Empty;
            if (domain != domain.ToLowerInvariant() ||
                !DomainName.IsMatch(domain) ||
                System.Uri.CheckHostName(domain) != UriHostNameType.Dns ||
                IsLocalName(domain) ||
                !domains.AddUnique(domain))
                throw new InvalidDataException("Allowed domains must be unique lowercase ASCII DNS names.");
        }

        var targetHost = uri.IdnHost.ToLowerInvariant();
        if (IPAddress.TryParse(targetHost, out _) ||
            System.Uri.CheckHostName(targetHost) != UriHostNameType.Dns ||
            IsLocalName(targetHost) ||
            !domains.Any(domain => targetHost == domain || targetHost.EndsWith("." + domain, StringComparison.Ordinal)))
            throw new InvalidDataException("Navigation target is outside the approved domain allowlist.");

        return new ApprovalRequest(
            requestId,
            operationId,
            ReadString(binding, "agentId", 128),
            ReadString(binding, "runId", 128),
            ReadString(binding, "invocationId", 128),
            ReadString(binding, "sessionId", 128),
            generation,
            rawUrl,
            domains.AsReadOnly(),
            uri);
    }

    private static string ReadString(JsonElement element, string name, int maxLength)
    {
        if (!element.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String)
            throw new InvalidDataException($"Missing string field: {name}.");
        var result = value.GetString() ?? string.Empty;
        if (result.Length is 0 || result.Length > maxLength || result.Any(IsUnsafeDisplayCharacter))
            throw new InvalidDataException($"Invalid string field: {name}.");
        return result;
    }

    private static bool IsLocalName(string host) =>
        host == "localhost" ||
        host.EndsWith(".localhost", StringComparison.Ordinal) ||
        host.EndsWith(".local", StringComparison.Ordinal) ||
        host.EndsWith(".internal", StringComparison.Ordinal);

    private static bool IsUnsafeDisplayCharacter(char value) =>
        char.IsControl(value) || CharUnicodeInfo.GetUnicodeCategory(value) == UnicodeCategory.Format;

    private static void RequireExact(JsonElement element, params string[] expected)
    {
        if (element.ValueKind != JsonValueKind.Object)
            throw new InvalidDataException("Expected JSON object.");
        var remaining = new HashSet<string>(expected, StringComparer.Ordinal);
        foreach (var property in element.EnumerateObject())
        {
            if (!remaining.Remove(property.Name))
                throw new InvalidDataException($"Unknown property: {property.Name}.");
        }
        if (remaining.Count != 0)
            throw new InvalidDataException("Required properties are missing.");
    }
}

internal static class ListExtensions
{
    public static bool AddUnique(this List<string> values, string value)
    {
        if (values.Contains(value, StringComparer.Ordinal))
            return false;
        values.Add(value);
        return true;
    }
}
