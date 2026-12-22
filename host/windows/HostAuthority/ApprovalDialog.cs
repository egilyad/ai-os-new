using System.Windows.Forms;

namespace SuperAgents.HostAuthority;

internal static class ApprovalDialog
{
    public static Task<bool> ShowAsync(ApprovalRequest request, CancellationToken cancellationToken)
    {
        var completion = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var thread = new Thread(() =>
        {
            try
            {
                using var form = BuildForm(request);

                // Force handle creation on the owning STA thread before registering
                // cancellation. The cancellation callback can then marshal Close()
                // onto this UI thread even if ShowDialog() has not started yet.
                form.CreateControl();
                _ = form.Handle;

                using var registration = cancellationToken.Register(() =>
                {
                    if (form.IsDisposed || !form.IsHandleCreated) return;
                    try
                    {
                        form.BeginInvoke((Action)(() =>
                        {
                            if (!form.IsDisposed) form.Close();
                        }));
                    }
                    catch (InvalidOperationException)
                    {
                        // The modal loop may already be shutting down.
                    }
                    catch (ObjectDisposedException)
                    {
                        // The form completed before the cancellation callback ran.
                    }
                });

                if (cancellationToken.IsCancellationRequested)
                {
                    completion.TrySetResult(false);
                    return;
                }

                var approved = form.ShowDialog() == DialogResult.OK;
                completion.TrySetResult(approved && !cancellationToken.IsCancellationRequested);
            }
            catch (Exception)
            {
                completion.TrySetResult(false);
            }
        })
        {
            IsBackground = true,
            Name = "HostAuthority.NativeApprovalDialog"
        };

        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return completion.Task;
    }

    private static Form BuildForm(ApprovalRequest request)
    {
        var form = new Form
        {
            Text = "SuperAgents — Browser action approval",
            Width = 680,
            Height = 520,
            MinimumSize = new System.Drawing.Size(560, 360),
            StartPosition = FormStartPosition.CenterScreen,
            FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false,
            MinimizeBox = false,
            ShowInTaskbar = true,
            TopMost = true
        };

        var layout = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            ColumnCount = 1,
            RowCount = 8,
            Padding = new Padding(18),
        };
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 82));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 68));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var heading = new Label
        {
            Text = "Allow one browser navigation?",
            AutoSize = true,
            Font = new System.Drawing.Font(System.Drawing.SystemFonts.MessageBoxFont!, System.Drawing.FontStyle.Bold),
            Padding = new Padding(0, 0, 0, 12)
        };

        var context = new Label
        {
            Text = $"Capability: browser.navigate\r\nCaller-asserted agent: {request.AgentId}\r\nCaller-asserted run: {request.RunId}\r\nCaller-asserted invocation: {request.InvocationId}\r\nCaller-asserted session: {request.SessionId}\r\nSession generation: {request.SessionGeneration}\r\n\r\nWarning: this local IPC prototype does not authenticate the calling process or these identity fields.",
            AutoSize = true,
            MaximumSize = new System.Drawing.Size(620, 0),
            Padding = new Padding(0, 0, 0, 12)
        };

        var targetLabel = new Label
        {
            Text = $"Destination host (ASCII): {request.Uri.IdnHost}",
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 6)
        };

        var target = new TextBox
        {
            Text = request.RawUrl,
            Multiline = true,
            ReadOnly = true,
            ScrollBars = ScrollBars.Vertical,
            Dock = DockStyle.Fill,
            WordWrap = true,
            Font = new System.Drawing.Font(System.Drawing.FontFamily.GenericMonospace, 9)
        };

        var allowlistLabel = new Label
        {
            Text = "Approved domain allowlist:",
            AutoSize = true,
            Padding = new Padding(0, 8, 0, 4)
        };

        var allowlist = new TextBox
        {
            Text = string.Join(Environment.NewLine, request.AllowedDomains),
            Multiline = true,
            ReadOnly = true,
            ScrollBars = ScrollBars.Vertical,
            Dock = DockStyle.Fill,
            WordWrap = true,
            Font = new System.Drawing.Font(System.Drawing.FontFamily.GenericMonospace, 9)
        };

        var warning = new Label
        {
            Text = "This approval covers this exact URL and one navigation only. It does not approve clicks, form submission, or other browser actions.",
            AutoSize = true,
            MaximumSize = new System.Drawing.Size(620, 0),
            Padding = new Padding(0, 12, 0, 12)
        };

        var buttons = new FlowLayoutPanel
        {
            Dock = DockStyle.Fill,
            FlowDirection = FlowDirection.RightToLeft,
            AutoSize = true
        };

        var reject = new Button { Text = "Reject", DialogResult = DialogResult.Cancel, Width = 110 };
        var approve = new Button { Text = "Approve this navigation", DialogResult = DialogResult.OK, Width = 190 };
        buttons.Controls.Add(reject);
        buttons.Controls.Add(approve);

        layout.Controls.Add(heading, 0, 0);
        layout.Controls.Add(context, 0, 1);
        layout.Controls.Add(targetLabel, 0, 2);
        layout.Controls.Add(target, 0, 3);
        layout.Controls.Add(allowlistLabel, 0, 4);
        layout.Controls.Add(allowlist, 0, 5);
        layout.Controls.Add(warning, 0, 6);
        layout.Controls.Add(buttons, 0, 7);
        form.Controls.Add(layout);
        form.AcceptButton = approve;
        form.CancelButton = reject;
        form.Shown += (_, _) => approve.Focus();
        return form;
    }
}
