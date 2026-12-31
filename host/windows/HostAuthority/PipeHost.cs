using System.Buffers.Binary;
using System.IO.Pipes;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace SuperAgents.HostAuthority;

internal sealed class PipeHost
{
    private const string PipeName = "superagents-host-authority-v1";
    private const int MaxFrameBytes = 64 * 1024;
    private readonly HostSecurityStore _security;
    private ApprovalLedger Ledger => _security.Ledger;

    public PipeHost(HostSecurityStore security) => _security = security;

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        while (!cancellationToken.IsCancellationRequested)
        {
            await using var pipe = new NamedPipeServerStream(
                PipeName,
                PipeDirection.InOut,
                maxNumberOfServerInstances: 1,
                PipeTransmissionMode.Byte,
                PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly,
                inBufferSize: MaxFrameBytes,
                outBufferSize: MaxFrameBytes);

            await pipe.WaitForConnectionAsync(cancellationToken);
            try
            {
                await HandleConnectionAsync(pipe, cancellationToken);
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                // A client that opens the pipe but never sends a complete frame
                // cannot monopolize the single-instance listener indefinitely.
                Console.Error.WriteLine("Rejected local IPC request: frame timeout");
            }
            catch (Exception exception) when (
                exception is IOException or JsonException or InvalidDataException or ArgumentException or SqliteException or InvalidOperationException or CryptographicException or UnauthorizedAccessException or System.Security.SecurityException)
            {
                // Malformed or disconnected clients never receive an approval.
                Console.Error.WriteLine($"Rejected local IPC request: {exception.GetType().Name}");
            }
        }
    }

    private async Task HandleConnectionAsync(NamedPipeServerStream pipe, CancellationToken cancellationToken)
    {
        RequireAuthenticatedSameUser(pipe);
        using var frameTimeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        frameTimeout.CancelAfter(TimeSpan.FromSeconds(10));
        var requestBytes = await ReadFrameAsync(pipe, frameTimeout.Token);
        using var document = JsonDocument.Parse(requestBytes, new JsonDocumentOptions
        {
            AllowTrailingCommas = false,
            CommentHandling = JsonCommentHandling.Disallow,
            MaxDepth = 12
        });
        RejectDuplicateProperties(document.RootElement);

        var root = document.RootElement;
        if (root.ValueKind != JsonValueKind.Object)
            throw new InvalidDataException("IPC message must be a JSON object.");
        var type = RequiredString(root, "type", 32);
        var version = RequiredInt32(root, "protocolVersion");
        if (version != 1)
            throw new InvalidDataException("Unsupported protocol version.");

        if (type == "health")
        {
            RequireExactProperties(root, "protocolVersion", "type");
            await WriteFrameAsync(pipe, JsonSerializer.SerializeToUtf8Bytes(new
            {
                protocolVersion = 1,
                type = "health.result",
                host = "SuperAgents.HostAuthority",
                stage = "host-signed-grants-sidecar-unwired"
            }), cancellationToken);
            return;
        }

        if (type != "approval.request")
            throw new InvalidDataException("Unsupported request type.");

        var request = ApprovalRequest.Parse(root);
        var createdAt = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var expiresAt = checked(createdAt + 60);
        Ledger.RecordPending(
            request.RequestId,
            request.OperationId,
            "browser.navigate",
            request.ComputeBindingDigest(),
            createdAt,
            expiresAt);

        var uiApproved = await ApprovalDialog.ShowAsync(request, cancellationToken);
        if (!uiApproved)
        {
            Ledger.RecordRejectedDecision(
                request.RequestId,
                DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            await WriteFrameAsync(pipe, JsonSerializer.SerializeToUtf8Bytes(new
            {
                protocolVersion = 1,
                type = "approval.result",
                requestId = request.RequestId,
                decision = "rejected",
                grantStatus = "not-issued"
            }), cancellationToken);
            return;
        }

        var issuedAtMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        var expiresAtMs = checked(issuedAtMs + 30_000);
        var grantId = Guid.NewGuid().ToString("N");
        var envelope = ExecutionEnvelopeSigner.Create(
            _security.SigningKey,
            grantId,
            request.OperationId,
            "browser.navigate",
            request.AgentId,
            request.RunId,
            request.InvocationId,
            request.SessionId,
            request.SessionGeneration,
            issuedAtMs,
            expiresAtMs,
            request.ToSidecarPayload());

        var envelopeDigest = Convert.ToHexString(
            SHA256.HashData(CanonicalJson.Serialize(envelope))).ToLowerInvariant();
        var persistedGrant = Ledger.IssueApprovedGrant(
            request.RequestId,
            grantId,
            request.OperationId,
            request.ComputeBindingDigest(),
            envelopeDigest,
            issuedAtMs,
            expiresAtMs,
            DateTimeOffset.UtcNow.ToUnixTimeSeconds());

        if (!persistedGrant)
        {
            await WriteFrameAsync(pipe, JsonSerializer.SerializeToUtf8Bytes(new
            {
                protocolVersion = 1,
                type = "approval.result",
                requestId = request.RequestId,
                decision = "rejected",
                grantStatus = "expired"
            }), cancellationToken);
            return;
        }

        // The envelope is returned only after the approval->grant transition
        // and grant record commit atomically in the host-owned SQLite ledger.
        await WriteFrameAsync(pipe, JsonSerializer.SerializeToUtf8Bytes(new
        {
            protocolVersion = 1,
            type = "approval.result",
            requestId = request.RequestId,
            decision = "approved",
            grantStatus = "issued",
            envelope
        }), cancellationToken);
    }


    private static void RequireAuthenticatedSameUser(NamedPipeServerStream pipe)
    {
        SecurityIdentifier? clientSid = null;
        pipe.RunAsClient(() =>
        {
            using var clientIdentity = WindowsIdentity.GetCurrent(TokenAccessLevels.Query);
            clientSid = clientIdentity.User
                ?? throw new UnauthorizedAccessException("Named-pipe client has no authenticated Windows SID.");
        });

        using var hostIdentity = WindowsIdentity.GetCurrent(TokenAccessLevels.Query);
        var hostSid = hostIdentity.User
            ?? throw new UnauthorizedAccessException("Host Authority process has no Windows SID.");

        if (clientSid is null)
            throw new UnauthorizedAccessException("Named-pipe client has no authenticated Windows SID.");
        EnsureSamePrincipal(clientSid, hostSid);
    }

    internal static void EnsureSamePrincipal(SecurityIdentifier clientSid, SecurityIdentifier hostSid)
    {
        ArgumentNullException.ThrowIfNull(clientSid);
        ArgumentNullException.ThrowIfNull(hostSid);
        if (!clientSid.Equals(hostSid))
            throw new UnauthorizedAccessException("Named-pipe client principal does not match the Host Authority user.");
    }

    private static async Task<byte[]> ReadFrameAsync(Stream stream, CancellationToken cancellationToken)
    {
        var header = new byte[4];
        await ReadExactlyAsync(stream, header, cancellationToken);
        var length = BinaryPrimitives.ReadUInt32BigEndian(header);
        if (length is 0 or > MaxFrameBytes)
            throw new InvalidDataException("Invalid IPC frame length.");

        var payload = new byte[checked((int)length)];
        await ReadExactlyAsync(stream, payload, cancellationToken);
        return payload;
    }

    private static async Task ReadExactlyAsync(Stream stream, Memory<byte> buffer, CancellationToken cancellationToken)
    {
        var offset = 0;
        while (offset < buffer.Length)
        {
            var read = await stream.ReadAsync(buffer[offset..], cancellationToken);
            if (read == 0)
                throw new EndOfStreamException("IPC client disconnected mid-frame.");
            offset += read;
        }
    }

    private static async Task WriteFrameAsync(Stream stream, byte[] payload, CancellationToken cancellationToken)
    {
        if (payload.Length is 0 or > MaxFrameBytes)
            throw new InvalidDataException("Invalid IPC response length.");

        var header = new byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(header, (uint)payload.Length);
        await stream.WriteAsync(header, cancellationToken);
        await stream.WriteAsync(payload, cancellationToken);
        await stream.FlushAsync(cancellationToken);
    }

    private static string RequiredString(JsonElement element, string name, int maxLength)
    {
        if (!element.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String)
            throw new InvalidDataException($"Missing string field: {name}.");
        var result = value.GetString() ?? string.Empty;
        if (result.Length is 0 || result.Length > maxLength || result.Any(char.IsControl))
            throw new InvalidDataException($"Invalid string field: {name}.");
        return result;
    }

    private static int RequiredInt32(JsonElement element, string name)
    {
        if (!element.TryGetProperty(name, out var value) || !value.TryGetInt32(out var result))
            throw new InvalidDataException($"Missing integer field: {name}.");
        return result;
    }

    private static void RequireExactProperties(JsonElement element, params string[] expected)
    {
        var allowed = new HashSet<string>(expected, StringComparer.Ordinal);
        foreach (var property in element.EnumerateObject())
        {
            if (!allowed.Remove(property.Name))
                throw new InvalidDataException($"Unknown or duplicate property: {property.Name}.");
        }
        if (allowed.Count != 0)
            throw new InvalidDataException("Required properties are missing.");
    }

    private static void RejectDuplicateProperties(JsonElement element)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            var seen = new HashSet<string>(StringComparer.Ordinal);
            foreach (var property in element.EnumerateObject())
            {
                if (!seen.Add(property.Name))
                    throw new InvalidDataException($"Duplicate property: {property.Name}.");
                RejectDuplicateProperties(property.Value);
            }
        }
        else if (element.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in element.EnumerateArray())
                RejectDuplicateProperties(item);
        }
    }
}
