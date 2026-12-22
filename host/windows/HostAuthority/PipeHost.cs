using System.Buffers.Binary;
using System.IO.Pipes;
using System.Text.Json;
using System.Security.Cryptography;
using Microsoft.Data.Sqlite;

namespace SuperAgents.HostAuthority;

internal sealed class PipeHost
{
    private const string PipeName = "superagents-host-authority-v1";
    private const int MaxFrameBytes = 64 * 1024;
    private readonly ApprovalLedger _ledger;

    public PipeHost(ApprovalLedger ledger) => _ledger = ledger;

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
                exception is IOException or JsonException or InvalidDataException or ArgumentException or SqliteException or InvalidOperationException or CryptographicException)
            {
                // Malformed or disconnected clients never receive an approval.
                Console.Error.WriteLine($"Rejected local IPC request: {exception.GetType().Name}");
            }
        }
    }

    private static async Task HandleConnectionAsync(Stream pipe, CancellationToken cancellationToken)
    {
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
                stage = "native-prompt-only"
            }), cancellationToken);
            return;
        }

        if (type != "approval.request")
            throw new InvalidDataException("Unsupported request type.");

        var request = ApprovalRequest.Parse(root);
        var createdAt = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var expiresAt = checked(createdAt + 60);
        _ledger.RecordPending(
            request.RequestId,
            request.OperationId,
            "browser.navigate",
            request.ComputeBindingDigest(),
            createdAt,
            expiresAt);

        var uiApproved = await ApprovalDialog.ShowAsync(request, cancellationToken);
        var persistedApproval = _ledger.RecordDecision(
            request.RequestId,
            uiApproved,
            DateTimeOffset.UtcNow.ToUnixTimeSeconds());

        // Deliberately no envelope: the durable decision journal is not yet
        // an execution authority. Sidecar mutations remain unauthorized.
        await WriteFrameAsync(pipe, JsonSerializer.SerializeToUtf8Bytes(new
        {
            protocolVersion = 1,
            type = "approval.result",
            requestId = request.RequestId,
            decision = persistedApproval ? "approved" : "rejected",
            grantStatus = "not-issued"
        }), cancellationToken);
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
