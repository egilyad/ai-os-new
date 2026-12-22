using System.Globalization;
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
    Uri Uri)
{
    private static readonly Regex HexId = new("^[a-f0-9]{32}$", RegexOptions.CultureInvariant);

    public string ComputeBindingDigest()
    {
        var canonical = JsonSerializer.SerializeToUtf8Bytes(new
        {
            agentId = AgentId,
            runId = RunId,
            invocationId = InvocationId,
            sessionId = SessionId,
            sessionGeneration = SessionGeneration,
            capability = "browser.navigate",
            args = new { url = RawUrl }
        });
        return Convert.ToHexString(SHA256.HashData(canonical)).ToLowerInvariant();
    }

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
        if (!generationElement.TryGetInt32(out var generation) || generation < 0)
            throw new InvalidDataException("Invalid session generation.");

        var args = binding.GetProperty("args");
        RequireExact(args, "url");
        var rawUrl = ReadString(args, "url", 2048);
        if (!System.Uri.TryCreate(rawUrl, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) ||
            !string.IsNullOrEmpty(uri.UserInfo) ||
            string.IsNullOrWhiteSpace(uri.Host))
        {
            throw new InvalidDataException("Only absolute HTTP(S) URLs without user-info are allowed.");
        }

        return new ApprovalRequest(
            requestId,
            operationId,
            ReadString(binding, "agentId", 128),
            ReadString(binding, "runId", 128),
            ReadString(binding, "invocationId", 128),
            ReadString(binding, "sessionId", 128),
            generation,
            rawUrl,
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
