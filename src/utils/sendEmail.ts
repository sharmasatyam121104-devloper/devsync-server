type SendEmailArgs = {
  to: string;
  subject: string;
  html: string;
  fromName?: string;
};

type SendEmailResponse = {
  success?: boolean;
  error?: string;
  logId?: string;
  messageId?: string;
};

export const sendEmail = async ({ to, subject, html, fromName }: SendEmailArgs) => {
  const res = await fetch(
    process.env.EMAIL_SERVICE_URL || "https://email-send-service-pi.vercel.app/api/send-email",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.EMAIL_SERVICE_SECRET || "",
      },
      body: JSON.stringify({
        to,
        subject,
        html,
        fromName: fromName || process.env.PROJECT_NAME || "DevSync",
        projectName: process.env.PROJECT_NAME || "DevSync",
        sourceBackend: process.env.RENDER_EXTERNAL_URL || process.env.BACKEND_URL || "local",
      }),
    }
  );

  const data = (await res.json()) as SendEmailResponse;
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Failed to send email via centralized service");
  }
  return data;
};

export default sendEmail;
