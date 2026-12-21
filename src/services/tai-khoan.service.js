// Service Tài Khoản: Truy vấn dữ liệu người dùng phục vụ trang tài khoản của khách hàng
const NguoiDung = require("../models/nguoi-dung.model");

class TaiKhoanService {
  /** Lấy người dùng theo ID (không kèm mật khẩu) dưới dạng mongoose document */
  async layNguoiDungKhongMatKhau(id) {
    return NguoiDung.findById(id).select("-password");
  }

  /** Lấy người dùng theo ID (kèm mật khẩu) dưới dạng mongoose document */
  async layNguoiDungKemMatKhau(id) {
    return NguoiDung.findById(id);
  }

  /** Lưu mongoose document người dùng */
  async luuNguoiDung(nguoiDung) {
    return nguoiDung.save();
  }

  /** Lấy giỏ hàng đã lưu của người dùng */
  async layGioHang(id) {
    const nguoiDung = await NguoiDung.findById(id).select("gioHang").lean();
    return Array.isArray(nguoiDung?.gioHang) ? nguoiDung.gioHang : [];
  }

  /** Lưu giỏ hàng của người dùng */
  async luuGioHang(id, gioHang) {
    return NguoiDung.findByIdAndUpdate(id, { gioHang });
  }
}

module.exports = new TaiKhoanService();
