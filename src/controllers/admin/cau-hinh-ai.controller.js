/**
 * ============================================================================
 * CONTROLLER ADMIN (SSR): TRUNG TÂM CẤU HÌNH & MODEL AI (`/admin/cau-hinh-ai`)
 * ============================================================================
 * Tải cấu hình Model AI đang hoạt động (Model chính, Model dự phòng, Model tạo ảnh 1:1)
 * từ `troLyAiService` (MongoDB + RAM) để render lên giao diện quản trị & benchmark tốc độ.
 */
const troLyAiService = require("../../services/tro-ly-ai.service");
const { dinhDangNgay } = require("../../utils/dinh-dang.util");

const index = async (req, res) => {
  try {
    const cauHinhAi = await troLyAiService.taiCauHinhAiTuDb();

    res.render("admin/pages/cau-hinh-ai/index", {
      title: "Cấu hình Model AI - ChipChip Admin",
      activeMenu: "cau-hinh-ai",
      cauHinhAi,
      dinhDangNgay,
      thongBao: req.query.thongBao || null,
      loi: req.query.loi || null,
    });
  } catch (error) {
    console.error("Lỗi tải trang cấu hình AI:", error);
    res.status(500).render("admin/pages/cau-hinh-ai/index", {
      title: "Cấu hình Model AI - ChipChip Admin",
      activeMenu: "cau-hinh-ai",
      cauHinhAi: {
        proxyModel: "ag/gemini-3-flash",
        proxyBackupModel: "ag/gemini-4-hydrogen-low",
        imageModel: "ag/gemini-3.1-flash-image",
        proxyEndpoint: "",
        apiKeyAn: "",
        nguoiCapNhat: "Mặc định",
        updatedAt: null,
      },
      dinhDangNgay,
      thongBao: null,
      loi: "Không thể tải cấu hình AI: " + error.message,
    });
  }
};

module.exports = {
  index,
};
