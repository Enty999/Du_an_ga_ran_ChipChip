// Controller Sản Phẩm (Phía Khách Hàng): Xử lý hiển thị thực đơn, chi tiết món & API tồn kho giỏ hàng
const SanPham = require("../models/san-pham.model");
const DanhMuc = require("../models/danh-muc.model");
const sanPhamService = require("../services/san-pham.service");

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

      // 1. Chỉ lấy các danh mục ĐANG HIỂN THỊ (đồng bộ 100% với Admin)
      const danhMucs = await DanhMuc.find({ trangThai: "hien-thi" }).sort({ thuTu: 1 }).lean();
      const dsIdDanhMucHienThi = danhMucs.map((d) => d._id);

      // 2. Xác định bộ lọc danh mục
      let maDanhMucLoc = dsIdDanhMucHienThi;
      if (danhMucSlug && danhMucSlug !== "all") {
        const dmObj = danhMucs.find((d) => d.slug === danhMucSlug);
        maDanhMucLoc = dmObj ? dmObj._id : [];
      }

      // 3. Truy vấn danh sách món qua Service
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

      if (rawIds.length === 0) {
        return res.json({ thanhCong: true, tonKho: {} });
      }

      const dsSanPham = await SanPham.find({ _id: { $in: rawIds } })
        .select("_id soLuongTon trangThai")
        .lean();

      const tonKho = {};
      dsSanPham.forEach((sp) => {
        tonKho[String(sp._id)] = sp.trangThai === "dang-ban" ? Number(sp.soLuongTon) || 0 : 0;
      });

      return res.json({ thanhCong: true, tonKho });
    } catch (error) {
      return res.status(500).json({ thanhCong: false, thongBao: error.message });
    }
  }

  /**
   * [GET] /san-pham/:slug
   * Hiển thị chi tiết món ăn + 3 món gợi ý ngẫu nhiên (đồng bộ danh mục hiển thị)
   */
  async renderChiTiet(req, res, next) {
    try {
      const { slug } = req.params;

      const sanPham = await SanPham.findOne({ slug, trangThai: "dang-ban" }).populate("maDanhMuc");

      if (!sanPham || (sanPham.maDanhMuc && sanPham.maDanhMuc.trangThai === "an")) {
        return next();
      }

      const danhMucsHienThi = await DanhMuc.find({ trangThai: "hien-thi" }).select("_id").lean();
      const dsIdDanhMucHienThi = danhMucsHienThi.map((d) => d._id);

      const monGoiY = await SanPham.aggregate([
        {
          $match: {
            _id: { $ne: sanPham._id },
            trangThai: "dang-ban",
            maDanhMuc: { $in: dsIdDanhMucHienThi },
          },
        },
        { $sample: { size: 3 } },
      ]);

      return res.render("pages/san-pham/chi-tiet", {
        title: `${sanPham.tenSanPham} - Gà Rán ChipChip`,
        sanPham,
        monGoiY,
      });
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = new SanPhamController();
