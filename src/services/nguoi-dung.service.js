// Service Người Dùng: Xử lý quản lý tài khoản và phân quyền khách hàng / admin
const NguoiDung = require("../models/nguoi-dung.model");
const bcrypt = require("bcryptjs");

class NguoiDungService {
  /**
   * Lấy danh sách người dùng với bộ lọc, phân trang và thống kê nhanh theo vai trò
   */
  async layDanhSach({
    tuKhoa = "",
    vaiTro = "",
    trangThai = "",
    trang = 1,
    gioiHan = 10,
    sapXep = { createdAt: -1 },
  } = {}) {
    const dieuKien = {};

    if (tuKhoa && tuKhoa.trim() !== "") {
      const reg = new RegExp(tuKhoa.trim(), "i");
      dieuKien.$or = [{ hoTen: reg }, { email: reg }, { SDT: reg }, { diaChi: reg }];
    }

    if (vaiTro && vaiTro !== "tat-ca") {
      dieuKien.vaiTro = vaiTro;
    }

    if (trangThai && trangThai !== "tat-ca") {
      dieuKien.trangThai = trangThai;
    }

    const [tongSo, soKhachHang, soNhanVien, soAdmin, soBiKhoa] = await Promise.all([
      NguoiDung.countDocuments(dieuKien),
      NguoiDung.countDocuments({ vaiTro: "khach-hang" }),
      NguoiDung.countDocuments({ vaiTro: "nhan-vien" }),
      NguoiDung.countDocuments({ vaiTro: "admin" }),
      NguoiDung.countDocuments({ trangThai: "khoa" }),
    ]);

    const tongSoTrang = Math.ceil(tongSo / gioiHan) || 1;
    const trangHienTai = Math.max(1, Math.min(Number(trang), tongSoTrang));
    const boQua = (trangHienTai - 1) * gioiHan;

    const danhSach = await NguoiDung.find(dieuKien)
      .select("-password")
      .sort(sapXep)
      .skip(boQua)
      .limit(gioiHan)
      .lean();

    return {
      danhSach,
      tongSo,
      tongSoTrang,
      trangHienTai,
      gioiHan,
      thongKeNhanh: {
        khachHang: soKhachHang,
        nhanVien: soNhanVien,
        admin: soAdmin,
        biKhoa: soBiKhoa,
      },
    };
  }

  /**
   * Lấy chi tiết người dùng theo ID
   */
  async layTheoId(id) {
    return await NguoiDung.findById(id).select("-password").lean();
  }

  /**
   * Cập nhật thông tin người dùng (Có bảo vệ không cho tự khóa/hạ quyền chính mình)
   */
  async capNhat(id, duLieu, idNguoiThaoTac = null) {
    const { hoTen, SDT, diaChi, ghiChuGiaoHang, vaiTro, trangThai, matKhauMoi, password, anhDaiDien } = duLieu;

    if (idNguoiThaoTac && String(id) === String(idNguoiThaoTac)) {
      if (trangThai === "khoa") {
        throw new Error("Bạn không thể tự khóa tài khoản đang đăng nhập của chính mình!");
      }
      if (vaiTro && vaiTro !== "admin") {
        throw new Error("Bạn không thể tự hạ quyền Quản trị viên của chính mình!");
      }
    }

    const capNhat = {};
    if (hoTen) capNhat.hoTen = hoTen.trim();
    if (SDT !== undefined) capNhat.SDT = SDT.trim();
    if (diaChi !== undefined) capNhat.diaChi = diaChi.trim();
    if (ghiChuGiaoHang !== undefined) capNhat.ghiChuGiaoHang = ghiChuGiaoHang.trim();
    if (vaiTro) capNhat.vaiTro = vaiTro;
    if (trangThai) capNhat.trangThai = trangThai;
    if (anhDaiDien !== undefined) capNhat.anhDaiDien = anhDaiDien.trim();

    const passMoi = matKhauMoi || password;
    if (passMoi && typeof passMoi === "string" && passMoi.trim() !== "") {
      const salt = await bcrypt.genSalt(10);
      capNhat.password = await bcrypt.hash(passMoi.trim(), salt);
    }

    return await NguoiDung.findByIdAndUpdate(id, capNhat, {
      returnDocument: "after",
      runValidators: true,
    }).select("-password");
  }

  /**
   * Đổi vai trò tài khoản (khach-hang, nhan-vien, admin)
   */
  async doiVaiTro(id, vaiTroMoi) {
    return await NguoiDung.findByIdAndUpdate(
      id,
      { vaiTro: vaiTroMoi },
      { returnDocument: "after" }
    ).select("-password");
  }

  /**
   * Khóa hoặc mở khóa tài khoản (Chặn tự khóa chính mình)
   */
  async doiTrangThai(id, trangThaiMoi, idNguoiThaoTac = null) {
    if (idNguoiThaoTac && String(id) === String(idNguoiThaoTac) && trangThaiMoi === "khoa") {
      throw new Error("Bạn không thể tự khóa tài khoản đang đăng nhập của chính mình!");
    }

    return await NguoiDung.findByIdAndUpdate(
      id,
      { trangThai: trangThaiMoi },
      { returnDocument: "after" }
    ).select("-password");
  }

  /**
   * Tạo tài khoản người dùng mới từ trang Admin
   */
  async taoMoi(duLieu) {
    const { hoTen, email, password, SDT, diaChi, ghiChuGiaoHang, vaiTro, trangThai, anhDaiDien } = duLieu;
    const tonTai = await NguoiDung.findOne({ email: email.toLowerCase().trim() });
    if (tonTai) {
      throw new Error("Email đã được sử dụng bởi tài khoản khác!");
    }
    const nguoiDungMoi = new NguoiDung({
      hoTen: hoTen.trim(),
      email: email.toLowerCase().trim(),
      password: password && password.trim() ? password.trim() : "123456",
      SDT: SDT ? SDT.trim() : "",
      diaChi: diaChi ? diaChi.trim() : "",
      ghiChuGiaoHang: ghiChuGiaoHang ? ghiChuGiaoHang.trim() : "",
      vaiTro: vaiTro || "khach-hang",
      trangThai: trangThai || "hoat-dong",
      anhDaiDien: anhDaiDien ? anhDaiDien.trim() : "",
    });
    return await nguoiDungMoi.save();
  }

  /**
   * Xóa tài khoản người dùng (Bảo vệ tài khoản Admin & tài khoản đang đăng nhập)
   */
  async xoa(id, idNguoiThaoTac = null) {
    if (idNguoiThaoTac && String(id) === String(idNguoiThaoTac)) {
      throw new Error("Không thể xóa tài khoản đang đăng nhập của chính bạn!");
    }

    const taiKhoan = await NguoiDung.findById(id);
    if (!taiKhoan) {
      throw new Error("Không tìm thấy tài khoản cần xóa!");
    }

    if (taiKhoan.vaiTro === "admin") {
      throw new Error("Không thể xóa tài khoản Quản trị viên (Admin)!");
    }

    return await NguoiDung.findByIdAndDelete(id);
  }
}

module.exports = new NguoiDungService();
