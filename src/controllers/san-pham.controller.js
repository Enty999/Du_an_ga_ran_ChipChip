// Controller Sản Phẩm (Phía Khách Hàng): Thin Controller gọi Service xử lý thực đơn, chi tiết món & tồn kho
const sanPhamService = require("../services/san-pham.service");
const danhMucService = require("../services/danh-muc.service");

class SanPhamController {
  /**
   * [GET] /thuc-don hoặc /san-pham
   * Hiển thị danh sách món có phân trang, tìm kiếm, lọc danh mục & sắp xếp
   */
  async renderThucDon(req, res, next) {
    try {
      const page = parseInt(req.query.page, 10) || 1;
      const limit = 6;
      const danhMucSlug = req.query.danhMuc || "all";
      const tuKhoa = (req.query.q || "").trim();
      const sapXepKey = req.query.sapXep || "mac-dinh";

      const bangSapXep = {
        "mac-dinh": { _id: 1 },
        "ban-chay": { daBan: -1, createdAt: -1 },
        "gia-tang": "gia-tang",
        "gia-giam": "gia-giam",
      };
      const sapXep = bangSapXep[sapXepKey] || bangSapXep["mac-dinh"];

      const danhMucs = await danhMucService.layTatCa({ trangThai: "hien-thi" });
      const dsIdDanhMucHienThi = danhMucs.map((d) => d._id);

      let maDanhMucLoc = dsIdDanhMucHienThi;
      if (danhMucSlug && danhMucSlug !== "all") {
        const dmObj = danhMucs.find((d) => d.slug === danhMucSlug);
        maDanhMucLoc = dmObj ? dmObj._id : [];
      }

      const ketQua = await sanPhamService.layDanhSach({
        trangThai: "dang-ban",
        maDanhMuc: maDanhMucLoc,
        tuKhoa,
        trang: page,
        gioiHan: limit,
        sapXep,
      });

      if (req.query.ajax === "1") {
        return res.json({
          success: true,
          sanPhams: ketQua.danhSach,
          sapXepHienTai: sapXepKey,
          phanTrang: {
            trangHienTai: ketQua.trangHienTai,
            tongSoTrang: ketQua.tongSoTrang,
            tongSoMon: ketQua.tongSo,
          },
        });
      }

      return res.render("pages/san-pham/thuc-don", {
        title: "Thực đơn - Gà Rán ChipChip",
        sanPhams: ketQua.danhSach,
        danhMucs,
        danhMucHienTai: danhMucSlug,
        tuKhoaHienTai: tuKhoa,
        sapXepHienTai: sapXepKey,
        phanTrang: {
          trangHienTai: ketQua.trangHienTai,
          tongSoTrang: ketQua.tongSoTrang,
          tongSoMon: ketQua.tongSo,
        },
      });
    } catch (error) {
      return next(error);
    }
  }

  /**
   * [GET] /san-pham/api/ton-kho?ids=id1,id2
   * Trả về số lượng tồn kho mới nhất để đồng bộ giỏ hàng Client
   */
  async layTonKhoApi(req, res) {
    try {
      const rawIds = String(req.query.ids || "")
        .split(",")
        .map((id) => id.trim())
        .filter((id) => /^[a-fA-F0-9]{24}$/.test(id));

      const tonKho = await sanPhamService.layTonKhoTheoIds(rawIds);
      return res.json({ thanhCong: true, tonKho });
    } catch (error) {
      return res.status(500).json({ thanhCong: false, thongBao: error.message });
    }
  }

  /**
   * [GET] /san-pham/:slug
   * Hiển thị chi tiết món ăn + 3 món gợi ý ngẫu nhiên
   */
  async renderChiTiet(req, res, next) {
    try {
      const danhMucsHienThi = await danhMucService.layTatCa({ trangThai: "hien-thi" });
      const dsIdDanhMucHienThi = danhMucsHienThi.map((d) => d._id);

      const ketQua = await sanPhamService.layChiTietTheoSlug(req.params.slug, dsIdDanhMucHienThi);
      if (!ketQua) {
        return next();
      }

      return res.render("pages/san-pham/chi-tiet", {
        title: `${ketQua.sanPham.tenSanPham} - Gà Rán ChipChip`,
        sanPham: ketQua.sanPham,
        monGoiY: ketQua.monGoiY,
      });
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = new SanPhamController();
