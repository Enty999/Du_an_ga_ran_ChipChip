// Service Danh Mục: Xử lý toàn bộ nghiệp vụ liên quan đến danh mục món ăn
const DanhMuc = require("../models/danh-muc.model");
const SanPham = require("../models/san-pham.model");
const { taoSlug } = require("../utils/dinh-dang.util");

const escapeRegex = (str = "") => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

class DanhMucService {
  /**
   * Lấy tất cả danh mục kèm số lượng món ăn (Tối ưu bằng 1 câu Aggregate duy nhất, chống N+1 query)
   */
  async layTatCa(dieuKien = {}, sapXep = { thuTu: 1, createdAt: -1 }) {
    const [danhSach, thongKeMon] = await Promise.all([
      DanhMuc.find(dieuKien).sort(sapXep).lean(),
      SanPham.aggregate([
        {
          $group: {
            _id: "$maDanhMuc",
            soLuongMon: { $sum: 1 },
          },
        },
      ]),
    ]);

    const bangDem = new Map(
      thongKeMon.map((item) => [item._id ? item._id.toString() : "", item.soLuongMon])
    );

    return danhSach.map((dm) => ({
      ...dm,
      soLuongMon: bangDem.get(dm._id.toString()) || 0,
    }));
  }

  /**
   * Lấy chi tiết danh mục theo ID
   */
  async layTheoId(id) {
    return await DanhMuc.findById(id).lean();
  }

  /**
   * Lấy chi tiết danh mục theo Slug
   */
  async layTheoSlug(slug) {
    return await DanhMuc.findOne({ slug }).lean();
  }

  /**
   * Thêm mới danh mục (Kiểm tra trùng tên & tự sinh slug chuẩn)
   */
  async taoMoi(duLieu) {
    let { tenDanhMuc, moTa, bieuTuong, hinhAnh, thuTu, trangThai } = duLieu;
    const tenChuan = tenDanhMuc.trim();

    // Kiểm tra trùng tên danh mục (an toàn với mọi ký tự đặc biệt như +, (), ...)
    const trungTen = await DanhMuc.findOne({
      tenDanhMuc: { $regex: new RegExp(`^${escapeRegex(tenChuan)}$`, "i") },
    });
    if (trungTen) {
      throw new Error(`Danh mục "${tenChuan}" đã tồn tại trong hệ thống!`);
    }

    let slug = taoSlug(tenChuan);
    const daTonTaiSlug = await DanhMuc.findOne({ slug });
    if (daTonTaiSlug) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    return await DanhMuc.create({
      tenDanhMuc: tenChuan,
      slug,
      moTa: moTa ? moTa.trim() : "",
      bieuTuong: bieuTuong && bieuTuong.trim() ? bieuTuong.trim() : "restaurant_menu",
      hinhAnh: hinhAnh ? hinhAnh.trim() : "",
      thuTu: Number(thuTu) || 0,
      trangThai: trangThai || "hien-thi",
    });
  }

  /**
   * Cập nhật danh mục
   */
  async capNhat(id, duLieu) {
    let { tenDanhMuc, slug, moTa, bieuTuong, hinhAnh, thuTu, trangThai } = duLieu;

    if (tenDanhMuc && tenDanhMuc.trim() !== "") {
      const tenChuan = tenDanhMuc.trim();
      const trungTen = await DanhMuc.findOne({
        tenDanhMuc: { $regex: new RegExp(`^${escapeRegex(tenChuan)}$`, "i") },
        _id: { $ne: id },
      });
      if (trungTen) {
        throw new Error(`Tên danh mục "${tenChuan}" đã được sử dụng!`);
      }

      let slugMoi = taoSlug(tenChuan);
      const trungSlug = await DanhMuc.findOne({ slug: slugMoi, _id: { $ne: id } });
      if (trungSlug) {
        slugMoi = `${slugMoi}-${Date.now().toString().slice(-4)}`;
      }
      slug = slugMoi;
    }

    return await DanhMuc.findByIdAndUpdate(
      id,
      {
        ...(tenDanhMuc && { tenDanhMuc: tenDanhMuc.trim() }),
        ...(slug && { slug }),
        ...(moTa !== undefined && { moTa: moTa.trim() }),
        ...(bieuTuong && { bieuTuong: bieuTuong.trim() }),
        ...(hinhAnh !== undefined && { hinhAnh: hinhAnh.trim() }),
        ...(thuTu !== undefined && thuTu !== "" && { thuTu: Number(thuTu) }),
        ...(trangThai && { trangThai }),
      },
      { returnDocument: "after", runValidators: true }
    );
  }

  /**
   * Xóa danh mục (Bảo vệ ràng buộc khóa ngoại nếu đang có món ăn)
   */
  async xoa(id) {
    const soLuongMon = await SanPham.countDocuments({ maDanhMuc: id });
    if (soLuongMon > 0) {
      throw new Error(`Không thể xóa vì danh mục đang có ${soLuongMon} món ăn liên kết!`);
    }
    return await DanhMuc.findByIdAndDelete(id);
  }

  /**
   * Đổi trạng thái nhanh danh mục (hien-thi / an)
   */
  async doiTrangThai(id, trangThaiMoi) {
    return await DanhMuc.findByIdAndUpdate(
      id,
      { trangThai: trangThaiMoi },
      { returnDocument: "after" }
    );
  }
}

module.exports = new DanhMucService();
