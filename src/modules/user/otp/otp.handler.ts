import { otpTemplate } from "../../../templates/otpTemplate";
import { sendEmail } from "../../../utils/sendEmail";

export const handleOtp = async (email: string, otp: string) => {
  console.log("OTP Handler Called:", email, otp);
  await sendEmail({
    to: email,
    subject: "Verify Your DevSync Account",
    html: otpTemplate(otp),
  });
};