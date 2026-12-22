using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace SuperAgents.HostAuthority;

internal sealed record SignedExecutionEnvelope(
    [property: JsonPropertyName("version")] int Version,
    [property: JsonPropertyName("grantId")] string GrantId,
    [property: JsonPropertyName("operationId")] string OperationId,
    [property: JsonPropertyName("capability")] string Capability,
    [property: JsonPropertyName("argsDigest")] string ArgsDigest,
    [property: JsonPropertyName("agentId")] string AgentId,
    [property: JsonPropertyName("runId")] string RunId,
    [property: JsonPropertyName("invocationId")] string InvocationId,
    [property: JsonPropertyName("sessionId")] string SessionId,
    [property: JsonPropertyName("sessionGeneration")] int SessionGeneration,
    [property: JsonPropertyName("issuedAt")] long IssuedAt,
    [property: JsonPropertyName("expiresAt")] long ExpiresAt,
    [property: JsonPropertyName("proof")] string Proof);

internal static class ExecutionEnvelopeSigner
{
    public static SignedExecutionEnvelope Create(
        ReadOnlySpan<byte> signingKey,
        string grantId,
        string operationId,
        string capability,
        string agentId,
        string runId,
        string invocationId,
        string sessionId,
        int sessionGeneration,
        long issuedAtMs,
        long expiresAtMs,
        object exactSidecarPayload)
    {
        if (signingKey.Length != 32)
            throw new CryptographicException("Host signing key must be exactly 32 bytes.");
        if (!IsHexId(grantId) || !IsHexId(operationId))
            throw new InvalidDataException("Grant and operation IDs must be 32 lowercase hexadecimal characters.");
        if (string.IsNullOrWhiteSpace(capability) || string.IsNullOrWhiteSpace(agentId) ||
            string.IsNullOrWhiteSpace(runId) || string.IsNullOrWhiteSpace(invocationId) ||
            string.IsNullOrWhiteSpace(sessionId))
            throw new InvalidDataException("Execution envelope identity is incomplete.");
        if (sessionGeneration < 1)
            throw new InvalidDataException("Execution session generation must be positive.");
        if (expiresAtMs <= issuedAtMs || expiresAtMs - issuedAtMs > 60_000)
            throw new InvalidDataException("Execution envelope lifetime must be between 1 and 60 seconds.");

        var argsDigest = Convert.ToHexString(
            SHA256.HashData(CanonicalJson.Serialize(exactSidecarPayload))).ToLowerInvariant();

        var unsigned = new UnsignedEnvelope(
            1, grantId, operationId, capability, argsDigest, agentId, runId,
            invocationId, sessionId, sessionGeneration, issuedAtMs, expiresAtMs);

        // The Python verifier receives the 32-byte random DPAPI key as 64
        // lowercase ASCII hex characters and HMACs those exact UTF-8 bytes.
        // Keep the derived verifier secret in stack memory, not a managed string.
        Span<char> keyHex = stackalloc char[64];
        if (!Convert.TryToHexString(signingKey, keyHex, out var charsWritten) || charsWritten != 64)
            throw new CryptographicException("Unable to encode Host Authority signing key.");
        for (var index = 0; index < keyHex.Length; index++)
            keyHex[index] = char.ToLowerInvariant(keyHex[index]);

        Span<byte> verifierSecret = stackalloc byte[64];
        Encoding.ASCII.GetBytes(keyHex, verifierSecret);
        var signingBytes = CanonicalJson.Serialize(unsigned);
        var proofBytes = HMACSHA256.HashData(verifierSecret, signingBytes);
        CryptographicOperations.ZeroMemory(verifierSecret);
        keyHex.Clear();
        var proof = Convert.ToHexString(proofBytes).ToLowerInvariant();
        CryptographicOperations.ZeroMemory(proofBytes);

        return new SignedExecutionEnvelope(
            unsigned.Version, unsigned.GrantId, unsigned.OperationId,
            unsigned.Capability, unsigned.ArgsDigest, unsigned.AgentId,
            unsigned.RunId, unsigned.InvocationId, unsigned.SessionId,
            unsigned.SessionGeneration, unsigned.IssuedAt, unsigned.ExpiresAt, proof);
    }

    private static bool IsHexId(string value) =>
        value.Length == 32 && value.All(character =>
            character is >= '0' and <= '9' or >= 'a' and <= 'f');

    private sealed record UnsignedEnvelope(
        int Version,
        string GrantId,
        string OperationId,
        string Capability,
        string ArgsDigest,
        string AgentId,
        string RunId,
        string InvocationId,
        string SessionId,
        int SessionGeneration,
        long IssuedAt,
        long ExpiresAt);
}

internal static class CanonicalJson
{
    private static readonly JsonSerializerOptions Options = new()
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public static byte[] Serialize<T>(T value)
    {
        using var document = JsonDocument.Parse(JsonSerializer.SerializeToUtf8Bytes(value, Options));
        using var stream = new MemoryStream();
        using (var writer = new Utf8JsonWriter(stream, new JsonWriterOptions
        {
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
            Indented = false,
            SkipValidation = false
        }))
        {
            WriteElement(writer, document.RootElement);
        }
        return stream.ToArray();
    }

    private static void WriteElement(Utf8JsonWriter writer, JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                writer.WriteStartObject();
                foreach (var property in element.EnumerateObject().OrderBy(
                    property => property.Name, StringComparer.Ordinal))
                {
                    writer.WritePropertyName(property.Name);
                    WriteElement(writer, property.Value);
                }
                writer.WriteEndObject();
                break;
            case JsonValueKind.Array:
                writer.WriteStartArray();
                foreach (var item in element.EnumerateArray())
                    WriteElement(writer, item);
                writer.WriteEndArray();
                break;
            case JsonValueKind.String:
                writer.WriteStringValue(element.GetString());
                break;
            case JsonValueKind.Number:
                if (element.TryGetInt64(out var signed))
                    writer.WriteNumberValue(signed);
                else if (element.TryGetUInt64(out var unsigned))
                    writer.WriteNumberValue(unsigned);
                else if (element.TryGetDecimal(out var decimalValue))
                    writer.WriteNumberValue(decimalValue);
                else
                    writer.WriteNumberValue(element.GetDouble());
                break;
            case JsonValueKind.True:
                writer.WriteBooleanValue(true);
                break;
            case JsonValueKind.False:
                writer.WriteBooleanValue(false);
                break;
            case JsonValueKind.Null:
                writer.WriteNullValue();
                break;
            default:
                throw new InvalidDataException("Unsupported JSON token in canonical payload.");
        }
    }
}
