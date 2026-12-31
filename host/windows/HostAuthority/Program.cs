using System.Runtime.Versioning;

namespace SuperAgents.HostAuthority;

internal static class Program
{
    [STAThread]
    [SupportedOSPlatform("windows")]
    private static async Task<int> Main(string[] args)
    {
        if (!OperatingSystem.IsWindows())
        {
            Console.Error.WriteLine("Host Authority is Windows-only.");
            return 2;
        }

        if (args.Contains("--runtime-supervisor-self-test-shim", StringComparer.Ordinal))
            return HostRuntimeSupervisor.RunSelfTestShim();

        if (args.Contains("--self-test", StringComparer.Ordinal))
        {
            HostSecuritySelfTest.Run();
            return 0;
        }

        if (args.Contains("--health-check", StringComparer.Ordinal))
        {
            Console.WriteLine("Host Authority protocol=1 stage=host-signed-grants-sidecar-unwired");
            return 0;
        }

        Console.WriteLine("SuperAgents Host Authority (native-prompt prototype)");
        Console.WriteLine("Host can issue signed one-use grants; Sidecar enforcement is not wired yet.");

        using var shutdown = new CancellationTokenSource();
        Console.CancelKeyPress += (_, eventArgs) =>
        {
            eventArgs.Cancel = true;
            shutdown.Cancel();
        };

        try
        {
            using var security = HostSecurityStore.OpenDefault();
            Console.WriteLine($"Security store ready: {security.DataDirectory}");
            await new PipeHost(security).RunAsync(shutdown.Token);
            return 0;
        }
        catch (OperationCanceledException)
        {
            return 0;
        }
        catch (Exception exception)
        {
            Console.Error.WriteLine($"Host Authority stopped safely: {exception.GetType().Name}");
            return 1;
        }
    }
}
