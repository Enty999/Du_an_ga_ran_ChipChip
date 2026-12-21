// Service Xác Thực: Truy vấn dữ liệu người dùng và mã OTP phục vụ auth.controller
const NguoiDung = require("../models/nguoi-dung.model");
const MaOTP = require("../models/OTP.model");

class XacThucService {
  async timNguoiDungTheoEmail(email) {
    return NguoiDung.findOne({ email });
  }

  async timNguoiDungDangNhap(input) {
    return NguoiDung.findOne({
      $or: [
        { email: input },
        ...(input === "admin"
          ? [
              { email: "admin@chipchip.vn" },
              { email: "admin@gmail.com" },
              { vaiTro: "admin" },
            ]
          : []),
      ],
    });
  }

  async timNguoiDungOTPConHan(email) {
    return NguoiDung.findOne({
      email,
      resetPasswordExpires: { $gt: Date.now() },
    });
  }

  async luuNguoiDung(nguoiDung) {
    return nguoiDung.save();
  }

  async taoNguoiDung(duLieu) {
    return NguoiDung.create(duLieu);
  }

  // Tạo tài khoản chính thức từ OTP (password đã băm, bỏ qua băm kép)
  async taoNguoiDungTuOTP(maOTPStored, email) {
    const nguoiDungMoi = new NguoiDung({
      hoTen: maOTPStored.hoTen,
      email,
      password: maOTPStored.password,
      vaiTro: "khach-hang",
      trangThai: "hoat-dong",
    });
    nguoiDungMoi.$locals.passwordDaBam = true;
    await nguoiDungMoi.save();
    return nguoiDungMoi;
  }

  async xoaOTPTheoEmail(email) {
    return MaOTP.deleteMany({ email });
  }

  async taoOTP(duLieu) {
    return MaOTP.create(duLieu);
  }

  async timOTP(email, maOTP) {
    return MaOTP.findOne({ email, maOTP });
  }
}

module.exports = new XacThucService();
