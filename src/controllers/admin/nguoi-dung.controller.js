/**
 * ============================================================================
 * CONTROLLER ADMIN (SSR): QUẢN LÝ NGƯỜI DÙNG & PHÂN QUYỀN - CHIPCHIP
 * ============================================================================
 * Chức năng chính:
 *   - `index`            : Hiển thị danh sách tài khoản, bộ lọc vai trò/trạng thái & modal
 *   - `renderChinhSua`   : Hiển thị trang chỉnh sửa quyền & đặt lại mật khẩu
 *   - `xuLiThemMoi`      : Tạo tài khoản mới (tự băm mật khẩu bcrypt)
 *   - `xuLiChinhSua`     : Cập nhật thông tin/vai trò (chặn tự khóa hoặc tự hạ quyền chính mình)
 *   - `xuLiDoiTrangThai` : Khóa hoặc Mở khóa nhanh tài khoản
 *   - `xuLiXoa`          : Xóa tài khoản (chặn xóa tài khoản Admin & chính mình)
 */
const nguoiDungService = require("../../services/nguoi-dung.service");
const { dinhDangNgay, dinhDangTien } = require("../../utils/dinh-dang.util");

/**
 * [GET] /admin/nguoi-dung
 * Danh sách người dùng
 */
const index = async (req, res) => {
  try {
    const { tuKhoa, vaiTro, trangThai, mucMuaHang, sapXepTheo, trang } = req.query;

    const ketQua = await nguoiDungService.layDanhSach({
      tuKhoa,
      vaiTro,
      trangThai,
      mucMuaHang,
      sapXepTheo,
      trang: trang || 1,
      gioiHan: Number(req.query.gioiHan) || 100,
    });

    res.render("admin/pages/nguoi-dung/index", {
      title: "Quản lý người dùng - ChipChip Admin",
      activeMenu: "nguoi-dung",
      nguoiDungList: ketQua.danhSach,
      tongSo: ketQua.tongSo,
      tongSoTrang: ketQua.tongSoTrang,
      trangHienTai: ketQua.trangHienTai,
      thongKeNhanh: ketQua.thongKeNhanh,
      boLoc: {
        tuKhoa: tuKhoa || "",
        vaiTro: vaiTro || "tat-ca",
        trangThai: trangThai || "tat-ca",
        mucMuaHang: mucMuaHang || "tat-ca",
        sapXepTheo: sapXepTheo || "moi-nhat",
      },
      dinhDangNgay,
      dinhDangTien,
      thongBao: req.query.thongBao || null,
      loi: req.query.loi || null,
    });
  } catch (error) {
    console.error("Lỗi danh sách người dùng:", error);
    res.redirect("/admin?loi=" + encodeURIComponent(error.message));
  }
};

/**
 * [GET] /admin/nguoi-dung/chinh-sua/:id
 * Giao diện xem và chỉnh sửa người dùng
 */
const renderChinhSua = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await nguoiDungService.layTheoId(id);

    if (!user) {
      return res.redirect("/admin/nguoi-dung?loi=" + encodeURIComponent("Không tìm thấy người dùng!"));
    }

    res.render("admin/pages/nguoi-dung/chinh-sua", {
      title: `Chỉnh sửa: ${user.hoTen} - ChipChip Admin`,
      activeMenu: "nguoi-dung",
      user,
      dinhDangNgay,
      loi: req.query.loi || null,
    });
  } catch (error) {
    console.error("Lỗi giao diện sửa người dùng:", error);
    res.redirect("/admin/nguoi-dung?loi=" + encodeURIComponent(error.message));
  }
};

/**
 * [POST] /admin/nguoi-dung/chinh-sua/:id
 * Cập nhật thông tin & phân quyền người dùng
 */
const xuLiChinhSua = async (req, res) => {
  try {
    const { id } = req.params;
    const nguoiThaoTac = res.locals.nguoiDung || null;
    await nguoiDungService.capNhat(id, req.body, nguoiThaoTac);
    res.redirect("/admin/nguoi-dung?thongBao=" + encodeURIComponent("Cập nhật thông tin tài khoản thành công!"));
  } catch (error) {
    console.error("Lỗi cập nhật người dùng:", error);
    res.redirect(`/admin/nguoi-dung/chinh-sua/${req.params.id}?loi=` + encodeURIComponent(error.message));
  }
};

/**
 * [POST] /admin/nguoi-dung/doi-trang-thai/:id
 * Khóa hoặc Mở khóa tài khoản nhanh
 */
const xuLiDoiTrangThai = async (req, res) => {
  try {
    const { id } = req.params;
    const { trangThai } = req.body;
    const nguoiThaoTac = res.locals.nguoiDung || null;
    const u = await nguoiDungService.doiTrangThai(id, trangThai, nguoiThaoTac);
    if (req.xhr || req.headers.accept?.includes("application/json") || req.body.isAjax) {
      return res.json({ success: true, message: "Đã thay đổi trạng thái tài khoản!", data: u });
    }
    res.redirect("/admin/nguoi-dung?thongBao=" + encodeURIComponent("Đã thay đổi trạng thái tài khoản!"));
  } catch (error) {
    console.error("Lỗi thay đổi trạng thái tài khoản:", error);
    if (req.xhr || req.headers.accept?.includes("application/json") || req.body.isAjax) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.redirect("/admin/nguoi-dung?loi=" + encodeURIComponent(error.message));
  }
};

/**
 * [POST] /admin/nguoi-dung/them-moi
 * Tạo mới tài khoản người dùng
 */
const xuLiThemMoi = async (req, res) => {
  try {
    const nguoiThaoTac = res.locals.nguoiDung || null;
    await nguoiDungService.taoMoi(req.body, nguoiThaoTac);
    res.redirect("/admin/nguoi-dung?thongBao=" + encodeURIComponent("Tạo tài khoản người dùng mới thành công!"));
  } catch (error) {
    console.error("Lỗi thêm người dùng:", error);
    res.redirect("/admin/nguoi-dung?loi=" + encodeURIComponent(error.message));
  }
};

/**
 * [POST] /admin/nguoi-dung/xoa/:id
 * Xóa tài khoản người dùng
 */
const xuLiXoa = async (req, res) => {
  try {
    const { id } = req.params;
    const nguoiThaoTac = res.locals.nguoiDung || null;
    await nguoiDungService.xoa(id, nguoiThaoTac);
    res.redirect("/admin/nguoi-dung?thongBao=" + encodeURIComponent("Đã xóa tài khoản người dùng!"));
  } catch (error) {
    console.error("Lỗi xóa người dùng:", error);
    res.redirect("/admin/nguoi-dung?loi=" + encodeURIComponent(error.message));
  }
};

module.exports = {
  index,
  renderChinhSua,
  xuLiThemMoi,
  xuLiChinhSua,
  xuLiXoa,
  xuLiDoiTrangThai,
};
