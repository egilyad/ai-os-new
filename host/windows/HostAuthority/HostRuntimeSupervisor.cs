using System.Collections.Concurrent;
using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text.Json;

namespace SuperAgents.HostAuthority;

/// <summary>
/// Owns test-runtime processes started by Host Authority. This first slice is
/// deliberately restricted to the Host Authority executable itself; it is not
/// a general-purpose launcher or an OpenCode adapter.
/// </summary>
internal sealed class HostRuntimeSupervisor : IAsyncDisposable, IDisposable
{
    private const string ShimArgument = "--runtime-supervisor-self-test-shim";
    private const string AdapterId = "host-authority-self-test";
    private static readonly TimeSpan HandshakeTimeout = TimeSpan.FromSeconds(5);

    private readonly HostSessionRegistry _registry;
    private readonly ConcurrentDictionary<string, RuntimeProcessSession> _sessions = new();

    public HostRuntimeSupervisor(HostSessionRegistry registry) =>
        _registry = registry ?? throw new ArgumentNullException(nameof(registry));

    public async Task<RuntimeSessionHandle> StartSelfTestRuntimeAsync(
        SecurityIdentifier authenticatedPrincipal,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(authenticatedPrincipal);

        var hostImagePath = GetCurrentImagePath();
        var hostImageHash = HashFile(hostImagePath);
        var entryAssemblyPath = Assembly.GetEntryAssembly()?.Location;
        if (string.IsNullOrWhiteSpace(entryAssemblyPath) || !File.Exists(entryAssemblyPath))
            throw new InvalidOperationException("Host Authority entry assembly path is unavailable.");
        var entryAssemblyHash = HashFile(entryAssemblyPath);

        var startInfo = new ProcessStartInfo
        {
            FileName = Environment.ProcessPath
                ?? throw new InvalidOperationException("Host process path is unavailable."),
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };

        // The self-test child does not inherit arbitrary application secrets.
        // Keep only the small OS/.NET host environment needed to start this same binary.
        startInfo.Environment.Clear();
        foreach (var variable in new[]
        {
            "SystemRoot", "WINDIR", "PATH", "DOTNET_ROOT", "DOTNET_ROOT_X64",
            "DOTNET_MULTILEVEL_LOOKUP", "DOTNET_ROLL_FORWARD", "TEMP", "TMP"
        })
        {
            var value = Environment.GetEnvironmentVariable(variable);
            if (!string.IsNullOrEmpty(value))
                startInfo.Environment[variable] = value;
        }

        if (Path.GetFileNameWithoutExtension(startInfo.FileName)
            .Equals("dotnet", StringComparison.OrdinalIgnoreCase))
        {
            startInfo.ArgumentList.Add(entryAssemblyPath);
        }
        startInfo.ArgumentList.Add(ShimArgument);

        var process = new Process { StartInfo = startInfo, EnableRaisingEvents = true };
        if (!process.Start())
        {
            process.Dispose();
            throw new InvalidOperationException("Host Authority could not start its self-test runtime.");
        }

        var sessionId = Guid.NewGuid().ToString("N");
        var registration = new HostSessionRegistration(
            "host-supervisor-self-test",
            $"runtime-{Guid.NewGuid():N}",
            $"run-{Guid.NewGuid():N}",
            $"invocation-{Guid.NewGuid():N}",
            sessionId,
            1,
            now.AddMinutes(5));

        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(HandshakeTimeout);

            var nonce = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
            var challenge = JsonSerializer.Serialize(new
            {
                protocolVersion = 1,
                type = "supervisor.bootstrap.challenge",
                adapterId = AdapterId,
                nonce
            });
            await process.StandardInput.WriteLineAsync(challenge);
            await process.StandardInput.FlushAsync(timeout.Token);

            var responseLine = await process.StandardOutput.ReadLineAsync(timeout.Token);
            if (string.IsNullOrWhiteSpace(responseLine))
                throw new InvalidDataException("Runtime shim returned an empty bootstrap response.");

            using var response = JsonDocument.Parse(responseLine);
            ValidateHandshakeResponse(response.RootElement, nonce, process.Id, hostImageHash, entryAssemblyHash);

            var childImagePath = GetImagePath(process);
            if (!PathEquals(hostImagePath, childImagePath) ||
                !string.Equals(HashFile(childImagePath), hostImageHash, StringComparison.Ordinal))
            {
                throw new UnauthorizedAccessException("Runtime image does not match the Host Authority executable.");
            }

            if (process.HasExited)
                throw new InvalidOperationException("Runtime exited during bootstrap.");

            _registry.Register(authenticatedPrincipal, registration, now);
            var owned = new RuntimeProcessSession(process, authenticatedPrincipal, registration, hostImagePath);
            if (!_sessions.TryAdd(sessionId, owned))
                throw new InvalidOperationException("Runtime session identifier collision.");

            process.Exited += (_, _) => RevokeExitedSession(authenticatedPrincipal, sessionId);

            // Exited can be raised before the event subscription is installed.
            // Recheck after subscribing so an already-dead child cannot leave a
            // live-looking registration behind.
            if (process.HasExited || !_sessions.ContainsKey(sessionId))
            {
                RevokeExitedSession(authenticatedPrincipal, sessionId);
                throw new InvalidOperationException("Runtime exited immediately after registration.");
            }

            var context = Resolve(
                authenticatedPrincipal, registration.SessionId, registration.SessionGeneration, now);

            // Close the remaining startup window: verify ownership and liveness
            // again after resolving the registered identity and before returning it.
            if (process.HasExited || !_sessions.ContainsKey(sessionId))
            {
                RevokeExitedSession(authenticatedPrincipal, sessionId);
                throw new InvalidOperationException("Runtime exited during session activation.");
            }

            var processId = process.Id;
            return new RuntimeSessionHandle(
                context.SessionId,
                context.SessionGeneration,
                context.RuntimeId,
                processId,
                hostImageHash);
        }
        catch
        {
            _registry.Revoke(authenticatedPrincipal, sessionId);
            _sessions.TryRemove(sessionId, out _);
            try
            {
                if (!process.HasExited)
                    process.Kill(entireProcessTree: true);
                await process.WaitForExitAsync(CancellationToken.None);
            }
            catch (InvalidOperationException)
            {
                // The child may have exited and its event handler may have
                // disposed the Process handle between the state check and Kill.
            }
            finally
            {
                process.Dispose();
            }
            throw;
        }
    }

    public TrustedCallerContext Resolve(
        SecurityIdentifier authenticatedPrincipal,
        string sessionId,
        int sessionGeneration,
        DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(authenticatedPrincipal);
        if (!_sessions.TryGetValue(sessionId, out var owned))
            throw new InvalidDataException("Runtime process is not owned by this Host Authority instance.");

        // Authenticate the caller before touching the owned process handle.
        // A different local principal must not be able to trigger cleanup of
        // another principal's runtime session.
        if (!owned.Principal.Equals(authenticatedPrincipal))
            throw new UnauthorizedAccessException("Runtime session belongs to a different Windows principal.");

        var runtimeExitedOrChanged = false;
        try
        {
            runtimeExitedOrChanged = owned.Process.HasExited ||
                !PathEquals(owned.ImagePath, GetImagePath(owned.Process));
        }
        catch (InvalidOperationException)
        {
            // ObjectDisposedException also derives from InvalidOperationException.
            runtimeExitedOrChanged = true;
        }

        if (runtimeExitedOrChanged)
        {
            _registry.Revoke(authenticatedPrincipal, sessionId);
            if (_sessions.TryRemove(sessionId, out var exitedSession))
                exitedSession.Process.Dispose();
            throw new InvalidDataException("Runtime process exited or its image identity changed.");
        }

        return _registry.Resolve(authenticatedPrincipal, sessionId, sessionGeneration, now);
    }

    private void RevokeExitedSession(SecurityIdentifier authenticatedPrincipal, string sessionId)
    {
        _registry.Revoke(authenticatedPrincipal, sessionId);
        if (_sessions.TryRemove(sessionId, out var exitedSession))
            exitedSession.Process.Dispose();
    }

    public async Task StopAsync(string sessionId)
    {
        if (!_sessions.TryRemove(sessionId, out var owned))
            return;

        _registry.Revoke(owned.Principal, sessionId);
        try
        {
            if (!owned.Process.HasExited)
                owned.Process.Kill(entireProcessTree: true);
            await owned.Process.WaitForExitAsync();
        }
        catch (InvalidOperationException)
        {
            // The process may have exited concurrently and its event handler
            // may already have disposed the Process handle.
        }
        finally
        {
            owned.Process.Dispose();
        }
    }

    public async ValueTask DisposeAsync()
    {
        foreach (var sessionId in _sessions.Keys)
            await StopAsync(sessionId);
    }

    public void Dispose() => DisposeAsync().AsTask().GetAwaiter().GetResult();

    /// <summary>
    /// Child entry point used only by the Host Authority self-test. The parent
    /// passes the challenge through redirected standard input, never argv/env.
    /// </summary>
    internal static int RunSelfTestShim()
    {
        try
        {
            var line = Console.In.ReadLine();
            if (string.IsNullOrWhiteSpace(line))
                return 20;

            using var request = JsonDocument.Parse(line);
            var root = request.RootElement;
            RequireExactProperties(root, "protocolVersion", "type", "adapterId", "nonce");
            if (root.GetProperty("protocolVersion").GetInt32() != 1 ||
                root.GetProperty("type").GetString() != "supervisor.bootstrap.challenge" ||
                root.GetProperty("adapterId").GetString() != AdapterId)
                return 21;

            var nonce = root.GetProperty("nonce").GetString();
            if (string.IsNullOrWhiteSpace(nonce) || nonce.Length != 64 ||
                !nonce.All(Uri.IsHexDigit))
                return 22;

            var imagePath = GetCurrentImagePath();
            var assemblyPath = Assembly.GetEntryAssembly()?.Location
                ?? throw new InvalidOperationException("Runtime shim assembly path is unavailable.");
            var response = JsonSerializer.Serialize(new
            {
                protocolVersion = 1,
                type = "supervisor.bootstrap.response",
                adapterId = AdapterId,
                nonce,
                processId = Environment.ProcessId,
                imageSha256 = HashFile(imagePath),
                assemblySha256 = HashFile(assemblyPath)
            });
            Console.Out.WriteLine(response);
            Console.Out.Flush();
            _ = Console.In.ReadLine(); // Keep the supervised process alive until its host closes the pipe.
            return 0;
        }
        catch
        {
            return 23;
        }
    }

    private static void ValidateHandshakeResponse(
        JsonElement response,
        string expectedNonce,
        int expectedProcessId,
        string expectedImageHash,
        string expectedAssemblyHash)
    {
        RequireExactProperties(
            response, "protocolVersion", "type", "adapterId", "nonce", "processId", "imageSha256", "assemblySha256");

        if (response.GetProperty("protocolVersion").GetInt32() != 1 ||
            response.GetProperty("type").GetString() != "supervisor.bootstrap.response" ||
            response.GetProperty("adapterId").GetString() != AdapterId ||
            response.GetProperty("processId").GetInt32() != expectedProcessId)
            throw new UnauthorizedAccessException("Runtime bootstrap identity did not match the launched process.");

        var nonce = response.GetProperty("nonce").GetString() ?? string.Empty;
        var expectedBytes = Convert.FromHexString(expectedNonce);
        byte[] actualBytes;
        try
        {
            actualBytes = Convert.FromHexString(nonce);
        }
        catch (FormatException exception)
        {
            throw new UnauthorizedAccessException("Runtime bootstrap nonce is malformed.", exception);
        }

        try
        {
            if (!CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes))
                throw new UnauthorizedAccessException("Runtime bootstrap challenge did not match.");
        }
        finally
        {
            CryptographicOperations.ZeroMemory(expectedBytes);
            CryptographicOperations.ZeroMemory(actualBytes);
        }

        if (!string.Equals(
            response.GetProperty("imageSha256").GetString(),
            expectedImageHash,
            StringComparison.Ordinal) ||
            !string.Equals(
                response.GetProperty("assemblySha256").GetString(),
                expectedAssemblyHash,
                StringComparison.Ordinal))
            throw new UnauthorizedAccessException("Runtime bootstrap image or assembly hash did not match Host Authority.");
    }

    private static void RequireExactProperties(JsonElement element, params string[] expected)
    {
        if (element.ValueKind != JsonValueKind.Object)
            throw new InvalidDataException("Runtime bootstrap frame must be a JSON object.");

        var remaining = new HashSet<string>(expected, StringComparer.Ordinal);
        foreach (var property in element.EnumerateObject())
        {
            if (!remaining.Remove(property.Name))
                throw new InvalidDataException($"Unknown or duplicate bootstrap property: {property.Name}.");
        }
        if (remaining.Count != 0)
            throw new InvalidDataException("Runtime bootstrap frame is missing required properties.");
    }

    private static string GetCurrentImagePath()
    {
        using var current = Process.GetCurrentProcess();
        return GetImagePath(current);
    }

    private static string GetImagePath(Process process) =>
        Path.GetFullPath(process.MainModule?.FileName
            ?? throw new InvalidOperationException("Process image path is unavailable."));

    private static string HashFile(string path) =>
        Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(path))).ToLowerInvariant();

    private static bool PathEquals(string left, string right) =>
        string.Equals(
            Path.GetFullPath(left).TrimEnd(Path.DirectorySeparatorChar),
            Path.GetFullPath(right).TrimEnd(Path.DirectorySeparatorChar),
            OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);

    private sealed record RuntimeProcessSession(
        Process Process,
        SecurityIdentifier Principal,
        HostSessionRegistration Registration,
        string ImagePath);
}

internal sealed record RuntimeSessionHandle(
    string SessionId,
    int SessionGeneration,
    string RuntimeId,
    int ProcessId,
    string ImageSha256);
