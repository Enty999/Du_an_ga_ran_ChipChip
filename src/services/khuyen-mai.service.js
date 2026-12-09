// Service Khuyến Mãi: Xử lý mã giảm giá / voucher khuyến mãi ChipChip
const KhuyenMai = require("../models/khuyen-mai.model");

class KhuyenMaiService {
  /**
   * Tự động đồng bộ trạng thái "het-han" cho các mã đã quá ngày kết thúc hoặc hết lượt dùng
   */
  async dongBoTrangThaiHetHan() {
    const homNay = new Date();
    await KhuyenMai.updateMany(
      {
        trangThai: "hoat-dong",
        $or: [
          { ngayKetThuc: { $ne: null, $lt: homNay } },
          { $expr: { $gte: ["$daSuDung", "$soLuong"] } },
        ],
      },
      { $set: { trangThai: "het-han" } }
    );
  }

  /**
   * Lấy danh sách khuyến mãi
   */
  async layDanhSach(dieuKien = {}, sapXep = { createdAt: -1 }) {
    await this.dongBoTrangThaiHetHan();
    return await KhuyenMai.find(dieuKien).sort(sapXep).lean();
  }

  /**
   * Lấy chi tiết khuyến mãi theo ID
   */
  async layTheoId(id) {
    return await KhuyenMai.findById(id).lean();
  }

  /**
   * Lấy theo mã code (Chỉ lấy mã còn hiệu lực)
   */
  async layTheoCode(maCode) {
    if (!maCode) return null;
    await this.dongBoTrangThaiHetHan();
    return await KhuyenMai.findOne({
      maCode: maCode.trim().toUpperCase(),
      trangThai: "hoat-dong",
    }).lean();
  }

  /**
   * Thêm khuyến mãi mới
   */
  async taoMoi(duLieu) {
    const {
      maCode,
      tieuDe,
      moTa,
      loaiGiamGia,
      giaTriGiam,
      giamToiDa,
      donHangToiThieu,
      soLuong,
      ngayBatDau,
      ngayKetThuc,
      trangThai,
    } = duLieu;

    const codeUpper = maCode.trim().toUpperCase();
    const tonTai = await KhuyenMai.findOne({ maCode: codeUpper });
    if (tonTai) {
      throw new Error(`Mã khuyến mãi '${codeUpper}' đã tồn tại!`);
    }

    return await KhuyenMai.create({
      maCode: codeUpper,
      tieuDe: tieuDe.trim(),
      moTa: moTa ? moTa.trim() : "",
      loaiGiamGia: loaiGiamGia || "phan-tram",
      giaTriGiam: Number(giaTriGiam),
      giamToiDa: Number(giamToiDa) || 0,
      donHangToiThieu: Number(donHangToiThieu) || 0,
      soLuong: Number(soLuong) || 100,
      ngayBatDau: ngayBatDau ? new Date(ngayBatDau) : new Date(),
      ngayKetThuc: ngayKetThuc ? new Date(ngayKetThuc) : null,
      trangThai: trangThai || "hoat-dong",
    });
  }

  /**
   * Cập nhật khuyến mãi (Hỗ trợ đổi cả maCode và kiểm tra trùng)
   */
  async capNhat(id, duLieu) {
    const {
      maCode,
      tieuDe,
      moTa,
      loaiGiamGia,
      giaTriGiam,
      giamToiDa,
      donHangToiThieu,
      soLuong,
      ngayBatDau,
      ngayKetThuc,
      trangThai,
    } = duLieu;

    let codeUpper;
    if (maCode && maCode.trim()) {
      codeUpper = maCode.trim().toUpperCase();
      const trungCode = await KhuyenMai.findOne({
        maCode: codeUpper,
        _id: { $ne: id },
      });
      if (trungCode) {
        throw new Error(`Mã khuyến mãi '${codeUpper}' đã được sử dụng!`);
      }
    }

    return await KhuyenMai.findByIdAndUpdate(
      id,
      {
        ...(codeUpper && { maCode: codeUpper }),
        ...(tieuDe && { tieuDe: tieuDe.trim() }),
        ...(moTa !== undefined && { moTa: moTa.trim() }),
        ...(loaiGiamGia && { loaiGiamGia }),
        ...(giaTriGiam !== undefined && { giaTriGiam: Number(giaTriGiam) }),
        ...(giamToiDa !== undefined && { giamToiDa: Number(giamToiDa) || 0 }),
        ...(donHangToiThieu !== undefined && { donHangToiThieu: Number(donHangToiThieu) || 0 }),
        ...(soLuong !== undefined && { soLuong: Number(soLuong) }),
        ...(ngayBatDau !== undefined && { ngayBatDau: ngayBatDau ? new Date(ngayBatDau) : new Date() }),
        ...(ngayKetThuc !== undefined && { ngayKetThuc: ngayKetThuc ? new Date(ngayKetThuc) : null }),
        ...(trangThai && { trangThai }),
      },
      { returnDocument: "after", runValidators: true }
    );
  }

  /**
   * Xóa khuyến mãi
   */
  async xoa(id) {
    return await KhuyenMai.findByIdAndDelete(id);
  }

  /**
   * Đổi trạng thái nhanh voucher (hoat-dong / tam-dung / het-han)
   */
  async doiTrangThai(id, trangThaiMoi) {
    return await KhuyenMai.findByIdAndUpdate(
      id,
      { trangThai: trangThaiMoi },
      { returnDocument: "after" }
    );
  }
}

module.exports = new KhuyenMaiService();
