/**
 * Transactional email. Resend when RESEND_API_KEY is set, otherwise the lead is
 * still stored and the caller gets a clear reason instead of a silent no-op.
 */
export interface EmailResult {
  sent: boolean;
  reason?: string;
}

export async function sendReportEmail(input: {
  to: string;
  reportUrl: string;
  monthlySavings: number;
}): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, reason: "email-not-configured" };
  }
  const from = process.env.RESEND_FROM ?? "TokenTrim <onboarding@resend.dev>";
  const savings = Math.round(input.monthlySavings).toLocaleString("en-US");
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: `Your LLM cost report: $${savings}/month on the table`,
        html: `<div style="font-family:system-ui,sans-serif;line-height:1.5">
          <h1 style="font-size:20px">Your TokenTrim report is saved</h1>
          <p>We found about <strong>$${savings}/month</strong> of savings in the workload you described.</p>
          <p><a href="${input.reportUrl}">Open your report</a></p>
          <p style="color:#666;font-size:12px">Prices come from official provider pages, checked 17 December 2026.
          You are getting this because you asked for the report at ${input.reportUrl}.</p>
        </div>`,
      }),
    });
    if (!response.ok) {
      return { sent: false, reason: `resend-http-${response.status}` };
    }
    return { sent: true };
  } catch {
    return { sent: false, reason: "resend-network-error" };
  }
}
