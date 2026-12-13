import config from "../config/email.config";

const sendMail = async (email: string, subject: string, message: string) => {
  try {
    return await config.sendMail({
      from: `DevSync <${process.env.EMAIL_USER}>`,
      to: email,
      subject,
      html: message,
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      console.error("SendMail Error:", error.message);
      throw error;
    }

    console.error("Unknown Error:", error);
    throw new Error("Unexpected error in sendMail");
  }
};

export default sendMail;
