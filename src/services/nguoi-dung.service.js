// Service Người Dùng: Xử lý quản lý tài khoản và phân quyền khách hàng / admin
const mongoose = require("mongoose");
const NguoiDung = require("../models/nguoi-dung.model");
const DonHang = require("../models/don-hang.model");
const bcrypt = require("bcryptjs");

class NguoiDungService {
  /**
   * Chuẩn hóa thông tin người đang thực hiện thao tác (hỗ trợ cả string ID lẫn object user)
   * Nếu chỉ truyền ObjectId, tự động tra cứu vaiTro thật từ DB để chống vượt quyền.
   */
  async chuanHoaNguoiThaoTac(nguoiThaoTac = null) {
    if (!nguoiThaoTac) return { id: null, vaiTro: null };
    if (typeof nguoiThaoTac === "object") {
      const id = nguoiThaoTac._id || nguoiThaoTac.id ? String(nguoiThaoTac._id || nguoiThaoTac.id) : null;
      let vaiTro = nguoiThaoTac.vaiTro || null;
      if (!vaiTro && id && mongoose.Types.ObjectId.isValid(id)) {
        const u = await NguoiDung.findById(id).select("vaiTro").lean();
        vaiTro = u?.vaiTro || null;
      }
      return { id, vaiTro };
    }
    const id = String(nguoiThaoTac);
    let vaiTro = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      const u = await NguoiDung.findById(id).select("vaiTro").lean();
      vaiTro = u?.vaiTro || null;
    }
    return { id, vaiTro };
  }
  /**
   * Tổng hợp thống kê số đơn hàng & tổng chi tiêu theo từng tài khoản người dùng
   */
  async layThongKeDonHangTheoNguoiDung() {
    const ketQua = await DonHang.aggregate([
      { $match: { maNguoiDung: { $ne: null } } },
      {
        $group: {
          _id: "$maNguoiDung",
          soDonHang: {
            $sum: { $cond: [{ $ne: ["$trangThaiDonHang", "da-huy"] }, 1, 0] },
          },
          soDonHoanThanh: {
            $sum: { $cond: [{ $eq: ["$trangThaiDonHang", "da-giao"] }, 1, 0] },
          },
          soDonDaHuy: {
            $sum: { $cond: [{ $eq: ["$trangThaiDonHang", "da-huy"] }, 1, 0] },
          },
          tongChiTieu: {
            $sum: {
              $cond: [
                { $ne: ["$trangThaiDonHang", "da-huy"] },
                { $ifNull: ["$tongThanhToan", 0] },
                0,
              ],
            },
          },
          ngayMuaGanNhat: { $max: "$createdAt" },
        },
      },
    ]);

    const banDo = new Map();
    for (const muc of ketQua) {
      if (!muc._id) continue;
      banDo.set(String(muc._id), {
        soDonHang: Number(muc.soDonHang) || 0,
        soDonHoanThanh: Number(muc.soDonHoanThanh) || 0,
        soDonDaHuy: Number(muc.soDonDaHuy) || 0,
        tongChiTieu: Number(muc.tongChiTieu) || 0,
        ngayMuaGanNhat: muc.ngayMuaGanNhat || null,
      });
    }
    return banDo;
  }

  /**
   * Lấy danh sách người dùng với bộ lọc, thống kê đơn hàng đã mua, sắp xếp & phân trang
   */
  async layDanhSach({
    tuKhoa = "",
    vaiTro = "",
    trangThai = "",
    mucMuaHang = "",
    sapXepTheo = "",
    trang = 1,
    gioiHan = 10,
    sapXep = { createdAt: -1 },
  } = {}) {
    const dieuKien = {};

    if (tuKhoa && tuKhoa.trim() !== "") {
      const reg = new RegExp(tuKhoa.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      dieuKien.$or = [
        { hoTen: reg },
        { email: reg },
        { SDT: reg },
        { diaChi: reg },
        { "soDiaChi.soDienThoai": reg },
        { "soDiaChi.diaChiDayDu": reg },
      ];
    }

    if (vaiTro && vaiTro !== "tat-ca") {
      dieuKien.vaiTro = vaiTro;
    }

    if (trangThai && trangThai !== "tat-ca") {
      dieuKien.trangThai = trangThai;
    }

    const [soKhachHang, soNhanVien, soAdmin, soBiKhoa, banDoDonHang] = await Promise.all([
      NguoiDung.countDocuments({ vaiTro: "khach-hang" }),
      NguoiDung.countDocuments({ vaiTro: "nhan-vien" }),
      NguoiDung.countDocuments({ vaiTro: "admin" }),
      NguoiDung.countDocuments({ trangThai: "khoa" }),
      this.layThongKeDonHangTheoNguoiDung(),
    ]);

    let soDaMuaHang = 0;
    for (const tk of banDoDonHang.values()) {
      if (tk.soDonHang > 0) soDaMuaHang += 1;
    }

    const ganThongKeDon = (u) => {
      const tk = banDoDonHang.get(String(u._id)) || {
        soDonHang: 0,
        soDonHoanThanh: 0,
        soDonDaHuy: 0,
        tongChiTieu: 0,
        ngayMuaGanNhat: null,
      };
      return {
        ...u,
        soDonHang: tk.soDonHang,
        soDonHoanThanh: tk.soDonHoanThanh,
        soDonDaHuy: tk.soDonDaHuy,
        tongChiTieu: tk.tongChiTieu,
        ngayMuaGanNhat: tk.ngayMuaGanNhat,
      };
    };

    const coLocHoacSapXepTheoDon =
      (mucMuaHang && mucMuaHang !== "tat-ca") ||
      ["mua-nhieu-nhat", "mua-it-nhat", "chi-tieu-cao-nhat", "ten-az"].includes(sapXepTheo);

    let danhSach = [];
    let tongSo = 0;
    let tongSoTrang = 1;
    let trangHienTai = 1;

    if (coLocHoacSapXepTheoDon) {
      const tatCaPhuHop = await NguoiDung.find(dieuKien)
        .select("-password")
        .sort(sapXep)
        .lean();

      let daGan = tatCaPhuHop.map(ganThongKeDon);

      if (mucMuaHang === "da-mua") {
        daGan = daGan.filter((u) => u.soDonHang >= 1);
      } else if (mucMuaHang === "than-thiet") {
        daGan = daGan.filter((u) => u.soDonHang >= 3);
      } else if (mucMuaHang === "chua-mua") {
        daGan = daGan.filter((u) => u.soDonHang === 0);
      }

      if (sapXepTheo === "mua-nhieu-nhat") {
        daGan.sort((a, b) => b.soDonHang - a.soDonHang || b.tongChiTieu - a.tongChiTieu);
      } else if (sapXepTheo === "mua-it-nhat") {
        daGan.sort((a, b) => a.soDonHang - b.soDonHang || a.tongChiTieu - b.tongChiTieu);
      } else if (sapXepTheo === "chi-tieu-cao-nhat") {
        daGan.sort((a, b) => b.tongChiTieu - a.tongChiTieu || b.soDonHang - a.soDonHang);
      } else if (sapXepTheo === "ten-az") {
        daGan.sort((a, b) => (a.hoTen || "").localeCompare(b.hoTen || "", "vi"));
      }

      tongSo = daGan.length;
      tongSoTrang = Math.ceil(tongSo / gioiHan) || 1;
      trangHienTai = Math.max(1, Math.min(Number(trang), tongSoTrang));
      const boQua = (trangHienTai - 1) * gioiHan;
      danhSach = daGan.slice(boQua, boQua + gioiHan);
    } else {
      tongSo = await NguoiDung.countDocuments(dieuKien);
      tongSoTrang = Math.ceil(tongSo / gioiHan) || 1;
      trangHienTai = Math.max(1, Math.min(Number(trang), tongSoTrang));
      const boQua = (trangHienTai - 1) * gioiHan;

      const banGhi = await NguoiDung.find(dieuKien)
        .select("-password")
        .sort(sapXep)
        .skip(boQua)
        .limit(gioiHan)
        .lean();

      danhSach = banGhi.map(ganThongKeDon);
    }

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
        daMuaHang: soDaMuaHang,
      },
    };
  }

  /**
   * Lấy chi tiết người dùng theo ID
   */
  async timTheoEmail(email) {
    return NguoiDung.findOne({ email: String(email).toLowerCase().trim() });
  }

  async layTheoId(id) {
    return await NguoiDung.findById(id).select("-password").lean();
  }

  /**
   * Cập nhật thông tin người dùng (Chặn tự khóa/hạ quyền chính mình & chặn nhân viên thao tác trên tài khoản Admin)
   */
  async capNhat(id, duLieu, nguoiThaoTac = null) {
    const { hoTen, SDT, diaChi, ghiChuGiaoHang, vaiTro, trangThai, matKhauMoi, password, anhDaiDien } = duLieu;
    const { id: idNguoiThaoTac, vaiTro: vaiTroThaoTac } = await this.chuanHoaNguoiThaoTac(nguoiThaoTac);

    if (idNguoiThaoTac && String(id) === String(idNguoiThaoTac)) {
      if (trangThai === "khoa") {
        throw new Error("Bạn không thể tự khóa tài khoản đang đăng nhập của chính mình!");
      }
      if (vaiTro && vaiTroThaoTac === "admin" && vaiTro !== "admin") {
        throw new Error("Bạn không thể tự hạ quyền Quản trị viên của chính mình!");
      }
    }

    const nguoiDungHienTai = await NguoiDung.findById(id);
    if (!nguoiDungHienTai) return null;

    // Bảo vệ phân quyền: tài khoản không phải Admin (như nhan-vien) không được sửa tài khoản Admin hoặc nâng quyền lên Admin
    if (vaiTroThaoTac && vaiTroThaoTac !== "admin") {
      if (nguoiDungHienTai.vaiTro === "admin") {
        throw new Error("Chỉ Quản trị viên cấp cao (Admin) mới được chỉnh sửa tài khoản Admin!");
      }
      if (vaiTro === "admin") {
        throw new Error("Chỉ Quản trị viên cấp cao (Admin) mới có quyền nâng vai trò lên Admin!");
      }
    }

    if (hoTen) nguoiDungHienTai.hoTen = hoTen.trim();
    if (SDT !== undefined) nguoiDungHienTai.SDT = SDT.trim();
    if (diaChi !== undefined) nguoiDungHienTai.diaChi = diaChi.trim();
    if (ghiChuGiaoHang !== undefined) nguoiDungHienTai.ghiChuGiaoHang = ghiChuGiaoHang.trim();
    if (vaiTro) nguoiDungHienTai.vaiTro = vaiTro;
    if (trangThai) nguoiDungHienTai.trangThai = trangThai;
    if (anhDaiDien !== undefined) nguoiDungHienTai.anhDaiDien = anhDaiDien.trim();

    // Đồng bộ 2 chiều giữa diaChi/SDT gốc và Sổ địa chỉ (soDiaChi) để Admin & Client luôn khớp 100%
    if (diaChi !== undefined || SDT !== undefined || hoTen) {
      if (!Array.isArray(nguoiDungHienTai.soDiaChi)) nguoiDungHienTai.soDiaChi = [];
      const dcSach = nguoiDungHienTai.diaChi || "";
      if (dcSach && nguoiDungHienTai.soDiaChi.length === 0) {
        nguoiDungHienTai.soDiaChi.push({
          hoTen: nguoiDungHienTai.hoTen,
          soDienThoai: nguoiDungHienTai.SDT || "",
          diaChiChiTiet: dcSach,
          diaChiDayDu: dcSach,
          macDinh: true,
        });
      } else if (nguoiDungHienTai.soDiaChi.length > 0) {
        const dcMacDinh = nguoiDungHienTai.soDiaChi.find((d) => d.macDinh) || nguoiDungHienTai.soDiaChi[0];
        if (dcMacDinh) {
          if (diaChi !== undefined && dcSach) dcMacDinh.diaChiDayDu = dcSach;
          if (SDT !== undefined && nguoiDungHienTai.SDT) dcMacDinh.soDienThoai = nguoiDungHienTai.SDT;
          if (hoTen) dcMacDinh.hoTen = nguoiDungHienTai.hoTen;
        }
      }
    }

    const passMoi = matKhauMoi || password;
    if (passMoi && typeof passMoi === "string" && passMoi.trim() !== "") {
      nguoiDungHienTai.password = passMoi.trim(); // Mongoose pre-save tự động băm bcrypt
    }

    await nguoiDungHienTai.save();
    const ketQua = nguoiDungHienTai.toObject();
    delete ketQua.password;
    return ketQua;
  }

  /**
   * Đổi vai trò tài khoản (khach-hang, nhan-vien, admin) — có kiểm tra phân quyền người thao tác
   */
  async doiVaiTro(id, vaiTroMoi, nguoiThaoTac = null) {
    const { id: idNguoiThaoTac, vaiTro: vaiTroThaoTac } = await this.chuanHoaNguoiThaoTac(nguoiThaoTac);
    if (idNguoiThaoTac && String(id) === String(idNguoiThaoTac) && vaiTroThaoTac === "admin" && vaiTroMoi !== "admin") {
      throw new Error("Bạn không thể tự hạ quyền Quản trị viên của chính mình!");
    }

    const taiKhoan = await NguoiDung.findById(id);
    if (!taiKhoan) return null;

    if (vaiTroThaoTac && vaiTroThaoTac !== "admin") {
      if (taiKhoan.vaiTro === "admin" || vaiTroMoi === "admin") {
        throw new Error("Chỉ Quản trị viên cấp cao (Admin) mới có quyền thay đổi vai trò Admin!");
      }
    }

    return await NguoiDung.findByIdAndUpdate(
      id,
      { vaiTro: vaiTroMoi },
      { returnDocument: "after" }
    ).select("-password");
  }

  /**
   * Khóa hoặc mở khóa tài khoản (Chặn tự khóa chính mình & chặn nhân viên khóa/mở tài khoản Admin)
   */
  async doiTrangThai(id, trangThaiMoi, nguoiThaoTac = null) {
    const { id: idNguoiThaoTac, vaiTro: vaiTroThaoTac } = await this.chuanHoaNguoiThaoTac(nguoiThaoTac);
    if (idNguoiThaoTac && String(id) === String(idNguoiThaoTac) && trangThaiMoi === "khoa") {
      throw new Error("Bạn không thể tự khóa tài khoản đang đăng nhập của chính mình!");
    }

    const taiKhoan = await NguoiDung.findById(id);
    if (!taiKhoan) {
      throw new Error("Không tìm thấy tài khoản cần cập nhật trạng thái!");
    }

    if (vaiTroThaoTac && vaiTroThaoTac !== "admin" && taiKhoan.vaiTro === "admin") {
      throw new Error("Chỉ Quản trị viên cấp cao (Admin) mới có quyền khóa hoặc mở khóa tài khoản Admin!");
    }

    return await NguoiDung.findByIdAndUpdate(
      id,
      { trangThai: trangThaiMoi },
      { returnDocument: "after" }
    ).select("-password");
  }

  /**
   * Tạo tài khoản người dùng mới từ trang Admin (Chặn nhân viên tạo tài khoản Admin)
   */
  async taoMoi(duLieu, nguoiThaoTac = null) {
    const { hoTen, email, password, SDT, diaChi, ghiChuGiaoHang, vaiTro, trangThai, anhDaiDien } = duLieu;
    const { vaiTro: vaiTroThaoTac } = await this.chuanHoaNguoiThaoTac(nguoiThaoTac);

    if (vaiTroThaoTac && vaiTroThaoTac !== "admin" && vaiTro === "admin") {
      throw new Error("Chỉ Quản trị viên cấp cao (Admin) mới có quyền tạo tài khoản Quản trị viên (Admin)!");
    }
    const tonTai = await NguoiDung.findOne({ email: email.toLowerCase().trim() });
    if (tonTai) {
      throw new Error("Email đã được sử dụng bởi tài khoản khác!");
    }
    const dcSach = diaChi ? diaChi.trim() : "";
    const sdtSach = SDT ? SDT.trim() : "";
    const tenSach = hoTen.trim();
    const nguoiDungMoi = new NguoiDung({
      hoTen: tenSach,
      email: email.toLowerCase().trim(),
      password: password && password.trim() ? password.trim() : "123456",
      SDT: sdtSach,
      diaChi: dcSach,
      ghiChuGiaoHang: ghiChuGiaoHang ? ghiChuGiaoHang.trim() : "",
      soDiaChi: dcSach
        ? [
            {
              hoTen: tenSach,
              soDienThoai: sdtSach,
              diaChiChiTiet: dcSach,
              diaChiDayDu: dcSach,
              macDinh: true,
            },
          ]
        : [],
      vaiTro: vaiTro || "khach-hang",
      trangThai: trangThai || "hoat-dong",
      anhDaiDien: anhDaiDien ? anhDaiDien.trim() : "",
    });
    return await nguoiDungMoi.save();
  }

  /**
   * Xóa tài khoản người dùng (Bảo vệ tài khoản Admin & tài khoản đang đăng nhập)
   */
  async xoa(id, nguoiThaoTac = null) {
    const { id: idNguoiThaoTac, vaiTro: vaiTroThaoTac } = await this.chuanHoaNguoiThaoTac(nguoiThaoTac);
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

    if (vaiTroThaoTac && vaiTroThaoTac !== "admin" && taiKhoan.vaiTro === "nhan-vien") {
      throw new Error("Chỉ Quản trị viên cấp cao (Admin) mới có quyền xóa tài khoản nhân viên!");
    }

    return await NguoiDung.findByIdAndDelete(id);
  }

  /**
   * Tự động đồng bộ địa chỉ gốc (diaChi, SDT) vào Sổ địa chỉ (soDiaChi) cho các tài khoản cũ/seeder
   */
  async dongBoSoDiaChiNeuThieu(nguoiDung) {
    if (!nguoiDung || !nguoiDung._id) return nguoiDung;
    const coDiaChiCu = Boolean(nguoiDung.diaChi && String(nguoiDung.diaChi).trim());
    const chuaCoSoDiaChi = !Array.isArray(nguoiDung.soDiaChi) || nguoiDung.soDiaChi.length === 0;
    if (!coDiaChiCu || !chuaCoSoDiaChi) return nguoiDung;

    const dcSach = String(nguoiDung.diaChi).trim();
    const mucMacDinh = {
      hoTen: nguoiDung.hoTen || "",
      soDienThoai: nguoiDung.SDT || "",
      diaChiChiTiet: dcSach,
      diaChiDayDu: dcSach,
      macDinh: true,
    };
    const capNhat = await NguoiDung.findByIdAndUpdate(
      nguoiDung._id,
      { $set: { soDiaChi: [mucMacDinh] } },
      { returnDocument: "after" }
    ).select("-password");
    return capNhat || nguoiDung;
  }
}

module.exports = new NguoiDungService();
