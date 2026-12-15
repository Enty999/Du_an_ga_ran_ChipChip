const nodemailer = require("nodemailer");

// Khởi tạo phương tiện gửi thư qua dịch vụ Gmail
const phuongTienGuiMail = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Hàm gửi thư chứa mã xác thực OTP đến email người dùng
const guiEmailXacThucOTP = async (emailNguoiNhan, maOTP) => {
  //Nội dung thư
  const noiDungThu = {
    from: `GaRanChipChip <${process.env.EMAIL_USER}>`,
    to: emailNguoiNhan,
    subject: "Xác thực tài khoản - GaRanChipChip",
    html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #d97706; text-align: center;">GÀ RÁN CHIPCHIP</h2>
        <p>Xin chào bạn,</p>
        <p>Bạn đang đăng ký tài khoản tại hệ thống Gà Rán ChipChip. Mã xác thực (OTP) của bạn là:</p>
        <div style="text-align: center; margin: 25px 0;">
          <span style="display: inline-block; font-size: 28px; font-weight: bold; color: #d97706; background: #fff3e0; padding: 10px 25px; border-radius: 6px; letter-spacing: 5px;">
            ${maOTP}
          </span>
        </div>
        <p style="color: #666; font-size: 14px;">Mã xác thực này có hiệu lực trong vòng <strong>5 phút</strong>. Vui lòng không chia sẻ mã này cho bất kỳ ai.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
        <p style="font-size: 12px; color: #999; text-align: center;">Đây là email tự động, vui lòng không phản hồi thư này.</p>
      </div>
        `,
  };
  // Ưu tiên 1: Google Apps Script HTTPS Webhook (miễn phí, chạy mượt trên Render Free, không bị chặn SMTP/review)
  if (process.env.GAS_EMAIL_WEBHOOK_URL) {
    return await guiQuaGoogleAppsScript(noiDungThu);
  }

  // Ưu tiên 2: Có BREVO_API_KEY (khi deploy) -> Gửi qua API HTTPS, vì Render gói Free chặn cổng SMTP
  if (process.env.BREVO_API_KEY) {
    return await guiQuaBrevo(noiDungThu);
  }

  // Chạy local -> Gửi qua Gmail SMTP như bình thường
  return await phuongTienGuiMail.sendMail(noiDungThu);
};

// Gửi thư qua Google Apps Script Web App (HTTPS cổng 443, không cần domain, gửi tới mọi Gmail)
const guiQuaGoogleAppsScript = async (noiDungThu) => {
  const url = String(process.env.GAS_EMAIL_WEBHOOK_URL || "").trim();
  const phanHoi = await fetch(url, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret: process.env.GAS_EMAIL_SECRET || "",
      to: noiDungThu.to,
      subject: noiDungThu.subject,
      html: noiDungThu.html,
      senderName: "Gà Rán ChipChip",
    }),
    signal: AbortSignal.timeout(15000),
  });

  const text = await phanHoi.text();
  if (!phanHoi.ok) {
    throw new Error(`Gửi email OTP thất bại (GAS ${phanHoi.status}): ${text.slice(0, 200)}`);
  }
  try {
    const data = JSON.parse(text);
    if (data && data.ok === false) {
      throw new Error(`Gửi email OTP thất bại (GAS): ${data.error || "Không rõ lỗi"}`);
    }
    return data;
  } catch (err) {
    if (err.message.startsWith("Gửi email OTP thất bại")) throw err;
    return { ok: true };
  }
};

// Gửi thư qua API của Brevo (cổng 443). Email người gửi (EMAIL_USER) phải được xác minh trên Brevo
const guiQuaBrevo = async (noiDungThu) => {
  const phanHoi = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "GaRanChipChip", email: (process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_USER || "").trim() },
      to: [{ email: noiDungThu.to }],
      subject: noiDungThu.subject,
      htmlContent: noiDungThu.html,
    }),
    signal: AbortSignal.timeout(15000), // Tránh treo request đăng ký quá lâu
  });

  if (!phanHoi.ok) {
    throw new Error(`Gửi email OTP thất bại (Brevo ${phanHoi.status}): ${await phanHoi.text()}`);
  }
  return await phanHoi.json();
};

// Hàm gửi thư chứa mã xác thực OTP đặt lại mật khẩu
const guiEmailQuenMatKhau = async (emailNguoiNhan, maOTP) => {
  const noiDungThu = {
    from: `GaRanChipChip <${process.env.EMAIL_USER}>`,
    to: emailNguoiNhan,
    subject: "Mã xác thực đặt lại mật khẩu - GaRanChipChip",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #d97706; text-align: center;">GÀ RÁN CHIPCHIP</h2>
        <p>Xin chào bạn,</p>
        <p>Hệ thống nhận được yêu cầu đặt lại mật khẩu cho tài khoản ChipChip của bạn. Mã xác thực (OTP) là:</p>
        <div style="text-align: center; margin: 25px 0;">
          <span style="display: inline-block; font-size: 28px; font-weight: bold; color: #d97706; background: #fff3e0; padding: 10px 25px; border-radius: 6px; letter-spacing: 5px;">
            ${maOTP}
          </span>
        </div>
        <p style="color: #666; font-size: 14px;">Mã này có hiệu lực trong vòng <strong>5 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.</p>
        <p style="color: #666; font-size: 14px;">Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
        <p style="font-size: 12px; color: #999; text-align: center;">Đây là email tự động, vui lòng không phản hồi thư này.</p>
      </div>
    `,
  };

  if (process.env.GAS_EMAIL_WEBHOOK_URL) {
    return await guiQuaGoogleAppsScript(noiDungThu);
  }
  if (process.env.BREVO_API_KEY) {
    return await guiQuaBrevo(noiDungThu);
  }
  return await phuongTienGuiMail.sendMail(noiDungThu);
};

module.exports = { guiEmailXacThucOTP,guiEmailQuenMatKhau };
